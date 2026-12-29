// Contraste: comprobación de datos con IA (opcional, con la clave de Gemini del usuario).
// Funciones puras: preparan la petición y leen la respuesta. Sin red ni DOM, para probarlas con node.
//
// La regla más importante: las fuentes NO las escribe la IA. Salen de los resultados de
// Google Search que Gemini usó (groundingMetadata). Si una afirmación no tiene ninguna
// fuente detrás, se muestra como "no se ha podido comprobar", nunca como falsa.
(function (root) {
  const A = root.ContrasteAI = root.ContrasteAI || {};

  A.MODEL = 'gemini-2.5-flash-lite';
  A.MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
  A.ENDPOINT = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  A.MAX_TEXT = 12000; // caracteres de la noticia que se envían como máximo
  A.MAX_CLAIMS = 5;
  A.VERDICTS = ['supported', 'contradicted', 'misleading', 'unverifiable'];

  const LANG_NAMES = { es: 'Spanish', en: 'English', pt: 'Portuguese' };

  A.buildPrompt = function ({ title, text, url, publishedAt, uiLang, today }) {
    const lang = LANG_NAMES[String(uiLang || 'es').slice(0, 2)] || 'Spanish';
    const body = String(text || '').slice(0, A.MAX_TEXT);
    const pub = publishedAt ? new Date(publishedAt).toISOString().slice(0, 10) : 'unknown';
    return [
      'You are a careful fact-checker. Today is ' + (today || new Date().toISOString().slice(0, 10)) + '.',
      'Read the news article below. Pick at most ' + A.MAX_CLAIMS + ' specific, checkable factual claims from it:',
      'figures, dates, quotes attributed to people, events that happened, scientific or legal claims.',
      'Skip opinions, predictions and vague statements. Prefer the claims that matter most to the story.',
      '',
      'Use Google Search to check every claim against reliable sources (official statistics, institutions,',
      'reputable media, fact-checkers). Then classify each claim:',
      '- supported: reliable sources confirm it.',
      '- contradicted: reliable sources clearly say something different. Say what the correct data is.',
      '- misleading: partly true but missing context, outdated, or exaggerated. Explain what is missing.',
      '- unverifiable: you could not find reliable sources either way.',
      'Never mark a claim as contradicted or misleading unless a search result you found directly shows it.',
      'If in doubt, use unverifiable. Do not invent figures, names or sources.',
      '',
      'Answer in ' + lang + ', using exactly this format for each claim, and nothing else:',
      'CLAIM: <the claim, quoted as close as possible to the article wording, in the article language>',
      'VERDICT: <supported | contradicted | misleading | unverifiable>',
      'FACTS: <one or two sentences with what the reliable sources say, with the real figure and date if any>',
      '---',
      '',
      'Article published: ' + pub,
      'URL: ' + (url || 'unknown'),
      'Title: ' + (title || ''),
      'Text:',
      body
    ].join('\n');
  };

  A.buildRequest = function (args) {
    return {
      contents: [{ role: 'user', parts: [{ text: A.buildPrompt(args) }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 2048 }
    };
  };

  // Lee el texto de la respuesta en bloques CLAIM / VERDICT / FACTS, con su posición en el texto.
  A.parseBlocks = function (raw) {
    const text = String(raw || '');
    const out = [];
    const re = /CLAIM:\s*([\s\S]*?)\n\s*VERDICT:\s*([A-Za-z]+)[^\n]*\n\s*FACTS:\s*([\s\S]*?)(?=\n\s*-{3,}|\n\s*CLAIM:|$)/g;
    let m;
    while ((m = re.exec(text)) && out.length < A.MAX_CLAIMS) {
      const verdict = m[2].toLowerCase();
      out.push({
        claim: m[1].trim().replace(/^["“«']+|["”»']+$/g, ''),
        verdict: A.VERDICTS.includes(verdict) ? verdict : 'unverifiable',
        facts: m[3].trim(),
        start: m.index,
        end: m.index + m[0].length
      });
    }
    return out;
  };

  // Une cada bloque con las fuentes que Google asoció a ese trozo del texto.
  A.parseResponse = function (json) {
    const cand = json && json.candidates && json.candidates[0];
    if (!cand) return { claims: [], error: 'empty' };
    const raw = ((cand.content && cand.content.parts) || []).map((p) => p.text || '').join('');
    const gm = cand.groundingMetadata || {};
    const chunks = (gm.groundingChunks || []).map((c) => (c && c.web) || null);
    const supports = gm.groundingSupports || [];

    // Posición de cada apoyo en el texto: buscamos su fragmento (los índices de la API van en bytes).
    const located = [];
    for (const s of supports) {
      const seg = s.segment || {};
      const segText = seg.text || '';
      let pos = segText ? raw.indexOf(segText) : -1;
      if (pos === -1 && typeof seg.startIndex === 'number') pos = byteToChar(raw, seg.startIndex);
      if (pos === -1) continue;
      located.push({ pos, end: pos + Math.max(segText.length, 1), idx: s.groundingChunkIndices || [] });
    }

    const claims = A.parseBlocks(raw).map((b) => {
      const idx = new Set();
      located.filter((l) => l.pos < b.end && l.end > b.start).forEach((l) => l.idx.forEach((i) => idx.add(i)));
      const sources = [];
      const seen = new Set();
      [...idx].sort((a, z) => a - z).forEach((i) => {
        const w = chunks[i];
        if (!w || !w.uri || !/^https:\/\//.test(w.uri)) return;
        const key = (w.title || w.uri).toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        sources.push({ url: w.uri, title: w.title || w.uri });
      });
      let verdict = b.verdict;
      let downgraded = false;
      // Sin fuentes que lo respalden, no hay veredicto: ni falso ni cierto.
      if (!sources.length && verdict !== 'unverifiable') { verdict = 'unverifiable'; downgraded = true; }
      return { claim: b.claim, verdict, facts: b.facts, sources: sources.slice(0, 4), downgraded };
    });

    return {
      claims,
      queries: gm.webSearchQueries || [],
      // Google exige mostrar las sugerencias de búsqueda cuando se usa su buscador.
      searchEntryPoint: (gm.searchEntryPoint && gm.searchEntryPoint.renderedContent) || '',
      finishReason: cand.finishReason || ''
    };
  };

  function byteToChar(str, byteIndex) {
    let bytes = 0;
    for (let i = 0; i < str.length; i++) {
      if (bytes >= byteIndex) return i;
      const c = str.codePointAt(i);
      bytes += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
      if (c >= 0x10000) i++;
    }
    return -1;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
