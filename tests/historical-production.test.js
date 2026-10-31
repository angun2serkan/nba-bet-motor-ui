import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../src/api.js';
import { paths, parseRoute, routeHref } from '../src/routes.js';
import { historicalSelectionKey } from '../src/historicalCards.js';
import { HISTORICAL_INTENT_STORAGE_KEY, historicalJobActive, historicalJobCanCancel, historicalJobCanRetry,
  historicalJobStatusLabel, historicalProgress, historicalProductionRequest, createHistoricalIntent,
  validateHistoricalIntent, historicalIntentMatchesJob, readHistoricalIntent, writeHistoricalIntent,
  createHistoricalCommandCoordinator } from '../src/historicalProduction.js';
import { createHistoricalCardsFixture } from './mock-historical-cards.mjs';

const url = path => new URL(`http://fixture/api/player-cards/${path}`);
const scope = { seasonEndYear: 2026, referencePublicationId: 2631, fromDate: '2025-10-22', toDate: '2025-10-24' };
const body = { ...scope, expectedSourceHash: '6'.repeat(64), idempotencyKey: 'capture-one' };
const preview = { scope, status: 'ready', canCapture: true, existingSourceId: null, inputHash: '6'.repeat(64) };
const selectionKey = historicalSelectionKey(scope);
const intent = (kind = 'start', options = {}) => createHistoricalIntent(kind, { preview, selectionKey,
  idempotencyKey: 'capture-one', createdAt: '2026-10-31T12:00:00Z', ...options });
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
function fixtureApi(fixture, calls = []) {
  const call = async (path, value) => {
    calls.push({ path, value });
    const result = fixture.handle('POST', url(path), value);
    if (result.status >= 400) throw new ApiError(result.body.detail, result.status);
    return result.body;
  };
  return { startHistoricalCards: value => call('historical-jobs', value), refreshHistoricalSource: value => call('historical-jobs/refresh-source', value),
    retryHistoricalCards: (id, key) => call(`historical-jobs/${id}/retry`, { idempotencyKey: key }),
    cancelHistoricalCards: id => call(`historical-jobs/${id}/cancel`) };
}

test('historical job deep links keep independent selection, history filters and all three page contexts', () => {
  const query = parseRoute(routeHref(paths.historicalCards, { ...scope, referencePage: 2, page: 3, pageSize: 50,
    jobId: 1001, jobPage: 4, jobPageSize: 100, jobStatus: 'capturing' })).query;
  assert.equal(query.jobId, 1001); assert.equal(query.jobPage, 4); assert.equal(query.jobPageSize, 100);
  assert.equal(query.jobStatus, 'capturing'); assert.equal(query.referencePage, 2); assert.equal(query.page, 3);
  const invalid = parseRoute('#/player-cards/historical?jobId=9007199254740992&jobPage=-2&jobPageSize=200&jobStatus=published').query;
  assert.equal(invalid.jobId, null); assert.equal(invalid.jobPage, 1); assert.equal(invalid.jobPageSize, 25); assert.equal(invalid.jobStatus, '');
  assert.equal(Object.hasOwn(parseRoute('#/player-cards/annual?jobPage=3').query, 'jobPage'), false);
});

test('historical management API uses abortable filtered GETs and explicit whitelisted POST bodies', async () => {
  const previous = globalThis.fetch, calls = [], signal = new AbortController().signal;
  globalThis.fetch = async (target, request) => { calls.push({ url: new URL(target), request }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080/');
    await api.historicalCardJobs({ seasonEndYear: 2026, datasetId: 801, status: 'running', page: 2, pageSize: 25,
      jobId: 99, idempotencyKey: 'never-get' }, signal);
    await api.historicalCardJob(1001, signal);
    await api.startHistoricalCards({ ...scope, sourceId: 701, idempotencyKey: 'frozen-one', expectedSourceHash: 'never-send', page: 3 });
    await api.refreshHistoricalSource({ ...body, sourceId: 701, jobPage: 2 });
    await api.cancelHistoricalCards(1001);
    await api.retryHistoricalCards(1001, 'retry-one');
    assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { seasonEndYear: '2026', datasetId: '801', status: 'running', page: '2', pageSize: '25' });
    assert.equal(calls[1].url.pathname, '/api/player-cards/historical-jobs/1001');
    assert.ok(calls.slice(0, 2).every(call => !call.request.method && !call.request.body && call.request.signal === signal));
    assert.ok(calls.slice(2).every(call => call.request.method === 'POST'));
    assert.deepEqual(JSON.parse(calls[2].request.body), { ...scope, sourceId: 701, idempotencyKey: 'frozen-one' });
    assert.deepEqual(JSON.parse(calls[3].request.body), body);
    assert.equal(calls[4].url.pathname, '/api/player-cards/historical-jobs/1001/cancel'); assert.equal(calls[4].request.body, undefined);
    assert.deepEqual(JSON.parse(calls[5].request.body), { idempotencyKey: 'retry-one' });
  } finally { globalThis.fetch = previous; }
});

