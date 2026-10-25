import test from 'node:test';
import assert from 'node:assert/strict';
import { createDepthLayoutFixture } from './depth-layout-fixture.mjs';

const id = number => `00000000-0000-4000-8000-${number.toString(16).padStart(12, '0')}`;
const cards = [{ cardId: id(1), playerId: 1, playerName: 'Oyuncu A', positionCode: 'PG', order: 1 },
  { cardId: id(2), playerId: 2, playerName: 'Oyuncu B', positionCode: 'PG', order: 2 },
  { cardId: id(3), playerId: 1, playerName: 'Oyuncu A', positionCode: 'SG', order: 1 }];
function fixture() {
  return createDepthLayoutFixture({ getTeam: teamId => teamId === 1 ? { teamSeasonId: 1, teamName: 'Takım', seasonEndYear: 2026, brefCode: 'TST', hasChart: true, currentVersionId: 2 } : null,
    getSourceCards: () => cards });
}
function call(api, method = 'GET', body = null, reset = false) { return api.handle(method, new URL(`http://test/api/depth-charts/teams/1/layout${reset ? '/reset' : ''}`), body); }
const payload = (layout, placements) => ({ expectedRevisionId: layout.layoutRevisionId, expectedSourceVersionId: layout.currentSourceVersionId, baseSourceVersionId: layout.baseSourceVersionId, placements });

test('layout source cards have independent IDs for a player in multiple positions and no stats', () => {
  const first = call(fixture()).body;
  assert.equal(first.mode, 'source'); assert.equal(first.layoutRevisionId, null);
  assert.deepEqual(first.cards, first.sourceCards); assert.equal(first.cards.filter(card => card.playerId === 1).length, 2);
  assert.equal(new Set(first.cards.map(card => card.cardId)).size, 3);
  assert.equal(first.cards[0].minutesPlayed, undefined);
});
test('same-position duplicate, individual delete and empty manual chart persist independently', () => {
  const api = fixture(); const first = call(api).body;
  const placements = [...first.cards, { ...first.cards[0], cardId: id(4), order: 3 }];
  let saved = call(api, 'PUT', payload(first, placements));
  assert.equal(saved.status, 200); assert.equal(saved.body.mode, 'manual');
  assert.equal(saved.body.cards.filter(card => card.positionCode === 'PG' && card.playerId === 1).length, 2);
  const removeOne = saved.body.cards.filter(card => card.cardId !== id(4));
  saved = call(api, 'PUT', payload(saved.body, removeOne)); assert.equal(saved.status, 200); assert.equal(saved.body.cards.length, 3);
  saved = call(api, 'PUT', payload(saved.body, [])); assert.equal(saved.status, 200); assert.deepEqual(saved.body.cards, []);
  assert.equal(saved.body.sourceCards.length, 3);
});
test('stale save/reset conflicts, preserves manual layout after new source, and reset follows later source', () => {
  const api = fixture(); const first = call(api).body;
  const saved = call(api, 'PUT', payload(first, first.cards)).body;
  assert.equal(call(api, 'PUT', payload(first, [])).status, 409);
  assert.equal(call(api, 'POST', payload(first, []), true).status, 409);
  api.advanceSource(1, 3, [{ ...cards[0], cardId: id(31), playerId: 3, playerName: 'Yeni oyuncu' }]);
  const changed = call(api).body;
  assert.equal(changed.newSourceAvailable, true); assert.equal(changed.baseSourceVersionId, 2); assert.equal(changed.cards.length, 3);
  assert.equal(call(api, 'PUT', payload(saved, [])).status, 409);
  const reset = call(api, 'POST', payload(changed, []), true);
  assert.equal(reset.status, 200); assert.equal(reset.body.mode, 'source'); assert.equal(reset.body.cards[0].playerId, 3);
  assert.notEqual(reset.body.layoutRevisionId, null); assert.notEqual(reset.body.layoutRevisionId, saved.layoutRevisionId);
  api.advanceSource(1, 4, []); assert.deepEqual(call(api).body.cards, []); assert.equal(call(api).body.newSourceAvailable, false);
});
test('invalid card IDs, foreign players, player reassignment, order gaps and unknown positions are rejected', () => {
  const api = fixture(); const first = call(api).body;
  for (const placements of [[...cards, cards[0]], [{ ...cards[0], cardId: 'invalid' }], [{ ...cards[0], playerId: 999 }],
    [{ ...cards[0], playerId: 2 }], [{ ...cards[0], order: 2 }], [{ ...cards[0], positionCode: 'OTHER' }]]) {
    assert.equal(call(api, 'PUT', payload(first, placements)).status, 400);
  }
  assert.deepEqual(call(api).body.cards, first.cards);
});

test('manual response canonicalizes card position/order and rejects null entries without throwing', () => {
  const api = fixture(); const first = call(api).body;
  assert.equal(call(api, 'PUT', payload(first, [null])).status, 400);
  const reversed = call(api, 'PUT', payload(first, [...cards].reverse()));
  assert.equal(reversed.status, 200); assert.deepEqual(reversed.body.cards, cards);
});
test('mock source advancement agrees across layout, list, source detail and version APIs', async () => {
  const { createDepthFixture } = await import('./mock-depth.mjs');
  let response;
  const mock = createDepthFixture((_, status, body) => { response = { status, body: structuredClone(body) }; });
  async function request(path, method = 'GET', body = null) {
    await mock.handle({ method }, {}, new URL(path, 'http://fixture'), body ? JSON.stringify(body) : '', null);
    return response;
  }
  mock.reset({ scenario: 'success' });
  const first = (await request('/api/depth-charts/teams/1/layout')).body;
  assert.equal((await request('/api/depth-charts/teams/1/layout', 'PUT', payload(first, first.cards))).status, 200);
  mock.reset({ depthLayoutSourceVersion: 3 });
  const updated = (await request('/api/depth-charts/teams/1/layout')).body;
  assert.equal(updated.currentSourceVersionId, 3); assert.equal(updated.baseSourceVersionId, 2); assert.equal(updated.newSourceAvailable, true);
  assert.equal((await request('/api/depth-charts/teams/1')).body.version.versionId, 3);
  assert.equal((await request('/api/depth-charts/teams/1/versions')).body[0].versionId, 3);
  assert.equal((await request('/api/depth-charts?seasonEndYear=2023&team=LAL')).body.items[0].currentVersionId, 3);
});
