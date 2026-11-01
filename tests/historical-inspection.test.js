import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { paths, parseRoute, routeHref } from '../src/routes.js';
import { historicalDatasetMatches, historicalDaysMatch, historicalDayMatches, historicalPlayersMatch,
  historicalPlayerDetailMatches, historicalPlayerRowMatches, historicalNumericReady, historicalInspectionHalf } from '../src/historicalInspection.js';
import { createHistoricalInspectionFixture } from './mock-historical-inspection.mjs';

const url = path => new URL(`http://fixture/api/player-cards/historical-datasets${path}`);
const fixture = (scenario = 'historical-inspection-ready') => {
  const value = createHistoricalInspectionFixture(); value.reset({ scenario }); return value;
};
const read = (value, path) => value.handle('GET', url(path));
const bundle = (value, id = 831, date = '2025-10-22', player = 5001) => ({ dataset: read(value, `/${id}`).body,
  days: read(value, `/${id}/days`).body, day: read(value, `/${id}/days/${date}`).body,
  players: read(value, `/${id}/days/${date}/players`).body, detail: read(value, `/${id}/days/${date}/players/${player}`).body });

test('inspection deep link pins dataset, manifest, cutoff, player and independent list pages', () => {
  const selected = { seasonEndYear: '2026', datasetId: 801, datasetStatus: 'published', datasetPage: 2, datasetPageSize: 25,
    expectedManifestHash: 'a'.repeat(64), asOfDateExclusive: '2025-10-23', dayPage: 2, dayPageSize: 50,
    playerId: 5031, playerFilterId: 5031, playerPage: 3, playerPageSize: 100, cardHalf: 'H2', cardMode: 'weightedPerGame',
    referencePage: 2, page: 4, jobId: 1001, jobPage: 2 };
  const result = parseRoute(routeHref(paths.historicalCards, selected)).query;
  for (const [key, value] of Object.entries(selected)) assert.equal(result[key], value);
  const malformed = parseRoute('#/player-cards/historical?datasetId=-1&datasetStatus=ready&datasetPage=0&dayPage=99999999&playerPageSize=1&expectedManifestHash=WRONG&asOfDateExclusive=2026-02-29&playerFilterId=no&cardHalf=H3&cardMode=per36').query;
  assert.equal(malformed.datasetId, null); assert.equal(malformed.datasetStatus, ''); assert.equal(malformed.datasetPage, 1);
  assert.equal(malformed.dayPage, 1); assert.equal(malformed.playerPageSize, 25); assert.equal(malformed.expectedManifestHash, '');
  assert.equal(malformed.asOfDateExclusive, ''); assert.equal(malformed.playerFilterId, null); assert.equal(malformed.cardHalf, 'H1'); assert.equal(malformed.cardMode, 'perGame');
  assert.equal(Object.hasOwn(parseRoute('#/player-cards/daily?datasetId=831').query, 'datasetId'), false);
});

test('inspection API issues six abortable GETs with exact ID paths and whitelisted filters', async () => {
  const previous = globalThis.fetch, calls = [], signal = new AbortController().signal;
  globalThis.fetch = async (target, request) => { calls.push({ url: new URL(target), request }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080/');
    await api.historicalDatasets({ seasonEndYear: 2026, status: 'published', page: 2, pageSize: 25, latest: true, idempotencyKey: 'never-get' }, signal);
    await api.historicalDataset(801, signal);
    await api.historicalDatasetDays(801, { page: 2, pageSize: 50, playerId: 5031 }, signal);
    await api.historicalDatasetDay(801, '2025-10-23', signal);
    await api.historicalDayPlayers(801, '2025-10-23', { page: 3, pageSize: 100, playerId: 5031, scopeNo: 2 }, signal);
    await api.historicalPlayerDay(801, '2025-10-23', 5031, { expectedManifestHash: 'a'.repeat(64), sourceId: 999, latest: true }, signal);
    assert.ok(calls.every(call => !call.request.method && !call.request.body && call.request.signal === signal));
    assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { seasonEndYear: '2026', status: 'published', page: '2', pageSize: '25' });
    assert.equal(calls[1].url.pathname, '/api/player-cards/historical-datasets/801');
    assert.deepEqual(Object.fromEntries(calls[2].url.searchParams), { page: '2', pageSize: '50' });
    assert.equal(calls[3].url.pathname, '/api/player-cards/historical-datasets/801/days/2025-10-23');
    assert.deepEqual(Object.fromEntries(calls[4].url.searchParams), { page: '3', pageSize: '100', playerId: '5031' });
    assert.equal(calls[5].url.pathname, '/api/player-cards/historical-datasets/801/days/2025-10-23/players/5031');
    assert.deepEqual(Object.fromEntries(calls[5].url.searchParams), { expectedManifestHash: 'a'.repeat(64) });
  } finally { globalThis.fetch = previous; }
});

