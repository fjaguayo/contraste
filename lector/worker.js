// Lector de Contraste: descarga una página de noticias y se la devuelve a la
// versión web. Hace falta porque un navegador no deja que una web lea otra
// (CORS). Pensado para Cloudflare Workers (plan gratuito), ver lector/README.md.
//
// No guarda nada: ni direcciones, ni registros, ni cookies. Solo acepta
// peticiones desde los orígenes de ALLOWED_ORIGINS y solo devuelve HTML,
// texto o JSON de hasta 3 MB.

const MAX_BYTES = 3 * 1024 * 1024;
const TYPES = /^(text\/html|application\/xhtml\+xml|text\/plain|application\/json|application\/ld\+json)/i;

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Vary': 'Origin',
    'Cache-Control': 'no-store'
  };
}

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || 'https://fjaguayo.github.io')
    .split(',').map((s) => s.trim()).filter(Boolean);
}

// Direcciones que no son webs públicas: no se piden nunca.
function isPrivateHost(h) {
  return /^(localhost|.*\.local|.*\.internal)$/i.test(h) ||
    /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) ||
    /^\[?(::1|f[cd][0-9a-f]{2}:|fe80:)/i.test(h);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = allowedOrigins(env);
    const ok = allowed.includes(origin);
    const headers = ok ? cors(origin) : { 'Cache-Control': 'no-store' };

    if (request.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers });
    if (!ok) return new Response('Origen no permitido', { status: 403, headers });
    if (request.method !== 'GET') return new Response('Solo GET', { status: 405, headers });

    let target;
    try {
      target = new URL(new URL(request.url).searchParams.get('url') || '');
    } catch {
      return new Response('Falta ?url=', { status: 400, headers });
    }
    if (!/^https?:$/.test(target.protocol) || target.username || target.password || isPrivateHost(target.hostname)) {
      return new Response('Dirección no válida', { status: 400, headers });
    }

    let res;
    try {
      res = await fetch(target.href, {
        redirect: 'follow',
        headers: {
          // Algunos medios no sirven el artículo a clientes desconocidos.
          'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 Contraste',
          'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.5',
          'Accept-Language': request.headers.get('Accept-Language') || 'es,en;q=0.8'
        },
        cf: { cacheTtl: 0 }
      });
    } catch (e) {
      return new Response('No se pudo descargar: ' + String(e && e.message || e), { status: 502, headers });
    }

    const type = res.headers.get('Content-Type') || '';
    if (!TYPES.test(type)) return new Response('Tipo de contenido no admitido: ' + type, { status: 415, headers });
    const len = Number(res.headers.get('Content-Length') || 0);
    if (len > MAX_BYTES) return new Response('Página demasiado grande', { status: 413, headers });

    // Leer como mucho MAX_BYTES aunque no venga Content-Length.
    const reader = res.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { reader.cancel(); return new Response('Página demasiado grande', { status: 413, headers }); }
      chunks.push(value);
    }
    const body = new Blob(chunks);
    return new Response(body, {
      status: res.ok ? 200 : res.status,
      headers: {
        ...headers,
        'Content-Type': type,
        // La dirección final tras redirecciones (para resolver enlaces relativos).
        'X-Final-Url': res.url,
        'Access-Control-Expose-Headers': 'X-Final-Url'
      }
    });
  }
};
