import { showSaveError } from './ui.js';

/* =========================================================================
   Capa de almacenamiento.

   - Registro único de claves (STORE_KEYS): de acá salen el exportar/
     importar, el respaldo en la nube y el "borrar todo", así ninguna clave
     nueva queda afuera de un backup por olvido (antes la lista se repetía
     a mano en exportData()/importData()).
   - Versión de esquema + migraciones: los datos guardados llevan número de
     versión; al arrancar (y al importar un backup viejo) se corren en orden
     las migraciones pendientes. Una migración que falla no bloquea la app.
   - Lectura/escritura JSON a prueba de errores: nunca lanza, avisa en
     pantalla si no se pudo guardar (espacio lleno, modo privado).
   ========================================================================= */

// field = nombre del campo en el archivo de backup (formato estable desde
// Nivel 3, no cambiar). cloud = viaja en el respaldo cifrado en la nube.
// sensitive = dato de salud: solo viaja a la nube si se habilita aparte.
export const STORE_KEYS = [
  { field: 'checklist',           key: 'veronica-checklist-state',        cloud: true },
  { field: 'checklistLastActive', key: 'veronica-checklist-last-active',  cloud: true },
  { field: 'walks',               key: 'veronica-walks-history',          cloud: true },
  { field: 'library',             key: 'veronica-media-library',          cloud: true },
  { field: 'dailySongs',          key: 'veronica-daily-songs',            cloud: true },
  { field: 'birthdays',           key: 'veronica-birthdays',              cloud: true },
  { field: 'routine',             key: 'veronica-routine',                cloud: true },
  { field: 'routineHistory',      key: 'veronica-routine-history',        cloud: true },
  { field: 'dailyLog',            key: 'veronica-daily-log',              cloud: true },
  { field: 'noticeDays',          key: 'veronica-birthday-notice-days',   cloud: true },
  { field: 'streakMilestone',     key: 'veronica-last-streak-milestone',  cloud: true },
  { field: 'cycleHistory',        key: 'veronica-cycle-history',          cloud: true, sensitive: true },
  { field: 'userName',            key: 'veronica-user-name',              cloud: true },
  { field: 'motivationalPhrases', key: 'veronica-motivational-phrases',   cloud: true },
  { field: 'settings',            key: 'veronica-settings',               cloud: true },
];

export const SCHEMA_VERSION_KEY = 'veronica-schema-version';
export const SCHEMA_VERSION = 2;

export function readRaw(key){
  try{ return localStorage.getItem(key); }catch(e){ return null; }
}

// Aviso (agrupado) de que cambió algún dato respaldable: lo escucha el
// respaldo automático en la nube sin que cada módulo tenga que llamarlo.
const BACKED_UP_KEYS = new Set(STORE_KEYS.map(k => k.key));
let changeTimer = null;
function notifyDataChanged(key){
  if (!BACKED_UP_KEYS.has(key) || typeof window === 'undefined') return;
  clearTimeout(changeTimer);
  changeTimer = setTimeout(() => window.dispatchEvent(new CustomEvent('rutina:data-changed')), 500);
}

export function writeRaw(key, value, errorMessage){
  try{
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    notifyDataChanged(key);
    return true;
  }catch(e){
    console.error('No se pudo guardar', key, e);
    if (errorMessage) showSaveError(errorMessage);
    return false;
  }
}

export function readJSON(key, fallback){
  const raw = readRaw(key);
  if (raw === null) return fallback;
  try{ return JSON.parse(raw); }
  catch(e){ console.error('Dato corrupto en', key, e); return fallback; }
}

export function writeJSON(key, value, errorMessage){
  return writeRaw(key, JSON.stringify(value), errorMessage);
}

