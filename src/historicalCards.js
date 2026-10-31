const validYear = value => /^\d{4}$/.test(String(value)) && Number(value) >= 1947 && Number(value) <= 9998;
const validId = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
const validDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

export function historicalSeasonBounds(year) {
  if (!validYear(year)) throw new Error('Geçerli bir sezon seçin.');
  const value = Number(year);
  return { min: `${value - 1}-10-01`, max: `${value}-10-01`, fromDate: `${value - 1}-10-01`, toDate: `${value}-09-30` };
}

export function historicalCardSelection(query, options) {
  const selected = options?.seasons?.find(row => row.seasonEndYear === Number(query?.seasonEndYear));
  if (!validYear(query?.seasonEndYear) || !selected) throw new Error('Geçerli bir sezon seçin.');
  if (!selected.isPastSeason) throw new Error('Tamamlanmış bir geçmiş sezon seçin.');
  if (!validId(query?.referencePublicationId)) throw new Error('Önceki sezonun sabit yayınını seçin.');
  if (!validDate(query?.fromDate) || !validDate(query?.toDate)) throw new Error('Geçerli bir başlangıç ve bitiş tarihi seçin.');
  if (query.fromDate > query.toDate) throw new Error('Başlangıç tarihi bitiş tarihinden sonra olamaz.');
  const bounds = historicalSeasonBounds(query.seasonEndYear);
  if (query.fromDate < bounds.min || query.toDate > bounds.max) throw new Error('Tarihler seçilen sezonun aralığında olmalıdır.');
  // The selected publication can be on another page; the backend verifies its exact annual dependency.
  return { seasonEndYear: selected.seasonEndYear, referencePublicationId: Number(query.referencePublicationId),
    fromDate: query.fromDate, toDate: query.toDate };
}

export const historicalSelectionKey = query => JSON.stringify([
  String(query?.seasonEndYear ?? ''), String(query?.referencePublicationId ?? ''), query?.fromDate ?? '', query?.toDate ?? '',
]);

export const historicalPreviewMatches = (preview, selection) => Boolean(preview?.scope && selection
  && historicalSelectionKey(preview.scope) === historicalSelectionKey(selection));

export function historicalPreviewRange(coverage) {
  const sum = key => !Array.isArray(coverage?.days) || coverage.days.some(row => count(row?.[key]) == null)
    ? null : coverage.days.reduce((total, row) => total + row[key], 0);
  const gameCount = sum('gameCount'), excludedGameCount = sum('excludedGameCount');
  return { gameCount, excludedGameCount,
    includedGameCount: gameCount == null || excludedGameCount == null || excludedGameCount > gameCount ? null : gameCount - excludedGameCount,
    matchDayCount: count(coverage?.matchDayCount), expectedPlayerDayCount: count(coverage?.expectedPlayerDayCount) };
}

export function historicalSourceStatus(preview) {
  if (preview?.status === 'ready' && preview.canCapture) return { label: 'Kapsam doğrulandı', tone: 'success' };
  if (preview?.status === 'blocked_quality') return { label: 'Veri kalitesi engeli', tone: 'danger' };
  if (preview?.status === 'waiting_source') return { label: 'Kaynak hazır değil', tone: 'warning' };
  return { label: 'Kapsam doğrulanamadı', tone: 'warning' };
}
