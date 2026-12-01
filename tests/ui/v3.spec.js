// Versión 3: Ajustes, modo oscuro, Progreso, edición de bloques,
// recordatorios con token + horarios, respaldo cifrado en la nube, offline.
const { test, expect } = require('@playwright/test');
const { gotoApp, reloadApp, openSettings } = require('./helpers');

const WORKER = /rutina-veronica-push\.gustavopaine\.workers\.dev/;

async function fresh(page){
  await gotoApp(page);
  await page.evaluate(() => localStorage.clear());
  await reloadApp(page);
}

test.describe('Ajustes y tema', () => {
  test.beforeEach(async ({ page }) => { await fresh(page); });

  test('el botón ⚙️ abre Ajustes y vuelve a la rutina', async ({ page }) => {
    await openSettings(page);
    await expect(page.getByRole('heading', { name: '🎨 Apariencia' })).toBeVisible();
    await expect(page.locator('#dayTabsWrap')).toBeHidden();
    await page.locator('#settingsBtn').click();
    await expect(page.locator('#dayTabsWrap')).toBeVisible();
  });

  test('elegir modo oscuro se aplica y persiste al recargar', async ({ page }) => {
    await openSettings(page);
    await page.locator('label', { hasText: '🌙 Oscuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await reloadApp(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await openSettings(page);
    await page.locator('label', { hasText: '☀️ Claro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('reducir animaciones saca las notas flotantes', async ({ page }) => {
    await openSettings(page);
    await page.locator('#reduceMotionInput').check();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    await expect(page.locator('.note').first()).toBeHidden();
  });

  test('cambiar el nombre desde Ajustes actualiza el encabezado', async ({ page }) => {
    await openSettings(page);
    await page.locator('#settingsNameInput').fill('Vero');
    await page.locator('#settingsNameInput').press('Tab');
    await expect(page.locator('#userNameDisplay')).toHaveText('Vero');
  });

  test('buscar una ciudad cambia la ubicación del clima', async ({ page }) => {
    let forecastUrl = null;
    await page.route(/geocoding-api\.open-meteo\.com/, (route) => route.fulfill({ json: { results: [
      { name: 'Córdoba', admin1: 'Córdoba', country: 'Argentina', latitude: -31.4135, longitude: -64.1811 },
    ] } }));
    await page.route(/api\.open-meteo\.com\/v1\/forecast/, (route) => {
      forecastUrl = route.request().url();
      route.fulfill({ json: { current: { temperature_2m: 25, precipitation: 0, wind_speed_10m: 5 } } });
    });
    await openSettings(page);
    await page.locator('#placeSearchInput').fill('Cordoba');
    await page.locator('#placeSearchBtn').click();
    await page.getByRole('button', { name: 'Córdoba, Córdoba, Argentina' }).click();
    await expect(page.locator('#weatherPlaceName')).toHaveText('Córdoba, Córdoba, Argentina');
    await expect(page.locator('#weatherCard')).toContainText('25°C');
    expect(forecastUrl).toContain('latitude=-31.4135');
  });
});

test.describe('Progreso', () => {
  test.beforeEach(async ({ page }) => { await fresh(page); });

  test('muestra calendario del mes con el día de hoy y navega meses', async ({ page }) => {
    await page.getByRole('tab', { name: 'Progreso' }).click();
    await expect(page.locator('.cal-cell.today')).toHaveCount(1);
    const title = await page.locator('#calTitle').textContent();
    await expect(page.locator('#calNext')).toBeDisabled();
    await page.locator('#calPrev').click();
    await expect(page.locator('#calTitle')).not.toHaveText(title);
    await page.locator('#calNext').click();
    await expect(page.locator('#calTitle')).toHaveText(title);
  });

  test('tildar tareas actualiza el registro diario que alimenta las estadísticas', async ({ page }) => {
    await page.locator('.item .checkbox').first().click();
    const entry = await page.evaluate(() => {
      const log = JSON.parse(localStorage.getItem('veronica-daily-log'));
      const d = new Date();
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return log[iso];
    });
    expect(entry.d).toBe(1);
    expect(entry.t).toBeGreaterThan(1);
    expect(entry.m.length).toBe(entry.t - 1);
  });

  test('días pasados del registro se ven coloreados y cuentan en los promedios', async ({ page }) => {
    await page.evaluate(() => {
      const log = {};
      const now = new Date();
      for (let i = 1; i <= 10; i++){
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        log[iso] = { d: i % 2 ? 4 : 2, t: 4, m: [] };
      }
      localStorage.setItem('veronica-daily-log', JSON.stringify(log));
    });
    await reloadApp(page);
    await page.getByRole('tab', { name: 'Progreso' }).click();
    await expect(page.locator('.stats-grid .walk-stat').first()).toContainText('75%');
    await expect(page.locator('#weekdayBars .hbar')).toHaveCount(7);
  });
});

test.describe('Rutina configurable', () => {
  test.beforeEach(async ({ page }) => { await fresh(page); });

  test('agregar un bloque con hora, editarlo y borrarlo', async ({ page }) => {
    await page.locator('#routineEditToggle').click();
    await page.locator('#addBlockBtn').click();
    const form = page.locator('.day-edit-tools .block-form');
    await form.locator('input[name="title"]').fill('Gimnasio');
    await form.locator('input[name="emoji"]').fill('🏋️');
    await form.locator('input[name="start"]').fill('07:30');
    await form.getByRole('button', { name: '+ Agregar bloque' }).click();

    const block = page.locator('section.block', { has: page.getByRole('heading', { name: 'Gimnasio' }) });
    await expect(block).toBeVisible();
    // Ordenado por hora: queda entre Mañana (06:00) y Tarde (12:30).
    const titles = await page.locator('section.block h2').allTextContents();
    expect(titles.indexOf('Gimnasio')).toBe(1);

    await block.getByRole('button', { name: 'Editar bloque Gimnasio' }).click();
    await page.locator('.block-form input[name="title"]').fill('Gym');
    await page.getByRole('button', { name: '💾 Guardar bloque' }).click();
    await expect(page.getByRole('heading', { name: 'Gym' })).toBeVisible();

    await reloadApp(page);
    await expect(page.getByRole('heading', { name: 'Gym' })).toBeVisible();

    await page.locator('#routineEditToggle').click();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Borrar bloque Gym' }).click();
    await expect(page.getByRole('heading', { name: 'Gym' })).toHaveCount(0);
  });

  test('reordenar tareas con las flechas', async ({ page }) => {
    await page.locator('#routineEditToggle').click();
    const firstBlock = page.locator('section.block').first();
    const before = await firstBlock.locator('.item-text').allTextContents();
    await firstBlock.getByRole('button', { name: `Bajar ${before[0]}` }).click();
    const after = await page.locator('section.block').first().locator('.item-text').allTextContents();
    expect(after.slice(0, 2)).toEqual([before[1], before[0]]);
  });

  test('copiar la rutina de un día a otro', async ({ page }) => {
    await page.getByRole('tab', { name: 'Lun' }).click();
    await page.locator('#routineEditToggle').click();
    await page.locator('#dayTagInput').fill('Día de prueba');
    await page.locator('#dayTagInput').press('Tab');
    await page.locator('.copy-day .chip-check', { hasText: 'Dom' }).click();
    page.once('dialog', (d) => d.accept());
    await page.locator('#copyDayBtn').click();
    await page.locator('#routineEditToggle').click();
    await page.getByRole('tab', { name: 'Dom' }).click();
    await expect(page.locator('.day-banner .tag')).toHaveText('Día de prueba');
    const lunesTasks = await page.evaluate(() => JSON.parse(localStorage.getItem('veronica-routine')).lunes.blocks.flatMap(b => b.items.map(i => i.t)));
    await expect(page.locator('.item-text')).toHaveText(lunesTasks);
  });

  test('el bloque en curso se marca como "Ahora" en el día de hoy', async ({ page }) => {
    await page.evaluate(() => {
      const r = JSON.parse(localStorage.getItem('veronica-routine'));
      Object.values(r).forEach(day => day.blocks.forEach((b, i) => { b.start = i === 0 ? '00:00' : '23:59'; }));
      localStorage.setItem('veronica-routine', JSON.stringify(r));
    });
    await reloadApp(page);
    await expect(page.locator('section.block.now')).toHaveCount(1);
    await expect(page.locator('section.block').first()).toHaveClass(/now/);
    await expect(page.locator('.now-badge')).toHaveText('Ahora');
  });

  test('una rutina guardada rota se repara sola sin romper la app', async ({ page }) => {
    await page.evaluate(() => {
      localStorage.setItem('veronica-routine', JSON.stringify({ lunes: { blocks: [{ title: '', items: [{ t: 'Sin id' }, null] }] } }));
    });
    await reloadApp(page);
    await page.getByRole('tab', { name: 'Lun' }).click();
    await expect(page.locator('.item-text')).toHaveText(['Sin id']);
    await page.getByRole('tab', { name: 'Mar' }).click();
    await expect(page.locator('section.block').first()).toBeVisible();
  });
});

test.describe('Recordatorios con token y horarios', () => {
  test('al activar manda token, y los horarios de bloques al Worker', async ({ page }) => {
    let subscribeAuth = null, scheduleAuth = null, scheduleBody = null;
    await page.route(WORKER, (route) => {
      const req = route.request();
      if (req.url().endsWith('/subscribe')) subscribeAuth = req.headers()['authorization'];
      if (req.url().endsWith('/schedule')){ scheduleAuth = req.headers()['authorization']; scheduleBody = req.postDataJSON(); }
      route.fulfill({ status: 204, body: '' });
    });
    await page.addInitScript(() => {
      Object.defineProperty(window.Notification, 'requestPermission', { value: async () => 'granted', configurable: true });
      let subscribed = null;
      const reg = { pushManager: {
        getSubscription: async () => subscribed,
        subscribe: async () => (subscribed = { endpoint: 'https://example.test/e', keys: { p256dh: 'p', auth: 'a' }, unsubscribe: async () => { subscribed = null; return true; } }),
      } };
      Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve(reg), configurable: true });
    });
    await fresh(page);
    await openSettings(page);
    await page.locator('#reminderBtn').click();
    await expect(page.locator('#reminderBtn')).toHaveText('🔕 Desactivar recordatorios');
    expect(subscribeAuth).toMatch(/^Bearer [a-f0-9]{64}$/);
    await expect.poll(() => scheduleBody).not.toBeNull();
    expect(scheduleAuth).toBe(subscribeAuth);
    expect(scheduleBody.lunes[0]).toEqual({ title: 'Mañana', emoji: '🌅', start: '06:00' });
    expect(scheduleBody.sabado[0].start).toBe('09:00');
    // Solo bloques y horas, nunca tareas.
    expect(JSON.stringify(scheduleBody)).not.toContain('Despertar');
  });
});

test.describe('Respaldo cifrado en la nube', () => {
  test('activar sube datos cifrados, y otro teléfono los restaura con el código', async ({ browser }) => {
    const remote = new Map();
    const handler = (route) => {
      const req = route.request();
      const id = req.url().split('/backup/')[1];
      if (req.method() === 'PUT'){ remote.set(id, req.postData()); return route.fulfill({ status: 204, body: '' }); }
      if (req.method() === 'GET') return remote.has(id) ? route.fulfill({ status: 200, body: remote.get(id), contentType: 'application/json' }) : route.fulfill({ status: 404, body: 'no backup' });
      return route.fulfill({ status: 204, body: '' });
    };

    // Teléfono A
    const ctxA = await browser.newContext();
    const a = await ctxA.newPage();
    await a.route(/workers\.dev\/backup\//, handler);
    await fresh(a);
    await a.getByRole('tab', { name: 'Cumples' }).click();
    await a.locator('#bdayNameInput').fill('Persona Secreta');
    await a.locator('#bdayDayInput').fill('4');
    await a.locator('#bdayMonthInput').selectOption('5');
    await a.locator('#bdayFormSubmit').click();
    await openSettings(a);
    await a.locator('#cloudEnableBtn').click();
    const code = (await a.locator('#backupCodeText').textContent()).trim();
    expect(code).toMatch(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
    await a.locator('#closeCodeBtn').click();
    await expect(a.locator('.cloud-status-title')).toHaveText('✅ Respaldo activado');
    expect(remote.size).toBe(1);
    const stored = [...remote.values()][0];
    expect(stored).not.toContain('Persona Secreta'); // cifrado de verdad
    expect(JSON.parse(stored)).toMatchObject({ v: 1 });
    await ctxA.close();

    // Teléfono B (vacío) restaura con el código
    const ctxB = await browser.newContext();
    const b = await ctxB.newPage();
    await b.route(/workers\.dev\/backup\//, handler);
    await fresh(b);
    await openSettings(b);
    await b.locator('.settings-details summary').click();
    await b.locator('#cloudRestoreCode').fill(code.toLowerCase().replace(/-/g, ' '));
    b.on('dialog', (d) => d.accept());
    await Promise.all([
      b.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      b.locator('#cloudRestoreBtn').click(),
    ]);
    await b.waitForFunction(() => window.__appBooted === true);
    await b.getByRole('tab', { name: 'Cumples' }).click();
    await expect(b.getByText('Persona Secreta').first()).toBeVisible();
    await ctxB.close();
  });

  test('un código equivocado no restaura nada', async ({ page }) => {
    await page.route(/workers\.dev\/backup\//, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'AAAAAAAAAAAAAAAAAAAAAAAA' }) }));
    await fresh(page);
    await openSettings(page);
    await page.locator('.settings-details summary').click();
    await page.locator('#cloudRestoreCode').fill('ABCD-EFGH-JKMN-PQRS-TVWX-YZ01');
    await page.locator('#cloudRestoreBtn').click();
    await expect(page.locator('#cloudStatus')).toContainText('el código no corresponde');
  });

  test('por defecto el Calendario Menstrual no entra en el respaldo de la nube', async ({ page }) => {
    await fresh(page);
    await page.evaluate(() => localStorage.setItem('veronica-cycle-history', JSON.stringify([{ id: '1', startDate: '2026-01-01', endDate: null }])));
    const fields = await page.evaluate(async () => {
      const m = await import('/js/features/backup.js');
      return {
        cloud: Object.keys(m.buildBackupPayload({ includeSensitive: false })),
        file: Object.keys(m.buildBackupPayload()),
      };
    });
    expect(fields.cloud).not.toContain('cycleHistory');
    expect(fields.file).toContain('cycleHistory');
  });
});

test.describe('Robustez de datos', () => {
  test('migración: el historial de racha viejo aparece en el registro diario', async ({ page }) => {
    await gotoApp(page);
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('veronica-routine-history', JSON.stringify(['2026-01-05', '2026-01-06']));
      localStorage.setItem('veronica-birthdays', JSON.stringify([{ name: 'Sin Id', day: 1, month: 1, cat: 'Familia' }]));
    });
    await reloadApp(page);
    const res = await page.evaluate(() => ({
      version: localStorage.getItem('veronica-schema-version'),
      log: JSON.parse(localStorage.getItem('veronica-daily-log')),
      bday: JSON.parse(localStorage.getItem('veronica-birthdays'))[0],
    }));
    expect(res.version).toBe('2');
    expect(res.log['2026-01-05']).toMatchObject({ d: 1, t: 1 });
    expect(typeof res.bday.id).toBe('string');
  });

  test('importar un backup con un campo corrupto no escribe nada', async ({ page }) => {
    await fresh(page);
    const before = await page.evaluate(() => localStorage.getItem('veronica-routine'));
    page.on('dialog', (d) => d.accept());
    await page.evaluate(() => {
      const payload = { app: 'rutina-veronica', userName: 'No Debería', routine: '{roto' };
      window.importData(new File([JSON.stringify(payload)], 'b.json', { type: 'application/json' }));
    });
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({ routine: localStorage.getItem('veronica-routine'), name: localStorage.getItem('veronica-user-name') }));
    expect(after.routine).toBe(before);
    expect(after.name).not.toBe('No Debería');
  });

  test('el export incluye la versión de esquema y el registro diario', async ({ page }) => {
    await fresh(page);
    const exported = await page.evaluate(() => new Promise((resolve) => {
      const original = URL.createObjectURL;
      URL.createObjectURL = (blob) => { blob.text().then((t) => resolve(JSON.parse(t))); return original(blob); };
      window.exportData();
    }));
    expect(exported.schemaVersion).toBe(2);
    expect(exported.dailyLog).toBeTruthy();
    expect(exported.routine).toBeTruthy();
  });
});

test.describe('Offline', () => {
  test('con el service worker activo, la app abre sin conexión (incluido el mapa de Caminata)', async ({ page, context }) => {
    await gotoApp(page);
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return !!reg.active;
    });
    await reloadApp(page); // ahora controlada por el SW
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await reloadApp(page);
    await expect(page.locator('section.block').first()).toBeVisible();
    await page.getByRole('tab', { name: 'Caminata' }).click();
    await expect(page.locator('#walkMap.leaflet-container')).toBeVisible();
    const fontsOk = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check("800 16px 'Baloo 2'"); });
    expect(fontsOk).toBe(true);
    await context.setOffline(false);
  });
});
