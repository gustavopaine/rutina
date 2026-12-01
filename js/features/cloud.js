import { getSettings, updateSettings } from '../core/settings.js';
import { readJSON, writeJSON } from '../core/store.js';
import { applyBackupPayload, buildBackupPayload } from './backup.js';
import { PUSH_SERVER_URL } from './reminders.js';
import { onRoutineChanged } from './routine.js';
import { escapeHtml } from '../lib/logic.js';

// ---- Respaldo en la nube cifrado de punta a punta (Etapa 5) ----
//
// Problema que resuelve: todo vive en el localStorage del teléfono; si se
// borran los datos del navegador, se cambia de celular o se pierde, se
// pierde todo. El "Exportar datos" manual depende de acordarse.
//
// Cómo funciona:
// - Se genera un CÓDIGO DE RESPALDO aleatorio (120 bits) que se muestra una
//   vez para anotarlo. De ese código se derivan (PBKDF2, 150.000 vueltas)
//   dos cosas: la clave AES-GCM que cifra los datos y el identificador del
//   respaldo en el servidor. El servidor (el mismo Worker de recordatorios)
//   solo ve bytes cifrados bajo un id opaco: no puede leer nada.
// - Con el código, cualquier otro teléfono puede restaurar.
// - Respaldo automático: después de cada cambio (agrupados, como mucho uno
//   cada 2 minutos) y al salir de la app.
// - El Calendario Menstrual queda AFUERA salvo que se active explícitamente
//   (Nivel 21: dato de salud). Aun activado, viaja cifrado.

const CLOUD_STATE_KEY = 'veronica-cloud-backup';
const KDF_SALT = 'rutina-cloud-backup-v1';
const KDF_ITERATIONS = 150000;
const MIN_UPLOAD_INTERVAL_MS = 2 * 60 * 1000;
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // base32 Crockford (sin I/L/O/U)

let keyCache = null; // { code, key, id }
let uploadTimer = null;
let uploading = null;

export function cloudState(){
  const s = readJSON(CLOUD_STATE_KEY, null);
  return s && typeof s === 'object' ? s : { enabled: false };
}
function saveCloudState(patch){
  const next = { ...cloudState(), ...patch };
  writeJSON(CLOUD_STATE_KEY, next);
  return next;
}

export function generateBackupCode(){
  const bytes = new Uint8Array(15);
  crypto.getRandomValues(bytes);
  let bits = 0, value = 0, out = '';
  bytes.forEach(b => {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5){ out += CODE_ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  });
  return out.match(/.{4}/g).join('-');
}

export function normalizeCode(code){
  return String(code || '').toUpperCase()
    .replace(/[IL]/g, '1').replace(/O/g, '0').replace(/U/g, 'V')
    .replace(/[^0-9A-Z]/g, '');
}

function b64(bytes){ let s = ''; new Uint8Array(bytes).forEach(b => { s += String.fromCharCode(b); }); return btoa(s); }
function unb64(str){ return Uint8Array.from(atob(str), c => c.charCodeAt(0)); }

async function deriveKeys(code){
  const norm = normalizeCode(code);
  if (norm.length !== 24) throw new Error('El código tiene que tener 24 caracteres.');
  if (keyCache && keyCache.code === norm) return keyCache;
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(norm), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(KDF_SALT), iterations: KDF_ITERATIONS, hash: 'SHA-256' }, base, 512));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const id = [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join('');
  keyCache = { code: norm, key, id };
  return keyCache;
}

export async function encryptPayload(code, payload){
  const { key, id } = await deriveKeys(code);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(payload));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return { id, body: { v: 1, iv: b64(iv), ct: b64(ct) } };
}

export async function decryptPayload(code, body){
  const { key } = await deriveKeys(code);
  if (!body || body.v !== 1) throw new Error('Formato de respaldo desconocido.');
  try{
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(body.iv) }, key, unb64(body.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }catch(e){
    throw new Error('No se pudo descifrar: el código no corresponde a este respaldo.', { cause: e });
  }
}

function deviceId(){
  let { deviceId: id } = cloudState();
  if (!id){ id = generateBackupCode().slice(0, 9); saveCloudState({ deviceId: id }); }
  return id;
}

async function serverError(response){
  if (response.status === 404) return new Error('El servidor todavía no tiene el respaldo en la nube habilitado (hay que actualizar el Worker).');
  if (response.status === 413) return new Error('El respaldo es demasiado grande.');
  return new Error(`El servidor respondió ${response.status}.`);
}

