// Tests del Worker sin Cloudflare: KV en memoria y envío de push simulado.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {
  deps, dueBlocks, blockMessage, birthdayMessage, isValidSchedule, isValidBirthdayList,
  isValidBackupBody, DEFAULT_SCHEDULE, runTick,
} from '../src/worker.js';

function makeEnv(){
  const store = new Map();
  return {
    ALLOWED_ORIGIN: 'https://example.test',
    SUBSCRIPTIONS: {
      get: async (k) => (store.has(k) ? store.get(k) : null),
      put: async (k, v) => { store.set(k, v); },
      delete: async (k) => { store.delete(k); },
    },
    store,
  };
}

const SUB = { endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } };
const TOKEN = 'a'.repeat(64);
const call = (env, method, path, { body, token } = {}) => worker.fetch(new Request(`https://w.test${path}`, {
  method,
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
}), env);

// "ART" = UTC-3. Helper: fecha UTC equivalente a una hora argentina.
const art = (y, m, d, h, min = 0) => new Date(Date.UTC(y, m - 1, d, h + 3, min));

test('subscribe guarda el hash del token, no el token', async () => {
  const env = makeEnv();
  const res = await call(env, 'POST', '/subscribe', { body: SUB, token: TOKEN });
  assert.equal(res.status, 204);
  const hash = env.store.get('token-hash');
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, TOKEN);
});

test('endpoints protegidos rechazan sin token o con token equivocado', async () => {
  const env = makeEnv();
  await call(env, 'POST', '/subscribe', { body: SUB, token: TOKEN });
  const list = [{ name: 'Ana', day: 1, month: 2 }];
  assert.equal((await call(env, 'POST', '/birthdays', { body: list })).status, 401);
  assert.equal((await call(env, 'POST', '/birthdays', { body: list, token: 'b'.repeat(64) })).status, 401);
  assert.equal((await call(env, 'POST', '/unsubscribe', {})).status, 401);
  assert.equal((await call(env, 'POST', '/birthdays', { body: list, token: TOKEN })).status, 204);
  assert.equal(env.store.get('birthdays'), JSON.stringify(list));
});

test('suscripción vieja sin token sigue funcionando hasta re-registrarse', async () => {
  const env = makeEnv();
  await call(env, 'POST', '/subscribe', { body: SUB });
  assert.equal((await call(env, 'POST', '/notice-days', { body: { days: 3 } })).status, 204);
});

test('unsubscribe con token borra todo lo asociado', async () => {
  const env = makeEnv();
  await call(env, 'POST', '/subscribe', { body: SUB, token: TOKEN });
  await call(env, 'POST', '/schedule', { body: DEFAULT_SCHEDULE_FOR_APP(), token: TOKEN });
  assert.equal((await call(env, 'POST', '/unsubscribe', { token: TOKEN })).status, 204);
  assert.equal(env.store.size, 0);
});

function DEFAULT_SCHEDULE_FOR_APP(){
  const s = {};
  ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'].forEach(k => { s[k] = DEFAULT_SCHEDULE[k]; });
  return s;
}

test('validaciones: horarios, cumpleaños y respaldo', () => {
  assert.equal(isValidSchedule(DEFAULT_SCHEDULE_FOR_APP()), true);
  const bad = DEFAULT_SCHEDULE_FOR_APP(); bad.lunes = [{ title: 'X', start: '25:00' }];
  assert.equal(isValidSchedule(bad), false);
  assert.equal(isValidSchedule({ lunes: [] }), false);
  assert.equal(isValidBirthdayList([{ name: 'x'.repeat(61), day: 1, month: 1 }]), false);
  assert.equal(isValidBirthdayList(Array(501).fill({ name: 'a', day: 1, month: 1 })), false);
  assert.equal(isValidBackupBody({ v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'abc=' }), true);
  assert.equal(isValidBackupBody({ v: 1, iv: 'short', ct: 'abc' }), false);
});

test('dueBlocks: dispara en la ventana de 15 min que contiene el inicio', () => {
  const schedule = { lunes: [{ title: 'A', start: '06:00' }, { title: 'B', start: '07:10' }] };
  // lunes 1/6/2026
  assert.deepEqual(dueBlocks(schedule, art(2026, 6, 1, 6, 0)).map(b => b.title), ['A']);
  assert.deepEqual(dueBlocks(schedule, art(2026, 6, 1, 6, 15)).map(b => b.title), []);
  assert.deepEqual(dueBlocks(schedule, art(2026, 6, 1, 7, 15)).map(b => b.title), ['B']);
  assert.deepEqual(dueBlocks(schedule, art(2026, 6, 1, 7, 0)).map(b => b.title), []);
  // domingo sin bloques en ese horario
  assert.deepEqual(dueBlocks(schedule, art(2026, 6, 7, 6, 0)), []);
});

