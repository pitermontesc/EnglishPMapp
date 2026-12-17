# Daily English

App de práctica diaria de inglés: lectura en voz alta con evaluación de pronunciación,
vocabulario con repaso espaciado, ejercicios y feedback al hablar.

Por ahora funciona en dos sitios:

| Plataforma | Cómo se ejecuta |
|---|---|
| **Chrome** (web) | https://pitermontesc.github.io/EnglishPMapp/ · se puede instalar como app desde Chrome. |
| **Mac** (Apple Silicon) | App nativa: el proyecto de Xcode en `ios/` corre en Mac como "Designed for iPad". |

## Qué hay en la app

- **Today:** la historia del día, frase por frase y en voz alta, con evaluación de cada palabra. Después vienen
  la práctica de las palabras falladas, el vocabulario, los ejercicios y *Speak freely*. Ravncito, el cuervo que
  acompaña la lectura, reacciona a cada frase.
- **Hábito diario:** XP, meta del día, niveles, combos, misiones diarias con cofre, medallas y calendario de racha.
- **Play:** *Sound Sprint*, un juego para decir palabras como suenan (sílabas, la fuerte en dorado, IPA, racha y
  récord). Se sale con el botón **Exit** o con Esc.
- **Temas de festividades:** la app cambia sola con la próxima fecha: Año Nuevo, San Valentín, San Patricio,
  Pascua, 4 de Julio, Halloween, Acción de Gracias y Navidad. Cambian los colores, la tira de luces con sus
  formas, el sombrero o disfraz de Ravncito, las partículas, un aviso con la cuenta atrás y una palabra del día
  con su traducción. También hay eventos de un solo día (por ejemplo, el estreno de superhéroes del 16 de
  diciembre de 2026, con un diseño original). Se elige en **Settings → Holiday theme** (automático, apagado o
  una festividad fija) y se respeta "reducir movimiento". Todo está en `src/season.js`.
- **Tu cuenta:** el mismo progreso en la web, en la Mac y en cualquier dispositivo. Se entra con un código que llega al correo y solo pueden entrar los correos que apruebe el dueño (ver «Cuentas»)
  (se guarda solo en el dispositivo).

## Requisitos

- Node.js 20 o superior
- **Mac:** Xcode (App Store). La primera vez: `sudo xcode-select -s /Applications/Xcode.app`.

## Empezar

```bash
npm install
npm run dev        # versión web en http://localhost:5173 (ábrela en Chrome)
```

### Chrome (web)

**Publicada en GitHub Pages:** https://pitermontesc.github.io/EnglishPMapp/

Para publicar una nueva versión:

```bash
npm run deploy:web   # compila y reemplaza la rama gh-pages; el sitio se actualiza en 1 o 2 minutos
```

Para instalarla como app en el Mac: abre el enlace en Chrome y pulsa el botón "Instalar" en la barra de direcciones.
El micrófono de la versión web usa el reconocimiento de voz de Chrome, que necesita conexión a internet.

### Mac

**Instalar o actualizar la app en tu Mac:**

```bash
npm run mac:install
```

Compila la app, la instala en **Aplicaciones** como `Daily English.app` (reemplaza la versión anterior)
y la abre. Si macOS pide la contraseña del llavero para `codesign`, escribe la contraseña de tu Mac
y pulsa **Always Allow**.

Para probar cambios con logs: `npm run mac` abre Xcode; elige **My Mac (Designed for iPad)** y pulsa ▶︎.

La firma usa tu *Personal Team* (seleccionado en Xcode → target App → Signing & Capabilities).
Con una cuenta gratuita, Apple caduca la firma a los 7 días: si la app deja de abrir, vuelve a
ejecutar `npm run mac:install`.

### Después de cambiar el código

```bash
npm run sync         # compila la web y copia los cambios a la app de Mac
npm run deploy:web   # publica los cambios en la web
```

## Claude (historias, coaching y feedback)

