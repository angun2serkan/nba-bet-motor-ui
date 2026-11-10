import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';

test('model runs send an explicit create payload and read score revisions through abortable requests', async () => {
  const original = globalThis.fetch;
  const { signal } = new AbortController();
  const runId = '4bb8d931-9088-450d-bf70-df7f1cda7fe3';
  const runPath = '/api/models/second-half-minutes/runs';
  const requests = [];
  globalThis.fetch = async (url, options) => {
    const path = new URL(url);
    requests.push([path.pathname + path.search, options.method ?? 'GET', options.signal, options.body]);
    return Response.json({ runId });
  };
  try {
    const api = createApi('http://localhost:5080');
    const body = { idempotencyKey: 'week-1', seasonEndYear: 2024, datasetId: 1,
      expectedManifestHash: 'a'.repeat(64), fromDate: '2023-10-24', toDate: '2023-10-30',
      mode: 'historical_reconstruction' };
    await api.startSecondHalfMinutesRun(body, signal);
    await api.secondHalfMinutesRunGames(runId, { page: 2, pageSize: 25 }, signal);
    await api.secondHalfMinutesRunGame(runId, 1231, { scoreRevision: 2 }, signal);
    await api.retrySecondHalfMinutesRun(runId, signal);
    assert.deepEqual(requests, [
      [runPath, 'POST', signal, JSON.stringify(body)],
      [`${runPath}/${runId}/games?page=2&pageSize=25`, 'GET', signal, undefined],
      [`${runPath}/${runId}/games/1231?scoreRevision=2`, 'GET', signal, undefined],
      [`${runPath}/${runId}/retry`, 'POST', signal, undefined],
    ]);
  } finally { globalThis.fetch = original; }
});
