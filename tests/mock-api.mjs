// Synthetic browser-QA fixture. Only used when API_TARGET explicitly points to this server.
import http from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDepthFixture } from './mock-depth.mjs';
import { createTeamsFixture } from './mock-teams.mjs';
import { createPlayersFixture } from './mock-players.mjs';
import { createPlayerCardsFixture } from './mock-player-cards.mjs';
import { createAnnualCardsFixture } from './mock-annual-cards.mjs';
import { createHistoricalCardsFixture } from './mock-historical-cards.mjs';
import { createHistoricalInspectionFixture } from './mock-historical-inspection.mjs';
import { createNbaFixture } from './mock-nba.mjs';
import { localIssues, reviewFields } from '../src/reviews.js';
let scenario = 'success';
let available = false;
let nextId = 1;
let current = null;
let finishTimer;
let nbaAccessRecovered = false;
const requests = [];
const histories = new Map();
const tracked = new Map();
const trackingRow = (key, status, gameId = null) => ({ gameKey: key, brefGameId: key, gameId, gameDate: '2025-10-21',
  awayTeam: 'Houston Rockets', homeTeam: 'Oklahoma City Thunder', awayScore: 124, homeScore: 125, status,
  sourceUrl: 'https://www.basketball-reference.com/boxscores/202510210OKC.html',
  errorText: status === 'failed' ? `Deneme hatası: ${key}` : status === 'interrupted' ? 'İşlem durduruldu.' : null });
function summary(rows) {
  const count = status => rows.filter(row => row.status === status).length;
  const saved = count('succeeded'), alreadySaved = count('already_saved');
  return { total: rows.length, saved, alreadySaved, failed: count('failed'), pending: count('pending'),
    needsReview: count('needs_review'),
    processing: count('processing'), interrupted: count('interrupted'), notReady: count('not_ready'),
    savedTotal: saved + alreadySaved, unsavedTotal: rows.length - saved - alreadySaved };
}
const teams = [{ teamSeasonId: 1, name: 'Houston Rockets', brefCode: 'HOU', side: 'away', reportedScore: 124 },
  { teamSeasonId: 2, name: 'Oklahoma City Thunder', brefCode: 'OKC', side: 'home', reportedScore: 125 }];
const periods = [[30, 27, 22, 25, 11, 9], [27, 24, 24, 29, 11, 10]];
const scopes = Array.from({ length: 7 }, (_, scopeNo) => ({ gameId: 1, scopeNo, label: scopeNo === 0 ? 'GAME' : scopeNo < 5 ? `Q${scopeNo}` : `OT${scopeNo - 4}` }));
const basic = (scopeNo, team) => ({ secondsPlayed: scopeNo === 0 ? 2933 : 720, fgm: 12, fga: 24, fg3m: 5, fg3a: 8, ftm: 10, fta: 11,
  orb: 4, drb: 7, trb: 11, ast: 7, stl: 2, blk: 1, tov: 4, pf: 5,
  pts: scopeNo === 0 ? (team === 1 ? 124 : 125) : periods[team - 1][scopeNo - 1], plusMinus: -9, gameScore: -2.7, sourceSnapshotId: 3 });
const advanced = { pace: 92.8, tsRatio: 1.25, efgRatio: .5, tovRatio: .184, orbRatio: .331, usgRatio: .254, ftPerFga: .278, offensiveRating: 110.5, defensiveRating: 111, bpm: -4.3 };
function game(scopeNo) {
  const missing = scopeNo === 3;
  return { game: { gameId: 1, gameDate: '2025-10-21', attendance: 18203 }, scopeNo, scopeLabel: scopes[scopeNo].label, scopes,
    teams: teams.map(team => ({ ...team, basic: basic(scopeNo, team.teamSeasonId), advanced: scopeNo === 0 ? advanced : null })),
    players: [
      { playerId: 1, name: 'Deneme Oyuncusu A', brefPlayerId: 'demo01', teamSeasonId: 1, participationStatus: 'played', isStarter: true, basic: { ...basic(scopeNo, 1), pts: scopeNo === 0 ? 39 : 8 }, advanced: scopeNo === 0 ? advanced : null },
      { playerId: 2, name: 'Deneme Oyuncusu B', brefPlayerId: 'demo02', teamSeasonId: 1, participationStatus: 'dnp', isStarter: false, basic: null, advanced: null },
      { playerId: 3, name: 'Deneme Oyuncusu C', brefPlayerId: 'demo03', teamSeasonId: 2, participationStatus: 'played', isStarter: true, basic: { ...basic(scopeNo, 2), secondsPlayed: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, pts: 0, participatedInScope: true }, advanced: null },
    ], lineScores: teams.flatMap(team => periods[team.teamSeasonId - 1].map((pts, index) => ({ teamSeasonId: team.teamSeasonId, scopeNo: index + 1, pts }))),
    warnings: scenario === 'warnings' && scopeNo === 0 ? [{ warningId: 1, gameId: 1, teamSeasonId: 1, playerId: 1, scopeNo: 0, dataset: 'player_advanced', statistic: 'astRatio', sourceStatistic: 'ast_pct', rawValue: '-505.3', reason: 'negative_value', sourceSnapshotId: 3 }] : [],
    coverage: teams.flatMap(team => ['team_basic', 'player_basic', 'team_advanced', 'player_advanced'].map(dataset => ({ teamSeasonId: team.teamSeasonId, scopeNo, dataset,
      state: scopeNo > 0 && dataset.includes('advanced') || missing && team.teamSeasonId === 1 && dataset.includes('basic') ? 'unavailable' : 'available', sourceSnapshotId: 4 }))) };
}
const gameList = [{ gameId: 1, brefGameId: '202510210OKC', gameDate: '2025-10-21', awayTeam: teams[0].name, homeTeam: teams[1].name, awayScore: 124, homeScore: 125, overtimeCount: 2, status: 'final' }];

