const seasons = [2023, 2024, 2025, 2026];
const count = value => Number.isSafeInteger(value) && value >= 0;
const hash = value => /^[a-f0-9]{64}$/i.test(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

export const activeSnapshot = job => job?.status === 'queued' || job?.status === 'running';
export const snapshotScope = value => value === 'single_game' ? 'Tek maç' : 'Dört sezon';
export const snapshotStatus = { queued: 'Sırada', running: 'Hazırlanıyor', completed: 'Tamamlandı', failed: 'Başarısız', cancelled: 'İptal edildi' };
export const cardSources = {
  historical_published: 'Yayımlanmış maç öncesi kart', derived_prior_games: 'Önceki maçlardan hesaplandı',
  previous_annual_only: 'Önceki sezon kartı', no_prior_history: 'İlk görünüm · geçmiş yok',
};
export const snapshotReason = value => ({ review: 'İnceleme gerektiren maç', needs_review: 'İnceleme gerektiren maç',
  user_excluded_invalid_quarter_seconds: 'Çeyrek süresi hatası nedeniyle dışlandı', review_required: 'İnceleme gerektiren maç', game_not_final: 'Maç henüz tamamlanmadı',
  not_listed_in_h1: 'Q1/Q2 listelerinde oynayabilecek aday olarak görünmüyor', missing_h1_seconds: 'H1 süresi eksik', missing_h2_seconds: 'H2 süresi eksik', unknown_h1_participation: 'H1 katılım bilgisi eksik', missing_h1_statistics: 'H1 box-score eksik',
  invalid_quarter_duration: 'Çeyrek süresi sınırı aşıldı', missing: 'Eksik', valid: 'Geçerli' }[value] ?? value ?? '—');

export function validSnapshotJob(value, expectedId) {
  return Boolean(value && uuid(value.id) && (!expectedId || value.id === expectedId)
    && Object.hasOwn(snapshotStatus, value.status) && ['single_game', 'four_seasons'].includes(value.scope)
    && count(value.processedGames) && count(value.totalGames));
}

export function validSnapshotReport(value) {
  return Boolean(value && uuid(value.id) && value.reportType === 'halftime_snapshot' && value.version === 'h2-snapshot-v1' && value.status === 'completed'
    && ['single_game', 'four_seasons'].includes(value.scope) && typeof value.title === 'string' && typeof value.purpose === 'string'
    && hash(value.inputHash) && hash(value.targetHash) && Array.isArray(value.notes) && value.notes.every(note => typeof note === 'string')
    && Array.isArray(value.seasons) && value.seasons.length === (value.scope === 'single_game' ? 1 : 4)
    && new Set(value.seasons.map(row => row?.seasonEndYear)).size === value.seasons.length
    && value.seasons.every(row => row && seasons.includes(row.seasonEndYear)
      && ['games', 'excludedGames', 'playerGames', 'zeroH1', 'validTargets', 'missingTargets', 'historyOnlyGames', 'historyOnlyPlayerGames'].every(key => count(row[key]))
      && row.validTargets + row.missingTargets === row.playerGames && row.zeroH1 <= row.playerGames
      && hash(row.inputHash) && hash(row.targetHash)));
}

export function validSnapshotGame(value) {
  return Boolean(value && Number.isSafeInteger(value.gameId) && seasons.includes(value.seasonEndYear)
    && ['included', 'history_only', 'excluded'].includes(value.status) && count(value.playerCount) && count(value.zeroH1Count) && count(value.validTargetCount));
}
