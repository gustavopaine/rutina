import { readRaw, writeRaw } from '../core/store.js';
import { birthdays, loadBirthdays } from './birthdays.js';
import { onRoutineChanged, reminderSchedule } from './routine.js';
import { urlBase64ToUint8Array } from '../lib/logic.js';

// ---- Recordatorios push (Nivel 16) + push de cumpleaños (Nivel 17) ----
// Public key VAPID: es pública por diseño (viaja en cualquier cliente que
// se suscriba), no es un secreto. La clave privada vive solo en el Worker.
export const VAPID_PUBLIC_KEY = 'BKS7dha6Jk1ijHBI05bfuxaYk_Q_Lh028EfeUSndMCloJzHrfibh0Nmb18hnKru-dBnwhMG5nl9oFsDQt9NrBu0';
export const PUSH_SERVER_URL = 'https://rutina-veronica-push.gustavopaine.workers.dev';

// Best-effort: POST a un endpoint del Worker que requiere suscripción
// activa (el Worker igual lo rechazaría sin una). No hace nada si el
// navegador no soporta push o no hay suscripción, y nunca lanza — pensado
// para llamarse fire-and-forget. Compartido por syncBirthdaysToWorker() y
// syncNoticeDaysToWorker() (Nivel 17/18).
// ---- Token del dispositivo (Etapa 1: endpoints con autenticación) ----
// Antes cualquiera que conociera la URL del Worker podía pisar la lista de
// cumpleaños o desactivar los avisos. Ahora, al suscribirse, el teléfono
// genera un secreto aleatorio y se lo manda al Worker (que guarda solo su
// hash); todo pedido posterior lo tiene que presentar.
export const PUSH_TOKEN_KEY = 'veronica-push-token';