test('stored dataset, calendar and player lists paginate independently without writing any data', () => {
  const value = fixture(), before = value.snapshot();
  const sets = read(value, '?seasonEndYear=2026&page=1&pageSize=25').body;
  const moreSets = read(value, '?seasonEndYear=2026&page=2&pageSize=25').body;
  assert.equal(sets.total, 31); assert.equal(sets.items.length, 25); assert.equal(moreSets.items.length, 6);
  assert.equal(sets.items.some(row => row.datasetId === 801), false); assert.equal(moreSets.items.at(-1).datasetId, 801);
  const { dataset, days, day, players } = bundle(value);
  assert.equal(historicalDatasetMatches(dataset, 831), true); assert.equal(historicalDaysMatch(days, dataset), true);
  assert.equal(historicalDayMatches(day, dataset, '2025-10-22'), true); assert.equal(historicalPlayersMatch(players, dataset, '2025-10-22'), true);
  assert.equal(days.days.total, 36); assert.equal(days.days.items.length, 25);
  const moreDays = read(value, '/831/days?page=2&pageSize=25').body;
  assert.equal(moreDays.days.items.length, 11); assert.equal(moreDays.days.items.at(-1).asOfDateExclusive, '2025-11-26');
  assert.equal(players.players.total, 31); assert.equal(players.players.items.length, 25);
  assert.equal(read(value, '/831/days/2025-10-22/players?page=2&pageSize=25').body.players.items.length, 6);
  const filtered = read(value, '/831/days/2025-10-22/players?playerId=5031').body;
  assert.equal(filtered.players.total, 1); assert.equal(filtered.players.items[0].playerId, 5031);
  assert.deepEqual(value.snapshot(), before); assert.deepEqual(before, { sources: 0, datasets: 0, jobs: 0, playerDays: 0 });
});

test('older published version remains readable with its own source, annual reference and stored numbers', () => {
  const value = fixture(), older = bundle(value, 801), newer = bundle(value, 831);
  assert.equal(historicalPlayerDetailMatches(older.detail, older.dataset, '2025-10-22', 5001), true);
  assert.equal(historicalPlayerDetailMatches(newer.detail, newer.dataset, '2025-10-22', 5001), true);
  assert.equal(older.dataset.referencePublicationId, 2601); assert.equal(newer.dataset.referencePublicationId, 2631);
  assert.notEqual(older.dataset.sourceHash, newer.dataset.sourceHash); assert.notEqual(older.dataset.manifestHash, newer.dataset.manifestHash);
  assert.equal(historicalInspectionHalf(older.detail.value.windows[5], 'H1').metrics.pts.perGame, 20);
  assert.equal(historicalInspectionHalf(newer.detail.value.windows[5], 'H1').metrics.pts.perGame, 23);
  assert.equal(historicalPlayerDetailMatches(newer.detail, older.dataset, '2025-10-22', 5001), false);
});

test('pinned manifest mismatch blocks metadata/numeric readiness and detail API returns conflict', () => {
  const value = fixture(), { dataset, detail } = bundle(value);
  assert.equal(historicalNumericReady(dataset, dataset.manifestHash), true);
  assert.equal(historicalDatasetMatches(dataset, 831, 'f'.repeat(64)), false);
  assert.equal(historicalNumericReady(dataset, 'f'.repeat(64)), false);
  assert.equal(read(value, `/831/days/2025-10-22/players/5001?expectedManifestHash=${'f'.repeat(64)}`).status, 409);
  assert.equal(read(value, `/831/days/2025-10-22/players/5001?expectedManifestHash=${dataset.manifestHash}`).status, 200);
  assert.equal(historicalPlayerDetailMatches(detail, dataset, '2025-10-22', 5001), true);
});

