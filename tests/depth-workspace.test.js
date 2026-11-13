import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadCache } from '../src/readCache.js';
import { depthReviewRequest, filterDepthReviews, nextDepthReview } from '../src/depthReview.js';
import { createApi } from '../src/api.js';
import { parseRoute, routeHref, paths } from '../src/routes.js';

test('summary cache reuses fresh values, expires, and invalidates only the affected season', async () => {
  let time = 0, reads = 0;
  const cache = createReadCache({ ttlMs: 30, now: () => time });
  const load = async () => ++reads;
  assert.equal(await cache.read('2023', load), 1);
  assert.equal(await cache.read('2023', load), 1);
  assert.equal(await cache.read('2024', load), 2);
  cache.invalidate((_, key) => key === '2023');
  assert.equal(await cache.read('2024', load), 2);
  assert.equal(await cache.read('2023', load), 3);
  time = 31;
  assert.equal(await cache.read('2023', load), 4);
});

test('invalidated or aborted in-flight reads cannot repopulate the summary cache', async () => {
  const cache = createReadCache();
  let finish;
  const pending = cache.read('season', () => new Promise(resolve => { finish = resolve; }));
  cache.invalidate(); finish('old'); await pending;
  assert.equal(await cache.read('season', async () => 'new'), 'new');
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(cache.read('season', async () => 'unexpected', controller.signal), { name: 'AbortError' });
});

const items = [
  { team: { teamSeasonId: 1, teamName: 'Atlanta Hawks', brefCode: 'ATL', hasChart: true }, review: { status: 'reviewed' } },
  { team: { teamSeasonId: 2, teamName: 'Boston Celtics', brefCode: 'BOS', hasChart: true }, review: { status: 'needs_changes' } },
  { team: { teamSeasonId: 3, teamName: 'Chicago Bulls', brefCode: 'CHI', hasChart: false }, review: { status: 'pending' } },
  { team: { teamSeasonId: 4, teamName: 'Los Angeles Lakers', brefCode: 'LAL', hasChart: true }, review: { status: 'pending' } },
];
test('next team wraps within the season and skips current, approved, and absent charts', () => {
  assert.equal(nextDepthReview(items, 2).teamSeasonId, 4);
  assert.equal(nextDepthReview(items, 4).teamSeasonId, 2);
  assert.equal(nextDepthReview(items, null).teamSeasonId, 2);
  assert.equal(nextDepthReview([items[1]], 2), null);
  assert.equal(nextDepthReview([items[0], items[2]], null), null);
});
test('review filters combine team search, data availability and review status', () => {
  assert.deepEqual(filterDepthReviews(items, { team: 'lal', depthReviewState: 'pending', state: 'saved' }).map(row => row.team.teamSeasonId), [4]);
  assert.deepEqual(filterDepthReviews(items, { state: 'missing' }).map(row => row.team.teamSeasonId), [3]);
});
test('approval carries exact displayed source/layout/review tokens and rejects mismatched snapshots', () => {
  const editor = { baseline: { team: { teamSeasonId: 2 }, currentSourceVersionId: 11, layoutRevisionId: null } };
  const review = { teamSeasonId: 2, currentSourceVersionId: 11, layoutRevisionId: null, reviewId: 7 };
  assert.deepEqual(depthReviewRequest(editor, review, 'reviewed', '  checked  '), { expectedSourceVersionId: 11, expectedRevisionId: null, expectedReviewId: 7, status: 'reviewed', notes: 'checked' });
  for (const changed of [{ teamSeasonId: 3 }, { currentSourceVersionId: 12 }, { layoutRevisionId: 9 }])
    assert.throws(() => depthReviewRequest(editor, { ...review, ...changed }, 'reviewed', ''), /eşleşmiyor/);
});
test('review filters survive detail/list links without accepting unknown statuses', () => {
  const route = parseRoute(routeHref(paths.depthChartDetail, { seasonEndYear: 2024, teamSeasonId: 2, depthReviewState: 'needs_changes' }));
  assert.equal(route.query.depthReviewState, 'needs_changes');
  assert.equal(parseRoute('#/list/depth-charts?depthReviewState=unknown').query.depthReviewState, '');
});
test('fresh review observations invalidate an externally changed season summary', async () => {
  const original = globalThis.fetch;
  let summaryReads = 0;
  globalThis.fetch = async url => new Response(JSON.stringify(url.includes('/reviews?')
    ? (++summaryReads, { items: [{ team: { teamSeasonId: 1 }, review: { reviewId: 2, currentSourceVersionId: 11, layoutRevisionId: null, status: 'reviewed' } }] })
    : { teamSeasonId: 1, reviewId: 2, currentSourceVersionId: 12, layoutRevisionId: null, status: 'pending' }), { status: 200 });
  try {
    const api = createApi();
    await api.depthReviews(2024); await api.depthReviews(2024);
    assert.equal(summaryReads, 1);
    await api.depthReview(1); await api.depthReviews(2024);
    assert.equal(summaryReads, 2);
  } finally { globalThis.fetch = original; }
});
test('successful review write invalidates its season summary but leaves another season cached', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, method: options.method || 'GET' });
    const year = new URL(url, 'http://test').searchParams.get('seasonEndYear');
    return new Response(JSON.stringify(year ? { items: [{ team: { teamSeasonId: year === '2023' ? 1 : 2 } }] } : { status: 'reviewed' }), { status: 200 });
  };
  try {
    const api = createApi();
    await api.depthReviews(2023); await api.depthReviews(2024);
    await api.saveDepthReview(1, { expectedSourceVersionId: 11, expectedRevisionId: null, expectedReviewId: null, status: 'reviewed', notes: null });
    await api.depthReviews(2023); await api.depthReviews(2024);
    assert.equal(calls.filter(call => call.url.includes('seasonEndYear=2023')).length, 2);
    assert.equal(calls.filter(call => call.url.includes('seasonEndYear=2024')).length, 1);
    await api.teamSeasonSummary(1, 2024); await api.teamGames(1, 2024, { page: 2, pageSize: 5 });
    assert.ok(calls.at(-2).url.endsWith('/summary'));
    assert.ok(calls.at(-1).url.endsWith('/games?page=2&pageSize=5'));
  } finally { globalThis.fetch = original; }
});
