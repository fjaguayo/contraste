// Contraste: proceso en segundo plano.
// Hace las consultas a servicios abiertos (para evitar problemas de CORS en
// las páginas) y guarda los resultados un rato en memoria.

const api = typeof browser !== 'undefined' ? browser : chrome;
const cache = new Map();
const CACHE_MS = 30 * 60 * 1000;
let lastGdelt = 0;

async function fetchJson(url, { timeout = 9000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit' });
    const body = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    try {
      return JSON.parse(body);
    } catch {
      // GDELT responde texto plano cuando se le pide demasiado rápido.
      throw new Error(body.slice(0, 120) || 'Respuesta no válida');
    }
  } finally {
    clearTimeout(t);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function gdeltDate(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

// ¿Lo cuentan otros medios? GDELT indexa noticias de todo el mundo (últimos 3 meses).
async function corroborate(keywords, hostname, publishedAt) {
  const now = Date.now();
  const ref = publishedAt && publishedAt < now ? publishedAt : now;
  if (now - ref > 85 * 864e5) return { skipped: api.i18n.getMessage('co_old_skipped') };

  const start = gdeltDate(Math.max(now - 89 * 864e5, ref - 4 * 864e5));
  const end = gdeltDate(Math.min(now, ref + 5 * 864e5));
  const own = hostname.replace(/^www\./, '');

  const attempt = async (words) => {
    const q = words.map((w) => (/\s/.test(w) ? `"${w}"` : w)).join(' ');
    const wait = 5200 - (Date.now() - lastGdelt);
    if (wait > 0) await sleep(wait);
    lastGdelt = Date.now();
    const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&maxrecords=75&format=json&sort=HybridRel&startdatetime=${start}&enddatetime=${end}`;
    const data = await fetchJson(url, { timeout: 12000 });
    const arts = (data && data.articles) || [];
    const byDomain = new Map();
    for (const a of arts) {
      const d = String(a.domain || '').replace(/^www\./, '');
      if (!d || d === own || d.endsWith('.' + own) || own.endsWith('.' + d)) continue;
      if (!byDomain.has(d)) byDomain.set(d, { domain: d, title: a.title, url: a.url, date: a.seendate });
    }
    return [...byDomain.values()];
  };

  let words = keywords.slice(0, 4);
  let found = await attempt(words);
  if (found.length < 2 && keywords.length > 3) {
    words = keywords.slice(0, 3);
    found = await attempt(words);
  }
  return { count: found.length, sample: found.slice(0, 8), query: words.join(' ') };
}

// Verificaciones publicadas por verificadores (ClaimReview) vía Google Fact Check Tools.
async function factChecks(keywords, lang, apiKey) {
  if (!apiKey) return { skipped: 'nokey' };
  const query = keywords.slice(0, 5).join(' ');
  const params = new URLSearchParams({ query, pageSize: '10', key: apiKey });
  if (lang) params.set('languageCode', lang);
  let data = await fetchJson(`https://factchecktools.googleapis.com/v1alpha1/claims:search?${params}`);
  if ((!data.claims || !data.claims.length) && keywords.length > 3) {
    params.set('query', keywords.slice(0, 3).join(' '));
    data = await fetchJson(`https://factchecktools.googleapis.com/v1alpha1/claims:search?${params}`);
  }
  const out = [];
  for (const c of data.claims || []) {
    for (const r of c.claimReview || []) {
      out.push({
        text: c.text || r.title || '',
        claimant: c.claimant || '',
        rating: r.textualRating || '',
        url: r.url,
        publisher: (r.publisher && (r.publisher.name || r.publisher.site)) || '',
        date: r.reviewDate || c.claimDate || ''
      });
    }
  }
  return { items: out.slice(0, 10) };
}

// Contexto de Wikipedia sobre los nombres que aparecen en el titular.
async function wikipedia(keywords, lang) {
  const l = /^[a-z]{2}$/.test(lang || '') ? lang : 'es';
  const q = keywords.slice(0, 3).join(' ');
  const data = await fetchJson(`https://${l}.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(q)}&limit=3`);
  return {
    items: (data.pages || []).map((p) => ({
      title: p.title,
      description: p.description || '',
      excerpt: String(p.excerpt || '').replace(/<[^>]+>/g, ''),
      url: `https://${l}.wikipedia.org/wiki/${encodeURIComponent(p.key)}`
    }))
  };
}

async function settled(promise) {
  try {
    return await promise;
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
}

async function lookup(msg) {
  const key = JSON.stringify([msg.keywords, msg.hostname, msg.lang]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < CACHE_MS) return hit.v;

  const { apiKey = '', useGdelt = true, useWikipedia = true } = await api.storage.sync.get(['apiKey', 'useGdelt', 'useWikipedia']);
  const [corr, fc, wiki] = await Promise.all([
    useGdelt ? settled(corroborate(msg.keywords, msg.hostname, msg.publishedAt)) : { skipped: 'off' },
    settled(factChecks(msg.keywords, msg.lang, apiKey)),
    useWikipedia ? settled(wikipedia(msg.keywords, msg.lang)) : { skipped: 'off' }
  ]);
  const v = { corroboration: corr, factChecks: fc, wikipedia: wiki };
  // No guardamos errores en caché para poder reintentar.
  if (!corr.error && !fc.error) cache.set(key, { t: Date.now(), v });
  return v;
}

// ---------- Pruebas para cada afirmación concreta ----------

// Wikipedia: el primer resultado de búsqueda con su resumen.
async function wikiEvidence(query, lang) {
  const l = /^[a-z]{2}$/.test(lang || '') ? lang : 'es';
  const data = await fetchJson(`https://${l}.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=2`);
  const out = [];
  for (const p of (data.pages || []).slice(0, 2)) {
    let extract = '';
    try {
      const sum = await fetchJson(`https://${l}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(p.key)}`);
      extract = sum.extract || '';
    } catch { /* sin resumen: usamos el fragmento de la búsqueda */ }
    out.push({
      title: p.title,
      description: p.description || '',
      excerpt: String(p.excerpt || '').replace(/<[^>]+>/g, ''),
      extract: extract.slice(0, 700),
      url: `https://${l}.wikipedia.org/wiki/${encodeURIComponent(p.key)}`
    });
  }
  return out;
}

async function evidence(msg) {
  const { apiKey = '', useWikipedia = true, consent = null } = await api.storage.sync.get(['apiKey', 'useWikipedia', 'consent']);
  if (consent !== true) return { skipped: 'noconsent' };
  const claims = (msg.claims || []).slice(0, 5);
  const results = [];
  for (const c of claims) {
    const words = String(c.query || '').split(/\s+/).filter(Boolean);
    const ck = 'ev|' + c.query + '|' + msg.lang;
    const hit = cache.get(ck);
    if (hit && Date.now() - hit.t < CACHE_MS) { results.push(hit.v); continue; }
    const [fc, wiki] = await Promise.all([
      settled(factChecks(words, msg.lang, apiKey)),
      useWikipedia ? settled(wikiEvidence(words.slice(0, 4).join(' '), msg.lang)) : []
    ]);
    const v = {
      factChecks: (fc && fc.items) || [],
      wikipedia: Array.isArray(wiki) ? wiki : [],
      errors: [fc && fc.error, wiki && wiki.error].filter(Boolean),
      noKey: !!(fc && fc.skipped === 'nokey')
    };
    if (!v.errors.length) cache.set(ck, { t: Date.now(), v });
    results.push(v);
  }
  return { results };
}

api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'contraste:evidence') {
    evidence(msg).then(sendResponse, (e) => sendResponse({ error: String(e) }));
    return true;
  }
  if (msg && msg.type === 'contraste:lookup') {
    lookup(msg).then(sendResponse, (e) => sendResponse({ error: String(e) }));
    return true; // respuesta asíncrona
  }
  if (msg && msg.type === 'contraste:testkey') {
    const params = new URLSearchParams({ query: 'vacuna', pageSize: '1', key: msg.key || '' });
    fetchJson(`https://factchecktools.googleapis.com/v1alpha1/claims:search?${params}`)
      .then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
  }
  if (msg && msg.type === 'contraste:options') {
    api.runtime.openOptionsPage();
  }
  return false;
});

// Pulsar el icono de la barra muestra u oculta el panel en cualquier página.
api.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;
  try {
    await api.tabs.sendMessage(tab.id, { type: 'contraste:toggle' });
  } catch {
    // Páginas internas del navegador (chrome://, tienda de extensiones...) no admiten scripts.
  }
});

// Al instalar, abrir las opciones: la clave de Google Fact Check es obligatoria.
api.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') api.runtime.openOptionsPage();
});
