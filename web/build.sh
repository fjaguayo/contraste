#!/bin/sh
# Prepara la versión web en una carpeta lista para publicar (por defecto _site/).
# Uso: sh web/build.sh [carpeta]   (desde la raíz del repositorio)
set -e
cd "$(dirname "$0")/.."
out="${1:-_site}"
rm -rf "$out"
mkdir -p "$out/lib" "$out/_locales"
cp web/index.html web/app.js web/app.css web/i18n.js web/config.js web/manifest.webmanifest web/sw.js "$out/"
cp -r web/icons "$out/icons"
cp src/domains.js src/scoring.js src/detect.js src/claims.js src/article.js src/lookup.js src/panel.css "$out/lib/"
for l in es en pt_BR pt_PT; do mkdir -p "$out/_locales/$l"; cp "_locales/$l/messages.json" "$out/_locales/$l/"; done
# Versión del service worker: cambia con cada publicación para renovar la caché.
v="$(jq -r .version manifest.json 2>/dev/null || echo 0)-$(git rev-parse --short HEAD 2>/dev/null || date +%s)"
sed -i.bak "s/__VERSION__/$v/" "$out/sw.js" && rm -f "$out/sw.js.bak"
# Dirección del lector, si se ha configurado (variable LECTOR_URL).
if [ -n "$LECTOR_URL" ]; then
  printf "globalThis.Contraste = globalThis.Contraste || {};\nglobalThis.Contraste.WEB_CONFIG = { readerUrl: '%s' };\n" "$LECTOR_URL" > "$out/config.js"
fi
touch "$out/.nojekyll"
echo "Web preparada en $out/"
