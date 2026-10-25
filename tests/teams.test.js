import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { parseRoute, paths, routeHref } from '../src/routes.js';
import { acceptTeamSeasonResponse, compactDepthRows, gameSummary, sameTeamSelection } from '../src/teams.js';
import { changeLayoutCards, copyLayoutCard, createLayoutEditor, storeLayoutEditor } from '../src/depthLayout.js';
import { readSidebarPreference, writeSidebarPreference } from '../src/sidebar.js';
import { createTeamsFixture } from './mock-teams.mjs';
import { createDepthFixture } from './mock-depth.mjs';

const cards = [
  { cardId: '00000000-0000-4000-8000-000000000001', playerId: 41, playerName: 'Same Player', positionCode: 'PG', order: 1 },
  { cardId: '00000000-0000-4000-8000-000000000002', playerId: 42, playerName: 'Another Player', positionCode: 'PG', order: 3 },
  { cardId: '00000000-0000-4000-8000-000000000003', playerId: 41, playerName: 'Same Player', positionCode: 'SG', order: 1 },
];
const layout = () => ({ team: { teamSeasonId: 121, seasonEndYear: 2027, teamName: 'Los Angeles Lakers' }, provider: 'espn', mode: 'source',
  layoutRevisionId: null, currentSourceVersionId: 2, baseSourceVersionId: 2, cards: structuredClone(cards), sourceCards: structuredClone(cards) });
const selection = { franchiseId: 1, seasonEndYear: '2027', page: 1, pageSize: 5 };
const response = () => ({ team: { franchiseId: 1, teamSeasonId: 121, seasonEndYear: 2027 }, selectedSeasonEndYear: 2027, depthChart: layout(), games: { items: [], total: 0, page: 1, pageSize: 5 } });

test('team and game links retain one shared season, page and page size without changing legacy defaults', () => {
  const team = { ...selection, page: 3, pageSize: 10, versionId: 15 };
  const detail = parseRoute(routeHref(paths.gameDetail, { ...team, gameId: 91, scopeNo: 2, sourceImportId: 14 }));
  assert.equal(detail.path, paths.gameDetail);
  assert.deepEqual(detail.query, { ...team, gameId: 91, scopeNo: 2, sourceImportId: 14, returnTo: '' });
  assert.deepEqual(parseRoute(routeHref(paths.teamDetail, detail.query)).query, team);
  assert.equal(parseRoute('#/teams/detail?franchiseId=1').query.pageSize, 5);
  assert.equal(parseRoute('#/teams/detail?franchiseId=1&pageSize=50').query.pageSize, 5);
  assert.equal(parseRoute('#/teams/detail?franchiseId=1&pageSize=25').query.pageSize, 25);
  assert.equal(parseRoute('#/list/box-scores?pageSize=5').query.pageSize, 25);
  assert.equal(sameTeamSelection(selection, { ...selection, seasonEndYear: 2027 }), true);
  assert.equal(sameTeamSelection(selection, { ...selection, seasonEndYear: '2026' }), false);
});

test('team API uses canonical franchise and one abortable combined read for depth and paginated games', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ items: [] }); };
  try {
    const api = createApi('http://localhost:5080/'), controller = new AbortController();
    await api.teams(controller.signal);
    await api.teamSeason(21, 2027, { page: 2, pageSize: 5 }, controller.signal);
    assert.equal(calls[0].url, 'http://localhost:5080/api/teams');
    assert.equal(calls[1].url, 'http://localhost:5080/api/teams/21/seasons/2027?page=2&pageSize=5');
    assert.equal(calls[1].options.signal, controller.signal);
    assert.equal(calls.length, 2);
  } finally { globalThis.fetch = original; }
});

test('a team response cannot combine a different franchise, season, layout or game page', () => {
  for (const mutate of [value => { value.team.franchiseId = 2; }, value => { value.selectedSeasonEndYear = 2026; },
    value => { value.team.seasonEndYear = 2026; }, value => { value.depthChart.team.teamSeasonId = 151; },
    value => { value.games.page = 2; }, value => { value.games.pageSize = 25; }]) {
    const value = response(), cache = new Map(); mutate(value);
    assert.throws(() => acceptTeamSeasonResponse(value, selection, cache, new Map()), /eşleşmiyor/);
    assert.equal(cache.size, 0);
  }
  const value = response(); value.depthChart = null;
  assert.equal(acceptTeamSeasonResponse(value, selection, new Map(), new Map()), value);
});

