import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { gameCardsMatch, parseCardLookupPlayerIds } from '../src/secondHalfGameCards.js';

const game = { gameId: 1231, gameDate: '2023-10-24' };
const report = { seasonEndYear: 2024, datasetId: 1, manifestHash: 'a'.repeat(64) };

test('card lookup normalizes a bounded list of explicit canonical numeric IDs', () => {
  assert.deepEqual(parseCardLookupPlayerIds(' 51, 12\n51 '), [51, 12]);
  for (const invalid of ['', '0', '-1', '1.5', '9x', '9007199254740992', '1 2 3 4 5 6 7 8 9 10 11']) {
    assert.equal(parseCardLookupPlayerIds(invalid), null, invalid);
  }
});

test('card lookup uses an abortable GET with repeated player IDs and the exact publication manifest', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  globalThis.fetch = async (url, options) => {
    const requestUrl = new URL(url);
    assert.equal(requestUrl.pathname, '/api/models/second-half-minutes/games/1231/cards');
    assert.deepEqual(requestUrl.searchParams.getAll('playerIds'), ['51', '12']);
    assert.equal(requestUrl.searchParams.get('expectedManifestHash'), report.manifestHash);
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(options.signal, controller.signal);
    assert.equal(options.body, undefined);
    return Response.json({ gameId: game.gameId });
  };
  try {
    const result = await createApi('http://localhost:5080').secondHalfMinutesGameCards(game.gameId, [51, 12], report.manifestHash, controller.signal);
    assert.equal(result.gameId, game.gameId);
  } finally { globalThis.fetch = original; }
});

test('card lookup distinguishes missing history and rejects another game, manifest, player or same-day evidence', () => {
  const response = { ...game, ...report, players: [
    { playerId: 12, status: 'missing', windows: [] },
    { playerId: 51, status: 'ready', windows: [{ latestObservedDate: '2023-10-23' }] },
  ] };
  assert.equal(gameCardsMatch(response, game, report, [51, 12]), true);
  assert.equal(gameCardsMatch({ ...response, manifestHash: 'b'.repeat(64) }, game, report, [51, 12]), false);
  assert.equal(gameCardsMatch({ ...response, gameId: 1232 }, game, report, [51, 12]), false);
  assert.equal(gameCardsMatch(response, game, report, [51, 13]), false);
  assert.equal(gameCardsMatch({ ...response, players: [response.players[0], {
    ...response.players[1], windows: [{ latestPlayedDate: game.gameDate }],
  }] }, game, report, [51, 12]), false);
});
