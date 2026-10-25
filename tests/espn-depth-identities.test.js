import test from 'node:test';
import assert from 'node:assert/strict';
import { createEspnDepthBindings, espnDepthBindingRequest } from '../src/espnDepthIdentities.js';
import { createApi } from '../src/api.js';

const team = { teamSeasonId: 12, sourceSnapshotId: 20, report: { teamSeasonId: null, teamIsBound: false,
  teamCandidates: [{ teamSeasonId: 12, name: 'Lakers', brefCode: 'LAL' }], players: [
    { espnAthleteId: '10', fullName: 'Oyuncu A', playerId: null, candidates: [{ playerId: 1, fullName: 'Oyuncu A' }] },
    { espnAthleteId: '11', fullName: 'Oyuncu B', playerId: 2, candidates: [] },
    { espnAthleteId: '12', fullName: 'Yeni oyuncu', playerId: null, candidates: [] },
  ] } };

test('ESPN candidates remain unselected while existing external identities remain fixed', () => {
  const draft = createEspnDepthBindings(team);
  assert.equal(draft.teamSeasonId, ''); assert.equal(draft.players['10'], ''); assert.equal(draft.players['11'], 2);
  assert.equal(draft.players['12'], ''); assert.equal(draft.expectedSnapshotId, 20);
  assert.throws(() => espnDepthBindingRequest(team, draft), /Takım/);
});
test('ESPN binding requires explicit player choices, source snapshot and a reason', () => {
  const draft = { ...createEspnDepthBindings(team), teamSeasonId: '12', players: { '10': '1', '11': 2, '12': 'new' }, reason: ' Doğrulandı ' };
  assert.deepEqual(espnDepthBindingRequest(team, draft), { expectedSnapshotId: 20, bindings: { teamSeasonId: 12,
    players: [{ espnAthleteId: '10', playerId: 1, createNew: false }, { espnAthleteId: '11', playerId: 2, createNew: false }, { espnAthleteId: '12', playerId: null, createNew: true }], reason: 'Doğrulandı' } });
  assert.throws(() => espnDepthBindingRequest(team, { ...draft, reason: '' }), /gerekçe/);
  assert.throws(() => espnDepthBindingRequest(team, { ...draft, reason: 'test' }), /5–2000/);
  assert.throws(() => espnDepthBindingRequest(team, { ...draft, reason: 'x'.repeat(2001) }), /5–2000/);
  assert.throws(() => espnDepthBindingRequest(team, { ...draft, players: { ...draft.players, '10': 'new' } }), /mevcut oyuncu/);
  assert.throws(() => espnDepthBindingRequest(team, { ...draft, expectedSnapshotId: 21 }), /Kaynak değişti/);
  const rebound = structuredClone(team); rebound.report.players[0].playerId = 1;
  assert.throws(() => espnDepthBindingRequest(rebound, draft), /Kaynak değişti/);
  assert.throws(() => espnDepthBindingRequest(team, { ...draft, players: { ...draft.players, '11': 'new' } }), /değiştirilemez/);
  assert.throws(() => espnDepthBindingRequest(team, { ...draft, players: { ...draft.players, '10': 999 } }), /Oyuncu A/);
});
test('ESPN identity API retains the run/team/snapshot and exposes structured conflicts', async () => {
  const original = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ teams: [] }); };
  try {
    const api = createApi(); const controller = new AbortController();
    await api.depthIdentities(30, controller.signal);
    assert.equal(calls[0].url, '/api/depth-charts/runs/30/identities'); assert.equal(calls[0].options.signal, controller.signal);
    await api.bindDepthIdentities(30, 12, { expectedSnapshotId: 20, bindings: { reason: 'Kontrol' } });
    assert.equal(calls[1].url, '/api/depth-charts/runs/30/teams/12/identities');
    assert.deepEqual(JSON.parse(calls[1].options.body), { expectedSnapshotId: 20, bindings: { reason: 'Kontrol' } });
    globalThis.fetch = async () => Response.json({ title: 'ESPN depth identities changed', detail: 'Kaynak farklı.' }, { status: 409 });
    await assert.rejects(api.bindDepthIdentities(30, 12, {}), /Kaynak farklı/);
  } finally { globalThis.fetch = original; }
});
test('ESPN mock source and layout both retain a missing second preference and repeated players', async () => {
  const { createDepthFixture } = await import('./mock-depth.mjs'); let response;
  const mock = createDepthFixture((_, status, body) => { response = { status, body }; });
  mock.reset({ scenario: 'depth-espn' });
  const get = path => mock.handle({ method: 'GET' }, {}, new URL(path, 'http://test'), '', null);
  await get('/api/depth-charts/teams/121/layout');
  assert.equal(response.status, 200); assert.equal(response.body.provider, 'espn');
  assert.match(response.body.sourceUrl, /espn\.com/);
  assert.deepEqual(response.body.cards.filter(card => card.positionCode === 'PG').map(card => card.order), [1, 3]);
  assert.equal(response.body.cards.filter(card => card.playerId === 1).length, 2);
  await get('/api/depth-charts/teams/121');
  assert.deepEqual(response.body.entries.filter(card => card.positionCode === 'PG').map(card => card.sourceOrder), [1, 3]);
});
