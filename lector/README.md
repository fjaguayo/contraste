# Lector de Contraste

La versión web de Contraste necesita descargar la noticia que compartes. Los
navegadores no dejan que una web lea otra (CORS), así que hace falta este
pequeño intermediario. No guarda nada: ni direcciones, ni registros, ni cookies.
Solo atiende peticiones de las webs que pongas en `ALLOWED_ORIGINS` y solo
devuelve HTML, texto o JSON de hasta 3 MB.

Funciona en el plan gratuito de Cloudflare Workers (100.000 peticiones al día).

## Publicarlo (unos 5 minutos)

1. Crea una cuenta gratuita en [Cloudflare](https://dash.cloudflare.com/sign-up).
2. En tu ordenador, con [Node.js](https://nodejs.org/) instalado, desde esta carpeta:

   ```sh
   npx wrangler login
   npx wrangler deploy
   ```

   Al terminar te da una dirección del tipo `https://contraste-lector.TU-USUARIO.workers.dev`.

   Sin ordenador: en el panel de Cloudflare, **Workers y Pages → Crear → Worker**, pega el contenido de `worker.js`, pulsa **Implementar** y añade en **Configuración → Variables** la variable `ALLOWED_ORIGINS`.
3. Si publicas la web en otra dirección que no sea `https://fjaguayo.github.io`, cambia `ALLOWED_ORIGINS` en `wrangler.toml` (varias separadas por comas) y vuelve a publicar.
4. En GitHub, en el repositorio: **Settings → Secrets and variables → Actions → Variables → New repository variable**, nombre `LECTOR_URL` y como valor la dirección del paso 2. La próxima publicación de la web ya la usará.

Cada persona puede usar además su propio lector: en la web, **Ajustes → Lector de páginas**.