// ---- Migraciones ----
// Cada entrada lleva los datos de la versión N-1 a la N. Son idempotentes:
// se pueden volver a correr sin romper nada (importar un backup viejo las
// vuelve a aplicar sobre datos que pueden estar a medio migrar).
const MIGRATIONS = {
  // v2: registro diario de cumplimiento (estadísticas). Se reconstruye lo que
  // se pueda desde el historial de días completos que ya existía (Nivel 17):
  // esos días entran como 100%, marcados como reconstruidos (b:1).
  2(){
    const log = readJSON('veronica-daily-log', {}) || {};
    const history = readJSON('veronica-routine-history', []);
    if (Array.isArray(history)){
      history.forEach(iso => {
        if (typeof iso === 'string' && !log[iso]) log[iso] = { d: 1, t: 1, m: [], b: 1 };
      });
    }
    // Ítems sin id (backups muy viejos o editados a mano): sin id no se
    // pueden editar ni borrar desde la UI.
    ['veronica-birthdays', 'veronica-media-library', 'veronica-daily-songs', 'veronica-cycle-history', 'veronica-motivational-phrases'].forEach(key => {
      const list = readJSON(key, null);
      if (!Array.isArray(list)) return;
      let changed = false;
      list.forEach((item, i) => {
        if (item && typeof item === 'object' && !item.id){ item.id = `mig-${Date.now()}-${i}`; changed = true; }
      });
      if (changed) writeJSON(key, list);
    });
    writeJSON('veronica-daily-log', log);
  },
};

export function currentSchemaVersion(){
  const n = parseInt(readRaw(SCHEMA_VERSION_KEY) || '1', 10);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function runMigrations(){
  let version = currentSchemaVersion();
  while (version < SCHEMA_VERSION){
    const next = version + 1;
    try{ MIGRATIONS[next] && MIGRATIONS[next](); }
    catch(e){ console.error(`Falló la migración a v${next}`, e); }
    version = next;
    writeRaw(SCHEMA_VERSION_KEY, String(version));
  }
}

// ---- Instantánea completa (backup local / nube) ----
export function snapshotData({ includeSensitive = true, cloudOnly = false } = {}){
  const data = {};
  STORE_KEYS.forEach(({ field, key, cloud, sensitive }) => {
    if (cloudOnly && !cloud) return;
    if (sensitive && !includeSensitive) return;
    const raw = readRaw(key);
    if (raw !== null) data[field] = raw;
  });
  return data;
}

// Restaura campos de un backup (formato plano de Nivel 3+). Los campos que
// no vienen no se tocan. Valida que cada valor sea JSON o texto razonable
// antes de escribir nada (todo o nada).
export function restoreData(payload){
  const writes = [];
  STORE_KEYS.forEach(({ field, key }) => {
    const value = payload[field];
    if (value === undefined || value === null) return;
    if (typeof value !== 'string') throw new Error(`Campo ${field} con formato inválido`);
    if (value.length > 5_000_000) throw new Error(`Campo ${field} demasiado grande`);
    if (field !== 'userName' && field !== 'noticeDays' && field !== 'checklistLastActive'){
      JSON.parse(value); // lanza si no es JSON válido
    }
    writes.push([key, value]);
  });
  writes.forEach(([key, value]) => writeRaw(key, value));
  const version = parseInt(payload.schemaVersion || '1', 10);
  writeRaw(SCHEMA_VERSION_KEY, String(Number.isInteger(version) && version > 0 ? Math.min(version, SCHEMA_VERSION) : 1));
  runMigrations();
  return writes.length;
}

export function clearAllData(){
  STORE_KEYS.forEach(({ key }) => writeRaw(key, null));
  ['veronica-walk-inprogress', 'veronica-weather-cache', SCHEMA_VERSION_KEY, 'veronica-cloud-backup', 'veronica-push-token']
    .forEach(key => writeRaw(key, null));
}

// ---- Almacenamiento persistente ----
// Sin esto, Chrome/Android puede borrar el localStorage de un sitio que no
// se abre seguido si el teléfono se queda sin espacio. Con la app instalada
// (PWA) Chrome suele concederlo sin preguntar.
export async function requestPersistentStorage(){
  try{
    if (!navigator.storage || !navigator.storage.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  }catch(e){ return null; }
}

export async function storageInfo(){
  const info = { persisted: null, usage: null, quota: null };
  try{
    if (navigator.storage && navigator.storage.persisted) info.persisted = await navigator.storage.persisted();
    if (navigator.storage && navigator.storage.estimate){
      const { usage, quota } = await navigator.storage.estimate();
      info.usage = usage; info.quota = quota;
    }
  }catch(e){ /* informativo nada más */ }
  let localBytes = 0;
  STORE_KEYS.forEach(({ key }) => { const v = readRaw(key); if (v) localBytes += (key.length + v.length) * 2; });
  info.localBytes = localBytes;
  return info;
}
