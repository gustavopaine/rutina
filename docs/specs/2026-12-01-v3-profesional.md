# Versión 3 — proyecto profesional y robusto

Pedido: "que sea realmente un proyecto profesional, robusto, y que tenga
las funciones con más capacidades". Prioridad elegida: ambos frentes por
etapas (base técnica primero, funciones encima). Funciones pedidas:
respaldo/sync, estadísticas, rutina configurable, ajustes y modo oscuro.

## Etapa 1 — Base técnica

| Problema | Solución | Dónde |
|---|---|---|
| `app.js` monolítico de ~2500 líneas, todo global, efectos al cargar | 23 módulos ES por dominio; cada uno exporta `init*()`; orden de arranque explícito | `app.js`, `js/**` |
| Claves de localStorage repetidas a mano en exportar/importar | Registro único `STORE_KEYS` | `js/core/store.js` |
| Sin versión de datos | `veronica-schema-version` + migraciones idempotentes (v2: registro diario reconstruido desde el historial de racha; ids faltantes) | `store.js` |
| Rutina corrupta rompía el render | `normalizeRoutine()` repara al cargar | `routine.js` |
| Importar un JSON corrupto escribía a medias | `restoreData()` valida todo antes de escribir | `store.js` |
| Android puede borrar datos de sitios poco usados | `navigator.storage.persist()` al arrancar + botón en Ajustes | `store.js`, `settings-view.js` |
| Fuentes y Leaflet desde CDNs (sin offline) | `vendor/` generado desde npm; Leaflet se carga al abrir Caminata | `scripts/build.js` |
| `CACHE_NAME` a mano | Precache con versión = hash del contenido; test que falla si está desactualizado | `precache-manifest.js`, `tests/precache.test.js` |
| SW se activaba solo a mitad de uso | Versión nueva en espera + aviso "Actualizar" | `service-worker.js`, `app.js` |
| Mapa sin señal | Caché de mosaicos OSM (600, stale-while-revalidate) | `service-worker.js` |
| Endpoints del Worker sin autenticación | Token aleatorio por dispositivo; el Worker guarda su SHA-256; comparación en tiempo constante; re-registro automático de suscripciones viejas | `worker.js`, `reminders.js` |
| Sin lint | ESLint flat config; encontró 2 bugs reales durante el trabajo | `eslint.config.js` |
| Contraste WCAG preexistente (grises 3.3:1, naranja 3.1:1) | Tokens `--*-text` separados de los de marca; auditoría automática en claro/oscuro | `styles.css` |

## Etapa 2 — Ajustes y modo oscuro

- ⚙️ en el encabezado (no en la barra inferior: con Progreso ya son 6).
- Tema automático/claro/oscuro con tokens CSS; se aplica antes de pintar
  (script inline) para evitar el destello claro.
- Reducir animaciones (además respeta `prefers-reduced-motion`).
- Ubicación del clima: buscador (geocoding de Open-Meteo) o GPS. El caché
  del clima pasa a ser por día **y** ubicación.
- Recordatorios, respaldo y frases se mudan del pie a Ajustes (mismos ids).

## Etapa 3 — Progreso

Registro diario `veronica-daily-log`: `{ fecha: { d, t, m: [ids sin hacer] } }`,
actualizado al tildar, al editar la rutina, al abrir y al cerrar el día.
Tope de 800 días. El día en curso se ve en el calendario pero no cuenta en
promedios ni "tareas salteadas". Toda la matemática en `logic.js` con tests.

## Etapa 4 — Rutina configurable

Bloques con `id`, `title`, `emoji`, `time` (texto) y `start` ("HH:MM").
Modo "⚙️ Editar bloques": editar, subir/bajar, borrar, agregar (se ordena
por hora), reordenar tareas, copiar el día a otros (ids nuevos, destilda
destinos), restaurar fábrica. `reminderSchedule()` manda al Worker solo
nombre + hora por día.

Worker: un cron `*/15 * * * *` reemplaza los 5 fijos y libera el cupo del
plan gratis; dispara los bloques cuyo inicio cae en la ventana
`(tick−15, tick]` (hora argentina, UTC−3 fijo) y revisa cumpleaños a las
8:00. Los crons viejos se siguen entendiendo si no se actualiza el toml.

## Etapa 5 — Respaldo cifrado

- Código de respaldo: 120 bits aleatorios en base32 Crockford
  (`XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`), tolerante a minúsculas, espacios y
  confusiones I/L/O.
- PBKDF2-SHA256 (150.000 vueltas) → 512 bits: 256 para AES-GCM, 256 como
  id del respaldo en el servidor. El servidor guarda `{ v, iv, ct }`.
- Automático: tras cambios (mín. 2 min entre subidas, cupo de escrituras
  del plan gratis de KV) y al ocultar la app; se omite si nada cambió
  (huella SHA-256).
- Calendario Menstrual excluido por defecto (decisión de Nivel 21);
  opt-in explícito con confirmación, siempre cifrado.

## Diferido

- Sincronización en vivo con fusión entre dos teléfonos usándose a la vez
  (hoy: último respaldo gana; restaurar es explícito).
- Reemplazar `alert/confirm` nativos por diálogos propios (los tests de
  Playwright dependen de los eventos `dialog`).
- Tipado (JSDoc + `tsc --checkJs`).
