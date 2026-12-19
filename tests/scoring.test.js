const assert = require('node:assert');
require('../src/domains.js');
require('../src/scoring.js');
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
