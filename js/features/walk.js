import { getSettings } from '../core/settings.js';
import { writeJSON } from '../core/store.js';
import { bestWalkDistanceKm, formatDuration, geolocationErrorMessage, haversine, isoDate, totalWalkDistanceKm, walkDistanceThisMonth, walkDistanceThisWeek, walkStreakDays } from '../lib/logic.js';

// ---- Caminata en vivo (GPS + mapa gratuito OpenStreetMap/Leaflet) ----
export const STRIDE_M = 0.75; // largo de paso promedio para estimar pasos
export const VEHICLE_SPEED_KMH = 8; // por encima de esto, se asume vehículo
export const DEFAULT_CENTER = [-40.8135, -62.9967]; // Viedma, Río Negro (punto de partida por defecto)
export const STORAGE_KEY = 'veronica-walks-history';
export const WALK_INPROGRESS_KEY = 'veronica-walk-inprogress';

export let walkMap = null, walkPolyline = null, walkMarker = null;
export let walkWatchId = null, walkTracking = false;
export let walkPath = [], walkStartTime = null, walkTimerInterval = null;
export let walkHistory = [];
export let walkCurrentMode = 'walking'; // 'walking' | 'vehicle'
export let wakeLock = null;

export async function requestWakeLock(){
  if (!('wakeLock' in navigator)) return;
  try{
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  }catch(e){ console.error('No se pudo mantener la pantalla encendida', e); }
}
export async function releaseWakeLock(){
  if (!wakeLock) return;
  try{ await wakeLock.release(); }catch(e){ /* ya liberado */ }
  wakeLock = null;
}
export function initWalk(){
  document.addEventListener('visibilitychange', () => {
    if (walkTracking && document.visibilityState === 'visible' && !wakeLock){
      requestWakeLock();
    }
  });
}

// Lectura sincrónica compartida — loadWalkHistory() la usa para poblar el
// `walkHistory` de módulo (pestaña Caminata); renderWeeklySummary() (Nivel
// 19) la usa aparte para no depender de que esa pestaña ya se haya
// visitado esta sesión (mismo motivo que llevó al mismo patrón en
// syncBirthdaysToWorker() en Nivel 17).
export function readWalkHistoryFromStorage(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }catch(e){ return []; }
}
export async function loadWalkHistory(){
  walkHistory = readWalkHistoryFromStorage();
}

export async function saveWalkHistory(){
  writeJSON(STORAGE_KEY, walkHistory, 'No se pudo guardar el historial de caminatas.');
}

// ---- Recuperar una caminata si se cierra la app sin apretar "Detener" ----
export function saveInProgressWalk(){
  try{
    localStorage.setItem(WALK_INPROGRESS_KEY, JSON.stringify({
      startTime: walkStartTime,
      path: walkPath,
      mode: walkCurrentMode,
    }));
  }catch(e){ console.error('No se pudo guardar el progreso de la caminata', e); }
}
export function clearInProgressWalk(){
  try{ localStorage.removeItem(WALK_INPROGRESS_KEY); }catch(e){ /* nada que hacer */ }
}
export function loadInProgressWalk(){
  try{
    const raw = localStorage.getItem(WALK_INPROGRESS_KEY);
    return raw ? JSON.parse(raw) : null;
  }catch(e){ return null; }
}
export function walkStatsFromPath(path, startTime){
  const dist = path.reduce((sum, p, i) => i===0 ? 0 : sum + haversine(path[i-1], p), 0);
  const distKm = (dist/1000).toFixed(2);
  const lastT = path.length ? path[path.length-1].t : startTime;
  const elapsed = startTime ? lastT - startTime : 0;
  const steps = Math.round(dist / STRIDE_M);
  return { distKm, elapsed, steps };
}

