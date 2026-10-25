// Synthetic source-import records. This fixture never contacts NBA.com or a database.
const url = 'https://www.nba.com/game/hou-vs-okc-0022500001/box-score';
const statistics = pts => ({ secondsPlayed: 2400, fgm: 10, fga: 20, fg3m: 0, fg3a: 5, ftm: 5, fta: 6,
  orb: 2, drb: 5, trb: 7, ast: 6, stl: 1, blk: 1, tov: null, pf: 5, pts, plusMinus: 0 });
function sourceTeam(id, tricode, city, name, score, playerId, firstName, familyName) {
  return { sourceTeamId: id, tricode, city, name, score, periods: [1, 2, 3, 4].map(period => ({ period, score: score / 4 })), statistics: statistics(score),
    players: [{ sourcePlayerId: playerId, firstName, familyName, fullName: `${firstName} ${familyName}`, playerSlug: 'synthetic-player', position: 'G', comment: '', participationStatus: 'played', isStarter: true, statistics: statistics(score) }] };
}
function record(importId, status, approved = false) {
  const source = { sourceGameId: '0022500001', seasonEndYear: 2026, gameDate: '2025-10-21', scheduledStartAt: '2025-10-22T00:00:00Z', gameType: 'regular_season', overtimeCount: 0, attendance: 18203, elapsedSeconds: null,
    awayTeam: sourceTeam('1610612745', 'HOU', 'Houston', 'Rockets', 100, '201', 'Deneme', 'Oyuncusu A'),
    homeTeam: sourceTeam('1610612760', 'OKC', 'Oklahoma City', 'Thunder', 104, '203', 'Yeni', 'Oyuncu'),
    warnings: [{ sourceTeamId: '1610612745', sourcePlayerId: null, statistic: 'tov', sourceStatistic: 'turnoversTotal', rawValue: '', reason: 'team_total_turnovers_unverified' }] };
  const pending = status === 'pending_identity';
  return { summary: { importId, provider: 'nba', sourceGameId: source.sourceGameId, gameId: pending ? null : 1, seasonEndYear: 2026, gameDate: '2025-10-21', awayTeam: 'Houston Rockets', homeTeam: 'Oklahoma City Thunder', awayScore: 100, homeScore: 104, status, version: 1, sourceUrl: url, fetchedAt: '2026-10-25T12:00:00Z', note: 'Sentetik UI test kaydı' },
    source, hasApprovedReview: approved,
    teams: [{ sourceTeamId: source.awayTeam.sourceTeamId, name: 'Houston Rockets', teamSeasonId: pending ? null : 1, candidates: [{ id: 1, name: 'Houston Rockets', code: 'HOU' }] },
      { sourceTeamId: source.homeTeam.sourceTeamId, name: 'Oklahoma City Thunder', teamSeasonId: pending ? null : 2, candidates: [{ id: 2, name: 'Oklahoma City Thunder', code: 'OKC' }] }],
    players: [{ sourcePlayerId: '201', name: 'Deneme Oyuncusu A', playerId: pending ? null : 1, candidates: [{ id: 1, name: 'Deneme Oyuncusu A' }] },
      { sourcePlayerId: '203', name: 'Yeni Oyuncu', playerId: pending ? null : 3, candidates: pending ? [] : [{ id: 3, name: 'Yeni Oyuncu' }] }],
    franchises: [{ id: 1, name: 'Houston Rockets', code: 'HOU' }, { id: 2, name: 'Oklahoma City Thunder', code: 'OKC' }],
    differences: pending ? [] : [{ dataset: 'player_basic', scopeNo: 0, teamSeasonId: 1, playerId: 1, field: 'ast', existingValue: '24', incomingValue: '6' }] };
}
export function createNbaFixture() {
  let enabled = false;
  const records = new Map();
  const aliases = new Map();
  const ok = body => ({ status: 200, body: structuredClone(body) });
  const problem = (status, title, detail) => ({ status, body: { title, detail } });
  function reset(control = {}) {
    if (control.scenario) {
      enabled = ['nba', 'nba-blocked'].includes(control.scenario);
      records.clear();
      aliases.clear();
      if (control.scenario === 'nba') for (const detail of [record(101, 'pending_identity'), record(102, 'conflict'), record(103, 'conflict', true)]) records.set(detail.summary.importId, detail);
    }
    if (control.sourceImportChange) {
      const detail = records.get(Number(control.sourceImportChange));
      if (detail) detail.summary.version++;
    }
  }
  function capture(sourceGameUrl) {
    enabled = true;
    const next = record(Math.max(100, ...records.keys()) + 1, 'pending_identity');
    next.summary.sourceUrl = sourceGameUrl;
    records.set(next.summary.importId, next);
    return next.summary;
  }
  function sources(gameId) { return [...records.values()].filter(row => row.summary.gameId === gameId).map(row => row.summary); }
  function handle(method, requestUrl, payload) {
    const path = requestUrl.pathname;
    const gameMatch = path.match(/^\/api\/games\/(\d+)\/sources$/);
    if (gameMatch && method === 'GET') return ok(sources(Number(gameMatch[1])));
    if (path === '/api/source-imports' && method === 'GET') {
      const page = Number(requestUrl.searchParams.get('page') || 1), pageSize = Number(requestUrl.searchParams.get('pageSize') || 25), status = requestUrl.searchParams.get('status');
      if (!Number.isInteger(page) || page < 1 || ![25, 50, 100].includes(pageSize) || status && !['pending_identity', 'conflict', 'published', 'matched'].includes(status)) return problem(400, 'Invalid source import', 'Kaynak filtresi geçersiz.');
      const rows = [...records.values()].map(row => row.summary).filter(row => !status || row.status === status).sort((a, b) => b.importId - a.importId);
      return ok({ items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize });
    }
    const match = path.match(/^\/api\/source-imports\/(\d+)(?:\/(resolve))?$/);
    if (!match) return null;
    const detail = records.get(Number(match[1]));
    if (!detail) return problem(404, 'Source import not found', 'Kaynak kaydı bulunamadı.');
    if (method === 'GET' && !match[2]) return ok(detail);
    if (method !== 'POST' || match[2] !== 'resolve') return problem(405, 'Method not allowed', 'Yöntem desteklenmiyor.');
    if (payload.version !== detail.summary.version) return problem(409, 'Source import changed', 'Kaynak kaydı değişti. Yerel seçimlerinizi kontrol edin.');
    if (!payload.reason?.trim()) return problem(400, 'Invalid source import', 'Gerekçe zorunludur.');
    if (payload.publishConflicts && detail.hasApprovedReview) return problem(409, 'Source import changed', 'Onaylı manuel düzeltmeler kaynak verisiyle değiştirilemez.');
    if (payload.players?.length !== detail.players.length || payload.teams?.length !== detail.teams.length) return problem(400, 'Invalid source import', 'Tüm kimlikleri eşleştirin.');
    const next = structuredClone(detail), nextAliases = new Map(aliases);
    for (const player of next.players) {
      const mapping = payload.players.find(row => row.sourcePlayerId === player.sourcePlayerId);
      if (!mapping || !mapping.createNew && !player.candidates.some(candidate => candidate.id === mapping.playerId) && mapping.playerId !== player.playerId) return problem(400, 'Invalid source import', 'Oyuncu kimliği geçersiz.');
      if (player.playerId && (mapping.createNew || mapping.playerId !== player.playerId)) return problem(409, 'Source import changed', 'NBA oyuncusu başka kimliğe taşınamaz.');
      player.playerId = mapping.createNew ? 900 + Number(player.sourcePlayerId) : mapping.playerId;
      if (mapping.brefPlayerId) {
        if (!/^[a-z][a-z0-9]{1,31}$/.test(mapping.brefPlayerId)) return problem(400, 'Invalid source import', 'BRef kimliği geçersiz.');
        const existing = nextAliases.get(player.playerId);
        if (existing && existing !== mapping.brefPlayerId || [...nextAliases].some(([id, alias]) => alias === mapping.brefPlayerId && id !== player.playerId)) return problem(409, 'Source import changed', 'BRef kimliği başka oyuncuya ait veya değiştirilemez.');
        nextAliases.set(player.playerId, mapping.brefPlayerId);
        player.candidates = [{ id: player.playerId, name: player.name, code: mapping.brefPlayerId }];
      }
    }
    for (const team of next.teams) {
      const mapping = payload.teams.find(row => row.sourceTeamId === team.sourceTeamId);
      if (!mapping || !mapping.teamSeasonId && !detail.franchises.some(row => row.id === mapping.franchiseId)) return problem(400, 'Invalid source import', 'Takım kimliği geçersiz.');
      if (team.teamSeasonId && mapping.teamSeasonId !== team.teamSeasonId) return problem(409, 'Source import changed', 'NBA takımı başka kimliğe taşınamaz.');
      team.teamSeasonId = mapping.teamSeasonId || 100 + mapping.franchiseId;
    }
    next.summary.version++; next.summary.gameId = 1;
    if (!['published', 'matched'].includes(detail.summary.status)) {
      next.summary.status = next.differences.length ? payload.publishConflicts ? 'published' : 'conflict' : 'matched';
      if (payload.publishConflicts) next.differences = [];
    }
    records.set(next.summary.importId, next);
    aliases.clear(); for (const [id, alias] of nextAliases) aliases.set(id, alias);
    return ok(next);
  }
  return { reset, handle, capture, sources, enabled: () => enabled };
}
