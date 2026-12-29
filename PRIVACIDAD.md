# Política de privacidad de Contraste

Última actualización: 29 de diciembre de 2026.

Contraste es una extensión de navegador gratuita y de código abierto que se distribuye desde GitHub. No tiene servidor propio: quien la desarrolla no recibe, guarda ni vende ningún dato de quienes la usan.

## Qué se analiza en tu navegador

Cuando abres una noticia, Contraste lee en tu propio navegador el titular, el autor, la fecha, los enlaces y el texto de la página para calcular el índice. Nada de eso sale de tu equipo.

## Qué se envía a terceros, y solo si lo aceptas

La primera vez que se usa, Contraste te pregunta si puede consultar fuentes externas. Si aceptas, envía **solo palabras clave**: las del titular y, para comprobar los datos, las de unas pocas frases concretas de la noticia (cifras, fechas, citas). Nunca envía la dirección de la página ni el texto completo. Los destinos son:

- **GDELT Project** (gdeltproject.org), para ver si otros medios cuentan la misma historia.
- **Wikipedia** (wikipedia.org), para mostrar contexto y datos sobre lo que cuenta la noticia.
- **Google Fact Check Tools** (factchecktools.googleapis.com), solo si has puesto tu propia clave, para buscar verificaciones publicadas.

Como en cualquier conexión a internet, esos servicios pueden ver tu dirección IP. Cada uno tiene su propia política de privacidad. Si eliges "Solo análisis local", no se envía nada.

## La IA de Chrome (opcional)

Si tu navegador lo permite y lo aceptas, Contraste usa la IA que trae Chrome (Gemini Nano) para comparar cada frase con los datos encontrados. Esa IA funciona **dentro de tu ordenador**: Contraste no le envía nada a Google ni a nadie para esto. La primera vez, Chrome descarga el modelo desde Google, igual que descarga sus actualizaciones. Contraste no empieza esa descarga sin que pulses "Activar y descargar".

## Qué se guarda

Tus ajustes (incluida tu clave de Google, si la pones) se guardan en el almacenamiento de la extensión y se sincronizan con tu cuenta del navegador si tienes la sincronización activada. Los resultados de las consultas se guardan 30 minutos en memoria y se borran al cerrar el navegador.

## Lo que Contraste no hace

No usa analítica, cookies de seguimiento ni publicidad. No crea perfiles. No vende ni cede datos. No está afiliada a ningún medio de comunicación ni verificador.

## Contacto

Para dudas sobre privacidad o para pedir la revisión de cómo se valora un sitio, abre una incidencia en el repositorio de GitHub del proyecto. Como Contraste no guarda datos de nadie, no hay datos personales que consultar, corregir o borrar; tus ajustes los puedes eliminar desinstalando la extensión.

## Versión web (móvil)

La versión web de Contraste (para Chrome en el móvil y otros navegadores) funciona igual, con dos diferencias:

- **El enlace de la noticia pasa por el lector.** Una web no puede descargar otra por su cuenta, así que la versión web envía la dirección de la noticia que compartes o pegas a su lector, un pequeño programa en Cloudflare Workers que descarga la página y te la devuelve. El lector no guarda direcciones, registros ni cookies. Cloudflare, como cualquier proveedor de red, puede ver la dirección IP y la petición. Si pegas el texto en lugar del enlace, no se envía nada al lector.
- **Las búsquedas en GDELT pueden pasar por el mismo lector** cuando GDELT no admite consultas directas desde una web. Lo que se envía son las mismas palabras clave del titular.

Los ajustes y tu clave de Google se guardan solo en ese navegador (almacenamiento local de la web) y no se sincronizan. Puedes borrarlos desde los ajustes del navegador (borrar datos del sitio). El aviso de la primera vez y la opción "Solo análisis local" funcionan igual que en la extensión.

## Cambios

Si esta política cambia, la nueva versión se publicará en el repositorio con su fecha y se anotará en las notas de la versión.
