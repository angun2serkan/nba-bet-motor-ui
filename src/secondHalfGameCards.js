export const maxCardLookupPlayers = 10;

export function parseCardLookupPlayerIds(value) {
  const tokens = value.trim().split(/[,\s]+/).filter(Boolean);
  if (!tokens.length || tokens.some(token => !/^\d+$/.test(token)
    || !Number.isSafeInteger(Number(token)) || Number(token) < 1)) return null;
  const ids = [...new Set(tokens.map(Number))];
  return ids.length <= maxCardLookupPlayers ? ids : null;
}

export function gameCardsMatch(response, game, report, playerIds) {
  if (response?.gameId !== game.gameId || response.gameDate !== game.gameDate
    || response.seasonEndYear !== report.seasonEndYear || response.datasetId !== report.datasetId
    || response.manifestHash !== report.manifestHash
    || (response.asOfDateExclusive != null && response.asOfDateExclusive !== game.gameDate)
    || !Array.isArray(response.players) || response.players.length !== playerIds.length) return false;
  const remaining = new Set(playerIds);
  return response.players.every(player => remaining.delete(player?.playerId) && Array.isArray(player.windows)
    && player.windows.every(window => window && [window.latestObservedDate, window.latestPlayedDate]
      .every(day => day == null || typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && day < game.gameDate)));
}
