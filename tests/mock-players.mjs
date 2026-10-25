// Synthetic Players API: deterministic membership, transfer, missing fields and DNP cases.
// Importing the fixture never opens a socket or reads the live database.
export function createPlayersFixture({ getGame = () => ({}) } = {}) {
  const team = (year, side = 0) => ({ teamSeasonId: (year - 2023) * 30 + side + 1, franchiseId: side + 1,
    name: side ? 'Boston Celtics' : 'Los Angeles Lakers', code: side ? 'BOS' : 'LAL', seasonEndYear: year });
  const association = (year, side, hasGames, hasDepthChart, positions = []) => ({ ...team(year, side), hasGames, hasDepthChart, positions,
    depthChartProvider: hasDepthChart ? 'espn' : null, depthChartFetchedAt: hasDepthChart ? '2026-10-25T10:00:00Z' : null });
  const players = Array.from({ length: 35 }, (_, index) => ({ playerId: index + 1, fullName: index < 3 ? `Deneme Oyuncusu ${'ABC'[index]}` : `Oyuncu ${String(index + 1).padStart(2, '0')}`, brefPlayerId: `demo${index + 1}` }));
  const seasonOptions = [2027, 2026].map(seasonEndYear => ({ seasonEndYear, label: `${seasonEndYear - 1}–${String(seasonEndYear).slice(-2)}`, hasGames: true, hasDepthChart: seasonEndYear === 2027 }));
  const records = (playerId, year) => {
    if (![2026, 2027].includes(year) || playerId === 2 || playerId > 3) return [];
    return Array.from({ length: year === 2027 ? 14 : 7 }, (_, index) => {
      const own = team(year, playerId === 1 && index < 3 ? 1 : 0), opponent = team(year, own.franchiseId === 1 ? 1 : 0);
      const status = playerId === 1 && index === 2 ? 'inactive' : playerId === 1 && index === 7 ? 'dnp' : 'played';
      const hasBasic = status === 'played' && !(playerId === 1 && index === 11);
      const base = playerId === 3 ? 0 : 20 + index;
      const val = value => hasBasic ? value : null;
      return { gameId: 1400 + (year - 2026) * 100 + index, gameDate: `${year - 1}-10-${String(24 - index).padStart(2, '0')}`,
        teamSeasonId: own.teamSeasonId, teamName: own.name, teamCode: own.code, opponentTeamSeasonId: opponent.teamSeasonId,
        opponentName: opponent.name, side: index % 2 ? 'away' : 'home', neutralSite: false,
        participationStatus: status, statusRaw: status === 'dnp' ? "DNP - Coach's Decision" : status === 'inactive' ? 'Inactive - Injury/Illness' : null,
        isStarter: status === 'played' ? playerId === 1 : false, hasBasicBoxscore: hasBasic, basicCoverageState: hasBasic ? 'available' : 'unavailable',
        secondsPlayed: val(playerId === 3 ? 0 : 1800 + index * 10), fgm: val(playerId === 3 ? 0 : 8), fga: val(playerId === 3 ? 0 : 16),
        fg3m: val(playerId === 3 ? 0 : 2), fg3a: val(playerId === 3 ? 0 : 6), ftm: val(playerId === 3 ? 0 : 4), fta: val(playerId === 3 ? 0 : 5),
        orb: val(playerId === 3 ? 0 : 1), drb: val(playerId === 3 ? 0 : 5), trb: val(playerId === 3 ? 0 : 6), ast: val(playerId === 3 ? 0 : 7),
        stl: val(playerId === 3 ? 0 : 1), blk: val(0), tov: val(playerId === 3 ? 0 : 2), pf: val(playerId === 3 ? 0 : 3),
        pts: playerId === 1 && index === 8 ? null : val(base), plusMinus: val(playerId === 3 ? 0 : -2),
        fgPct: hasBasic && playerId !== 3 ? .5 : null, fg3Pct: hasBasic && playerId !== 3 ? 1 / 3 : null, ftPct: hasBasic && playerId !== 3 ? .8 : null,
        reviewId: null, reviewStatus: null };
    });
  };
  const summary = rows => {
    const played = rows.filter(row => row.participationStatus === 'played'), count = played.length;
    const result = { gamesPlayed: count, gamesStarted: count ? played.filter(row => row.isStarter).length : null,
      gamesWithBasicBoxscore: played.filter(row => row.hasBasicBoxscore).length,
      gamesMissingBasicBoxscore: played.filter(row => !row.hasBasicBoxscore).length, allBasicRowsPresent: played.every(row => row.hasBasicBoxscore) };
    const fields = ['secondsPlayed', 'fgm', 'fga', 'fg3m', 'fg3a', 'ftm', 'fta', 'orb', 'drb', 'trb', 'ast', 'stl', 'blk', 'tov', 'pf', 'pts', 'plusMinus'];
    for (const field of fields) {
      result[field] = !count || played.some(row => row[field] == null) ? null : played.reduce((sum, row) => sum + row[field], 0);
      if (field !== 'plusMinus') result[field === 'secondsPlayed' ? 'minutesPerGame' : `${field}PerGame`] = result[field] == null ? null : result[field] / count / (field === 'secondsPlayed' ? 60 : 1);
    }
    for (const [field, made, attempted] of [['fgPct', 'fgm', 'fga'], ['fg3Pct', 'fg3m', 'fg3a'], ['ftPct', 'ftm', 'fta']]) result[field] = result[made] == null || !result[attempted] ? null : result[made] / result[attempted];
    return result;
  };
  const affiliations = (id, year) => ![2026, 2027].includes(year) ? [] : (id === 1 ? [association(year, 0, true, year === 2027, year === 2027 ? ['PG', 'SG'] : []), association(year, 1, true, false)]
    : [association(year, 0, id === 3, year === 2027, year !== 2027 ? [] : id === 2 ? ['PG'] : id === 3 ? ['C'] : ['SF'])]).filter(item => item.hasGames || item.hasDepthChart);
  const ok = body => ({ status: 200, body });
  return {
    handle(method, url) {
      if (method !== 'GET') return null;
      if (url.pathname === '/api/players') {
        const year = Number(url.searchParams.get('seasonEndYear') || 2027), selectedTeam = Number(url.searchParams.get('teamSeasonId')) || null;
        const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 25), search = (url.searchParams.get('search') || '').toLocaleLowerCase('tr');
        if (!Number.isInteger(page) || page < 1 || ![25, 50, 100].includes(pageSize)) return { status: 400, body: { title: 'Invalid pagination' } };
        const all = players.filter(player => player.fullName.toLocaleLowerCase('tr').includes(search)).map(player => ({ ...player, teams: affiliations(player.playerId, year), positions: affiliations(player.playerId, year).flatMap(item => item.positions) }))
          .filter(player => player.teams.length > 0 && (!selectedTeam || player.teams.some(item => item.teamSeasonId === selectedTeam)));
        return ok({ defaultSeasonEndYear: 2027, selectedSeasonEndYear: year, availableSeasons: seasonOptions,
          availableTeams: [team(year), team(year, 1)], items: all.slice((page - 1) * pageSize, page * pageSize), total: all.length, page, pageSize });
      }
      const match = url.pathname.match(/^\/api\/players\/(\d+)\/seasons\/(\d+)$/);
      if (match) {
        const id = Number(match[1]), year = Number(match[2]), player = players.find(item => item.playerId === id);
        if (!player) return { status: 404, body: { title: 'Player not found' } };
        const teamSeasonId = Number(url.searchParams.get('teamSeasonId')) || null, page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 10);
        if (!Number.isInteger(page) || page < 1 || ![10, 25, 50].includes(pageSize)) return { status: 400, body: { title: 'Invalid pagination' } };
        const teams = affiliations(id, year), all = records(id, year).filter(row => !teamSeasonId || row.teamSeasonId === teamSeasonId), played = all.filter(row => row.participationStatus === 'played');
        return ok({ player: { ...player, birthDate: null, heightCm: null, listedWeightKg: null, shoots: null }, defaultSeasonEndYear: 2027, selectedSeasonEndYear: year,
          selectedTeamSeasonId: teamSeasonId, availableSeasons: seasonOptions.filter(item => affiliations(id, item.seasonEndYear).length > 0), availableTeams: teams, teams: teams.filter(item => !teamSeasonId || item.teamSeasonId === teamSeasonId),
          positions: [...new Set(teams.filter(item => !teamSeasonId || item.teamSeasonId === teamSeasonId).flatMap(item => item.positions))],
          seasonSummary: summary(all), last5: summary(played.slice(0, 5)), last10: summary(played.slice(0, 10)),
          gameLog: { items: all.slice((page - 1) * pageSize, page * pageSize), total: all.length, page, pageSize },
          seasonHistory: seasonOptions.filter(item => affiliations(id, item.seasonEndYear).length > 0).map(item => ({ seasonEndYear: item.seasonEndYear, label: item.label, summary: summary(records(id, item.seasonEndYear)) })),
          calculatedAt: '2026-10-25T10:00:00Z', latestGameDate: all[0]?.gameDate || null });
      }
      const gameMatch = url.pathname.match(/^\/api\/games\/(1[45]\d\d)$/);
      if (gameMatch) {
        const gameId = Number(gameMatch[1]), year = gameId >= 1500 ? 2027 : 2026, row = records(1, year).find(item => item.gameId === gameId);
        if (!row) return { status: 404, body: { title: 'Game not found' } };
        const scopeNo = Number(url.searchParams.get('scopeNo') || 0), detail = structuredClone(getGame(scopeNo));
        detail.seasonEndYear = year; detail.game = { ...detail.game, gameId, gameDate: row.gameDate };
        detail.teams = detail.teams.map(item => ({ ...item, teamSeasonId: team(year, item.teamSeasonId === 1 ? 0 : 1).teamSeasonId, name: team(year, item.teamSeasonId === 1 ? 0 : 1).name }));
        for (const field of ['players', 'coverage', 'lineScores']) detail[field] = detail[field].map(item => ({ ...item, teamSeasonId: team(year, item.teamSeasonId === 1 ? 0 : 1).teamSeasonId }));
        return ok(detail);
      }
      return null;
    },
  };
}
