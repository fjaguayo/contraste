// Cálculo del índice de fiabilidad. Funciones puras: no tocan el DOM ni la red,
// así se pueden probar en Node (ver tests/).
(function (root) {
  const C = (root.Contraste = root.Contraste || {});

  // Textos traducidos: usa _locales/<idioma>/messages.json del navegador.
  // En Node (tests) usa C.MESSAGES, cargado desde tests/messages-es.json.
  C.t = function (key, ...subs) {
    const flat = subs.flat().map(String);
    const i18n = root.chrome && root.chrome.i18n;
    if (i18n && i18n.getMessage) {
      const m = i18n.getMessage(key, flat);
      if (m) return m;
    }
    const e = C.MESSAGES && C.MESSAGES[key];
    if (e) return e.message.replace(/\$(\d)/g, (_, n) => (flat[n - 1] != null ? flat[n - 1] : ''));
    return key;
  };
  const t = C.t;

  const STOPWORDS = new Set((
    'a al algo algunas algunos ante antes como con contra cual cuando de del desde donde durante e el ella ellas ellos en entre era es esa esas ese eso esos esta estas este esto estos fue fueron ha han hasta hay la las le les lo los mas más me mi muy no nos o os otra otro para pero por porque que qué se sea segun según ser si sí sin sobre su sus tambien también tras tu un una uno unos y ya ante tiene tienen dice dicen así aunque cómo este esta este nuevo nueva años año hoy ayer mañana tras será sido están está estar hace hacer puede pueden '
    + 'ao aos das dos na nas no nos num numa um uma umas uns pela pelo pelas pelos ele ela eles elas isso isto aquilo mais mas ou seu sua seus suas foi ser são está estão tem têm diz dizem após sobre até também já quando onde como porque novo nova anos ano hoje ontem '
    + 'the a an and or but of to in on at for with by from as is are was were be been being it its this that these those he she they we you i his her their our your not no yes will would can could should has have had do does did after before over under about into than then there here what which who whom how why when where new says said year years today just more most also out up down'
  ).split(/\s+/));

  // Palabras y fórmulas típicas del sensacionalismo y la desinformación.
  const SENSATIONAL = [
    'impactante', 'escándalo', 'escandaloso', 'increíble', 'brutal', 'bomba',
    'alarmante', 'terrorífico', 'urgente', 'exclusiva', 'milagro', 'milagrosa',
    'secreto', 'oculto', 'oculta', 'prohibido', 'censurado', 'censurada',
    'shocking', 'outrageous', 'unbelievable', 'bombshell', 'miracle', 'secret',
    'banned', 'censored', 'exposed', 'destroys', 'humiliates', 'humilla', 'destroza',
    'chocante', 'escândalo', 'inacreditável', 'bombástico', 'alarmante', 'urgente', 'milagre', 'milagrosa',
    'segredo', 'proibido', 'censurado', 'censurada', 'exclusivo', 'humilha', 'destrói'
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
    /share (this |it )?(now )?before (it'?s |it is |it gets |they )?(delete|deleted|remove|removed|censor|ban|take)/i,
    /(the )?(media|press|news) (won'?t|will not|doesn'?t|don'?t|refuses? to) (tell|show|report)/i,
    /mainstream media (won'?t|refuses)/i,
    /wake up,? (people|sheeple)/i,
    /voc[eê] n[aã]o vai acreditar/i,
    /o que (eles )?n[aã]o querem que voc[eê] saiba/i,
    /(a m[ií]dia|a imprensa|ningu[eé]m) n[aã]o (te )?(mostra|conta|fala)/i,
    /compartilhe (antes que|j[aá])/i,
    /antes que (apaguem|censurem|tirem do ar)/i,
    /acorda,? (brasil|povo|gente)/i,
    /cura (definitiva|milagrosa)/i
  ];

  // Sin repetidas ni variantes con o sin tilde ("escándalo" / "escândalo").
  const uniqueWords = (list) => {
    const seen = new Set();
    return list.filter((w) => { const n = C.normalize(w); if (seen.has(n)) return false; seen.add(n); return true; });
  };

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

    const sensational = uniqueWords(SENSATIONAL.filter((w) => C.hasWord(norm, w)));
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
    if (/(mostly false|mayormente falso|pants on fire|falso|falsa|false|fake|bulo|enganos|incorrect|inventad|hoax|scam|estafa|debunk|not true|no es cierto|sin pruebas|sin evidencia|no hay evidencia|manipulad|fuera de contexto|out of context|misleading|wrong|fabricated|montaje|falsa|boato|enganoso|fora de contexto|sem provas|nao e verdade)/.test(r)) return 'false';
    if (/(medio|parcial|mixed|half|matiz|exagerad|impreciso|needs context|falta contexto|missing context|mostly true|mayormente cierto|unproven|no verificable|discutible|exagerado|impreciso|distorcido|sem contexto|insustentavel)/.test(r)) return 'mixed';
    if (/(verdadero|verdad|cierto|correct|true|accurate|real|confirmad|verdadeiro)/.test(r)) return 'true';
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

  const VAGUE_SOURCE = /\b(segundo (alguns |v[aá]rios )?(especialistas|fontes|cientistas|estudos|m[eé]dicos)|fontes (pr[oó]ximas|an[oô]nimas)|dizem que|especialistas (afirmam|alertam|garantem)|estudos (comprovam|mostram|revelam)|cientistas (confirmam|admitem)|seg[uú]n (algunos |varios |los )?(expertos|fuentes|cient[ií]ficos|estudios|m[eé]dicos)|fuentes (cercanas|consultadas|an[oó]nimas|de toda solvencia)|se (dice|rumorea|comenta|sabe) que|dicen que|hay quien (dice|asegura)|expertos (aseguran|afirman|advierten)|un estudio (revela|demuestra)|estudios (demuestran|revelan)|cient[ií]ficos (confirman|demuestran|admiten)|experts (say|claim|warn)|sources say|studies (show|prove)|scientists (confirm|admit)|reportedly|it is said that)\b/i;
  const ABSOLUTE = /\b(est[aá] (provado|comprovado)|sem nenhuma d[uú]vida|todos os (especialistas|m[eé]dicos|cientistas)|nunca antes|100\s?%|est[aá] demostrado|queda demostrado|sin ninguna duda|sin duda alguna|todos los (expertos|m[eé]dicos|cient[ií]ficos)|nadie (lo )?(sabe|cuenta)|nunca antes|jam[aá]s visto|definitivamente|absolutamente (todo|nadie)|proven fact|everyone knows|never before|without a doubt)\b/i;
  const STAT = /(\d+(?:[.,]\d+)?\s?%|\d{1,3}(?:[.,]\d{3})+(?![.,]\d)|\d+(?:[.,]\d+)?\s?(millones|mil millones|billones|million|billion|milh[õo]es|bilh[õo]es))/i;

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
      (paragraphs || []).flatMap((p, i) => C.splitSentences(p.text).map((txt) => ({ text: txt, hasLink: !!p.hasLink, para: i })))
    );
    const seen = new Set();
    for (const u of units) {
      const txt = String(u.text || '').trim();
      if (!txt || seen.has(txt)) continue;
      seen.add(txt);
      const reasons = [];
      let sev = 0;
      const push = (n, text, url) => { sev += n; reasons.push({ text, url: url || null, strong: n >= 5 }); };

      // 1. ¿Coincide con algo que un verificador ya ha calificado?
      let best = null;
      for (const f of checks) {
        const o = C.overlap(txt, f.text);
        if (o >= 0.5 && (!best || o > best.o)) best = { f, o };
      }
      if (best) {
        const f = best.f;
        push(f.verdict === 'false' ? 10 : 6,
          t('rs_check', f.publisher || t('rs_check_publisher'), f.rating || t('rs_check_rating')), f.url);
      }
      // 2. Fórmulas de bulo
      const manip = MANIPULATION_PATTERNS.find((re) => re.test(txt));
      if (manip) push(5, t('rs_manip'));
      // 3. Fuente vaga
      const vague = txt.match(VAGUE_SOURCE);
      if (vague) push(3, t('rs_vague', vague[0]));
      // 4. Afirmaciones absolutas sin enlace
      const abs = txt.match(ABSOLUTE);
      if (abs && !u.hasLink) push(3, t('rs_abs', abs[0]));
      // 5. Cifras sin fuente
      const stat = txt.match(STAT);
      if (stat && !u.hasLink) push(2, t('rs_stat', stat[0]));
      // 6. Tono
      const nt = C.normalize(txt);
      const sens = uniqueWords(SENSATIONAL.filter((w) => C.hasWord(nt, w)));
      if (sens.length) push(2, t('rs_sens', sens.slice(0, 3).join(', ')));
      const caps = txt.split(/\s+/).filter((w) => w.length > 3 && /^[A-ZÁÉÍÓÚÑ]+[!?.,]*$/.test(w)).length;
      if (caps >= 2) push(2, t('rs_caps'));
      if ((txt.match(/!/g) || []).length >= 2) push(1, t('rs_excl'));

      if (sev >= 3) items.push({ text: txt.length > 320 ? txt.slice(0, 317) + '…' : txt, para: u.para, reasons, severity: sev });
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
    if (s.userBlocked) add('grp_source', -30, t('src_user_blocked'));
    else if (satire) add('grp_source', -40, t('src_satire'));
    else if (checker) add('grp_source', +20, t('src_checker'));
    else if (s.userTrusted) add('grp_source', +15, t('src_user_trusted'));
    else if (established) add('grp_source', +12, t('src_established'));
    else add('grp_source', 0, t('src_unknown'));

    if (s.isHttps === false) add('grp_source', -5, t('src_no_https'));

    // 2. Transparencia
    // partial (versión web): 'title' si solo se conoce el titular, 'text' si el
    // texto lo ha pegado la persona. Autor, fecha y enlaces no se pueden comprobar,
    // así que no cuentan ni a favor ni en contra.
    if (s.partial) add('grp_transparency', 0, t(s.partial === 'text' ? 'tr_pasted' : 'tr_title_only'));
    else {
      add('grp_transparency', s.hasAuthor ? +6 : -6, t(s.hasAuthor ? 'tr_author_yes' : 'tr_author_no'));
      add('grp_transparency', s.hasDate ? +4 : -5, t(s.hasDate ? 'tr_date_yes' : 'tr_date_no'));
      if (s.outboundDomains >= 3) add('grp_transparency', +6, t('tr_links_many', s.outboundDomains));
      else if (s.outboundDomains >= 1) add('grp_transparency', +2, t('tr_links_few', s.outboundDomains));
      else add('grp_transparency', -4, t('tr_links_none'));
      if (s.language && s.language.wordCount < 120) add('grp_transparency', -3, t('tr_short'));
    }

    // 3. Lenguaje
    const L = s.language || {};
    if (L.manipulation && L.manipulation.length) add('grp_language', -Math.min(20, 8 * L.manipulation.length), t('lg_manip'));
    if (L.sensational && L.sensational.length >= 2) add('grp_language', -Math.min(10, 2 * L.sensational.length), t('lg_sens', L.sensational.slice(0, 5).join(', ')));
    if (L.titleCaps > 0.3 || L.capsRatio > 0.05) add('grp_language', -6, t('lg_caps'));
    if (L.titleExclaims || L.exclamations > 4) add('grp_language', -4, t('lg_excl'));
    if (!factors.some((f) => f.group === 'grp_language')) add('grp_language', +4, t('lg_clean'));

    // 4. Corroboración: ¿lo cuentan otros medios?
    if (s.corroboration) {
      const n = s.corroboration.count;
      if (n >= 5) add('grp_corroboration', +12, t('co_many', n));
      else if (n >= 2) add('grp_corroboration', +6, t('co_some', n));
      else if (n === 1) add('grp_corroboration', 0, t('co_one'));
      else add('grp_corroboration', -6, t('co_none'));
    }

    // 5. Verificaciones publicadas
    let falseHits = 0;
    if (Array.isArray(s.factChecks)) {
      const relevant = s.factChecks.filter((f) => f.relevance >= 0.34);
      falseHits = relevant.filter((f) => f.verdict === 'false').length;
      const mixed = relevant.filter((f) => f.verdict === 'mixed').length;
      const truths = relevant.filter((f) => f.verdict === 'true').length;
      if (falseHits) add('grp_checks', -Math.min(40, 25 + 5 * (falseHits - 1)), t('fc_false', falseHits));
      if (mixed) add('grp_checks', -8, t('fc_mixed', mixed));
      if (truths && !falseHits) add('grp_checks', +8, t('fc_true', truths));
      if (!relevant.length) add('grp_checks', 0, t('fc_none'));
    }

    // 6. Afirmaciones concretas comprobadas (solo las que tienen fuente)
    if (Array.isArray(s.claims) && C.claimsFactor) {
      const cf = C.claimsFactor(s.claims);
      if (cf.contra) add('grp_claims', -Math.min(30, 12 * cf.contra), t('cl_f_contra', cf.contra));
      if (cf.mis) add('grp_claims', -Math.min(12, 6 * cf.mis), t('cl_f_mis', cf.mis));
      if (cf.sup) add('grp_claims', Math.min(9, 3 * cf.sup), t('cl_f_sup', cf.sup));
      if (!cf.contra && !cf.mis && !cf.sup) add('grp_claims', 0, t('cl_f_none'));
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
      warnings.push(years > 1 ? t('warn_old_many', years) : t('warn_old_one'));
    }
    if (satire) warnings.push(t('warn_satire'));
    if (s.partial === 'title') warnings.push(t('warn_title_only'));

    let level, label;
    if (final >= 70) { level = 'high'; label = t('label_high'); }
    else if (final >= 45) { level = 'mid'; label = t('label_mid'); }
    else { level = 'low'; label = t('label_low'); }

    return { score: final, level, label, factors, warnings };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
