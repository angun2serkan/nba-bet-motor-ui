// Run against a separate local Vite instance. Every API request is fulfilled by synthetic fixtures.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createHistoricalCardsFixture } from './mock-historical-cards.mjs';
import { createHistoricalInspectionFixture } from './mock-historical-inspection.mjs';
import { createHistoricalCleanupIntent } from '../src/historicalCleanup.js';

const uiUrl = process.env.PLAYER_CARDS_UI_URL || 'http://127.0.0.1:5409';
assert.equal(new URL(uiUrl).hostname, '127.0.0.1');
const imported = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await (imported.default || imported).chromium.launch({ headless: true });
const production = createHistoricalCardsFixture(), inspection = createHistoricalInspectionFixture();
production.reset({ scenario: 'historical-production-history' });
inspection.reset({ scenario: 'historical-inspection-ready' });
const evidence = { checks: [], errors: [], requests: [], unexpected: [] };
const check = (name, value) => { assert.ok(value, name); evidence.checks.push(name); };
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.route('**/health/database', route => route.fulfill({ status: 200, body: 'Healthy' }));
await context.route('**/api/**', async route => {
  const request = route.request(), url = new URL(request.url()), body = request.postData() ? JSON.parse(request.postData()) : null;
  evidence.requests.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), method: request.method() });
  let result = url.pathname === '/api/scraping/active-run' ? { status: 200, body: { run: null } }
    : url.pathname === '/api/player-cards/archive-options' ? { status: 200, body: { seasons: [{ seasonEndYear: 2026, label: '2025–26', annualPublicationCount: 1, dailyPublicationCount: 1, historicalDatasetCount: 31 }] } }
      : inspection.handle(request.method(), url, body) || production.handle(request.method(), url, body);
  if (!result) { evidence.unexpected.push(url.pathname); result = { status: 404, body: { detail: 'Unexpected fixture request.' } }; }
  if (result.delayMs) await new Promise(resolve => setTimeout(resolve, result.delayMs));
  await route.fulfill({ status: result.status, contentType: 'application/json', body: JSON.stringify(result.body) });
});
const page = await context.newPage();
page.on('pageerror', error => evidence.errors.push(error.message));
const archive = '/#/player-cards/archive/historical?seasonEndYear=2026';
const manage = '/#/player-cards/historical?seasonEndYear=2026';
const cardRequests = values => values.filter(row => row.path.startsWith('/api/player-cards/'));
try {
  await page.goto(uiUrl + manage);
  await page.getByRole('button', { name: '#1031 çalışmasını göster', exact: true }).waitFor();
  check('Management mounts no dataset archive reads', !evidence.requests.some(row => row.path.includes('/historical-datasets')));
  check('Completed historical jobs are not auto-opened', await page.getByRole('dialog').count() === 0 && !evidence.requests.some(row => /\/historical-jobs\/\d+$/.test(row.path)));
  await page.getByRole('button', { name: '#1031 çalışmasını göster', exact: true }).click();
  await page.getByRole('dialog').getByRole('heading', { name: 'Çalışma #1031', exact: true }).waitFor();
  check('Explicit job selection opens detail modal', await page.getByRole('dialog').count() === 1);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  check('Escape closes the job detail selection', !new URL(page.url()).hash.includes('jobId='));

  let start = evidence.requests.length;
  await page.goto(uiUrl + archive);
  await page.getByRole('button', { name: '#831 veri setini incele', exact: true }).waitFor();
  const initialArchive = cardRequests(evidence.requests.slice(start));
  check('Archive initially loads only season options and published dataset list', initialArchive.every(row => ['/api/player-cards/archive-options', '/api/player-cards/historical-datasets'].includes(row.path)));
  check('Archive list is server-filtered to published datasets', initialArchive.filter(row => row.path.endsWith('/historical-datasets')).every(row => row.query.status === 'published'));
  await page.getByRole('button', { name: '#831 veri setini incele', exact: true }).click();
  await page.getByRole('button', { name: '2025-10-22 gününü incele', exact: true }).waitFor();
  check('Dataset selection replaces the dataset list with days', await page.locator('.historical-datasets-table').count() === 0 && await page.locator('.historical-days-table').count() === 1);
  await page.getByRole('button', { name: '2025-10-22 gününü incele', exact: true }).click();
  await page.getByRole('button', { name: '#5001 oyuncu-gününü incele', exact: true }).waitFor();
  check('Day selection replaces the day list with players', await page.locator('.historical-days-table').count() === 0 && await page.locator('.historical-day-players-table').count() === 1);
  await page.getByRole('button', { name: '#5001 oyuncu-gününü incele', exact: true }).click();
  await page.locator('#historical-player-numerics-title').waitFor();
  check('Player selection shows one numeric card without stacked parent tables', await page.locator('.historical-player-numerics').count() === 1 && await page.locator('.historical-day-players-table').count() === 0);
  check('Numeric card request preserves immutable manifest pin', evidence.requests.some(row => /\/players\/5001$/.test(row.path) && /^[a-f0-9]{64}$/.test(row.query.expectedManifestHash)));
  const readsBeforeHalf = cardRequests(evidence.requests).length;
  await page.getByRole('button', { name: 'İkinci yarı', exact: true }).click();
  check('H1/H2 view switch uses the stored card without another request', cardRequests(evidence.requests).length === readsBeforeHalf);
  await page.getByRole('button', { name: 'Günün oyuncularına dön', exact: true }).click();
  await page.getByRole('button', { name: '#5001 oyuncu-gününü incele', exact: true }).waitFor();
  check('Back button preserves selected dataset and day', new URL(page.url()).hash.includes('datasetId=831') && new URL(page.url()).hash.includes('asOfDateExclusive=2025-10-22'));
  await page.getByRole('button', { name: 'Maç günlerine dön', exact: true }).click();
  await page.getByRole('button', { name: '2025-10-22 gününü incele', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Veri seti listesine dön', exact: true }).click();
  await page.getByRole('button', { name: '#831 veri setini incele', exact: true }).waitFor();
  check('Archive navigation issues no production or cleanup requests', !cardRequests(evidence.requests.slice(start)).some(row => /historical-(options|jobs|cleanups)/.test(row.path)));
  const optionsBefore = evidence.requests.filter(row => row.path.endsWith('/archive-options')).length;
  await page.getByRole('button', { name: 'Veri setlerini yenile', exact: true }).click();
  await page.waitForFunction(() => ![...document.querySelectorAll('button')].find(button => button.textContent === 'Veri setlerini yenile')?.disabled);
  check('Explicit archive refresh refreshes the cached season options too', evidence.requests.filter(row => row.path.endsWith('/archive-options')).length > optionsBefore);

  inspection.reset({ scenario: 'historical-inspection-building' }); start = evidence.requests.length;
  await page.goto(uiUrl + archive + '&datasetId=831&asOfDateExclusive=2025-10-22&playerId=5001');
  await page.getByRole('button', { name: 'Üretim yönetimine git', exact: true }).waitFor();
  check('Unpublished deep link offers management without reading days or numeric cards', !evidence.requests.slice(start).some(row => /\/historical-datasets\/831\/days/.test(row.path)) && await page.locator('.historical-player-numerics').count() === 0);
  inspection.reset({ scenario: 'historical-inspection-ready' }); start = evidence.requests.length;
  await page.goto(uiUrl + archive + '&datasetId=831&expectedManifestHash=' + 'f'.repeat(64) + '&asOfDateExclusive=2025-10-22&playerId=5001');
  await page.getByRole('alert').filter({ hasText: 'manifesti bağlantıdaki sabit yayın sürümüyle eşleşmiyor' }).waitFor();
  check('Mismatched immutable manifest blocks day and numeric reads', !evidence.requests.slice(start).some(row => /\/historical-datasets\/831\/days/.test(row.path)));
  start = evidence.requests.length;
  await page.goto(uiUrl + '/#/player-cards/archive/historical?seasonEndYear=2025&datasetId=831&asOfDateExclusive=2025-10-22&playerId=5001');
  await page.getByRole('alert').filter({ hasText: 'arşivde seçilen sezona ait değil' }).waitFor();
  check('Cross-season deep link blocks day and numeric reads', !evidence.requests.slice(start).some(row => /\/historical-datasets\/831\/days/.test(row.path)));

  production.reset({ scenario: 'historical-production-durable-cleanup' });
  await page.goto(uiUrl + manage + '&jobId=1001');
  await page.getByRole('dialog').getByRole('button', { name: 'Verileri kalıcı sil', exact: true }).click();
  await page.getByRole('heading', { name: 'Kalıcı silme önizlemesi', exact: true }).waitFor();
  const deleteButton = page.getByRole('button', { name: 'Onaylanan kayıtları kalıcı sil', exact: true });
  check('Cleanup keeps its explicit preview and typed-confirmation guard', await deleteButton.isDisabled());
  await page.locator('.historical-cleanup-confirmation input').fill('yanlış onay');
  check('Incorrect cleanup confirmation cannot enable deletion', await deleteButton.isDisabled());
  const preview = production.handle('GET', new URL('http://fixture/api/player-cards/historical-jobs/1001/cleanup-preview')).body;
  await page.locator('.historical-cleanup-confirmation input').fill(preview.confirmationText);
  check('Only the matching confirmation enables the existing cleanup action', await deleteButton.isEnabled());
  await page.getByRole('button', { name: 'Vazgeç', exact: true }).click();
  await page.keyboard.press('Escape');
  const intent = createHistoricalCleanupIntent(preview, preview.confirmationText, 'synthetic-workspace-cleanup');
  const fixtureCleanup = production.handle('POST', new URL('http://fixture/api/player-cards/historical-jobs/1001/cleanup'), intent.body);
  assert.ok(fixtureCleanup.status >= 200 && fixtureCleanup.status < 300, 'Synthetic cleanup fixture starts successfully');
  await page.goto(uiUrl + manage);
  await page.reload();
  await page.getByRole('button', { name: 'Veri seti #801 temizleme detaylarını aç', exact: true }).waitFor();
  check('Cleanup jobs start as table rows, with details closed', await page.locator('.historical-cleanup-jobs tbody tr').count() === 1 && await page.getByRole('dialog').count() === 0);
  await page.getByRole('button', { name: 'Veri seti #801 temizleme detaylarını aç', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Silme başlamadan iptal et', exact: true }).waitFor();
  check('Explicit cleanup modal retains permitted controls', await page.getByRole('dialog').getByRole('button', { name: 'Duraklat', exact: true }).count() === 1);
  check('Cleanup dialog receives keyboard focus', await page.evaluate(() => document.querySelector('dialog').contains(document.activeElement)));
  await page.getByRole('button', { name: 'Detayları kapat', exact: true }).focus();
  await page.keyboard.press('Shift+Tab');
  const backwardWrapped = await page.evaluate(() => document.querySelector('dialog').contains(document.activeElement));
  await page.keyboard.press('Tab');
  check('Keyboard navigation wraps inside the modal in both directions', backwardWrapped
    && await page.getByRole('button', { name: 'Detayları kapat', exact: true }).evaluate(button => document.activeElement === button));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: '/private/tmp/player-cards-historical-cleanup-mobile.png' });
  check('Mobile cleanup modal does not overflow the page', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.keyboard.press('Escape');
  check('Closing cleanup details restores focus to its row button', await page.getByRole('button', { name: 'Veri seti #801 temizleme detaylarını aç', exact: true }).evaluate(button => document.activeElement === button));
  await page.goto(uiUrl + archive + '&datasetId=831&asOfDateExclusive=2025-10-22&playerId=5001');
  await page.locator('#historical-player-numerics-title').waitFor();
  await page.screenshot({ path: '/private/tmp/player-cards-historical-archive-mobile.png', fullPage: true });
  check('Mobile historical archive retains contained horizontal tables', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  check('UI verification issued no data mutations', evidence.requests.every(row => row.method === 'GET'));
  check('No unexpected requests or JavaScript errors', evidence.unexpected.length === 0 && evidence.errors.length === 0);
  await writeFile('/private/tmp/player-cards-historical-browser-result.json', JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ checks: evidence.checks.length, errors: evidence.errors, requests: evidence.requests.length }));
} catch (error) {
  await page.screenshot({ path: '/private/tmp/player-cards-historical-failure.png', fullPage: true });
  await writeFile('/private/tmp/player-cards-historical-browser-failure.json', JSON.stringify({ ...evidence, error: error.message }, null, 2));
  throw error;
} finally { await browser.close(); }
