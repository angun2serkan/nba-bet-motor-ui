import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrapeRequest } from '../src/format.js';
import { createApi } from '../src/api.js';
import { parseRoute, paths, routeHref } from '../src/routes.js';
import { applySourceSuggestions, canRetryNbaRun, createSourceImportEditor, reconcileSourceImportEditor, sourceResolveRequest,
  storeSourceImportEditor, subscribeSourceImportEditor, turkeyTime } from '../src/sourceImports.js';
import { createNbaFixture } from './mock-nba.mjs';
import { createListingFixture, fixtureRunDetail } from './mock-api.mjs';

const sourceUrl = 'https://www.nba.com/game/hou-vs-okc-0022500001/box-score';
const fixture = () => { const value = createNbaFixture(); value.reset({ scenario: 'nba' }); return value; };
const get = (value, path) => value.handle('GET', new URL(`http://fixture${path}`), null);
const detail = () => get(fixture(), '/api/source-imports/101').body;
const selected = () => {
  const editor = applySourceSuggestions(createSourceImportEditor(detail()));
  return { ...editor, players: { ...editor.players, 203: 'new' }, reason: 'NBA kimlikleri ve iki takım kontrol edildi.' };
};
test('NBA manual requests carry their provider and URL, with no invented date interval', () => {
  assert.deepEqual(scrapeRequest({ provider: 'nba', seasonEndYear: 2026, sourceGameUrl: ` ${sourceUrl}/ `, mode: 'daily', fromDate: 'bad' }),
    { provider: 'nba', seasonEndYear: 2026, sourceGameUrl: sourceUrl, mode: 'manual' });
  for (const url of ['', 'http://www.nba.com/game/hou-vs-okc-0022500001/box-score', 'https://www.nba.com.evil.test/game/hou-vs-okc-0022500001/box-score',
    'https://x@www.nba.com/game/hou-vs-okc-0022500001/box-score', `${sourceUrl}?redirect=other`, sourceUrl.replace('box-score', 'videos')])
    assert.throws(() => scrapeRequest({ provider: 'nba', seasonEndYear: 2026, sourceGameUrl: url }), /NBA/);
  assert.throws(() => scrapeRequest({ provider: 'other', seasonEndYear: 2026 }), /kaynak/);
});
test('failed NBA page reads can be retried without a discovered tracking row; other run states cannot', () => {
  const run = { provider: 'nba', status: 'failed', progress: { failedGames: 1 } };
  assert.equal(canRetryNbaRun(run), true);
  for (const changed of [{ provider: 'basketball_reference' }, { status: 'running' }, { status: 'succeeded' }, { status: 'partial' }, { progress: { failedGames: 0 } }])
    assert.equal(canRetryNbaRun({ ...run, ...changed }), false);
  assert.equal(canRetryNbaRun(null), false);
});
test('mock run snapshots belong to the selected attempt rather than the latest run or its parent', () => {
  const failed = { runId: 1, provider: 'nba', sourceGameUrl: sourceUrl, status: 'failed', errorText: 'Box score request failed (HTTP 403).' };
  const recovered = { ...failed, runId: 2, status: 'succeeded', errorText: null };
  assert.equal(fixtureRunDetail(failed).sourceSnapshots[0].httpStatus, 403);
  assert.equal(fixtureRunDetail(recovered).sourceSnapshots[0].httpStatus, 200);
  assert.equal(fixtureRunDetail(recovered).sourceSnapshots[0].url, sourceUrl);
  assert.equal(fixtureRunDetail(recovered).sourceSnapshots[0].errorText, undefined);
  assert.deepEqual(fixtureRunDetail({ ...recovered, status: 'running' }).sourceSnapshots, []);
  assert.equal(fixtureRunDetail(failed).sourceSnapshots[0].httpStatus, 403, 'old failure remains visible after recovery');
});
test('source timestamps use Istanbul explicitly while the NBA calendar day stays unchanged', () => {
  assert.match(turkeyTime('2025-10-22T00:00:00Z'), /22\.10\.2025.*03:00/);
  assert.match(turkeyTime('2025-01-02T23:30:00Z'), /0?3\.01\.2025.*02:30/);
  assert.equal(turkeyTime(null), '—'); assert.equal(turkeyTime('bad'), '—');
  const source = detail().source;
  turkeyTime(source.scheduledStartAt);
  assert.equal(source.gameDate, '2025-10-21');
});
test('identity suggestions are not selected on load and never implicitly create a player', () => {
  const editor = createSourceImportEditor(detail());
  assert.deepEqual(Object.values(editor.teams), ['', '']); assert.deepEqual(Object.values(editor.players), ['', '']);
  assert.equal(editor.dirty, false);
  const suggested = applySourceSuggestions(editor);
  assert.deepEqual(Object.values(suggested.teams), ['team:1', 'team:2']);
  assert.equal(suggested.players['201'], 'player:1'); assert.equal(suggested.players['203'], '');
  assert.equal(suggested.dirty, true); assert.deepEqual(Object.values(editor.players), ['', '']);
});
test('resolve requires explicit complete IDs or new-player choices and a human reason', () => {
  const editor = selected();
  assert.deepEqual(sourceResolveRequest(editor), { version: 1,
    players: [{ sourcePlayerId: '201', playerId: 1, createNew: false }, { sourcePlayerId: '203', playerId: null, createNew: true }],
    teams: [{ sourceTeamId: '1610612745', teamSeasonId: 1, franchiseId: null }, { sourceTeamId: '1610612760', teamSeasonId: 2, franchiseId: null }],
    reason: editor.reason, publishConflicts: false });
  assert.throws(() => sourceResolveRequest({ ...editor, reason: '  ' }), /gerekçe/);
  assert.throws(() => sourceResolveRequest({ ...editor, players: { ...editor.players, 203: '' } }), /Yeni oyuncu/);
  assert.throws(() => sourceResolveRequest({ ...editor, players: { ...editor.players, 203: 'player:999' } }), /eşleşmiyor/);
  assert.throws(() => sourceResolveRequest({ ...editor, teams: { ...editor.teams, 1610612745: '' } }), /franchise seçin/);
  const createdTeam = sourceResolveRequest({ ...editor, teams: { ...editor.teams, 1610612745: 'franchise:1' } }).teams[0];
  assert.deepEqual(createdTeam, { sourceTeamId: '1610612745', teamSeasonId: null, franchiseId: 1 });
});
test('known external identities and approved manual data cannot be silently replaced', () => {
  const resolved = createSourceImportEditor(get(fixture(), '/api/source-imports/103').body);
  resolved.reason = 'Kaynak farkları kontrol edildi.';
  assert.equal(sourceResolveRequest(resolved).publishConflicts, false);
  assert.throws(() => sourceResolveRequest({ ...resolved, publishConflicts: true }), /Onaylı/);
  assert.throws(() => sourceResolveRequest({ ...resolved, players: { ...resolved.players, 201: 'new' } }), /başka oyuncuya/);
  assert.throws(() => sourceResolveRequest({ ...resolved, teams: { ...resolved.teams, 1610612745: 'franchise:2' } }), /başka takıma/);
});
test('a newer import version preserves unsaved mappings until an explicit reload', () => {
  const editor = selected();
  const newer = structuredClone(editor.detail); newer.summary.version++;
  const reconciled = reconcileSourceImportEditor(editor, newer);
  assert.deepEqual(reconciled.players, editor.players); assert.equal(reconciled.reason, editor.reason);
  assert.equal(reconciled.serverUpdate.summary.version, 2);
  assert.throws(() => sourceResolveRequest(reconciled), /Güncel kaydı/);
  assert.equal(reconcileSourceImportEditor({ ...editor, dirty: false }, newer).detail.summary.version, 2);
  const pending = { ...editor, pending: true };
  assert.equal(reconcileSourceImportEditor(pending, editor.detail), pending);
  const protectedDetail = { ...editor.detail, hasApprovedReview: true };
  const approved = reconcileSourceImportEditor({ ...editor, publishConflicts: true }, protectedDetail);
  assert.equal(approved.serverUpdate.hasApprovedReview, true); assert.equal(approved.publishConflicts, false);
  const accepted = createSourceImportEditor(newer);
  assert.equal(reconcileSourceImportEditor(accepted, editor.detail), accepted, 'a delayed read must not roll back a successful resolve');
});
test('BRef aliases are sent only after explicit entry and do not reassign a terminal player', () => {
  const value = fixture();
  const editor = createSourceImportEditor(get(value, '/api/source-imports/102').body);
  editor.reason = 'NBA kaynak farkları kontrol edildi.'; editor.publishConflicts = true;
  const published = value.handle('POST', new URL('http://fixture/api/source-imports/102/resolve'), sourceResolveRequest(editor)).body;
  const terminal = createSourceImportEditor(published);
  terminal.reason = 'BRef oyuncu sayfasındaki kimlik doğrulandı.';
  terminal.brefPlayerIds = { 201: 'demoab01' };
  const request = sourceResolveRequest(terminal);
  assert.equal(request.players[0].brefPlayerId, 'demoab01'); assert.equal(Object.hasOwn(request.players[1], 'brefPlayerId'), false);
  const result = value.handle('POST', new URL('http://fixture/api/source-imports/102/resolve'), request);
  assert.equal(result.status, 200); assert.equal(result.body.summary.status, 'published');
  assert.equal(result.body.players[0].playerId, terminal.detail.players[0].playerId);
  assert.equal(result.body.players[0].candidates[0].code, 'demoab01');
  assert.deepEqual(result.body.source, published.source);
  assert.throws(() => sourceResolveRequest({ ...terminal, brefPlayerIds: { 201: 'https://www.basketball-reference.com/' } }), /kısa oyuncu kimliği/);
  const collision = { ...request, version: result.body.summary.version, players: request.players.map(row => row.sourcePlayerId === '201' ? { ...row, brefPlayerId: 'changed01' } : row) };
  assert.equal(value.handle('POST', new URL('http://fixture/api/source-imports/102/resolve'), collision).status, 409);
});
test('source editor cache notifies only the selected import and survives navigation', () => {
  const cache = new Map(), values = [];
  const unsubscribe = subscribeSourceImportEditor(cache, 101, value => values.push(value));
  storeSourceImportEditor(cache, 102, selected()); assert.equal(values.length, 0);
  const editor = selected(); storeSourceImportEditor(cache, 101, editor);
  assert.equal(values[0], editor); unsubscribe();
  storeSourceImportEditor(cache, 101, { ...editor, pending: true }); assert.equal(values.length, 1);
  assert.equal(cache.get(101).pending, true);
});
test('provider and source-review URL state keeps independent lists and canonical game IDs', () => {
  const query = { tab: 'source-imports', importId: 101, importStatus: 'pending_identity', importPage: 2, importPageSize: 50,
    reviewId: 9, team: 'HOU', page: 3, pageSize: 100 };
  const route = parseRoute(routeHref(paths.reviews, query));
  for (const [field, value] of Object.entries(query)) assert.equal(route.query[field], value);
  const game = parseRoute(routeHref(paths.boxScores, { provider: 'nba', gameId: 1, sourceImportId: 102, scopeNo: 4, page: 2 }));
  assert.equal(game.query.gameId, 1); assert.equal(game.query.provider, 'nba'); assert.equal(game.query.sourceImportId, 102);
  const invalid = parseRoute('#/list/reviews?tab=other&importStatus=bad&importPage=-1&importPageSize=500&importId=x');
  assert.equal(invalid.query.tab, ''); assert.equal(invalid.query.importStatus, ''); assert.equal(invalid.query.importPage, 1); assert.equal(invalid.query.importPageSize, 25); assert.equal(invalid.query.importId, null);
});
test('source-import API reads are abortable and resolve keeps explicit version/mappings', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({}); };
  try {
    const api = createApi('http://fixture'), controller = new AbortController(), body = sourceResolveRequest(selected());
    await api.sourceImports({ status: 'pending_identity', page: 2, pageSize: 50 }, controller.signal);
    await api.sourceImport(101, controller.signal); await api.resolveSourceImport(101, body); await api.gameSources(1, controller.signal);
    assert.equal(calls[0].url, 'http://fixture/api/source-imports?status=pending_identity&page=2&pageSize=50');
    assert.equal(calls[0].options.signal, controller.signal); assert.equal(calls[1].options.signal, controller.signal);
    assert.equal(calls[2].url, 'http://fixture/api/source-imports/101/resolve'); assert.equal(calls[2].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[2].options.body), body); assert.equal(calls[3].url, 'http://fixture/api/games/1/sources');
    for (const [status, title] of [[409, 'Source import changed'], [400, 'Invalid source import']]) {
      globalThis.fetch = async () => Response.json({ title, detail: 'Kaynak seçimleri değişti.' }, { status });
      await assert.rejects(api.resolveSourceImport(101, body), error => error.status === status && error.message === 'Kaynak seçimleri değişti.');
    }
  } finally { globalThis.fetch = original; }
});
test('source fixture enforces version and approved review guards and stages conflicts', () => {
  const value = fixture(), endpoint = new URL('http://fixture/api/source-imports/102/resolve');
  const editor = createSourceImportEditor(get(value, '/api/source-imports/102').body); editor.reason = 'İki kaynağın farkları kontrol edildi.';
  const body = sourceResolveRequest(editor);
  assert.equal(value.handle('POST', endpoint, { ...body, version: 0 }).status, 409);
  assert.equal(value.handle('POST', endpoint, body).body.summary.status, 'conflict');
  assert.equal(value.handle('POST', endpoint, { ...body, version: 2, publishConflicts: true }).body.summary.status, 'published');
  assert.equal(value.handle('POST', new URL('http://fixture/api/source-imports/103/resolve'), { ...body, publishConflicts: true }).status, 409);
});
test('both providers share one canonical list row and provider filtering precedes pagination', () => {
  const imports = fixture(), listing = createListingFixture();
  const context = { scenario: 'listing', available: true, nbaSources: imports.sources(1) };
  const nba = listing.handle('GET', new URL('http://fixture/api/box-scores?provider=nba&page=1&pageSize=25'), null, context);
  assert.equal(nba.body.total, 1); assert.equal(nba.body.items[0].gameId, 1);
  assert.deepEqual(nba.body.items[0].sources, ['basketball_reference', 'nba']);
  const all = listing.handle('GET', new URL('http://fixture/api/box-scores?page=1&pageSize=100'), null, context);
  assert.equal(all.body.total, 72); assert.equal(all.body.items.filter(row => row.gameId === 1).length, 1);
});
