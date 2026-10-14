export const statisticLabels = {
  secondsPlayed: 'DK', fgm: 'FG', fga: 'FGA', fg3m: '3P', fg3a: '3PA', ftm: 'FT', fta: 'FTA',
  orb: 'ORB', drb: 'DRB', trb: 'REB', ast: 'AST', stl: 'STL', blk: 'BLK', tov: 'TOV', pf: 'PF', pts: 'PTS',
  gameScore: 'GmSc', plusMinus: '+/−', tsRatio: 'TS%', efgRatio: 'eFG%', threePaRate: '3PA/FGA', ftRate: 'FTA/FGA',
  orbRatio: 'ORB%', drbRatio: 'DRB%', trbRatio: 'REB%', astRatio: 'AST%', stlRatio: 'STL%', blkRatio: 'BLK%',
  tovRatio: 'TOV%', usgRatio: 'USG%', offensiveRating: 'ORtg', defensiveRating: 'DRtg', bpm: 'BPM',
  pace: 'Pace', ftPerFga: 'FT/FGA', possessionsEstimate: 'Poss.',
};
const reasons = {
  negative_value: 'Bu istatistik negatif olamaz.', above_one: 'Bu oran 0 ile 1 arasında olmalı.',
  out_of_range: 'Değer desteklenen sayı aralığının dışında.',
  inconsistent_shooting_counts: 'Atış sayıları birbirleriyle çelişiyor.',
};
export function warningText(warning) {
  return `${statisticLabels[warning.statistic] || warning.statistic}: kaynak değeri ${warning.rawValue}. ${reasons[warning.reason] || 'Kaynak değeri geçersiz.'} Bu alan — olarak gösteriliyor.`;
}
export function cellWarnings(detail, teamId, playerId, dataset, fields) {
  return (detail?.warnings || []).filter(warning => warning.teamSeasonId === teamId
    && (warning.playerId ?? null) === (playerId ?? null) && warning.dataset === dataset
    && warning.scopeNo === detail.scopeNo && fields.includes(warning.statistic));
}
