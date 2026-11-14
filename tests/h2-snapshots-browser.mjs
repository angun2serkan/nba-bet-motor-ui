// All /api and /health calls are served from fixtures. Supply an isolated local Vite URL.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const base = process.env.R03_UI_URL ?? 'http://127.0.0.1:5388';
assert.equal(new URL(base).hostname, '127.0.0.1');
const { default: playwright } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await playwright.chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 980 } });
const page = await context.newPage();
const checks = [], calls = [], errors = [], unhandled = [];
page.on('pageerror', error => errors.push(error.message));
const check = (name, result) => { assert.ok(result, name); checks.push(name); };
const id = 'f49a6852-efdd-4548-9551-b253cb494edd', secondId = '721c588c-2b84-441b-a149-34de41a8bf11';
const root = '/api/models/h2-minutes/snapshots', hash = '1'.repeat(64);
const protocol = { version: 'h2-daily-current-season-v1' };
const paged = (items, query) => ({ items, total: items.length, page: Number(query.get('page') ?? 1), pageSize: Number(query.get('pageSize') ?? 25) });
const report = { id, reportType: 'halftime_snapshot', status: 'completed', version: 'h2-snapshot-v1', scope: 'single_game', title: 'R03 · Kontrol maçı', purpose: 'Devre girdilerini ve hedef kapsamını doğrular.',
  createdAt: '2026-11-14T13:00:00Z', seasons: [{ seasonEndYear: 2024, games: 1, excludedGames: 0, playerGames: 1, zeroH1: 1, validTargets: 1, missingTargets: 0, historyOnlyGames: 0, historyOnlyPlayerGames: 0, inputHash: hash, targetHash: hash }], notes: [], inputHash: hash, targetHash: hash };
const game = { gameId: 1231, seasonEndYear: 2024, gameDate: '2023-10-24', homeTeam: 'Denver', awayTeam: 'Los Angeles', status: 'included', playerCount: 1, zeroH1Count: 1, validTargetCount: 1, inputHash: hash, targetHash: hash };
const player = { playerId: 44, playerName: 'Deneme Oyuncusu', teamSeasonId: 32, h1Seconds: 0, h2Seconds: 75, cardSource: 'derived_prior_games', depthPositions: [{ positionCode: 'PG', rank: 2 }] };
const depth = { teamSeasonId: 32, teamName: 'Denver', revisionId: 5, sourceVersionId: 49, placements: player.depthPositions };
const half = { secondsPerGame: 600, validGames: 4, missingGames: 1, stats: { pf: { perGame: 1, validGames: 5, missingGames: 0 } } };
const window = { size: 5, gamesObserved: 5, gamesPlayed: 5, latestObservedDate: '2023-10-22', h1: half, h2: half };
const record = { ...player, inputHash: hash, input: { teamScore: { scoreDifference: -2 }, halftime: { q1: { stats: { secondsPlayed: 0, pf: 0 }, sourceSnapshotId: 7 }, q2: { stats: { secondsPlayed: 0, pf: 0 }, sourceSnapshotId: 8 }, h1: { secondsPlayed: 0, pf: 0 } },
  card: { source: 'derived_prior_games', asOfDateExclusive: '2023-10-24', windows: [window], profileVersion: 'fixture', resultHash: hash }, depthPositions: player.depthPositions }, target: { q3Seconds: 0, q4Seconds: 75, h2Seconds: 75, quality: [] } };
