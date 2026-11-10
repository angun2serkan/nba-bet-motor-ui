import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';

test('reference reports are abortable reads of the current version, exact version or selected run', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  const runId = 'ce009e9e-b301-4a1f-bf2a-5a86e6cf7415';
  const root = '/api/models/second-half-minutes';
  const expected = [
    [root + '/reference-report', []],
    [root + '/reference-report', [['version', 'reference-v1']]],
    [root + `/runs/${runId}/reference-report`, []],
  ];
  let read = 0;
  globalThis.fetch = async (url, options) => {
    const request = new URL(url);
    assert.deepEqual([request.pathname, [...request.searchParams]], expected[read++]);
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(options.body, undefined);
    assert.equal(options.signal, controller.signal);
    return Response.json({ version: 'reference-v1' });
  };
  try {
    const api = createApi('http://localhost:5080');
    await api.secondHalfMinutesReferenceReport(null, controller.signal);
    await api.secondHalfMinutesReferenceReport('reference-v1', controller.signal);
    await api.secondHalfMinutesRunReferenceReport(runId, controller.signal);
    assert.equal(read, expected.length);
  } finally { globalThis.fetch = original; }
});