// ---- Subir ----
export async function uploadBackup({ force = false } = {}){
  const st = cloudState();
  if (!st.enabled || !st.code) return { skipped: 'disabled' };
  if (uploading) return uploading;
  uploading = (async () => {
    const payload = buildBackupPayload({ includeSensitive: !!getSettings().cloudIncludeCycle });
    delete payload.exportedAt;
    const fingerprint = await sha256(JSON.stringify(payload));
    if (!force && fingerprint === st.lastFingerprint) return { skipped: 'unchanged' };
    payload.exportedAt = new Date().toISOString();
    payload.deviceId = deviceId();
    const { id, body } = await encryptPayload(st.code, payload);
    const response = await fetch(`${PUSH_SERVER_URL}/backup/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!response.ok) throw await serverError(response);
    const now = new Date().toISOString();
    saveCloudState({ lastUploadAt: now, lastFingerprint: fingerprint, lastError: null, remoteUpdatedAt: now });
    return { uploaded: true };
  })();
  try{ return await uploading; }
  catch(e){ saveCloudState({ lastError: e.message }); throw e; }
  finally{ uploading = null; }
}

async function sha256(text){
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return b64(digest);
}

// Respaldo automático: agrupa cambios seguidos; respeta un mínimo entre
// subidas para no gastar el cupo de escrituras del plan gratis.
export function scheduleAutoBackup(delayMs = 20000){
  const st = cloudState();
  if (!st.enabled) return;
  clearTimeout(uploadTimer);
  const since = st.lastUploadAt ? Date.now() - Date.parse(st.lastUploadAt) : Infinity;
  const wait = Math.max(delayMs, MIN_UPLOAD_INTERVAL_MS - since);
  uploadTimer = setTimeout(() => { uploadBackup().catch(e => console.error('Respaldo automático falló', e)); }, wait);
}

// ---- Bajar / restaurar ----
export async function fetchRemote(code){
  const { id } = await deriveKeys(code);
  const response = await fetch(`${PUSH_SERVER_URL}/backup/${id}`);
  if (response.status === 404){
    const text = await response.text().catch(() => '');
    if (/no backup|sin respaldo/i.test(text)) return null;
    throw await serverError(response);
  }
  if (!response.ok) throw await serverError(response);
  const body = await response.json();
  return decryptPayload(code, body);
}

export async function restoreFromCloud(code){
  const payload = await fetchRemote(code);
  if (!payload) throw new Error('No hay ningún respaldo guardado con ese código.');
  const when = payload.exportedAt ? new Date(payload.exportedAt).toLocaleString('es-AR') : 'fecha desconocida';
  if (!applyBackupPayload(payload, `Se van a reemplazar los datos de este teléfono por el respaldo del ${when}. ¿Continuar?`)) return false;
  saveCloudState({ enabled: true, code: normalizeCode(code), lastUploadAt: new Date().toISOString(), remoteUpdatedAt: payload.exportedAt || null, lastError: null });
  return true;
}

export async function enableCloudBackup(){
  const code = generateBackupCode();
  saveCloudState({ enabled: true, code: normalizeCode(code), lastFingerprint: null, lastError: null });
  try{ await uploadBackup({ force: true }); }
  catch(e){ /* queda habilitado; el estado muestra el error y se reintenta solo */ }
  return code;
}

export async function disableCloudBackup({ deleteRemote = true } = {}){
  const st = cloudState();
  clearTimeout(uploadTimer);
  if (deleteRemote && st.code){
    try{
      const { id } = await deriveKeys(st.code);
      await fetch(`${PUSH_SERVER_URL}/backup/${id}`, { method: 'DELETE' });
    }catch(e){ console.error('No se pudo borrar el respaldo remoto', e); }
  }
  keyCache = null;
  saveCloudState({ enabled: false, code: null, lastUploadAt: null, lastFingerprint: null, lastError: null, remoteUpdatedAt: null });
}

export function formatCode(norm){ return (norm || '').match(/.{1,4}/g)?.join('-') || ''; }

// ---- Arranque ----
// Respaldo al salir (pantalla oculta) y periódico mientras está abierta.
export function initCloud(){
  onRoutineChanged(() => scheduleAutoBackup());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && cloudState().enabled) uploadBackup().catch(() => {});
  });
  window.addEventListener('rutina:data-changed', () => scheduleAutoBackup());
  if (cloudState().enabled) scheduleAutoBackup(5000);
}

// ---- UI (dentro de Ajustes) ----
function timeAgo(iso){
  if (!iso) return 'nunca';
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'recién';
  if (mins < 60) return `hace ${mins} min`;
  const h = Math.round(mins / 60);
  if (h < 24) return `hace ${h} h`;
  return new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}

export function renderCloudSection(container){
  const st = cloudState();
  const includeCycle = !!getSettings().cloudIncludeCycle;
  if (!st.enabled){
    container.innerHTML = `
      <p class="settings-help">Guarda una copia <strong>cifrada</strong> de tus datos para no perderlos si cambiás o perdés el teléfono. Nadie más puede leerla: solo se abre con tu código de respaldo.</p>
      <button type="button" class="settings-btn primary" id="cloudEnableBtn">☁️ Activar respaldo en la nube</button>
      <details class="settings-details">
        <summary>Tengo un código de respaldo (restaurar en este teléfono)</summary>
        <label for="cloudRestoreCode">Código de respaldo</label>
        <input type="text" id="cloudRestoreCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX">
        <button type="button" class="settings-btn" id="cloudRestoreBtn">⬇️ Restaurar</button>
      </details>
      <p class="settings-status" id="cloudStatus" role="status" aria-live="polite"></p>`;
    container.querySelector('#cloudEnableBtn').onclick = async (ev) => {
      ev.target.disabled = true;
      const code = await enableCloudBackup();
      renderCloudSection(container);
      showCodeDialog(container, code, true);
    };
    container.querySelector('#cloudRestoreBtn').onclick = () => doRestore(container, container.querySelector('#cloudRestoreCode').value);
    return;
  }

  container.innerHTML = `
    <div class="cloud-status-card ${st.lastError ? 'error' : 'ok'}">
      <div class="cloud-status-title">${st.lastError ? '⚠️ Respaldo con problemas' : '✅ Respaldo activado'}</div>
      <div class="cloud-status-text">Último respaldo: ${escapeHtml(timeAgo(st.lastUploadAt))}${st.lastError ? `<br>${escapeHtml(st.lastError)}` : ''}</div>
    </div>
    <div class="settings-row-btns">
      <button type="button" class="settings-btn primary" id="cloudUploadBtn">⬆️ Respaldar ahora</button>
      <button type="button" class="settings-btn" id="cloudShowCodeBtn">🔑 Ver código</button>
    </div>
    <div class="settings-row-btns">
      <button type="button" class="settings-btn" id="cloudRestoreNowBtn">⬇️ Restaurar desde la nube</button>
    </div>
    <label class="settings-check"><input type="checkbox" id="cloudIncludeCycle" ${includeCycle ? 'checked' : ''}>
      <span>Incluir el Calendario Menstrual (viaja cifrado; por defecto queda solo en el teléfono)</span></label>
    <button type="button" class="danger-link" id="cloudDisableBtn">Desactivar y borrar el respaldo de la nube</button>
    <p class="settings-status" id="cloudStatus" role="status" aria-live="polite"></p>`;

  const status = container.querySelector('#cloudStatus');
  container.querySelector('#cloudUploadBtn').onclick = async (ev) => {
    ev.target.disabled = true; status.textContent = 'Respaldando…';
    try{ await uploadBackup({ force: true }); status.textContent = ''; renderCloudSection(container); container.querySelector('#cloudStatus').textContent = '✅ Respaldo guardado.'; }
    catch(e){ renderCloudSection(container); container.querySelector('#cloudStatus').textContent = `No se pudo respaldar: ${e.message}`; }
  };
  container.querySelector('#cloudShowCodeBtn').onclick = () => showCodeDialog(container, formatCode(st.code), false);
  container.querySelector('#cloudRestoreNowBtn').onclick = () => doRestore(container, st.code);
  container.querySelector('#cloudIncludeCycle').onchange = (ev) => {
    if (ev.target.checked && !confirm('El Calendario Menstrual se va a incluir en el respaldo, cifrado con tu código (el servidor no puede leerlo). ¿Activar?')){
      ev.target.checked = false; return;
    }
    updateSettings({ cloudIncludeCycle: ev.target.checked });
    uploadBackup({ force: true }).catch(() => {});
  };
  container.querySelector('#cloudDisableBtn').onclick = async () => {
    if (!confirm('Se desactiva el respaldo y se borra la copia de la nube. Los datos de este teléfono no se tocan. ¿Continuar?')) return;
    await disableCloudBackup();
    renderCloudSection(container);
  };
}

async function doRestore(container, code){
  const status = container.querySelector('#cloudStatus');
  if (normalizeCode(code).length !== 24){ status.textContent = 'El código tiene 24 letras y números (los guiones no importan).'; return; }
  status.textContent = 'Buscando el respaldo…';
  try{
    if (await restoreFromCloud(code)){
      alert('Datos restaurados. La app se va a recargar.');
      location.reload();
    } else status.textContent = '';
  }catch(e){ status.textContent = e.message; }
}

function showCodeDialog(container, code, isNew){
  const dialog = document.createElement('dialog');
  dialog.className = 'app-dialog';
  dialog.innerHTML = `
    <h2>${isNew ? '🔑 Guardá tu código de respaldo' : '🔑 Tu código de respaldo'}</h2>
    <p>${isNew ? 'Anotalo en un lugar seguro (o sacale captura). Lo vas a necesitar para recuperar tus datos en otro teléfono. <strong>Sin este código no hay forma de abrir el respaldo.</strong>' : 'Con este código se restauran tus datos en cualquier teléfono. No lo compartas.'}</p>
    <div class="code-box" id="backupCodeText">${escapeHtml(code)}</div>
    <div class="settings-row-btns">
      <button type="button" class="settings-btn" id="copyCodeBtn">📋 Copiar</button>
      <button type="button" class="settings-btn primary" id="closeCodeBtn">Listo, lo guardé</button>
    </div>`;
  document.body.appendChild(dialog);
  dialog.querySelector('#copyCodeBtn').onclick = async () => {
    try{ await navigator.clipboard.writeText(code); dialog.querySelector('#copyCodeBtn').textContent = '✅ Copiado'; }
    catch(e){ dialog.querySelector('#copyCodeBtn').textContent = 'Copialo a mano'; }
  };
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.querySelector('#closeCodeBtn').onclick = close;
  dialog.addEventListener('cancel', close);
  if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
}