const options = { models: ['ridge', 'random_forest', 'catboost', 'ebm'].map(id => ({ id, name: id })), cardWindows: [0,5,10,20].map(value => ({ value, label: `${value}` })), protocol, executionAvailable: false };
let job, lost = true, advance = true;
await context.route('**/health/**', route => route.fulfill({ status: 200, body: 'Healthy' }));
await context.route('**/api/**', async route => {
  const req = route.request(), url = new URL(req.url()), path = url.pathname, body = req.postDataJSON(), params = url.searchParams;
  calls.push({ method: req.method(), path, body });
  let result, status = 200;
  if (path === '/api/scraping/active-run') result = { run: null };
  else if (path.endsWith('/h2-minutes/options')) result = options;
  else if (path.endsWith('/test-definitions')) result = paged([], params);
  else if (path === '/api/box-scores') result = paged([game], params);
  else if (path === `${root}/latest`) { if (job) result = job; else { status = 404; result = { detail: 'Boş' }; } }
  else if (path === root && req.method() === 'POST') {
    job = { id: body.scope === 'single_game' ? id : secondId, scope: body.scope, gameId: body.gameId ?? null, createdAt: report.createdAt, status: 'queued', processedGames: 0, totalGames: 1, stage: 'inputs' };
    if (lost) { lost = false; await route.abort(); return; }
    result = job;
  } else if (path === `${root}/${job?.id}`) {
    if (advance) job = { ...job, status: 'completed', processedGames: 1, report, reportId: id };
    result = job;
  } else if (path === `${root}/${secondId}/cancel`) { job = { ...job, status: 'cancelled' }; result = job; }
  else if (path === '/api/reports') result = paged([{ id, title: report.title }], params);
  else if (path === `/api/reports/${id}`) result = report;
  else if (path === `${root}/${id}/games`) result = paged([game], params);
  else if (path === `${root}/${id}/games/1231`) result = { game, players: [player], depthCharts: [depth], unlistedRoster: [{ playerId: 50, playerName: 'Aday dışı oyuncu', reason: 'not_listed_in_h1' }] };
  else if (path === `${root}/${id}/games/1231/players/44`) result = record;
  else { status = 404; result = { detail: 'Unexpected' }; unhandled.push(path); }
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(result) });
});
try {
  await page.goto(`${base}/#/models/h2-minutes`);
  const open = page.getByRole('button', { name: 'R03 bölümünü aç' });
  await open.waitFor(); check('Closed R03 issues no snapshot or picker reads', !calls.some(row => row.path.startsWith(root) || row.path === '/api/box-scores'));
  await open.click();
  const start = page.getByRole('button', { name: 'Seçili maçı hazırla' });
  await start.click();
  await page.getByRole('button', { name: 'Aynı isteği yeniden dene' }).click();
  const submitted = calls.filter(row => row.path === root && row.method === 'POST');
  check('A lost response reuses the same idempotency key', submitted.length === 2 && submitted[0].body.idempotencyKey === submitted[1].body.idempotencyKey);
  check('Single-game build sends only selected match, scope and retry key', submitted[0].body.scope === 'single_game' && submitted[0].body.gameId === 1231 && Object.keys(submitted[0].body).length === 3);
  await page.getByRole('link', { name: 'Raporu Reports’ta aç' }).waitFor();
  check('Completion reads report metadata without opening any games', !calls.some(row => row.path.includes(`${id}/games`)));
  await page.getByRole('link', { name: 'Raporu Reports’ta aç' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('table', { name: 'R03 sezon sonuçları' }).waitFor();
  check('Reports opens the immutable R03 report without model-error metrics', await dialog.getByText('MAE (sn)').count() === 0);
  await dialog.getByRole('button', { name: 'Maçları ve oyuncuları incele' }).click();
  await dialog.getByRole('button', { name: 'Maç #1231 detaylarını incele' }).click();
  await dialog.getByRole('button', { name: 'Deneme Oyuncusu girdilerini incele' }).waitFor();
  check('H1-zero player remains selectable and H2 is labelled actual', await dialog.getByRole('cell', { name: '0:00', exact: true }).count() === 1 && await dialog.getByRole('columnheader', { name: 'Gerçekleşen H2' }).count() === 1);
  await dialog.getByText('Aday dışı kadro kayıtları (1)').click();
  check('Candidate exclusions retain their reason', await dialog.getByText(/Aday dışı oyuncu · Q1\/Q2 kadro satırı yok/).isVisible());
  await dialog.getByRole('button', { name: 'Deneme Oyuncusu girdilerini incele' }).click();
  const actual = dialog.locator('section[aria-label="Gerçekleşen ikinci yarı"]');
  await actual.waitFor();
  check('Player input and separate Q3+Q4 target retain zero and positive time', (await actual.innerText()).includes('1:15') && (await actual.innerText()).includes('0:00'));
  check('Selected player reads are pinned to the report and game', calls.some(row => row.path === `${root}/${id}/games/1231/players/44`));
  check('Season priority and revision are displayed', await dialog.getByText('PG · 2. tercih').isVisible() && await dialog.getByText('Denver · kaynak #49 · düzen #5').isVisible());
  await page.setViewportSize({ width: 390, height: 844 });
  check('Mobile detail has no page-level overflow', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.waitForURL(url => !url.hash.includes('reportId='));
  check('Esc returns to Reports title list', !page.url().includes('reportId='));
  await page.goto(`${base}/#/models/h2-minutes`); await open.click();
  await page.getByRole('radio', { name: 'Dört sezonu hazırla' }).check(); advance = false;
  await page.getByRole('button', { name: 'Dört sezonu hazırla', exact: true }).click();
  await page.getByRole('button', { name: 'Üretimi iptal et' }).click();
  await page.getByText('İptal edildi', { exact: true }).waitFor();
  check('Four-season build omits single-game id and supports explicit cancel', calls.some(row => row.body?.scope === 'four_seasons' && !('gameId' in row.body)) && calls.some(row => row.path === `${root}/${secondId}/cancel` && row.method === 'POST'));
  check('No runtime errors or unexpected requests', !errors.length && !unhandled.length);
  const result = { checks, errors, unexpected: unhandled, requests: calls.length }; if (process.env.R03_QA_OUT) await writeFile(process.env.R03_QA_OUT, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally { await browser.close(); }
