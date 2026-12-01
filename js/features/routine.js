import { readJSON, writeJSON } from '../core/store.js';
import { DEFAULT_DATA, ORDER } from '../data/defaults.js';
import { celebrateStreakMilestone } from './celebrations.js';
import { STREAK_FORGIVE_PER_WEEK, computeStreak, isoDate, parseTimeHHMM, todayKey, weeklyForgivesRemaining } from '../lib/logic.js';

export const CHECK_STORAGE_KEY = 'veronica-checklist-state';
export const CHECK_LAST_ACTIVE_KEY = 'veronica-checklist-last-active';
export const STREAK_STORAGE_KEY = 'veronica-routine-history';

// Instantánea de antes de que loadCheckState() detecte el cambio de día y
// resetee el checklist de hoy — la necesitamos intacta para poder evaluar
// más abajo (una vez cargada `routine`) si el día que se está dejando atrás
// quedó 100% completo, y así cerrarlo en el historial de racha.
let previousLastActive = null;
let previousCheckSnapshot = {};

export function loadCheckState(){
  const state = {};
  ORDER.forEach(k => state[k] = new Set());
  try{
    const raw = localStorage.getItem(CHECK_STORAGE_KEY);
    if (raw){
      const parsed = JSON.parse(raw);
      ORDER.forEach(k => { if (Array.isArray(parsed[k])) state[k] = new Set(parsed[k]); });
    }
  }catch(e){ console.error('No se pudo leer el estado del checklist', e); }

  // La rutina es diaria: si cambió el día calendario desde la última vez
  // que se abrió la app, el checklist de HOY tiene que arrancar en blanco
  // (si no, quedaría tildado para siempre cada vez que vuelva a ser ese
  // mismo día de la semana). Los demás días quedan como estaban, para
  // poder mirar hacia atrás qué se hizo un día anterior.
  try{
    const today = isoDate(new Date());
    const lastActive = localStorage.getItem(CHECK_LAST_ACTIVE_KEY);
    if (lastActive !== today){
      const todaysKey = todayKey(new Date(), ORDER);
      state[todaysKey] = new Set();
      const plain = {};
      ORDER.forEach(k => plain[k] = [...state[k]]);
      localStorage.setItem(CHECK_STORAGE_KEY, JSON.stringify(plain));
      localStorage.setItem(CHECK_LAST_ACTIVE_KEY, today);
    }
  }catch(e){ console.error('No se pudo verificar la fecha del checklist', e); }

  return state;
}
export function saveCheckState(){
  const plain = {};
  ORDER.forEach(k => plain[k] = [...state[k]]);
  writeJSON(CHECK_STORAGE_KEY, plain, 'No se pudo guardar el checklist. Revisá el espacio disponible o si estás en modo privado.');
  recordTodayLog();
}

export let state = null;

// ---- Rutina semanal editable desde la app (persiste en localStorage) ----
export const ROUTINE_STORAGE_KEY = 'veronica-routine';

export function seedRoutine(){
  const seeded = {};
  ORDER.forEach(dayKey => {
    const day = DEFAULT_DATA[dayKey];
    seeded[dayKey] = {
      label: day.label,
      tag: day.tag,
      weekend: day.weekend,
      blocks: day.blocks.map((block, bIdx) => ({
        id: `seed-${dayKey}-b${bIdx}`,
        title: block.title,
        emoji: block.emoji,
        time: block.time,
        start: block.start || defaultBlockStart(day.weekend, bIdx, block.time),
        items: block.items.map((item, iIdx) => ({ ...item, id: `seed-${dayKey}-${bIdx}-${iIdx}` })),
      })),
    };
  });
  return seeded;
}

// Hora de inicio por defecto de un bloque (para recordatorios y para marcar
// el bloque "en curso"): la del rango de texto si tiene una ("6:00 – 12:30"),
// si no los horarios de fin de semana de siempre (9/14/21, Nivel 18).
const WEEKEND_STARTS = ['09:00', '14:00', '21:00'];
const WEEKDAY_STARTS = ['06:00', '12:30', '19:00'];
export function defaultBlockStart(weekend, bIdx, timeLabel){
  const m = /^\s*(\d{1,2}):(\d{2})/.exec(String(timeLabel || ''));
  if (m && parseTimeHHMM(`${m[1]}:${m[2]}`) !== null) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return (weekend ? WEEKEND_STARTS : WEEKDAY_STARTS)[bIdx] || '';
}