test('prepared keeps polling until atomic publication and cancel/retry permissions respect lifecycle', () => {
  for (const status of ['queued', 'capturing', 'running', 'cancel_requested', 'prepared']) assert.equal(historicalJobActive({ status }), true);
  for (const status of ['succeeded', 'failed', 'interrupted', 'cancelled', 'partial', 'unknown']) assert.equal(historicalJobActive({ status }), false);
  for (const status of ['queued', 'capturing', 'running']) assert.equal(historicalJobCanCancel({ status }), true);
  for (const status of ['cancel_requested', 'prepared', 'succeeded']) assert.equal(historicalJobCanCancel({ status }), false);
  for (const status of ['failed', 'partial', 'cancelled', 'interrupted']) assert.equal(historicalJobCanRetry({ status }), true);
  assert.equal(historicalJobCanRetry({ status: 'succeeded' }), false);
  assert.match(historicalJobStatusLabel('prepared'), /yayın bekleniyor/); assert.equal(historicalJobStatusLabel('succeeded'), 'Başarılı');
  assert.equal(historicalJobStatusLabel('published'), 'Yayımlandı');
});

test('progress retains unknown counters, explicit zero and completed-day proportions separately', () => {
  assert.deepEqual(historicalProgress({}), { days: { ready: null, expected: null, percent: null }, players: { ready: null, expected: null, percent: null } });
  const progress = historicalProgress({ readyDayCount: 1, expectedDayCount: 4, readyPlayerDayCount: 580, expectedPlayerDayCount: 1740 });
  assert.equal(progress.days.percent, 25); assert.equal(progress.players.ready, 580); assert.ok(Math.abs(progress.players.percent - 100 / 3) < 1e-10);
  assert.deepEqual(historicalProgress({ readyDayCount: 0, expectedDayCount: 0 }).days, { ready: 0, expected: 0, percent: null });
  assert.equal(historicalProgress({ readyDayCount: 8, expectedDayCount: 3 }).days.percent, 100);
});

test('first production captures exact preview hash while existing sealed source starts frozen', () => {
  assert.deepEqual(historicalProductionRequest(preview, selectionKey, 'start', 'capture-one'), { kind: 'refresh', body });
  const existing = { ...preview, existingSourceId: 701 };
  assert.deepEqual(historicalProductionRequest(existing, selectionKey, 'start', 'frozen-one'), { kind: 'start', body: { ...scope, sourceId: 701, idempotencyKey: 'frozen-one' } });
  assert.deepEqual(historicalProductionRequest(existing, selectionKey, 'refresh', 'capture-one'), { kind: 'refresh', body });
  for (const patch of [{ canCapture: false }, { status: 'waiting_source' }, { inputHash: null }])
    assert.throws(() => historicalProductionRequest({ ...preview, ...patch }, selectionKey, 'start', 'x'));
  assert.throws(() => historicalProductionRequest(preview, historicalSelectionKey({ ...scope, toDate: '2025-10-25' }), 'start', 'x'));
});

