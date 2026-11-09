import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';

test('the halftime input read pins the game and manifest, passes cancellation and preserves a source conflict', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  const manifest = 'a'.repeat(64);
  globalThis.fetch = async (url, options) => {
    const request = new URL(url);
    assert.equal(request.pathname, '/api/models/second-half-minutes/games/1231/halftime-input');
    assert.deepEqual([...request.searchParams], [['expectedManifestHash', manifest]]);
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(options.body, undefined);
    assert.equal(options.signal, controller.signal);
    return Response.json({ detail: 'İstenen manifest pilot veri setiyle eşleşmiyor.' }, { status: 409 });
  };
  try {
    const api = createApi('http://localhost:5080');
    await assert.rejects(api.secondHalfMinutesHalftimeInput(1231, manifest, controller.signal), {
      status: 409, message: 'İstenen manifest pilot veri setiyle eşleşmiyor.',
    });
  } finally { globalThis.fetch = original; }
});
