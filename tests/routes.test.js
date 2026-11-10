import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routeHref, paths } from '../src/routes.js';
import { createApi } from '../src/api.js';

test('all list/scrape pages and the separate depth detail support direct links', () => {
  for (const path of Object.values(paths)) assert.equal(parseRoute(routeHref(path)).path, path);
  const query = { seasonEndYear: '2026', team: 'Houston & Rockets', page: 3, pageSize: 50, gameId: 19, scopeNo: 5 };
  const route = parseRoute(routeHref(paths.boxScores, query));
  assert.deepEqual(Object.fromEntries(Object.keys(query).map(key => [key, route.query[key]])), query);
  const detail = parseRoute(routeHref(paths.depthChartDetail, { teamSeasonId: 27, versionId: 45, seasonEndYear: '2027', team: 'BOS', state: 'saved', page: 3, pageSize: 50 }));
  assert.equal(detail.path, paths.depthChartDetail);
  assert.deepEqual(detail.query, { seasonEndYear: '2027', team: 'BOS', state: 'saved', page: 3, pageSize: 50, teamSeasonId: 27, versionId: 45 });
  assert.equal(parseRoute(routeHref(paths.reviews, { reviewId: 71 })).query.reviewId, 71);
});
test('legacy depth detail links migrate without losing list return filters or the source version', () => {
  const migrated = parseRoute('#/list/depth-charts?teamSeasonId=27&versionId=45&seasonEndYear=2027&team=Boston+%26+Celtics&state=saved&page=3&pageSize=50');
  assert.equal(migrated.path, paths.depthChartDetail);
  assert.deepEqual(migrated.query, { seasonEndYear: '2027', team: 'Boston & Celtics', state: 'saved', page: 3, pageSize: 50, teamSeasonId: 27, versionId: 45 });
  const canonical = routeHref(migrated.path, migrated.query);
  assert(canonical.startsWith('#/list/depth-charts/detail?'));
  assert.deepEqual(parseRoute(canonical), migrated);
  const listLink = routeHref(paths.depthCharts, migrated.query);
  assert.equal(parseRoute(listLink).path, paths.depthCharts);
  assert(!listLink.includes('teamSeasonId')); assert(!listLink.includes('versionId'));
  assert.deepEqual(parseRoute(listLink).query, { seasonEndYear: '2027', team: 'Boston & Celtics', state: 'saved', page: 3, pageSize: 50 });
  assert.equal(parseRoute('#/list/depth-charts?teamSeasonId=invalid&versionId=45').path, paths.depthCharts);
});
test('invalid URL state and unknown page cannot trigger unbounded or malformed API reads', () => {
  const route = parseRoute('#/list/box-scores?page=-1&pageSize=999&gameId=oops&scopeNo=-2&seasonEndYear=1946&dataStatus=unknown&team=' + 'a'.repeat(150));
  assert.equal(route.query.page, 1); assert.equal(route.query.pageSize, 25);
  assert.equal(route.query.gameId, null); assert.equal(route.query.scopeNo, 0);
  assert.equal(route.query.seasonEndYear, ''); assert.equal(route.query.dataStatus, ''); assert.equal(route.query.team.length, 100);
  assert.equal(parseRoute('#/unknown').path, paths.scrapeBoxScores);
  assert.equal(parseRoute('#/list/reviews?page=1000000000000000000').query.page, 1);
  assert.equal(parseRoute('#/list/box-scores?fromDate=2026-02-31').query.fromDate, '');
  assert.equal(parseRoute('#/list/box-scores?fromDate=2024-02-29').query.fromDate, '2024-02-29');
});
test('layout API sends only placement identity and position fields and preserves explanatory errors', async () => {
  const original = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ mode: 'manual' }); };
  try {
    const api = createApi('http://localhost:5080');
    const controller = new AbortController();
    await api.depthLayout(27, controller.signal);
    assert.equal(calls[0].url, 'http://localhost:5080/api/depth-charts/teams/27/layout');
    assert.equal(calls[0].options.signal, controller.signal);
    await api.saveDepthLayout(27, { expectedRevisionId: null, expectedSourceVersionId: 38, baseSourceVersionId: 35,
      mode: 'manual', newSourceAvailable: true, placements: [{ cardId: 'new-card', playerId: 4, playerName: 'Do not send', positionCode: 'PG', order: 1, minutesPlayed: 23 }] });
    assert.equal(calls[1].options.method, 'PUT');
    assert.deepEqual(JSON.parse(calls[1].options.body), { expectedRevisionId: null, expectedSourceVersionId: 38, baseSourceVersionId: 35,
      placements: [{ cardId: 'new-card', playerId: 4, positionCode: 'PG', order: 1 }] });
    await api.resetDepthLayout(27, { expectedRevisionId: 9, expectedSourceVersionId: 38, placements: [], mode: 'source' });
    assert.equal(calls[2].url, 'http://localhost:5080/api/depth-charts/teams/27/layout/reset');
    assert.equal(calls[2].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[2].options.body), { expectedRevisionId: 9, expectedSourceVersionId: 38 });
    for (const [status, title, detail] of [[409, 'Depth chart layout changed', 'Depth chart değişti. Yerel düzen korunuyor.'],
      [400, 'Invalid depth chart layout', 'Pozisyon sıraları 1’den başlamalıdır.']]) {
      globalThis.fetch = async () => Response.json({ status, title, detail }, { status });
      await assert.rejects(api.resetDepthLayout(27, { expectedRevisionId: 9, expectedSourceVersionId: 38 }), error => error.status === status && error.message === detail);
    }
  } finally { globalThis.fetch = original; }
});
test('queries belong to each page and default values leave compact links', () => {
  assert.equal(routeHref(paths.scrapeDepthCharts, { gameId: 12, runId: 9, page: 5 }), '#/scrape/depth-charts?runId=9');
  assert.equal(routeHref(paths.boxScores, { page: 1, pageSize: 25, scopeNo: 0, gameId: null }), '#/list/box-scores');
  assert.equal(parseRoute('#/list/depth-charts?state=failed&team=OKC&pageSize=100').query.state, 'failed');
});
test('minutes preflight bookmarks keep the pilot view and GET never sends route filters', async () => {
  const route = parseRoute('#/models/second-half-minutes?preflightScope=opening-week&page=2&pageSize=50&fromDate=2023-10-24');
  assert.deepEqual(route, { path: paths.secondHalfMinutes, query: { preflightScope: 'opening-week', page: 2, pageSize: 50,
    runId: null, runGameId: null, runGamePage: 1, runGamePageSize: 25, referenceReportVersion: null } });
  assert.equal(parseRoute('#/models/second-half-minutes?preflightScope=unknown').query.preflightScope, 'all');
  const original = globalThis.fetch;
  const controller = new AbortController();
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'http://localhost:5080/api/models/second-half-minutes/preflight');
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(options.signal, controller.signal);
    return Response.json({ seasonEndYear: 2024, games: [] });
  };
  try {
    const report = await createApi('http://localhost:5080').secondHalfMinutesPreflight(controller.signal);
    assert.deepEqual(report, { seasonEndYear: 2024, games: [] });
  } finally { globalThis.fetch = original; }
});
test('model run bookmarks preserve UUID, game and result pagination independently of preflight', () => {
  const runId = 'ce009e9e-b301-4a1f-bf2a-5a86e6cf7415';
  const route = parseRoute(`#${paths.secondHalfMinutes}?runId=${runId.toUpperCase()}&runGameId=1231&runGamePage=3&runGamePageSize=50&page=2`);
  assert.equal(route.query.runId, runId);
  assert.equal(route.query.runGameId, 1231);
  assert.equal(route.query.runGamePage, 3);
  assert.equal(route.query.runGamePageSize, 50);
  assert.equal(route.query.page, 2);
  assert.deepEqual(parseRoute(routeHref(route.path, route.query)), route);
  assert.equal(parseRoute(`#${paths.secondHalfMinutes}?runId=42`).query.runId, null);
  assert.equal(parseRoute(`#${paths.scrapeBoxScores}?runId=42`).query.runId, 42);
});
test('reference report links preserve an exact version and selected run without accepting season or dates', () => {
  const runId = 'ce009e9e-b301-4a1f-bf2a-5a86e6cf7415';
  const route = parseRoute(`#${paths.secondHalfMinutes}?runId=${runId}&referenceReportVersion=reference-v1&seasonEndYear=2026&fromDate=2025-10-01`);
  assert.equal(route.query.referenceReportVersion, 'reference-v1');
  assert.equal(route.query.runId, runId);
  assert(!Object.hasOwn(route.query, 'seasonEndYear'));
  assert(!Object.hasOwn(route.query, 'fromDate'));
  assert.deepEqual(parseRoute(routeHref(route.path, route.query)), route);
  assert.equal(parseRoute(`#${paths.secondHalfMinutes}?referenceReportVersion=../other`).query.referenceReportVersion, null);
});
test('new list and resource-specific options endpoints carry pagination and filters', async () => {
  const original = globalThis.fetch; const calls = [];
  globalThis.fetch = async url => { calls.push(new URL(url)); return Response.json({ items: [], total: 0, page: 2, pageSize: 25 }); };
  try {
    const api = createApi('http://localhost:5080');
    await api.boxScores({ seasonEndYear: '', team: 'OKC', page: 2, pageSize: 25, dataStatus: 'available', reviewStatus: 'none' });
    assert.equal(calls[0].pathname, '/api/box-scores'); assert.equal(calls[0].searchParams.get('page'), '2');
    assert.equal(calls[0].searchParams.has('seasonEndYear'), false); assert.equal(calls[0].searchParams.get('reviewStatus'), 'none');
    await api.boxScoreFilterOptions({ seasonEndYear: 2026 }); await api.reviewFilterOptions({});
    assert.equal(calls[1].pathname, '/api/box-scores/filter-options'); assert.equal(calls[1].searchParams.get('seasonEndYear'), '2026');
    assert.equal(calls[2].pathname, '/api/data-reviews/filter-options');
  } finally { globalThis.fetch = original; }
});
