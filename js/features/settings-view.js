import { renderFloatingNotes } from '../core/effects.js';
import { getSettings, updateSettings } from '../core/settings.js';
import { clearAllData, requestPersistentStorage, storageInfo } from '../core/store.js';
import { bindBackupButtons } from './backup.js';
import { renderCloudSection } from './cloud.js';
import { renderMotivationalPhrasesSection } from './phrases.js';
import { setUserName, userName } from './profile.js';
import { bindReminderControls } from './reminders.js';
import { searchPlaces, updateWeatherCard } from './weather.js';
import { escapeHtml, geolocationErrorMessage } from '../lib/logic.js';

// ---- Pantalla de Ajustes (Etapa 2) ----
// Junta lo que antes estaba desparramado en el pie de página (respaldo,
// recordatorios, frases) más las preferencias nuevas: tema, animaciones,
// ubicación del clima, respaldo en la nube y almacenamiento.

export const APP_VERSION = '3.0.0';

function section(id, title, inner){
  return `<section class="settings-card" aria-labelledby="${id}-title">
    <h2 class="settings-title" id="${id}-title">${title}</h2>
    ${inner}
  </section>`;
}

function formatBytes(n){
  if (n === null || n === undefined) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function renderSettings(){
  const s = getSettings();
  const wrap = document.getElementById('dayContent');
  const lastExport = s.lastExportAt ? new Date(s.lastExportAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'nunca';

  wrap.innerHTML = `
    <div class="settings-banner">
      <div class="name">⚙️ Ajustes</div>
      <div class="banner-note">Preferencias de la app, respaldo de tus datos y recordatorios.</div>
    </div>

    ${section('st-look', '🎨 Apariencia', `
      <fieldset class="segmented" role="radiogroup" aria-label="Tema">
        ${[['system', '📱 Automático'], ['light', '☀️ Claro'], ['dark', '🌙 Oscuro']].map(([v, l]) => `
          <label><input type="radio" name="theme" value="${v}" ${s.theme === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}
      </fieldset>
      <label class="settings-check"><input type="checkbox" id="reduceMotionInput" ${s.reduceMotion ? 'checked' : ''}>
        <span>Reducir animaciones (sin confeti ni notas flotando de fondo)</span></label>
    `)}

    ${section('st-profile', '👤 Perfil', `
      <label for="settingsNameInput">Nombre que se muestra arriba</label>
      <input type="text" id="settingsNameInput" maxlength="40" value="${escapeHtml(userName)}">
      <label for="goalInput">Un día cuenta como "cumplido" en Progreso desde el</label>
      <select id="goalInput">${[100, 90, 80, 75, 50].map(v => `<option value="${v}" ${s.dailyGoalPct === v ? 'selected' : ''}>${v}% de las tareas</option>`).join('')}</select>
    `)}

    ${section('st-weather', '🌤️ Clima', `
      <p class="settings-help">Ubicación para la temperatura y la sugerencia de ropa: <strong id="weatherPlaceName">${escapeHtml(s.weatherLocation.name)}</strong></p>
      <div class="settings-inline">
        <label class="sr-only" for="placeSearchInput">Buscar ciudad</label>
        <input type="search" id="placeSearchInput" placeholder="Buscar ciudad…" autocomplete="off">
        <button type="button" class="settings-btn" id="placeSearchBtn">Buscar</button>
      </div>
      <div id="placeResults" class="place-results" aria-live="polite"></div>
      <button type="button" class="settings-btn" id="useMyLocationBtn">📍 Usar mi ubicación actual</button>
      <p class="settings-status" id="placeStatus" role="status" aria-live="polite"></p>
    `)}

    ${section('st-reminders', '🔔 Recordatorios', `
      <p class="settings-help">Avisos en el teléfono (aunque la app esté cerrada) a la hora de inicio de cada bloque y antes de cada cumpleaños.</p>
      <button type="button" id="reminderBtn" class="settings-btn primary" hidden>🔔 Activar recordatorios</button>
      <p id="reminderStatus" class="settings-status" role="status" aria-live="polite"></p>
      <div id="noticeDaysWrap" class="notice-days-wrap" hidden>
        <label for="noticeDaysInput">🎂 Avisar cumpleaños con</label>
        <select id="noticeDaysInput">${[1,2,3,4,5,6,7].map(n => `<option value="${n}">${n} día${n === 1 ? '' : 's'}</option>`).join('')}</select>
        <span>de anticipación</span>
      </div>
    `)}

    ${section('st-cloud', '☁️ Respaldo en la nube', '<div id="cloudSection"></div>')}

    ${section('st-file', '💾 Respaldo en archivo', `
      <p class="settings-help">Descargá todos tus datos en un archivo .json o restauralos desde uno. Último archivo descargado: <strong>${escapeHtml(lastExport)}</strong>.</p>
      <div class="settings-row-btns">
        <button type="button" id="exportBtn" class="settings-btn">⬇️ Exportar datos</button>
        <button type="button" id="importBtn" class="settings-btn">⬆️ Importar datos</button>
      </div>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
    `)}

    ${section('st-phrases', '💬 Frases motivacionales', '<div id="phrasesSection"></div>')}

    ${section('st-storage', '📦 Almacenamiento', `
      <dl class="storage-info" id="storageInfo"><dt>Calculando…</dt></dl>
      <button type="button" class="settings-btn" id="persistBtn" hidden>🔒 Proteger mis datos contra borrado automático</button>
    `)}

    ${section('st-danger', '🧨 Zona peligrosa', `
      <p class="settings-help">Borra todos los datos de la app en este teléfono (rutina, historial, cumpleaños, caminatas, ciclo, ajustes). No toca el respaldo en la nube.</p>
      <button type="button" class="settings-btn danger" id="wipeBtn">Borrar todos los datos</button>
    `)}

    <p class="settings-about">Rutina · versión ${APP_VERSION} · tus datos viven en este teléfono.</p>
  `;

  // Apariencia
  wrap.querySelectorAll('input[name="theme"]').forEach(r => r.onchange = () => updateSettings({ theme: r.value }));
  wrap.querySelector('#reduceMotionInput').onchange = (ev) => {
    updateSettings({ reduceMotion: ev.target.checked });
    renderFloatingNotes();
  };

  // Perfil
  wrap.querySelector('#settingsNameInput').onchange = async (ev) => {
    const value = ev.target.value.trim();
    if (!value){ ev.target.value = userName; return; }
    await setUserName(value);
  };
  wrap.querySelector('#goalInput').onchange = (ev) => updateSettings({ dailyGoalPct: Number(ev.target.value) });

  // Clima
  const placeStatus = wrap.querySelector('#placeStatus');
  const setPlace = (loc) => {
    updateSettings({ weatherLocation: loc });
    wrap.querySelector('#weatherPlaceName').textContent = loc.name;
    wrap.querySelector('#placeResults').innerHTML = '';
    placeStatus.textContent = `✅ Ubicación cambiada a ${loc.name}.`;
    updateWeatherCard({ force: true });
  };
  const doSearch = async () => {
    const q = wrap.querySelector('#placeSearchInput').value.trim();
    if (q.length < 2){ placeStatus.textContent = 'Escribí al menos 2 letras.'; return; }
    placeStatus.textContent = 'Buscando…';
    try{
      const results = await searchPlaces(q);
      const list = wrap.querySelector('#placeResults');
      placeStatus.textContent = results.length ? '' : 'No encontré esa ciudad.';
      list.innerHTML = '';
      results.forEach(r => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'place-result';
        b.textContent = r.name;
        b.onclick = () => setPlace(r);
        list.appendChild(b);
      });
    }catch(e){ placeStatus.textContent = 'No se pudo buscar (¿sin conexión?).'; }
  };
  wrap.querySelector('#placeSearchBtn').onclick = doSearch;
  wrap.querySelector('#placeSearchInput').addEventListener('keydown', (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); doSearch(); } });
  wrap.querySelector('#useMyLocationBtn').onclick = () => {
    if (!navigator.geolocation){ placeStatus.textContent = 'Este navegador no tiene acceso a la ubicación.'; return; }
    placeStatus.textContent = 'Buscando tu ubicación…';
    navigator.geolocation.getCurrentPosition(
      (pos) => setPlace({ name: 'Mi ubicación', lat: Math.round(pos.coords.latitude * 1000) / 1000, lng: Math.round(pos.coords.longitude * 1000) / 1000 }),
      (err) => { placeStatus.textContent = geolocationErrorMessage(err); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  };

  // Recordatorios, respaldo, frases
  bindReminderControls();
  renderCloudSection(wrap.querySelector('#cloudSection'));
  bindBackupButtons();
  renderMotivationalPhrasesSection();

  // Almacenamiento
  storageInfo().then(info => {
    const el = wrap.querySelector('#storageInfo');
    if (!el) return;
    const persistedTxt = info.persisted === true ? '✅ Protegido' : info.persisted === false ? '⚠️ El navegador podría borrarlo si se queda sin espacio' : '—';
    el.innerHTML = `
      <dt>Tus datos</dt><dd>${formatBytes(info.localBytes)}</dd>
      <dt>Espacio usado por la app</dt><dd>${formatBytes(info.usage)}</dd>
      <dt>Protección</dt><dd>${persistedTxt}</dd>`;
    const btn = wrap.querySelector('#persistBtn');
    if (info.persisted === false){
      btn.hidden = false;
      btn.onclick = async () => {
        const ok = await requestPersistentStorage();
        alert(ok ? 'Listo: tus datos quedaron protegidos.' : 'El navegador no lo permitió todavía. Instalar la app en la pantalla de inicio suele habilitarlo.');
        renderSettings();
      };
    }
  });

  // Borrar todo
  wrap.querySelector('#wipeBtn').onclick = () => {
    if (!confirm('¿Borrar TODOS los datos de la app en este teléfono? Esto no se puede deshacer.')) return;
    const word = prompt('Para confirmar, escribí BORRAR');
    if ((word || '').trim().toUpperCase() !== 'BORRAR') return;
    clearAllData();
    location.reload();
  };
}