let idCounter = 0;
export function newId(prefix){
  idCounter = (idCounter + 1) % 1000;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

// Repara una rutina leída de disco/backup: días faltantes vuelven a la
// semilla, bloques e ítems sin id reciben uno, campos con tipo incorrecto se
// corrigen. Así un dato a medio romper nunca tira abajo el render.
export function normalizeRoutine(raw){
  const seed = seedRoutine();
  const out = {};
  let changed = false;
  ORDER.forEach(dayKey => {
    const day = raw && raw[dayKey];
    if (!day || !Array.isArray(day.blocks)){ out[dayKey] = seed[dayKey]; changed = true; return; }
    const weekend = typeof day.weekend === 'boolean' ? day.weekend : seed[dayKey].weekend;
    out[dayKey] = {
      label: DEFAULT_DATA[dayKey].label,
      tag: typeof day.tag === 'string' ? day.tag : seed[dayKey].tag,
      weekend,
      blocks: day.blocks.filter(b => b && typeof b === 'object').map((b, bIdx) => {
        const block = {
          id: typeof b.id === 'string' ? b.id : `blk-${dayKey}-${bIdx}`,
          title: typeof b.title === 'string' && b.title.trim() ? b.title : `Bloque ${bIdx + 1}`,
          emoji: typeof b.emoji === 'string' ? b.emoji : '⏰',
          time: typeof b.time === 'string' ? b.time : '',
          start: typeof b.start === 'string' && (b.start === '' || parseTimeHHMM(b.start) !== null)
            ? b.start : defaultBlockStart(weekend, bIdx, b.time),
          items: (Array.isArray(b.items) ? b.items : []).filter(i => i && typeof i.t === 'string').map((i, iIdx) => ({
            ...i, id: typeof i.id === 'string' ? i.id : `itm-${dayKey}-${bIdx}-${iIdx}`, e: typeof i.e === 'string' ? i.e : '📌',
          })),
        };
        if (block.id !== b.id || block.start !== b.start) changed = true;
        return block;
      }),
    };
  });
  return { routine: out, changed };
}

export function loadRoutine(){
  const raw = readJSON(ROUTINE_STORAGE_KEY, null);
  if (raw){
    const { routine: fixed, changed } = normalizeRoutine(raw);
    if (changed) writeJSON(ROUTINE_STORAGE_KEY, fixed);
    return fixed;
  }
  const seeded = seedRoutine();
  writeJSON(ROUTINE_STORAGE_KEY, seeded);
  return seeded;
}
export function saveRoutine(){
  writeJSON(ROUTINE_STORAGE_KEY, routine, 'No se pudo guardar el cambio en la rutina.');
  recordTodayLog();
  notifyRoutineChanged();
}

// Otros módulos (recordatorios, respaldo automático) se enteran de cambios
// en la rutina sin que este módulo dependa de ellos.
const routineListeners = new Set();
export function onRoutineChanged(fn){ routineListeners.add(fn); }
function notifyRoutineChanged(){ routineListeners.forEach(fn => { try{ fn(); }catch(e){ console.error(e); } }); }

// ---- Registro diario de cumplimiento (estadísticas, Etapa 3) ----
// { 'AAAA-MM-DD': { d: hechas, t: total, m: [ids sin hacer] } }. Se actualiza
// cada vez que cambia el checklist o la rutina de hoy, y al cerrar el día.
export const DAILY_LOG_KEY = 'veronica-daily-log';
const DAILY_LOG_MAX_DAYS = 800;

export function loadDailyLog(){
  const log = readJSON(DAILY_LOG_KEY, {});
  return log && typeof log === 'object' && !Array.isArray(log) ? log : {};
}

function writeLogEntry(iso, dayKey, doneIds){
  const day = routine && routine[dayKey];
  if (!day) return;
  const done = new Set(doneIds);
  const all = [];
  day.blocks.forEach(b => b.items.forEach(i => all.push(i.id)));
  const log = loadDailyLog();
  log[iso] = { d: all.filter(id => done.has(id)).length, t: all.length, m: all.filter(id => !done.has(id)) };
  const keys = Object.keys(log).sort();
  keys.slice(0, Math.max(0, keys.length - DAILY_LOG_MAX_DAYS)).forEach(k => delete log[k]);
  writeJSON(DAILY_LOG_KEY, log);
}

export function recordTodayLog(){
  if (!state || !routine) return;
  const key = todayKey(new Date(), ORDER);
  writeLogEntry(isoDate(new Date()), key, [...state[key]]);
}

export let routine = null;
// Estado efímero de edición inline del día visible (mini-formularios).
export const routineUi = {
  editMode: false, // modo "editar bloques" del día visible
  editingBlockIdx: null, // bloque con el formulario de edición abierto
  addingBlock: false, // formulario "nuevo bloque" abierto
  addingToBlock: null, // índice de bloque del día actual con el mini-formulario abierto, o null
  editingItemId: null, // id del item que se está editando en el día actual, o null
};

// ---- Racha de rutina: historial persistente de días 100% completos ----
export function loadRoutineHistory(){
  try{
    const raw = localStorage.getItem(STREAK_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }catch(e){ return []; }
}
export function saveRoutineHistory(history){
  writeJSON(STREAK_STORAGE_KEY, history, 'No se pudo guardar tu racha de rutina.');
}

// Si cambió el día calendario desde la última vez que se abrió la app (ver
// previousLastActive/previousCheckSnapshot arriba), evalúa si el día que se
// deja atrás quedó 100% completo contra la rutina editable actual y, si es
// así, lo agrega al historial persistente. Corre una sola vez por apertura
// en un día distinto — mismo punto donde loadCheckState() ya detecta el
// cambio de día.
// Decisión de spec (docs/specs/2026-08-18-nivel17-racha-cumples-caminata.md):
// se mide contra la rutina tal cual está AHORA, no una foto del día en
// cuestión — así un día con tareas agregadas/borradas se mide contra la
// versión editada. Trade-off aceptado: si se agrega o borra un ítem de ese
// día después de completarlo pero antes de que cambie la fecha, el conteo
// puede no reflejar lo que realmente se tildó en su momento.
export function closeRoutineHistoryIfDayChanged(){
  const today = isoDate(new Date());
  if (!previousLastActive || previousLastActive === today) return;
  const [y, m, d] = previousLastActive.split('-').map(Number);
  const prevWeekday = todayKey(new Date(y, m - 1, d), ORDER);
  const day = routine[prevWeekday];
  if (!day) return;
  const currentItemIds = new Set();
  day.blocks.forEach(b => b.items.forEach(i => currentItemIds.add(i.id)));
  const doneIds = Array.isArray(previousCheckSnapshot[prevWeekday]) ? previousCheckSnapshot[prevWeekday] : [];
  const doneCount = doneIds.filter(id => currentItemIds.has(id)).length;
  const total = totalItems(day);
  writeLogEntry(previousLastActive, prevWeekday, doneIds);
  if (total > 0 && doneCount === total){
    const history = loadRoutineHistory();
    if (!history.includes(previousLastActive)){
      history.push(previousLastActive);
      saveRoutineHistory(history);
    }
  }
}
// Arranque del dominio Rutina: toma la instantánea previa al reseteo diario,
// carga checklist + rutina y cierra en el historial el día que se dejó atrás.
// Se llama una sola vez desde app.js (antes eran efectos sueltos al cargar).
export function initRoutine(){
  try{ previousLastActive = localStorage.getItem(CHECK_LAST_ACTIVE_KEY); }catch(e){ previousLastActive = null; }
  try{ const raw = localStorage.getItem(CHECK_STORAGE_KEY); previousCheckSnapshot = raw ? JSON.parse(raw) : {}; }catch(e){ previousCheckSnapshot = {}; }
  state = loadCheckState();
  routine = loadRoutine();
  closeRoutineHistoryIfDayChanged();
  recordTodayLog();
}

// Cuántos ítems tiene el día `dayKey` y cuántos están tildados — compartido
// por renderDay() (progreso del día que se está viendo) y renderStreakBadge()
// (siempre sobre el día de hoy, sea o no el que se está viendo).
export function countDone(dayKey){
  const day = routine[dayKey];
  const total = totalItems(day);
  const done = day.blocks.reduce((s, b) => s + b.items.filter(i => state[dayKey].has(i.id)).length, 0);
  return { total, done };
}


export function renderStreakBadge(){
  const el = document.getElementById('streakBadge');
  if (!el) return;
  const today = isoDate(new Date());
  const todaysKey = todayKey(new Date(), ORDER);
  const { total, done } = countDone(todaysKey);
  const todayCompleted = total > 0 && done === total;
  const history = loadRoutineHistory().filter(d => d !== today);
  const streak = computeStreak(history, today, todayCompleted, STREAK_FORGIVE_PER_WEEK);
  celebrateStreakMilestone(streak);
  const forgiveEl = document.getElementById('streakForgiveHint');
  if (streak > 0){
    el.hidden = false;
    el.textContent = `🔥 ${streak} día${streak === 1 ? '' : 's'} seguido${streak === 1 ? '' : 's'}`;
    if (forgiveEl){
      forgiveEl.hidden = false;
      const remaining = weeklyForgivesRemaining(history, today, STREAK_FORGIVE_PER_WEEK);
      forgiveEl.textContent = remaining > 0 ? '❄️ 1 perdón disponible esta semana' : '❄️ Perdón usado esta semana';
    }
  } else {
    el.hidden = true;
    if (forgiveEl) forgiveEl.hidden = true;
  }
}

export function addRoutineItem(dayKey, blockIdx, text, emoji){
  const item = { id: newId('itm'), t: text, e: emoji || '📌' };
  routine[dayKey].blocks[blockIdx].items.push(item);
  saveRoutine();
}
export function updateRoutineItem(dayKey, blockIdx, itemId, text, emoji){
  const item = routine[dayKey].blocks[blockIdx].items.find(i => i.id === itemId);
  if (item){ item.t = text; item.e = emoji || item.e; }
  saveRoutine();
}
export function deleteRoutineItem(dayKey, blockIdx, itemId){
  const block = routine[dayKey].blocks[blockIdx];
  block.items = block.items.filter(i => i.id !== itemId);
  state[dayKey].delete(itemId);
  saveCheckState();
  saveRoutine();
}

export function totalItems(day){ return day.blocks.reduce((s,b)=>s+b.items.length,0); }

// ---- Rutina 100% configurable (Etapa 4) ----
// Bloques: nombre, emoji, rango de texto ("6:00 – 12:30" o "Libre") y hora
// de inicio "HH:MM" (la usan los recordatorios y el resaltado "Ahora").

function forgetChecks(dayKey, ids){
  ids.forEach(id => state[dayKey].delete(id));
  saveCheckState();
}

export function updateDayTag(dayKey, tag){
  routine[dayKey].tag = tag;
  saveRoutine();
}

export function updateBlock(dayKey, blockIdx, { title, emoji, time, start }){
  const block = routine[dayKey].blocks[blockIdx];
  if (!block) return;
  if (typeof title === 'string' && title.trim()) block.title = title.trim();
  if (typeof emoji === 'string' && emoji.trim()) block.emoji = emoji.trim();
  if (typeof time === 'string') block.time = time.trim();
  if (typeof start === 'string' && (start === '' || parseTimeHHMM(start) !== null)) block.start = start;
  saveRoutine();
}

export function addBlock(dayKey, { title, emoji, time, start }){
  const blocks = routine[dayKey].blocks;
  blocks.push({
    id: newId('blk'),
    title: (title || '').trim() || `Bloque ${blocks.length + 1}`,
    emoji: (emoji || '').trim() || '⏰',
    time: (time || '').trim(),
    start: parseTimeHHMM(start) !== null ? start : '',
    items: [],
  });
  sortBlocksByStart(dayKey);
  saveRoutine();
}

export function deleteBlock(dayKey, blockIdx){
  const [removed] = routine[dayKey].blocks.splice(blockIdx, 1);
  if (removed) forgetChecks(dayKey, removed.items.map(i => i.id));
  saveRoutine();
}

export function moveBlock(dayKey, blockIdx, delta){
  const blocks = routine[dayKey].blocks;
  const to = blockIdx + delta;
  if (to < 0 || to >= blocks.length) return;
  [blocks[blockIdx], blocks[to]] = [blocks[to], blocks[blockIdx]];
  saveRoutine();
}

// Bloques con hora de inicio quedan ordenados cronológicamente; los que no
// tienen hora mantienen su lugar relativo al final.
export function sortBlocksByStart(dayKey){
  const blocks = routine[dayKey].blocks;
  const withIdx = blocks.map((b, i) => ({ b, i, s: parseTimeHHMM(b.start) }));
  withIdx.sort((x, y) => (x.s ?? 1e9) - (y.s ?? 1e9) || x.i - y.i);
  routine[dayKey].blocks = withIdx.map(x => x.b);
}

export function moveItem(dayKey, blockIdx, itemId, delta){
  const items = routine[dayKey].blocks[blockIdx].items;
  const i = items.findIndex(it => it.id === itemId);
  const to = i + delta;
  if (i < 0 || to < 0 || to >= items.length) return;
  [items[i], items[to]] = [items[to], items[i]];
  saveRoutine();
}

// Copia la rutina de un día a otros (bloques y tareas con ids nuevos; lo
// tildado de los días destino se limpia porque sus tareas cambian).
export function copyDayTo(fromKey, toKeys){
  const src = routine[fromKey];
  toKeys.filter(k => k !== fromKey && routine[k]).forEach(k => {
    routine[k].tag = src.tag;
    routine[k].blocks = src.blocks.map(b => ({
      ...b, id: newId('blk'),
      items: b.items.map(it => ({ ...it, id: newId('itm') })),
    }));
    state[k] = new Set();
  });
  saveCheckState();
  saveRoutine();
}

export function resetRoutineToDefaults(){
  const seeded = seedRoutine();
  ORDER.forEach(k => { routine[k] = seeded[k]; state[k] = new Set(); });
  saveCheckState();
  saveRoutine();
}

// Lo que necesita el servidor de recordatorios: solo nombres de bloque y
// horas de inicio por día (nunca las tareas ni lo tildado).
export function reminderSchedule(){
  const out = {};
  ORDER.forEach(k => {
    out[k] = routine[k].blocks
      .filter(b => parseTimeHHMM(b.start) !== null)
      .map(b => ({ title: b.title.slice(0, 40), emoji: (b.emoji || '').slice(0, 8), start: b.start }));
  });
  return out;
}