export function renderWalkSummary(){
  const el = document.getElementById('walkSummaryStats');
  if (!el) return;
  const now = new Date();
  const totalKm = totalWalkDistanceKm(walkHistory);
  const weekKm = walkDistanceThisWeek(walkHistory, now);
  const monthKm = walkDistanceThisMonth(walkHistory, now);
  const streakDays = walkStreakDays(walkHistory, isoDate(now));
  const bestKm = bestWalkDistanceKm(walkHistory);
  el.innerHTML = `
    <div class="walk-stat"><div class="label">Distancia total</div><div class="value">${totalKm.toFixed(2)} km</div></div>
    <div class="walk-stat"><div class="label">Esta semana</div><div class="value">${weekKm.toFixed(2)} km</div></div>
    <div class="walk-stat"><div class="label">Este mes</div><div class="value">${monthKm.toFixed(2)} km</div></div>
    <div class="walk-stat"><div class="label">Racha de caminata</div><div class="value">🔥 ${streakDays}</div></div>
    <div class="walk-stat"><div class="label">Mejor caminata</div><div class="value">${bestKm.toFixed(2)} km</div></div>
  `;
}

export function renderWalkHistory(){
  const histEl = document.getElementById('walkHistoryList');
  if (!histEl) return;
  if (!walkHistory.length){
    histEl.innerHTML = '<div class="walk-empty">Todavía no registraste ninguna caminata 🚶‍♀️</div>';
    return;
  }
  histEl.innerHTML = '';
  [...walkHistory].reverse().slice(0, 15).forEach(sess => {
    const row = document.createElement('div');
    row.className = 'walk-session' + (sess.mode==='vehicle' ? ' vehicle' : '');
    row.innerHTML = `
      <div class="icon">${sess.mode==='vehicle' ? '🚗' : '🚶‍♀️'}</div>
      <div class="info">
        <div class="date">${sess.dateLabel}</div>
        <div class="detail">${sess.distanceKm} km · ${sess.durationLabel} · ${sess.steps} pasos aprox.</div>
      </div>
    `;
    histEl.appendChild(row);
  });
}

// Leaflet (≈150 KB) se carga recién la primera vez que se abre Caminata,
// desde vendor/ (incluido en el caché offline), no en cada arranque.
let leafletPromise = null;
export function loadLeaflet(){
  if (typeof L !== 'undefined') return Promise.resolve(true);
  if (!leafletPromise){
    leafletPromise = new Promise((resolve) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css';
      document.head.appendChild(css);
      const script = document.createElement('script');
      script.src = 'vendor/leaflet/leaflet.js';
      script.onload = () => resolve(true);
      script.onerror = () => { leafletPromise = null; resolve(false); };
      document.head.appendChild(script);
    });
  }
  return leafletPromise;
}

export function initWalkMap(){
  const el = document.getElementById('walkMap');
  if (!el || typeof L === 'undefined') return;
  walkMap = L.map(el, { zoomControl:true, attributionControl:true }).setView([getSettings().weatherLocation.lat, getSettings().weatherLocation.lng], 15);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(walkMap);
  walkPolyline = L.polyline([], { color:'#14B39E', weight:5 }).addTo(walkMap);
}