test('GET history and job browsing remain read-only and paginated including off-page jobs', () => {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-10-31T12:00:00Z') });
  fixture.reset({ scenario: 'historical-production-history' }); const before = fixture.snapshot();
  const first = fixture.handle('GET', url('historical-jobs?seasonEndYear=2026&page=1&pageSize=25')).body;
  const second = fixture.handle('GET', url('historical-jobs?seasonEndYear=2026&page=2&pageSize=25')).body;
  assert.equal(first.total, 31); assert.equal(first.items.length, 25); assert.equal(second.items.length, 6);
  assert.equal(first.items.some(row => row.jobId === 1001), false);
  assert.equal(fixture.handle('GET', url('historical-jobs/1001')).body.status, 'interrupted');
  const filtered = fixture.handle('GET', url('historical-jobs?seasonEndYear=2026&status=failed')).body;
  assert.ok(filtered.total > 0); assert.ok(filtered.items.every(row => row.status === 'failed'));
  assert.equal(fixture.handle('GET', url('historical-jobs?seasonEndYear=2025')).body.total, 0);
  assert.deepEqual(fixture.snapshot(), before);
});

test('capture queues nullable dependencies then calculates, prepares and publishes without premature success', () => {
  let now = Date.parse('2026-10-31T12:00:00Z'); const fixture = createHistoricalCardsFixture({ now: () => now });
  fixture.reset({ scenario: 'historical-production-ready' });
  const initial = fixture.handle('POST', url('historical-jobs/refresh-source'), body);
  assert.equal(initial.status, 202); assert.equal(initial.body.status, 'queued');
  for (const field of ['sourceId', 'datasetId', 'expectedDayCount', 'expectedPlayerDayCount', 'readyDayCount', 'readyPlayerDayCount']) assert.equal(initial.body[field], null);
  const read = () => fixture.handle('GET', url(`historical-jobs/${initial.body.jobId}`)).body;
  now += 1500; assert.equal(read().status, 'capturing'); assert.equal(read().sourceId, null);
  now += 1500; assert.equal(read().status, 'running'); assert.equal(read().readyDayCount, 1);
  now += 3000; assert.equal(read().status, 'prepared'); assert.equal(read().manifestHash, null);
  now += 1500; assert.equal(read().status, 'succeeded'); assert.equal(read().datasetStatus, 'published'); assert.equal(read().manifestHash.length, 64);
  assert.equal(fixture.snapshot().jobs, 1);
});

test('same-key capture replay resolves accepted lost response and rejects changed scope', () => {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-10-31T12:00:00Z') });
  fixture.reset({ scenario: 'historical-production-ambiguous' });
  assert.equal(fixture.handle('POST', url('historical-jobs/refresh-source'), body).status, 502);
  const replay = fixture.handle('POST', url('historical-jobs/refresh-source'), body);
  assert.equal(replay.status, 202); assert.equal(replay.body.jobId, 1001);
  assert.equal(fixture.handle('POST', url('historical-jobs/refresh-source'), { ...body, toDate: '2025-10-25' }).status, 409);
  assert.equal(fixture.snapshot().jobs, 1);
});

test('running cancellation waits for terminal status and retry preserves frozen scope and ready work', () => {
  let now = Date.parse('2026-10-31T12:00:00Z'); const fixture = createHistoricalCardsFixture({ now: () => now });
  fixture.reset({ scenario: 'historical-production-retry' });
  const parent = fixture.handle('GET', url('historical-jobs/1001')).body;
  const child = fixture.handle('POST', url('historical-jobs/1001/retry'), { idempotencyKey: 'child-one' }).body;
  assert.equal(child.parentJobId, parent.jobId); assert.equal(child.readyDayCount, 1); assert.equal(child.readyPlayerDayCount, 580);
  for (const field of ['sourceId', 'datasetId', 'profileId', 'referencePublicationId', 'fromDate', 'toDate']) assert.equal(child[field], parent[field]);
  assert.equal(fixture.handle('POST', url('historical-jobs/1001/retry'), { idempotencyKey: 'child-one' }).body.jobId, child.jobId);
  now += 3000;
  const cancel = fixture.handle('POST', url(`historical-jobs/${child.jobId}/cancel`));
  assert.equal(cancel.body.status, 'cancel_requested');
  now += 600; assert.equal(fixture.handle('GET', url(`historical-jobs/${child.jobId}`)).body.status, 'cancelled');
  assert.equal(fixture.handle('GET', url('historical-jobs/1001')).body.status, 'interrupted');
  assert.equal(fixture.handle('POST', url('historical-jobs/1001/retry'), { idempotencyKey: 'another-child' }).status, 409);
});

