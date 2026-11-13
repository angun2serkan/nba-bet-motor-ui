// Only synthetic fixtures: all API calls are intercepted, including production commands.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createAnnualCardsFixture } from './mock-annual-cards.mjs';
import { createPlayerCardsFixture } from './mock-player-cards.mjs';

const ui = process.env.PLAYER_CARDS_UI_URL || 'http://127.0.0.1:5396';
assert.equal(new URL(ui).hostname, '127.0.0.1');
const module = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await (module.default || module).chromium.launch({ headless: true });
let daily;
const annual = createAnnualCardsFixture({ otherActive: () => daily?.active() });
daily = createPlayerCardsFixture({ otherActive: () => annual.active(), getAnnualReferences: () => annual.references() });
const fixtureUrl = path => new URL('http://fixture/api/player-cards/' + path);
function finish(fixture, path) {
  const now = Date.now; Date.now = () => now() + 3000;
  try { fixture.handle('GET', fixtureUrl(path)); } finally { Date.now = now; }
}
annual.handle('POST', fixtureUrl('annual-jobs'), { seasonEndYear: 2026, idempotencyKey: 'seed-annual' });
finish(annual, 'annual-jobs/1');
daily.handle('POST', fixtureUrl('daily-jobs'), { targetSeasonEndYear: 2027, fromDate: '2026-10-27', toDate: '2026-10-28', annualPublicationId: 4, idempotencyKey: 'seed-daily' });
finish(daily, 'daily-jobs/1');
const evidence = { checks: [], requests: [], errors: [], unexpected: [] };
const check = (name, pass) => { assert.ok(pass, name); evidence.checks.push(name); };
const cardCalls = calls => calls.filter(call => call.path.startsWith('/api/player-cards/'));
const isArchiveRead = call => /archive-options|publications|batches|annual-cards|daily-states/.test(call.path);
const isProductionRead = call => /\/(annual|daily)-(options|jobs)/.test(call.path);
let mismatchDay = false;
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.route('**/health/database', route => route.fulfill({ status: 200, body: 'Healthy' }));
await context.route('**/api/**', async route => {
  const req = route.request(), url = new URL(req.url()), body = req.postData() ? JSON.parse(req.postData()) : null;
  evidence.requests.push({ method: req.method(), path: url.pathname, query: Object.fromEntries(url.searchParams), body });
  let result;
  if (url.pathname === '/api/scraping/active-run') result = { status: 200, body: { run: null } };
  else if (url.pathname.endsWith('/archive-options')) result = { status: 200, body: { seasons: [
    { seasonEndYear: 2027, label: '2026–27', annualPublicationCount: 0, dailyPublicationCount: 2, historicalDatasetCount: 0 },
    { seasonEndYear: 2026, label: '2025–26', annualPublicationCount: 62, dailyPublicationCount: 0, historicalDatasetCount: 0 },
  ] } };
  else if (/\/(annual|daily)-publications$/.test(url.pathname)) {
    const isAnnual = url.pathname.endsWith('/annual-publications'), fixture = isAnnual ? annual : daily;
    const translated = new URL(url); translated.pathname = translated.pathname.replace('-publications', '-batches');
    let rows = fixture.handle('GET', translated).body;
    if (isAnnual && rows.length) rows = [...rows, ...Array.from({ length: 60 }, (_, index) => ({ ...rows[0], publicationId: 500 + index, isExactHead: false }))];
    const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 25);
    result = { status: 200, body: { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize } };
  } else {
    const scopedCard = url.pathname.match(/\/(annual-cards|daily-states)\/(\d+)$/);
    if (scopedCard && url.searchParams.has('publicationId')) {
      const isAnnual = scopedCard[1] === 'annual-cards', fixture = isAnnual ? annual : daily;
      const members = fixture.handle('GET', fixtureUrl(`${isAnnual ? 'annual' : 'daily'}-batches/${url.searchParams.get('publicationId')}/players?page=1&pageSize=1000`));
      if (members.status !== 200 || !members.body.items.some(row => row[isAnnual ? 'annualCardId' : 'dailyStateId'] === Number(scopedCard[2])))
        result = { status: 404, body: { detail: 'Kart seçilen yayında bulunamadı.' } };
    }
    result ||= annual.handle(req.method(), url, body) || daily.handle(req.method(), url, body);
  }
  if (!result || result.status === 404 && result.body.detail?.startsWith('Bilinmeyen')) {
    evidence.unexpected.push(url.pathname); result = { status: 404, body: { detail: 'Unexpected fixture request.' } };
  }
  if (mismatchDay && /\/daily-states\//.test(url.pathname)) result.body.value.asOfDateExclusive = '2026-10-27';
  await route.fulfill({ status: result.status, contentType: 'application/json', body: JSON.stringify(result.body) });
});
const page = await context.newPage();
page.on('pageerror', error => evidence.errors.push(error.message));
const go = route => page.goto(ui + '/#' + route);
try {
  await go('/player-cards/annual?seasonEndYear=2026');
  await page.getByRole('button', { name: 'Çalışma #1 detaylarını aç', exact: true }).waitFor();
  check('Annual production does not load archive cards or publications', !cardCalls(evidence.requests).some(isArchiveRead));
  check('Annual completed job stays closed until selected', await page.getByRole('dialog').count() === 0 && !evidence.requests.some(row => /annual-jobs\/1$/.test(row.path)));
  check('Entering production never starts a job', !evidence.requests.some(row => row.method !== 'GET'));
  await page.getByRole('button', { name: 'Çalışma #1 detaylarını aç', exact: true }).click();
  await page.getByRole('dialog').getByRole('heading', { name: /Çalışma #1 ·/ }).waitFor();
  check('Explicit annual history selection opens one modal', await page.getByRole('dialog').count() === 1);
  let start = evidence.requests.length;
  await page.getByRole('dialog').getByRole('button', { name: 'Yayımlanan oyuncuları göster', exact: true }).click();
  await page.getByRole('button', { name: 'Sezon Oyuncusu 1 kartını incele', exact: true }).waitFor();
  check('Annual result navigates to separate archive', page.url().includes('/player-cards/archive/annual'));
  check('Annual archive has no production reads', !cardCalls(evidence.requests.slice(start)).some(isProductionRead));
  check('Selecting publication loads players without preloading cards', !evidence.requests.slice(start).some(row => /\/annual-cards\//.test(row.path)));
  check('Player list replaces the publication table', await page.getByRole('heading', { name: 'Yayımlanmış sabit sezon kartlar', exact: true }).count() === 0);
  await page.getByRole('button', { name: 'Sezon Oyuncusu 1 kartını incele', exact: true }).click();
  await page.getByRole('dialog').getByRole('heading', { name: 'Sezon Oyuncusu 1', exact: true }).waitFor();
  const annualMinutes = page.getByRole('table', { name: 'Sabit sezon kartı istatistikleri', exact: true }).getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Süre (dk)', exact: true }) });
  assert.equal(await annualMinutes.getByRole('cell').nth(1).innerText(), '15');
  const beforeHalf = evidence.requests.length;
  await page.getByRole('button', { name: 'İkinci yarı', exact: true }).click();
  assert.equal(await annualMinutes.getByRole('cell').nth(1).innerText(), '16');
  check('Annual H1/H2 values remain distinct without new requests', evidence.requests.length === beforeHalf);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Sonraki', exact: true }).click();
  await page.getByRole('button', { name: 'Sezon Oyuncusu 26 kartını incele', exact: true }).waitFor();
  check('Player pagination preserves selected publication', page.url().includes('publicationId=101') && page.url().includes('page=2'));
  await page.getByRole('button', { name: 'Yayın listesine dön', exact: true }).click();
  await page.getByRole('button', { name: 'Oyuncuları göster', exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Sonraki', exact: true }).click();
  await page.getByRole('status').filter({ hasText: '62 kayıt · 2 / 3' }).waitFor();
  await page.getByRole('button', { name: 'Sonraki', exact: true }).click();
  await page.getByRole('status').filter({ hasText: '62 kayıt · 3 / 3' }).waitFor();
  check('Publication history remains accessible beyond first 50', evidence.requests.some(row => row.path.endsWith('/annual-publications') && row.query.page === '3'));
  await page.screenshot({ path: '/private/tmp/annual-card-archive-desktop.png', fullPage: true });

  start = evidence.requests.length;
  await go('/player-cards/archive/annual?seasonEndYear=2026&publicationId=101&cardId=4001');
  await page.getByRole('dialog').getByRole('alert').filter({ hasText: 'seçilen yayında bulunamadı' }).waitFor();
  check('Same-season card from another publication is rejected by scoped detail read', evidence.requests.slice(start).some(row => /\/annual-cards\/4001$/.test(row.path) && row.query.publicationId === '101') && await page.locator('#annual-card-title').count() === 0);
  start = evidence.requests.length;
  await go('/player-cards/archive/annual?seasonEndYear=2026&publicationId=101&page=2&cardId=101001');
  await page.getByRole('dialog').getByRole('heading', { name: 'Sezon Oyuncusu 1', exact: true }).waitFor();
  check('Valid off-page publication card deep link remains supported', evidence.requests.slice(start).some(row => /\/annual-cards\/101001$/.test(row.path) && row.query.publicationId === '101'));
  await go('/player-cards/archive/annual?seasonEndYear=2026&cardId=4001');
  await page.getByRole('dialog').getByRole('heading', { name: 'Sezon Oyuncusu 1', exact: true }).waitFor();
  check('Standalone legacy published card link remains supported', true);

  start = evidence.requests.length;
  await go('/player-cards/archive/daily?seasonEndYear=2027&asOfDateExclusive=2026-10-28');
  await page.getByRole('button', { name: 'Oyuncuları göster', exact: true }).waitFor();
  check('Daily archive does not read production options or jobs', !cardCalls(evidence.requests.slice(start)).some(isProductionRead));
  await page.getByRole('button', { name: 'Oyuncuları göster', exact: true }).click();
  await page.getByRole('button', { name: 'Deneme Oyuncusu 1 kartını incele', exact: true }).click();
  await page.getByRole('dialog').getByRole('heading', { name: 'Deneme Oyuncusu 1', exact: true }).waitFor();
  const dailyStats = page.getByRole('table', { name: 'Oyuncu kartı istatistikleri', exact: true });
  check('Daily card displays all windows together', await dailyStats.getByRole('columnheader').allTextContents().then(labels => ['Sezon içi', 'Son 5', 'Son 10', 'Son 20'].every(label => labels.includes(label))));
  const dailyMinutes = dailyStats.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Süre (dk)', exact: true }) });
  assert.equal(await dailyMinutes.getByRole('cell').nth(1).innerText(), '14');
  await page.getByRole('button', { name: 'İkinci yarı', exact: true }).click();
  assert.equal(await dailyMinutes.getByRole('cell').nth(1).innerText(), '15');
  check('Daily H1/H2 metrics retain original calculation values', true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Deneme Oyuncusu 2 kartını incele', exact: true }).click();
  await page.getByRole('dialog').getByRole('heading', { name: 'Deneme Oyuncusu 2', exact: true }).waitFor();
  assert.equal(await dailyMinutes.getByRole('cell').nth(1).innerText(), '0');
  assert.equal(await dailyStats.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Sayı', exact: true }) }).getByRole('cell').nth(1).innerText(), '—');
  check('Real zero and missing daily values stay separate', true);
  await page.setViewportSize({ width: 390, height: 844 });
  check('Mobile card modal stays inside viewport', await page.getByRole('dialog').evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }));
  check('Mobile document does not overflow horizontally', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: '/private/tmp/daily-card-modal-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  start = evidence.requests.length;
  await go('/player-cards/archive/daily?seasonEndYear=2027&asOfDateExclusive=2026-10-27&publicationId=102&stateId=10201');
  await page.getByRole('dialog').getByRole('alert').filter({ hasText: 'kesim günüyle eşleşmiyor' }).waitFor();
  check('Daily publication with wrong cutoff blocks numeric card read', !evidence.requests.slice(start).some(row => /\/daily-states\//.test(row.path)));
  mismatchDay = true;
  await go('/player-cards/archive/daily?seasonEndYear=2027&asOfDateExclusive=2026-10-28&publicationId=102&stateId=10201');
  await page.getByRole('dialog').getByRole('alert').filter({ hasText: 'Kart seçilen oyuncu kaydı' }).waitFor();
  check('Daily numeric payload cutoff must match publication day', await page.locator('#daily-state-title').count() === 0);
  mismatchDay = false;

  start = evidence.requests.length;
  await go('/player-cards/daily?seasonEndYear=2027&publicationId=102&stateId=10201&asOfDateExclusive=2026-10-28');
  await page.getByRole('button', { name: 'Çalışma #1 detaylarını aç', exact: true }).waitFor();
  check('Legacy management card link issues no archive reads', !cardCalls(evidence.requests.slice(start)).some(isArchiveRead));
  check('Daily completed history stays closed', await page.getByRole('dialog').count() === 0);
  await page.getByRole('button', { name: 'Arşivde incele', exact: true }).click();
  await page.getByRole('dialog').getByRole('heading', { name: 'Deneme Oyuncusu 1', exact: true }).waitFor();
  check('Legacy link can explicitly move to archive preserving card identity', page.url().includes('stateId=10201') && page.url().includes('/archive/daily'));

  daily.reset({ scenario: 'cards-hold' });
  await go('/player-cards/daily?seasonEndYear=2027&fromDate=2026-10-28&toDate=2026-10-28&annualPublicationId=4');
  await page.getByRole('button', { name: 'Kapsamı kontrol et', exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === 'Üretimi başlat' && !button.disabled));
  check('Valid preview enables explicit daily production', await page.getByRole('button', { name: 'Üretimi başlat', exact: true }).isEnabled());
  start = evidence.requests.length;
  await page.getByRole('button', { name: 'Üretimi başlat', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Durdur', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tamamlanamayan günleri yeniden dene', exact: true }).click();
  await page.getByRole('dialog').getByRole('heading', { name: 'Çalışma #2', exact: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Durdur', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tamamlanamayan günleri yeniden dene', exact: true }).waitFor();
  check('Daily start, cancel and retry remain explicit and idempotency keyed', evidence.requests.slice(start).filter(row => row.method === 'POST').length === 4 && evidence.requests.slice(start).filter(row => row.method === 'POST' && !row.path.endsWith('/cancel')).every(row => !!row.body.idempotencyKey));
  check('Production commands do not load archive data', !cardCalls(evidence.requests.slice(start)).some(isArchiveRead));

  annual.reset({ scenario: 'annual-hold' });
  await go('/player-cards/annual?seasonEndYear=2026');
  await page.getByRole('button', { name: 'Kapsamı kontrol et', exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === 'Sabit kart üretimini başlat' && !button.disabled));
  start = evidence.requests.length;
  await page.getByRole('button', { name: 'Sabit kart üretimini başlat', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Durdur', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tamamlanamayan üretimi yeniden dene', exact: true }).click();
  await page.getByRole('dialog').getByRole('heading', { name: /Çalışma #2 ·/ }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Durdur', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tamamlanamayan üretimi yeniden dene', exact: true }).waitFor();
  check('Annual start, cancel and retry remain explicit and idempotency keyed', evidence.requests.slice(start).filter(row => row.method === 'POST').length === 4 && evidence.requests.slice(start).filter(row => row.method === 'POST' && !row.path.endsWith('/cancel')).every(row => !!row.body.idempotencyKey));

  annual.reset({ scenario: 'annual' });
  await go('/player-cards/annual?seasonEndYear=2026');
  await page.getByRole('button', { name: 'Kapsamı kontrol et', exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === 'Sabit kart üretimini başlat' && !button.disabled));
  await page.getByRole('button', { name: 'Sabit kart üretimini başlat', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Durdur', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  start = evidence.requests.length;
  await page.getByRole('button', { name: 'Mevcut yayını incele · #101', exact: true }).waitFor();
  check('Closed job continues summary progress through completion without reopening details', await page.getByRole('dialog').count() === 0 && !evidence.requests.slice(start).some(row => /annual-jobs\/1$/.test(row.path)));
  check('Completing production does not automatically load archive or cards', !cardCalls(evidence.requests.slice(start)).some(isArchiveRead));
  check('No page runtime errors', evidence.errors.length === 0);
  check('All API calls were expected synthetic fixture requests', evidence.unexpected.length === 0);
  console.log(JSON.stringify({ checks: evidence.checks, requests: evidence.requests.length }, null, 2));
} finally {
  await writeFile('/private/tmp/cards-annual-daily-browser-results.json', JSON.stringify(evidence, null, 2));
  await browser.close();
}
