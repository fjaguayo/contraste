// Contraste: comprobación de afirmaciones concretas de la noticia, sin coste.
//
// 1. Se sacan de la noticia las frases que se pueden comprobar (cifras, fechas, citas).
// 2. Se buscan datos reales sobre cada una: verificaciones publicadas (Google Fact Check)
//    y Wikipedia. Eso lo hace el proceso en segundo plano.
// 3. Se compara la frase con esos datos:
//    - con la IA que trae Chrome en el propio equipo (Gemini Nano), si está disponible;
//    - si no, solo con las verificaciones publicadas que encajan con la frase.
//
// Regla de oro: un veredicto (cierto, falso, engañoso) siempre lleva al menos una fuente
// que hemos encontrado nosotros. La IA no puede inventar enlaces: solo puede señalar
// pruebas de la lista que le damos. Sin prueba, la frase queda "sin comprobar".
(function (root) {
  const C = root.Contraste = root.Contraste || {};

  C.CLAIM_VERDICTS = ['supported', 'contradicted', 'misleading', 'unverifiable'];
  const t = (...a) => (C.t ? C.t(...a) : a[0]);

  const NUMBER = /\d/;
  const FIGURE = /(\d[\d.,]*\s?(%|por ciento|percent|por cento|millones|millón|mil millones|billones|millions?|billions?|milhões|milhão|mil|euros?|€|\$|dólares|dollars|reais|habitantes|personas|people|pessoas|muertos|deaths|mortes|casos|cases|años|years|anos)|\b(19|20)\d{2}\b)/i;
  const QUOTE = /[“"«][^”"»]{15,}[”"»]/;
  const SAID = /\b(dijo|afirm[oóa]|asegur[oóa]|declar[oóa]|según|segun|explic[oóa]|reconoci[oóa]|anunci[oóa]|said|says|claimed|stated|according to|announced|disse|afirmou|segundo|declarou|anunciou)\b/i;
  const OPINION = /\b(creo|pienso|opino|en mi opinión|quizá|quizás|tal vez|podría|podrían|I think|I believe|maybe|perhaps|might|could|acho|talvez|poderia)\b/i;

  // Frases que se pueden comprobar, de más a menos interesantes.
  C.extractClaims = function (title, paragraphs, max = 5) {
    const items = [];
    const push = (text, para, bonus = 0) => {
      const clean = text.replace(/\s+/g, ' ').trim();
      if (clean.length < 40 || clean.length > 320) return;
      let score = bonus;
      if (FIGURE.test(clean)) score += 3;
      else if (NUMBER.test(clean)) score += 1;
      if (QUOTE.test(clean)) score += 2;
      if (SAID.test(clean)) score += 1;
      const names = (clean.match(/(?:^|\s)[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}/g) || []).length;
      score += Math.min(2, names / 2);
      if (OPINION.test(clean)) score -= 2;
      if (/\?$/.test(clean)) score -= 3;
      if (score < 2) return;
      items.push({ text: clean, para, score });
    };
    // El titular es la afirmación principal de la noticia.
    if (title) push(title, -1, 2);
    (paragraphs || []).forEach((p, i) => C.splitSentences(p.text).forEach((s) => push(s, i)));
    // Sin repetir la misma idea dos veces.
    const out = [];
    for (const it of items.sort((a, z) => z.score - a.score)) {
      if (out.some((o) => C.overlap(o.text, it.text) > 0.6)) continue;
      out.push(it);
      if (out.length >= max) break;
    }
    return out.map((it) => ({ text: it.text, para: it.para, query: C.extractKeywords(it.text, 6).join(' ') }));
  };

  // Une las pruebas de una afirmación en una lista numerada (lo que se le enseña a la IA).
  C.evidenceList = function (ev) {
    const list = [];
    ((ev && ev.factChecks) || []).forEach((f) => list.push({
      kind: 'factcheck', url: f.url, title: f.publisher || f.url,
      text: `${f.publisher || ''} rated the claim "${f.text}" as "${f.rating}"${f.date ? ' (' + String(f.date).slice(0, 10) + ')' : ''}.`,
      rating: f.rating, claimText: f.text, publisher: f.publisher
    }));
    ((ev && ev.wikipedia) || []).forEach((w) => list.push({
      kind: 'wikipedia', url: w.url, title: 'Wikipedia: ' + w.title,
      text: `Wikipedia, "${w.title}": ${w.extract || w.excerpt || w.description || ''}`.slice(0, 900)
    }));
    return list.filter((e) => /^https:\/\//.test(e.url || '')).slice(0, 8);
  };

  // Sin IA: solo hay veredicto si un verificador ya comprobó algo muy parecido.
  C.judgeWithoutModel = function (claim, evidence) {
    const best = evidence
      .filter((e) => e.kind === 'factcheck')
      .map((e) => ({ e, rel: C.overlap(claim.text, e.claimText || ''), v: C.classifyRating(e.rating) }))
      .filter((x) => x.rel >= 0.4 && x.v !== 'unknown')
      .sort((a, z) => z.rel - a.rel)[0];
    if (!best) return { verdict: 'unverifiable', facts: '', sources: [], method: 'none' };
    const verdict = best.v === 'false' ? 'contradicted' : best.v === 'mixed' ? 'misleading' : 'supported';
    return {
      verdict,
      facts: t('cl_fc_says', best.e.publisher || '?', best.e.rating, best.e.claimText),
      sources: [{ url: best.e.url, title: best.e.publisher || best.e.url }],
      method: 'factcheck'
    };
  };

  // ---------- IA en el equipo (Prompt API de Chrome) ----------

  C.NANO_LANGS = ['en', 'es', 'de', 'fr', 'ja'];

  C.nanoSystemPrompt = function () {
    return [
      'You compare a claim from a news article with a numbered list of evidence that was found for it.',
      'Use ONLY the evidence list. Do not use your own knowledge, do not guess, do not invent facts, figures or sources.',
      'Verdicts:',
      '- supported: the evidence clearly confirms the claim.',
      '- contradicted: the evidence clearly says something different. Give the correct data from the evidence.',
      '- misleading: the evidence shows the claim is partly true but exaggerated, outdated or missing key context.',
      '- unverifiable: the evidence does not talk about this claim, or is not clear enough.',
      'If you are not sure, answer unverifiable. Every verdict except unverifiable must cite the evidence numbers it relies on.'
    ].join('\n');
  };

  C.nanoPrompt = function (claim, evidence, outLang) {
    const lang = { es: 'Spanish', en: 'English', pt: 'Portuguese', de: 'German', fr: 'French', ja: 'Japanese' }[outLang] || 'English';
    return [
      'Claim: ' + claim.text,
      '',
      'Evidence:',
      evidence.length ? evidence.map((e, i) => `[${i + 1}] ${e.text}`).join('\n') : '(none)',
      '',
      `Answer with JSON. Write "explanation" in ${lang}, in one or two short sentences, saying what the evidence says.`
    ].join('\n');
  };

  C.NANO_SCHEMA = {
    type: 'object',
    properties: {
      verdict: { type: 'string', enum: C.CLAIM_VERDICTS },
      evidence: { type: 'array', items: { type: 'integer' } },
      explanation: { type: 'string' }
    },
    required: ['verdict', 'evidence', 'explanation']
  };

  // Aplica las reglas a lo que contesta la IA: sin prueba válida, no hay veredicto.
  C.judgeFromModel = function (raw, evidence) {
    let j = raw;
    if (typeof raw === 'string') {
      try { j = JSON.parse(raw.replace(/^```(json)?|```$/g, '').trim()); } catch { j = null; }
    }
    if (!j || typeof j !== 'object') return { verdict: 'unverifiable', facts: '', sources: [], method: 'ai', invalid: true };
    const verdict = C.CLAIM_VERDICTS.includes(j.verdict) ? j.verdict : 'unverifiable';
    const ids = [...new Set((Array.isArray(j.evidence) ? j.evidence : []).map(Number))]
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= evidence.length);
    const sources = ids.map((n) => ({ url: evidence[n - 1].url, title: evidence[n - 1].title }));
    const facts = String(j.explanation || '').replace(/https?:\/\/\S+/g, '').trim().slice(0, 400);
    if (verdict !== 'unverifiable' && !sources.length) {
      return { verdict: 'unverifiable', facts: '', sources: [], method: 'ai', downgraded: true };
    }
    return { verdict, facts: verdict === 'unverifiable' ? '' : facts, sources, method: 'ai' };
  };

  // Cuánto pesan las afirmaciones comprobadas en el índice.
  C.claimsFactor = function (checked) {
    const valid = (checked || []).filter((c) => c.sources && c.sources.length);
    const contra = valid.filter((c) => c.verdict === 'contradicted').length;
    const mis = valid.filter((c) => c.verdict === 'misleading').length;
    const sup = valid.filter((c) => c.verdict === 'supported').length;
    return { contra, mis, sup, delta: -Math.min(30, 12 * contra) - Math.min(12, 6 * mis) + Math.min(9, 3 * sup) };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
