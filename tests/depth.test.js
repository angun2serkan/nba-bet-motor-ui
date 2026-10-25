import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../src/api.js';
import { canRetryDepthTarget, canRetryDiscovery, depthChartRequest, depthListQuery, depthNumber, depthProgress, depthProviderLabel, depthRankLabel } from '../src/depthCharts.js';
import { createDepthFixture } from './mock-depth.mjs';

test('depth season selection uses sorted unique years and explicit refresh, with no game dates', () => {
  assert.deepEqual(depthChartRequest([2026, '2023', 2023], true), { seasonEndYears: [2023, 2026], forceRefresh: true, provider: 'basketball_reference' });
  assert.throws(() => depthChartRequest([]), /sezon/);
  assert.throws(() => depthChartRequest([2023.5]), /sezon/);
});
test('discovery has an unknown target denominator; chart counters are disjoint and discovery failures stay separate', () => {
  assert.deepEqual(depthProgress({ knownTargets: 30, totalTargets: null }), { processed: 0, total: null, percent: null });
  assert.deepEqual(depthProgress({ totalTargets: 30, savedTargets: 20, unchangedTargets: 5, skippedTargets: 3, failedTargets: 2, failedDiscoverySeasons: 1 }), { processed: 30, total: 30, percent: 100 });
  assert.equal(depthProgress({ totalTargets: 0 }).percent, 0);
});
test('source MP remains a decimal number; missing values, zero and negative WS stay distinct', () => {
  assert.equal(depthNumber(152.123), '152,123');
  assert.equal(depthNumber(null), '—');
  assert.equal(depthNumber(0), '0');
  assert.equal(depthNumber(-0.3), '-0,3');
});
test('retry distinguishes failed season discovery from chart results and never retries saved data automatically', () => {
  for (const status of ['succeeded', 'unchanged', 'already_saved', 'processing']) assert.equal(canRetryDepthTarget({ status }), false);
  for (const status of ['failed', 'interrupted', 'cancelled', 'pending', 'source_unavailable']) assert.equal(canRetryDepthTarget({ status }), true);
  assert.equal(canRetryDiscovery({ discoveryStatus: 'failed' }), true);
  assert.equal(canRetryDiscovery({ discoveryStatus: 'reused' }), false);
});
test('list requests separate filter and pagination state from selected detail and version routes', () => {
  const filters = { seasonEndYear: 2023, team: 'LAL', state: 'saved', page: 2, pageSize: 25 };
  assert.deepEqual(depthListQuery({ ...filters, teamSeasonId: 1, versionId: 2 }), filters);
  assert.deepEqual(depthListQuery({ ...filters, teamSeasonId: 99, versionId: 3 }), filters);
  assert.deepEqual(depthListQuery({}), { seasonEndYear: '', team: '', state: '', page: 1, pageSize: 25 });
});
test('depth fixture supports 25-row filtered pages and direct version reads outside the visible page', async () => {
  const responses = [];
  const fixture = createDepthFixture((_response, status, body) => responses.push({ status, body }));
  const get = path => fixture.handle({ method: 'GET' }, {}, new URL(path, 'http://fixture.invalid'), '', null);
  await get('/api/depth-charts?seasonEndYear=2023&page=2&pageSize=25');
  const page = responses.at(-1).body;
  assert.equal(page.pageSize, 25); assert.equal(page.total, 30); assert.equal(page.items.length, 5);
  await get('/api/depth-charts/teams/1/versions/1');
  assert.equal(responses.at(-1).status, 200);
  assert.equal(responses.at(-1).body.team.teamSeasonId, 1);
  assert.equal(responses.at(-1).body.version.versionId, 1);
  fixture.reset({ scenario: 'depth-empty' });
  await get('/api/depth-charts/teams/1');
  assert.deepEqual(responses.at(-1).body.entries, []);
});
test('depth API contracts preserve full-season bodies, independent read paths, pagination and distinct retry selectors', async () => {
  const original = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080/');
    await api.startDepth(depthChartRequest([2023, 2026]));
    assert.equal(calls[0].url, 'http://localhost:5080/api/depth-charts/runs');
    assert.deepEqual(JSON.parse(calls[0].options.body), { seasonEndYears: [2023, 2026], forceRefresh: false, provider: 'basketball_reference' });
    await api.depthCharts({ seasonEndYear: 2023, team: 'Los Angeles', state: '', page: 2, pageSize: 50 });
    assert.equal(new URL(calls[1].url).searchParams.get('team'), 'Los Angeles');
    assert.equal(new URL(calls[1].url).searchParams.has('state'), false);
    await api.depthRunTeams(100, 'unsaved', 2);
    assert.match(calls[2].url, /\/depth-charts\/runs\/100\/teams\?group=unsaved&page=2&pageSize=50$/);
    await api.retryDepth(100, { teamSeasonId: 4 });
    await api.retryDepth(100, { seasonEndYear: 2027 });
    await api.retryDepth(100);
    assert.deepEqual(calls.slice(3, 6).map(call => JSON.parse(call.options.body)), [{ teamSeasonId: 4 }, { seasonEndYear: 2027 }, {}]);
    await api.depthVersion(4, 8);
    assert.match(calls[6].url, /\/teams\/4\/versions\/8$/);
    await api.activeRun();
    assert.equal(calls[7].url, 'http://localhost:5080/api/scraping/active-run');
  } finally { globalThis.fetch = original; }
});
test('structured active-job conflicts keep coordinator metadata while review conflicts retain their explanation', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ title: 'Already active', runId: 123, jobType: 'depth_charts' }, { status: 409 });
    await assert.rejects(createApi().start({}), error => error instanceof ApiError && error.status === 409 && error.runId === 123 && error.jobType === 'depth_charts');
    globalThis.fetch = async () => Response.json({ title: 'Review changed', detail: 'Güncel kaydı açın.' }, { status: 409 });
    await assert.rejects(createApi().saveReview(4, {}), /Güncel kaydı/);
  } finally { globalThis.fetch = original; }
});

test('ESPN depth imports are explicit current-season refreshes and BRef cannot replace them', () => {
  assert.deepEqual(depthChartRequest([2027], true, 'espn'), { seasonEndYears: [2027], forceRefresh: true, provider: 'espn' });
  assert.throws(() => depthChartRequest([2026], true, 'espn'), /2026–27/);
  assert.throws(() => depthChartRequest([2026, 2027], true, 'espn'), /2026–27/);
  assert.throws(() => depthChartRequest([2027]), /geçmiş/);
  assert.throws(() => depthChartRequest([2028]), /geçmiş/);
  assert.throws(() => depthChartRequest([2026], false, 'unknown'), /kaynağı/);
  assert.equal(depthProviderLabel('espn'), 'ESPN');
  assert.deepEqual([1, 2, 3, 4, 5].map(depthRankLabel), ['Starter', '2nd', '3rd', '4th', '5th']);
});
