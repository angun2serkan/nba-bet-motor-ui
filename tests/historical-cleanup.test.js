import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../src/api.js';
import { createHistoricalCleanupIntent, historicalCleanupPreviewMatches, historicalCleanupReceiptMatches,
  historicalCleanupSelectionPatch, validateHistoricalCleanupIntent } from '../src/historicalCleanup.js';
import { createHistoricalCommandCoordinator, createHistoricalIntent, readHistoricalIntent, writeHistoricalIntent } from '../src/historicalProduction.js';
import { historicalSelectionKey } from '../src/historicalCards.js';
import { createHistoricalCardsFixture } from './mock-historical-cards.mjs';

const url = path => new URL(`http://fixture/api/player-cards/${path}`);
function setup() {
  const fixture = createHistoricalCardsFixture({ now: () => Date.parse('2026-11-02T12:00:00Z') });
  fixture.reset({ scenario: 'historical-production-cleanup' });
  const preview = fixture.handle('GET', url('historical-jobs/1002/cleanup-preview')).body;
  return { fixture, preview, intent: createHistoricalCleanupIntent(preview, preview.confirmationText, 'delete-scope-one') };
}
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
function send(fixture, id, body) {
  const response = fixture.handle('POST', url(`historical-jobs/${id}/cleanup`), body);
  if (response.status >= 400) throw new ApiError(response.body.detail, response.status);
  return response.body;
}

test('cleanup preview GET identifies all shared attempts and actual stored rows without changing data', () => {
  const { fixture, preview } = setup(); const before = fixture.snapshot();
  assert.equal(historicalCleanupPreviewMatches(preview, 1002), true);
  assert.deepEqual(preview.jobIds, [1001, 1002]);
  assert.deepEqual(preview.counts, { jobs: 2, datasets: 1, days: 2, playerDays: 6, windows: 24, halves: 48 });
  fixture.handle('GET', url('historical-jobs/1001/cleanup-preview'));
  assert.deepEqual(fixture.snapshot(), before);
  const published = fixture.handle('GET', url('historical-jobs/1003/cleanup-preview')).body;
  assert.equal(published.canDelete, false); assert.ok(published.blockers.length);
  assert.equal(historicalCleanupPreviewMatches(published, 1003), true);
  assert.equal(fixture.handle('GET', url('historical-jobs/404/cleanup-preview')).status, 404);
});

test('cleanup requires exact typed confirmation and a complete matching preview', () => {
  const { preview } = setup();
  for (const confirmation of ['', 'SİL', ` ${preview.confirmationText}`, preview.confirmationText.toLowerCase()])
    assert.throws(() => createHistoricalCleanupIntent(preview, confirmation, 'one'), /onay/);
  for (const value of [{ ...preview, canDelete: false }, { ...preview, jobIds: [1002, 1001] },
    { ...preview, counts: { ...preview.counts, jobs: 1 } }, { ...preview, datasetId: 999 },
    { ...preview, blockers: ['Aktif çalışma var.'] }, { ...preview, scopeFingerprint: 'invalid' }])
    assert.throws(() => createHistoricalCleanupIntent(value, value.confirmationText, 'one'));
  const intent = createHistoricalCleanupIntent(preview, preview.confirmationText, 'one');
  assert.deepEqual(validateHistoricalCleanupIntent(intent), intent);
  assert.equal(validateHistoricalCleanupIntent({ ...intent, body: { ...intent.body, expectedFingerprint: '0'.repeat(64) } }), null);
});

