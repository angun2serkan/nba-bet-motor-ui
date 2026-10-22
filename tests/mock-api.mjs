// Synthetic browser-QA fixture. Only used when API_TARGET explicitly points to this server.
import http from 'node:http';
import { createDepthFixture } from './mock-depth.mjs';
let scenario = 'success';
let available = false;
let nextId = 1;
let current = null;
let finishTimer;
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
function respond(response, code, body) {
  response.writeHead(code, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(body));
}
const depth = createDepthFixture(respond);
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  let body = ''; for await (const chunk of request) body += chunk;
  if (url.pathname === '/__test') {
    const control = body ? JSON.parse(body) : {};
    depth.reset(control);
    if (control.scenario) { scenario = control.scenario; clearTimeout(finishTimer); current = null; available = !!control.available; }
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
    return respond(response, 200, { scenario, requests, current });
  }
  requests.push({ method: request.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body: body ? JSON.parse(body) : null });
  if (url.pathname === '/health/database') { response.writeHead(scenario === 'offline' ? 503 : 200, { 'Content-Type': 'text/plain' }); return response.end(scenario === 'offline' ? 'Unhealthy' : 'Healthy'); }
  if (url.pathname === '/api/scraping/active-run') return respond(response, 200, { run: depth.active() || (current?.status === 'running' ? { runId: current.runId, jobType: 'box_scores', status: current.status, executionState: current.executionState, canCancel: current.canCancel } : null) });
  if (await depth.handle(request, response, url, body, current?.status === 'running' ? { ...current, jobType: 'box_scores' } : null)) return;
  if (url.pathname === '/api/scraping/runs' && request.method === 'GET') return respond(response, 200, [...histories.values()].reverse());
  if (url.pathname === '/api/scraping/runs' && request.method === 'POST') {
    if (depth.active() || current?.status === 'running') { const active = depth.active() || { ...current, jobType: 'box_scores' }; return respond(response, 409, { title: 'Already active', runId: active.runId, jobType: active.jobType }); }
    const selections = JSON.parse(body);
    current = { runId: nextId++, status: 'running', executionState: 'running', canCancel: true, ...selections,
      progress: { stage: 'fetching_boxscore', totalGames: 1, importedGames: 0, skippedGames: 0, failedGames: 0 } };
    histories.set(current.runId, current);
    tracked.set(current.runId, [trackingRow('202510210OKC', 'processing')]);
    if (scenario !== 'hold') finishTimer = setTimeout(() => {
      current.status = scenario === 'blocked' ? 'failed' : 'succeeded'; current.executionState = 'finished'; current.canCancel = false;
      current.progress = { stage: 'finished', totalGames: 1, importedGames: scenario === 'blocked' ? 0 : 1, skippedGames: 0, failedGames: scenario === 'blocked' ? 1 : 0 };
      tracked.set(current.runId, [trackingRow('202510210OKC', scenario === 'blocked' ? 'failed' : 'succeeded', scenario === 'blocked' ? null : 1)]);
      if (scenario === 'blocked') current.errorText = 'Box score request failed (HTTP 403).'; else available = true;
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
    const requestBody = JSON.parse(body);
    const targets = (tracked.get(parent.runId) || []).filter(row => ['failed', 'interrupted', 'pending'].includes(row.status)
      && (!requestBody.gameKey || row.gameKey === requestBody.gameKey));
    current = { ...parent, runId: nextId++, parentRunId: parent.runId, historyInferred: false, status: 'running',
      executionState: 'running', canCancel: true, progress: { totalGames: targets.length, importedGames: 0, skippedGames: 0, failedGames: 0 } };
    const job = current;
    histories.set(job.runId, job); tracked.set(job.runId, targets.map(row => ({ ...row, status: 'processing' })));
    finishTimer = setTimeout(() => {
      job.status = 'succeeded'; job.executionState = 'finished'; job.canCancel = false;
      job.progress.importedGames = targets.length;
      tracked.set(job.runId, targets.map(row => ({ ...row, status: 'succeeded', gameId: 1, errorText: null })));
    }, 500);
    return respond(response, 202, { runId: job.runId, status: 'running' });
  }
  if (/\/api\/scraping\/runs\/\d+\/cancel$/.test(url.pathname)) {
    clearTimeout(finishTimer); current.status = 'failed'; current.executionState = 'finished'; current.canCancel = false;
    current.errorText = 'Scrape cancelled.';
    tracked.set(current.runId, (tracked.get(current.runId) || []).map(row => ({ ...row, status: 'interrupted', errorText: 'İşlem durduruldu.' })));
    return respond(response, 202, current);
  }
  if (/\/api\/scraping\/runs\/\d+$/.test(url.pathname)) return respond(response, 200, { run: histories.get(Number(url.pathname.split('/').at(-1))) || current, sourceSnapshots: current?.errorText?.includes('403')
    ? [{ snapshotId: 1, httpStatus: 403, url: 'https://www.basketball-reference.com/boxscores/202510210OKC.html', errorText: 'Source blocked.' }]
    : [{ snapshotId: 1, httpStatus: 200, url: 'https://www.basketball-reference.com/leagues/NBA_2026_games.html' }] });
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
server.listen(Number(process.env.MOCK_API_PORT) || 5090, '127.0.0.1', () => console.log(`Synthetic browser-QA API on http://127.0.0.1:${server.address().port}. No database or source requests.`));