export function updateWalkStatsUI(){
  const dist = walkPath.reduce((sum, p, i) => i===0 ? 0 : sum + haversine(walkPath[i-1], p), 0);
  const distKm = (dist/1000).toFixed(2);
  const elapsed = walkStartTime ? Date.now() - walkStartTime : 0;
  const steps = Math.round(dist / STRIDE_M);
  const paceMinPerKm = dist > 0 ? (elapsed/60000) / (dist/1000) : 0;

  const distEl = document.getElementById('walkDistance');
  const timeEl = document.getElementById('walkTime');
  const stepsEl = document.getElementById('walkSteps');
  const paceEl = document.getElementById('walkPace');
  if (distEl) distEl.textContent = distKm + ' km';
  if (timeEl) timeEl.textContent = formatDuration(elapsed);
  if (stepsEl) stepsEl.textContent = steps.toLocaleString('es-AR');
  if (paceEl) paceEl.textContent = (dist>0 && paceMinPerKm>0 && paceMinPerKm<60) ? paceMinPerKm.toFixed(1)+' min/km' : '--';

  // Detección de modo por velocidad sostenida (últimos puntos)
  const recent = walkPath.slice(-4);
  if (recent.length >= 2){
    const recentDist = haversine(recent[0], recent[recent.length-1]);
    const recentTimeH = (recent[recent.length-1].t - recent[0].t) / 3600000;
    const speedKmh = recentTimeH > 0 ? recentDist/1000/recentTimeH : 0;
    walkCurrentMode = speedKmh > VEHICLE_SPEED_KMH ? 'vehicle' : 'walking';
  }
  const modeEl = document.getElementById('walkModeBadge');
  if (modeEl){
    modeEl.className = 'walk-mode' + (walkCurrentMode==='vehicle' ? ' vehicle' : '');
    modeEl.textContent = walkCurrentMode==='vehicle' ? '🚗 Se detectó movimiento en vehículo' : '🚶‍♀️ Caminando';
  }

  return { distKm, elapsed, steps };
}

export function startWalk(){
  if (!navigator.geolocation){
    alert('Este navegador no tiene acceso a GPS/ubicación.');
    return;
  }
  walkPath = [];
  walkStartTime = Date.now();
  walkTracking = true;
  if (walkPolyline) walkPolyline.setLatLngs([]);
  requestWakeLock();
  saveInProgressWalk();

  walkWatchId = navigator.geolocation.watchPosition((pos) => {
    const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, t: Date.now() };
    walkPath.push(p);
    if (walkMap){
      walkMap.setView([p.lat, p.lng], walkMap.getZoom() < 14 ? 16 : walkMap.getZoom());
      walkPolyline.addLatLng([p.lat, p.lng]);
      if (!walkMarker){
        walkMarker = L.circleMarker([p.lat, p.lng], { radius:7, color:'#fff', weight:2, fillColor:'#FF5FA8', fillOpacity:1 }).addTo(walkMap);
      } else {
        walkMarker.setLatLng([p.lat, p.lng]);
      }
    }
    updateWalkStatsUI();
    saveInProgressWalk();
  }, (err) => {
    console.error(err);
    alert(geolocationErrorMessage(err));
    if (walkPath.length === 0){
      // Nunca llegó a trackear ni un punto: cancelamos, no dejamos el botón "Detener" colgado.
      if (walkWatchId !== null) navigator.geolocation.clearWatch(walkWatchId);
      if (walkTimerInterval) clearInterval(walkTimerInterval);
      walkTracking = false;
      walkWatchId = null;
      releaseWakeLock();
      clearInProgressWalk();
      renderWalkControls();
    }
  }, { enableHighAccuracy:true, maximumAge:2000, timeout:10000 });

  walkTimerInterval = setInterval(updateWalkStatsUI, 1000);
  renderWalkControls();
}

export async function stopWalk(){
  if (walkWatchId !== null) navigator.geolocation.clearWatch(walkWatchId);
  if (walkTimerInterval) clearInterval(walkTimerInterval);
  walkTracking = false;
  walkWatchId = null;
  await releaseWakeLock();
  clearInProgressWalk();

  const { distKm, elapsed, steps } = updateWalkStatsUI();
  if (parseFloat(distKm) > 0.01){
    const session = {
      dateLabel: new Date().toLocaleDateString('es-AR', { weekday:'short', day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }),
      distanceKm: distKm,
      durationLabel: formatDuration(elapsed),
      steps: steps.toLocaleString('es-AR'),
      mode: walkCurrentMode,
      timestamp: Date.now(),
    };
    walkHistory.push(session);
    await saveWalkHistory();
    renderWalkHistory();
    renderWalkSummary();
  }
  walkMarker = null;
  renderWalkControls();
}

