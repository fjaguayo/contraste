# Contraste: verificador de noticias

Extensión gratuita y de código abierto para Chrome, Edge, Brave, Opera y Firefox. Cuando abres una noticia aparece en la esquina un indicador con un **índice de fiabilidad** (de 3 a 97 %). Al pulsarlo ves por qué tiene esa nota, si algún verificador ya ha desmentido algo parecido, qué otros medios cuentan lo mismo y enlaces para contrastarlo tú.

Está liberada al dominio público con **CC0 1.0** (ver `LICENSE`): puedes copiarla, modificarla, redistribuirla o publicarla en las tiendas sin pedir permiso.

Contraste no está afiliada a ningún medio ni verificador. Los nombres de Maldita, Newtral, EFE Verifica, Chequeado o Snopes solo aparecen como enlaces de búsqueda hacia sus webs.

## En el móvil (Chrome para Android)

Chrome para Android no admite extensiones, así que Contraste tiene también una **versión web instalable**: https://fjaguayo.github.io/contraste/

1. Ábrela en Chrome y toca **Instalar Contraste** (o menú ⋮ → **Añadir a pantalla de inicio**).
2. Cuando leas una noticia en Chrome, toca ⋮ → **Compartir** y elige **Contraste**.
3. Verás el mismo análisis que en la extensión: el porcentaje, las frases a revisar y las fuentes.

También puedes pegar el enlace o el texto directamente en la web. La clave de Google Fact Check se pone en **Ajustes** (⚙) y se guarda solo en ese móvil. En iPhone funciona pegando el enlace, porque Safari no deja que una web aparezca en el menú Compartir.

Para descargar la noticia, la web usa un pequeño lector sin registros (carpeta `lector/`, ver su README). Si una página no se puede leer (muro de pago, por ejemplo), Contraste analiza el titular y la fuente y te ofrece pegar el texto.

## Qué mide el porcentaje (y qué no)

No es un detector de verdad, y la extensión lo dice en el propio panel. Es una suma de señales que suelen acompañar a la información de calidad:

| Señal | Qué mira | Efecto |
|---|---|---|
| Fuente | Si es un medio o agencia conocido, un verificador, un sitio de humor o un sitio de tu lista personal | de −40 a +20 |
| Transparencia | Autor, fecha, enlaces a fuentes externas, extensión del texto | de −18 a +16 |
| Lenguaje | Fórmulas típicas de bulo ("lo que no quieren que sepas", "compártelo antes de que lo borren"), sensacionalismo, MAYÚSCULAS, exclamaciones | de −40 a +4 |
| Corroboración | Cuántos medios distintos publican la misma historia (GDELT) | de −6 a +12 |
| Verificaciones | Si Maldita, Newtral, EFE Verifica, Chequeado, AFP, Snopes… han calificado como falsa una afirmación parecida (Google Fact Check) | hasta −40 y tope del 30 % |

Parte de 50. El resultado nunca es 0 ni 100 porque siempre es un indicio. Los sitios satíricos quedan en 10 % o menos. Si la noticia tiene más de un año, avisa para que no la compartas como si fuera actual.

## Instalarla

La instalación tiene cuatro pasos y todos son necesarios. El último, la clave de Google Fact Check, es **obligatorio**: sin ella Contraste no puede comprobar si un verificador ya ha desmentido la noticia, y el análisis queda incompleto.

Contraste es y será gratis. No hay tienda, ni suscripción, ni pagos: se descarga desde GitHub y se instala a mano en un par de minutos.

### 1. Descargarla de GitHub