test('definite queue conflict and unavailable worker leave synthetic production untouched', () => {
  const fixture = createHistoricalCardsFixture();
  for (const [scenario, status] of [['historical-production-conflict', 409], ['historical-production-unavailable', 503]]) {
    fixture.reset({ scenario }); const before = fixture.snapshot();
    assert.equal(fixture.handle('POST', url('historical-jobs/refresh-source'), body).status, status);
    assert.deepEqual(fixture.snapshot(), before);
  }
});

test('persisted request is validated, sanitized and reloaded with identical key instead of new mutation', () => {
  const store = storage(), value = intent();
  writeHistoricalIntent(store, { ...value, ignored: 'not persisted', body: { ...value.body, jobPage: 99 } });
  assert.deepEqual(readHistoricalIntent(store), value);
  const calls = [], controller = createHistoricalCommandCoordinator({ api: fixtureApi(createHistoricalCardsFixture(), calls), storage: store });
  assert.deepEqual(controller.snapshot().pendingIntent, value); assert.equal(calls.length, 0);
  for (const invalid of [{ ...value, version: 9 }, { ...value, body: { ...value.body, expectedSourceHash: 'wrong' } }, { ...value, body: { ...value.body, fromDate: '2026-02-29' } }]) assert.equal(validateHistoricalIntent(invalid), null);
  store.setItem(HISTORICAL_INTENT_STORAGE_KEY, '{invalid');
  assert.throws(() => readHistoricalIntent(store));
  const corrupt = createHistoricalCommandCoordinator({ api: fixtureApi(createHistoricalCardsFixture(), calls), storage: store });
  assert.ok(corrupt.snapshot().storageError); assert.equal(calls.length, 0);
});

test('ambiguous POST remains pending through reload and explicit same-request replay creates one job', async () => {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-10-31T12:00:00Z') });
  fixture.reset({ scenario: 'historical-production-ambiguous' });
  const store = storage(), calls = [], api = fixtureApi(fixture, calls), first = createHistoricalCommandCoordinator({ api, storage: store });
  assert.equal(await first.send(intent()), null); assert.equal(calls.length, 1); assert.ok(first.snapshot().pendingIntent);
  assert.equal(await first.send(intent('start', { idempotencyKey: 'new-key' })), null); assert.equal(calls.length, 1);
  const reloaded = createHistoricalCommandCoordinator({ api, storage: store });
  assert.equal(calls.length, 1); assert.deepEqual(reloaded.snapshot().pendingIntent.body, body);
  const accepted = await reloaded.resend();
  assert.equal(accepted.jobId, 1001); assert.equal(calls.length, 2); assert.deepEqual(calls[0], calls[1]);
  assert.equal(reloaded.snapshot().pendingIntent, null); assert.equal(readHistoricalIntent(store), null); assert.equal(fixture.snapshot().jobs, 1);
});

test('matching GET reconciles accepted intent without POST and different key or frozen dependencies cannot settle it', async () => {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-10-31T12:00:00Z') });
  fixture.reset({ scenario: 'historical-production-ambiguous' });
  const store = storage(), calls = [], controller = createHistoricalCommandCoordinator({ api: fixtureApi(fixture, calls), storage: store });
  await controller.send(intent()); const job = fixture.handle('GET', url('historical-jobs/1001')).body;
  assert.equal(controller.reconcile([{ ...job, idempotencyKey: 'other-key' }]), null);
  assert.equal(controller.reconcile([{ ...job, expectedSourceHash: '7'.repeat(64) }]), null);
  assert.equal(controller.reconcile([job]).jobId, 1001); assert.equal(calls.length, 1); assert.equal(controller.snapshot().pendingIntent, null);
});

test('storage failure blocks sending and mismatched successful response remains ambiguous', async () => {
  let posts = 0;
  const denied = { getItem: () => null, setItem: () => { throw new Error('denied'); }, removeItem: () => {} };
  const noSend = createHistoricalCommandCoordinator({ storage: denied, api: { refreshHistoricalSource: async () => { posts++; } } });
  await noSend.send(intent()); assert.equal(posts, 0); assert.ok(noSend.snapshot().storageError);
  const controller = createHistoricalCommandCoordinator({ storage: storage(), api: { refreshHistoricalSource: async () => ({ jobId: 99, status: 'queued', ...scope, idempotencyKey: 'wrong' }) } });
  await controller.send(intent()); assert.ok(controller.snapshot().pendingIntent); assert.match(controller.snapshot().actionError, /eşleşmiyor/);
});

