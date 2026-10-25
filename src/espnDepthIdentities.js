export const espnDepthIdentityKey = team => JSON.stringify([team.report.teamSeasonId, team.report.teamIsBound,
  team.report.players.map(player => [player.espnAthleteId, player.playerId]).sort((left, right) => String(left[0]).localeCompare(String(right[0])))]);

export function createEspnDepthBindings(team) {
  return { expectedIdentityKey: espnDepthIdentityKey(team), expectedSnapshotId: team.sourceSnapshotId, teamSeasonId: team.report.teamIsBound ? team.report.teamSeasonId : '',
    players: Object.fromEntries(team.report.players.map(player => [player.espnAthleteId, player.playerId ?? ''])), reason: '' };
}

export function espnDepthBindingRequest(team, draft) {
  if (draft.expectedSnapshotId !== team.sourceSnapshotId || draft.expectedIdentityKey !== espnDepthIdentityKey(team)) throw new Error('Kaynak değişti. Güncel eşleştirmeleri yükleyin.');
  const teamSeasonId = Number(draft.teamSeasonId);
  if (!Number.isSafeInteger(teamSeasonId) || teamSeasonId < 1) throw new Error('Takım/sezon eşleştirmesini seçin.');
  if (!team.report.teamIsBound && !team.report.teamCandidates.some(candidate => candidate.teamSeasonId === teamSeasonId))
    throw new Error('Listeden geçerli bir takım/sezon seçin.');
  if (team.report.teamIsBound && teamSeasonId !== team.report.teamSeasonId) throw new Error('Kayıtlı takım kimliği değiştirilemez.');
  const players = team.report.players.map(player => {
    const choice = draft.players[player.espnAthleteId];
    if (player.playerId && Number(choice) !== player.playerId) throw new Error('Kayıtlı oyuncu kimliği değiştirilemez.');
    if (choice === 'new' && player.candidates.length) throw new Error(`${player.fullName} için mevcut oyuncu adaylarından birini doğrulayın.`);
    if (choice === 'new' && !player.playerId) return { espnAthleteId: player.espnAthleteId, playerId: null, createNew: true };
    const playerId = Number(choice);
    if (!Number.isSafeInteger(playerId) || playerId < 1 || !player.playerId && !player.candidates.some(candidate => candidate.playerId === playerId))
      throw new Error(`${player.fullName} için oyuncu seçin veya yeni oyuncu oluşturun.`);
    return { espnAthleteId: player.espnAthleteId, playerId, createNew: false };
  });
  if (draft.reason.trim().length < 5 || draft.reason.trim().length > 2000) throw new Error('Eşleştirme gerekçesi 5–2000 karakter olmalıdır.');
  return { expectedSnapshotId: draft.expectedSnapshotId, bindings: { teamSeasonId, players, reason: draft.reason.trim() } };
}
