# Contraste: verificador de noticias

Extensión gratuita y de código abierto para Chrome, Edge, Brave, Opera y Firefox. Cuando abres una noticia aparece en la esquina un indicador con un **índice de fiabilidad** (de 3 a 97 %). Al pulsarlo ves por qué tiene esa nota, si algún verificador ya ha desmentido algo parecido, qué otros medios cuentan lo mismo y enlaces para contrastarlo tú.

Está liberada al dominio público con **CC0 1.0** (ver `LICENSE`): puedes copiarla, modificarla, redistribuirla o publicarla en las tiendas sin pedir permiso.

Contraste no está afiliada a ningún medio ni verificador. Los nombres de Maldita, Newtral, EFE Verifica, Chequeado o Snopes solo aparecen como enlaces de búsqueda hacia sus webs.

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

1. Entra en la página del proyecto en GitHub y abre **Releases** (a la derecha).
2. Descarga `contraste.zip` de la última versión. También vale **Code → Download ZIP**.
3. Descomprímelo en una carpeta que no vayas a borrar (por ejemplo `Documentos/Contraste`). El navegador la usa siempre desde ahí.

### 2. Cargarla en el navegador

**Chrome, Edge, Brave u Opera**
1. Abre `chrome://extensions` (en Edge, `edge://extensions`).
2. Activa **Modo de desarrollador** (arriba a la derecha).
3. Pulsa **Cargar descomprimida** y elige la carpeta.

Chrome puede mostrar de vez en cuando un aviso sobre extensiones en modo desarrollador. Es normal en extensiones instaladas fuera de la tienda: pulsa **Mantener**.

**Firefox**
- Si la versión de Releases incluye `contraste.xpi`, ábrelo con Firefox y acepta. Queda instalada para siempre.
- Si no, abre `about:debugging#/runtime/this-firefox`, pulsa **Cargar complemento temporal** y elige el `manifest.json`. Así dura hasta que cierres Firefox.

### 3. Aceptar el permiso de consulta

Al instalarla se abre la página de opciones. Marca la casilla que permite enviar las palabras clave del titular a los servicios externos. Sin ese permiso no puede consultar nada fuera de tu navegador.

### 4. Añadir tu clave de Google Fact Check (obligatorio)

Es gratuita y no pide tarjeta: la API de Fact Check no cobra por este uso. Se tarda unos dos minutos:

1. Entra en [Google Cloud Console](https://console.cloud.google.com/apis/library/factchecktools.googleapis.com) con tu cuenta de Google. Si te lo pide, crea un proyecto (cualquier nombre vale).
2. Pulsa **Habilitar** en **Fact Check Tools API**.
3. Ve a [Credenciales](https://console.cloud.google.com/apis/credentials) → **Crear credenciales** → **Clave de API**.
4. Copia la clave, pégala en las opciones de Contraste, pulsa **Probar clave** y después **Guardar**.

Si más adelante quieres volver a las opciones: clic derecho en el icono de Contraste → **Opciones**.

### Actualizar

Descarga la nueva versión, reemplaza el contenido de la carpeta y pulsa el botón de recargar de Contraste en `chrome://extensions`. Tus ajustes y tu clave se conservan.

## Qué verás en una noticia

Abajo a la derecha aparece una pastilla con el porcentaje. Al pulsarla se abre el panel, de arriba abajo:

1. **El porcentaje en grande**, que sube animado de 0 hasta el resultado y cambia de color (rojo, ámbar, verde).
2. **Frases que conviene revisar**: el texto de la noticia que muestra señales de estar alterado, resaltado, con la explicación de por qué (un verificador desmintió algo parecido, cita a "expertos" sin nombre, da cifras sin fuente, usa fórmulas de bulo…). El botón **Ver en la noticia** las marca en amarillo dentro de la propia página.
3. **Fuentes de la información**: las verificaciones publicadas, otros medios que cuentan lo mismo, contexto de Wikipedia y enlaces para buscarlo tú.
4. **El aviso sobre la fiabilidad de Contraste**, al final.

## Idiomas

Contraste sale en el idioma del navegador de cada persona: **español** (por defecto), **inglés** y **portugués** (Brasil y Portugal). Además detecta frases sospechosas en los tres idiomas y, según el idioma de la noticia, propone los verificadores que toca (Maldita, Newtral o Chequeado en español; Snopes, PolitiFact o Full Fact en inglés; Lupa, Aos Fatos o Polígrafo en portugués).

Para añadir otro idioma basta con copiar `_locales/es/messages.json` a `_locales/<código>/messages.json` y traducir los textos.

## Privacidad

Resumen (la política completa está en `PRIVACIDAD.md` y las condiciones de uso en `AVISO-LEGAL.md`):

- No hay servidor propio ni analítica. Todo se calcula en tu navegador.
- La primera vez pide permiso antes de consultar nada fuera. Si dices que no, solo hace el análisis local.
- A los servicios externos solo se envían las palabras clave del titular, nunca la URL ni el texto de la página.
- Servicios que usa: [GDELT Project](https://www.gdeltproject.org/) (abierto), [Wikipedia](https://www.wikipedia.org/) y, si pones tu clave, [Google Fact Check Tools](https://developers.google.com/fact-check/tools/api).

## Estructura

```
manifest.json         Manifest V3, válido en Chrome y Firefox
src/domains.js        Listas de medios, verificadores y sitios satíricos
src/scoring.js        Cálculo del índice (funciones puras)
src/content.js        Detecta la noticia, extrae datos y pinta el panel
src/background.js     Consultas a GDELT, Wikipedia y Google Fact Check
src/panel.css         Estilos del panel (modo claro y oscuro)
src/page.css          Resaltado de frases dentro de la noticia
_locales/             Textos en cada idioma (es, en, pt_BR, pt_PT)
PRIVACIDAD.md         Política de privacidad
AVISO-LEGAL.md        Aviso legal y condiciones de uso
options/              Página de opciones
tests/                Pruebas del cálculo: node tests/scoring.test.js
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