test('numeric response must match frozen profile, annual reference, source, contract and publication identity', () => {
  const value = fixture(), { dataset, detail } = bundle(value);
  for (const field of ['datasetHash', 'manifestHash', 'sourceHash', 'referenceManifestHash', 'profileHash']) {
    const wrong = structuredClone(detail); wrong.dataset[field] = 'f'.repeat(64);
    assert.equal(historicalPlayerDetailMatches(wrong, dataset, '2025-10-22', 5001), false, field);
  }
  for (const field of ['profileId', 'referencePublicationId', 'sourceId', 'snapshotId', 'publicationJobId']) {
    const wrong = structuredClone(detail); wrong.dataset[field]++;
    assert.equal(historicalPlayerDetailMatches(wrong, dataset, '2025-10-22', 5001), false, field);
  }
  for (const field of ['calculatorVersion', 'numericContractVersion', 'contractVersion', 'profileVersion']) {
    const wrong = structuredClone(detail); wrong.dataset[field] += '-other';
    assert.equal(historicalPlayerDetailMatches(wrong, dataset, '2025-10-22', 5001), false, field);
  }
  assert.equal(historicalPlayerDetailMatches({ ...detail, readContractVersion: 'historical-model-read-v2' }, dataset, '2025-10-22', 5001), false);
});

test('day and numeric detail cannot cross dataset, calendar cutoff or selected player identity', () => {
  const value = fixture(), { dataset, days, day, players, detail } = bundle(value);
  assert.equal(historicalDaysMatch({ ...days, datasetId: 801 }, dataset), false);
  assert.equal(historicalDaysMatch({ ...days, datasetHash: 'f'.repeat(64) }, dataset), false);
  assert.equal(historicalDayMatches(day, dataset, '2025-10-23'), false);
  assert.equal(historicalPlayersMatch(players, dataset, '2025-10-23'), false);
  assert.equal(historicalPlayerDetailMatches(detail, dataset, '2025-10-23', 5001), false);
  assert.equal(historicalPlayerDetailMatches(detail, dataset, '2025-10-22', 5002), false);
  const wrong = structuredClone(detail); wrong.value.windows[5].latestObservedDate = '2025-10-22';
  assert.equal(historicalPlayerDetailMatches(wrong, dataset, '2025-10-22', 5001), false);
  assert.equal(read(value, '/831/days/2025-10-01').status, 404);
});

test('four windows retain 5/10/20 half-lives, independent roster bases and both half representations', () => {
  const value = fixture(), { dataset, detail } = bundle(value);
  assert.deepEqual(Object.keys(detail.value.windows), ['0', '5', '10', '20']);
  assert.equal(detail.value.windows[0].halfLife, null); assert.equal(detail.value.windows[0].playedGameIds, null);
  for (const size of [5, 10, 20]) {
    const current = detail.value.windows[size]; assert.equal(current.halfLife, size);
    assert.equal(current.rosterGameIds.length, current.gamesObserved); assert.equal(current.playedGameIds.length, current.gamesPlayed);
    const wrong = structuredClone(detail); wrong.value.windows[size].halfLife = size + 1;
    assert.equal(historicalPlayerDetailMatches(wrong, dataset, '2025-10-22', 5001), false);
  }
  const encoded = structuredClone(detail);
  for (const current of Object.values(encoded.value.windows)) current.halves = { 0: current.halves.H1, 1: current.halves.H2 };
  assert.equal(historicalPlayerDetailMatches(encoded, dataset, '2025-10-22', 5001), true);
  assert.equal(historicalInspectionHalf(encoded.value.windows[5], 'H2').metrics.pts.perGame, 28);
  assert.equal(historicalInspectionHalf(encoded.value.windows[5], 'H3'), null);
  const swapped = structuredClone(detail); swapped.value.windows[5].halves.H1.scope = 1;
  assert.equal(historicalPlayerDetailMatches(swapped, dataset, '2025-10-22', 5001), false);
  delete encoded.value.windows[20].halves[1]; assert.equal(historicalPlayerDetailMatches(encoded, dataset, '2025-10-22', 5001), false);
});