export function renderWalkControls(){
  const btnWrap = document.getElementById('walkBtnWrap');
  if (!btnWrap) return;
  if (walkTracking){
    btnWrap.innerHTML = `<button class="walk-btn stop" id="walkStopBtn">⏹ Detener caminata</button>`;
    document.getElementById('walkStopBtn').onclick = stopWalk;
  } else {
    btnWrap.innerHTML = `<button class="walk-btn" id="walkStartBtn">▶ Iniciar caminata</button>`;
    document.getElementById('walkStartBtn').onclick = startWalk;
  }
}

export async function renderWalk(){
  const wrap = document.getElementById('dayContent');
  wrap.innerHTML = `
    <div class="walk-banner">
      <div class="name">📍 Caminata en vivo</div>
      <div class="banner-note">Usa el GPS del celular y un mapa gratuito (OpenStreetMap). Necesitás dar permiso de ubicación y mantener esta pantalla abierta mientras caminás — no funciona en segundo plano.</div>
    </div>
    <div id="walkRecoverWrap"></div>
    <div id="walkMap"></div>
    <div class="walk-mode" id="walkModeBadge">🚶‍♀️ Esperando inicio…</div>
    <div class="walk-stats">
      <div class="walk-stat"><div class="label">Distancia</div><div class="value" id="walkDistance">0.00 km</div></div>
      <div class="walk-stat"><div class="label">Tiempo</div><div class="value" id="walkTime">0:00</div></div>
      <div class="walk-stat"><div class="label">Pasos aprox.</div><div class="value" id="walkSteps">0</div></div>
      <div class="walk-stat"><div class="label">Ritmo</div><div class="value" id="walkPace">--</div></div>
    </div>
    <div id="walkBtnWrap"></div>
    <div class="walk-history-title">Tus números</div>
    <div class="walk-summary-stats" id="walkSummaryStats"></div>
    <div class="walk-stats-note">Esta semana / Este mes / Racha cuentan solo caminatas guardadas desde este nivel en adelante.</div>
    <div class="walk-history-title">Historial de caminatas</div>
    <div id="walkHistoryList"></div>
  `;
  renderWalkControls();
  loadLeaflet().then((ok) => {
    // La pestaña pudo haber cambiado mientras cargaba.
    if (ok && document.getElementById('walkMap') && !document.querySelector('#walkMap.leaflet-container')) initWalkMap();
  });
  await loadWalkHistory();
  renderWalkHistory();
  renderWalkSummary();

  if (!walkTracking){
    const abandoned = loadInProgressWalk();
    if (abandoned && Array.isArray(abandoned.path) && abandoned.path.length >= 2){
      const stats = walkStatsFromPath(abandoned.path, abandoned.startTime);
      if (parseFloat(stats.distKm) > 0.01){
        const recoverWrap = document.getElementById('walkRecoverWrap');
        recoverWrap.innerHTML = `
          <div class="walk-recover-banner">
            <div class="walk-recover-text">Se cortó una caminata sin guardar: ${stats.distKm} km · ${formatDuration(stats.elapsed)}. ¿Qué hacemos?</div>
            <div class="walk-recover-actions">
              <button type="button" id="walkRecoverSaveBtn">💾 Guardar en el historial</button>
              <button type="button" id="walkRecoverDiscardBtn">🗑️ Descartar</button>
            </div>
          </div>
        `;
        document.getElementById('walkRecoverSaveBtn').onclick = async () => {
          const session = {
            dateLabel: new Date(abandoned.startTime).toLocaleDateString('es-AR', { weekday:'short', day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }),
            distanceKm: stats.distKm,
            durationLabel: formatDuration(stats.elapsed),
            steps: stats.steps.toLocaleString('es-AR'),
            mode: abandoned.mode || 'walking',
            timestamp: abandoned.startTime || Date.now(),
          };
          walkHistory.push(session);
          await saveWalkHistory();
          clearInProgressWalk();
          renderWalk();
        };
        document.getElementById('walkRecoverDiscardBtn').onclick = () => {
          clearInProgressWalk();
          renderWalk();
        };
      } else {
        clearInProgressWalk();
      }
    }
  }
}
