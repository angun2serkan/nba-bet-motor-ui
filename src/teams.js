import { reconcileLayoutRead, storeLayoutEditor } from './depthLayout.js';

export function compactDepthRows(cards) {
  return Array.from({ length: Math.max(5, ...cards.map(card => card.order)) }, (_, index) => index + 1);
}
export function teamSelection(query) {
  return { franchiseId: query.franchiseId, seasonEndYear: query.seasonEndYear, page: query.page, pageSize: query.pageSize };
}
export function sameTeamSelection(left, right) {
  return ['franchiseId', 'seasonEndYear', 'page', 'pageSize'].every(key => String(left?.[key]) === String(right?.[key]));
}
export function acceptTeamSeasonResponse(value, selection, cache, baselines) {
  if (value.team.franchiseId !== Number(selection.franchiseId) || value.selectedSeasonEndYear !== Number(selection.seasonEndYear)
    || value.team.seasonEndYear !== Number(selection.seasonEndYear)
    || value.games.page !== selection.page || value.games.pageSize !== selection.pageSize
    || value.depthChart && value.depthChart.team.teamSeasonId !== value.team.teamSeasonId)
    throw new Error('Takım ve sezon yanıtı seçiminizle eşleşmiyor. Sayfayı yenileyin.');
  if (value.depthChart) {
    const id = value.team.teamSeasonId;
    const reconciled = reconcileLayoutRead(baselines.get(id), cache.get(id), value.depthChart);
    if (!reconciled.ignored) storeLayoutEditor(cache, id, reconciled.editor);
  }
  return value;
}
export function gameSummary(detail, gameId) {
  const away = detail?.teams.find(team => team.side === 'away'), home = detail?.teams.find(team => team.side === 'home');
  return { gameId, gameDate: detail?.game.gameDate, overtimeCount: detail?.game.overtimeCount,
    awayTeam: away?.name, homeTeam: home?.name, awayScore: away?.reportedScore, homeScore: home?.reportedScore };
}