test('missing annual, empty current season and missing values remain distinct from zero production', () => {
  const value = fixture(), normal = bundle(value), missing = bundle(value, 831, '2025-10-22', 5029), empty = bundle(value, 831, '2025-10-22', 5030), noHistory = bundle(value, 831, '2025-10-22', 5031);
  for (const selected of [missing, empty, noHistory]) assert.equal(historicalPlayerDetailMatches(selected.detail, selected.dataset, '2025-10-22', selected.detail.value.playerId), true);
  assert.equal(normal.detail.value.windows[5].halves.H1.metrics.ftm.total, 0);
  assert.equal(normal.detail.value.windows[5].halves.H1.metrics.pf.total, null);
  assert.equal(normal.detail.value.windows[5].halves.H1.shooting.ft.smoothedValue, 0.8);
  assert.equal(normal.detail.value.windows[5].halves.H1.shooting.ft.annualOnly, true);
  assert.equal(normal.detail.value.windows[5].halves.H1.shooting.ft.priorAttempts, 20);
  assert.equal(missing.detail.value.annualCardId, null); assert.equal(missing.detail.value.referenceStatus, 'annual_reference_missing');
  assert.equal(missing.detail.value.windows[5].halves.H1.shooting.fg3.smoothedValue, null);
  assert.equal(missing.detail.value.windows[5].halves.H1.shooting.fg3.missingReason, 'annual_reference_unavailable');
  assert.equal(empty.detail.value.status, 'empty_current_season'); assert.equal(empty.detail.value.windows[5].gamesPlayed, 0);
  assert.equal(empty.detail.value.windows[5].halves.H1.metrics.pts.total, null);
  assert.equal(noHistory.detail.value.status, 'no_usable_history'); assert.equal(noHistory.detail.value.referenceSeasonEndYear, null);
  assert.equal(Object.hasOwn(noHistory.detail, 'annualReference'), false);
});

test('building set exposes frozen pending calendar and metadata while numeric read stays closed', () => {
  const value = fixture('historical-inspection-building'), { dataset, days } = bundle(value);
  assert.equal(historicalDatasetMatches(dataset, 831), true); assert.equal(historicalNumericReady(dataset), false);
  assert.equal(historicalDaysMatch(days, dataset), true); assert.equal(days.days.items[0].status, 'ready');
  const failed = days.days.items[1], pending = days.days.items[2];
  assert.equal(failed.status, 'failed'); assert.equal(failed.expectedPlayerCount, null); assert.ok(failed.errorCode);
  assert.equal(pending.status, 'pending'); assert.equal(pending.expectedPlayerCount, null); assert.equal(pending.storedPlayerCount, 0);
  assert.equal(read(value, '/831/days/2025-10-24/players').body.players.total, 0);
  assert.equal(read(value, '/831/days/2025-10-22/players/5001').status, 409);
  assert.equal(read(value, '/801/days/2025-10-22/players/5001').status, 200);
});

test('read fixture reports not-found/errors and delayed old selection without producing state', () => {
  const value = fixture('historical-inspection-delayed'), before = value.snapshot();
  assert.equal(read(value, '/801').delayMs, 1100); assert.equal(read(value, '/831').delayMs, undefined);
  assert.equal(read(value, '/831/days/2025-10-22/players/5001').delayMs, 1100);
  assert.equal(read(value, '/831/days/2025-10-23/players/5002').delayMs, undefined);
  assert.equal(read(value, '/999999').status, 404); assert.equal(read(value, '/831/days/2025-10-22/players/999999').status, 404);
  assert.equal(value.handle('POST', url('/831')).status, 405); assert.deepEqual(value.snapshot(), before);
  value.reset({ scenario: 'historical-inspection-error' }); assert.equal(read(value, '').status, 503);
  value.reset({ scenario: 'historical-production-ready' }); assert.equal(read(value, '').body.total, 0);
});