1. Entra en [la página de versiones](https://github.com/fjaguayo/contraste/releases/latest). Si llegas desde la portada del proyecto, el enlace **Releases** está en la columna de la derecha, debajo de "About" (no está en Settings).
2. En **Assets**, descarga `contraste-X.Y.Z.zip`. También vale **Code → Download ZIP** en la portada.
3. Descomprímelo (en Windows: clic derecho → **Extraer todo**) en una carpeta que no vayas a borrar, por ejemplo `Documentos\Contraste`. El navegador la usa siempre desde ahí: si la borras, la extensión deja de funcionar.

### 2. Cargarla en el navegador

**Chrome, Edge, Brave u Opera**
1. Escribe `chrome://extensions` en la barra de direcciones (en Edge, `edge://extensions`).
2. Activa **Modo de desarrollador** (en Chrome arriba a la derecha, en Edge en la columna izquierda).
3. Pulsa **Cargar descomprimida** y elige la carpeta que contiene `manifest.json`. Si eliges la carpeta de fuera, Chrome dice que falta el manifiesto: entra un nivel más.
4. Fija el icono: pulsa la pieza de puzle de la barra y la chincheta junto a Contraste.

Chrome puede mostrar de vez en cuando un aviso sobre extensiones en modo desarrollador. Es normal en extensiones instaladas fuera de la tienda: pulsa **Mantener**.

**Firefox**
- Si la versión de Releases incluye `contraste.xpi`, ábrelo con Firefox y acepta. Queda instalada para siempre.
- Si no, abre `about:debugging#/runtime/this-firefox`, pulsa **Cargar complemento temporal** y elige el `manifest.json`. Así dura hasta que cierres Firefox.

### 3. Aceptar el permiso de consulta

Al instalarla se abre sola la página de opciones. Marca la casilla que permite enviar palabras clave del titular y de algunas frases de la noticia a los servicios externos. Sin ese permiso no puede consultar nada fuera de tu navegador.

![Página de opciones de Contraste](docs/img/opciones.png)

### 4. Añadir tu clave de Google Fact Check (obligatorio)

Es gratuita y no pide tarjeta: la API de Fact Check no cobra por este uso. Se tarda unos cinco minutos.

**a) Habilita la API.** Abre [Fact Check Tools API en Google Cloud](https://console.cloud.google.com/apis/library/factchecktools.googleapis.com) con tu cuenta de Google. Si te lo pide, crea un proyecto (cualquier nombre vale). Pulsa **Habilitar**.

**b) Crea la clave.** Abre [Credenciales](https://console.cloud.google.com/apis/credentials), comprueba que arriba está seleccionado el mismo proyecto y pulsa **+ Crear credenciales → Clave de API**.

> Si te aparece una pantalla que pregunta "¿Qué API estás usando?" y "¿A qué datos quieres acceder?" (datos de los usuarios / datos de aplicaciones), es el asistente equivocado: crea OAuth o cuentas de servicio, que aquí no sirven. Pulsa **Cancelar** y elige directamente **Clave de API**.
>
> ![Asistente que NO hay que usar](docs/img/google-asistente-no.png)

**c) Configúrala** en el formulario de la clave:

- **Nombre:** el que quieras, por ejemplo "Contraste".
- **Restricciones de API:** marca solo **Fact Check Tools API**. Así, si alguien viera tu clave, no podría usarla para nada más. Si no aparece en la lista, es que no hiciste el paso a).
- **Restricciones de aplicaciones:** déjalo en **Ninguno**. Con "Sitios web" la extensión no funciona, porque las consultas salen del propio navegador y no de una web.
- El aviso azul sobre "cuenta de servicio" se refiere a Gemini y Agent Platform. Ignóralo.

![Formulario de la clave de API](docs/img/google-crear-clave.png)

**d) Pégala en Contraste.** Pulsa **Crear**, copia la clave (empieza por `AIza`), pégala en las opciones de Contraste y pulsa **Probar clave** y después **Guardar**. Si recién creada da error, espera unos minutos: tarda un poco en activarse.

Para volver a las opciones más adelante: clic derecho en el icono de Contraste → **Opciones**.

### Actualizar

Descarga la nueva versión, reemplaza el contenido de la carpeta y pulsa el botón de recargar de Contraste en `chrome://extensions`. Tus ajustes y tu clave se conservan.

## Qué verás en una noticia

Abajo a la derecha aparece una pastilla con el porcentaje. Al pulsarla se abre el panel, de arriba abajo:

