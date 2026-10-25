export const depthPositions = ['PG', 'SG', 'SF', 'PF', 'C'];
export const espnDepthSeason = 2027;
export const depthProviderLabel = provider => ({ espn: 'ESPN', basketball_reference: 'Basketball Reference' })[provider] || provider || '—';
export const depthRankLabel = rank => ['Starter', '2nd', '3rd', '4th', '5th'][rank - 1] || `${rank}. tercih`;
const sourceNumberFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 });
export const depthNumber = value => value == null ? '—' : sourceNumberFormat.format(value);
export const depthLabels = {
  pending: 'Bekliyor', processing: 'İşleniyor', running: 'Devam ediyor', succeeded: 'Kaydedildi',
  unchanged: 'İçerik değişmedi', already_saved: 'Zaten kayıtlı', source_unavailable: 'Kaynakta bulunamadı',
  failed: 'Hatalı', interrupted: 'Yarıda kaldı', cancelled: 'Durduruldu', reused: 'Önceki katalog kullanıldı',
  unknown: 'Keşif tamamlanmadı', not_discovered: 'Keşif tamamlanmadı', available: 'Veri var', missing: 'Veri yok',
};
export const jobTypeLabel = value => value === 'depth_charts' ? 'Depth Chart' : value === 'box_scores' ? 'Box-score' : 'Veri çekimi';
export const depthTone = status => ['succeeded', 'unchanged', 'already_saved', 'available', 'reused'].includes(status) ? 'success'
  : ['failed', 'source_unavailable'].includes(status) ? 'danger' : ['interrupted', 'partial', 'cancelled'].includes(status) ? 'warning' : 'neutral';
export const canRetryDepthTarget = row => ['failed', 'interrupted', 'cancelled', 'pending', 'source_unavailable'].includes(row.status);
export const canRetryDiscovery = row => ['failed', 'interrupted', 'cancelled', 'pending'].includes(row.discoveryStatus);
export const depthListQuery = query => ({
  seasonEndYear: query.seasonEndYear ?? '', team: query.team ?? '', state: query.state ?? '',
  page: query.page ?? 1, pageSize: query.pageSize ?? 25,
});
export const timestamp = value => value ? new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' }).format(new Date(value)) : '—';

export function depthChartRequest(years, forceRefresh = false, provider = 'basketball_reference') {
  const seasonEndYears = [...new Set(years.map(Number))].sort((a, b) => a - b);
  if (!seasonEndYears.length || seasonEndYears.some(year => !Number.isInteger(year) || year < 1947 || year > 9999))
    throw new Error('En az bir uygun sezon seçin.');
  if (!['espn', 'basketball_reference'].includes(provider)) throw new Error('Geçerli bir depth chart kaynağı seçin.');
  if (provider === 'espn' && (seasonEndYears.length !== 1 || seasonEndYears[0] !== espnDepthSeason))
    throw new Error('ESPN depth chart yalnız 2026–27 sezonu için kullanılabilir.');
  if (provider === 'basketball_reference' && seasonEndYears.some(year => year >= espnDepthSeason))
    throw new Error('Basketball Reference yalnız geçmiş sezonlar için kullanılabilir. 2026–27 için ESPN’i seçin.');
  return { seasonEndYears, forceRefresh: Boolean(forceRefresh), provider };
}

export function depthProgress(progress) {
  const processed = ['savedTargets', 'unchangedTargets', 'skippedTargets', 'failedTargets'].reduce((sum, key) => sum + (progress?.[key] || 0), 0);
  const total = progress?.totalTargets ?? null;
  return { processed, total, percent: total == null ? null : total > 0 ? Math.min(100, processed / total * 100) : 0 };
}