function randomToken(){
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function getPushToken(){ return readRaw(PUSH_TOKEN_KEY); }

function workerHeaders(){
  const headers = { 'Content-Type': 'application/json' };
  const token = getPushToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function currentSubscription(){
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

// Best-effort: POST a un endpoint del Worker que requiere suscripción
// activa. No hace nada si el navegador no soporta push o no hay
// suscripción, y nunca lanza — pensado para llamarse fire-and-forget.
export async function postToWorkerIfSubscribed(path, body, errorLabel){
  try{
    const subscription = await currentSubscription();
    if (!subscription) return;
    const response = await fetch(`${PUSH_SERVER_URL}${path}`, {
      method: 'POST',
      headers: workerHeaders(),
      body: JSON.stringify(body),
    });
    if (!response.ok) console.error(`El servidor de recordatorios rechazó la sincronización de ${errorLabel}`, response.status);
  }catch(e){ console.error(`No se pudo sincronizar ${errorLabel} con el servidor de recordatorios`, e); }
}

// Horarios de los bloques (Etapa 4): el Worker avisa a la hora de inicio de
// cada bloque de cada día. Solo viajan nombre de bloque + hora.
let scheduleTimer = null;
export function syncScheduleToWorker(){
  clearTimeout(scheduleTimer);
  scheduleTimer = setTimeout(() => {
    postToWorkerIfSubscribed('/schedule', reminderSchedule(), 'los horarios de la rutina');
  }, 1500);
}

// Manda solo nombre/día/mes (sin categoría ni año) al Worker — es lo único
// que necesita para armar el aviso "mañana cumple Fulano". Se llama al
// activar recordatorios y en cada alta/edición/baja de un cumpleaños.
// No relee localStorage acá: usa el `birthdays` en memoria tal cual está
// (el llamador es responsable de que esté al día — ver saveBirthdays() y
// subscribeToReminders()). Releerlo acá pisaría un guardado que acaba de
// fallar con la versión vieja de disco, en vez de sincronizar la nueva.
export async function syncBirthdaysToWorker(){
  const payload = birthdays.map(b => ({ name: b.name, day: b.day, month: b.month }));
  await postToWorkerIfSubscribed('/birthdays', payload, 'los cumpleaños');
}

// ---- Días de anticipación del aviso de cumpleaños (Nivel 18) ----
export const NOTICE_DAYS_STORAGE_KEY = 'veronica-birthday-notice-days';
let noticeDaysWrap = null;
let noticeDaysInput = null;

export function loadNoticeDays(){
  try{
    const raw = localStorage.getItem(NOTICE_DAYS_STORAGE_KEY);
    const n = raw ? parseInt(raw, 10) : 1;
    return Number.isInteger(n) && n >= 1 && n <= 7 ? n : 1;
  }catch(e){ return 1; }
}
export function saveNoticeDays(days){
  writeRaw(NOTICE_DAYS_STORAGE_KEY, String(days), 'No se pudo guardar la preferencia de aviso de cumpleaños.');
}

export async function syncNoticeDaysToWorker(){
  await postToWorkerIfSubscribed('/notice-days', { days: loadNoticeDays() }, 'los días de anticipación');
}


let reminderBtn = null;
let reminderStatus = null;

export function setReminderStatus(text){
  if (reminderStatus) reminderStatus.textContent = text;
}

export async function updateReminderButton(){
  if (!reminderBtn) return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription){
    reminderBtn.textContent = '🔕 Desactivar recordatorios';
    setReminderStatus('Recordatorios activados: avisan todos los días a la hora de inicio de cada bloque (editable en Rutina → ⚙️ Editar bloques).');
    if (noticeDaysWrap) noticeDaysWrap.hidden = false;
  } else {
    reminderBtn.textContent = '🔔 Activar recordatorios';
    setReminderStatus('');
    if (noticeDaysWrap) noticeDaysWrap.hidden = true;
  }
}

// Devuelve true si quedó realmente suscripto (navegador + Worker). false si
// no (permiso denegado, o el Worker no pudo guardar la suscripción) — en
// ese caso ya dejó su propio mensaje en reminderStatus, no lo pises.
export async function subscribeToReminders(){
  const permission = await Notification.requestPermission();
  if (permission !== 'granted'){
    setReminderStatus('No se activaron los recordatorios: falta el permiso de notificaciones del navegador.');
    return false;
  }
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });
  const token = randomToken();
  const response = await fetch(`${PUSH_SERVER_URL}/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(subscription),
  });
  if (!response.ok){
    // El navegador quedó suscripto pero el Worker no lo guardó: no sirve de
    // nada, así que la deshacemos en vez de mentir que quedó activado.
    await subscription.unsubscribe();
    setReminderStatus('No se pudo activar: el servidor de recordatorios no respondió. Probá de nuevo en un rato.');
    return false;
  }
  // Si nunca se visitó la pestaña Cumples esta sesión, `birthdays` sigue en
  // su valor inicial ([]) — hay que cargarlo antes de sincronizar.
  writeRaw(PUSH_TOKEN_KEY, token);
  await loadBirthdays();
  await Promise.all([
    syncBirthdaysToWorker(),
    syncNoticeDaysToWorker(),
    postToWorkerIfSubscribed('/schedule', reminderSchedule(), 'los horarios de la rutina'),
  ]);
  return true;
}

export async function unsubscribeFromReminders(subscription){
  await subscription.unsubscribe();
  await fetch(`${PUSH_SERVER_URL}/unsubscribe`, { method: 'POST', headers: workerHeaders() }).catch(() => {});
  writeRaw(PUSH_TOKEN_KEY, null);
}

// Engancha los controles (viven en Ajustes, que se re-renderiza): se llama
// cada vez que se dibuja esa pantalla.
export function bindReminderControls(){
  noticeDaysWrap = document.getElementById('noticeDaysWrap');
  noticeDaysInput = document.getElementById('noticeDaysInput');
  reminderBtn = document.getElementById('reminderBtn');
  reminderStatus = document.getElementById('reminderStatus');
  if (noticeDaysInput){
    noticeDaysInput.value = String(loadNoticeDays());
    noticeDaysInput.onchange = () => {
      const days = parseInt(noticeDaysInput.value, 10);
      saveNoticeDays(days);
      syncNoticeDaysToWorker(); // fire-and-forget, mismo motivo que saveBirthdays()
    };
  }
  if (reminderBtn && pushSupported()){
    reminderBtn.hidden = false;
    reminderBtn.onclick = async () => {
      reminderBtn.disabled = true;
      try{
        const existing = await currentSubscription();
        if (existing){
          await unsubscribeFromReminders(existing);
          await updateReminderButton();
        } else if (await subscribeToReminders()){
          await updateReminderButton();
        }
      }catch(e){
        console.error('No se pudo cambiar el estado de los recordatorios', e);
        setReminderStatus('Algo falló activando los recordatorios. Probá de nuevo.');
      }finally{
        reminderBtn.disabled = false;
      }
    };
    navigator.serviceWorker.ready.then(updateReminderButton).catch(() => {});
  } else if (reminderStatus){
    reminderStatus.textContent = 'Este navegador no permite recordatorios push. En iPhone, primero agregá la app a la pantalla de inicio.';
  }
}

export function pushSupported(){
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

// Arranque: si el teléfono ya estaba suscripto desde antes de que existiera
// el token (versiones previas), se vuelve a registrar con uno nuevo. Y cada
// cambio en la rutina re-sincroniza los horarios.
export function initReminders(){
  onRoutineChanged(syncScheduleToWorker);
  if (!pushSupported()) return;
  currentSubscription().then(async (subscription) => {
    if (!subscription || getPushToken()) return;
    const token = randomToken();
    const response = await fetch(`${PUSH_SERVER_URL}/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(subscription),
    });
    if (response.ok){
      writeRaw(PUSH_TOKEN_KEY, token);
      postToWorkerIfSubscribed('/schedule', reminderSchedule(), 'los horarios de la rutina');
    }
  }).catch(() => {});
}