1. **El porcentaje en grande**, que sube animado de 0 hasta el resultado y cambia de color (rojo, ámbar, verde).
2. **Datos comprobados**: hasta cinco afirmaciones concretas de la noticia, cada una con lo que dicen los datos y sus fuentes (ver más abajo).
3. **Frases que conviene revisar**: el texto de la noticia que muestra señales de estar alterado, resaltado, con la explicación de por qué (un verificador desmintió algo parecido, cita a "expertos" sin nombre, da cifras sin fuente, usa fórmulas de bulo…). El botón **Ver en la noticia** las marca en amarillo dentro de la propia página.
4. **Fuentes de la información**: las verificaciones publicadas, otros medios que cuentan lo mismo, contexto de Wikipedia y enlaces para buscarlo tú.
5. **El aviso sobre la fiabilidad de Contraste**, al final.

![Panel con frases resaltadas](docs/img/panel.png)

## Datos comprobados (nuevo en 0.4)

Contraste saca de la noticia hasta cinco afirmaciones concretas (el titular, cifras, fechas, citas) y busca datos reales sobre cada una en verificadores (Google Fact Check) y Wikipedia. Para cada una muestra:

- **Confirmado**, **Los datos dicen otra cosa** o **Engañoso o sin contexto**, siempre con al menos un enlace a la fuente que lo respalda.
- **Sin comprobar** cuando no hay datos que lo confirmen ni lo desmientan. Eso no significa que sea falso.

Hay dos niveles, los dos gratis:

1. **Con la IA de Chrome** (Gemini Nano, en Chrome de escritorio con Windows, macOS, Linux o ChromeOS Plus). La IA funciona dentro de tu ordenador y compara cada afirmación con los datos encontrados. Solo puede señalar pruebas de la lista que le da Contraste, así que no puede inventar fuentes; y si da un veredicto sin prueba, Contraste lo descarta. La primera vez, el panel te ofrece activarla: Chrome descarga el modelo una sola vez (unos GB) y pide al menos 22 GB libres en disco, además de 16 GB de memoria o una gráfica de más de 4 GB. Nada se descarga sin que pulses **Activar y descargar**. Funciona con noticias y menús en español e inglés (también alemán, francés y japonés).
2. **Sin IA** (móvil, otros navegadores, equipos modestos o portugués): solo hay veredicto cuando un verificador ya ha comprobado algo muy parecido. El resto sale como "Sin comprobar", con un enlace para buscarlo tú.

Con noticias de última hora o temas muy locales, lo normal es que muchas afirmaciones salgan "Sin comprobar": todavía no hay datos publicados sobre ellas.

## Problemas frecuentes

**No encuentro Releases.** No está en Settings. En la portada del repositorio (pestaña **Code**) está en la columna derecha. O usa el enlace directo: https://github.com/fjaguayo/contraste/releases/latest

**Chrome dice "Falta el archivo de manifiesto".** Has elegido la carpeta de fuera. Elige la que contiene `manifest.json`.

**"Probar clave" da error.** Revisa que la Fact Check Tools API está habilitada en el mismo proyecto que la clave, que la restricción de aplicaciones está en "Ninguno" y que no has copiado espacios. Una clave recién creada puede tardar unos minutos.

**No sale el indicador en una noticia.** Recarga la página. Contraste solo aparece en páginas que parecen noticias: medios conocidos, artículos marcados como noticia, o textos con fórmulas típicas de bulo. Nunca en portadas, buscadores, redes, intranets ni herramientas de trabajo. En cualquier página puedes pulsar el icono de la extensión para analizarla a mano.

**Sale en una web que no es de noticias.** Pulsa la **×** pequeña de la pastilla y elige **Siempre en …**. No volverá a aparecer en ese sitio. La lista se puede editar en las opciones ("Sitios donde no quieres que aparezca"). Si prefieres que solo salga en medios conocidos, marca esa opción en "Cuándo mostrarlo".

**Sale el aviso de "extensiones en modo desarrollador".** Es normal al instalarla desde GitHub. Pulsa **Mantener**. Cuando esté en la tienda de Chrome desaparecerá.

## Idiomas

