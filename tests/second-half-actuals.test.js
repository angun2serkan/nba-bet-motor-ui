import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';

test('actuals use their own pinned, abortable GET and preserve review-excluded status', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  const manifestHash = 'a'.repeat(64);
  const payload = { gameId: 1231, gameDate: '2023-10-24', datasetId: 1, manifestHash,
    status: 'review_excluded', reasonCodes: ['open_review'], teams: [] };
  globalThis.fetch = async (url, options) => {
    const request = new URL(url);
    assert.equal(request.pathname, '/api/models/second-half-minutes/games/1231/actuals');
    assert.deepEqual([...request.searchParams], [['expectedManifestHash', manifestHash]]);
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(options.body, undefined);
    assert.equal(options.signal, controller.signal);
    return Response.json(payload);
  };
  try {
    const api = createApi('http://localhost:5080');
    assert.deepEqual(await api.secondHalfMinutesActuals(1231, manifestHash, controller.signal), payload);
  } finally { globalThis.fetch = original; }
});
