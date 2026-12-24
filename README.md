# Daily English

App de práctica diaria de inglés: lectura en voz alta con evaluación de pronunciación,
vocabulario con repaso espaciado, ejercicios y feedback al hablar.

Funciona en cuatro sitios:

| Plataforma | Cómo se ejecuta |
|---|---|
| **Chrome** (web) | https://pitermontesc.github.io/EnglishPMapp/ · se puede instalar como app desde Chrome. |
| **Mac** (Apple Silicon) | App nativa: el proyecto de Xcode en `ios/` corre en Mac como "Designed for iPad". |
| **iPhone** | El mismo proyecto de `ios/`, instalado por cable con `npm run iphone:install`. |
| **Android** | El proyecto de `android/`; GitHub Actions compila el APK (este Mac no tiene Java ni el SDK de Android). |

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
- **Festividades de tu país:** además de las generales, la app añade las del país del usuario: su fiesta
  nacional con los colores de la bandera (sombrero, zapatillas, luces y confeti) y, en algunos, una fiesta
  propia: Día de Muertos en México, Inti Raymi en Perú y Carnaval en Bolivia, Brasil, Colombia, Panamá,
  República Dominicana y Uruguay. El país sale de la zona horaria del dispositivo (y, si no, de la región del
  idioma), sin enviar nada a ningún servicio; se puede elegir a mano en **Settings → Country for holidays**.
  Los países y sus fiestas están en `src/countries.js`.
- **Sincronizar entre dispositivos:** opcional, con un gist secreto de tu cuenta de GitHub y tu propio token
  (se guarda solo en el dispositivo).

## Requisitos

- Node.js 20 o superior
- **Mac e iPhone:** Xcode (App Store). La primera vez: `sudo xcode-select -s /Applications/Xcode.app`.
- **Android:** nada en el Mac; el APK se compila en GitHub Actions.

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

### iPhone

```bash
npm run iphone:install
```

Compila la app para iPhone y la instala en el primer iPhone conectado al Mac (reemplaza la versión anterior
y conserva sus datos). No la abre: para abrirla al terminar, `OPEN=1 npm run iphone:install`. Con varios iPhone
conectados se elige uno con `IPHONE="<nombre o UDID>"`.

La primera vez, en el iPhone:

1. Conéctalo por cable, desbloquéalo y pulsa **Confiar en este ordenador**.
2. Ajustes → Privacidad y seguridad → **Modo de desarrollador** → activado (el iPhone se reinicia).
3. Después de la primera instalación: Ajustes → General → **VPN y gestión de dispositivos** → tu Apple ID → Confiar.

La firma es la misma que la del Mac (tu *Personal Team*, firma automática): Xcode añade el iPhone al perfil
la primera vez. Con una cuenta gratuita la app deja de abrir a los 7 días: vuelve a ejecutar `npm run iphone:install`.

### Android

Cada cambio en `main` que toca la app lanza el workflow **Android** (`.github/workflows/android.yml`): compila la
web, la copia al proyecto de `android/` y genera un APK de depuración. El APK queda como artefacto del run y, en
`main`, reemplaza `DailyEnglish.apk` en la release **android-latest**, así que el enlace de descarga no cambia:

https://github.com/pitermontesc/EnglishPMapp/releases/download/android-latest/DailyEnglish.apk

Ábrelo en el teléfono Android, descárgalo y ábrelo; Android pide permiso para instalar apps de esa fuente
(el navegador o la app de archivos). También se puede lanzar a mano desde la pestaña Actions (*Run workflow*).

**Actualizar sin perder los datos.** Android solo instala un APK encima de otro si los dos están firmados con
la misma clave. Sin configurar nada, cada run firma con una clave de depuración nueva y hay que desinstalar la
app antes de instalar la siguiente (y se pierde el progreso, salvo que esté sincronizado con el gist). Para fijar
la clave, una sola vez, en el Mac (no hace falta Java):

```bash
openssl req -x509 -newkey rsa:2048 -nodes -days 10000 -subj "/CN=Android Debug/O=Android/C=US" -keyout key.pem -out cert.pem
openssl pkcs12 -export -inkey key.pem -in cert.pem -name androiddebugkey -passout pass:android \
  -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES -out debug.keystore
base64 -i debug.keystore | pbcopy && rm key.pem cert.pem debug.keystore
```