test('mismatched fixture metadata and numeric provenance are rejected rather than replaced with latest values', () => {
  const value = fixture('historical-inspection-mismatched-dataset');
  assert.equal(historicalDatasetMatches(read(value, '/831').body, 831), false);
  value.reset({ scenario: 'historical-inspection-mismatched-detail' }); const { dataset, detail } = bundle(value);
  assert.equal(historicalDatasetMatches(dataset, 831), true); assert.equal(historicalPlayerDetailMatches(detail, dataset, '2025-10-22', 5001), false);
});

test('full exclusion keeps v2 player exclusion counts unknown after an excluded past game while legacy remains exact', () => {
  const value = fixture('historical-inspection-full-exclusion');
  const current = bundle(value, 831, '2025-10-24'), older = bundle(value, 801, '2025-10-24');
  assert.equal(current.dataset.contractVersion, 'historical-player-day-v2');
  assert.equal(historicalDaysMatch(current.days, current.dataset), true);
  assert.equal(historicalPlayersMatch(current.players, current.dataset, '2025-10-24'), true);
  assert.equal(historicalPlayerDetailMatches(current.detail, current.dataset, '2025-10-24', 5001), true);
  assert.equal(current.players.players.items[0].excludedPlayerGames, null);
  assert.equal(current.detail.value.excludedPlayerGames, null);
  assert.equal(current.detail.value.coverageStatus, 'review_games_excluded');
  assert.equal(current.players.players.total, 30);
  assert.equal(read(value, '/831/days/2025-10-24/players?playerId=5031').body.players.total, 0);
  assert.equal(older.dataset.contractVersion, 'historical-player-day-v1');
  assert.equal(older.detail.value.excludedPlayerGames, 0);
  assert.equal(historicalPlayerDetailMatches(older.detail, older.dataset, '2025-10-24', 5001), true);
  assert.equal(read(value, '/801/days/2025-10-24/players/5031').body.value.excludedPlayerGames, 1);
});

test('v2 count masks reject invented zero, missing fields and null on legacy or complete history', () => {
  const value = fixture('historical-inspection-full-exclusion'), current = bundle(value, 831, '2025-10-24');
  const row = current.players.players.items[0];
  assert.equal(historicalPlayerRowMatches(row, current.dataset), true);
  for (const excludedPlayerGames of [0, 1, undefined, -1]) {
    const wrong = structuredClone(current.detail); wrong.value.excludedPlayerGames = excludedPlayerGames;
    assert.equal(historicalPlayerDetailMatches(wrong, current.dataset, '2025-10-24', 5001), false);
    assert.equal(historicalPlayerRowMatches({ ...row, excludedPlayerGames }, current.dataset), false);
  }
  const old = bundle(value, 801, '2025-10-24'); old.detail.value.excludedPlayerGames = null;
  assert.equal(historicalPlayerDetailMatches(old.detail, old.dataset, '2025-10-24', 5001), false);
  const before = bundle(value, 831, '2025-10-22');
  assert.equal(historicalPlayerRowMatches({ ...before.players.players.items[0], excludedPlayerGames: null }, before.dataset), false);
});

test('excluded game on the selected or a future day cannot mark an earlier player prefix unknown', () => {
  const value = fixture('historical-inspection-full-exclusion');
  for (const date of ['2025-10-22', '2025-10-23']) {
    const before = bundle(value, 831, date);
    assert.equal(before.detail.value.excludedPlayerGames, 0);
    assert.equal(before.detail.value.coverageStatus, 'complete');
    assert.equal(historicalPlayerDetailMatches(before.detail, before.dataset, date, 5001), true);
    assert.equal(before.detail.value.issues.some(issue => issue.code === 'full_review_games_excluded'), false);
  }
  assert.equal(read(value, '/831/days/2025-10-23').body.excludedGameCount, 1);
  assert.equal(bundle(value, 831, '2025-10-24').detail.value.issues.some(issue => issue.code === 'full_review_games_excluded'), true);
});