test('pagination refresh preserves an unsaved copied card and cannot roll back a save completed during the read', () => {
  const cache = new Map();
  acceptTeamSeasonResponse(response(), selection, cache, new Map());
  const baseline = cache.get(121).baseline;
  const changed = changeLayoutCards(cache.get(121), copyLayoutCard(cache.get(121).cards, cards[0].cardId, '00000000-0000-4000-8000-000000000004'));
  storeLayoutEditor(cache, 121, changed);
  acceptTeamSeasonResponse(response(), selection, cache, new Map([[121, baseline]]));
  assert.equal(cache.get(121).cards.length, 4);
  assert.equal(cache.get(121).dirty, true);
  const saved = { ...layout(), mode: 'manual', layoutRevisionId: 9, cards: cache.get(121).cards };
  storeLayoutEditor(cache, 121, createLayoutEditor(saved));
  acceptTeamSeasonResponse(response(), selection, cache, new Map([[121, baseline]]));
  assert.equal(cache.get(121).baseline.layoutRevisionId, 9);
  assert.equal(cache.get(121).cards.length, 4);
});

test('a changed shared source blocks stale editing while leaving other team-season drafts independent', () => {
  const cache = new Map(), initial = response();
  acceptTeamSeasonResponse(initial, selection, cache, new Map());
  const baseline = cache.get(121).baseline;
  const changed = changeLayoutCards(cache.get(121), copyLayoutCard(cards, cards[0].cardId, '00000000-0000-4000-8000-000000000004'));
  storeLayoutEditor(cache, 121, changed);
  cache.set(91, { separateSeason: true });
  const updated = response(); updated.depthChart.currentSourceVersionId = 3;
  acceptTeamSeasonResponse(updated, selection, cache, new Map([[121, baseline]]));
  assert.equal(cache.get(121).serverUpdate.currentSourceVersionId, 3);
  assert.equal(cache.get(121).cards.length, 4);
  assert.deepEqual(cache.get(91), { separateSeason: true });
});

test('compact depth ranks preserve gaps, duplicate occurrences and manual ranks beyond fifth', () => {
  assert.deepEqual(compactDepthRows(cards), [1, 2, 3, 4, 5]);
  const seven = [...cards, { ...cards[0], cardId: 'extra', order: 7 }];
  assert.deepEqual(compactDepthRows(seven), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(seven.filter(card => card.playerId === 41).length, 3);
  assert.equal(seven.find(card => card.playerId === 42).order, 3);
  assert.deepEqual(compactDepthRows([]), [1, 2, 3, 4, 5]);
});

test('team fixture lists a franchise once and returns exact-season newest-first paginated games with shared layout', () => {
  const depth = createDepthFixture(() => {}); depth.reset({ scenario: 'teams' });
  const fixture = createTeamsFixture({ getLayout: id => depth.readLayout(id) });
  const read = path => fixture.handle('GET', new URL(`http://test${path}`));
  const teams = read('/api/teams').body;
  assert.equal(teams.defaultSeasonEndYear, 2027);
  assert.equal(new Set(teams.items.map(team => team.franchiseId)).size, teams.items.length);
  assert.equal(teams.items[0].name, 'Boston Celtics');
  const first = read('/api/teams/1/seasons/2027').body;
  const second = read('/api/teams/1/seasons/2027?page=2&pageSize=5').body;
  assert.equal(first.games.items.length, 5); assert.equal(first.games.total, 17);
  assert.equal(first.depthChart.team.teamSeasonId, first.team.teamSeasonId);
  assert(first.games.items.every(game => !second.games.items.some(other => other.gameId === game.gameId)));
  assert(first.games.items.at(-1).gameDate > second.games.items[0].gameDate);
  const past = read('/api/teams/1/seasons/2026').body;
  assert.equal(past.selectedSeasonEndYear, 2026); assert.equal(past.depthChart, null);
  assert(past.games.items.every(game => game.gameDate.startsWith('2025-')));
  assert.equal(read('/api/teams/1/seasons/2027?pageSize=100').status, 400);
});

test('game headings derive scores and sides from canonical detail rather than a team page cache', () => {
  assert.deepEqual(gameSummary({ game: { gameDate: '2026-10-22', overtimeCount: 1 }, teams: [
    { side: 'home', name: 'Philadelphia 76ers', reportedScore: 114 }, { side: 'away', name: 'Cleveland Cavaliers', reportedScore: 106 },
  ] }, 61), { gameId: 61, gameDate: '2026-10-22', overtimeCount: 1, awayTeam: 'Cleveland Cavaliers', homeTeam: 'Philadelphia 76ers', awayScore: 106, homeScore: 114 });
});

test('desktop sidebar preference tolerates unavailable storage', () => {
  const values = new Map(), storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readSidebarPreference(storage), false);
  writeSidebarPreference(storage, true); assert.equal(readSidebarPreference(storage), true);
  writeSidebarPreference(storage, false); assert.equal(readSidebarPreference(storage), false);
  const blocked = { getItem() { throw new Error('disabled'); }, setItem() { throw new Error('disabled'); } };
  assert.equal(readSidebarPreference(blocked), false); assert.doesNotThrow(() => writeSidebarPreference(blocked, true));
});
