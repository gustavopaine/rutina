# Rutina de Verónica

[![Tests](https://github.com/gustavopaine/rutina/actions/workflows/test.yml/badge.svg)](https://github.com/gustavopaine/rutina/actions/workflows/test.yml)

PWA (app web instalable, funciona sin conexión) para la rutina semanal de
Verónica, con tema de cuarteto (Euge Quevedo). **Versión 3** — ver
[Novedades de la versión 3](#novedades-de-la-versión-3).

- **Rutina semanal**: checklist por día con progreso, racha ("🔥 N días
  seguidos", con 1 perdón por semana) y celebraciones. **100% configurable
  desde la app**: tareas, y también bloques (nombre, emoji, horario, hora de
  inicio), su orden, agregar/borrar bloques, copiar un día a otros días y
  volver a la rutina de fábrica. El bloque en curso se marca "Ahora".
- **Progreso** 📊: calendario mensual con el % cumplido de cada día, racha
  actual y mejor racha, promedio de 30 días, qué días de la semana cuestan
  más, tareas que más se saltean y kilómetros caminados por semana.
- **Caminata**: GPS en vivo con mapa (Leaflet + OpenStreetMap) y
  estadísticas. El mapa funciona sin señal en zonas ya vistas.
- **Biblioteca**, **Cumpleaños**, **Calendario Menstrual** (100% local).
- **Clima y vestimenta** en el encabezado, para la ciudad que elijas.
- **Ajustes** ⚙️: modo claro/oscuro/automático, reducir animaciones, nombre,
  ubicación del clima, recordatorios, respaldo, frases motivacionales,
  estado del almacenamiento y borrar todo.
- **Recordatorios push** a la hora de inicio de cada bloque (la que
  configures) y antes de cada cumpleaños, aunque la app esté cerrada.
- **Respaldo en la nube cifrado de punta a punta** + exportar/importar a
  archivo. Restaurar en otro teléfono con un código de respaldo.

## Cómo abrirla

Ya está publicada en **https://gustavopaine.github.io/rutina/** — desde ahí
se puede instalar de verdad en el celular (Chrome → "Agregar a pantalla de
inicio"), con offline y Caminata por GPS funcionando.

También se puede abrir localmente con doble clic en `index.html` (sin
servidor), pero así el "modo offline / instalable como app" (service worker)
**no funciona** — el navegador lo bloquea por seguridad bajo `file://`.

Para probar el service worker en tu PC sin publicar nada, podés levantar un
servidor local desde esta carpeta con Node (sin dependencias):

```
node scripts/dev-server.js
```

y abrir `http://localhost:5173/index.html`. (También funciona
`python -m http.server 8000` si preferís Python.)

### Particularidades de instalarla en iPhone (Safari/iOS)

Cuando llegue el momento de instalar esto en un iPhone, tené en cuenta que
iOS se comporta distinto a Android/Chrome:

- **No hay instalación automática.** Safari no ofrece un cartel de "instalar
  la app" solo. Hay que abrir el sitio en Safari → tocar Compartir → "Agregar
  a la pantalla de inicio". El `manifest.json` (con `display: "standalone"`)
  ya está listo para eso, no hace falta ningún meta tag extra.
- **Wake Lock (pantalla encendida durante la caminata):** funciona en apps
  agregadas a la pantalla de inicio recién desde iOS 18.4 (antes tenía un bug
  conocido de Apple que lo rompía justo en ese modo). El código ya contempla
  que la API no exista (`if (!('wakeLock' in navigator)) return;`), así que
  en iOS viejo simplemente no se activa — no rompe nada, solo no ayuda a
  mantener la pantalla prendida.
- **El offline no es tan persistente como en Android.** Safari guarda bastante
  espacio por sitio, pero si la app no se abre durante varias semanas, iOS
  puede limpiar el caché del service worker y los datos guardados sin avisar.
  Por eso conviene usar de vez en cuando **⬇️ Exportar datos** (pie de página)
  como respaldo real, no depender solo de que iOS los mantenga para siempre.
- **Recordatorios push:** en iOS, Web Push solo funciona desde Safari 16.4+
  y únicamente para la app ya agregada a la pantalla de inicio (no desde
  Safari en una pestaña normal). Con una versión de iOS más vieja, el botón
  "🔔 Activar recordatorios" no va a aparecer — la app detecta que no está
  soportado y no rompe nada, simplemente no ofrece la opción.

Sources: [MagicBell — PWA iOS Limitations and Safari Support (2026)](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide), [Progressier — Screen Wake Lock PWA Demo](https://progressier.com/pwa-capabilities/screen-wake-lock), [OJapp — What PWAs Can and Cannot Do on iOS in 2026](https://tips.ojapp.app/en/pwa-ios-2026-complete-guide/)

## Estructura de archivos

Sin bundler ni paso de compilación obligatorio: el navegador carga los
archivos tal cual (módulos ES nativos).

```
index.html             Estructura de la página
styles.css             Estilos (tokens de color para tema claro/oscuro)
logic.js               Lógica pura sin DOM (fechas, rachas, estadísticas,
                       ciclo, distancia GPS) — testeada con Node
app.js                 Punto de entrada: orden de arranque explícito
js/core/               Infraestructura: store.js (almacenamiento, versión de
                       esquema y migraciones), settings.js (preferencias y
                       tema), nav.js (navegación), ui.js, effects.js
js/features/           Un módulo por sección: routine.js / routine-view.js,
                       progress.js, settings-view.js, cloud.js, reminders.js,
                       walk.js, library.js, birthdays.js, cycle.js, …
js/data/defaults.js    Datos "de fábrica" (rutina semilla, cumpleaños, colores)
js/lib/logic.js        Puente de módulo a logic.js
vendor/                Leaflet y tipografías (generado por npm run build)
precache-manifest.js   Lista de archivos para offline (generado)
service-worker.js      Offline, actualización, caché de mapas, push
manifest.json          Metadatos de la PWA (+ accesos directos del ícono)
cloudflare/            Worker: recordatorios push + respaldo cifrado
tests/                 Tests de lógica (Node) y de interfaz (Playwright)
```

## Cómo editar contenido

- **Cumpleaños**: se editan directo desde la pestaña "🎂 Cumples" (agregar,
  editar, borrar). No hace falta tocar código.
- **Rutina semanal**: todo desde la app. Tareas con ✏️ / ✕ / "+ Agregar
  tarea"; bloques con **⚙️ Editar bloques** (arriba de cada día): nombre,
  emoji, texto del horario, hora de inicio (la usan los recordatorios),
  subir/bajar, agregar, borrar, copiar el día a otros días y volver a la
  rutina de fábrica. La semilla de fábrica vive en `js/data/defaults.js`
  (`DEFAULT_DATA`).
- **Ítems de Biblioteca** que agregaste vos, y la **rotación de "canción del
  día"**: se editan y borran desde la propia pestaña "🎵 Biblioteca"
  (Nivel 20 — antes la canción del día era fija, hardcodeada en `app.js`).
  Los **accesos rápidos** fijos (Euge Quevedo, etc.) siguen fijos, se
  editan en la constante `QUICK_LINKS` en `app.js`.
- **Calendario Menstrual**: se registra, edita y borra desde la propia
  pestaña "🩸 Ciclo" (botón "Inicio del período" para el registro rápido,
  ✏️/✕ para editar/borrar cualquier entrada del historial). Nivel 21, dato
  sensible — 100% local, nunca se sincroniza al Worker.
- **Nombre del header** ("Verónica"): se edita tocando el lápiz ✏️ junto
  al nombre, arriba de todo. Se guarda en `localStorage` y viaja en
  exportar/importar datos (Nivel 23).
- **Frases motivacionales** de la celebración de bloque completo: se
  agregan, editan y borran desde ⚙️ Ajustes → Frases motivacionales, mismo patrón que Biblioteca/Cumpleaños. Arranca con
  un banco de 34 frases curadas; si el banco queda vacío, la celebración
  muestra un texto genérico de respaldo (Nivel 23).

## Desarrollo y tests

```
npm install                 # una vez
npx playwright install chromium   # una vez, para los tests de interfaz
node scripts/dev-server.js  # http://localhost:5173

npm run build     # regenera vendor/ y precache-manifest.js (correr después
                  # de cambiar cualquier archivo de la app)
npm run lint      # ESLint
npm test          # lógica pura + Worker + manifiesto offline (rápido)
npm run test:ui   # interfaz de punta a punta con Playwright
npm run test:all  # todo
```

- **Lógica pura** (`tests/*.test.js`): fechas, rachas, estadísticas,
  ciclo, distancia GPS, validación de rutina.
- **Worker** (`cloudflare/test/`): autenticación por token, horarios,
  cumpleaños, respaldo, limpieza de suscripciones muertas — con KV en
  memoria, sin Cloudflare.
- **Manifiesto offline** (`tests/precache.test.js`): falla si un archivo de
  la app cambió o se agregó sin correr `npm run build`.
- **Interfaz** (`tests/ui/*.spec.js`): checklist, rutina y bloques, Progreso,
  Ajustes y tema oscuro, recordatorios, respaldo cifrado (sube cifrado y
  otro "teléfono" restaura con el código), migraciones, importación
  corrupta, y la app abriendo **sin conexión** con mapa y tipografías.

El CI (GitHub Actions) corre lint, todos los tests y verifica que
`vendor/` y `precache-manifest.js` estén al día. El hook de pre-commit
(`git config core.hooksPath .githooks`) corre `npm test`.

## Dónde vive cada dato

Todo se guarda en el `localStorage` del navegador donde se usa la app (no hay
servidor ni base de datos). Eso significa que **es por navegador/dispositivo**:
si se abre desde otro celular o se borra el caché del navegador, no va a
tener el historial ni lo tildado. Las excepciones son la suscripción a
recordatorios push y, mientras esté activa, la lista de cumpleaños (ver más
abajo): esas sí viven en un servidor, porque sin eso no hay forma de que el
aviso llegue con la app cerrada — pero ni el checklist, ni el contenido de
la rutina, ni el historial de caminatas, ni el Calendario Menstrual viajan
nunca fuera del dispositivo (este último, nunca bajo ninguna circunstancia
— ver Nivel 21 más abajo).

Para no perder esos datos: **⚙️ Ajustes → Respaldo en la nube** (cifrado,
automático, se restaura en otro teléfono con el código de respaldo) o
**⬇️ Exportar datos** / **⬆️ Importar datos** (archivo .json). La app
además le pide al navegador "almacenamiento persistente" para que Android
no borre los datos si se queda sin espacio. Los botones de archivo están
en Ajustes y: exportan/restauran un archivo `.json` con
el checklist, el historial de caminatas, la biblioteca, los cumpleaños, el
Calendario Menstrual, el nombre del header y el banco de frases
motivacionales.

## Recordatorios push y respaldo en la nube (Worker)

Con **⚙️ Ajustes → 🔔 Activar recordatorios**, el teléfono recibe un push
**a la hora de inicio de cada bloque** (la que se configure en Rutina →
⚙️ Editar bloques; por defecto 6:00/12:30/19:00 de lunes a viernes y
9:00/14:00/21:00 el fin de semana, hora Argentina) y un aviso de
cumpleaños con 1 a 7 días de anticipación, aunque la app esté cerrada. El
aviso es "ciego": al servidor solo viajan nombres de bloque y horas, nunca
las tareas ni lo tildado.

El **respaldo en la nube** usa el mismo Worker: guarda solo datos
**cifrados en el teléfono** (AES-GCM, clave derivada del código de
respaldo con PBKDF2) bajo un identificador también derivado del código. El
servidor no puede leerlos. El Calendario Menstrual queda afuera salvo que
se active explícitamente en Ajustes.

Seguridad (v3): al suscribirse, el teléfono genera un token secreto y el
Worker guarda solo su hash; `/birthdays`, `/notice-days`, `/schedule` y
`/unsubscribe` exigen ese token (antes cualquiera con la URL podía pisar
la lista de cumpleaños). Teléfonos suscriptos con versiones anteriores se
re-registran solos con token al abrir la app.

### Setup / actualización del Worker (manual)

```
cd cloudflare
npm install
npm test --prefix ..        # opcional: tests del Worker

# Solo la primera vez:
npx web-push generate-vapid-keys
npx wrangler login
npx wrangler kv namespace create SUBSCRIPTIONS   # id → wrangler.toml
npx wrangler secret put VAPID_PRIVATE_KEY
# Completar VAPID_PUBLIC_KEY / ALLOWED_ORIGIN en wrangler.toml y
# VAPID_PUBLIC_KEY / PUSH_SERVER_URL en js/features/reminders.js

# Cada vez que cambia el Worker (incluida la v3):
npx wrangler deploy
```

**Importante para la v3:** hay que volver a desplegar el Worker
(`npx wrangler deploy`). El `wrangler.toml` nuevo reemplaza los 5 crons
fijos por uno solo cada 15 minutos (lee los horarios de cada bloque) —
libera el cupo del plan gratis. Hasta desplegarlo, los recordatorios
siguen andando con los horarios viejos, pero los horarios personalizados
y el respaldo en la nube no (la app avisa "el servidor todavía no tiene
el respaldo habilitado").

## Roadmap (niveles)

El proyecto avanza por niveles definidos junto con el usuario:

- **Nivel 1** — persistencia confiable: el checklist ya no se perdía al
  recargar, la app abre en el día correcto.
- **Nivel 2** — mantenibilidad: se separó en archivos, se sumó accesibilidad
  (checkboxes reales, tabs con ARIA) y quedó lista la base de PWA
  (manifest + service worker), aunque todavía sin publicar.
- **Nivel 3** — cumpleaños editables desde la app, exportar/importar datos,
  Wake Lock durante la caminata (no se apaga la pantalla) y mejores mensajes
  de error de GPS.
- **Nivel 4** — tareas de la rutina semanal editables desde la app (como ya
  pasaba con cumpleaños), confirmación antes de borrar o de importar un
  backup (para no perder datos por error), ítems de Biblioteca editables
  (antes solo se podían agregar/borrar), y una primera tanda de tests
  automáticos (`logic.js` + `tests/`, corren con `npm test`).
- **Nivel 5** — se corrigió un bug real: el checklist diario se guardaba por
  nombre de día de la semana, así que lo tildado un lunes seguía apareciendo
  tildado todos los lunes siguientes para siempre; ahora cada día calendario
  nuevo arranca en blanco. Se agrandaron los botones táctiles (✏️/✕) tras
  verificar el layout en un ancho de pantalla de celular real (360px), y se
  agregó un hook de pre-commit que corre los tests antes de cada commit.
- **Nivel 6** — se probó el modo offline de verdad (cortando la conexión con
  el service worker activo, no solo viendo que se registre): la app carga y
  el checklist funciona sin internet; solo lo que necesita red externa
  (tipografías, mapa) se degrada, como estaba previsto. Si se cierra la app
  a mitad de una caminata sin apretar "Detener", ahora se puede recuperar
  (guardar en el historial o descartar) la próxima vez que se abre la
  pestaña de Caminata — antes se perdía todo. Si el guardado en el
  navegador falla (espacio lleno, modo privado), ahora aparece un aviso
  visible en pantalla en vez de quedar solo en la consola.
- **Nivel 7** — se probó el tracking de caminata en vivo con GPS simulado
  de punta a punta (nunca se había probado el trackeo real, solo el
  guardado de datos): iniciar, acumular distancia/pasos, detectar el
  cambio a modo vehículo y guardar la sesión, todo funcionó. Los anuncios
  para lectores de pantalla ahora son puntuales (avisan la tarea tildada y
  el progreso) en vez de releer todo el panel del día en cada toque. Se
  auditó el contraste de color (WCAG AA) y se encontraron fallas graves en
  varios elementos chicos/funcionales (etiquetas de categoría, número de
  progreso, botones principales de Caminata/Biblioteca/Cumpleaños) — se
  oscurecieron esos casos puntuales sin tocar la paleta de colores por
  día/pestaña (que le da identidad a cada día). La pestaña activa quedó
  con una mejora parcial (sombra de texto) sin garantizar 4.5:1 en todos
  los días, como trade-off consciente para no tocar esa paleta compartida.

- **Nivel 8** — navegación por teclado completa en las pestañas (flechas
  mueven y activan, Home/End van a los extremos, patrón ARIA estándar de
  tabs). Pantalla de error amigable si algo falla al cargar (en vez de
  pantalla en blanco). Primeros tests de UI de punta a punta con
  Playwright (`tests/ui/`), cubriendo checklist, rutina, cumpleaños,
  biblioteca y la navegación por teclado nueva.
- **Nivel 9** — se terminó de cerrar el contraste WCAG que había quedado
  pendiente (pestaña activa y banners grandes): en vez de oscurecer la
  paleta de colores por día, se agregó una cortina oscura semitransparente
  detrás del texto, así el color de cada día no cambia en el resto de la
  app. De paso se encontró y arregló un bug real de layout: el texto de
  los banners de Caminata y Biblioteca usaba la misma clase CSS (`.note`)
  que las notitas musicales decorativas de fondo, lo que lo sacaba del
  flujo normal y lo hacía flotar encima del título (bug que ya estaba
  desde Nivel 2, nunca detectado visualmente hasta ahora). Se documentaron
  las particularidades de instalar la app en iPhone (Safari/iOS). Se
  agregaron tests de rendimiento: que `burstConfetti()` no deje elementos
  colgados en el DOM, que guardar una caminata larga (miles de puntos)
  siga siendo rápido, y que el uso normal no genere un crecimiento de
  memoria fuera de lo razonable.

- **Nivel 10** — publicada en GitHub Pages:
  https://gustavopaine.github.io/rutina/ — verificado de punta a punta
  (manifest, service worker activo por HTTPS real, checklist, sin errores
  de consola).
- **Nivel 11** — bloqueada la indexación en buscadores (`robots.txt` +
  meta `noindex`), ahora que el sitio contiene datos personales reales
  (nombres y fechas de cumpleaños) accesibles públicamente de verdad.
- **Nivel 12** — CI con GitHub Actions: `npm test` corre automáticamente
  en cada push a `main` y en cada pull request, para detectar
  regresiones en la lógica pura antes de que lleguen a la rama
  publicada. Mismo alcance que el hook de pre-commit (rápido, sin los
  tests de UI).
- **Nivel 13** — el CI ahora corre también los 13 tests de UI de
  Playwright (`ui-tests`, en paralelo con `unit-tests`), algo que en
  este entorno de desarrollo local es lento pero en las máquinas de
  GitHub Actions corre rápido y confiable. Si algo falla, sube el
  reporte HTML de Playwright como artefacto del workflow.
- **Nivel 14** — auditoría de criterios PWA sobre el sitio ya
  publicado (Lighthouse no llegó a correr en este entorno por un
  desfasaje de versión de Node, así que se verificó a mano cada
  criterio con Playwright): HTTPS ✓, manifest.json válido con nombre,
  `start_url` y `display: standalone` ✓, los 3 íconos declarados
  (192, 512, maskable) cargan ✓, viewport y theme-color ✓,
  apple-touch-icon ✓, service worker activo de verdad ✓. Cumple todos
  los criterios estándar de "instalable".
- **Nivel 15** — revisión de seguridad del repo público: sin secretos
  ni archivos sensibles en todo el historial de git. De paso se
  encontró y arregló un XSS real (de alcance acotado, sin backend ni
  otros usuarios, pero explotable vía un archivo de backup malicioso
  importado): los campos de texto libre que edita el usuario (nombre
  de cumpleaños, texto de tareas, título/link de biblioteca) se
  insertaban en el HTML sin escapar. Se agregó `escapeHtml()` en
  `logic.js` y se aplicó en todos los puntos de interpolación hacia
  HTML.
- **Nivel 16** — recordatorios push reales (llegan aunque la app esté
  cerrada) de lunes a viernes al arrancar cada bloque de la rutina.
  Como la app no tiene backend, esto necesitó agregar la primera pieza
  server-side del proyecto: un Worker de Cloudflare (gratis, en
  `cloudflare/`) con Cron Triggers que dispara el push a los 3 horarios
  fijos de los bloques. El aviso es "ciego" a propósito (no sabe qué
  tildaste) para que el checklist siga sin salir nunca del dispositivo.
  Ver [Recordatorios push](#recordatorios-push) arriba para el setup y
  `docs/specs/2026-08-18-recordatorios-push.md` para el diseño completo.
- **Nivel 17** — racha de rutina ("🔥 N días seguidos", con historial
  persistente por fecha calendario y cálculo en vivo), aviso de
  cumpleaños push (reutiliza el Worker del Nivel 16, un día antes,
  endpoint nuevo `/birthdays`) y panel de estadísticas de caminata
  (distancia total, esta semana, este mes, racha de días caminados,
  mejor caminata). `computeStreak()` en `logic.js` calcula ambas rachas
  (rutina y caminata) con el mismo algoritmo. Ver
  [Recordatorios push](#recordatorios-push) arriba y
  `docs/specs/2026-08-18-nivel17-racha-cumples-caminata.md` para el
  diseño completo.
- **Nivel 18** — cuatro piezas: recordatorio push también sábado y
  domingo (horarios propios, 9:00/14:00/21:00 ART, ya que esos bloques
  son "Libre"); aviso de cumpleaños con anticipación configurable (1-7
  días, select en el pie de página, endpoint nuevo `/notice-days`);
  racha de rutina con 1 perdón por semana calendario (no acumulable,
  automático, indicador "❄️" junto al badge); y Dependabot activado
  (PRs semanales de dependencias npm, raíz y `cloudflare/`, sin
  auto-merge). Ver
  `docs/specs/2026-08-19-nivel18-finde-cumples-config-perdones-dependabot.md`
  para el diseño completo.
- **Nivel 19** — cuatro piezas chicas: celebración especial (confetti
  grande + banner + anuncio) al completar un bloque entero, más allá del
  confetti chico por tarea; "canción del día" en Biblioteca
  (`songOfTheDay()` en `logic.js`, elegida determinísticamente por
  fecha); resumen semanal 100% local, visible solo en la pestaña Domingo
  (sin push, sin gastar cupo de cron — ya está en 5/5 desde Nivel 18); y
  sugerencia de vestimenta según el clima real del día (primera
  integración externa de datos del proyecto, vía
  [Open-Meteo](https://open-meteo.com/), gratis y sin API key, con la
  ubicación fija de Viedma). De paso se corrigió un bug real: el service
  worker interceptaba también los pedidos a APIs externas (no solo los
  archivos propios de la app), lo que rompía tanto el mock de tests como
  el manejo directo del navegador — ahora solo intercepta same-origin.
  Ver `docs/specs/2026-08-19-nivel19-celebracion-cancion-resumen-clima.md`
  para el diseño completo.
- **Nivel 20** — hito de racha (confetti grande + banner + anuncio al
  cruzar 5, 10, 30, 60 o 100 días seguidos), 100% local, mismo
  tratamiento visual que la celebración de bloque de Nivel 19: sin push,
  sin sincronizar nada al Worker (se descartó reabrir la privacidad de
  Nivel 16 para esto, y con eso también quedó fuera de este nivel
  resolver el presupuesto de Cron Triggers agotado desde Nivel 18, que
  sigue en Deferred). Además, la canción del día pasa de estar
  hardcodeada en `app.js` a ser editable desde la Biblioteca: mismo
  patrón de agregar/editar/borrar que ya tenían los ítems de biblioteca,
  con las canciones guardadas en `localStorage`. Ver
  `docs/specs/2026-08-19-nivel20-hito-racha-cancion-editable.md` para el
  diseño completo.
- **Nivel 21** — Calendario Menstrual: nueva pestaña 🩸 Ciclo con el mismo
  patrón robusto de Cumpleaños/Caminata/Biblioteca (registrar, editar,
  borrar, guardado en `localStorage`). Botón "Inicio del período" para
  registrar rápido; predicciones (día de ciclo, próximo período, ventana
  fértil) y promedios de duración calculados con funciones puras nuevas
  en `logic.js`, testeadas con TDD. Dato sensible (salud): 100% local, sin
  ninguna sincronización al Worker — a diferencia de Cumpleaños, verificado
  con un test de Playwright dedicado que falla si sale una sola request de
  red hacia el Worker durante el flujo completo. Ver
  `docs/specs/2026-08-20-nivel21-calendario-menstrual.md` para el diseño
  completo.
- **Nivel 22** — rediseño de interfaz de toda la app (7 pestañas de días +
  Caminata/Biblioteca/Cumples/Ciclo), aprobado tras revisar mockups en un
  canvas de diseño. Se mantiene la identidad temática (cuarteto/Euge
  Quevedo, colores por día, tipografía y tokens existentes); cambia la
  estructura: header compacto (franja fija de 60px con vinilo miniatura +
  nombre + subtítulo + clima, en vez de la escena grande que se repetía
  en las 11 pestañas) y navegación en 2 niveles (barra inferior fija con
  las 5 secciones + selector de día, más chico, visible solo dentro de
  Rutina). Corrige de paso 3 hallazgos de la revisión de código: contraste
  WCAG faltante en el estado activo de la barra inferior, el botón
  "Rutina" que siempre reseteaba al día de hoy en vez de recordar el
  último día visto, y falta de un `<h1>` de nivel superior tras sacar la
  escena del hero. Ver `docs/specs/2026-08-20-nivel22-rediseno-ui.md`
  para el diseño completo.
- **Nivel 23** — nombre editable y frases motivacionales. El nombre
  "Verónica" del header deja de estar hardcodeado: quien instale la app
  puede editarlo tocando el lápiz junto al nombre, se guarda en
  `localStorage` y viaja en exportar/importar datos. Además, la
  celebración de bloque completo (Nivel 19) deja de mostrar el texto
  genérico "¡Mañana/Tarde/Noche completa!" y en su lugar muestra una
  frase motivacional al azar de un banco curado (34 frases iniciales),
  editable desde el pie de página con el mismo patrón de
  agregar/editar/borrar ya usado en Biblioteca/Cumpleaños/Canción del
  día/Ciclo. Si el banco queda vacío, la celebración cae a un texto
  genérico de respaldo. Ver
  `docs/specs/2026-08-20-nivel23-nombre-editable-frases-motivacionales.md`
  para el diseño completo.

## Novedades de la versión 3

Objetivo: pasar de prototipo que creció por niveles a un proyecto
profesional y robusto. Diseño completo en
`docs/specs/2026-12-01-v3-profesional.md`.

**Base técnica**
- `app.js` (≈2500 líneas, todo global) dividido en 23 módulos ES con
  imports explícitos y arranque ordenado en un solo lugar.
- Capa de almacenamiento con registro único de claves, versión de esquema
  y migraciones; datos dañados se reparan al cargar en vez de romper la
  app; importar un backup valida todo antes de escribir (todo o nada).
- Almacenamiento persistente solicitado al navegador.
- Offline completo: tipografías y Leaflet incluidos en la app (antes
  CDNs), caché de mosaicos del mapa, precache versionado automáticamente
  por contenido, y aviso "Hay una versión nueva · Actualizar".
- Worker con autenticación por token, validaciones de tamaño, un solo cron.
- ESLint, tests del Worker, test del manifiesto offline, CI con build
  reproducible. De 76+70 tests a 105+91.
- Auditoría de contraste WCAG AA en todas las pantallas y ambos temas:
  se corrigieron fallas que venían de antes (grises de etiquetas, naranja
  de pestañas y botones).

**Funciones nuevas**
- Pantalla de Ajustes; modo oscuro / automático; reducir animaciones.
- Progreso: calendario, rachas, promedios, días difíciles, tareas
  salteadas, caminatas por semana.
- Rutina 100% configurable (bloques, horarios, orden, copiar días) y
  marca de bloque "Ahora".
- Recordatorios a la hora de cada bloque configurada.
- Respaldo en la nube cifrado de punta a punta + restaurar con código.
- Ubicación del clima elegible (buscador o GPS).
- Accesos directos en el ícono de la app (Progreso, Caminata, Cumples).

