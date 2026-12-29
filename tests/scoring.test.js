const assert = require('node:assert');
require('../src/domains.js');
require('../src/scoring.js');
require('../src/detect.js');
require('../src/claims.js');
globalThis.Contraste.MESSAGES = require("./messages-es.json"); //globalThis.Contraste; C0.MESSAGES = require('./messages-es.json');
const C = globalThis.Contraste;

const base = { isHttps: true, hasAuthor: true, hasDate: true, publishedAt: Date.now(), outboundDomains: 4 };
const sober = C.analyzeLanguage('El Gobierno aprueba la subida del salario mínimo a 1.184 euros',
  'El Consejo de Ministros ha aprobado este martes la subida del salario mínimo interprofesional. '.repeat(30));
const hoax = C.analyzeLanguage('¡¡URGENTE!! Lo que NO QUIEREN QUE SEPAS sobre la vacuna',
  'Compártelo antes de que lo borren. Esta cura milagrosa es el secreto oculto que los medios no te cuentan. ESCÁNDALO total!!! '.repeat(5));

const t = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n', e.message); process.exitCode = 1; } };

t('palabras clave del titular', () => {
  const k = C.extractKeywords('El Gobierno aprueba la subida del salario mínimo a 1.184 euros');
  assert.ok(k.includes('Gobierno') && k.includes('salario'), k.join(','));
  assert.ok(!k.includes('la') && !k.includes('del'));
});

t('medio establecido con buen tono puntúa alto', () => {
  const r = C.computeScore({ ...base, hostname: 'elpais.com', language: sober, corroboration: { count: 7 }, factChecks: [] });
  assert.ok(r.score >= 70, r.score); assert.equal(r.level, 'high');
});

t('bulo típico en sitio desconocido puntúa bajo', () => {
  const r = C.computeScore({ ...base, hasAuthor: false, hasDate: false, outboundDomains: 0, hostname: 'despierta-ya.info', language: hoax, corroboration: { count: 0 } });
  assert.ok(r.score < 45, r.score); assert.equal(r.level, 'low');
});

t('sátira queda en 10% o menos', () => {
  const r = C.computeScore({ ...base, hostname: 'www.elmundotoday.com', language: sober });
  assert.ok(r.score <= 10, r.score); assert.ok(r.warnings.some((w) => /satírico/.test(w)));
});

t('verificación "Falso" relevante limita a 30%', () => {
  const r = C.computeScore({ ...base, hostname: 'elpais.com', language: sober, factChecks: [{ verdict: 'false', relevance: 0.6 }] });
  assert.ok(r.score <= 30, r.score);
});

t('verificación poco relevante no penaliza', () => {
  const r = C.computeScore({ ...base, hostname: 'elpais.com', language: sober, factChecks: [{ verdict: 'false', relevance: 0.1 }] });
  assert.ok(r.score >= 70, r.score);
});

t('clasificación de calificaciones', () => {
  assert.equal(C.classifyRating('Falso'), 'false');
  assert.equal(C.classifyRating('Engañoso'), 'false');
  assert.equal(C.classifyRating('Mostly False'), 'false');
  assert.equal(C.classifyRating('Pants on Fire!'), 'false');
  assert.equal(C.classifyRating('Falta contexto'), 'mixed');
  assert.equal(C.classifyRating('Verdadero'), 'true');
  assert.equal(C.classifyRating('True'), 'true');
  assert.equal(C.classifyRating(''), 'unknown');
});

t('nunca 0 ni 100', () => {
  const hi = C.computeScore({ ...base, hostname: 'maldita.es', language: sober, corroboration: { count: 20 }, factChecks: [{ verdict: 'true', relevance: 1 }] });
  assert.ok(hi.score <= 97);
  const lo = C.computeScore({ isHttps: false, hostname: 'x.biz', userBlocked: true, language: hoax, corroboration: { count: 0 }, factChecks: [{ verdict: 'false', relevance: 1 }, { verdict: 'false', relevance: 1 }] });
  assert.ok(lo.score >= 3);
});

