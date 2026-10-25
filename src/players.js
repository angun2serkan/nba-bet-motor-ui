import { paths, routeHref } from './routes.js';
import { number, percent } from './format.js';

export function playerSelection(query) {
  return { playerId: query.playerId, seasonEndYear: query.seasonEndYear, teamSeasonId: query.teamSeasonId, page: query.page, pageSize: query.pageSize };
}
export function samePlayerSelection(left, right, includePage = true) {
  return ['playerId', 'seasonEndYear', 'teamSeasonId', ...(includePage ? ['page', 'pageSize'] : [])]
    .every(key => String(left?.[key] ?? '') === String(right?.[key] ?? ''));
}
export function acceptPlayerSeasonResponse(value, selection) {
  if (value.player.playerId !== Number(selection.playerId) || value.selectedSeasonEndYear !== Number(selection.seasonEndYear)
    || (value.selectedTeamSeasonId ?? null) !== (selection.teamSeasonId ?? null)
    || value.gameLog.page !== selection.page || value.gameLog.pageSize !== selection.pageSize
    || value.gameLog.items.some(row => selection.teamSeasonId && row.teamSeasonId !== selection.teamSeasonId))
    throw new Error('Oyuncu, sezon veya takım yanıtı seçiminizle eşleşmiyor. Sayfayı yenileyin.');
  return value;
}
export function playerSeasonPatch(seasonEndYear) {
  return { seasonEndYear: String(seasonEndYear), teamSeasonId: null, page: 1 };
}
export function playerGameQuery(query, gameId) {
  return { gameId, scopeNo: 0, sourceImportId: null, seasonEndYear: query.seasonEndYear,
    returnTo: routeHref(paths.playerDetail, query) };
}
export const playerSummaryColumns = [
  ['GP', 'gamesPlayed', 'Oynadığı maç'], ['GS', 'gamesStarted', 'İlk beş başladığı maç'],
  ['MIN', 'minutesPerGame', 'Maç başına dakika'], ['PTS', 'ptsPerGame', 'Maç başına sayı'],
  ['REB', 'trbPerGame', 'Maç başına ribaund'], ['AST', 'astPerGame', 'Maç başına asist'],
  ['FG%', 'fgPct', 'Saha içi isabet yüzdesi'], ['3P%', 'fg3Pct', 'Üçlük isabet yüzdesi'], ['FT%', 'ftPct', 'Serbest atış yüzdesi'],
];
export const playerExtraColumns = [['STL', 'stlPerGame', 'Maç başına top çalma'], ['BLK', 'blkPerGame', 'Maç başına blok'], ['TOV', 'tovPerGame', 'Maç başına top kaybı']];
export function playerStat(summary, field) {
  return ['fgPct', 'fg3Pct', 'ftPct'].includes(field) ? percent(summary?.[field]) : number(summary?.[field]);
}
export function coverageText(summary) {
  if (!summary?.gamesPlayed) return 'Oynanmış maç yok.';
  return `${summary.gamesWithBasicBoxscore} / ${summary.gamesPlayed} maçın temel box-score kaydı var.`;
}
export function teamEvidence(team) {
  const sources = [team.hasGames ? 'Maç kaydı' : '', team.hasDepthChart ? `${team.depthChartProvider === 'espn' ? 'ESPN' : team.depthChartProvider === 'basketball_reference' ? 'BRef' : 'Kaynak'} depth chart` : ''].filter(Boolean);
  return sources.join(' · ') || 'Kaynak bilgisi yok';
}
