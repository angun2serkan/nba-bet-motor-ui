import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../src/api.js';
import { scrapeRequest, minutes, number, percent, ratio, madeAttempted, date, canRetryScrapeGame, scrapeGameLabels } from '../src/format.js';

const selection = { seasonEndYear: 2026, mode: 'daily', fromDate: '2025-10-21', toDate: '2025-11-02' };

test('daily request uses exactly one source-calendar date', () => {
  assert.deepEqual(scrapeRequest(selection), { provider: 'basketball_reference', seasonEndYear: 2026, mode: 'daily', fromDate: '2025-10-21', toDate: '2025-10-21' });
});
test('historical request retains the chosen date interval', () => {
  assert.equal(scrapeRequest({ ...selection, mode: 'historical' }).toDate, '2025-11-02');
  assert.throws(() => scrapeRequest({ ...selection, mode: 'historical', toDate: '2025-10-20' }), /Başlangıç/);
});
test('invalid, impossible and mismatched-season dates are rejected before starting a job', () => {
  assert.throws(() => scrapeRequest({ ...selection, fromDate: '2025-02-29' }), /Geçerli/);
  assert.throws(() => scrapeRequest({ ...selection, fromDate: '2024-10-21' }), /sezonun/);
  assert.throws(() => scrapeRequest({ ...selection, seasonEndYear: 1946 }), /sezon/);
});
test('missing values differ from explicit zeros and zero-minute appearances', () => {
  assert.equal(minutes(null), '—'); assert.equal(minutes(0), '0:00'); assert.equal(minutes(2933), '48:53');
  assert.equal(number(null), '—'); assert.equal(number(0), '0');
  assert.equal(madeAttempted(0, 0), '0/0'); assert.equal(madeAttempted(null, null), '—/—');
  assert.equal(ratio(.278), '0,278');
  assert.equal(percent(.331), '33,1%'); assert.equal(percent(1.25), '125%');
  assert.equal(date('2025-10-21'), '21.10.2025');
});
test('API start sends the backend JSON contract; game reads preserve scope and optional dates', async () => {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ runId: 1, status: 'running' }, { status: 202 }); };
  try {
    const api = createApi('http://localhost:5080/');
    await api.start(scrapeRequest(selection));
    assert.equal(calls[0].url, 'http://localhost:5080/api/scraping/runs');
    assert.equal(calls[0].options.method, 'POST');
    assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
    assert.equal(JSON.parse(calls[0].options.body).toDate, selection.fromDate);
    await api.game(10, 6);
    assert.match(calls[1].url, /\/10\?scopeNo=6$/);
    await api.games({ seasonEndYear: 2026 });
    assert.equal(calls[2].url, 'http://localhost:5080/api/games?seasonEndYear=2026');
  } finally { globalThis.fetch = original; }
});
test('HTTP errors and non-JSON proxy failures are safe readable errors', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ title: 'Already active' }, { status: 409 });
    await assert.rejects(createApi().start(selection), error => error instanceof ApiError && error.status === 409 && /zaten/.test(error.message));
    globalThis.fetch = async () => new Response('<html>Proxy failed</html>', { status: 503 });
    await assert.rejects(createApi().runs(), error => error.status === 503 && !error.message.includes('<html>'));
    globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
    await assert.rejects(createApi().runs(), /Backend’e bağlanılamadı/);
  } finally { globalThis.fetch = original; }
});
test('aborted requests stay aborted rather than being presented as connection failures', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new DOMException('Aborted', 'AbortError'); };
  try { await assert.rejects(createApi().runs(), error => error.name === 'AbortError'); }
  finally { globalThis.fetch = original; }
});

test('saved, failed, unfinished and interrupted game statuses remain distinct', () => {
  for (const status of ['failed', 'interrupted', 'pending']) assert.equal(canRetryScrapeGame({ status }), true);
  for (const status of ['succeeded', 'already_saved', 'processing', 'not_ready', 'excluded']) assert.equal(canRetryScrapeGame({ status }), false);
  assert.equal(scrapeGameLabels.already_saved, 'Zaten kayıtlı');
  assert.equal(scrapeGameLabels.interrupted, 'İşlem yarıda kaldı');
});
test('run game filters and targeted or bulk retries use persistent API contracts', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return new Response(JSON.stringify({ items: [], summary: {} }), { status: 200 }); };
  try {
    const api = createApi('http://localhost:5080');
    await api.runGames(4, 'unsaved', 2);
    const query = new URL(calls[0].url);
    assert.equal(query.pathname, '/api/scraping/runs/4/games');
    assert.equal(query.searchParams.get('group'), 'unsaved');
    assert.equal(query.searchParams.get('page'), '2');
    await api.retry(4, '202210190UTA');
    assert.equal(calls[1].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[1].options.body), { gameKey: '202210190UTA' });
    await api.retry(4);
    assert.deepEqual(JSON.parse(calls[2].options.body), { gameKey: null });
  } finally { globalThis.fetch = original; }
});


test('statistic warnings distinguish invalid values from missing values and target only the correct cell', async () => {
  const { cellWarnings, warningText } = await import('../src/statWarnings.js');
  const warning = { teamSeasonId: 1, playerId: 9, scopeNo: 0, dataset: 'player_advanced',
    statistic: 'astRatio', rawValue: '-505.3', reason: 'negative_value' };
  const detail = { scopeNo: 0, warnings: [warning] };
  assert.equal(number(null), '—'); assert.equal(number(0), '0'); assert.equal(number(-4.3), '-4,3');
  assert.equal(cellWarnings(detail, 1, 9, 'player_advanced', ['astRatio']).length, 1);
  for (const args of [[1, 8, 'player_advanced', ['astRatio']], [2, 9, 'player_advanced', ['astRatio']],
    [1, 9, 'player_basic', ['ast']], [1, 9, 'player_advanced', ['bpm']]])
    assert.equal(cellWarnings(detail, ...args).length, 0);
  assert.equal(cellWarnings({ ...detail, scopeNo: 1 }, 1, 9, 'player_advanced', ['astRatio']).length, 0);
  assert.equal(cellWarnings({}, 1, 9, 'player_advanced', ['astRatio']).length, 0);
  assert.match(warningText(warning), /AST%.*-505\.3.*negatif/);
  assert.match(warningText({ ...warning, reason: 'above_one' }), /0 ile 1/);
});
