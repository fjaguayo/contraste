// Contraste, versión web (para Chrome en el móvil y cualquier navegador).
// Recibe el enlace de una noticia (compartido desde Chrome o pegado), la lee a
// través del lector y muestra el mismo análisis que la extensión.
(function () {
  const C = globalThis.Contraste;
  const CONFIG = C.WEB_CONFIG || {};
  const STORE = 'contraste:ajustes';
  const DEFAULTS = { apiKey: '', readerUrl: '', consent: null, useGdelt: true, useWikipedia: true, trusted: '', blocked: '' };
  const app = document.getElementById('app');

  // ---------- Idioma ----------

  function pickLocale() {
    const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'es']).map((l) => String(l).toLowerCase());
    for (const l of langs) {
      if (l.startsWith('es')) return 'es';
      if (l.startsWith('en')) return 'en';
      if (l === 'pt-br') return 'pt_BR';
      if (l.startsWith('pt')) return 'pt_PT';
    }
    return 'es';
  }
  const LOCALE = pickLocale();
  const UI_LANG = LOCALE.slice(0, 2);
  const WEB = (C.WEB_MESSAGES[UI_LANG] || C.WEB_MESSAGES.es);
  const t = (key, ...subs) => {
    if (WEB[key] != null) {
      const flat = subs.flat().map(String);
      return WEB[key].replace(/\$(\d)/g, (_, n) => (flat[n - 1] != null ? flat[n - 1] : ''));
    }
    return C.t(key, ...subs);
  };

  async function loadMessages() {
    try {
      const res = await fetch(`_locales/${LOCALE}/messages.json`);
      C.MESSAGES = await res.json();
    } catch {
      C.MESSAGES = {};
    }
    document.documentElement.lang = UI_LANG;
  }

  // ---------- Ajustes (solo en este navegador) ----------

  function getSettings() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { return { ...DEFAULTS }; }
  }
  function saveSettings(s) {
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* modo privado */ }
  }
  const readerOf = (s) => String(s.readerUrl || CONFIG.readerUrl || '').trim().replace(/\/+$/, '');
  const viaReader = (reader) => (u) => `${reader}/?url=${encodeURIComponent(u)}`;

  // ---------- Utilidades de interfaz ----------

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'href') {
        try { const u = new URL(v, location.href); if (/^https?:$/.test(u.protocol)) el.href = u.href; } catch { /* nada */ }
      } else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v);
    }
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const link = (url, text) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);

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
  function logo(size) {
    return svg('svg', { width: size, height: size, viewBox: '0 0 100 100', 'aria-hidden': 'true' },
      svg('circle', { cx: 50, cy: 50, r: 47, fill: '#E3ECFB' }),
      svg('path', { d: 'M50 3 A47 47 0 0 0 50 97 Z', fill: '#1A5FD0' }),
      svg('polyline', { points: '27,52 43,68 50,60.6', fill: 'none', stroke: '#fff', 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      svg('polyline', { points: '50,60.6 74,35', fill: 'none', stroke: '#1A5FD0', 'stroke-width': 12, 'stroke-linecap': 'round' }));
  }
  const levelOf = (v) => (v >= 70 ? 'high' : v >= 45 ? 'mid' : 'low');
  let anim = 0;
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
      paint(from + (target - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  // ---------- Estado ----------

  const state = { view: 'home', data: null, result: null, lookup: null, loading: false, flagged: [], shown: 0, notes: [], url: '', pasteOpen: false, claims: null, extra: {} };
  let installPrompt = null;
  let runId = 0;

  // ---------- Entrada: enlace compartido o pegado ----------

  const firstUrl = (s) => (String(s || '').match(/https?:\/\/[^\s<>"']+/i) || [''])[0].replace(/[).,;]+$/, '');

  // Palabras del final de la dirección (".../gobierno-aprueba-subida-salario.html").
  function titleFromSlug(u) {
    try {
      const parts = new URL(u).pathname.split('/').filter(Boolean);
      const slug = parts.reverse().find((p) => /[a-z]{3,}[-_][a-z]{3,}/i.test(p)) || '';
      return decodeURIComponent(slug).replace(/\.(s?html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ').replace(/\b\d{5,}\b/g, '').trim();
    } catch { return ''; }
  }

  function cleanSharedTitle(title, host) {
    let s = String(title || '').replace(/\s+/g, ' ').trim();
    if (/^https?:\/\//i.test(s)) return '';
    s = s.replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, '');
    if (host && C.normalize(s) === C.normalize(host)) return '';
    return s;
  }

  // ---------- Análisis ----------

  const listHas = (txt, hostname) => C.matchDomain(hostname, String(txt || '').split(/[\s,]+/).map((s) => s.trim().replace(/^www\./, '')).filter(Boolean));

  function score(extra) {
    const d = state.data;
    const s = getSettings();
    return C.computeScore({
      hostname: d.hostname,
      isHttps: d.isHttps,
      title: d.title,
      hasAuthor: !!d.author,
      hasDate: !!d.publishedAt,
      publishedAt: d.publishedAt,
      outboundDomains: d.outboundDomains,
      language: C.analyzeLanguage(d.title, d.text),
      userTrusted: !!(d.hostname && listHas(s.trusted, d.hostname)),
      userBlocked: !!(d.hostname && listHas(s.blocked, d.hostname)),
      partial: d.partial || null,
      claims: state.claims && state.claims.phase === 'done' ? state.claims.list : null,
      ...state.extra,
      ...extra
    });
  }

  async function readPage(url, reader) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(viaReader(reader)(url), { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const finalUrl = res.headers.get('X-Final-Url') || url;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return C.extractArticle(doc, finalUrl);
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('tiempo agotado');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  function dataFromText(text, url, sharedTitle) {
    const lines = String(text || '').split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    let host = '', https = true;
    try { const u = new URL(url); host = u.hostname.replace(/^www\./, ''); https = u.protocol === 'https:'; } catch { /* sin enlace */ }
    const title = sharedTitle || (lines[0] && lines[0].length < 220 ? lines.shift() : '');
    const paragraphs = lines.map((l) => ({ text: l, hasLink: false }));
    return {
      title, text: paragraphs.map((p) => p.text).join('\n'), paragraphs, author: '', publishedAt: null,
      hostname: host, isHttps: https, outboundDomains: 0, imageUrl: '', lang: guessLang(title + ' ' + lines.join(' ')),
      partial: paragraphs.length ? 'text' : 'title', isArticle: true
    };
  }

  // Idioma aproximado de un texto suelto (para elegir verificadores y Wikipedia).
  function guessLang(s) {
    const n = ' ' + C.normalize(s) + ' ';
    const count = (re) => (n.match(re) || []).length;
    const es = count(/ (el|los|las|del|que|por|una|para|con|segun) /g);
    const pt = count(/ (os|as|do|da|dos|das|que|uma|para|com|nao|segundo) /g);
    const en = count(/ (the|and|of|to|that|for|with|is|was) /g);
    if (en > es && en > pt) return 'en';
    if (pt > es) return 'pt';
    return es || !en ? UI_LANG : 'en';
  }

  async function analyze({ url = '', sharedTitle = '', pasted = '' }) {
    const my = ++runId;
    const s = getSettings();
    const reader = readerOf(s);
    state.view = 'result';
    state.url = url;
    state.notes = [];
    state.lookup = null;
    state.result = null;
    state.claims = null;
    state.extra = {};
    state.flagged = [];
    state.shown = 0;
    state.loading = true;
    render();

    let host = '';
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { /* sin enlace */ }
    const title = cleanSharedTitle(sharedTitle, host);

    let data = null;
    if (pasted.trim()) {
      data = dataFromText(pasted, url, '');
    } else if (url && reader) {
      try {
        data = await readPage(url, reader);
        data.paraEls = null;
        if (data.paragraphs.length < 2 || data.text.split(/\s+/).length < 60) {
          // Muro de pago o página que se monta con JavaScript: casi no hay texto.
          data.partial = 'title';
          data.title = data.title || title || titleFromSlug(url);
          state.pasteOpen = true;
        } else if (!data.isArticle) {
          state.notes.push(t('w_not_article'));
        }
      } catch (e) {
        state.notes.push(t('w_read_failed', (e && e.message) || e));
        state.pasteOpen = true;
      }
    } else if (url) {
      state.notes.push(t('w_no_reader'));
      state.pasteOpen = true;
    }
    if (my !== runId) return;
    if (!data) data = dataFromText('', url, title || titleFromSlug(url));
    if (!data.title) {
      state.view = 'home';
      state.loading = false;
      state.error = t('w_need_input');
      render();
      return;
    }
    state.data = data;
    state.result = score({});
    state.flagged = C.flagSentences(data.title, data.paragraphs, []);
    state.loading = s.consent === true;
    render();
    if (s.consent === true) await Promise.all([doLookup(my), checkClaims(my)]);
  }

  // Datos comprobados (claims.js): en el móvil no hay IA de Chrome, así que solo
  // hay veredicto cuando un verificador ya comprobó algo muy parecido.
  async function checkClaims(my) {
    const s = getSettings();
    if (s.consent !== true || !state.data) return;
    const d = state.data;
    const list = C.extractClaims(d.title, d.paragraphs, 5).map((c) => Object.assign(c, { verdict: 'pending', sources: [] }));
    state.claims = { phase: list.length ? 'evidence' : 'done', list };
    render();
    if (!list.length) return;
    const results = [];
    for (const c of list) {
      try { results.push(await C.claimEvidence(c, d.lang, { apiKey: s.apiKey, useWikipedia: s.useWikipedia })); }
      catch (e) { results.push({ factChecks: [], wikipedia: [], errors: [String(e)] }); }
    }
    if (my !== runId) return;
    state.claims.noKey = results.some((r) => r.noKey);
    list.forEach((c, i) => {
      c.evidence = C.evidenceList(results[i] || {});
      Object.assign(c, C.judgeWithoutModel(c, c.evidence));
    });
    state.claims.phase = 'done';
    if (state.result) state.result = score({});
    render();
  }

  const VERDICT_CLASS = { supported: 'v-true', contradicted: 'v-false', misleading: 'v-mixed', unverifiable: 'v-none', pending: 'v-none' };

  function claimsSection() {
    const parts = [h('h3', {}, t('cl_title'))];
    const cl = state.claims;
    const box = () => h('section', { class: 'claims-sec' }, parts);
    if (getSettings().consent !== true) { parts.push(h('p', { class: 'muted small' }, t('cl_needs_consent'))); return box(); }
    if (!cl) { parts.push(h('p', { class: 'muted small' }, t('cl_loading'))); return box(); }
    if (!cl.list.length) { parts.push(h('p', { class: 'muted small' }, t('cl_none'))); return box(); }
    if (cl.phase === 'evidence') parts.push(h('p', { class: 'muted small' }, t('cl_searching')));
    const ORDER = { contradicted: 0, misleading: 1, supported: 2, pending: 3, unverifiable: 4 };
    const sorted = [...cl.list].sort((a, z) => (ORDER[a.verdict] ?? 5) - (ORDER[z.verdict] ?? 5));
    parts.push(h('ol', { class: 'claims' }, sorted.map((c) => {
      const q = encodeURIComponent(c.query || c.text);
      return h('li', { class: `claim ${VERDICT_CLASS[c.verdict] || 'v-none'}` },
        h('span', { class: 'badge' }, t('cl_v_' + c.verdict)),
        h('blockquote', {}, c.text),
        c.facts ? h('p', {}, h('strong', {}, t('cl_facts') + ' '), c.facts) : null,
        c.verdict === 'unverifiable' ? h('p', { class: 'muted small' }, t('cl_unverifiable_hint')) : null,
        c.sources && c.sources.length ? h('p', { class: 'small claim-sources' }, t('cl_sources') + ' ',
          c.sources.map((src, i) => [i ? ' · ' : '', link(src.url, src.title)])) : null,
        c.verdict === 'unverifiable' ? h('div', { class: 'claim-actions' },
          link(`https://toolbox.google.com/factcheck/explorer/search/${q};hl=${UI_LANG}`, t('cl_search_yourself'))) : null);
    })));
    parts.push(h('p', { class: 'muted small' }, t('cl_how_noai'), cl.noKey ? [' ', t('cl_nokey')] : null));
    return box();
  }

  async function doLookup(my) {
    const s = getSettings();
    const reader = readerOf(s);
    state.loading = true;
    render();
    const d = state.data;
    let res;
    try {
      res = await C.lookupSources({
        keywords: C.extractKeywords(d.title, 6),
        hostname: d.hostname,
        lang: d.lang,
        publishedAt: d.publishedAt
      }, {
        apiKey: s.apiKey,
        useGdelt: s.useGdelt,
        useWikipedia: s.useWikipedia,
        // GDELT no siempre deja que una web lo consulte directamente: si hay lector, va por él.
        gdeltVia: reader ? viaReader(reader) : null
      });
    } catch (e) {
      res = { error: String(e) };
    }
    if (my !== runId) return;
    const fc = res.factChecks;
    if (fc && fc.items) fc.items.forEach((it) => {
      it.verdict = C.classifyRating(it.rating);
      it.relevance = C.overlap(d.title, it.text);
    });
    state.lookup = res;
    state.loading = false;
    const co = res.corroboration;
    state.extra = {
      corroboration: co && typeof co.count === 'number' ? co : null,
      factChecks: fc && fc.items ? fc.items : null
    };
    state.result = score({});
    state.flagged = C.flagSentences(d.title, d.paragraphs, fc && fc.items ? fc.items : []);
    render();
  }

  // ---------- Vistas ----------

  function topBar(back) {
    return h('header', { class: 'topbar' },
      back
        ? h('button', { class: 'icon-btn', 'aria-label': t('w_back'), onclick: goHome }, '←')
        : h('span', { class: 'icon-spacer' }),
      h('div', { class: 'brand' }, logo(26), h('span', {}, 'Contraste')),
      state.view === 'settings'
        ? h('span', { class: 'icon-spacer' })
        : h('button', { class: 'icon-btn', 'aria-label': t('w_settings'), title: t('w_settings'), onclick: () => { state.prev = state.view; state.view = 'settings'; render(); } }, '⚙'));
  }

  function goHome() {
    runId++;
    state.view = 'home';
    state.error = '';
    history.replaceState(null, '', location.pathname);
    render();
  }

  function inputForm() {
    const urlIn = h('input', { type: 'url', id: 'url', inputmode: 'url', autocomplete: 'off', placeholder: t('w_url_placeholder'), value: state.url || '' });
    const txt = h('textarea', { id: 'pasted', rows: 8, placeholder: '' });
    const details = h('details', { class: 'paste', open: state.pasteOpen || null },
      h('summary', {}, t('w_paste_toggle')),
      h('label', { for: 'pasted' }, t('w_text_label')), txt);
    const err = h('p', { class: 'error', role: 'alert' }, state.error || '');
    return h('form', {
      class: 'ask',
      onsubmit: (e) => {
        e.preventDefault();
        const raw = urlIn.value.trim();
        const url = raw ? firstUrl(raw.startsWith('http') ? raw : 'https://' + raw) : '';
        if (raw && !url) { err.textContent = t('w_bad_url'); return; }
        if (!url && !txt.value.trim()) { err.textContent = t('w_need_input'); return; }
        state.error = '';
        state.pasteOpen = false;
        analyze({ url, pasted: txt.value });
      }
    },
    h('label', { for: 'url' }, t('w_url_label')),
    h('div', { class: 'row' }, urlIn, h('button', { class: 'primary', type: 'submit' }, t('w_analyze'))),
    details, err);
  }

  function homeView() {
    const how = h('section', { class: 'how' },
      h('h3', {}, t('w_how_title')),
      h('ol', {}, h('li', {}, t('w_how_1')), h('li', {}, t('w_how_2')), h('li', {}, t('w_how_3'))),
      installPrompt ? h('button', { class: 'primary install', onclick: install }, t('w_install')) : null);
    return h('main', { class: 'page' },
      topBar(false),
      h('p', { class: 'lead' }, t('w_tagline')),
      navigator.onLine === false ? h('p', { class: 'note' }, t('w_offline')) : null,
      inputForm(),
      how,
      footer());
  }

  function footer() {
    return h('footer', { class: 'foot' },
      h('p', {}, t('w_footer')),
      h('p', {}, link('https://github.com/fjaguayo/contraste', 'GitHub'), ' · ',
        link('https://github.com/fjaguayo/contraste/blob/main/PRIVACIDAD.md', t('w_privacy'))));
  }

  async function install() {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch { /* nada */ }
    installPrompt = null;
    render();
  }

  function consentBox() {
    const set = (v) => {
      const s = getSettings();
      s.consent = v;
      saveSettings(s);
      if (v) { doLookup(runId); checkClaims(runId); } else render();
    };
    return h('div', { class: 'consent' },
      h('h3', {}, t('consent_title')),
      h('p', {}, t('w_consent_text')),
      h('div', { class: 'consent-actions' },
        h('button', { class: 'primary', onclick: () => set(true) }, t('consent_yes')),
        h('button', { class: 'secondary', onclick: () => set(false) }, t('w_consent_no'))),
      h('p', { class: 'muted small' }, t('consent_hint')));
  }

  function resultView() {
    const s = getSettings();
    const r = state.result;
    const d = state.data;
    if (!r) {
      return h('main', { class: 'page' }, topBar(true),
        h('div', { class: 'reading' }, h('div', { class: 'spinner', 'aria-hidden': 'true' }), h('p', {}, t('w_reading')),
          state.url ? h('p', { class: 'muted small url' }, state.url) : null));
    }
    const L = state.lookup || {};
    const fc = L.factChecks;
    const consent = s.consent;
    const noKey = fc && fc.skipped === 'nokey';

    const ringFg = svg('circle', { cx: 64, cy: 64, r: RING_R, class: 'ring-fg low', fill: 'none', 'stroke-width': 12, 'stroke-linecap': 'round',
      'stroke-dasharray': String(RING_C), 'stroke-dashoffset': String(RING_C), transform: 'rotate(-90 64 64)' });
    const num = h('strong', { class: 'big-num' }, `${Math.round(state.shown)}%`);
    const verdict = h('div', { class: `verdict ${levelOf(state.shown)}` }, r.label);
    const sub = state.loading ? t('sub_loading') : noKey ? t('sub_nokey') : consent !== true ? t('sub_local') : t('sub_done');
    const hero = h('div', { class: 'hero' },
      h('div', { class: 'gauge-wrap' },
        svg('svg', { width: 168, height: 168, viewBox: '0 0 128 128', role: 'img', 'aria-label': t('gauge_aria', r.score) },
          svg('circle', { cx: 64, cy: 64, r: RING_R, class: 'ring-bg', fill: 'none', 'stroke-width': 12 }), ringFg),
        h('div', { class: 'gauge-num' }, num, h('span', { class: 'gauge-cap' }, t('gauge_cap')))),
      verdict,
      h('div', { class: 'muted small center' }, sub));

    const what = h('div', { class: 'what' },
      h('div', { class: 'what-title' }, d.title),
      h('div', { class: 'muted small' }, [d.hostname, d.author].filter(Boolean).join(' · ')),
      state.url ? link(state.url, t('w_open_original')) : null);

    const setup = noKey && consent === true ? h('div', { class: 'setup' },
      h('strong', {}, t('setup_title')),
      h('p', {}, t('setup_text')),
      h('button', { class: 'primary', onclick: () => { state.prev = 'result'; state.view = 'settings'; render(); } }, t('setup_btn'))) : null;

    let flaggedSection;
    if (!state.flagged.length) {
      flaggedSection = h('p', { class: 'muted' }, state.loading ? t('flagged_loading') : t('flagged_none'));
    } else {
      flaggedSection = h('ol', { class: 'flagged' }, state.flagged.map((it) => h('li', { class: `flag ${it.severity >= 10 ? 'sev-high' : it.severity >= 5 ? 'sev-mid' : 'sev-low'}` },
        h('div', { class: 'flag-where' }, it.para === -1 ? t('where_title') : t('where_para', it.para + 1)),
        h('blockquote', {}, h('mark', {}, it.text)),
        h('ul', { class: 'why' }, it.reasons.map((re) => h('li', { class: re.strong ? 'strong' : '' },
          re.text, re.url ? [' ', link(re.url, t('see_check'))] : null))))));
    }

    let fcList;
    if (consent !== true) fcList = h('p', { class: 'muted small' }, t('fc_disabled'));
    else if (!fc) fcList = h('p', { class: 'muted small' }, t('fc_loading'));
    else if (fc.skipped === 'nokey') fcList = h('p', { class: 'muted small' }, t('fc_pending_key'));
    else if (fc.error) fcList = h('p', { class: 'muted small' }, t('fc_error', fc.error));
    else if (!fc.items.length) fcList = h('p', { class: 'muted small' }, t('fc_empty'));
    else fcList = h('ul', { class: 'cards' }, fc.items.map((it) => h('li', { class: `card v-${it.verdict}` },
      h('div', { class: 'card-top' }, h('span', { class: 'rating' }, it.rating || t('fc_no_rating')), h('span', { class: 'muted' }, it.publisher)),
      h('div', {}, it.text),
      it.relevance < 0.34 ? h('div', { class: 'muted small' }, t('fc_maybe_unrelated')) : null,
      link(it.url, t('fc_read')))));

    let coList = null;
    const co = L.corroboration;
    if (consent === true) {
      if (!co) coList = h('p', { class: 'muted small' }, t('co_loading'));
      else if (co.skipped === 'off') coList = h('p', { class: 'muted small' }, t('co_off'));
      else if (co.skipped) coList = h('p', { class: 'muted small' }, co.skipped);
      else if (co.error) coList = h('p', { class: 'muted small' }, t('co_error', co.error));
      else if (!co.count) coList = h('p', { class: 'muted small' }, t('co_empty'));
      else coList = h('ul', { class: 'links' }, co.sample.map((a) => h('li', {}, h('span', { class: 'domain' }, a.domain), link(a.url, a.title || a.url))));
    }

    const w = L.wikipedia;
    const wikiList = w && w.items && w.items.length ? h('ul', { class: 'links' }, w.items.map((p) => h('li', {},
      link(p.url, p.title), p.description ? h('span', { class: 'muted' }, ` · ${p.description}`) : null))) : null;

    const q = C.extractKeywords(d.title, 5).join(' ') || d.title;
    const sources = h('section', { class: 'sources' },
      h('h3', {}, t('sources_title')),
      h('h4', {}, t('h_checks')), fcList,
      coList ? [h('h4', {}, t('h_coverage')), coList] : null,
      wikiList ? [h('h4', {}, t('h_wiki')), wikiList] : null,
      h('h4', {}, t('h_search')),
      h('ul', { class: 'chips' }, C.searchLinks(q, d.lang, d.imageUrl).map(([label, u]) => h('li', {}, link(u, label)))),
      h('p', { class: 'credits' }, t('credits_data') + ' ', link('https://www.gdeltproject.org/', 'GDELT Project'), ' · ',
        link('https://www.wikipedia.org/', 'Wikipedia'), ' (CC BY-SA) · ', link('https://toolbox.google.com/factcheck/explorer', 'Google Fact Check')));

    const groups = {};
    r.factors.forEach((f) => (groups[f.group] = groups[f.group] || []).push(f));
    const factorList = h('div', { class: 'factors' }, Object.entries(groups).map(([g, fs]) => h('div', { class: 'group' },
      h('h4', {}, t(g)),
      h('ul', {}, fs.map((f) => h('li', { class: f.delta > 0 ? 'pos' : f.delta < 0 ? 'neg' : 'neu' },
        h('span', { class: 'delta' }, f.delta > 0 ? `+${f.delta}` : f.delta < 0 ? `${f.delta}` : '·'), h('span', {}, f.detail)))))));

    const notes = state.notes.concat(r.warnings);
    const panel = h('div', { class: 'panel' },
      hero,
      what,
      notes.length ? h('div', { class: 'warnings' }, notes.map((n) => h('p', {}, n))) : null,
      d.partial === 'title' ? h('details', { class: 'paste inline', open: state.pasteOpen || null },
        h('summary', {}, t('w_paste_toggle')),
        (() => {
          const ta = h('textarea', { rows: 8, 'aria-label': t('w_text_label'), placeholder: t('w_text_label') });
          return [ta, h('button', { class: 'primary', onclick: () => ta.value.trim() && analyze({ url: state.url, pasted: (d.title ? d.title + '\n' : '') + ta.value }) }, t('w_analyze'))];
        })()) : null,
      consent == null ? consentBox() : null,
      setup,
      claimsSection(),
      h('section', {}, h('h3', {}, t('flagged_title')), flaggedSection),
      sources,
      h('details', {}, h('summary', {}, t('why_title')), factorList),
      h('footer', { class: 'notice' },
        h('strong', {}, t('notice_title')),
        h('p', {}, t('notice_text'))));

    const view = h('main', { class: 'page' }, topBar(true), panel,
      h('button', { class: 'secondary wide', onclick: goHome }, t('w_new')),
      footer());
    requestAnimationFrame(() => animateGauge(ringFg, num, verdict, r.score));
    return view;
  }

  function settingsView() {
    const s = getSettings();
    const status = h('p', { class: 'hint', role: 'status' });
    const keyStatus = h('p', { class: 'hint', role: 'status' });
    const f = {
      apiKey: h('input', { type: 'password', id: 'apiKey', placeholder: 'AIza...', autocomplete: 'off', spellcheck: 'false', value: s.apiKey }),
      consent: h('input', { type: 'checkbox', id: 'consent', checked: s.consent === true }),
      useGdelt: h('input', { type: 'checkbox', id: 'useGdelt', checked: s.useGdelt }),
      useWikipedia: h('input', { type: 'checkbox', id: 'useWikipedia', checked: s.useWikipedia }),
      readerUrl: h('input', { type: 'url', id: 'readerUrl', placeholder: CONFIG.readerUrl || 'https://…', value: s.readerUrl, autocomplete: 'off' }),
      trusted: h('textarea', { id: 'trusted', rows: 4, placeholder: 'example.com' }),
      blocked: h('textarea', { id: 'blocked', rows: 4, placeholder: 'example.com' })
    };
    f.trusted.value = s.trusted;
    f.blocked.value = s.blocked;
    const html = (key) => { const p = h('li'); p.innerHTML = sanitize(t(key)); return p; };
    const cleanList = (txt) => txt.split(/[\s,]+/)
      .map((x) => x.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''))
      .filter(Boolean).join('\n');

    const save = () => {
      const n = {
        ...s,
        apiKey: f.apiKey.value.trim(),
        consent: f.consent.checked ? true : (s.consent === null && !f.consent.checked ? null : false),
        useGdelt: f.useGdelt.checked,
        useWikipedia: f.useWikipedia.checked,
        readerUrl: f.readerUrl.value.trim(),
        trusted: cleanList(f.trusted.value),
        blocked: cleanList(f.blocked.value)
      };
      saveSettings(n);
      f.trusted.value = n.trusted;
      f.blocked.value = n.blocked;
      status.textContent = t('w_saved');
      setTimeout(() => (status.textContent = ''), 2000);
    };

    return h('main', { class: 'page settings' },
      h('header', { class: 'topbar' },
        h('button', { class: 'icon-btn', 'aria-label': t('w_back'), onclick: () => {
          state.view = state.prev === 'result' && state.data ? 'result' : 'home';
          if (state.view === 'result') {
            // Repetir el análisis con los ajustes nuevos (clave, listas...).
            if (state.lookup || getSettings().consent === true) analyze({ url: state.url, pasted: state.data.partial === 'text' ? [state.data.title, state.data.text].join('\n') : '' });
            else render();
          } else render();
        } }, '←'),
        h('div', { class: 'brand' }, logo(26), h('span', {}, t('w_set_title'))),
        h('span', { class: 'icon-spacer' })),
      h('section', { class: 'card-box required' },
        h('h2', {}, t('opt_step1_title')),
        h('p', {}, t('opt_step1_text')),
        h('ol', { class: 'steps' }, html('opt_li1'), html('opt_li2'), html('opt_li3'), html('opt_li4')),
        h('div', { class: 'row' }, f.apiKey, h('button', { type: 'button', class: 'secondary', onclick: async () => {
          const key = f.apiKey.value.trim();
          if (!key) { keyStatus.className = 'hint err'; keyStatus.textContent = t('key_empty'); return; }
          keyStatus.className = 'hint'; keyStatus.textContent = t('key_testing');
          try { await C.testFactCheckKey(key); keyStatus.className = 'hint ok'; keyStatus.textContent = t('key_ok'); }
          catch (e) { keyStatus.className = 'hint err'; keyStatus.textContent = t('key_fail', (e && e.message) || e); }
        } }, t('opt_test'))),
        keyStatus,
        h('p', { class: 'hint' }, t('w_set_key_hint'))),
      h('section', { class: 'card-box' },
        h('h2', {}, t('w_set_sources')),
        h('label', { class: 'check' }, f.consent, h('span', {}, t('w_set_consent'))),
        h('label', { class: 'check' }, f.useGdelt, h('span', {}, t('opt_gdelt'))),
        h('label', { class: 'check' }, f.useWikipedia, h('span', {}, t('opt_wiki')))),
      h('section', { class: 'card-box' },
        h('h2', {}, t('w_set_lists')),
        h('label', { for: 'trusted' }, t('opt_trusted')), f.trusted,
        h('label', { for: 'blocked' }, t('opt_blocked')), f.blocked,
        h('p', { class: 'hint' }, t('opt_list_placeholder'))),
      h('section', { class: 'card-box' },
        h('h2', {}, t('w_set_reader')),
        f.readerUrl,
        h('p', { class: 'hint' }, t('w_set_reader_hint'))),
      h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: save }, t('opt_save')), status),
      h('section', { class: 'card-box' },
        h('h2', {}, t('opt_about_title')),
        h('p', {}, t('opt_about_text'))),
      footer());
  }

  // Los textos de las opciones traen enlaces y negritas: solo dejamos esas etiquetas.
  function sanitize(htmlText) {
    const tpl = document.createElement('template');
    tpl.innerHTML = htmlText;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 1) {
          const tag = n.tagName.toLowerCase();
          if (!['a', 'strong', 'code', 'em'].includes(tag)) { n.replaceWith(document.createTextNode(n.textContent)); return; }
          [...n.attributes].forEach((a) => { if (!(tag === 'a' && a.name === 'href')) n.removeAttribute(a.name); });
          if (tag === 'a') {
            if (!/^https:\/\//.test(n.getAttribute('href') || '')) n.removeAttribute('href');
            n.setAttribute('target', '_blank');
            n.setAttribute('rel', 'noopener noreferrer');
          }
          walk(n);
        }
      });
    };
    walk(tpl.content);
    return tpl.innerHTML;
  }

  function render() {
    const view = state.view === 'result' ? resultView() : state.view === 'settings' ? settingsView() : homeView();
    app.replaceChildren(view);
  }

  // ---------- Arranque ----------

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    if (state.view === 'home') render();
  });
  window.addEventListener('appinstalled', () => { installPrompt = null; if (state.view === 'home') render(); });

  async function start() {
    await loadMessages();
    document.title = 'Contraste · ' + (C.MESSAGES.ext_name ? C.MESSAGES.ext_name.message.replace(/^Contraste:\s*/, '') : '');
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo sin conexión */ });

    // Lo que llega al compartir desde Chrome: ?title=…&text=…&url=…
    // Chrome en Android suele poner el enlace en "text" y no en "url".
    const p = new URLSearchParams(location.search);
    const url = firstUrl(p.get('url')) || firstUrl(p.get('text'));
    if (url) {
      const text = String(p.get('text') || '').replace(url, '').trim();
      analyze({ url, sharedTitle: p.get('title') || text });
    } else if ((p.get('text') || '').trim().length > 40) {
      analyze({ pasted: p.get('text') });
    } else {
      render();
    }
  }
  start();
})();