test('cleanup API has an abortable readonly preview and only explicit whitelisted POST fields', async () => {
  const original = globalThis.fetch, calls = [], signal = new AbortController().signal;
  globalThis.fetch = async (target, options) => { calls.push({ target, options }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080'), { intent } = setup();
    await api.previewHistoricalCleanup(1002, signal);
    await api.cleanupHistoricalCards(1002, { ...intent.body, force: true, datasetId: 802 });
    assert.equal(calls[0].target, 'http://localhost:5080/api/player-cards/historical-jobs/1002/cleanup-preview');
    assert.equal(calls[0].options.signal, signal); assert.equal(calls[0].options.method, undefined);
    assert.equal(calls[0].options.body, undefined);
    assert.equal(calls[1].options.method, 'POST'); assert.deepEqual(JSON.parse(calls[1].options.body), intent.body);
  } finally { globalThis.fetch = original; }
});

test('confirmed cleanup physically removes partial data and every shared attempt while retaining source and published dataset', () => {
  const { fixture, intent } = setup();
  const published = fixture.handle('GET', url('historical-jobs/1003')).body;
  const receipt = send(fixture, intent.jobId, intent.body);
  assert.equal(historicalCleanupReceiptMatches(intent, receipt), true);
  assert.equal(fixture.handle('GET', url('historical-jobs/1001')).status, 404);
  assert.equal(fixture.handle('GET', url('historical-jobs/1002')).status, 404);
  assert.deepEqual(fixture.handle('GET', url('historical-jobs/1003')).body, published);
  assert.deepEqual(fixture.snapshot(), { sources: 1, datasets: 1, jobs: 1, playerDays: 9 });
  const again = send(fixture, intent.jobId, intent.body);
  assert.equal(again.reused, true); assert.equal(again.cleanupId, receipt.cleanupId);
  assert.equal(historicalCleanupReceiptMatches(intent, again), true);
});

test('new shared retry or active production makes a previous cleanup scope stale without deleting rows', () => {
  const { fixture, intent } = setup();
  fixture.handle('POST', url('historical-jobs/1002/retry'), { idempotencyKey: 'retry-after-preview' });
  const before = fixture.snapshot();
  assert.throws(() => send(fixture, intent.jobId, intent.body), error => error.status === 409);
  assert.deepEqual(fixture.snapshot(), before);
});

test('lost cleanup response survives reload and uses the same receipt request without creating production', async () => {
  const { fixture, intent } = setup(), store = storage(); let calls = 0;
  const api = { cleanupHistoricalCards: async (id, body) => {
    calls++; const receipt = send(fixture, id, body);
    if (calls === 1) throw new ApiError('Yanıt kayboldu.', 502);
    return receipt;
  } };
  const first = createHistoricalCommandCoordinator({ api, storage: store });
  assert.equal(await first.send(intent), null); assert.ok(first.snapshot().pendingIntent);
  assert.equal(fixture.snapshot().jobs, 1);
  const second = createHistoricalCommandCoordinator({ api, storage: store });
  assert.equal(calls, 1); assert.deepEqual(readHistoricalIntent(store), intent);
  assert.equal(second.reconcile([{ jobId: 1002, status: 'failed' }]), null);
  let accepted;
  second.subscribe(value => { if (value.acceptedCleanup) accepted = value.acceptedCleanup; });
  const receipt = await second.resend();
  assert.equal(calls, 2); assert.equal(receipt.reused, true); assert.equal(accepted.cleanupId, receipt.cleanupId);
  assert.equal(second.snapshot().pendingIntent, null); assert.equal(readHistoricalIntent(store), null);
});

test('pending deletion blocks production, another delete and overlapping resend', async () => {
  const { fixture, intent } = setup(), store = storage(); let resolve, calls = 0;
  const coordinator = createHistoricalCommandCoordinator({ storage: store,
    api: { cleanupHistoricalCards: () => { calls++; return new Promise(done => { resolve = done; }); } } });
  const pending = coordinator.send(intent);
  await coordinator.send(intent); await coordinator.resend();
  const scope = { seasonEndYear: 2026, referencePublicationId: 2631, fromDate: '2025-10-22', toDate: '2025-10-24' };
  const production = createHistoricalIntent('start', { preview: { scope, status: 'ready', canCapture: true, existingSourceId: 701 },
    selectionKey: historicalSelectionKey(scope), idempotencyKey: 'production-during-delete' });
  await coordinator.send(production);
  assert.equal(calls, 1); assert.deepEqual(coordinator.snapshot().pendingIntent, intent);
  resolve(send(fixture, intent.jobId, intent.body)); await pending;
  assert.equal(coordinator.snapshot().pendingIntent, null);
});

test('mismatched success receipt stays unresolved and definitive conflict requires a new preview', async () => {
  for (const changed of [receipt => ({ ...receipt, deletedDatasetId: 802 }), receipt => ({ ...receipt, deletedJobIds: [1002] }),
    receipt => ({ ...receipt, counts: { ...receipt.counts, playerDays: 7 } })]) {
    const { fixture, intent } = setup(), receipt = send(fixture, intent.jobId, intent.body);
    const coordinator = createHistoricalCommandCoordinator({ storage: storage(), api: { cleanupHistoricalCards: async () => changed(receipt) } });
    assert.equal(await coordinator.send(intent), null); assert.ok(coordinator.snapshot().pendingIntent);
  }
  const { intent } = setup();
  const conflict = createHistoricalCommandCoordinator({ storage: storage(), api: { cleanupHistoricalCards: async () => { throw new ApiError('Kapsam değişti.', 409); } } });
  await conflict.send(intent); assert.equal(conflict.snapshot().pendingIntent, null); assert.match(conflict.snapshot().actionError, /Kapsam/);
});

test('storage failure prevents destructive POST and completed cleanup clears only deleted URL selections', async () => {
  const { fixture, intent } = setup(); let calls = 0;
  const coordinator = createHistoricalCommandCoordinator({ storage: { getItem: () => null, setItem: () => { throw new Error('denied'); } },
    api: { cleanupHistoricalCards: async () => { calls++; } } });
  await coordinator.send(intent); assert.equal(calls, 0); assert.ok(coordinator.snapshot().storageError);
  const receipt = send(fixture, intent.jobId, intent.body);
  assert.deepEqual(historicalCleanupSelectionPatch(receipt, { jobId: 1002, datasetId: 801 }), {
    jobPage: 1, datasetPage: 1, jobId: null, datasetId: null, expectedManifestHash: '', asOfDateExclusive: '', dayPage: 1,
    playerId: null, playerFilterId: null, playerPage: 1,
  });
  assert.deepEqual(historicalCleanupSelectionPatch(receipt, { jobId: 1003, datasetId: 802 }), {});
});

test('unbound failed singleton cleanup has no dataset scope and never clears a selected dataset', () => {
  const { preview } = setup();
  const unbound = { ...preview, datasetId: null, jobIds: [1002], confirmationText: 'ÇALIŞMA #1002 SİL',
    counts: { jobs: 1, datasets: 0, days: 0, playerDays: 0, windows: 0, halves: 0 } };
  const intent = createHistoricalCleanupIntent(unbound, unbound.confirmationText, 'unbound-one');
  const receipt = { cleanupId: '01010101-0101-4101-8101-010101010101', jobId: 1002, deletedDatasetId: null,
    deletedJobIds: [1002], counts: unbound.counts, deletedAt: '2026-11-02T12:00:00Z', reused: false };
  assert.equal(historicalCleanupReceiptMatches(intent, receipt), true);
  assert.deepEqual(historicalCleanupSelectionPatch(receipt, { jobId: 1002, datasetId: 802 }), { jobId: null, jobPage: 1 });
});

test('large shared scope remains reloadable and oversized intent is blocked before destructive POST', async () => {
  const { preview } = setup();
  const jobs = Array.from({ length: 4000 }, (_, index) => index + 1);
  const scope = { ...preview, jobIds: jobs, counts: { ...preview.counts, jobs: jobs.length } };
  const intent = createHistoricalCleanupIntent(scope, scope.confirmationText, 'large-shared-scope');
  const store = storage(); writeHistoricalIntent(store, intent); assert.deepEqual(readHistoricalIntent(store), intent);
  const hugeJobs = Array.from({ length: 70000 }, (_, index) => index + 1);
  const huge = createHistoricalCleanupIntent({ ...scope, jobIds: hugeJobs, counts: { ...scope.counts, jobs: hugeJobs.length } }, scope.confirmationText, 'oversized');
  let calls = 0;
  const coordinator = createHistoricalCommandCoordinator({ storage: storage(), api: { cleanupHistoricalCards: async () => { calls++; } } });
  await coordinator.send(huge);
  assert.equal(calls, 0); assert.ok(coordinator.snapshot().storageError);
});
