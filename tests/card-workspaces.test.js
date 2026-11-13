import test from 'node:test';
import assert from 'node:assert/strict';
import { cardWorkspace, cardWorkspaces, isCardArchive, isCardManagement } from '../src/cardWorkspace.js';
import { paths, parseRoute, routeHref } from '../src/routes.js';
import { createApi } from '../src/api.js';

test('all three card types have distinct management and archive routes', () => {
  for (const item of cardWorkspaces) {
    assert.notEqual(item.manage, item.browse);
    assert.equal(isCardManagement(item.manage), true); assert.equal(isCardArchive(item.manage), false);
    assert.equal(isCardArchive(item.browse), true); assert.equal(isCardManagement(item.browse), false);
    assert.equal(cardWorkspace(item.browse).kind, item.kind);
    assert.equal(parseRoute(routeHref(item.browse)).path, item.browse);
  }
  assert.equal(cardWorkspace(paths.depthCharts), undefined);
});

test('archive links preserve independent publication/player pages but exclude production commands', () => {
  for (const path of [paths.annualCardArchive, paths.dailyCardArchive]) {
    const route = parseRoute(routeHref(path, { seasonEndYear: 2024, publicationId: 17, publicationPage: 3, publicationPageSize: 50,
      page: 2, pageSize: 25, jobId: 9, annualPublicationId: 6, fromDate: '2023-10-01' }));
    assert.equal(route.query.seasonEndYear, '2024'); assert.equal(route.query.publicationId, 17);
    assert.equal(route.query.publicationPage, 3); assert.equal(route.query.publicationPageSize, 50);
    assert.equal(route.query.page, 2); assert.equal(route.query.pageSize, 25);
    for (const key of ['jobId', 'annualPublicationId', 'fromDate']) assert.equal(Object.hasOwn(route.query, key), false);
  }
});

test('historical archive preserves manifest, day, player and half without queue selection', () => {
  const route = parseRoute(routeHref(paths.historicalCardArchive, { seasonEndYear: 2024, datasetId: 101,
    expectedManifestHash: 'a'.repeat(64), asOfDateExclusive: '2024-01-05', playerId: 4, cardHalf: 'H2', cardMode: 'weightedPerGame', jobId: 7 }));
  assert.equal(route.query.datasetStatus, 'published'); assert.equal(route.query.datasetId, 101);
  assert.equal(route.query.expectedManifestHash, 'a'.repeat(64)); assert.equal(route.query.playerId, 4);
  assert.equal(route.query.asOfDateExclusive, '2024-01-05'); assert.equal(route.query.cardHalf, 'H2');
  assert.equal(route.query.cardMode, 'weightedPerGame'); assert.equal(Object.hasOwn(route.query, 'jobId'), false);
});

test('legacy management deep links retain published IDs and explicit job selection', () => {
  const annual = parseRoute('#/player-cards/annual?seasonEndYear=2023&jobId=9&publicationId=8&cardId=7');
  assert.equal(annual.path, paths.annualCards); assert.equal(annual.query.jobId, 9);
  assert.equal(annual.query.publicationId, 8); assert.equal(annual.query.cardId, 7);
  const historical = parseRoute('#/player-cards/historical?seasonEndYear=2024&datasetId=22&jobId=21');
  assert.equal(historical.path, paths.historicalCards); assert.equal(historical.query.datasetId, 22);
  assert.equal(historical.query.jobId, 21);
});

test('malformed archive pagination is bounded and cannot inject a production selection', () => {
  const query = parseRoute('#/player-cards/archive/daily?publicationPage=0&publicationPageSize=100000&stateId=-1&jobId=5&asOfDateExclusive=2024-02-31').query;
  assert.equal(query.publicationPage, 1); assert.equal(query.publicationPageSize, 25);
  assert.equal(query.stateId, null); assert.equal(query.asOfDateExclusive, '');
  assert.equal(Object.hasOwn(query, 'jobId'), false);
});

test('archive APIs use only published reads, cache season options, and expose all publication pages', async () => {
  const original = globalThis.fetch, calls = [], signal = new AbortController().signal;
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ seasons: [] }); };
  try {
    const api = createApi('http://localhost:5080');
    await api.playerCardArchiveOptions(signal); await api.playerCardArchiveOptions(signal);
    assert.equal(calls.length, 1);
    api.invalidatePlayerCardArchive(); await api.playerCardArchiveOptions(signal);
    assert.equal(calls.length, 2);
    await api.annualCardPublications({ seasonEndYear: 2023, page: 3, pageSize: 25 }, signal);
    await api.dailyCardPublications({ targetSeasonEndYear: 2024, asOfDateExclusive: '2024-01-05', page: 4, pageSize: 50 }, signal);
    assert.equal(calls[2].url.pathname, '/api/player-cards/annual-publications');
    assert.equal(calls[2].url.searchParams.get('page'), '3');
    assert.equal(calls[3].url.searchParams.get('asOfDateExclusive'), '2024-01-05');
    assert.equal(calls[3].url.searchParams.get('page'), '4');
    await api.annualCard(10001, signal, 7); await api.dailyCardState(20001, signal, 8);
    assert.equal(calls[4].url.searchParams.get('publicationId'), '7');
    assert.equal(calls[5].url.searchParams.get('publicationId'), '8');
    assert.ok(calls.every(call => !call.options.method && !call.options.body && call.options.signal === signal));
    assert.ok(calls.every(call => !/jobs|preview|production/.test(call.url.pathname)));
  } finally { globalThis.fetch = original; }
});
