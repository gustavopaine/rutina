import webpush from 'web-push';

/* =========================================================================
   Worker de Rutina: recordatorios push + respaldo cifrado.

   Qué guarda (KV "SUBSCRIPTIONS"):
   - la suscripción push del teléfono y el HASH de su token secreto;
   - cumpleaños a avisar (solo nombre/día/mes) y días de anticipación;
   - horarios de los bloques por día (solo nombre del bloque + hora, nunca
     las tareas ni lo tildado);
   - respaldos cifrados de punta a punta (backup:<id>): bytes opacos, el
     Worker no tiene la clave para leerlos.

   Versión 3:
   - Autenticación: /subscribe recibe "Authorization: Bearer <token>" (un
     secreto aleatorio generado en el teléfono) y guarda su SHA-256. El resto
     de los endpoints de recordatorios exige ese mismo token. Antes eran
     abiertos: cualquiera con la URL podía pisar la lista de cumpleaños.
   - Horarios configurables: un solo cron cada 15 minutos (ver wrangler.toml)
     revisa qué bloques arrancan en esa ventana según los horarios guardados
     (y a las 8:00 ART manda el aviso de cumpleaños). Libera el cupo de 5
     crons del plan gratis. Los crons viejos siguen funcionando si el
     wrangler.toml no se actualizó (ver scheduled()).
   ========================================================================= */

const SUBSCRIPTION_KEY = 'veronica';
const TOKEN_HASH_KEY = 'token-hash';
const BIRTHDAYS_KEY = 'birthdays';
const NOTICE_DAYS_KEY = 'notice-days';
const SCHEDULE_KEY = 'schedule';
const DEFAULT_NOTICE_DAYS = 1;
const BACKUP_MAX_BYTES = 1_500_000;
const BIRTHDAY_HOUR_ART = 8;
const TICK_MINUTES = 15;

export const DAY_KEYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

// Horarios por defecto (los de siempre) si el teléfono nunca mandó los suyos.
export const DEFAULT_SCHEDULE = (() => {
  const week = [{ title: 'Mañana', emoji: '🌅', start: '06:00' }, { title: 'Tarde', emoji: '☀️', start: '12:30' }, { title: 'Noche', emoji: '🌙', start: '19:00' }];
  const weekend = [{ title: 'Mañana', emoji: '🌅', start: '09:00' }, { title: 'Tarde', emoji: '☀️', start: '14:00' }, { title: 'Noche', emoji: '🌙', start: '21:00' }];
  const out = {};
  DAY_KEYS.forEach(k => { out[k] = k === 'sabado' || k === 'domingo' ? weekend : week; });
  return out;
})();

// ---- Crons heredados (Nivel 16-18), por si wrangler.toml no se actualizó ----
const LEGACY_BLOCK_MESSAGES = {
  '0 9 * * MON-FRI':   { title: '🌅 Arrancó la Mañana',  body: 'Revisá tu rutina de hoy.' },
  '30 15 * * MON-FRI': { title: '☀️ Arrancó la Tarde',   body: 'Revisá tu rutina de hoy.' },
  '0 22 * * MON-FRI':  { title: '🌙 Arrancó la Noche',   body: 'Revisá tu rutina de hoy.' },
};
const LEGACY_BIRTHDAY_CRON = '0 11 * * *';
const LEGACY_WEEKEND_CRON = '0 0,12,17 * * SAT,SUN,MON';
const LEGACY_WEEKEND_MESSAGES = {
  9:  { title: '🌅 Arrancó la Mañana', body: 'Revisá tu rutina de hoy.' },
  14: { title: '☀️ Arrancó la Tarde',  body: 'Revisá tu rutina de hoy.' },
  21: { title: '🌙 Arrancó la Noche',  body: 'Revisá tu rutina de hoy.' },
};

// Inyectable para tests (en producción, web-push real).
export const deps = {
  sendNotification: (subscription, payload, env) => {
    webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
    return webpush.sendNotification(subscription, payload);
  },
};

// ---- Utilidades ----
// Argentina es UTC-3 fijo (sin horario de verano desde 2009).
export function toArgentina(now){
  const art = new Date(now.getTime() - 3 * 3600 * 1000);
  return { weekday: art.getUTCDay(), minutes: art.getUTCHours() * 60 + art.getUTCMinutes(), date: art };
}

