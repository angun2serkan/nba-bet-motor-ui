import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { detailReturnRoute, normalizeReturnTo, parseRoute, paths, routeHref } from '../src/routes.js';
import { acceptPlayerSeasonResponse, coverageText, playerGameQuery, playerSeasonPatch, playerSelection, playerStat, samePlayerSelection, teamEvidence } from '../src/players.js';
import { createPlayersFixture } from './mock-players.mjs';

const selection = { playerId: 1, seasonEndYear: '2027', teamSeasonId: null, page: 1, pageSize: 10 };
const fixture = createPlayersFixture();
const read = path => fixture.handle('GET', new URL(`http://test${path}`));

test('players have separate bounded list and game-log pagination and filter state', () => {
  const list = parseRoute('#/players?seasonEndYear=2027&teamSeasonId=121&search=Luka&page=2&pageSize=50').query;
  assert.deepEqual(list, { seasonEndYear: '2027', teamSeasonId: 121, search: 'Luka', page: 2, pageSize: 50 });
  assert.equal(parseRoute('#/players').query.pageSize, 25);
  assert.equal(parseRoute('#/players/detail?playerId=1').query.pageSize, 10);
  assert.equal(parseRoute('#/players/detail?playerId=1&pageSize=50').query.pageSize, 50);
  assert.equal(parseRoute('#/players/detail?playerId=oops&page=-5&pageSize=100&teamSeasonId=-1').query.playerId, null);
  assert.equal(parseRoute('#/players/detail?pageSize=100').query.pageSize, 10);
  assert.equal(parseRoute('#/players?search=' + 'x'.repeat(150)).query.search.length, 100);
  assert.deepEqual(playerSeasonPatch(2026), { seasonEndYear: '2026', teamSeasonId: null, page: 1 });
  assert.deepEqual(playerSelection({ ...selection, returnTo: '#/teams', gameId: 8 }), selection);
});

test('profile-game-profile return preserves exact player filters and does not confuse player and franchise identities', () => {
  const team = routeHref(paths.teamDetail, { franchiseId: 1, seasonEndYear: '2027', page: 3, pageSize: 5, versionId: 2 });
  const player = { ...selection, playerId: 1, teamSeasonId: 122, page: 2, pageSize: 25, returnTo: team };
  const game = parseRoute(routeHref(paths.gameDetail, playerGameQuery(player, 1500)));
  assert.equal(game.query.franchiseId, null);
  const returned = detailReturnRoute(game.query);
  assert.equal(returned.path, paths.playerDetail);
  assert.deepEqual(returned.query, player);
  assert.equal(parseRoute(returned.query.returnTo).path, paths.teamDetail);
  assert.equal(parseRoute(returned.query.returnTo).query.page, 3);
  assert.equal(detailReturnRoute({ franchiseId: 12 }).path, paths.teamDetail);
  assert.equal(detailReturnRoute({}).path, paths.boxScores);
});

test('game-origin profile return retains actual historical season and scope plus team origin', () => {
  const origin = routeHref(paths.teamDetail, { franchiseId: 20, seasonEndYear: '2026', page: 2, pageSize: 10 });
  const game = routeHref(paths.gameDetail, { gameId: 14, seasonEndYear: '2026', scopeNo: 3, sourceImportId: 9, returnTo: origin });
  const player = parseRoute(routeHref(paths.playerDetail, { playerId: 8, seasonEndYear: '2026', returnTo: game }));
  const returned = parseRoute(player.query.returnTo);
  assert.equal(returned.path, paths.gameDetail);
  assert.equal(returned.query.gameId, 14); assert.equal(returned.query.scopeNo, 3);
  assert.equal(returned.query.sourceImportId, 9); assert.equal(returned.query.seasonEndYear, '2026');
  assert.equal(parseRoute(returned.query.returnTo).query.franchiseId, 20);
});

test('return contexts reject external and unknown URLs, bound nested cycles and normalize unsafe IDs', () => {
  for (const value of ['https://evil.test', 'javascript:alert(1)', '//evil.test', '#/unknown', '#/scrape/box-scores', '#/players?' + 'x'.repeat(6000)]) assert.equal(normalizeReturnTo(value), '');
  assert.equal(parseRoute(normalizeReturnTo('#/players/detail?playerId=-4&page=-1&teamSeasonId=oops')).query.playerId, null);
  let context = '#/teams';
  for (let index = 0; index < 20; index++) context = routeHref(paths.playerDetail, { ...selection, returnTo: context });
  assert(context.length < 2000);
  let depth = 0, current = parseRoute(context);
  while (current.query.returnTo) { depth++; current = parseRoute(current.query.returnTo); }
  assert(depth <= 3);
});

