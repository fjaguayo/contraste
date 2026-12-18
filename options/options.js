const api = typeof browser !== 'undefined' ? browser : chrome;
const DEFAULTS = { autoShow: true, autoOpen: false, apiKey: '', useGdelt: true, useWikipedia: true, trusted: '', blocked: '', consent: null };
const $ = (id) => document.getElementById(id);

async function load() {
  const s = Object.assign({}, DEFAULTS, await api.storage.sync.get(Object.keys(DEFAULTS)));
  for (const [k, v] of Object.entries(s)) {
    const el = $(k);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = v === true || (k !== 'consent' && !!v);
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
  s.trusted = cleanList(s.trusted);
  s.blocked = cleanList(s.blocked);
  await api.storage.sync.set(s);
  $('trusted').value = s.trusted;
  $('blocked').value = s.blocked;
  $('status').textContent = 'Guardado.';
  setTimeout(() => ($('status').textContent = ''), 2000);
}

$('save').addEventListener('click', save);
$('testKey').addEventListener('click', async () => {
  const st = $('keyStatus');
  const key = $('apiKey').value.trim();
  if (!key) { st.className = 'hint err'; st.textContent = 'Pega primero tu clave.'; return; }
  st.className = 'hint'; st.textContent = 'Probando…';
  const r = await api.runtime.sendMessage({ type: 'contraste:testkey', key });
  if (r && r.ok) { st.className = 'hint ok'; st.textContent = 'La clave funciona. Pulsa Guardar.'; }
  else { st.className = 'hint err'; st.textContent = `La clave no funciona (${(r && r.error) || 'sin respuesta'}). Revisa que la API esté habilitada.`; }
});
load();
