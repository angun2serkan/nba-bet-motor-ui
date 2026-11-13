import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { createDepthFixture } from './mock-depth.mjs';

test('history summaries are paged and omit source responses; full sources remain explicitly readable', async () => {
  const responses = [];
  const fixture = createDepthFixture((_response, status, body) => responses.push({ status, body }));
  fixture.reset({ scenario: 'depth-partial' });
  const get = path => fixture.handle({ method: 'GET' }, {}, new URL(path, 'http://fixture.invalid'), '', null);
  await get('/api/depth-charts/runs/summaries?page=1&pageSize=10');
  const summary = responses.at(-1).body;
  assert.equal(summary.total, 1); assert.equal(summary.pageSize, 10);
  assert.equal(summary.items[0].status, 'partial');
  assert.equal('sources' in summary.items[0], false);
  assert.equal(summary.items[0].seasons.length, 2);
  await get('/api/depth-charts/runs/summaries?page=2&pageSize=10');
  assert.deepEqual(responses.at(-1).body.items, []);
  await get('/api/depth-charts/runs/100');
  assert.equal(responses.at(-1).body.sources.length, 1);
});

test('lightweight active status tracks completion without fetching source histories', async () => {
  const responses = [];
  const fixture = createDepthFixture((_response, status, body) => responses.push({ status, body }));
  fixture.reset({ scenario: 'depth-discovery' });
  const get = path => fixture.handle({ method: 'GET' }, {}, new URL(path, 'http://fixture.invalid'), '', null);
  await get('/api/depth-charts/runs/100/status');
  assert.equal(responses.at(-1).body.status, 'running'); assert.equal('sources' in responses.at(-1).body, false);
  fixture.reset({ depthPhase: 'finished' });
  await get('/api/depth-charts/runs/100/status');
  assert.equal(responses.at(-1).body.status, 'succeeded');
  assert.equal(responses.at(-1).body.progress.canCancel, false);
  await get('/api/depth-charts/runs/999/status');
  assert.equal(responses.at(-1).status, 404);
});


test('import history and active polling use separate lightweight API paths', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080/');
    await api.depthRunSummaries({ page: 3, pageSize: 10 });
    await api.depthRunStatus(42);
    await api.depthRun(42);
    assert.equal(calls[0].url, 'http://localhost:5080/api/depth-charts/runs/summaries?page=3&pageSize=10');
    assert.equal(calls[1].url, 'http://localhost:5080/api/depth-charts/runs/42/status');
    assert.equal(calls[2].url, 'http://localhost:5080/api/depth-charts/runs/42');
  } finally { globalThis.fetch = original; }
});