test('dueBlocks usa el día argentino aunque en UTC ya sea el día siguiente', () => {
  const schedule = { sabado: [{ title: 'Noche', start: '21:00' }] };
  // sábado 6/6 21:00 ART = domingo 7/6 00:00 UTC
  assert.equal(dueBlocks(schedule, art(2026, 6, 6, 21, 0)).length, 1);
});

test('blockMessage arma el texto para uno o varios bloques', () => {
  assert.equal(blockMessage([{ title: 'Gimnasio', emoji: '🏋️' }]).title, '🏋️ Arrancó: Gimnasio');
  assert.equal(blockMessage([{ title: 'A' }, { title: 'B' }]).title, '⏰ Arrancan: A, B');
});

test('birthdayMessage respeta la anticipación', () => {
  const list = [{ name: 'Ana', day: 3, month: 6 }, { name: 'Leo', day: 3, month: 6 }];
  assert.equal(birthdayMessage(list, art(2026, 6, 2, 8), 1).title, '🎂 Mañana cumple: Ana, Leo');
  assert.equal(birthdayMessage(list, art(2026, 5, 31, 8), 3).title, '🎂 En 3 días cumple: Ana, Leo');
  assert.equal(birthdayMessage(list, art(2026, 6, 1, 8), 1), null);
});

test('runTick manda el push del bloque y, a las 8 ART, el de cumpleaños', async () => {
  const env = makeEnv();
  const sent = [];
  deps.sendNotification = async (_sub, payload) => { sent.push(JSON.parse(payload).title); };
  await call(env, 'POST', '/subscribe', { body: SUB, token: TOKEN });
  const schedule = DEFAULT_SCHEDULE_FOR_APP();
  schedule.martes = [{ title: 'Gimnasio', emoji: '🏋️', start: '08:00' }];
  await call(env, 'POST', '/schedule', { body: schedule, token: TOKEN });
  await call(env, 'POST', '/birthdays', { body: [{ name: 'Ana', day: 3, month: 6 }], token: TOKEN });
  await runTick(env, art(2026, 6, 2, 8, 0)); // martes 2/6 8:00
  assert.deepEqual(sent, ['🏋️ Arrancó: Gimnasio', '🎂 Mañana cumple: Ana']);
});

test('runTick sin horarios guardados usa los de siempre', async () => {
  const env = makeEnv();
  const sent = [];
  deps.sendNotification = async (_sub, payload) => { sent.push(JSON.parse(payload).title); };
  await call(env, 'POST', '/subscribe', { body: SUB, token: TOKEN });
  await runTick(env, art(2026, 6, 1, 12, 30)); // lunes 12:30
  assert.deepEqual(sent, ['☀️ Arrancó: Tarde']);
});

test('push 410 limpia la suscripción', async () => {
  const env = makeEnv();
  deps.sendNotification = async () => { const e = new Error('gone'); e.statusCode = 410; throw e; };
  await call(env, 'POST', '/subscribe', { body: SUB, token: TOKEN });
  await runTick(env, art(2026, 6, 1, 6, 0));
  assert.equal(env.store.has('veronica'), false);
  assert.equal(env.store.has('token-hash'), false);
});

test('respaldo: PUT, GET, DELETE y validación de id/tamaño', async () => {
  const env = makeEnv();
  const id = 'f'.repeat(64);
  const body = { v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'Y2lmcmFkbw==' };
  assert.equal((await call(env, 'GET', `/backup/${id}`)).status, 404);
  assert.equal((await call(env, 'PUT', `/backup/${id}`, { body })).status, 204);
  const got = await call(env, 'GET', `/backup/${id}`);
  assert.equal(got.status, 200);
  assert.deepEqual(await got.json(), body);
  assert.equal((await call(env, 'PUT', '/backup/xyz', { body })).status, 404);
  assert.equal((await call(env, 'PUT', `/backup/${id}`, { body: { v: 2 } })).status, 400);
  const huge = { v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'A'.repeat(1_600_000) };
  assert.equal((await call(env, 'PUT', `/backup/${id}`, { body: huge })).status, 413);
  assert.equal((await call(env, 'DELETE', `/backup/${id}`)).status, 204);
  assert.equal((await call(env, 'GET', `/backup/${id}`)).status, 404);
});

test('CORS: preflight permite Authorization y PUT/DELETE', async () => {
  const env = makeEnv();
  const res = await call(env, 'OPTIONS', '/backup/' + 'a'.repeat(64));
  assert.match(res.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  assert.match(res.headers.get('Access-Control-Allow-Methods'), /PUT/);
});
