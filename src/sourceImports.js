export const providerLabels = { basketball_reference: 'Basketball Reference', nba: 'NBA.com' };
export const providerLabel = provider => providerLabels[provider || 'basketball_reference'] || provider;
export const sourceImportLabels = { pending_identity: 'Kimlik eşleştirmesi bekliyor', conflict: 'Kaynak farkı var', published: 'Yayımlandı', matched: 'Mevcut veriyle eşleşti' };
export const sourceImportLabel = status => sourceImportLabels[status] || status;
export const sourceImportFinished = status => ['published', 'matched'].includes(status);
export const canRetryNbaRun = run => run?.provider === 'nba' && run.status === 'failed' && (run.progress?.failedGames || 0) > 0;
export function turkeyTime(value) {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime())
    ? new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }).format(parsed) : '—';
}

export function createSourceImportEditor(detail) {
  return { detail, players: Object.fromEntries(detail.players.map(row => [row.sourcePlayerId, row.playerId ? `player:${row.playerId}` : ''])),
    teams: Object.fromEntries(detail.teams.map(row => [row.sourceTeamId, row.teamSeasonId ? `team:${row.teamSeasonId}` : ''])),
    brefPlayerIds: {},
    reason: '', publishConflicts: false, dirty: false, pending: false, serverUpdate: null, error: '', message: '' };
}
export function applySourceSuggestions(editor) {
  const players = { ...editor.players }, teams = { ...editor.teams };
  for (const row of editor.detail.players) if (!players[row.sourcePlayerId] && row.candidates.length === 1) players[row.sourcePlayerId] = `player:${row.candidates[0].id}`;
  for (const row of editor.detail.teams) if (!teams[row.sourceTeamId] && row.candidates.length === 1) teams[row.sourceTeamId] = `team:${row.candidates[0].id}`;
  return { ...editor, players, teams, dirty: true };
}
function selectedId(value, prefix) {
  const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value || '');
  const id = match ? Number(match[1]) : null;
  return Number.isSafeInteger(id) ? id : null;
}
export function sourceResolveRequest(editor) {
  const { detail } = editor;
  if (editor.serverUpdate) throw new Error('Kaynak kaydı değişti. Güncel kaydı yükleyip eşleştirmeleri kontrol edin.');
  if (!editor.reason.trim()) throw new Error('Eşleştirme ve kaynak seçimi için gerekçe yazın.');
  if (detail.hasApprovedReview && editor.publishConflicts) throw new Error('Onaylı manuel düzeltme varken kaynak farkları yayımlanamaz.');
  const players = detail.players.map(row => {
    const value = editor.players[row.sourcePlayerId], playerId = selectedId(value, 'player');
    if (row.playerId && playerId !== row.playerId) throw new Error('Eşleşmiş NBA oyuncu kimliği başka oyuncuya bağlanamaz.');
    if (value !== 'new' && !playerId) throw new Error(`${row.name} için oyuncu kimliğini veya Yeni oyuncu seçeneğini seçin.`);
    if (playerId && playerId !== row.playerId && !row.candidates.some(candidate => candidate.id === playerId)) throw new Error('Oyuncu seçimi kaynak kaydıyla eşleşmiyor.');
    const brefPlayerId = String(editor.brefPlayerIds?.[row.sourcePlayerId] || '').trim();
    if (brefPlayerId && !/^[a-z][a-z0-9]{1,31}$/.test(brefPlayerId)) throw new Error(`${row.name} için BRef kimliğini URL yerine kısa oyuncu kimliği olarak girin (ör. jamesle01).`);
    return { sourcePlayerId: row.sourcePlayerId, playerId, createNew: value === 'new', ...(brefPlayerId ? { brefPlayerId } : {}) };
  });
  const teams = detail.teams.map(row => {
    const value = editor.teams[row.sourceTeamId], teamSeasonId = selectedId(value, 'team'), franchiseId = selectedId(value, 'franchise');
    if (row.teamSeasonId && teamSeasonId !== row.teamSeasonId) throw new Error('Eşleşmiş NBA takım kimliği başka takıma bağlanamaz.');
    if (!teamSeasonId && !franchiseId) throw new Error(`${row.name} için takım/sezon kaydı veya franchise seçin.`);
    if (teamSeasonId && teamSeasonId !== row.teamSeasonId && !row.candidates.some(candidate => candidate.id === teamSeasonId)) throw new Error('Takım seçimi kaynak kaydıyla eşleşmiyor.');
    if (franchiseId && !detail.franchises.some(candidate => candidate.id === franchiseId)) throw new Error('Franchise seçimi geçersiz.');
    return { sourceTeamId: row.sourceTeamId, teamSeasonId, franchiseId };
  });
  return { version: detail.summary.version, players, teams, reason: editor.reason.trim(), publishConflicts: Boolean(editor.publishConflicts && !detail.hasApprovedReview) };
}
export function reconcileSourceImportEditor(editor, detail) {
  if (!editor) return createSourceImportEditor(detail);
  if (editor.detail.summary.importId !== detail.summary.importId) return createSourceImportEditor(detail);
  if (editor.detail.summary.version > detail.summary.version) return editor;
  if (editor.dirty || editor.pending) {
    const unchanged = editor.detail.summary.version === detail.summary.version
      && editor.detail.hasApprovedReview === detail.hasApprovedReview && editor.detail.summary.status === detail.summary.status
      && JSON.stringify(editor.detail.differences) === JSON.stringify(detail.differences);
    return unchanged ? editor : { ...editor, serverUpdate: detail, ...(detail.hasApprovedReview ? { publishConflicts: false } : {}) };
  }
  return { ...createSourceImportEditor(detail), message: editor.message };
}
const subscriptions = new WeakMap();
export function storeSourceImportEditor(cache, id, editor) {
  cache.set(id, editor);
  subscriptions.get(cache)?.get(id)?.forEach(listener => listener(editor));
}
export function subscribeSourceImportEditor(cache, id, listener) {
  if (!subscriptions.has(cache)) subscriptions.set(cache, new Map());
  const listeners = subscriptions.get(cache);
  if (!listeners.has(id)) listeners.set(id, new Set());
  listeners.get(id).add(listener);
  return () => { listeners.get(id)?.delete(listener); if (!listeners.get(id)?.size) listeners.delete(id); };
}
