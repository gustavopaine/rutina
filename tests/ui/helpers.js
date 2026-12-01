// La página carga fuentes de Google y Leaflet desde CDNs externos que no
// hacen falta para estos tests. Esperar el evento "load" por defecto de
// Playwright cuelga el test si no hay internet o esos CDNs están lentos/
// caídos. Estos helpers solo esperan a que la app misma esté lista.

async function waitAppReady(page) {
  await page.waitForFunction(() => window.__appBooted === true, null, { timeout: 15000 });
}

async function gotoApp(page, path = '/') {
  // Nada de lo que testeamos acá necesita las fuentes de Google ni el
  // mapa (Leaflet/OpenStreetMap) — los bloqueamos para que los tests no
  // dependan de la conexión a internet real ni de la latencia de esos CDNs.
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com|tile\.openstreetmap\.org/, (route) => route.abort());
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await waitAppReady(page);
}

async function reloadApp(page) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitAppReady(page);
}

// Respaldo, recordatorios y frases viven en Ajustes (botón ⚙️ del encabezado).
async function openSettings(page) {
  const btn = page.locator('#settingsBtn');
  if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
  await page.locator('#st-look-title').waitFor();
}

async function openPhrasesEditor(page) {
  await openSettings(page);
  const details = page.locator('#phrasesDetails');
  if (!(await details.evaluate((el) => el.open))) await page.locator('#phrasesDetails summary').click();
}

module.exports = { gotoApp, reloadApp, waitAppReady, openSettings, openPhrasesEditor };