test('players API sends exact canonical team-season and only one abortable combined profile read', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ items: [] }); };
  try {
    const api = createApi('http://localhost:5080/'), controller = new AbortController();
    await api.players({ search: 'Luka & LeBron', seasonEndYear: 2027, teamSeasonId: 121, page: 2, pageSize: 25 }, controller.signal);
    await api.playerSeason(1, 2027, { teamSeasonId: 122, page: 3, pageSize: 10 }, controller.signal);
    assert.equal(calls[0].url.pathname, '/api/players'); assert.equal(calls[0].url.searchParams.get('search'), 'Luka & LeBron');
    assert.equal(calls[0].url.searchParams.get('teamSeasonId'), '121');
    assert.equal(calls[1].url.pathname, '/api/players/1/seasons/2027');
    assert.equal(calls[1].url.searchParams.get('teamSeasonId'), '122'); assert.equal(calls[1].url.searchParams.get('page'), '3');
    assert.equal(calls[1].options.signal, controller.signal); assert.equal(calls.length, 2);
    await api.playerSeason(1, 2026, {}, controller.signal);
    assert.equal(calls[2].url.searchParams.has('teamSeasonId'), false); assert.equal(calls[2].url.searchParams.get('pageSize'), '10');
  } finally { globalThis.fetch = original; }
});

test('one profile snapshot rejects wrong player, season, team and pagination and allows empty seasons', () => {
  const value = read('/api/players/1/seasons/2027').body;
  assert.equal(acceptPlayerSeasonResponse(value, selection), value);
  for (const mutate of [x => { x.player.playerId = 2; }, x => { x.selectedSeasonEndYear = 2026; }, x => { x.selectedTeamSeasonId = 121; }, x => { x.gameLog.page = 2; }, x => { x.gameLog.pageSize = 25; }]) {
    const changed = structuredClone(value); mutate(changed);
    assert.throws(() => acceptPlayerSeasonResponse(changed, selection), /eşleşmiyor/);
  }
  const teamSelection = { ...selection, teamSeasonId: 121 };
  assert.throws(() => acceptPlayerSeasonResponse({ ...value, selectedTeamSeasonId: 121 }, teamSelection), /eşleşmiyor/);
  const empty = read('/api/players/2/seasons/2027').body;
  assert.equal(acceptPlayerSeasonResponse(empty, { ...selection, playerId: 2 }).gameLog.total, 0);
  assert.equal(samePlayerSelection(selection, { ...selection, page: 2 }, false), true);
  assert.equal(samePlayerSelection(selection, { ...selection, teamSeasonId: 121 }, false), false);
});

test('missing summary fields stay unknown while real zeros and zero-attempt percentages remain distinct', () => {
  const value = read('/api/players/1/seasons/2027').body;
  assert.equal(playerStat(value.seasonSummary, 'ptsPerGame'), '—');
  assert.equal(value.seasonSummary.gamesPlayed, 12);
  assert.equal(coverageText(value.seasonSummary), '11 / 12 maçın temel box-score kaydı var.');
  assert.equal(playerStat(value.last5, 'ptsPerGame'), '22,6');
  assert.equal(playerStat(value.last5, 'fgPct'), '50%');
  const zero = read('/api/players/3/seasons/2027').body;
  assert.equal(playerStat(zero.seasonSummary, 'ptsPerGame'), '0');
  assert.equal(playerStat(zero.seasonSummary, 'fgPct'), '—');
  assert.equal(coverageText(read('/api/players/2/seasons/2027').body.seasonSummary), 'Oynanmış maç yok.');
});

test('fixture includes depth-only players once, applies membership filter before paging and separates transfers', () => {
  const first = read('/api/players').body, second = read('/api/players?page=2').body;
  assert.equal(first.total, 35); assert.equal(first.items.length, 25); assert.equal(second.items.length, 10);
  assert.equal(new Set([...first.items, ...second.items].map(item => item.playerId)).size, 35);
  const depthOnly = first.items.find(item => item.playerId === 2);
  assert.equal(depthOnly.teams[0].hasGames, false); assert.equal(depthOnly.teams[0].hasDepthChart, true);
  assert.equal(read('/api/players?teamSeasonId=122').body.total, 1);
  assert.equal(read('/api/players?search=Oyuncu%2035').body.total, 1);
  assert.equal(read('/api/players?seasonEndYear=2026').body.total, 2);
  assert.equal(read('/api/players/2/seasons/2026').body.teams.length, 0);
  const all = read('/api/players/1/seasons/2027').body;
  const filtered = read('/api/players/1/seasons/2027?teamSeasonId=122').body;
  assert.equal(filtered.gameLog.total, 3); assert.equal(filtered.seasonSummary.gamesPlayed, 2);
  assert.deepEqual(filtered.seasonHistory, all.seasonHistory);
  assert.equal(teamEvidence(depthOnly.teams[0]), 'ESPN depth chart');
});

test('recent summaries are independent of game pagination and ignore DNP/inactive appearances', () => {
  const first = read('/api/players/1/seasons/2027').body;
  const second = read('/api/players/1/seasons/2027?page=2').body;
  assert.equal(first.gameLog.items.length, 10); assert.equal(second.gameLog.items.length, 4);
  assert.deepEqual(second.seasonSummary, first.seasonSummary);
  assert.deepEqual(second.last5, first.last5); assert.deepEqual(second.last10, first.last10);
  assert.equal(first.last5.gamesPlayed, 5); assert.equal(first.last10.gamesPlayed, 10);
  assert.equal(first.gameLog.items[2].participationStatus, 'inactive'); assert.equal(first.gameLog.items[7].participationStatus, 'dnp');
  assert.equal(first.gameLog.items[2].pts, null);
  assert(first.gameLog.items.at(-1).gameDate > second.gameLog.items[0].gameDate);
  assert.equal(read('/api/players/1/seasons/2027?pageSize=100').status, 400);
});
