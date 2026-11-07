import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../src/api.js';
import { createHistoricalCleanupIntent, historicalCleanupJobValid, historicalCleanupJobMatches,
  historicalCleanupJobReceiptMatches, historicalCleanupProgress, historicalCleanupSelectionPatch, mergeHistoricalCleanupJob } from '../src/historicalCleanup.js';
import { createHistoricalCommandCoordinator, createHistoricalIntent, readHistoricalIntent } from '../src/historicalProduction.js';
import { historicalSelectionKey } from '../src/historicalCards.js';
import { createHistoricalCardsFixture } from './mock-historical-cards.mjs';

const url = path => new URL(`http://fixture/api/player-cards/${path}`);
function store() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
function setup() {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-11-04T12:00:00Z') });
  fixture.reset({ scenario: 'historical-production-durable-cleanup' });
  const preview = fixture.handle('GET', url('historical-jobs/1002/cleanup-preview')).body;
  const intent = createHistoricalCleanupIntent(preview, preview.confirmationText, 'durable-delete');
  function call(method, path, body) {
    const response = fixture.handle(method, url(path), body);
    if (response.status >= 400) throw new ApiError(response.body.detail, response.status);
    return response.body;
  }
  const api = { cleanupHistoricalCards: async (id, body) => call('POST', `historical-jobs/${id}/cleanup`, body),
    historicalCleanupJobs: async () => call('GET', 'historical-cleanups'),
    historicalCleanupByRequestKey: async key => call('GET', `historical-cleanups/by-request-key?${new URLSearchParams({ key })}`) };
  return { fixture, intent, api, call };
}

test('cleanup acceptance persists a job without deleting rows or clearing dataset selections', async () => {
  const { fixture, intent, api, call } = setup(), before = fixture.snapshot(), storage = store();
  const coordinator = createHistoricalCommandCoordinator({ api, storage });
  let accepted; coordinator.subscribe(value => { if (value.acceptedCleanup) accepted = value.acceptedCleanup; });
  const job = await coordinator.send(intent);
  assert.equal(historicalCleanupJobValid(job), true);
  assert.equal(historicalCleanupJobMatches(intent, job), true);
  assert.equal(accepted.cleanupId, job.cleanupId);
  assert.equal(job.status, 'queued'); assert.equal(job.receipt, null);
  assert.deepEqual(fixture.snapshot(), before);
  assert.equal(call('GET', 'historical-jobs/1002').datasetStatus, 'deleting');
  assert.equal(coordinator.snapshot().pendingIntent, null); assert.equal(readHistoricalIntent(storage), null);
  assert.equal(historicalCleanupJobReceiptMatches(job), false);
  assert.throws(() => call('POST', 'historical-jobs/1002/retry', { idempotencyKey: 'retry-fenced' }), error => error.status === 409);
});

test('accepted cleanup releases the command slot so another production scope can be submitted', async () => {
  const { intent, api } = setup(); let productions = 0;
  const scope = { seasonEndYear: 2026, referencePublicationId: 2631, fromDate: '2025-11-01', toDate: '2025-11-03' };
  api.startHistoricalCards = async body => { productions++; return { ...body, jobId: 1010, status: 'queued', sourceSelectionMode: 'frozen' }; };
  const coordinator = createHistoricalCommandCoordinator({ api, storage: store() });
  await coordinator.send(intent);
  const production = createHistoricalIntent('start', { preview: { scope, status: 'ready', canCapture: true, existingSourceId: 701 },
    selectionKey: historicalSelectionKey(scope), idempotencyKey: 'another-production-scope' });
  assert.ok(await coordinator.send(production)); assert.equal(productions, 1); assert.equal(coordinator.snapshot().pendingIntent, null);
});