t('noticia antigua avisa', () => {
  const r = C.computeScore({ ...base, publishedAt: Date.now() - 3 * 365 * 864e5, hostname: 'elpais.com', language: sober });
  assert.ok(r.warnings.some((w) => /hace más de 3 años/.test(w)), r.warnings.join());
});

t('parecido titular / afirmación', () => {
  assert.ok(C.overlap('Bill Gates implanta microchips con la vacuna', 'Bill Gates quiere implantar microchips a través de las vacunas') > 0.5);
  assert.ok(C.overlap('El Gobierno aprueba la subida del salario mínimo', 'Un tiburón aparece en una autopista de Houston') < 0.2);
});

t('frases sospechosas: bulo', () => {
  const f = C.flagSentences('¡¡URGENTE!! Lo que NO QUIEREN QUE SEPAS sobre la vacuna', [
    { text: 'Según expertos, el 87% de los vacunados ha sufrido efectos graves. Compártelo antes de que lo borren.', hasLink: false },
    { text: 'El Ministerio de Sanidad publicó el informe anual de vacunación el pasado lunes en su web oficial.', hasLink: true }
  ], []);
  assert.ok(f.length >= 2, JSON.stringify(f));
  assert.ok(f.some((x) => /Según expertos/.test(x.text) && x.reasons.some((r) => /sin identificar/.test(r.text))));
  assert.ok(!f.some((x) => /Ministerio/.test(x.text)));
});

t('frases sospechosas: coincidencia con verificación', () => {
  const f = C.flagSentences('Noticia', [{ text: 'Bill Gates implanta microchips con la vacuna del covid en toda la población mundial.', hasLink: false }],
    [{ verdict: 'false', text: 'Bill Gates quiere implantar microchips a través de las vacunas del covid', publisher: 'Maldita.es', rating: 'Falso', url: 'https://maldita.es/x' }]);
  assert.equal(f[0].reasons[0].url, 'https://maldita.es/x');
  assert.ok(f[0].severity >= 10);
});

t('frases sospechosas: noticia sobria no marca nada', () => {
  const f = C.flagSentences('El Gobierno aprueba la subida del salario mínimo', [
    { text: 'El Consejo de Ministros ha aprobado este martes la subida del salario mínimo interprofesional hasta los 1.184 euros, según el BOE.', hasLink: true }
  ], []);
  assert.equal(f.length, 0, JSON.stringify(f));
});

t('palabras sensacionalistas enteras, sin duplicados', () => {
  const L = C.analyzeLanguage('Un secreto oculto', 'Texto con un secreto.');
  assert.ok(L.sensational.includes('secreto') && !L.sensational.includes('secret'), L.sensational.join());
});

t('frases sospechosas en portugués e inglés', () => {
  const pt = C.flagSentences('URGENTE', [{ text: 'Segundo especialistas, 80% dos vacinados tiveram efeitos graves. Compartilhe antes que apaguem!', hasLink: false }], []);
  assert.ok(pt.length >= 2, JSON.stringify(pt));
  const en = C.flagSentences('News', [{ text: 'Experts say 90% of doctors already know this secret cure. Share this before it is deleted!!', hasLink: false }], []);
  assert.ok(en.length >= 1 && en[0].severity >= 5, JSON.stringify(en));
  assert.equal(C.classifyRating('Falso'), 'false');
  assert.equal(C.classifyRating('Enganoso'), 'false');
  assert.equal(C.classifyRating('Distorcido'), 'mixed');
});

t('fórmulas de bulo en inglés', () => {
  const f = C.flagSentences('x', [{ text: 'Share this before they delete it. The media won\'t tell you about this at all.', hasLink: false }], []);
  assert.equal(f.length, 2, JSON.stringify(f));
});

t('solo titular: autor, fecha y enlaces no restan', () => {
  const full = C.computeScore({ ...base, hasAuthor: false, hasDate: false, outboundDomains: 0, hostname: 'elpais.com', language: sober });
  const partial = C.computeScore({ hostname: 'elpais.com', isHttps: true, language: C.analyzeLanguage('El Gobierno aprueba la subida del salario mínimo', ''), partial: 'title' });
  assert.ok(partial.score > full.score, `${partial.score} vs ${full.score}`);
  assert.ok(!partial.factors.some((f) => f.group === 'grp_transparency' && f.delta !== 0));
  assert.ok(partial.warnings.some((w) => /titular/.test(w)));
});