// Pure route fixture: importing this module for tests never opens a listening socket.
export function createListingFixture() {
  const clubs = [{ id: 1, name: 'Houston Rockets', code: 'HOU' }, { id: 2, name: 'Oklahoma City Thunder', code: 'OKC' },
    { id: 3, name: 'Boston Celtics', code: 'BOS' }, { id: 4, name: 'Los Angeles Lakers', code: 'LAL' },
    { id: 5, name: 'New York Knicks', code: 'NYK' }, { id: 6, name: '100% Percent Club', code: 'PCT' }];
  const allRows = Array.from({ length: 72 }, (_, index) => {
    const seasonEndYear = index < 48 ? 2026 : 2027;
    const away = clubs[index % clubs.length], home = clubs[(index + 1) % clubs.length];
    return { gameId: index + 1, brefGameId: index === 0 ? '202510210OKC' : `listing-${index + 1}`,
      seasonEndYear, gameDate: index === 0 ? '2025-10-21' : `${seasonEndYear - 1}-11-${String(index % 28 + 1).padStart(2, '0')}`,
      status: 'final', awayTeamSeasonId: away.id + (seasonEndYear === 2027 ? 10 : 0), awayTeam: away.name, awayBrefCode: away.code,
      homeTeamSeasonId: home.id + (seasonEndYear === 2027 ? 10 : 0), homeTeam: home.name, homeBrefCode: home.code,
      awayScore: index === 0 ? 100 : 100 + index % 20, homeScore: index === 0 ? 104 : 101 + index % 20,
      overtimeCount: 0, dataStatus: ['available', 'available', 'partial', 'missing'][index % 4], reviewId: null, reviewStatus: null };
  });
  const source = {
    game: { gameId: 1, seasonId: 1, brefGameId: '202510210OKC', gameDate: '2025-10-21', status: 'final',
      gameType: 'regular_season', countsTowardRegularSeason: true, overtimeCount: 0,
      sourceUrl: 'https://www.basketball-reference.com/boxscores/202510210OKC.html' },
    sourceSnapshotId: 3,
    gameTeams: [{ gameId: 1, seasonId: 1, teamSeasonId: 1, side: 'away', reportedScore: 100 },
      { gameId: 1, seasonId: 1, teamSeasonId: 2, side: 'home', reportedScore: 104 }],
    gameScopes: [0, 1, 2, 3, 4].map(scopeNo => ({ gameId: 1, scopeNo, label: scopeNo === 0 ? 'GAME' : `Q${scopeNo}` })),
    gamePlayers: [{ gameId: 1, teamSeasonId: 1, playerId: 1, participationStatus: 'played', isStarter: true },
      { gameId: 1, teamSeasonId: 2, playerId: 3, participationStatus: 'played', isStarter: true }],
    teamBoxScores: [], playerBoxScores: [], lineScores: [], teamAdvanced: [], playerAdvanced: [], warnings: [], coverage: [],
  };
  for (const teamSeasonId of [1, 2]) for (const scopeNo of [0, 1, 2, 3, 4]) {
    const multiplier = scopeNo === 0 ? 4 : 1;
    const row = { gameId: 1, teamSeasonId, scopeNo, secondsPlayed: 720 * multiplier,
      fgm: 10 * multiplier, fga: 20 * multiplier, fg3m: 0, fg3a: 5 * multiplier,
      ftm: (teamSeasonId === 1 ? 5 : 6) * multiplier, fta: 6 * multiplier,
      orb: 2 * multiplier, drb: 5 * multiplier, trb: 7 * multiplier, ast: 6 * multiplier,
      stl: multiplier, blk: multiplier, tov: 3 * multiplier, pf: 5 * multiplier,
      pts: (teamSeasonId === 1 ? 25 : 26) * multiplier, sourceSnapshotId: 3 };
    source.teamBoxScores.push(row);
    source.playerBoxScores.push({ ...row, playerId: teamSeasonId === 1 ? 1 : 3 });
    if (scopeNo) source.lineScores.push({ gameId: 1, teamSeasonId, scopeNo, pts: row.pts, sourceSnapshotId: 3 });
  }
  let review;
  function reset() {
    review = { summary: { reviewId: 1, gameId: 1, brefGameId: source.game.brefGameId, gameDate: source.game.gameDate,
      awayTeam: clubs[0].name, homeTeam: clubs[1].name, awayScore: 100, homeScore: 104,
      status: 'pending', version: 1, isCurrent: true }, sourceSnapshotId: 3,
      source: structuredClone(source), draft: structuredClone(source), edits: [], issues: [], remainingIssues: [],
      teamNames: { 1: clubs[0].name, 2: clubs[1].name }, playerNames: { 1: 'Deneme Oyuncusu A', 3: 'Deneme Oyuncusu C' },
      reason: '', reviewer: '', history: [], checklist: [] };
  }
  reset();
  const ok = body => ({ status: 200, body });
  const problem = (status, title, detail) => ({ status, body: { title, detail } });
  const yearOf = row => Number(row.seasonEndYear ?? String(row.gameDate).slice(0, 4)) + (row.seasonEndYear ? 0 : 1);
  function queryValues(url) {
    const value = name => url.searchParams.get(name) || null;
    const page = Number(value('page') ?? 1), pageSize = Number(value('pageSize') ?? 25);
    const year = value('seasonEndYear') === null ? null : Number(value('seasonEndYear'));
    if (!Number.isInteger(page) || page < 1 || page > 1000000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100
      || year !== null && (!Number.isInteger(year) || year < 1947 || year > 9999)
      || value('fromDate') && value('toDate') && value('fromDate') > value('toDate') || (value('team')?.length ?? 0) > 100)
      return null;
    return { page, pageSize, year, team: (value('team') || '').trim().toLowerCase(),
      fromDate: value('fromDate'), toDate: value('toDate'), status: value('status'),
      dataStatus: value('dataStatus'), reviewStatus: value('reviewStatus'), provider: value('provider') };
  }
  function matches(row, query) {
    return (query.year === null || yearOf(row) === query.year)
      && (!query.fromDate || row.gameDate >= query.fromDate) && (!query.toDate || row.gameDate <= query.toDate)
      && (!query.team || [row.awayTeam, row.homeTeam, row.awayBrefCode, row.homeBrefCode]
        .some(value => String(value || '').toLowerCase().includes(query.team)));
  }
  const paged = (rows, query) => ok({ items: structuredClone(rows.slice((query.page - 1) * query.pageSize, query.page * query.pageSize)),
    total: rows.length, page: query.page, pageSize: query.pageSize });
  function rowsFor(context) {
    const sources = row => ['basketball_reference', ...(row.gameId === 1 && context.nbaSources?.length ? ['nba'] : [])];
    if (context.scenario === 'listing') return allRows.map((row, index) => index === 0
      ? { ...row, sources: sources(row), reviewId: 1, reviewStatus: review.summary.status, dataStatus: review.summary.status === 'approved' ? 'available' : 'missing' } : { ...row, sources: sources(row) });
    return context.available ? [{ ...allRows[0], ...gameList[0], sources: sources(allRows[0]), seasonEndYear: 2026, dataStatus: 'available' }] : [];
  }
  function optionsFor(rows, query) {
    const years = [...new Set(rows.map(yearOf))].sort((a, b) => b - a);
    const options = new Map();
    for (const row of rows.filter(row => query.year === null || yearOf(row) === query.year))
      for (const side of ['away', 'home']) {
        const code = row[`${side}BrefCode`], seasonEndYear = yearOf(row);
        const club = clubs.find(item => item.code === code);
        options.set(`${seasonEndYear}:${code}`, { teamSeasonId: row[`${side}TeamSeasonId`], franchiseId: club.id,
          seasonEndYear, brefCode: code, name: row[`${side}Team`] });
      }
    return ok({ seasons: years.map(seasonEndYear => ({ seasonEndYear, label: `${seasonEndYear - 1}-${String(seasonEndYear).slice(-2)}` })),
      teams: [...options.values()].sort((a, b) => a.name.localeCompare(b.name) || b.seasonEndYear - a.seasonEndYear || a.teamSeasonId - b.teamSeasonId) });
  }
  function saveReview(payload, action) {
    if (payload?.version !== review.summary.version || review.summary.status === 'approved')
      return problem(409, 'Review changed', 'İnceleme değişti veya onaylandı. Güncel kaydı açın.');
    if (action === 'reset') {
      review = { ...review, summary: { ...review.summary, status: 'pending', version: review.summary.version + 1 },
        draft: structuredClone(source), edits: [], remainingIssues: [], reason: '', reviewer: '', checklist: [] };
      return ok(structuredClone(review));
    }
    if (!Array.isArray(payload.edits) || typeof payload.reason !== 'string' || typeof payload.reviewer !== 'string'
      || payload.reason.length > 2000 || payload.reviewer.length > 200)
      return problem(400, 'Invalid correction', 'Düzeltme listesi, gerekçe veya onaylayan adı geçersiz.');
    const draft = structuredClone(source), edits = [], keys = new Set();
    for (const edit of payload.edits) {
      const key = `${edit.teamSeasonId}:${edit.playerId ?? 'team'}:${edit.scopeNo}:${edit.field}`;
      const row = draft[edit.playerId == null ? 'teamBoxScores' : 'playerBoxScores'].find(row => row.teamSeasonId === edit.teamSeasonId
        && (row.playerId ?? null) === (edit.playerId ?? null) && row.scopeNo === edit.scopeNo);
      if (!row || !reviewFields.includes(edit.field) || keys.has(key) || !Number.isSafeInteger(edit.value) || edit.value < 0 || edit.value > 2147483647)
        return problem(400, 'Invalid correction', 'Alan, değer veya tekrar eden düzeltme geçersiz.');
      keys.add(key); row[edit.field] = edit.value; edits.push(structuredClone(edit));
    }
    const remainingIssues = localIssues(draft);
    if (action === 'approve' && (remainingIssues.length || !payload.reason.trim() || !payload.reviewer.trim()))
      return problem(400, 'Invalid correction', 'Onay için tutarlı istatistikler, gerekçe ve onaylayan adı gereklidir.');
    const version = review.summary.version + 1;
    const history = action === 'approve' ? [...review.history, { changeId: review.history.length + 1, reviewId: 1, version,
      reason: payload.reason.trim(), reviewer: payload.reviewer.trim(), approvedAt: '2026-10-22T12:00:00Z',
      confirmedChecksJson: JSON.stringify(payload.checks || []), changesJson: JSON.stringify(edits.map(edit => ({ ...edit,
        before: source[edit.playerId == null ? 'teamBoxScores' : 'playerBoxScores'].find(row => row.teamSeasonId === edit.teamSeasonId
          && (row.playerId ?? null) === (edit.playerId ?? null) && row.scopeNo === edit.scopeNo)[edit.field], after: edit.value }))) }] : review.history;
    review = { ...review, summary: { ...review.summary, status: action === 'approve' ? 'approved' : 'draft', version },
      draft, edits, remainingIssues, reason: payload.reason.trim(), reviewer: payload.reviewer.trim(), history };
    return ok(structuredClone(review));
  }
  function handle(method, url, payload = null, context = {}) {
    const path = url.pathname;
    const gameMatch = context.scenario === 'listing' && path.match(/^\/api\/games\/(\d+)$/);
    if (gameMatch && method === 'GET') {
      const row = rowsFor(context).find(row => row.gameId === Number(gameMatch[1]));
      const scopeNo = Number(url.searchParams.get('scopeNo') || 0);
      if (!row || !Number.isInteger(scopeNo) || scopeNo < 0 || scopeNo > 4) return problem(404, 'Game scope not found', 'Fixture maç veya dönem kaydı bulunamadı.');
      const sideId = teamId => teamId === 1 ? row.awayTeamSeasonId : row.homeTeamSeasonId;
      const scoreFor = teamId => teamId === 1 ? row.awayScore : row.homeScore;
      const quarterScore = (teamId, scope) => Math.floor(scoreFor(teamId) / 4) + (scope <= scoreFor(teamId) % 4 ? 1 : 0);
      const statsFor = (teamId, scope) => {
        const periods = [1, 2, 3, 4].map(part => ({ pts: quarterScore(teamId, part), fgm: Math.floor(quarterScore(teamId, part) / 2), ftm: quarterScore(teamId, part) % 2 }));
        const selected = scope ? periods[scope - 1] : periods.reduce((sum, next) => ({ pts: sum.pts + next.pts, fgm: sum.fgm + next.fgm, ftm: sum.ftm + next.ftm }), { pts: 0, fgm: 0, ftm: 0 });
        const original = source.teamBoxScores.find(stat => stat.teamSeasonId === teamId && stat.scopeNo === scope);
        return { ...original, ...selected, gameId: row.gameId, teamSeasonId: sideId(teamId),
          fga: selected.fgm + (scope ? 10 : 40), fta: selected.ftm + (scope ? 2 : 8) };
      };
      const hasStats = teamId => row.dataStatus === 'available' || row.dataStatus === 'partial' && teamId === 2;
      return ok({ game: { ...source.game, gameId: row.gameId, brefGameId: row.brefGameId, gameDate: row.gameDate },
        scopeNo, scopeLabel: scopeNo ? `Q${scopeNo}` : 'GAME', scopes: source.gameScopes.map(scope => ({ ...scope, gameId: row.gameId })),
        teams: source.gameTeams.map(team => ({ teamSeasonId: sideId(team.teamSeasonId), side: team.side,
          name: team.side === 'away' ? row.awayTeam : row.homeTeam, brefCode: team.side === 'away' ? row.awayBrefCode : row.homeBrefCode,
          reportedScore: scoreFor(team.teamSeasonId), basic: hasStats(team.teamSeasonId) ? statsFor(team.teamSeasonId, scopeNo) : null, advanced: null })),
        players: source.gamePlayers.map(player => ({ ...player, gameId: row.gameId, teamSeasonId: sideId(player.teamSeasonId),
          name: review.playerNames[player.playerId], brefPlayerId: player.playerId === 1 ? 'demo01' : 'demo03',
          basic: hasStats(player.teamSeasonId) ? { ...statsFor(player.teamSeasonId, scopeNo), playerId: player.playerId } : null, advanced: null })),
        lineScores: source.lineScores.map(line => ({ ...line, gameId: row.gameId, teamSeasonId: sideId(line.teamSeasonId), pts: quarterScore(line.teamSeasonId, line.scopeNo) })),
        coverage: source.gameTeams.flatMap(team => ['team_basic', 'player_basic'].map(dataset => ({ teamSeasonId: sideId(team.teamSeasonId), scopeNo, dataset,
          state: hasStats(team.teamSeasonId) ? 'available' : 'unavailable', sourceSnapshotId: 3 }))), warnings: [],
        review: row.reviewId ? { reviewId: row.reviewId, status: row.reviewStatus } : null });
    }
    const handled = path === '/api/box-scores' || path === '/api/box-scores/filter-options'
      || path === '/api/data-reviews' || path === '/api/data-reviews/filter-options' || /^\/api\/data-reviews\/\d+(?:\/(?:draft|approve|reset))?$/.test(path);
    if (!handled) return null;
    const query = queryValues(url);
    if (!query) return problem(400, 'Invalid filters', 'Sezon, tarih veya sayfalama filtreleri geçersiz.');
    const rows = rowsFor(context);
    const reviewRows = context.scenario === 'listing' ? [{ ...review.summary, seasonEndYear: 2026, awayBrefCode: 'HOU', homeBrefCode: 'OKC' }] : [];
    if (method === 'GET' && path === '/api/box-scores/filter-options') return optionsFor(rows, query);
    if (method === 'GET' && path === '/api/data-reviews/filter-options') return optionsFor(reviewRows.map(row => ({ ...row, awayTeamSeasonId: 1, homeTeamSeasonId: 2 })), query);
    if (method === 'GET' && path === '/api/box-scores') {
      if (![null, '', 'all', 'available', 'partial', 'missing'].includes(query.dataStatus)
        || ![null, '', 'all', 'none', 'pending', 'draft', 'approved'].includes(query.reviewStatus)
        || ![null, '', 'basketball_reference', 'nba'].includes(query.provider))
        return problem(400, 'Invalid filters', 'Veri veya inceleme durumu geçersiz.');
      return paged(rows.filter(row => matches(row, query)
        && (!query.provider || row.sources.includes(query.provider))
        && (!query.dataStatus || query.dataStatus === 'all' || row.dataStatus === query.dataStatus)
        && (!query.reviewStatus || query.reviewStatus === 'all' || (query.reviewStatus === 'none' ? row.reviewId == null : row.reviewStatus === query.reviewStatus)))
        .sort((a, b) => b.gameDate.localeCompare(a.gameDate) || b.gameId - a.gameId), query);
    }
    if (method === 'GET' && path === '/api/data-reviews') {
      if (![null, '', 'pending', 'draft', 'approved'].includes(query.status)) return problem(400, 'Invalid filters', 'İnceleme durumu geçersiz.');
      return paged(reviewRows.filter(row => matches(row, query) && (!query.status || row.status === query.status))
        .sort((a, b) => b.gameDate.localeCompare(a.gameDate) || b.reviewId - a.reviewId), query);
    }
    const match = path.match(/^\/api\/data-reviews\/(\d+)(?:\/(draft|approve|reset))?$/);
    if (match && (Number(match[1]) !== 1 || context.scenario !== 'listing')) return problem(404, 'Review not found', 'İnceleme bulunamadı.');
    if (match && method === 'GET' && !match[2]) return ok(structuredClone(review));
    if (match && (method === 'PUT' && match[2] === 'draft' || method === 'POST' && ['approve', 'reset'].includes(match[2])))
      return saveReview(payload, match[2]);
    return problem(405, 'Method not allowed', 'Fixture bu yöntemi desteklemiyor.');
  }
  return { reset, handle };
}

