// Synthetic shared team-season API. Pure fixture: no sockets, external requests or database access.
export function createTeamsFixture({ getLayout = () => null, getGame = () => ({}) } = {}) {
  const clubs = [{ franchiseId: 1, name: 'Los Angeles Lakers', brefCode: 'LAL' }, { franchiseId: 2, name: 'Boston Celtics', brefCode: 'BOS' }];
  const seasonTeam = (club, year) => ({ ...club, teamSeasonId: (year - 2023) * 30 + club.franchiseId, seasonEndYear: year });
  const rows = (club, year) => Array.from({ length: year === 2027 ? 17 : 7 }, (_, index) => {
    const opponent = clubs.find(item => item.franchiseId !== club.franchiseId);
    return { gameId: 1000 + (year - 2026) * 100 + index, gameDate: `${year - 1}-10-${String(24 - index).padStart(2, '0')}`, status: 'final',
      opponentFranchiseId: opponent.franchiseId, opponentTeamSeasonId: seasonTeam(opponent, year).teamSeasonId, opponentName: opponent.name, opponentBrefCode: opponent.brefCode,
      side: index % 2 ? 'away' : 'home', teamScore: index % 2 ? 103 : 114, opponentScore: 106, result: index % 2 ? 'L' : 'W',
      overtimeCount: 0, dataStatus: 'available', reviewId: null, reviewStatus: null, sources: ['basketball_reference'] };
  });
  const ok = body => ({ status: 200, body });
  return {
    handle(method, url) {
      if (method !== 'GET') return null;
      if (url.pathname === '/api/teams') return ok({ defaultSeasonEndYear: 2027, items: clubs.map(club => seasonTeam(club, 2027)).sort((a, b) => a.name.localeCompare(b.name)) });
      const match = url.pathname.match(/^\/api\/teams\/(\d+)\/seasons\/(\d+)$/);
      if (match) {
        const club = clubs.find(item => item.franchiseId === Number(match[1])), year = Number(match[2]);
        if (!club || ![2026, 2027].includes(year)) return { status: 404, body: { title: 'Team season not found' } };
        const team = seasonTeam(club, year), all = rows(club, year);
        const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 5);
        if (!Number.isInteger(page) || page < 1 || ![5, 10, 25].includes(pageSize)) return { status: 400, body: { title: 'Invalid pagination' } };
        return ok({ team, defaultSeasonEndYear: 2027, selectedSeasonEndYear: year,
          availableSeasons: [2027, 2026].map(seasonEndYear => ({ teamSeasonId: seasonTeam(club, seasonEndYear).teamSeasonId, seasonEndYear, label: `${seasonEndYear - 1}–${String(seasonEndYear).slice(-2)}`, teamName: club.name, hasDepthChart: seasonEndYear === 2027 && club.franchiseId === 1, hasGames: true })),
          depthChart: year === 2027 ? getLayout(team.teamSeasonId) : null,
          games: { items: all.slice((page - 1) * pageSize, page * pageSize), total: all.length, page, pageSize } });
      }
      const gameMatch = url.pathname.match(/^\/api\/games\/(1[01]\d\d)$/);
      if (gameMatch) {
        const gameId = Number(gameMatch[1]), year = gameId >= 1100 ? 2027 : 2026;
        const row = rows(clubs[0], year).find(item => item.gameId === gameId);
        const scopeNo = Number(url.searchParams.get('scopeNo') || 0);
        if (!row || !Number.isInteger(scopeNo) || scopeNo < 0 || scopeNo > 4) return { status: 404, body: { title: 'Game scope not found' } };
        const detail = structuredClone(getGame(scopeNo));
        const lal = seasonTeam(clubs[0], year), bos = seasonTeam(clubs[1], year);
        const teamId = old => old === 1 ? lal.teamSeasonId : bos.teamSeasonId;
        detail.game = { ...detail.game, gameId, gameDate: row.gameDate };
        detail.seasonEndYear = year;
        detail.scopes = detail.scopes.filter(scope => scope.scopeNo <= 4).map(scope => ({ ...scope, gameId }));
        detail.teams = detail.teams.map(team => ({ ...team, teamSeasonId: teamId(team.teamSeasonId), name: team.teamSeasonId === 1 ? lal.name : bos.name,
          side: team.teamSeasonId === 1 ? row.side : row.side === 'home' ? 'away' : 'home', reportedScore: team.teamSeasonId === 1 ? row.teamScore : row.opponentScore }));
        for (const field of ['players', 'lineScores', 'coverage']) detail[field] = detail[field].map(item => ({ ...item, teamSeasonId: teamId(item.teamSeasonId) }));
        detail.lineScores = detail.lineScores.filter(item => item.scopeNo <= 4);
        return ok(detail);
      }
      return null;
    },
  };
}