t('texto pegado no avisa de "solo titular"', () => {
  const r = C.computeScore({ hostname: 'example.org', isHttps: true, language: sober, partial: 'text' });
  assert.ok(!r.warnings.some((w) => /titular/.test(w)));
  assert.ok(r.factors.some((f) => /pegado/.test(f.detail)));
});

t('frases: palabras sensacionalistas sin repetir', () => {
  const f = C.flagSentences('¡¡URGENTE!! ESCÁNDALO en el ministerio', [], []);
  const r = f[0].reasons.find((x) => /sensacionalista/.test(x.text));
  assert.ok(r && !/urgente, urgente/.test(r.text) && !/escândalo/.test(r.text), r && r.text);
});

t('detección: noticia con NewsArticle en un medio desconocido', () => {
  const r = C.looksLikeNews({ hostname: 'diarioejemplo.es', pathname: '/sociedad/2026/12/22/noticia.html', ldTypes: ['NewsArticle'], ogType: 'article', hasPublishedTime: true, hasAuthor: true, words: 600, hasArticleEl: true });
  assert.ok(r.isNews, JSON.stringify(r));
});

t('detección: medio conocido sin JSON-LD', () => {
  const r = C.looksLikeNews({ hostname: 'elpais.com', pathname: '/espana/2026-12-22/algo.html', ldTypes: [], ogType: 'article', hasPublishedTime: false, hasAuthor: false, words: 400, knownSite: true });
  assert.ok(r.isNews, JSON.stringify(r));
});

t('detección: web corporativa con mucho texto no es noticia', () => {
  const r = C.looksLikeNews({ hostname: 'miempresa.com', pathname: '/servicios/consultoria', ldTypes: ['WebPage'], ogType: 'website', hasPublishedTime: false, hasAuthor: false, words: 900, hasArticleEl: true });
  assert.ok(!r.isNews, JSON.stringify(r));
});

t('detección: página de empresa con og:type article pero sin fecha ni autor', () => {
  const r = C.looksLikeNews({ hostname: 'miempresa.com', pathname: '/blog/quienes-somos', ldTypes: ['Article'], ogType: 'article', hasPublishedTime: false, hasAuthor: false, words: 500, hasArticleEl: true });
  assert.ok(!r.isNews, JSON.stringify(r));
});

t('detección: intranets, apps y herramientas nunca', () => {
  const news = { pathname: '/a/b', ldTypes: ['NewsArticle'], ogType: 'article', hasPublishedTime: true, hasAuthor: true, words: 800, hasArticleEl: true };
  for (const hostname of ['intranet.miempresa.com', 'portal.miempresa.es', 'miempresa.atlassian.net', 'mail.google.com', 'servidor.local', '192.168.1.20', 'localhost', 'erp', 'miempresa.sharepoint.com', 'www.notion.so']) {
    assert.ok(!C.looksLikeNews({ ...news, hostname }).isNews, hostname);
  }
});

t('detección: portada, poco texto y formularios de acceso no', () => {
  const news = { hostname: 'diarioejemplo.es', pathname: '/a/b', ldTypes: ['NewsArticle'], ogType: 'article', hasPublishedTime: true, hasAuthor: true, words: 800 };
  assert.ok(!C.looksLikeNews({ ...news, pathname: '/' }).isNews);
  assert.ok(!C.looksLikeNews({ ...news, words: 50 }).isNews);
  assert.ok(!C.looksLikeNews({ ...news, hasPasswordField: true }).isNews);
});

t('detección: bulo sin metadatos pero con fórmulas de bulo sí se analiza', () => {
  const r = C.looksLikeNews({ hostname: 'noticiasdeverdad.net', pathname: '/agua-fluor', ldTypes: [], ogType: 'article', hasPublishedTime: false, hasAuthor: false, words: 190, hasArticleEl: true, suspicious: true });
  assert.ok(r.isNews, JSON.stringify(r));
});

