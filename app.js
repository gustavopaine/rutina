import { spawnFallingConfetti } from './js/core/effects.js';
import { SECTIONS, current, initNav, switchTo } from './js/core/nav.js';
import { initSettings } from './js/core/settings.js';
import { requestPersistentStorage, runMigrations } from './js/core/store.js';
import { exportData, importData, initBackup } from './js/features/backup.js';
import { celebrateBlockComplete, celebrateStreakMilestone, dismissCelebrationBanner } from './js/features/celebrations.js';
import { initCloud } from './js/features/cloud.js';
import { renderMotivationalPhrasesSection } from './js/features/phrases.js';
import { initProfile } from './js/features/profile.js';
import { initReminders } from './js/features/reminders.js';
import { initRoutine } from './js/features/routine.js';
import { initWalk } from './js/features/walk.js';
import { updateWeatherCard } from './js/features/weather.js';

/* =========================================================================
   Punto de entrada de la app (ES module).

   Antes todo vivía en este archivo (≈2500 líneas, con efectos sueltos al
   cargar). Ahora cada dominio vive en su módulo bajo js/ y expone un
   init*() sin efectos al importarse: el orden de arranque es explícito y
   está todo acá, en un solo lugar.

   js/lib/      puente a la lógica pura (logic.js, testeada con Node)
   js/core/     infraestructura: storage + migraciones, UI común, navegación
   js/data/     datos "de fábrica" (semillas)
   js/features/ un módulo por sección de la app
   ========================================================================= */

// ---- PWA: registrar service worker (instalable + funciona offline) ----
// Si hay una versión nueva esperando, se ofrece actualizar (no se cambia la
// app sola en medio del uso). Al aceptar, el SW nuevo toma el control y se
// recarga una única vez.
function showUpdateToast(worker){
  if (document.getElementById('updateToast')) return;
  const toast = document.createElement('div');
  toast.id = 'updateToast';
  toast.className = 'update-toast';
  toast.setAttribute('role', 'status');
  toast.innerHTML = '<span>✨ Hay una versión nueva de la app.</span><button type="button">Actualizar</button>';
  toast.querySelector('button').onclick = () => {
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!reloaded){ reloaded = true; location.reload(); }
    });
    worker.postMessage({ type: 'SKIP_WAITING' });
  };
  document.body.appendChild(toast);
}

function registerServiceWorker(){
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try{
      const reg = await navigator.serviceWorker.register('./service-worker.js');
      if (reg.waiting && navigator.serviceWorker.controller) showUpdateToast(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const fresh = reg.installing;
        if (!fresh) return;
        fresh.addEventListener('statechange', () => {
          if (fresh.state === 'installed' && navigator.serviceWorker.controller) showUpdateToast(fresh);
        });
      });
      // Buscar actualizaciones al volver a la app (las PWAs quedan abiertas días).
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }catch(e){
      console.error('No se pudo registrar el service worker', e);
    }
  });
}

function boot(){
  // Superficie mínima para tests de punta a punta y depuración desde la
  // consola (con módulos ES las funciones ya no son globales de window).
  Object.assign(window, { celebrateStreakMilestone, celebrateBlockComplete, dismissCelebrationBanner, exportData, importData });

  runMigrations();
  initSettings();
  initRoutine();
  initProfile();
  initNav();
  initWalk();
  initBackup();
  initReminders();
  initCloud();
  spawnFallingConfetti();
  updateWeatherCard();
  renderMotivationalPhrasesSection();
  registerServiceWorker();
  requestPersistentStorage();
  // Accesos directos del ícono (manifest "shortcuts"): ?seccion=progreso etc.
  const requested = new URLSearchParams(location.search).get('seccion');
  switchTo(requested && SECTIONS.concat('ajustes').includes(requested) ? requested : current);
  window.__appBooted = true;
}

boot();