test('retry intent matches exact child lineage and rejects current-form source substitutions', () => {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-10-31T12:00:00Z') }); fixture.reset({ scenario: 'historical-production-retry' });
  const parent = fixture.handle('GET', url('historical-jobs/1001')).body;
  const request = intent('retry', { job: parent, idempotencyKey: 'retry-one' });
  const child = fixture.handle('POST', url('historical-jobs/1001/retry'), request.body).body;
  assert.equal(historicalIntentMatchesJob(request, child), true);
  for (const patch of [{ parentJobId: 999 }, { profileId: 999 }, { sourceId: 999 }, { datasetId: 999 }, { referencePublicationId: 2601 }]) assert.equal(historicalIntentMatchesJob(request, { ...child, ...patch }), false);
});

test('definite 409 clears pending request but 503 and network failure retain exact request', async () => {
  for (const status of [409, 503, 0]) {
    const controller = createHistoricalCommandCoordinator({ storage: storage(), api: { refreshHistoricalSource: async () => { throw new ApiError('rejected', status); } } });
    await controller.send(intent()); assert.equal(Boolean(controller.snapshot().pendingIntent), status !== 409);
  }
});

test('overlapping send, resend and GET reconciliation cannot replace an in-flight mutation', async () => {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-10-31T12:00:00Z') });
  fixture.reset({ scenario: 'historical-production-ready' });
  const accepted = fixture.handle('POST', url('historical-jobs/refresh-source'), body).body;
  let resolve, calls = 0;
  const response = new Promise(done => { resolve = done; });
  const controller = createHistoricalCommandCoordinator({ storage: storage(), api: { refreshHistoricalSource: async () => { calls++; return await response; } } });
  const first = controller.send(intent());
  assert.equal(calls, 1); assert.equal(controller.snapshot().action, 'refresh');
  assert.equal(await controller.send(intent('start', { idempotencyKey: 'different-key' })), null);
  assert.equal(await controller.resend(), null); assert.equal(controller.reconcile([accepted]), null);
  assert.equal(calls, 1); assert.deepEqual(controller.snapshot().pendingIntent.body, body);
  resolve(accepted); assert.equal((await first).jobId, 1001);
  assert.equal(controller.snapshot().pendingIntent, null); assert.equal(controller.snapshot().action, '');
});

test('late response from unmounted coordinator cannot delete a newer persisted intent', async () => {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-10-31T12:00:00Z') }); fixture.reset({ scenario: 'historical-production-ready' });
  const jobA = fixture.handle('POST', url('historical-jobs/refresh-source'), body).body;
  const store = storage(); let resolveA, resolveB, sends = 0;
  const responseA = new Promise(done => { resolveA = done; }), responseB = new Promise(done => { resolveB = done; });
  const api = { refreshHistoricalSource: async value => { sends++; return await (value.idempotencyKey === 'capture-one' ? responseA : responseB); } };
  const old = createHistoricalCommandCoordinator({ api, storage: store }), pendingA = old.send(intent());
  const remounted = createHistoricalCommandCoordinator({ api, storage: store });
  assert.equal(remounted.reconcile([jobA]).jobId, jobA.jobId); assert.equal(readHistoricalIntent(store), null);
  const second = intent('start', { idempotencyKey: 'capture-two' }), pendingB = remounted.send(second);
  assert.equal(sends, 2); assert.equal(readHistoricalIntent(store).body.idempotencyKey, 'capture-two');
  resolveA(jobA); await pendingA;
  assert.equal(readHistoricalIntent(store).body.idempotencyKey, 'capture-two');
  assert.equal(old.snapshot().pendingIntent.body.idempotencyKey, 'capture-two');
  const jobB = { ...jobA, jobId: 1002, idempotencyKey: 'capture-two' };
  resolveB(jobB); await pendingB; assert.equal(readHistoricalIntent(store), null);
});