t('detección: misma web sin tono de bulo ni metadatos no', () => {
  const r = C.looksLikeNews({ hostname: 'miempresa.com', pathname: '/proceso', ldTypes: [], ogType: 'website', hasPublishedTime: false, hasAuthor: false, words: 900, hasArticleEl: true, suspicious: false });
  assert.ok(!r.isNews, JSON.stringify(r));
});

t('afirmaciones: elige cifras, fechas y citas, no opiniones', () => {
  const paras = [
    { text: 'El Consejo de Ministros ha aprobado este martes subir el salario mínimo a 1.184 euros al mes en 14 pagas. La medida afecta a 2,4 millones de trabajadores, según el Ministerio de Trabajo.' },
    { text: 'Creo que podría ser una buena noticia para muchas familias, quizá la mejor del año.' },
    { text: '"Es una subida justa y necesaria", dijo la ministra Yolanda Díaz en rueda de prensa.' }
  ];
  const cl = C.extractClaims('El Gobierno aprueba la subida del salario mínimo a 1.184 euros', paras, 5);
  assert.ok(cl.length >= 2, JSON.stringify(cl));
  assert.ok(cl.some((c) => /2,4 millones/.test(c.text)));
  assert.ok(!cl.some((c) => /Creo que/.test(c.text)));
  assert.ok(cl.every((c) => c.query.length > 0));
});

const evid = C.evidenceList({
  factChecks: [{ text: 'El agua del grifo llevará flúor industrial desde enero', rating: 'Falso', url: 'https://maldita.es/bulo-fluor', publisher: 'Maldita.es', date: '2026-12-10' }],
  wikipedia: [{ title: 'Fluoración del agua', extract: 'La fluoración del agua es la adición de flúor...', url: 'https://es.wikipedia.org/wiki/Fluoraci%C3%B3n_del_agua' }]
});

t('afirmaciones sin IA: solo hay veredicto si un verificador lo comprobó', () => {
  const j = C.judgeWithoutModel({ text: 'CONFIRMADO: el agua del grifo llevará flúor industrial desde enero' }, evid);
  assert.equal(j.verdict, 'contradicted');
  assert.equal(j.sources[0].url, 'https://maldita.es/bulo-fluor');
  const k = C.judgeWithoutModel({ text: 'El Real Madrid ganó la Liga en 2024 con 95 puntos' }, evid);
  assert.equal(k.verdict, 'unverifiable');
  assert.equal(k.sources.length, 0);
});

t('afirmaciones con IA: un veredicto sin prueba válida se queda en "sin comprobar"', () => {
  assert.equal(C.judgeFromModel('{"verdict":"contradicted","evidence":[],"explanation":"Es falso"}', evid).verdict, 'unverifiable');
  assert.equal(C.judgeFromModel('{"verdict":"contradicted","evidence":[7],"explanation":"Es falso"}', evid).verdict, 'unverifiable');
  assert.equal(C.judgeFromModel('esto no es json', evid).verdict, 'unverifiable');
  assert.equal(C.judgeFromModel('{"verdict":"inventado","evidence":[1],"explanation":"x"}', evid).verdict, 'unverifiable');
  const ok = C.judgeFromModel('{"verdict":"contradicted","evidence":[1,1],"explanation":"Maldita lo desmintió: ver https://falso.com"}', evid);
  assert.equal(ok.verdict, 'contradicted');
  assert.equal(ok.sources.length, 1);
  assert.equal(ok.sources[0].url, 'https://maldita.es/bulo-fluor');
  assert.ok(!/falso\.com/.test(ok.facts), 'la IA no puede colar enlaces');
});

t('afirmaciones: pesan en el índice solo con fuente', () => {
  const r1 = C.computeScore({ ...base, hostname: 'x.com', language: sober, claims: [{ verdict: 'contradicted', sources: [{ url: 'https://a' }] }] });
  const r0 = C.computeScore({ ...base, hostname: 'x.com', language: sober, claims: [{ verdict: 'contradicted', sources: [] }] });
  assert.ok(r1.score < r0.score - 10, r1.score + ' vs ' + r0.score);
});