y pega el texto copiado en GitHub → Settings → Secrets and variables → Actions → **New repository secret**,
con el nombre `ANDROID_DEBUG_KEYSTORE`. Desde ese momento todos los APK se instalan encima del anterior.

Para compilar en un ordenador con Android Studio: `npm run sync:android` y abrir la carpeta `android/`.

### Después de cambiar el código

```bash
npm run sync          # compila la web y copia los cambios a la app de Mac y de iPhone
npm run sync:android  # lo mismo para el proyecto de Android (lo hace también el workflow)
npm run deploy:web    # publica los cambios en la web
```

## Claude (historias, coaching y feedback)

La app usa tu propia clave de la API de Anthropic. Créala en
[console.anthropic.com](https://console.anthropic.com/settings/keys) y pégala en **Settings** dentro de la app.
La clave se guarda solo en el dispositivo y las llamadas van directo a la API de Anthropic,
sin servidor propio. Cada uso se cobra a tu cuenta de la API.

- Modelo por defecto: Claude Opus 5.5 (se puede cambiar a Sonnet 5.5 o Haiku 5.5 en Settings).
- Con la opción activada, al abrir la app se crea la historia del día si todavía no existe.
- La historia del día sale de las noticias: Claude busca en la web (hasta tres búsquedas, que se cobran aparte
  en la API) una noticia reciente y sorprendente de tecnología, ciencia o innovación y la cuenta como un relato
  con gancho, sin inventar datos. Bajo el título queda el enlace a la noticia, solo si la búsqueda la encontró de
  verdad (`src/core/news.js`). Si la clave no permite buscar, escribe sobre un hecho real y sorprendente.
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
así que la app sabe sin más qué textos tienen grabación: los reproduce, a menor velocidad con *Slow voice*.
Cada audio se descarga la primera vez que se usa y luego funciona sin conexión.

El resto (respuestas de Talk y Ask, historias de Claude, coaching) se dice así:

- **Web: la voz natural.** La misma voz Kokoro corre en el navegador (`src/platform/neural.js`, en un worker:
  `neural-worker.js`). El modelo (unos 90 MB) se descarga una vez de Hugging Face y queda guardado. Va por trozos
  (`src/core/voiceplan.js`): el primero es corto para que empiece enseguida, y cada siguiente se genera mientras
  suenan los anteriores, así que crecen a medida que hay audio en cola. Se corta en fin de frase, luego en comas y,
  solo si hace falta, antes de palabras como *and* o *because*. El worker quita el silencio que Kokoro pone
  alrededor de cada trozo (~0,8 s entre dos) y deja una pausa corta; Web Audio los encadena sin huecos. Para que vaya rápido necesita varios hilos, es decir, la página
  aislada (*cross-origin isolated*). GitHub Pages no manda esas cabeceras, así que las pone `public/sw.js`
  (`COOP: same-origin`, `COEP: credentialless`) en la página y en el script del worker. Funciona en Chrome, Edge y
  Firefox. Es la voz por defecto en el navegador de un ordenador; en el móvil hay que elegirla (por la descarga).
  Mientras carga, o donde no puede correr, habla la voz del sistema.
- **Voz del sistema: la más natural que haya** (`src/core/voices.js`). Primero las voces de Siri, luego Premium,
  Enhanced, "Google US English" y por último las compactas. Nunca elige las voces de broma ni las Eloquence.
  En la app de Mac/iPhone eso suele ser una voz de Siri en vez de Samantha compacta. En Android se queda la del
  sistema, que ya es buena.
- **Ajustes → Voice** deja elegir la voz natural, la mejor del dispositivo o una concreta, y escucharla.

Si un audio grabado no carga o no suena, se usa la voz que toque según lo anterior.

El script se puede repetir: solo graba los textos nuevos. La primera vez descarga el modelo (unos 90 MB).
Después de añadir una historia en `bundled/`, ejecuta `npm run audio` antes de publicar.

No publiques la versión web con una clave escrita en el código: cada persona pone la suya en Settings.

## Cómo funciona cada pieza

| Función | Chrome | Mac e iPhone | Android |
|---|---|---|---|
| Datos (lecciones, sesiones, palabras, vocabulario) | `localStorage` | Capacitor Preferences | igual |
| Micrófono (voz → texto) | Web Speech API de Chrome | Reconocimiento de Apple: `@capgo/capacitor-speech-recognition` | El mismo plugin con el reconocedor de Google (`SpeechRecognizer`), en sesión segmentada para que no se corte en cada pausa (Android 13+) |
| Voz (texto → voz) | Audios grabados con Kokoro; si no hay, Kokoro en el navegador (voz natural); mientras carga, `speechSynthesis` con la mejor voz | Audios grabados con Kokoro; si no hay, la mejor voz del sistema, p. ej. Siri (`@capacitor-community/text-to-speech`) | igual, con el motor de voz del teléfono |
| Claude | `@anthropic-ai/sdk` | igual | igual |
| Copia de seguridad | descarga de archivo | menú Compartir | menú Compartir |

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
- `tests/e2e/sync.mjs`: la sincronización entre dos dispositivos con un GitHub falso.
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
src/countries.js           el país del usuario (zona horaria, idioma) y sus festividades propias
src/buddy.js, src/ravncito/  Ravncito: dibujo, animaciones, disfraces y reacciones
src/game-ui.js             XP, metas, combos, medallas y celebraciones en pantalla
src/core/                  lógica pura con pruebas: texto y puntajes (text.js), fin de cada lectura (take.js),
                           XP y niveles (game.js), Sound Sprint (sprint.js), mezcla de datos al sincronizar (sync.js)
tests/unit/                pruebas de unidad (Vitest)
tests/e2e/                 simulacros en Chrome: un día completo (session.mjs) y toda la funcionalidad (features.mjs)
src/styles.css             estilos al estilo de ravn.com: siempre oscuro (cielo nocturno con brillo suave), títulos
                           en Inter, etiquetas en JetBrains Mono, tarjetas de cristal, botón blanco y detalles dorados
src/icons.css, src/ui-icons.js  iconos Lucide (los de Ravn UI), generados con npm run ui-icons
src/platform/              adaptadores: storage, speech, tts, ai (Claude, SDK cargado bajo demanda), files, gist (sincronización)
src/lessons/starter.json   historia incluida para usar la app sin clave
src/lessons/bundled/       historias incluidas en la app, una por fecha
src/lessons/audio.json     claves de los audios grabados (npm run audio)
scripts/make-audio.mjs     graba los audios con voz neuronal
public/audio/              audios grabados de las historias incluidas
public/                    manifest PWA, service worker, iconos web
assets/                    imágenes fuente de iconos y splash (npm run icons)
scripts/make-icons.mjs     dibuja los iconos
ios/                       proyecto de Xcode (app de Mac y de iPhone) generado por Capacitor
android/                   proyecto de Android generado por Capacitor (permisos en app/src/main/AndroidManifest.xml)
scripts/build-mac.sh, scripts/build-iphone.sh  compilan e instalan la app de Mac y la de iPhone
artifact/index.html        versión original que corre dentro de Claude (artifact)
```

## Iconos

```bash
npm run icons      # regenera el icono de la app y el splash para web, Apple y Android desde scripts/make-icons.mjs
npm run ui-icons   # regenera los iconos de la interfaz desde Lucide (scripts/make-ui-icons.mjs)
```

## Identificador de la app

`com.pitermontes.dailyenglish` (en `capacitor.config.json` y en el proyecto de Xcode). Para publicar en la
App Store haría falta una cuenta de desarrollador de Apple de pago.

## Versión dentro de Claude

`artifact/index.html` es la versión original publicada como artifact de Claude
(https://claude.ai/artifact/K6ScLg7cR9EAv2TUAPdawS). Usa las capacidades del runtime de Claude
(`window.claude`) y no comparte datos con las apps.

## Límite conocido

La pronunciación se evalúa por transcripción: se marca la palabra que el reconocimiento de voz
no entendió. No hay análisis fonético ni de entonación.