test('lost acceptance response is recovered after reload with a readonly same-key lookup', async () => {
  const { fixture, intent, api } = setup(), storage = store(); let posts = 0;
  const send = api.cleanupHistoricalCards;
  api.cleanupHistoricalCards = async (id, body) => { posts++; await send(id, body); throw new ApiError('Yanıt kayboldu.', 502); };
  const first = createHistoricalCommandCoordinator({ api, storage });
  await first.send(intent); assert.ok(first.snapshot().pendingIntent);
  const second = createHistoricalCommandCoordinator({ api, storage });
  const before = fixture.snapshot();
  const job = await api.historicalCleanupByRequestKey(intent.body.idempotencyKey);
  assert.ok(second.reconcileCleanup(job));
  assert.equal(posts, 1); assert.equal(second.snapshot().pendingIntent, null);
  assert.deepEqual(fixture.snapshot(), before);
  assert.equal((await api.historicalCleanupJobs()).length, 1);
});

test('fixture can lose the acceptance reply while retaining a single recoverable job and all rows', async () => {
  const { fixture, intent, api } = setup(), before = fixture.snapshot();
  fixture.reset({ loseCleanupResponseOnce: true });
  await assert.rejects(api.cleanupHistoricalCards(intent.jobId, intent.body), error => error.status === 502);
  const recovered = await api.historicalCleanupByRequestKey(intent.body.idempotencyKey);
  assert.equal(historicalCleanupJobMatches(intent, recovered), true);
  assert.equal((await api.historicalCleanupJobs()).length, 1); assert.deepEqual(fixture.snapshot(), before);
});

test('mismatched accepted job or lookup cannot clear the destructive request intent', async () => {
  for (const patch of [{ idempotencyKey: 'another-key' }, { scopeFingerprint: '0'.repeat(64) }, { datasetId: 802 },
    { jobIds: [1002], expectedCounts: { jobs: 1, datasets: 1, days: 2, playerDays: 6, windows: 24, halves: 48 } },
    { deletedCounts: { jobs: 0, datasets: 0, days: 0, playerDays: 7, windows: 0, halves: 0 } }]) {
    const { api, intent } = setup(), job = await api.cleanupHistoricalCards(intent.jobId, intent.body);
    const coordinator = createHistoricalCommandCoordinator({ api: { cleanupHistoricalCards: async () => ({ ...job, ...patch }) }, storage: store() });
    assert.equal(await coordinator.send(intent), null); assert.ok(coordinator.snapshot().pendingIntent);
    assert.equal(coordinator.reconcileCleanup({ ...job, ...patch }), null); assert.ok(coordinator.snapshot().pendingIntent);
    assert.ok(coordinator.reconcileCleanup(job));
  }
});

test('progress, pause/resume and completion survive a new browser coordinator while published data stays intact', async () => {
  const { api, intent, fixture, call } = setup();
  const protectedJob = call('GET', 'historical-jobs/1003');
  const initial = await api.cleanupHistoricalCards(intent.jobId, intent.body);
  fixture.stepCleanup(initial.cleanupId);
  let job = call('GET', `historical-cleanups/${initial.cleanupId}`);
  assert.equal(job.deletedCounts.halves, 48); assert.equal(job.canCancel, false); assert.ok(historicalCleanupProgress(job).percent < 100);
  assert.throws(() => call('POST', `historical-cleanups/${job.cleanupId}/cancel`), error => error.status === 409);
  job = call('POST', `historical-cleanups/${job.cleanupId}/pause`); const paused = structuredClone(job.deletedCounts);
  fixture.stepCleanup(job.cleanupId); assert.deepEqual(call('GET', `historical-cleanups/${job.cleanupId}`).deletedCounts, paused);
  job = call('POST', `historical-cleanups/${job.cleanupId}/resume`);
  const reloaded = await api.historicalCleanupJobs(); assert.deepEqual(reloaded[0].deletedCounts, paused);
  for (let index = 0; index < 6; index++) fixture.stepCleanup(job.cleanupId);
  job = call('GET', `historical-cleanups/${job.cleanupId}`);
  assert.equal(historicalCleanupJobValid(job), true); assert.equal(job.status, 'succeeded');
  assert.equal(historicalCleanupJobReceiptMatches(job), true); assert.equal(historicalCleanupProgress(job).percent, 100);
  assert.deepEqual(historicalCleanupSelectionPatch(job.receipt, { jobId: 1002, datasetId: 801 }).jobId, null);
  assert.equal(call('GET', 'historical-cleanups').length, 1);
  assert.deepEqual(call('GET', 'historical-jobs/1003'), protectedJob);
  assert.deepEqual(fixture.snapshot(), { sources: 1, datasets: 1, jobs: 1, playerDays: 9 });
});

