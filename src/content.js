// Contraste: se ejecuta en cada página, detecta si es una noticia,
// calcula el índice y muestra el panel.
(function () {
  if (window.top !== window || window.__contrasteLoaded) return;
  window.__contrasteLoaded = true;

  const api = typeof browser !== 'undefined' ? browser : chrome;
  const C = globalThis.Contraste;

  const ARTICLE_TYPES = /^(NewsArticle|ReportageNewsArticle|AnalysisNewsArticle|OpinionNewsArticle|BackgroundNewsArticle|ReviewNewsArticle|Article|BlogPosting|LiveBlogPosting|Report)$/;
  const SHARE_HOSTS = /(facebook\.com\/(sharer|dialog)|twitter\.com\/(intent|share)|x\.com\/intent|wa\.me|whatsapp\.com|t\.me\/share|linkedin\.com\/share|reddit\.com\/submit|pinterest\.com\/pin|mailto:|telegram\.me\/share|news\.google\.com|flipboard\.com)/i;

  // ---------- Extracción de datos de la página ----------

  function readJsonLd() {
    const found = [];
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(visit);
      const types = [].concat(node['@type'] || []);
      if (types.some((t) => ARTICLE_TYPES.test(String(t)))) found.push(node);
      if (node['@graph']) visit(node['@graph']);
      if (node.mainEntity) visit(node.mainEntity);
    };
    document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
      try { visit(JSON.parse(s.textContent)); } catch { /* JSON-LD mal formado: lo ignoramos */ }
    });
    return found[0] || null;
  }

  const meta = (sel) => {
    const el = document.querySelector(sel);
    return el ? (el.getAttribute('content') || '').trim() : '';
  };

  function authorFrom(ld) {
    if (ld && ld.author) {
      const a = [].concat(ld.author).map((x) => (typeof x === 'string' ? x : x && x.name)).filter(Boolean);
      if (a.length) return a.join(', ');
    }
    const m = meta('meta[name="author"]') || meta('meta[property="article:author"]');
    if (m && !/^https?:/.test(m)) return m;
    const el = document.querySelector('[rel="author"], [itemprop="author"], .byline, .author, .autor, .firma, [class*="byline"], [class*="author-name"], [class*="autor"]');
    const t = el && el.textContent.replace(/\s+/g, ' ').trim();
    return t && t.length < 120 ? t : '';
  }

  function dateFrom(ld) {
    const raw = (ld && (ld.datePublished || ld.dateCreated)) ||
      meta('meta[property="article:published_time"]') ||
      meta('meta[name="date"]') || meta('meta[itemprop="datePublished"]') ||
      (document.querySelector('time[datetime]') || { getAttribute: () => '' }).getAttribute('datetime');
    const ms = raw ? Date.parse(raw) : NaN;
    return isNaN(ms) ? null : ms;
  }

  function bodyContainer() {
    const candidates = [...document.querySelectorAll('[itemprop="articleBody"], article, main, [role="main"], .article-body, .article__body, .story-body, .entry-content, .post-content')];
    let best = null, bestLen = 0;
    for (const el of candidates) {
      const len = [...el.querySelectorAll('p')].reduce((n, p) => n + p.textContent.length, 0);
      if (len > bestLen) { best = el; bestLen = len; }
    }
    return best || document.body;
  }

  function extract() {
    const ld = readJsonLd();
    const container = bodyContainer();
    const paraEls = [...container.querySelectorAll('p')]
      .filter((p) => !p.closest('contraste-panel') && p.textContent.replace(/\s+/g, ' ').trim().length > 40);
    const paragraphs = paraEls.map((p) => ({
      text: p.textContent.replace(/\s+/g, ' ').trim(),
      hasLink: !!p.querySelector('a[href^="http"]')
    }));
    const text = paragraphs.map((p) => p.text).join('\n');

    let title = (ld && ld.headline) || meta('meta[property="og:title"]') ||
      ((container.querySelector('h1') || document.querySelector('h1') || {}).textContent || '') ||
      document.title;
    title = String(title).replace(/\s+/g, ' ').trim().replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, '');

    const host = location.hostname.replace(/^www\./, '');
    const siteRoot = host.split('.').slice(-2).join('.');
    const outbound = new Set();
    container.querySelectorAll('a[href]').forEach((a) => {
      try {
        const u = new URL(a.href, location.href);
        if (!/^https?:$/.test(u.protocol) || SHARE_HOSTS.test(u.href)) return;
        const h = u.hostname.replace(/^www\./, '');
        if (h === host || h.endsWith('.' + siteRoot) || h === siteRoot) return;
        outbound.add(h);
      } catch { /* enlace raro */ }
    });

    const ogType = meta('meta[property="og:type"]');
    const words = text.split(/\s+/).length;
    const knownSite = C.matchDomain(host, C.ESTABLISHED) || C.matchDomain(host, C.SATIRE) || C.matchDomain(host, C.FACTCHECKERS);
    const isArticle = location.pathname.length > 1 && (
      !!ld || ogType === 'article' || (words > 250 && !!document.querySelector('article')) || (knownSite && words > 200)
    );

    return {
      isArticle,
      title,
      text,
      paragraphs,
      paraEls,
      author: authorFrom(ld),
      publishedAt: dateFrom(ld),
      hostname: host,
      isHttps: location.protocol === 'https:',
      outboundDomains: outbound.size,
      lang: (document.documentElement.lang || meta('meta[property="og:locale"]') || 'es').slice(0, 2).toLowerCase()
    };
  }

  // ---------- Interfaz ----------

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'href') {
        // Solo enlaces web: nada de javascript: ni data:
        try { const u = new URL(v); if (/^https?:$/.test(u.protocol)) el.href = u.href; } catch { /* nada */ }
      } else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  const link = (url, text) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);

  let host, shadow, anim = 0;
  const state = { open: false, data: null, result: null, lookup: null, loading: false, flagged: [], shown: 0 };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const RING_R = 54;
  const RING_C = 2 * Math.PI * RING_R;
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function svg(tag, attrs, ...children) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    children.flat().forEach((c) => c && el.append(c));
    return el;
  }

  // Símbolo de Contraste: círculo partido con la marca de verificación cruzando las dos mitades.
  function logo(size) {
    return svg('svg', { width: size, height: size, viewBox: '0 0 100 100', 'aria-hidden': 'true' },
      svg('circle', { cx: 50, cy: 50, r: 47, fill: '#E3ECFB' }),
      svg('path', { d: 'M50 3 A47 47 0 0 0 50 97 Z', fill: '#1A5FD0' }),
      svg('polyline', { points: '27,52 43,68 50,60.6', fill: 'none', stroke: '#fff', 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      svg('polyline', { points: '50,60.6 74,35', fill: 'none', stroke: '#1A5FD0', 'stroke-width': 12, 'stroke-linecap': 'round' }));
  }

  const levelOf = (v) => (v >= 70 ? 'high' : v >= 45 ? 'mid' : 'low');

  function mount() {
    if (host && document.documentElement.contains(host)) return;
    host = document.createElement('contraste-panel');
    host.style.cssText = 'all: initial; position: fixed; z-index: 2147483646; right: 16px; bottom: 16px;';
    shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = api.runtime.getURL('src/panel.css');
    shadow.append(style);
    document.documentElement.append(host);
    // Estilo para resaltar frases dentro de la propia noticia.
    if (!document.getElementById('contraste-page-css')) {
      const l = document.createElement('link');
      l.id = 'contraste-page-css';
      l.rel = 'stylesheet';
      l.href = api.runtime.getURL('src/page.css');
      (document.head || document.documentElement).append(l);
    }
  }

  function unmount() {
    clearHighlights();
    if (host) host.remove();
    host = null;
  }

  // ---------- Resaltado en la página ----------

  function rangeFor(el, sentence) {
    // Mapa del texto normalizado (espacios colapsados) a nodos de texto reales.
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const map = [];
    let norm = '';
    let lastSpace = true;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.nodeValue;
      for (let i = 0; i < t.length; i++) {
        const ws = /\s/.test(t[i]);
        if (ws && lastSpace) continue;
        norm += ws ? ' ' : t[i];
        map.push([n, i]);
        lastSpace = ws;
      }
    }
    const target = sentence.replace(/…$/, '').replace(/\s+/g, ' ').trim();
    const start = norm.indexOf(target.slice(0, 60));
    if (start < 0) return null;
    const end = Math.min(start + target.length, map.length) - 1;
    const r = document.createRange();
    r.setStart(map[start][0], map[start][1]);
    r.setEnd(map[end][0], map[end][1] + 1);
    return r;
  }

  function elementFor(item) {
    if (item.para === -1) return document.querySelector('article h1, h1');
    return state.data.paraEls[item.para] || null;
  }

  function clearHighlights() {
    if (globalThis.CSS && CSS.highlights) CSS.highlights.delete('contraste-sospecha');
    document.querySelectorAll('.contraste-sospecha-parrafo').forEach((e) => e.classList.remove('contraste-sospecha-parrafo'));
  }

  function highlightAll(focusItem) {
    clearHighlights();
    const ranges = [];
    let focusEl = null;
    for (const it of state.flagged) {
      const el = elementFor(it);
      if (!el) continue;
      const r = rangeFor(el, it.text);
      if (r) ranges.push(r);
      else el.classList.add('contraste-sospecha-parrafo');
      if (it === focusItem) focusEl = el;
    }
    if (ranges.length && globalThis.CSS && CSS.highlights && globalThis.Highlight) {
      CSS.highlights.set('contraste-sospecha', new Highlight(...ranges));
    } else {
      ranges.forEach((r) => r.startContainer.parentElement && r.startContainer.parentElement.closest('p, h1, li, blockquote')?.classList.add('contraste-sospecha-parrafo'));
    }
    if (focusEl) focusEl.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
  }

  // ---------- Animación del porcentaje ----------

  function animateGauge(ring, num, label, target) {
    cancelAnimationFrame(anim);
    const from = state.shown;
    const paint = (v) => {
      const lv = levelOf(v);
      ring.setAttribute('stroke-dashoffset', String(RING_C * (1 - v / 100)));
      ring.setAttribute('class', `ring-fg ${lv}`);
      num.textContent = `${Math.round(v)}%`;
      if (label) label.setAttribute('class', `verdict ${lv}`);
      state.shown = v;
    };
    if (reduceMotion() || from === target) { paint(target); return; }
    const dur = 900 + Math.abs(target - from) * 12;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      paint(from + (target - from) * e);
      if (p < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  function searchLinks(q, lang) {
    const enc = encodeURIComponent(q);
    const items = [
      ['Google Noticias', `https://news.google.com/search?q=${enc}&hl=${lang}`],
      ['Verificaciones en Google', `https://toolbox.google.com/factcheck/explorer/search/${enc};hl=${lang}`],
      ['Maldita.es', `https://maldita.es/?s=${enc}`],
      ['Newtral', `https://www.newtral.es/?s=${enc}`],
      ['EFE Verifica', `https://www.google.com/search?q=${enc}+site%3Averifica.efe.com`],
      ['Chequeado', `https://chequeado.com/?s=${enc}`],
      ['Snopes', `https://www.snopes.com/search/?q=${enc}`]
    ];
    const img = document.querySelector('meta[property="og:image"]');
    const imgUrl = img && img.getAttribute('content');
    if (imgUrl) items.push(['Buscar la foto', `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(imgUrl)}`]);
    return items;
  }

  const openOptions = (e) => { if (e) e.preventDefault(); api.runtime.sendMessage({ type: 'contraste:options' }); };

  function render() {
    if (!shadow) return;
    [...shadow.children].forEach((c) => c.tagName !== 'LINK' && c.remove());
    const r = state.result;
    if (!r) return;

    if (!state.open) {
      clearHighlights();
      shadow.append(h('button', {
        class: `pill ${r.level}`,
        title: 'Contraste: pulsa para ver el análisis',
        onclick: () => { state.open = true; state.shown = 0; render(); }
      },
      logo(26),
      h('span', { class: 'pct' }, `${r.score}%`),
      h('span', { class: 'pill-label' }, state.loading ? 'Analizando…' : r.label)));
      return;
    }

    const d = state.data;
    const L = state.lookup || {};
    const fc = L.factChecks;
    const noKey = fc && fc.skipped === 'nokey';

    // 1. Porcentaje grande animado
    const ringFg = svg('circle', { cx: 64, cy: 64, r: RING_R, class: 'ring-fg low', fill: 'none', 'stroke-width': 12, 'stroke-linecap': 'round',
      'stroke-dasharray': String(RING_C), 'stroke-dashoffset': String(RING_C), transform: 'rotate(-90 64 64)' });
    const num = h('strong', { class: 'big-num' }, `${Math.round(state.shown)}%`);
    const verdict = h('div', { class: `verdict ${levelOf(state.shown)}` }, r.label);
    const sub = state.loading ? 'Contrastando con verificadores y otros medios…'
      : noKey ? 'Análisis incompleto: falta tu clave de Google Fact Check'
      : state.consent === false ? 'Solo análisis local' : 'Contrastado con fuentes abiertas';
    const hero = h('div', { class: 'hero' },
      h('div', { class: 'gauge-wrap' },
        svg('svg', { width: 168, height: 168, viewBox: '0 0 128 128', role: 'img', 'aria-label': `Índice de fiabilidad: ${r.score} por ciento` },
          svg('circle', { cx: 64, cy: 64, r: RING_R, class: 'ring-bg', fill: 'none', 'stroke-width': 12 }), ringFg),
        h('div', { class: 'gauge-num' }, num, h('span', { class: 'gauge-cap' }, 'fiabilidad'))),
      verdict,
      h('div', { class: 'muted small center' }, sub));

    // Paso obligatorio: clave de Google Fact Check
    const setup = noKey && state.consent === true ? h('div', { class: 'setup' },
      h('strong', {}, 'Falta un paso obligatorio'),
      h('p', {}, 'Contraste necesita tu clave gratuita de Google Fact Check para buscar si Maldita, Newtral, EFE Verifica y otros verificadores ya han desmentido esta noticia.'),
      h('button', { class: 'primary', onclick: openOptions }, 'Configurarla ahora (2 minutos)')) : null;

    // 2. Frases que pueden estar alteradas
    let flaggedSection;
    if (!state.flagged.length) {
      flaggedSection = h('p', { class: 'muted' }, state.loading
        ? 'Revisando frase por frase…'
        : 'No hemos encontrado frases con señales de alteración. Aun así, comprueba las fuentes.');
    } else {
      flaggedSection = h('ol', { class: 'flagged' }, state.flagged.map((it) => h('li', { class: `flag ${it.severity >= 10 ? 'sev-high' : it.severity >= 5 ? 'sev-mid' : 'sev-low'}` },
        h('div', { class: 'flag-where' }, it.para === -1 ? 'Titular' : `Párrafo ${it.para + 1}`),
        h('blockquote', {}, h('mark', {}, it.text)),
        h('ul', { class: 'why' }, it.reasons.map((re) => h('li', { class: re.strong ? 'strong' : '' },
          re.text, re.url ? [' ', link(re.url, 'Ver verificación')] : null))),
        h('button', { class: 'link-btn', onclick: () => highlightAll(it) }, 'Ver en la noticia'))));
    }

    // 3. Fuentes
    let fcList;
    if (state.consent !== true) fcList = h('p', { class: 'muted small' }, 'Consulta externa desactivada.');
    else if (!fc) fcList = h('p', { class: 'muted small' }, 'Buscando verificaciones…');
    else if (fc.skipped === 'nokey') fcList = h('p', { class: 'muted small' }, 'Pendiente de configurar la clave de Google Fact Check.');
    else if (fc.error) fcList = h('p', { class: 'muted small' }, `No se pudo consultar (${fc.error}).`);
    else if (!fc.items.length) fcList = h('p', { class: 'muted small' }, 'Ningún verificador ha publicado nada sobre este tema todavía.');
    else fcList = h('ul', { class: 'cards' }, fc.items.map((it) => h('li', { class: `card v-${it.verdict}` },
      h('div', { class: 'card-top' }, h('span', { class: 'rating' }, it.rating || 'Sin calificación'), h('span', { class: 'muted' }, it.publisher)),
      h('div', {}, it.text),
      it.relevance < 0.34 ? h('div', { class: 'muted small' }, 'Puede no referirse exactamente a esta noticia.') : null,
      link(it.url, 'Leer la verificación'))));

    let coList;
    const co = L.corroboration;
    if (state.consent !== true) coList = null;
    else if (!co) coList = h('p', { class: 'muted small' }, 'Buscando otros medios…');
    else if (co.skipped === 'off') coList = h('p', { class: 'muted small' }, 'Desactivado en las opciones.');
    else if (co.skipped) coList = h('p', { class: 'muted small' }, co.skipped);
    else if (co.error) coList = h('p', { class: 'muted small' }, `No se pudo consultar GDELT (${co.error}).`);
    else if (!co.count) coList = h('p', { class: 'muted small' }, 'No hemos encontrado esta historia en otros medios.');
    else coList = h('ul', { class: 'links' }, co.sample.map((a) => h('li', {}, h('span', { class: 'domain' }, a.domain), link(a.url, a.title || a.url))));

    const w = L.wikipedia;
    const wikiList = w && w.items && w.items.length ? h('ul', { class: 'links' }, w.items.map((p) => h('li', {},
      link(p.url, p.title), p.description ? h('span', { class: 'muted' }, ` · ${p.description}`) : null))) : null;

    const q = C.extractKeywords(d.title, 5).join(' ') || d.title;
    const sources = h('section', { class: 'sources' },
      h('h3', {}, 'Fuentes de la información'),
      h('h4', {}, 'Verificaciones publicadas'), fcList,
      coList ? [h('h4', {}, 'Otros medios que lo cuentan'), coList] : null,
      wikiList ? [h('h4', {}, 'Contexto en Wikipedia'), wikiList] : null,
      h('h4', {}, 'Búscalo tú'),
      h('ul', { class: 'chips' }, searchLinks(q, d.lang).map(([t, u]) => h('li', {}, link(u, t)))),
      h('p', { class: 'credits' }, 'Datos: ', link('https://www.gdeltproject.org/', 'GDELT Project'), ' · ',
        link('https://www.wikipedia.org/', 'Wikipedia'), ' (CC BY-SA) · ', link('https://toolbox.google.com/factcheck/explorer', 'Google Fact Check')));

    // Por qué este porcentaje
    const groups = {};
    r.factors.forEach((f) => (groups[f.group] = groups[f.group] || []).push(f));
    const factorList = h('div', { class: 'factors' }, Object.entries(groups).map(([g, fs]) => h('div', { class: 'group' },
      h('h4', {}, g),
      h('ul', {}, fs.map((f) => h('li', { class: f.delta > 0 ? 'pos' : f.delta < 0 ? 'neg' : 'neu' },
        h('span', { class: 'delta' }, f.delta > 0 ? `+${f.delta}` : f.delta < 0 ? `${f.delta}` : '·'), h('span', {}, f.detail)))))));

    const panel = h('div', { class: 'panel', role: 'dialog', 'aria-label': 'Contraste' },
      h('header', {},
        h('div', { class: 'brand' }, logo(22), h('span', {}, 'Contraste')),
        h('button', { class: 'close', title: 'Cerrar', 'aria-label': 'Cerrar', onclick: () => { state.open = false; render(); } }, '×')),
      hero,
      r.warnings.length ? h('div', { class: 'warnings' }, r.warnings.map((t) => h('p', {}, t))) : null,
      state.consent === null ? consentBox() : null,
      setup,
      h('section', {}, h('h3', {}, 'Frases que conviene revisar'), flaggedSection),
      sources,
      h('details', {}, h('summary', {}, 'Por qué este porcentaje'), factorList),
      h('footer', { class: 'notice' },
        h('strong', {}, 'Sobre la fiabilidad de Contraste'),
        h('p', {}, 'Este porcentaje es una estimación automática a partir de señales: quién publica, si hay autor, fecha y fuentes, el tono, si otros medios lo cuentan y si un verificador lo ha desmentido. No dice si la noticia es verdad. Puede equivocarse: un medio serio puede fallar y una web pequeña acertar. Las frases marcadas no son necesariamente falsas; son las que merece la pena comprobar.'),
        h('p', { class: 'muted small' }, 'Sin afiliación con ningún medio ni verificador · Código abierto CC0 · ',
          h('a', { href: '#', onclick: openOptions }, 'Opciones'))));

    shadow.append(panel);
    animateGauge(ringFg, num, verdict, r.score);
  }

  // Aviso de privacidad la primera vez (lo exigen las tiendas antes de enviar nada a terceros).
  function consentBox() {
    return h('div', { class: 'consent' },
      h('h3', {}, 'Antes de empezar'),
      h('p', {}, 'Para buscar verificaciones y otras coberturas, Contraste envía las palabras clave del titular que estás leyendo (nunca la dirección de la página ni el texto) a GDELT, Wikipedia y, si pones tu clave, a Google Fact Check. No hay servidor propio, ni analítica, ni publicidad.'),
      h('div', { class: 'consent-actions' },
        h('button', { class: 'primary', onclick: () => setConsent(true) }, 'De acuerdo'),
        h('button', { class: 'secondary', onclick: () => setConsent(false) }, 'Solo análisis local')),
      h('p', { class: 'muted small' }, 'Puedes cambiarlo cuando quieras en las opciones.'));
  }

  async function setConsent(v) {
    state.consent = v;
    try { await api.storage.sync.set({ consent: v }); } catch { /* sin almacenamiento */ }
    if (v) doLookup(); else render();
  }

  // ---------- Flujo principal ----------

  async function settings() {
    const def = { autoShow: true, autoOpen: false, trusted: '', blocked: '', consent: null };
    try { return Object.assign(def, await api.storage.sync.get(Object.keys(def))); } catch { return def; }
  }

  const listHas = (txt, hostname) => C.matchDomain(hostname, String(txt || '').split(/[\s,]+/).map((s) => s.trim().replace(/^www\./, '')).filter(Boolean));

  function score(extra) {
    const d = state.data;
    const s = state.settings;
    return C.computeScore({
      hostname: d.hostname,
      isHttps: d.isHttps,
      title: d.title,
      hasAuthor: !!d.author,
      hasDate: !!d.publishedAt,
      publishedAt: d.publishedAt,
      outboundDomains: d.outboundDomains,
      language: C.analyzeLanguage(d.title, d.text),
      userTrusted: !!listHas(s.trusted, d.hostname),
      userBlocked: !!listHas(s.blocked, d.hostname),
      ...extra
    });
  }

  async function run(force) {
    state.settings = await settings();
    state.data = extract();
    if (!force && (!state.data.isArticle || !state.settings.autoShow)) { unmount(); return false; }
    if (!state.data.title) return false;

    state.consent = state.settings.consent;
    // La primera vez se abre el panel para que se vea el aviso de privacidad.
    state.open = state.open || !!state.settings.autoOpen || state.consent === null;
    state.loading = state.consent === true;
    state.lookup = null;
    state.result = score({});
    state.flagged = C.flagSentences(state.data.title, state.data.paragraphs, []);
    mount();
    render();
    if (state.consent === true) await doLookup();
    return true;
  }

  async function doLookup() {
    state.loading = true;
    render();
    const keywords = C.extractKeywords(state.data.title, 6);
    let res;
    try {
      res = await api.runtime.sendMessage({
        type: 'contraste:lookup',
        keywords,
        hostname: state.data.hostname,
        lang: state.data.lang,
        publishedAt: state.data.publishedAt
      });
    } catch (e) {
      res = { error: String(e) };
    }
    res = res || {};
    const fc = res.factChecks;
    if (fc && fc.items) fc.items.forEach((it) => {
      it.verdict = C.classifyRating(it.rating);
      it.relevance = C.overlap(state.data.title, it.text);
    });
    state.lookup = res;
    state.loading = false;
    const co = res.corroboration;
    state.result = score({
      corroboration: co && typeof co.count === 'number' ? co : null,
      factChecks: fc && fc.items ? fc.items : null
    });
    state.flagged = C.flagSentences(state.data.title, state.data.paragraphs, fc && fc.items ? fc.items : []);
    render();
    return true;
  }

  api.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'contraste:toggle') {
      if (host && state.result) {
        state.open = !state.open;
        state.shown = 0;
        render();
      } else {
        state.open = true;
        run(true);
      }
    }
  });

  // Webs que cambian de noticia sin recargar la página.
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      state.open = false;
      clearHighlights();
      setTimeout(() => run(false), 1200);
    }
  }, 1500);

  run(false);
})();
