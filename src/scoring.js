// Cálculo del índice de fiabilidad. Funciones puras: no tocan el DOM ni la red,
// así se pueden probar en Node (ver tests/).
(function (root) {
  const C = (root.Contraste = root.Contraste || {});

  const STOPWORDS = new Set((
    'a al algo algunas algunos ante antes como con contra cual cuando de del desde donde durante e el ella ellas ellos en entre era es esa esas ese eso esos esta estas este esto estos fue fueron ha han hasta hay la las le les lo los mas más me mi muy no nos o os otra otro para pero por porque que qué se sea segun según ser si sí sin sobre su sus tambien también tras tu un una uno unos y ya ante tiene tienen dice dicen así aunque cómo este esta este nuevo nueva años año hoy ayer mañana tras será sido están está estar hace hacer puede pueden '
    + 'the a an and or but of to in on at for with by from as is are was were be been being it its this that these those he she they we you i his her their our your not no yes will would can could should has have had do does did after before over under about into than then there here what which who whom how why when where new says said year years today just more most also out up down'
  ).split(/\s+/));

  // Palabras y fórmulas típicas del sensacionalismo y la desinformación.
  const SENSATIONAL = [
    'impactante', 'escándalo', 'escandaloso', 'increíble', 'brutal', 'bomba',
    'alarmante', 'terrorífico', 'urgente', 'exclusiva', 'milagro', 'milagrosa',
    'secreto', 'oculto', 'oculta', 'prohibido', 'censurado', 'censurada',
    'shocking', 'outrageous', 'unbelievable', 'bombshell', 'miracle', 'secret',
    'banned', 'censored', 'exposed', 'destroys', 'humiliates', 'humilla', 'destroza'
  ];

  const MANIPULATION_PATTERNS = [
    /no (te )?(vas|van) a creer/i,
    /lo que (pas[oó]|ocurri[oó]) despu[eé]s/i,
    /te (sorprender[aá]|dejar[aá] sin palabras)/i,
    /(los medios|la prensa|nadie) no (te )?(lo )?(cuenta|dice|quiere)/i,
    /lo que no quieren que sepas/i,
    /comp[aá]rte(lo)? (antes de que|ya)/i,
    /(antes de que lo (borren|censuren))/i,
    /100\s?% (confirmado|real|cierto)/i,
    /la verdad (oculta|que esconden)/i,
    /cura (definitiva|milagrosa)/i,
    /despierta|abre los ojos/i,
    /you won'?t believe/i,
    /what happened next/i,
    /(they|media) (don'?t|doesn'?t) want you to know/i,
    /share (this )?before (it'?s|they) (deleted|removed|censor)/i,
    /mainstream media (won'?t|refuses)/i,
    /wake up,? (people|sheeple)/i
  ];

  // ¿Aparece la palabra entera? (evita que "secret" cuente dentro de "secreto")
  C.hasWord = function (normText, word) {
    const w = C.normalize(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9ñ])${w}([^a-z0-9ñ]|$)`).test(normText);
  };

  C.normalize = function (s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  };

  // Palabras clave del titular para buscar coberturas y verificaciones.
  C.extractKeywords = function (title, max = 6) {
    const words = String(title || '')
      .replace(/[“”"«»'’‘¿?¡!.,:;()\[\]|–—\-\/]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    const seen = new Set();
    const scored = [];
    words.forEach((w, i) => {
      const n = C.normalize(w);
      if (n.length < 3 || STOPWORDS.has(n) || seen.has(n) || /^\d{1,2}$/.test(n)) return;
      seen.add(n);
      // Nombres propios y cifras pesan más; también las palabras largas.
      let weight = n.length;
      if (/^[A-ZÁÉÍÓÚÑ]/.test(w) && i > 0) weight += 6;
      if (/\d/.test(w)) weight += 4;
      scored.push({ w, weight, i });
    });
    return scored
      .sort((a, b) => b.weight - a.weight)
      .slice(0, max)
      .sort((a, b) => a.i - b.i)
      .map((x) => x.w);
  };

  C.analyzeLanguage = function (title, text) {
    const full = `${title || ''}\n${text || ''}`;
    const norm = C.normalize(full);
    const words = full.split(/\s+/).filter((w) => w.length > 1);
    const wordCount = words.length || 1;

    const sensational = SENSATIONAL.filter((w) => C.hasWord(norm, w));
    const manipulation = MANIPULATION_PATTERNS.filter((re) => re.test(full)).map((re) =>
      re.source.replace(/\\s\?|\\s|[\\()?|^$]/g, ' ').replace(/\s+/g, ' ').trim()
    );
    const capsWords = words.filter((w) => w.length > 3 && /^[A-ZÁÉÍÓÚÑ]+$/.test(w)).length;
    const capsRatio = capsWords / wordCount;
    const exclamations = (full.match(/!/g) || []).length;
    const titleCaps = (() => {
      const tw = String(title || '').split(/\s+/).filter((w) => w.length > 3);
      if (!tw.length) return 0;
      return tw.filter((w) => /^[A-ZÁÉÍÓÚÑ]+$/.test(w)).length / tw.length;
    })();
    const titleExclaims = /[!¡]/.test(title || '');

    return { wordCount, sensational, manipulation, capsRatio, exclamations, titleCaps, titleExclaims };
  };

  // Clasifica la calificación textual de una verificación ("Falso", "Engañoso", "True"...).
  C.classifyRating = function (rating) {
    const r = C.normalize(rating);
    if (!r) return 'unknown';
    if (/(mostly false|mayormente falso|pants on fire|falso|falsa|false|fake|bulo|enganos|incorrect|inventad|hoax|scam|estafa|debunk|not true|no es cierto|sin pruebas|sin evidencia|no hay evidencia|manipulad|fuera de contexto|out of context|misleading|wrong|fabricated|montaje)/.test(r)) return 'false';
    if (/(medio|parcial|mixed|half|matiz|exagerad|impreciso|needs context|falta contexto|missing context|mostly true|mayormente cierto|unproven|no verificable|discutible)/.test(r)) return 'mixed';
    if (/(verdadero|verdad|cierto|correct|true|accurate|real|confirmad)/.test(r)) return 'true';
    return 'unknown';
  };

  // Parecido entre el titular y el texto de una afirmación verificada (0..1).
  C.overlap = function (a, b) {
    const ta = new Set(C.extractKeywords(a, 12).map(C.normalize));
    const tb = new Set(C.extractKeywords(b, 20).map(C.normalize));
    if (!ta.size || !tb.size) return 0;
    let hit = 0;
    ta.forEach((t) => {
      for (const u of tb) {
        if (u === t || (t.length > 5 && (u.startsWith(t.slice(0, 5)) || t.startsWith(u.slice(0, 5))))) { hit++; break; }
      }
    });
    return hit / ta.size;
  };

  // ---------- Frases que pueden estar alteradas ----------

  const VAGUE_SOURCE = /\b(seg[uú]n (algunos |varios |los )?(expertos|fuentes|cient[ií]ficos|estudios|m[eé]dicos)|fuentes (cercanas|consultadas|an[oó]nimas|de toda solvencia)|se (dice|rumorea|comenta|sabe) que|dicen que|hay quien (dice|asegura)|expertos (aseguran|afirman|advierten)|un estudio (revela|demuestra)|estudios (demuestran|revelan)|cient[ií]ficos (confirman|demuestran|admiten)|experts (say|claim|warn)|sources say|studies (show|prove)|scientists (confirm|admit)|reportedly|it is said that)\b/i;
  const ABSOLUTE = /\b(100\s?%|est[aá] demostrado|queda demostrado|sin ninguna duda|sin duda alguna|todos los (expertos|m[eé]dicos|cient[ií]ficos)|nadie (lo )?(sabe|cuenta)|nunca antes|jam[aá]s visto|definitivamente|absolutamente (todo|nadie)|proven fact|everyone knows|never before|without a doubt)\b/i;
  const STAT = /(\d+(?:[.,]\d+)?\s?%|\d{1,3}(?:[.,]\d{3})+(?![.,]\d)|\d+(?:[.,]\d+)?\s?(millones|mil millones|billones|million|billion))/i;

  C.splitSentences = function (text) {
    return String(text || '')
      .split(/(?<=[.!?…])\s+(?=[A-ZÁÉÍÓÚÑ¡¿"«“])/)
      .map((t) => t.trim())
      .filter((t) => t.length > 25);
  };

  /**
   * paragraphs: [{ text, hasLink }]; el índice -1 se usa para el titular.
   * factChecks: los de computeScore (con verdict, relevance, publisher, rating, url, text).
   * Devuelve las frases con más señales, ordenadas de más a menos sospechosa.
   */
  C.flagSentences = function (title, paragraphs, factChecks, max = 5) {
    const items = [];
    const checks = (factChecks || []).filter((f) => f.verdict === 'false' || f.verdict === 'mixed');
    const units = [{ text: title, hasLink: false, para: -1 }].concat(
      (paragraphs || []).flatMap((p, i) => C.splitSentences(p.text).map((t) => ({ text: t, hasLink: !!p.hasLink, para: i })))
    );
    const seen = new Set();
    for (const u of units) {
      const t = String(u.text || '').trim();
      if (!t || seen.has(t)) continue;
      seen.add(t);
      const reasons = [];
      let sev = 0;
      const push = (n, text, url) => { sev += n; reasons.push({ text, url: url || null, strong: n >= 5 }); };

      // 1. ¿Coincide con algo que un verificador ya ha calificado?
      let best = null;
      for (const f of checks) {
        const o = C.overlap(t, f.text);
        if (o >= 0.5 && (!best || o > best.o)) best = { f, o };
      }
      if (best) {
        const f = best.f;
        push(f.verdict === 'false' ? 10 : 6,
          `${f.publisher || 'Un verificador'} calificó como «${f.rating || 'dudosa'}» una afirmación muy parecida.`, f.url);
      }
      // 2. Fórmulas de bulo
      const manip = MANIPULATION_PATTERNS.find((re) => re.test(t));
      if (manip) push(5, 'Usa una fórmula típica de bulos: apela a la urgencia, al secreto o a que «no te lo cuentan».');
      // 3. Fuente vaga
      const vague = t.match(VAGUE_SOURCE);
      if (vague) push(3, `Atribuye la información a alguien sin identificar («${vague[0]}»). No se puede comprobar quién lo dice.`);
      // 4. Afirmaciones absolutas sin enlace
      const abs = t.match(ABSOLUTE);
      if (abs && !u.hasLink) push(3, `Afirmación absoluta («${abs[0]}») sin ningún enlace que la respalde.`);
      // 5. Cifras sin fuente
      const stat = t.match(STAT);
      if (stat && !u.hasLink) push(2, `Da una cifra (${stat[0]}) sin enlazar de dónde sale.`);
      // 6. Tono
      const nt = C.normalize(t);
      const sens = SENSATIONAL.filter((w) => C.hasWord(nt, w));
      if (sens.length) push(2, `Lenguaje sensacionalista: ${sens.slice(0, 3).join(', ')}.`);
      const caps = t.split(/\s+/).filter((w) => w.length > 3 && /^[A-ZÁÉÍÓÚÑ]+[!?.,]*$/.test(w)).length;
      if (caps >= 2) push(2, 'Usa MAYÚSCULAS para gritar en lugar de informar.');
      if ((t.match(/!/g) || []).length >= 2) push(1, 'Exclamaciones repetidas.');

      if (sev >= 3) items.push({ text: t.length > 320 ? t.slice(0, 317) + '…' : t, para: u.para, reasons, severity: sev });
    }
    return items.sort((a, b) => b.severity - a.severity).slice(0, max);
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /**
   * signals = {
   *   hostname, isHttps, title, hasAuthor, hasDate, publishedAt (ms|null),
   *   outboundDomains (n), language (analyzeLanguage), userTrusted, userBlocked,
   *   corroboration: null | { count, sample: [...] },
   *   factChecks: null | [{ text, rating, url, publisher, verdict, relevance }]
   * }
   */
  C.computeScore = function (s) {
    const factors = [];
    const add = (group, delta, detail) => factors.push({ group, delta, detail });
    let score = 50;

    // 1. Fuente
    const host = s.hostname || '';
    const satire = C.matchDomain(host, C.SATIRE);
    const checker = C.matchDomain(host, C.FACTCHECKERS);
    const established = C.matchDomain(host, C.ESTABLISHED);
    if (s.userBlocked) add('Fuente', -30, 'Has marcado este sitio como poco fiable en tus opciones.');
    else if (satire) add('Fuente', -40, 'Es un sitio de humor: sus "noticias" son inventadas a propósito.');
    else if (checker) add('Fuente', +20, 'Es un verificador de datos reconocido.');
    else if (s.userTrusted) add('Fuente', +15, 'Has marcado este sitio como fiable en tus opciones.');
    else if (established) add('Fuente', +12, 'Medio o agencia con redacción identificable y política de correcciones.');
    else add('Fuente', 0, 'Sitio no catalogado. Eso no lo hace falso, pero conviene contrastar.');

    if (s.isHttps === false) add('Fuente', -5, 'La página no usa conexión segura (https).');

    // 2. Transparencia
    add('Transparencia', s.hasAuthor ? +6 : -6, s.hasAuthor ? 'Firma un autor identificable.' : 'No aparece autor.');
    add('Transparencia', s.hasDate ? +4 : -5, s.hasDate ? 'Tiene fecha de publicación.' : 'No tiene fecha de publicación visible.');
    if (s.outboundDomains >= 3) add('Transparencia', +6, `Enlaza a ${s.outboundDomains} fuentes externas.`);
    else if (s.outboundDomains >= 1) add('Transparencia', +2, `Enlaza a ${s.outboundDomains} fuente(s) externa(s).`);
    else add('Transparencia', -4, 'No enlaza ninguna fuente externa en el cuerpo del texto.');
    if (s.language && s.language.wordCount < 120) add('Transparencia', -3, 'Texto muy corto: poco contexto.');

    // 3. Lenguaje
    const L = s.language || {};
    if (L.manipulation && L.manipulation.length) add('Lenguaje', -Math.min(20, 8 * L.manipulation.length), 'Usa fórmulas típicas de bulos ("lo que no quieren que sepas", "compártelo antes de que lo borren"...).');
    if (L.sensational && L.sensational.length >= 2) add('Lenguaje', -Math.min(10, 2 * L.sensational.length), `Vocabulario sensacionalista: ${L.sensational.slice(0, 5).join(', ')}.`);
    if (L.titleCaps > 0.3 || L.capsRatio > 0.05) add('Lenguaje', -6, 'Abusa de las MAYÚSCULAS.');
    if (L.titleExclaims || L.exclamations > 4) add('Lenguaje', -4, 'Abusa de los signos de exclamación.');
    if (!factors.some((f) => f.group === 'Lenguaje')) add('Lenguaje', +4, 'Tono informativo, sin rasgos de clickbait.');

    // 4. Corroboración: ¿lo cuentan otros medios?
    if (s.corroboration) {
      const n = s.corroboration.count;
      if (n >= 5) add('Corroboración', +12, `Otros ${n} medios distintos publican sobre lo mismo.`);
      else if (n >= 2) add('Corroboración', +6, `${n} medios distintos publican sobre lo mismo.`);
      else if (n === 1) add('Corroboración', 0, 'Solo otro medio publica sobre lo mismo.');
      else add('Corroboración', -6, 'No hemos encontrado otros medios que cuenten esto.');
    }

    // 5. Verificaciones publicadas
    let falseHits = 0;
    if (Array.isArray(s.factChecks)) {
      const relevant = s.factChecks.filter((f) => f.relevance >= 0.34);
      falseHits = relevant.filter((f) => f.verdict === 'false').length;
      const mixed = relevant.filter((f) => f.verdict === 'mixed').length;
      const truths = relevant.filter((f) => f.verdict === 'true').length;
      if (falseHits) add('Verificaciones', -Math.min(40, 25 + 5 * (falseHits - 1)), `${falseHits} verificación(es) califican como falsa una afirmación muy parecida.`);
      if (mixed) add('Verificaciones', -8, `${mixed} verificación(es) la califican como engañosa o sin contexto.`);
      if (truths && !falseHits) add('Verificaciones', +8, `${truths} verificación(es) la confirman.`);
      if (!relevant.length) add('Verificaciones', 0, 'No hay verificaciones publicadas sobre este tema.');
    }

    factors.forEach((f) => (score += f.delta));

    // Nunca 0 ni 100: es un indicio, no una sentencia.
    let final = clamp(Math.round(score), 3, 97);
    if (satire) final = Math.min(final, 10);
    if (falseHits) final = Math.min(final, 30);

    // Aviso de noticia antigua (no cambia la puntuación, pero importa).
    const warnings = [];
    if (s.publishedAt && Date.now() - s.publishedAt > 365 * 864e5) {
      const years = Math.floor((Date.now() - s.publishedAt) / (365 * 864e5));
      warnings.push(`Publicada hace más de ${years} año${years > 1 ? 's' : ''}. Comprueba que no se esté compartiendo como si fuera actual.`);
    }
    if (satire) warnings.push('Contenido satírico: no es información real.');

    let level, label;
    if (final >= 70) { level = 'high'; label = 'Señales de fiabilidad sólidas'; }
    else if (final >= 45) { level = 'mid'; label = 'Conviene contrastar'; }
    else { level = 'low'; label = 'Precaución'; }

    return { score: final, level, label, factors, warnings };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