test('prestart cancellation preserves rows and releases the dataset fence', async () => {
  const { fixture, intent, api, call } = setup(), before = fixture.snapshot();
  const job = await api.cleanupHistoricalCards(intent.jobId, intent.body);
  const cancelled = call('POST', `historical-cleanups/${job.cleanupId}/cancel`);
  assert.equal(cancelled.status, 'cancelled'); assert.equal(cancelled.destructiveStartedAt, null);
  assert.deepEqual(fixture.snapshot(), before); assert.equal(call('GET', 'historical-jobs/1002').datasetStatus, 'building');
  fixture.stepCleanup(job.cleanupId); assert.deepEqual(fixture.snapshot(), before);
});

test('progress cannot reach 100 before final success and false cancel permission is rejected', async () => {
  const { intent, api } = setup(), job = await api.cleanupHistoricalCards(intent.jobId, intent.body);
  const allRows = { ...job, deletedCounts: job.expectedCounts, canCancel: false, status: 'running' };
  assert.equal(historicalCleanupProgress(allRows).percent, 99.9);
  assert.equal(historicalCleanupJobValid({ ...allRows, canCancel: true }), false);
  assert.equal(historicalCleanupJobValid({ ...allRows, status: 'succeeded', receipt: null }), false);
});

test('delayed acceptance or polling cannot move committed progress backward or reopen a terminal job', async () => {
  const { api, intent, fixture, call } = setup(), accepted = await api.cleanupHistoricalCards(intent.jobId, intent.body);
  fixture.stepCleanup(accepted.cleanupId);
  const progressed = call('GET', `historical-cleanups/${accepted.cleanupId}`);
  assert.deepEqual(mergeHistoricalCleanupJob(progressed, accepted), progressed);
  const paused = call('POST', `historical-cleanups/${accepted.cleanupId}/pause`);
  assert.deepEqual(mergeHistoricalCleanupJob(progressed, paused), paused);
  const cancelled = { ...accepted, status: 'cancelled', canPause: false, canCancel: false };
  assert.deepEqual(mergeHistoricalCleanupJob(cancelled, accepted), cancelled);
});

test('durable cleanup API uses read-only recovery and whitelisted management routes', async () => {
  const original = globalThis.fetch, calls = [], controller = new AbortController();
  globalThis.fetch = async (target, options) => { calls.push({ target: new URL(target), options }); return Response.json([]); };
  try {
    const api = createApi('http://localhost:5080');
    await api.historicalCleanupJobs({ seasonEndYear: 2026, limit: 100, force: true }, controller.signal);
    await api.historicalCleanupByRequestKey('key with space', controller.signal);
    await api.historicalCleanupJob('a-guid', controller.signal);
    await api.pauseHistoricalCleanup('a-guid'); await api.resumeHistoricalCleanup('a-guid'); await api.cancelHistoricalCleanup('a-guid');
    assert.equal(calls[0].target.pathname, '/api/player-cards/historical-cleanups');
    assert.equal(calls[0].target.searchParams.get('force'), null);
    assert.equal(calls[1].target.searchParams.get('key'), 'key with space');
    for (const read of calls.slice(0, 3)) { assert.equal(read.options.method, undefined); assert.equal(read.options.body, undefined); assert.ok(read.options.signal); }
    assert.deepEqual(calls.slice(3).map(call => call.target.pathname.split('/').at(-1)), ['pause', 'resume', 'cancel']);
    for (const action of calls.slice(3)) { assert.equal(action.options.method, 'POST'); assert.equal(action.options.body, undefined); }
  } finally { globalThis.fetch = original; }
});
