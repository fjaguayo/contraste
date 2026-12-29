const api = typeof browser !== 'undefined' ? browser : chrome;
const DEFAULTS = { autoShow: true, autoOpen: false, onlyKnown: false, apiKey: '', useGdelt: true, useWikipedia: true, trusted: '', blocked: '', hiddenSites: '', consent: null, localAi: null };
const $ = (id) => document.getElementById(id);
const t = (key, ...subs) => api.i18n.getMessage(key, subs.map(String)) || key;

// Textos en el idioma del navegador. Los que llevan enlaces vienen de nuestros propios archivos de idioma.
document.documentElement.lang = api.i18n.getUILanguage().slice(0, 2);
document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder) + '\nexample.com'; });

let loaded = {};
async function load() {
  const s = Object.assign({}, DEFAULTS, await api.storage.sync.get(Object.keys(DEFAULTS)));
  loaded = s;
  for (const [k, v] of Object.entries(s)) {
    const el = $(k);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = v === true || (k !== 'consent' && k !== 'localAi' && !!v);
    else el.value = v;
  }
}

const cleanList = (txt) => txt.split(/[\s,]+/)
  .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''))
  .filter(Boolean)
  .join('\n');

async function save() {
  const s = {};
  for (const k of Object.keys(DEFAULTS)) {
    const el = $(k);
    s[k] = el.type === 'checkbox' ? el.checked : el.value.trim();
  }
  // Sin tocar la casilla, la pregunta de la IA sigue pendiente (se ofrece en el panel).
  if (!s.localAi && loaded.localAi === null) s.localAi = null;
  s.trusted = cleanList(s.trusted);
  s.blocked = cleanList(s.blocked);
  s.hiddenSites = cleanList(s.hiddenSites);
  await api.storage.sync.set(s);
  $('trusted').value = s.trusted;
  $('blocked').value = s.blocked;
  $('hiddenSites').value = s.hiddenSites;
  $('status').textContent = t('opt_saved');
  setTimeout(() => ($('status').textContent = ''), 2000);
}

$('save').addEventListener('click', save);
$('testKey').addEventListener('click', async () => {
  const st = $('keyStatus');
  const key = $('apiKey').value.trim();
  if (!key) { st.className = 'hint err'; st.textContent = t('key_empty'); return; }
  st.className = 'hint'; st.textContent = t('key_testing');
  const r = await api.runtime.sendMessage({ type: 'contraste:testkey', key });
  if (r && r.ok) { st.className = 'hint ok'; st.textContent = t('key_ok'); }
  else { st.className = 'hint err'; st.textContent = t('key_fail', (r && r.error) || t('key_noresp')); }
});
load();
