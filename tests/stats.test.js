const test = require('node:test');
const assert = require('node:assert/strict');
const {
  addDaysIso, dayCompletionPct, longestStreak, buildMonthGrid, completionSummary,
  weekdayCompletion, mostMissedItems, weeklyWalkTotals, parseTimeHHMM,
  currentBlockIndex, validateRoutine,
} = require('../logic.js');

const ORDER = ['lunes','martes','miercoles','jueves','viernes','sabado','domingo'];

test('addDaysIso cruza meses y años', () => {
  assert.equal(addDaysIso('2026-01-31', 1), '2026-02-01');
  assert.equal(addDaysIso('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysIso('2026-03-01', -1), '2026-02-28');
});

test('dayCompletionPct: null sin datos, redondea y acota a 0-100', () => {
  assert.equal(dayCompletionPct(null), null);
  assert.equal(dayCompletionPct({ d: 0, t: 0 }), null);
  assert.equal(dayCompletionPct({ d: 1, t: 3 }), 33);
  assert.equal(dayCompletionPct({ d: 5, t: 4 }), 100);
});

test('longestStreak encuentra la racha más larga, sin importar orden ni duplicados', () => {
  assert.equal(longestStreak([]), 0);
  assert.equal(longestStreak(['2026-05-03', '2026-05-01', '2026-05-02', '2026-05-02', '2026-05-10']), 3);
  assert.equal(longestStreak(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-03']), 3);
});

test('buildMonthGrid: semanas lunes-domingo completas que cubren el mes', () => {
  const grid = buildMonthGrid(2026, 1); // febrero 2026: arranca domingo
  assert.equal(grid[0][0].iso, '2026-01-26');
  assert.equal(grid[0][6].iso, '2026-02-01');
  assert.equal(grid[0][6].inMonth, true);
  assert.equal(grid[0][0].inMonth, false);
  const last = grid[grid.length - 1];
  assert.equal(last[6].iso, '2026-03-01');
  const inMonth = grid.flat().filter(c => c.inMonth).length;
  assert.equal(inMonth, 28);
  grid.forEach(w => assert.equal(w.length, 7));
});

test('buildMonthGrid de un mes que empieza lunes no agrega semana vacía adelante', () => {
  const grid = buildMonthGrid(2026, 5); // junio 2026 arranca lunes
  assert.equal(grid[0][0].iso, '2026-06-01');
});

test('completionSummary respeta rango y objetivo', () => {
  const log = {
    '2026-05-01': { d: 4, t: 4 },
    '2026-05-02': { d: 3, t: 4 },
    '2026-05-03': { d: 0, t: 4 },
    '2026-04-30': { d: 4, t: 4 },
  };
  assert.deepEqual(completionSummary(log, '2026-05-01', '2026-05-31', 100), { daysWithData: 3, goalDays: 1, avgPct: 58 });
  assert.deepEqual(completionSummary(log, '2026-05-01', '2026-05-31', 75), { daysWithData: 3, goalDays: 2, avgPct: 58 });
  assert.deepEqual(completionSummary({}, '2026-05-01', '2026-05-31'), { daysWithData: 0, goalDays: 0, avgPct: 0 });
});

test('weekdayCompletion agrupa por día de la semana (0 = lunes)', () => {
  const log = {
    '2026-06-01': { d: 2, t: 4 }, // lunes
    '2026-06-08': { d: 4, t: 4 }, // lunes
    '2026-06-07': { d: 1, t: 1 }, // domingo
  };
  const res = weekdayCompletion(log);
  assert.equal(res[0].avgPct, 75);
  assert.equal(res[0].days, 2);
  assert.equal(res[6].avgPct, 100);
  assert.equal(res[2].avgPct, null);
});

test('mostMissedItems cuenta y ordena por cantidad', () => {
  const log = {
    '2026-06-01': { d: 1, t: 3, m: ['a', 'b'] },
    '2026-06-02': { d: 2, t: 3, m: ['a'] },
    '2026-05-01': { d: 0, t: 3, m: ['c', 'c'] },
  };
  assert.deepEqual(mostMissedItems(log, '2026-06-01'), [{ id: 'a', count: 2 }, { id: 'b', count: 1 }]);
  assert.equal(mostMissedItems(log, null, 1)[0].id, 'a');
});

test('weeklyWalkTotals suma por semana, ignora vehículo y sin timestamp', () => {
  const now = new Date(2026, 5, 10, 12); // miércoles 10/6
  const walks = [
    { timestamp: new Date(2026, 5, 8, 9).getTime(), distanceKm: '2.50' },
    { timestamp: new Date(2026, 5, 9, 9).getTime(), distanceKm: '1.25' },
    { timestamp: new Date(2026, 5, 9, 10).getTime(), distanceKm: '9.00', mode: 'vehicle' },
    { timestamp: new Date(2026, 5, 2, 9).getTime(), distanceKm: '3.00' },
    { distanceKm: '4.00' },
  ];
  const res = weeklyWalkTotals(walks, now, 3);
  assert.equal(res.length, 3);
  assert.deepEqual(res[2], { weekStartIso: '2026-06-08', km: 3.75, count: 2 });
  assert.deepEqual(res[1], { weekStartIso: '2026-06-01', km: 3, count: 1 });
  assert.deepEqual(res[0], { weekStartIso: '2026-05-25', km: 0, count: 0 });
});

test('parseTimeHHMM acepta horas válidas y rechaza el resto', () => {
  assert.equal(parseTimeHHMM('06:30'), 390);
  assert.equal(parseTimeHHMM('6:05'), 365);
  assert.equal(parseTimeHHMM('24:00'), null);
  assert.equal(parseTimeHHMM('Libre'), null);
  assert.equal(parseTimeHHMM(undefined), null);
});

test('currentBlockIndex elige el último bloque que ya arrancó', () => {
  const blocks = [{ start: '06:00' }, { start: '12:30' }, { start: '19:00' }];
  assert.equal(currentBlockIndex(blocks, new Date(2026, 0, 1, 5, 59)), -1);
  assert.equal(currentBlockIndex(blocks, new Date(2026, 0, 1, 12, 30)), 1);
  assert.equal(currentBlockIndex(blocks, new Date(2026, 0, 1, 23, 0)), 2);
  assert.equal(currentBlockIndex([{ time: 'Libre' }], new Date()), -1);
});

test('validateRoutine detecta días faltantes, bloques sin nombre y horas inválidas', () => {
  const ok = {};
  ORDER.forEach(k => { ok[k] = { blocks: [{ title: 'Mañana', start: '06:00', items: [{ id: 'x', t: 'Tarea' }] }] }; });
  assert.deepEqual(validateRoutine(ok, ORDER), []);
  const bad = JSON.parse(JSON.stringify(ok));
  delete bad.martes;
  bad.lunes.blocks[0].title = ' ';
  bad.jueves.blocks[0].start = '25:00';
  const problems = validateRoutine(bad, ORDER);
  assert.equal(problems.length, 3);
});