Contraste sale en el idioma del navegador de cada persona: **español** (por defecto), **inglés** y **portugués** (Brasil y Portugal). Además detecta frases sospechosas en los tres idiomas y, según el idioma de la noticia, propone los verificadores que toca (Maldita, Newtral o Chequeado en español; Snopes, PolitiFact o Full Fact en inglés; Lupa, Aos Fatos o Polígrafo en portugués).

Para añadir otro idioma basta con copiar `_locales/es/messages.json` a `_locales/<código>/messages.json` y traducir los textos.

## Privacidad

Resumen (la política completa está en `PRIVACIDAD.md` y las condiciones de uso en `AVISO-LEGAL.md`):

- No hay servidor propio ni analítica. Todo se calcula en tu navegador.
- La primera vez pide permiso antes de consultar nada fuera. Si dices que no, solo hace el análisis local.
- A los servicios externos solo se envían palabras clave del titular y de algunas frases concretas, nunca la URL ni el texto completo de la página.
- La IA de Chrome, si la activas, funciona dentro de tu ordenador: no se le envía nada a nadie.
- En la versión web, el enlace de la noticia pasa por el lector para poder descargarla (ver `PRIVACIDAD.md`).
- Servicios que usa: [GDELT Project](https://www.gdeltproject.org/) (abierto), [Wikipedia](https://www.wikipedia.org/) y, si pones tu clave, [Google Fact Check Tools](https://developers.google.com/fact-check/tools/api).

## Estructura

```
manifest.json         Manifest V3, válido en Chrome y Firefox
src/domains.js        Listas de medios, verificadores y sitios satíricos
src/scoring.js        Cálculo del índice (funciones puras)
src/detect.js         Decide si una página es una noticia (varias señales a la vez)
src/claims.js         Afirmaciones concretas: extracción, pruebas y reglas del veredicto
src/article.js        Lee la noticia: titular, texto, autor, fecha, enlaces (compartido con la web)
src/lookup.js         Consultas a GDELT, Wikipedia y Google Fact Check (compartido con la web)
src/content.js        Detecta la noticia y pinta el panel
src/background.js     Hace las consultas desde la extensión y las guarda un rato
src/panel.css         Estilos del panel (modo claro y oscuro)
src/page.css          Resaltado de frases dentro de la noticia
_locales/             Textos en cada idioma (es, en, pt_BR, pt_PT)
PRIVACIDAD.md         Política de privacidad
AVISO-LEGAL.md        Aviso legal y condiciones de uso
options/              Página de opciones
tests/                Pruebas del cálculo: node tests/scoring.test.js
web/                  Versión web instalable para el móvil (sh web/build.sh la prepara en _site/)
lector/               Lector para la versión web (Cloudflare Workers, gratis)
```

## Cómo mejorarla

- **Listas de dominios**: están en `src/domains.js`. Son cortas a propósito. Criterio para entrar en "medios establecidos": redacción identificable, línea editorial pública y política de correcciones publicada. Verificadores: firmantes de la IFCN o del EFCSN. Sátira: sitios que se declaran de humor. El código no incluye listas negras de medios: esa lista la hace cada usuario para sí.
- **Si eres un medio** y crees que tu sitio está mal valorado, abre una incidencia y lo revisamos.
- **Pesos**: todos están en `computeScore` de `src/scoring.js`, cada uno con su explicación en el panel.
- **Más idiomas**: añade fórmulas de bulo y palabras sensacionalistas en `scoring.js`.

## Limitaciones conocidas

- Las verificaciones se buscan por palabras clave del titular, así que a veces aparecen comprobaciones de temas parecidos. Solo penalizan si se parecen lo bastante al titular, y el panel avisa cuando puede no referirse exactamente a esa noticia.
- GDELT solo cubre los últimos 3 meses y limita a una consulta cada 5 segundos.
- Un medio establecido puede equivocarse y un blog pequeño puede acertar. Por eso la nota de la fuente pesa, pero no decide sola.

## Créditos

Datos de coberturas: [GDELT Project](https://www.gdeltproject.org/). Contexto: [Wikipedia](https://www.wikipedia.org/) (CC BY-SA). Verificaciones: [Google Fact Check Tools](https://developers.google.com/fact-check/tools/api) y los verificadores que las publican.