export function parseHHMM(str){
  const m = /^(\d{2}):(\d{2})$/.exec(String(str || ''));
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

function corsHeaders(env){
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}
function reply(env, status, body = null, extra = {}){
  return new Response(body, { status, headers: { ...corsHeaders(env), ...extra } });
}

async function sha256Hex(text){
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function bearer(request){
  const h = request.headers.get('Authorization') || '';
  const m = /^Bearer ([a-f0-9]{32,128})$/i.exec(h.trim());
  return m ? m[1] : null;
}

// Comparación en tiempo constante (evita filtrar el hash por timing).
function safeEqual(a, b){
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// true si el pedido trae el token del teléfono suscripto. Compatibilidad: si
// la suscripción es anterior a los tokens (no hay hash guardado), se acepta
// hasta que el teléfono se vuelva a registrar (la app lo hace sola al abrir).
async function authorized(request, env){
  const storedHash = await env.SUBSCRIPTIONS.get(TOKEN_HASH_KEY);
  if (!storedHash) return true;
  const token = bearer(request);
  if (!token) return false;
  return safeEqual(await sha256Hex(token), storedHash);
}

export function isValidSubscription(sub){
  return !!(sub
    && typeof sub.endpoint === 'string' && /^https:\/\//.test(sub.endpoint) && sub.endpoint.length < 2048
    && sub.keys
    && typeof sub.keys.p256dh === 'string' && sub.keys.p256dh.length < 512
    && typeof sub.keys.auth === 'string' && sub.keys.auth.length < 512);
}

export function isValidBirthdayList(list){
  return Array.isArray(list) && list.length <= 500 && list.every(b =>
    b && typeof b.name === 'string' && b.name.trim().length > 0 && b.name.length <= 60
    && Number.isInteger(b.day) && b.day >= 1 && b.day <= 31
    && Number.isInteger(b.month) && b.month >= 1 && b.month <= 12
  );
}

const SCHEDULE_DAY_KEYS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
export function isValidSchedule(s){
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
  return SCHEDULE_DAY_KEYS.every(k => Array.isArray(s[k]) && s[k].length <= 12 && s[k].every(b =>
    b && typeof b.title === 'string' && b.title.length > 0 && b.title.length <= 40
    && (b.emoji === undefined || (typeof b.emoji === 'string' && b.emoji.length <= 8))
    && parseHHMM(b.start) !== null));
}

async function parseJsonBody(request, env, maxBytes = 64_000){
  const text = await request.text();
  if (text.length > maxBytes) return { ok: false, response: reply(env, 413, 'Demasiado grande') };
  try { return { ok: true, data: JSON.parse(text) }; }
  catch { return { ok: false, response: reply(env, 400, 'JSON inválido') }; }
}

async function deleteSubscriptionData(env){
  await Promise.all([SUBSCRIPTION_KEY, TOKEN_HASH_KEY, BIRTHDAYS_KEY, NOTICE_DAYS_KEY, SCHEDULE_KEY].map(k => env.SUBSCRIPTIONS.delete(k)));
}

async function sendPush(env, subscription, message){
  try {
    await deps.sendNotification(subscription, JSON.stringify(message), env);
  } catch (err){
    // 404/410: el navegador invalidó la suscripción — se limpia todo lo
    // asociado para no reintentar algo que nunca va a funcionar.
    if (err && (err.statusCode === 404 || err.statusCode === 410)) await deleteSubscriptionData(env);
    else throw err;
  }
}

// ---- Endpoints de recordatorios ----
async function handleSubscribe(request, env){
  const parsed = await parseJsonBody(request, env);
  if (!parsed.ok) return parsed.response;
  if (!isValidSubscription(parsed.data)) return reply(env, 400, 'Suscripción con forma inválida');
  const token = bearer(request);
  await env.SUBSCRIPTIONS.put(SUBSCRIPTION_KEY, JSON.stringify(parsed.data));
  if (token) await env.SUBSCRIPTIONS.put(TOKEN_HASH_KEY, await sha256Hex(token));
  else await env.SUBSCRIPTIONS.delete(TOKEN_HASH_KEY);
  return reply(env, 204);
}

async function handleUnsubscribe(request, env){
  if (!(await authorized(request, env))) return reply(env, 401, 'No autorizado');
  await deleteSubscriptionData(env);
  return reply(env, 204);
}

async function requireSubscribedAndAuthorized(request, env){
  if (!(await env.SUBSCRIPTIONS.get(SUBSCRIPTION_KEY))) return reply(env, 400, 'No hay suscripción activa');
  if (!(await authorized(request, env))) return reply(env, 401, 'No autorizado');
  return null;
}

async function handleBirthdays(request, env){
  const denied = await requireSubscribedAndAuthorized(request, env);
  if (denied) return denied;
  const parsed = await parseJsonBody(request, env);
  if (!parsed.ok) return parsed.response;
  if (!isValidBirthdayList(parsed.data)) return reply(env, 400, 'Lista de cumpleaños con forma inválida');
  await env.SUBSCRIPTIONS.put(BIRTHDAYS_KEY, JSON.stringify(parsed.data));
  return reply(env, 204);
}

async function handleNoticeDays(request, env){
  const denied = await requireSubscribedAndAuthorized(request, env);
  if (denied) return denied;
  const parsed = await parseJsonBody(request, env);
  if (!parsed.ok) return parsed.response;
  const days = parsed.data && parsed.data.days;
  if (!Number.isInteger(days) || days < 1 || days > 7) return reply(env, 400, 'Días de anticipación inválidos (1-7)');
  await env.SUBSCRIPTIONS.put(NOTICE_DAYS_KEY, String(days));
  return reply(env, 204);
}

async function handleSchedule(request, env){
  const denied = await requireSubscribedAndAuthorized(request, env);
  if (denied) return denied;
  const parsed = await parseJsonBody(request, env);
  if (!parsed.ok) return parsed.response;
  if (!isValidSchedule(parsed.data)) return reply(env, 400, 'Horarios con forma inválida');
  await env.SUBSCRIPTIONS.put(SCHEDULE_KEY, JSON.stringify(parsed.data));
  return reply(env, 204);
}

// ---- Respaldo cifrado ----
// El id (64 hex) se deriva del código de respaldo en el teléfono: conocerlo
// equivale a tener el código. El contenido es AES-GCM opaco.
const BACKUP_PATH = /^\/backup\/([a-f0-9]{64})$/;

export function isValidBackupBody(body){
  return !!(body && body.v === 1
    && typeof body.iv === 'string' && /^[A-Za-z0-9+/=]{16}$/.test(body.iv)
    && typeof body.ct === 'string' && /^[A-Za-z0-9+/=]+$/.test(body.ct));
}

async function handleBackup(request, env, id){
  const key = `backup:${id}`;
  if (request.method === 'GET'){
    const value = await env.SUBSCRIPTIONS.get(key);
    if (!value) return reply(env, 404, 'no backup');
    return reply(env, 200, value, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  }
  if (request.method === 'PUT'){
    const parsed = await parseJsonBody(request, env, BACKUP_MAX_BYTES);
    if (!parsed.ok) return parsed.response;
    if (!isValidBackupBody(parsed.data)) return reply(env, 400, 'Respaldo con forma inválida');
    await env.SUBSCRIPTIONS.put(key, JSON.stringify(parsed.data), { metadata: { updatedAt: new Date().toISOString() } });
    return reply(env, 204);
  }
  if (request.method === 'DELETE'){
    await env.SUBSCRIPTIONS.delete(key);
    return reply(env, 204);
  }
  return reply(env, 405, 'Método no permitido');
}

// ---- Programación ----
// Bloques cuyo inicio cae en la ventana (tick-15min, tick] del día ART.
export function dueBlocks(schedule, now){
  const { weekday, minutes } = toArgentina(now);
  const tick = Math.floor(minutes / TICK_MINUTES) * TICK_MINUTES;
  const day = (schedule && schedule[DAY_KEYS[weekday]]) || [];
  return day.filter(b => {
    const s = parseHHMM(b.start);
    return s !== null && s <= tick && s > tick - TICK_MINUTES;
  });
}

export function blockMessage(blocks){
  if (blocks.length === 1){
    const b = blocks[0];
    return { title: `${b.emoji ? b.emoji + ' ' : ''}Arrancó: ${b.title}`, body: 'Revisá tu rutina de hoy.' };
  }
  return { title: `⏰ Arrancan: ${blocks.map(b => b.title).join(', ')}`, body: 'Revisá tu rutina de hoy.' };
}

export function argentinaPlusDays(now, days){
  const art = new Date(now.getTime() - 3 * 3600 * 1000);
  const target = new Date(Date.UTC(art.getUTCFullYear(), art.getUTCMonth(), art.getUTCDate() + days));
  return { day: target.getUTCDate(), month: target.getUTCMonth() + 1 };
}

export function birthdayMessage(birthdays, now, noticeDays){
  const { day, month } = argentinaPlusDays(now, noticeDays);
  const matches = birthdays.filter(b => b.day === day && b.month === month);
  if (!matches.length) return null;
  const when = noticeDays === 1 ? 'Mañana' : `En ${noticeDays} días`;
  return { title: `🎂 ${when} cumple: ` + matches.map(b => b.name).join(', '), body: '¡No te olvides de saludar!' };
}

async function readJSONKey(env, key, fallback){
  const raw = await env.SUBSCRIPTIONS.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}

async function handleBirthdayCheck(env, now, subscription){
  const birthdays = await readJSONKey(env, BIRTHDAYS_KEY, []);
  if (!birthdays.length) return;
  const parsedNotice = parseInt((await env.SUBSCRIPTIONS.get(NOTICE_DAYS_KEY)) || '', 10);
  const noticeDays = Number.isInteger(parsedNotice) && parsedNotice >= 1 && parsedNotice <= 7 ? parsedNotice : DEFAULT_NOTICE_DAYS;
  const message = birthdayMessage(birthdays, now, noticeDays);
  if (message) await sendPush(env, subscription, message);
}

export async function runTick(env, now){
  const subscription = await readJSONKey(env, SUBSCRIPTION_KEY, null);
  if (!subscription) return;
  const schedule = await readJSONKey(env, SCHEDULE_KEY, DEFAULT_SCHEDULE);
  const due = dueBlocks(schedule, now);
  if (due.length) await sendPush(env, subscription, blockMessage(due));
  const { minutes } = toArgentina(now);
  if (Math.floor(minutes / TICK_MINUTES) * TICK_MINUTES === BIRTHDAY_HOUR_ART * 60){
    await handleBirthdayCheck(env, now, subscription);
  }
}

async function runLegacyCron(env, cron, now){
  const subscription = await readJSONKey(env, SUBSCRIPTION_KEY, null);
  if (!subscription) return;
  if (cron === LEGACY_BIRTHDAY_CRON) return handleBirthdayCheck(env, now, subscription);
  let message = LEGACY_BLOCK_MESSAGES[cron];
  if (cron === LEGACY_WEEKEND_CRON){
    const { weekday, date } = toArgentina(now);
    message = (weekday === 0 || weekday === 6) ? LEGACY_WEEKEND_MESSAGES[date.getUTCHours()] : null;
  }
  if (message) await sendPush(env, subscription, message);
}

export default {
  async fetch(request, env){
    const { pathname } = new URL(request.url);
    if (request.method === 'OPTIONS') return reply(env, 204);

    const backup = BACKUP_PATH.exec(pathname);
    if (backup) return handleBackup(request, env, backup[1]);

    if (request.method === 'POST'){
      if (pathname === '/subscribe') return handleSubscribe(request, env);
      if (pathname === '/unsubscribe') return handleUnsubscribe(request, env);
      if (pathname === '/birthdays') return handleBirthdays(request, env);
      if (pathname === '/notice-days') return handleNoticeDays(request, env);
      if (pathname === '/schedule') return handleSchedule(request, env);
    }
    if (request.method === 'GET' && pathname === '/health') return reply(env, 200, 'ok');
    return reply(env, 404, 'Not found');
  },

  async scheduled(event, env){
    const now = new Date(event.scheduledTime);
    if (event.cron === '*/15 * * * *') return runTick(env, now);
    return runLegacyCron(env, event.cron, now);
  },
};