La app usa tu propia clave de la API de Anthropic. Créala en
[console.anthropic.com](https://console.anthropic.com/settings/keys) y pégala en **Settings** dentro de la app.
La clave se guarda solo en el dispositivo y las llamadas van directo a la API de Anthropic,
sin servidor propio. Cada uso se cobra a tu cuenta de la API.

- Modelo por defecto: Claude Opus 5.5 (se puede cambiar a Sonnet 5.5 o Haiku 5.5 en Settings).
- Con la opción activada, al abrir la app se crea la historia del día si todavía no existe.
- Sin clave, la app funciona con la historia inicial incluida y con las historias ya guardadas.
- Cada historia trae ayuda en español: la traducción de la frase que estás leyendo (interruptor **Español**
  en la barra de lectura), una explicación de uso y la traducción del ejemplo de cada palabra, el porqué
  de cada respuesta de los ejercicios, frases útiles para *Speak freely* y la traducción de los ejemplos del
  coaching. El interruptor **Español** (en la barra de lectura y en Settings → Reading) muestra u oculta todo
  el español de la app a la vez; los consejos de pronunciación siguen en español. Las historias guardadas antes
  de este cambio no traen traducciones y el interruptor no aparece.
- Cada historia nueva trae 3 ilustraciones de momentos clave (dibujos SVG sencillos que hace Claude, con pie de
  foto en inglés y español) y un icono por palabra de vocabulario. Se muestran como imagen, así que nada dentro
  del dibujo puede ejecutarse. Pedirlas alarga un poco la respuesta de Claude, y por eso cada historia cuesta algo más.

### Velocidad

- El SDK de Anthropic es más de la mitad del código, así que va en un archivo aparte (`sdk-*.js`) que se carga
  solo cuando hace falta. La app abre sin esperarlo. Con una clave guardada, la app lo descarga en segundo plano
  cuando está libre y abre ya la conexión con `api.anthropic.com`, para que la primera petición no espere la
  descarga ni el saludo TLS. El archivo principal bajó de 736 kB a 339 kB (de 205 a 121 kB comprimido). En una
  prueba con red 4G lenta y CPU de móvil medio, la primera visita tarda 4,6 s en lugar de 6,6 s.
- Los dibujos de la historia van en una petición aparte, que empieza en cuanto llegan las frases: Claude dibuja
  mientras termina de escribir el resto. La historia aparece sin esperar los dibujos; mientras tanto la portada
  muestra *Drawing the pictures…*, y cada dibujo entra en su sitio sin interrumpir la lectura. Si cierras la app
  antes de que lleguen, se vuelven a pedir al abrirla (`scenesPending` en la historia guardada).
- Todas las respuestas de Claude llegan en streaming. Mientras se escribe la historia, el botón dice qué parte
  está haciendo (la historia, las palabras y los ejercicios), y el coaching pasa de *Thinking…* a
  *Writing tips…* en cuanto empieza a llegar texto. *Speak freely* muestra el texto a medida que llega.
- Esfuerzo (`effort`) por tarea: `low` para coaching y feedback, `medium` para la historia del día. La historia es
  lo más lento porque es larga (frases, traducciones, vocabulario y ejercicios). Si la quieres más
  rápida, cambia el modelo a Sonnet 5.5 o Haiku 5.5 en Settings.

Las historias escritas fuera de la app se pueden incluir en `src/lessons/bundled/<fecha>.json`: la app las
guarda una sola vez, la primera vez que se abre una versión que las trae. Si ese día ya se leyó otra historia,
se deja la que se leyó para que sus resultados sigan cuadrando. Para corregir o ilustrar una historia ya
enviada, súbele `"rev"` (2, 3…): la app la vuelve a guardar solo si es la misma historia (mismas frases).
Las historias de días futuros esperan a su fecha: la app nunca muestra antes de tiempo la de otro día.

### Voz natural para las historias incluidas

```bash
npm run audio      # graba con voz neuronal los textos nuevos de src/lessons/bundled/ y starter.json
```

Cada frase, cada palabra de la historia, cada palabra de vocabulario con su ejemplo y cada palabra del sonido
del día se graba con [Kokoro](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), una voz neuronal
abierta que corre en el Mac (voz `af_heart`, inglés de EE. UU.). Los audios quedan en `public/audio/<clave>.m4a`
(AAC, unos 40 kbps) y `src/lessons/audio.json` lista las claves. La clave sale del texto (`src/core/audiokey.js`),
así que la app sabe sin más qué textos tienen grabación: los reproduce, a menor velocidad con *Slow voice*, y para el
resto (historias de Claude, coaching) usa la voz del sistema. Si un audio no carga o no suena, también usa la voz del sistema.
Cada audio se descarga la primera vez que se usa y luego funciona sin conexión.

El script se puede repetir: solo graba los textos nuevos. La primera vez descarga el modelo (unos 90 MB).
Después de añadir una historia en `bundled/`, ejecuta `npm run audio` antes de publicar.

No publiques la versión web con una clave escrita en el código: cada persona pone la suya en Settings.

## Cuentas (Supabase)

El progreso se guarda primero en el dispositivo. Si inicias sesión, también se guarda una copia en
tu cuenta, que se sincroniza al abrir la app, al volver a ella y unos segundos después de cada
cambio. Se sincronizan las historias, las sesiones, las palabras falladas y el vocabulario. La clave
de Claude y la configuración de cada dispositivo nunca salen de él.

- **Entrar:** correo y código de un solo uso. No hay contraseña. La app pide el código con
  `shouldCreateUser: false`, así que nunca crea cuentas.
- **Solo correos aprobados:** el dueño crea cada cuenta a mano en Supabase y deja apagados los
  registros nuevos.
- **Datos:** una sola tabla, `records` (ver `supabase/schema.sql`). Con seguridad a nivel de fila,
  cada cuenta solo lee y escribe sus filas, así que la clave pública puede ir en la web.
- **Solo lo que cambió:** cada sincronización pide las filas con `updated_at` posterior a la
  anterior y envía solo lo que cambió en el dispositivo. La mezcla es la de `src/core/sync.js`:
  gana lo más reciente, y la sesión de un mismo día leída en dos dispositivos conserva ambas.
- **Sin cargar de más:** la librería de Supabase se carga solo si hay sesión o al iniciarla.
- **La sincronización por gist de GitHub se retiró.** Al abrir la app, el token antiguo se borra
  del dispositivo y Settings lo avisa. El gist queda en GitHub hasta que lo borres.

### Poner en marcha el proyecto (una vez)

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En el **SQL Editor**, pega y ejecuta `supabase/schema.sql`.
3. En **Authentication → Sign In / Providers**:
   - apaga **Allow new users to sign up**;
   - deja **Email** activado.
4. En **Authentication → Emails → Magic Link**, cambia la plantilla para que muestre el código:
   `Your Daily English code: {{ .Token }}`.
5. Aprueba a cada persona en **Authentication → Users → Add user → Create new user**, con su
   correo y **Auto Confirm User** marcado. La contraseña da igual: nunca se usa.
6. Copia la **Project URL** y la **publishable (anon) key** (Project Settings → API) en
   `src/platform/cloud-config.js`, y publica la app.

Para quitarle el acceso a alguien, borra su usuario en Authentication → Users: sus filas se
borran con él.

## Cómo funciona cada pieza

| Función | Chrome | Mac |
|---|---|---|
| Datos (lecciones, sesiones, palabras, vocabulario) | `localStorage` | Capacitor Preferences |
| Micrófono (voz → texto) | Web Speech API de Chrome | Reconocimiento de Apple: `@capgo/capacitor-speech-recognition` |
| Voz (texto → voz) | Audios grabados con Kokoro; si no hay, `speechSynthesis` | Audios grabados con Kokoro; si no hay, voces del sistema (`@capacitor-community/text-to-speech`) |
| Claude | `@anthropic-ai/sdk` | igual |
| Copia de seguridad | descarga de archivo | menú Compartir |

Los datos viven en cada dispositivo. Para pasar el progreso a otro: Settings → **Export backup**,
y en el otro dispositivo **Import backup**.

## Pruebas

```bash
npm test           # pruebas de unidad (Vitest): alineación de palabras, cuándo termina una lectura,
                   # detección de voz, puntajes y repaso, micrófono de Mac y de Chrome, datos, Claude y voz
npm run test:e2e   # simulacros en Chrome: un día completo con conversación, y toda la funcionalidad
```

Los simulacros abren la app compilada en Chrome sin ventana, con un micrófono falso que "dice" frases
preparadas, una voz falsa y un Claude falso que responde en streaming como la API (`tests/e2e/harness.mjs`).
No usan la red ni el micrófono real. Necesitan Google Chrome (o la ruta en `CHROME_PATH`).

- `tests/e2e/session.mjs`: un día de práctica. Lee la historia con un error, practica la palabra, responde
  los ejercicios, mantiene la conversación de *Speak freely* con feedback, revisa el progreso y reabre la app.
- `tests/e2e/sync.mjs`: la cuenta en dos dispositivos con un Supabase falso: correos aprobados y rechazados, código erróneo, mezcla del progreso, cerrar sesión, borrar la cuenta y el retiro del gist.
- `tests/e2e/features.mjs`: todo lo demás. Navegador sin reconocimiento de voz, controles de lectura y
  teclado, *Play story*, *Hands-free*, *Listen first*, *Slow voice*, parar a mano, silencio, reconocedor que
  se cierra solo, Chrome sin internet, *Read again*, tocar palabras, práctica de palabras, vocabulario,
  ejercicios, *Review* con repaso espaciado, *Progress*, cada ajuste, errores de Claude (límite, saturado,
  sin conexión, rechazo, respuesta ilegible, modelo sin acceso), elección de modelo, copia de seguridad
  (sin la clave), importar historial y racha, historia automática al abrir, modo oscuro, ancho de móvil y
  arranque sin conexión, Ravncito, XP y misiones, Sound Sprint y los temas de festividades.

## Estructura

```
index.html                 interfaz
src/main.js                lógica de la app (lecciones, lectura, repaso, progreso, ajustes)
src/season.js              temas de festividades y eventos: fechas, colores, luces, sombreros, disfraces, palabras
src/buddy.js, src/ravncito/  Ravncito: dibujo, animaciones, disfraces y reacciones
src/game-ui.js             XP, metas, combos, medallas y celebraciones en pantalla
src/core/                  lógica pura con pruebas: texto y puntajes (text.js), fin de cada lectura (take.js),
                           XP y niveles (game.js), Sound Sprint (sprint.js), mezcla de datos al sincronizar (sync.js)
tests/unit/                pruebas de unidad (Vitest)
tests/e2e/                 simulacros en Chrome: un día completo (session.mjs) y toda la funcionalidad (features.mjs)
src/styles.css             estilos al estilo de ravn.com: siempre oscuro (cielo nocturno con brillo suave), títulos
                           en Inter, etiquetas en JetBrains Mono, tarjetas de cristal, botón blanco y detalles dorados
src/icons.css, src/ui-icons.js  iconos Lucide (los de Ravn UI), generados con npm run ui-icons
src/platform/              adaptadores: storage, speech, tts, ai (Claude, SDK cargado bajo demanda), files, cloud (cuentas y sincronización con Supabase)
src/lessons/starter.json   historia incluida para usar la app sin clave
src/lessons/bundled/       historias incluidas en la app, una por fecha
src/lessons/audio.json     claves de los audios grabados (npm run audio)
scripts/make-audio.mjs     graba los audios con voz neuronal
public/audio/              audios grabados de las historias incluidas
public/                    manifest PWA, service worker, iconos web
assets/                    imágenes fuente de iconos y splash (npm run icons)
scripts/make-icons.mjs     dibuja los iconos
ios/                       proyecto de Xcode (app de Mac) generado por Capacitor
artifact/index.html        versión original que corre dentro de Claude (artifact)
```

## Iconos

```bash
npm run icons      # regenera el icono de la app y el splash para web y Mac desde scripts/make-icons.mjs
npm run ui-icons   # regenera los iconos de la interfaz desde Lucide (scripts/make-ui-icons.mjs)
```

## Identificador de la app

`com.pitermontes.dailyenglish` (en `capacitor.config.json` y en el proyecto de Xcode). Para publicar en la
App Store haría falta una cuenta de desarrollador de Apple de pago.

## Más adelante: iPhone y Android

El código ya está preparado para móviles. El mismo proyecto de `ios/` se puede ejecutar en un iPhone desde Xcode.
Para Android: `npm install @capacitor/android && npx cap add android`, y luego añadir el permiso
`RECORD_AUDIO` y la consulta `android.speech.RecognitionService` en `AndroidManifest.xml`
(están en el historial de git, en el primer commit).

## Versión dentro de Claude

`artifact/index.html` es la versión original publicada como artifact de Claude
(https://claude.ai/artifact/K6ScLg7cR9EAv2TUAPdawS). Usa las capacidades del runtime de Claude
(`window.claude`) y no comparte datos con las apps.

## Límite conocido

La pronunciación se evalúa por transcripción: se marca la palabra que el reconocimiento de voz
no entendió. No hay análisis fonético ni de entonación.
