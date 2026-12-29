// Contraste: proceso en segundo plano.
// Hace las consultas a servicios abiertos (para evitar problemas de CORS en
// las páginas) y guarda los resultados un rato en memoria.
// Las consultas en sí están en lookup.js, compartido con la versión web.

// Chrome (service worker) carga lookup.js aquí; Firefox lo carga desde el manifest.
if (typeof importScripts === 'function' && !(globalThis.Contraste && globalThis.Contraste.lookupSources)) {
  importScripts('lookup.js');
}

const api = typeof browser !== 'undefined' ? browser : chrome;
const C = globalThis.Contraste;
const cache = new Map();
const CACHE_MS = 30 * 60 * 1000;

async function lookup(msg) {
  const key = JSON.stringify([msg.keywords, msg.hostname, msg.lang]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < CACHE_MS) return hit.v;

  const opts = await api.storage.sync.get(['apiKey', 'useGdelt', 'useWikipedia']);
  const v = await C.lookupSources(msg, opts);
  // No guardamos errores en caché para poder reintentar.
  if (!v.corroboration.error && !v.factChecks.error) cache.set(key, { t: Date.now(), v });
  return v;
}

// ---------- Pruebas para cada afirmación concreta ----------
// La búsqueda en sí (C.claimEvidence) está en lookup.js. Aquí solo se guardan
// los resultados un rato.

async function evidence(msg) {
  const { apiKey = '', useWikipedia = true, consent = null } = await api.storage.sync.get(['apiKey', 'useWikipedia', 'consent']);
  if (consent !== true) return { skipped: 'noconsent' };
  const claims = (msg.claims || []).slice(0, 5);
  const results = [];
  for (const c of claims) {
    const ck = 'ev|' + c.query + '|' + msg.lang;
    const hit = cache.get(ck);
    if (hit && Date.now() - hit.t < CACHE_MS) { results.push(hit.v); continue; }
    const v = await C.claimEvidence(c, msg.lang, { apiKey, useWikipedia });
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
    C.testFactCheckKey(msg.key)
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
