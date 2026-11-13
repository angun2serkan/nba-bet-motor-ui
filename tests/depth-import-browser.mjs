// Run against tests/mock-api.mjs and an isolated Vite server, never a production API.
// PLAYWRIGHT_MODULE points to the existing Playwright package; no dependency install is needed.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const uiUrl = process.env.DEPTH_UI_URL || 'http://127.0.0.1:5399';
const apiUrl = process.env.DEPTH_MOCK_URL || 'http://127.0.0.1:5398';
for (const value of [uiUrl, apiUrl]) assert.equal(new URL(value).hostname, '127.0.0.1');
const initial = await (await fetch(`${apiUrl}/__test`)).json();
assert.ok(Array.isArray(initial.requests) && typeof initial.scenario === 'string', 'Synthetic fixture required');
const playwright = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const { chromium } = playwright.default || playwright;
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}) });
const evidence = { checks: [], errors: [], scenarios: {} };
const check = (name, value) => { assert.ok(value, name); evidence.checks.push(name); };
const control = async body => (await fetch(`${apiUrl}/__test`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
const requests = async () => (await (await fetch(`${apiUrl}/__test`)).json()).requests;
const matches = (items, pattern) => items.filter(item => pattern.test(item.path));
async function open(scenario, viewport = { width: 1440, height: 1000 }) {
  await control({ scenario });
  const context = await browser.newContext({ viewport });
  const page = await context.newPage(); page.on('pageerror', error => evidence.errors.push(error.message));
  await page.goto(`${uiUrl}/#/scrape/depth-charts`);
  await page.getByRole('heading', { name: 'Veri çekme geçmişi' }).waitFor();
  await page.getByRole('button', { name: 'Çalışma #100 detaylarını aç' }).waitFor();
  return { context, page };
}
try {
  {
    const { context, page } = await open('depth-partial');
    let calls = await requests(); const initialCoverage = matches(calls, /\/coverage$/).length;
    check('History does not auto-open completed work', await page.getByRole('dialog').count() === 0);
    check('History loads paged summary endpoint', matches(calls, /\/runs\/summaries$/).some(row => row.query.pageSize === '10'));
    check('Initial render does not request details, targets, identities, or status', matches(calls, /\/runs\/\d+(?:\/(?:teams|identities|status))?$/).length === 0);
    await page.getByRole('button', { name: 'Çalışma #100 detaylarını aç' }).click();
    const modal = page.getByRole('dialog'); await modal.getByRole('button', { name: 'Takım sonuçlarını aç' }).waitFor();
    check('Opening modal requests only summary status', matches(await requests(), /\/runs\/100$/).length === 0);
    await modal.getByRole('heading', { name: 'Takım sonuçları', exact: true }).click();
    check('Section heading click does not expand content', matches(await requests(), /\/runs\/100\/teams$/).length === 0);
    await modal.getByRole('button', { name: 'Takım sonuçlarını aç', exact: true }).click();
    await modal.getByRole('heading', { name: 'Çalışmanın takım hedefleri' }).waitFor();
    await page.waitForFunction(() => document.querySelector('.depth-run-dialog .games-table tbody tr'));
    check('Team results load on explicit button', matches(await requests(), /\/runs\/100\/teams$/).length >= 1);
    await modal.getByRole('button', { name: 'Takım sonuçlarını kapat', exact: true }).click();
    await modal.getByRole('button', { name: 'Kaynak yanıtlarını aç', exact: true }).click();
    await modal.getByRole('link', { name: /basketball-reference/ }).waitFor();
    check('Full source response fetched only on source disclosure', matches(await requests(), /\/runs\/100$/).length >= 1);
    await page.keyboard.press('Escape'); await modal.waitFor({ state: 'detached' });
    check('Escape restores detail trigger focus', await page.getByRole('button', { name: 'Çalışma #100 detaylarını aç' }).evaluate(node => node === document.activeElement));
    check('Opening completed details does not reload coverage', matches(await requests(), /\/coverage$/).length === initialCoverage);
    evidence.scenarios.history = await requests(); await context.close();
  }
  {
    const { context, page } = await open('depth-espn-identities', { width: 390, height: 844 });
    await page.getByRole('button', { name: 'Çalışma #100 detaylarını aç' }).click();
    const modal = page.getByRole('dialog'); await modal.getByRole('button', { name: 'Eşleştirmeleri aç' }).waitFor();
    check('ESPN identities are not eagerly fetched', matches(await requests(), /\/identities$/).length === 0);
    await modal.getByRole('button', { name: 'Eşleştirmeleri aç', exact: true }).click();
    await modal.getByLabel('Eşleştirme gerekçesi').fill('Sentetik kontrol taslağı');
    await modal.getByRole('button', { name: 'Eşleştirmeleri kapat', exact: true }).click();
    await modal.getByRole('button', { name: 'Eşleştirmeleri aç', exact: true }).click();
    check('Unsaved identity draft survives disclosure toggle', await modal.getByLabel('Eşleştirme gerekçesi').inputValue() === 'Sentetik kontrol taslağı');
    check('Mobile modal stays inside viewport', await modal.evaluate(node => node.getBoundingClientRect().right <= window.innerWidth && node.getBoundingClientRect().left >= 0));
    await modal.getByRole('button', { name: 'Çalışma detaylarını kapat' }).click();
    evidence.scenarios.identities = await requests(); await context.close();
  }
  {
    const { context, page } = await open('depth-discovery');
    await page.getByRole('button', { name: 'Aktif çalışmanın detayları' }).waitFor();
    const initialCoverage = matches(await requests(), /\/coverage$/).length;
    await control({ depthPhase: 'finished' });
    await page.getByRole('button', { name: 'Sonucu incele' }).waitFor();
    await page.waitForTimeout(500);
    const completedCalls = await requests(); const statusCount = matches(completedCalls, /\/runs\/100\/status$/).length;
    await page.waitForTimeout(1800);
    check('Active run uses lightweight status and stops after completion', matches(await requests(), /\/runs\/100\/status$/).length === statusCount);
    check('Completion refreshes coverage exactly once', matches(completedCalls, /\/coverage$/).length === initialCoverage + 1);
    check('Active tracking never fetches full source histories or closed results', matches(await requests(), /\/runs\/100(?:\/teams|\/identities)?$/).length === 0);
    evidence.scenarios.completion = await requests(); await context.close();
  }
  {
    const { context, page } = await open('depth-discovery');
    await page.getByRole('button', { name: 'Durdur', exact: true }).click();
    await page.getByRole('button', { name: 'Sonucu incele' }).waitFor();
    check('Cancellation is labelled as stopped, not failed', await page.getByText('Çalışma #100: Durduruldu.', { exact: true }).count() === 1);
    check('Cancel targets only active synthetic run', matches(await requests(), /\/runs\/100\/cancel$/).length === 1);
    evidence.scenarios.cancel = await requests(); await context.close();
  }
  check('No browser JavaScript errors', evidence.errors.length === 0);
  evidence.success = true;
} finally {
  await browser.close();
  await writeFile(process.env.DEPTH_BROWSER_RESULT || '/private/tmp/depth-import-browser-results.json', JSON.stringify(evidence, null, 2));
}
console.log(JSON.stringify({ success: evidence.success, checks: evidence.checks.length, errors: evidence.errors }));
