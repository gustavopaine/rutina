import { readJSON, writeJSON } from './store.js';

// ---- Preferencias de la app (una sola clave, un objeto) ----
// Todo lo configurable que no es contenido: tema, ubicación del clima,
// animaciones, respaldo. Se guarda como un objeto en 'veronica-settings'
// y se mezcla siempre con los valores por defecto, así una preferencia
// nueva no necesita migración.

const SETTINGS_KEY = 'veronica-settings';

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'system',            // 'system' | 'light' | 'dark'
  reduceMotion: false,        // apaga confeti de fondo y notas flotantes
  weatherLocation: { name: 'Viedma, Río Negro', lat: -40.8135, lng: -62.9967 },
  lastExportAt: null,         // ISO del último "Exportar datos"
  cloudIncludeCycle: false,   // el Ciclo viaja a la nube solo si se activa
  dailyGoalPct: 100,          // % del día que cuenta como "día cumplido" en estadísticas
});

let cache = null;

export function getSettings(){
  if (!cache){
    const saved = readJSON(SETTINGS_KEY, {}) || {};
    cache = { ...DEFAULT_SETTINGS, ...(typeof saved === 'object' ? saved : {}) };
  }
  return cache;
}

export function updateSettings(patch){
  cache = { ...getSettings(), ...patch };
  writeJSON(SETTINGS_KEY, cache, 'No se pudo guardar la configuración.');
  applyAppearance();
  return cache;
}

export function resetSettingsCache(){ cache = null; }

// ---- Tema y movimiento ----
const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

export function effectiveTheme(){
  const { theme } = getSettings();
  if (theme === 'light' || theme === 'dark') return theme;
  return darkQuery && darkQuery.matches ? 'dark' : 'light';
}

export function prefersReducedMotion(){
  if (getSettings().reduceMotion) return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function applyAppearance(){
  const root = document.documentElement;
  const theme = effectiveTheme();
  root.dataset.theme = theme;
  root.dataset.motion = prefersReducedMotion() ? 'reduced' : 'full';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#1E1720' : '#FF8A3D');
}

export function initSettings(){
  applyAppearance();
  if (darkQuery && darkQuery.addEventListener){
    darkQuery.addEventListener('change', () => { if (getSettings().theme === 'system') applyAppearance(); });
  }
}