function respond(response, code, body) {
  response.writeHead(code, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(body));
}
const depth = createDepthFixture(respond);
const listing = createListingFixture();
const nba = createNbaFixture();
const teamPages = createTeamsFixture({ getLayout: teamId => depth.readLayout(teamId), getGame: game });
const playerPages = createPlayersFixture({ getGame: game });
const playerCards = createPlayerCardsFixture({ otherActive: () => annualCards.active(), getAnnualReferences: () => annualCards.references() });
const annualCards = createAnnualCardsFixture({ otherActive: () => playerCards.active() });
const historicalCards = createHistoricalCardsFixture();
const historicalInspection = createHistoricalInspectionFixture();
export function fixtureRunDetail(run) {
  if (!run) return null;
  const blocked = /HTTP\s*403/i.test(run.errorText || '');
  return { run, sourceSnapshots: run.status === 'running' ? [] : [{ snapshotId: run.runId,
    httpStatus: blocked ? 403 : 200, url: run.sourceGameUrl || (blocked ? 'https://www.basketball-reference.com/boxscores/202510210OKC.html' : 'https://www.basketball-reference.com/leagues/NBA_2026_games.html'),
    ...(blocked ? { errorText: 'Source blocked.' } : {}) }] };
}
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  let body = ''; for await (const chunk of request) body += chunk;
  if (url.pathname === '/__test') {
    const control = body ? JSON.parse(body) : {};
    depth.reset(control);
    nba.reset(control);
    playerCards.reset(control);
    annualCards.reset(control);
    historicalCards.reset(control);
    historicalInspection.reset(control);
    if (control.scenario) { scenario = control.scenario; nbaAccessRecovered = false; listing.reset(); clearTimeout(finishTimer); current = null; available = !!control.available; }
    if (typeof control.nbaAccessRecovered === 'boolean') nbaAccessRecovered = control.nbaAccessRecovered;
    if (control.scenario) {
      histories.clear(); tracked.clear(); requests.length = 0;
      if (scenario === 'tracking') {
        current = { runId: 9, seasonEndYear: 2026, mode: 'historical', fromDate: '2025-10-21', toDate: '2026-04-09',
          startedAt: '2026-10-14T10:00:00Z', status: 'partial', executionState: 'finished', canCancel: false, historyInferred: true,
          progress: { totalGames: 60, importedGames: 1, skippedGames: 1, failedGames: 7 } };
        const rows = [trackingRow('saved', 'succeeded', 1), trackingRow('already', 'already_saved', 1),
          ...Array.from({ length: 7 }, (_, i) => trackingRow(`failed-${i}`, 'failed')),
          ...Array.from({ length: 51 }, (_, i) => trackingRow(`pending-${i}`, 'interrupted'))];
        tracked.set(9, rows); histories.set(9, current); nextId = 10; available = true;
      }
    }
    return respond(response, 200, { scenario, nbaAccessRecovered, requests, current, historical: historicalCards.snapshot(), historicalInspection: historicalInspection.snapshot() });
  }
  requests.push({ method: request.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body: body ? JSON.parse(body) : null });
  if (url.pathname === '/health/database') { response.writeHead(scenario === 'offline' ? 503 : 200, { 'Content-Type': 'text/plain' }); return response.end(scenario === 'offline' ? 'Unhealthy' : 'Healthy'); }
  const historicalResult = ['historical-production-cleanup', 'historical-production-durable-cleanup'].includes(scenario)
    ? historicalCards.handle(request.method, url, body ? JSON.parse(body) : undefined)
    : historicalInspection.handle(request.method, url) || historicalCards.handle(request.method, url, body ? JSON.parse(body) : undefined);
  if (historicalResult) {
    if (historicalResult.delayMs) return setTimeout(() => respond(response, historicalResult.status, historicalResult.body), historicalResult.delayMs);
    return respond(response, historicalResult.status, historicalResult.body);
  }
  const cardResult = annualCards.handle(request.method, url, body ? JSON.parse(body) : null) || playerCards.handle(request.method, url, body ? JSON.parse(body) : null);
  if (cardResult) return respond(response, cardResult.status, cardResult.body);
  if (url.pathname === '/api/scraping/active-run') return respond(response, 200, { run: depth.active() || (current?.status === 'running' ? { runId: current.runId, jobType: 'box_scores', status: current.status, executionState: current.executionState, canCancel: current.canCancel } : null) });
  const playerResult = scenario.startsWith('players') ? playerPages.handle(request.method, url) : null;
  if (playerResult) {
    if (scenario === 'players-delayed' && /seasons\/2026$/.test(url.pathname)) return setTimeout(() => respond(response, playerResult.status, playerResult.body), 900);
    return respond(response, playerResult.status, playerResult.body);
  }
  const teamResult = scenario.startsWith('teams') || scenario.startsWith('players') ? teamPages.handle(request.method, url) : null;
  if (teamResult) {
    if (scenario === 'teams-delayed' && /seasons\/2026$/.test(url.pathname)) return setTimeout(() => respond(response, teamResult.status, teamResult.body), 900);
    return respond(response, teamResult.status, teamResult.body);
  }
  if (await depth.handle(request, response, url, body, current?.status === 'running' ? { ...current, jobType: 'box_scores' } : null)) return;
  const sourceImport = nba.handle(request.method, url, body ? JSON.parse(body) : null);
  if (sourceImport) return respond(response, sourceImport.status, sourceImport.body);
  const listed = listing.handle(request.method, url, body ? JSON.parse(body) : null, { scenario: ['nba', 'nba-blocked'].includes(scenario) ? 'listing' : scenario, available, nbaSources: nba.sources(1) });
  if (listed) return respond(response, listed.status, listed.body);
  if (url.pathname === '/api/scraping/runs' && request.method === 'GET') return respond(response, 200, [...histories.values()].reverse());
  if (url.pathname === '/api/scraping/runs' && request.method === 'POST') {
    if (depth.active() || current?.status === 'running') { const active = depth.active() || { ...current, jobType: 'box_scores' }; return respond(response, 409, { title: 'Already active', runId: active.runId, jobType: active.jobType }); }
    const selections = JSON.parse(body);
    current = { runId: nextId++, status: 'running', executionState: 'running', canCancel: true, provider: 'basketball_reference', startedAt: new Date().toISOString(), ...selections,
      progress: { stage: 'fetching_boxscore', totalGames: 1, importedGames: 0, skippedGames: 0, failedGames: 0 } };
    histories.set(current.runId, current);
    const nbaRun = current.provider === 'nba';
    const target = { ...trackingRow(nbaRun ? '0022500001' : '202510210OKC', 'processing'), ...(nbaRun ? { sourceUrl: selections.sourceGameUrl, brefGameId: null } : {}) };
    tracked.set(current.runId, nbaRun ? [] : [target]);
    if (scenario !== 'hold') finishTimer = setTimeout(() => {
      const blocked = scenario === 'blocked' || scenario === 'nba-blocked' && !nbaAccessRecovered;
      current.status = blocked ? 'failed' : 'succeeded'; current.executionState = 'finished'; current.canCancel = false;
      current.progress = { stage: 'finished', totalGames: 1, importedGames: blocked || nbaRun ? 0 : 1, skippedGames: !blocked && nbaRun ? 1 : 0, failedGames: blocked ? 1 : 0 };
      tracked.set(current.runId, blocked && nbaRun ? [] : [{ ...target, status: blocked ? 'failed' : nbaRun ? 'needs_review' : 'succeeded', gameId: blocked || nbaRun ? null : 1, errorText: blocked ? 'Kaynak HTTP 403 yanıtladı.' : nbaRun ? 'NBA kaydı kimlik eşleştirmesi bekliyor.' : null }]);
      if (blocked) current.errorText = 'Box score request failed (HTTP 403).';
      else { available = true; if (nbaRun) nba.capture(selections.sourceGameUrl); }
    }, 2200);
    return respond(response, 202, { runId: current.runId, status: current.status });
  }
  const gameRoute = url.pathname.match(/^\/api\/scraping\/runs\/(\d+)\/games$/);
  if (gameRoute) {
    const rows = tracked.get(Number(gameRoute[1])) || [];
    const counts = summary(rows);
    const saved = url.searchParams.get('group') === 'saved';
    const filtered = rows.filter(row => ['succeeded', 'already_saved'].includes(row.status) === saved);
    const page = Number(url.searchParams.get('page')) || 1;
    const pageSize = Number(url.searchParams.get('pageSize')) || 50;
    return respond(response, 200, { items: filtered.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: filtered.length, summary: counts });
  }
  const retryRoute = url.pathname.match(/^\/api\/scraping\/runs\/(\d+)\/retry$/);
  if (retryRoute) {
    if (depth.active() || current?.status === 'running') { const active = depth.active() || { ...current, jobType: 'box_scores' }; return respond(response, 409, { title: 'Already active', runId: active.runId, jobType: active.jobType }); }
    const parent = histories.get(Number(retryRoute[1]));
    if (!parent) return respond(response, 404, { title: 'Run not found' });
    const requestBody = JSON.parse(body);
    const nbaRun = parent.provider === 'nba';
    const targets = (tracked.get(parent.runId) || []).filter(row => ['failed', 'interrupted', 'pending'].includes(row.status)
      && (!requestBody.gameKey || row.gameKey === requestBody.gameKey));
    if (nbaRun && parent.status === 'failed' && !targets.length) targets.push({ ...trackingRow('0022500001', 'pending'), brefGameId: null, sourceUrl: parent.sourceGameUrl });
    current = { ...parent, runId: nextId++, parentRunId: parent.runId, historyInferred: false, status: 'running',
      errorText: null, startedAt: new Date().toISOString(), finishedAt: null,
      executionState: 'running', canCancel: true, progress: { totalGames: targets.length, importedGames: 0, skippedGames: 0, failedGames: 0 } };
    const job = current;
    histories.set(job.runId, job); tracked.set(job.runId, nbaRun ? [] : targets.map(row => ({ ...row, status: 'processing', errorText: null })));
    finishTimer = setTimeout(() => {
      const blocked = nbaRun && scenario === 'nba-blocked' && !nbaAccessRecovered;
      job.status = blocked ? 'failed' : 'succeeded'; job.executionState = 'finished'; job.canCancel = false; job.finishedAt = new Date().toISOString();
      job.errorText = blocked ? 'Box score request failed (HTTP 403).' : null;
      job.progress = { stage: 'finished', totalGames: targets.length, importedGames: blocked || nbaRun ? 0 : targets.length,
        skippedGames: !blocked && nbaRun ? targets.length : 0, failedGames: blocked ? targets.length : 0 };
      tracked.set(job.runId, blocked ? [] : targets.map(row => ({ ...row, status: nbaRun ? 'needs_review' : 'succeeded', gameId: nbaRun ? null : 1, errorText: nbaRun ? 'NBA kaydı kimlik eşleştirmesi bekliyor.' : null })));
      if (nbaRun && !blocked) { nba.capture(job.sourceGameUrl); available = true; }
    }, 500);
    return respond(response, 202, { runId: job.runId, status: 'running' });
  }
  if (/\/api\/scraping\/runs\/\d+\/cancel$/.test(url.pathname)) {
    clearTimeout(finishTimer); current.status = 'failed'; current.executionState = 'finished'; current.canCancel = false;
    current.errorText = 'Scrape cancelled.';
    tracked.set(current.runId, (tracked.get(current.runId) || []).map(row => ({ ...row, status: 'interrupted', errorText: 'İşlem durduruldu.' })));
    return respond(response, 202, current);
  }
  if (/\/api\/scraping\/runs\/\d+$/.test(url.pathname)) {
    const detail = fixtureRunDetail(histories.get(Number(url.pathname.split('/').at(-1))));
    return detail ? respond(response, 200, detail) : respond(response, 404, { title: 'Run not found' });
  }
  if (url.pathname === '/api/games') return respond(response, 200, available && url.searchParams.get('seasonEndYear') === '2026' &&
    (!url.searchParams.get('fromDate') || url.searchParams.get('fromDate') <= '2025-10-21') && (!url.searchParams.get('toDate') || url.searchParams.get('toDate') >= '2025-10-21') ? gameList : []);
  if (url.pathname === '/api/games/1') {
    const scopeNo = Number(url.searchParams.get('scopeNo')) || 0;
    if (scopeNo > 6) return respond(response, 404, { title: 'No scope' });
    if (scopeNo === 1) return setTimeout(() => respond(response, 200, game(scopeNo)), 500);
    return respond(response, 200, game(scopeNo));
  }
  return respond(response, 404, { title: 'Unknown fixture route' });
});
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  server.listen(Number(process.env.MOCK_API_PORT) || 5090, '127.0.0.1', () => console.log(`Synthetic browser-QA API on http://127.0.0.1:${server.address().port}. No database or source requests.`));
