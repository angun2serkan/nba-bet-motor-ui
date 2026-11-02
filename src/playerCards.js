export const dailyJobActive = job => ['queued', 'capturing', 'running', 'cancelling', 'cancel_requested'].includes(job?.status);
export const dailyStatusLabel = status => ({ queued: 'Sırada', pending: 'Bekliyor', capturing: 'Veri kesiti hazırlanıyor', running: 'Devam ediyor', processing: 'Hesaplanıyor', cancelling: 'Durduruluyor', cancel_requested: 'Durduruluyor', cancelled: 'Durduruldu', interrupted: 'Yarıda kaldı', succeeded: 'Tamamlandı', reused: 'Mevcut kayıt kullanıldı', partial: 'Kısmen tamamlandı', failed: 'Başarısız', ready: 'Hazır', no_history: 'Maç geçmişi yok', empty_current_season: 'Bu sezonda henüz maç yok', no_usable_history: 'Kullanılabilir geçmiş yok', no_played_games: 'Oynanmış maç yok', missing: 'Referans yok', annual_reference_missing: 'Önceki sezon kartı yok', waiting_source: 'Kaynak verisi bekliyor', unknown: 'Doğrulanmadı', blocked_unknown: 'Veri kapsamı doğrulanamadı', incomplete: 'Tamamlanmadı', blocked_quality: 'Veri kalitesi nedeniyle yayımlanmadı', publication_conflict: 'Yayın sürümü değişmiş', unavailable: 'Hazır değil', available: 'Var', insufficient_evidence: 'Yetersiz veri', partial_window: 'Kısmi pencere', partial_coverage: 'Kısmi kapsam' }[status] || status || '—');
export const dailyStatusTone = status => ['succeeded', 'reused', 'ready', 'available'].includes(status) ? 'success' : ['failed'].includes(status) ? 'danger' : ['partial', 'interrupted', 'no_usable_history', 'waiting_source', 'blocked_quality', 'publication_conflict'].includes(status) ? 'warning' : 'neutral';
export const dailySelectionKey = selection => JSON.stringify([Number(selection.targetSeasonEndYear), selection.fromDate, selection.toDate, Number(selection.annualPublicationId)]);
function validDate(value) {
  const parsed = new Date(`${value}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
export function dailyCardRequest(selection, options) {
  const targetSeasonEndYear = Number(selection.targetSeasonEndYear), annualPublicationId = Number(selection.annualPublicationId);
  const selected = options?.seasons.find(item => item.seasonEndYear === targetSeasonEndYear);
  if (!selected) throw new Error('Geçerli bir sezon seçin.');
  if (!selected.referencePublications.some(item => item.publicationId === annualPublicationId && item.seasonEndYear === targetSeasonEndYear - 1))
    throw new Error('Bir önceki sezonun yayımlanmış sabit kartını seçin.');
  const { fromDate, toDate } = selection;
  if (!validDate(fromDate) || !validDate(toDate)) throw new Error('Geçerli başlangıç ve bitiş günlerini seçin.');
  if (fromDate > toDate) throw new Error('Başlangıç günü bitiş gününden sonra olamaz.');
  if (fromDate < selected.minDate || toDate > selected.maxDate || toDate > options.today)
    throw new Error('Tarihler seçilen sezonun izin verilen aralığında ve en geç bugün olmalı.');
  const days = Math.round((Date.parse(`${toDate}T12:00:00Z`) - Date.parse(`${fromDate}T12:00:00Z`)) / 86400000) + 1;
  if (days > options.maxDays) throw new Error(`Bir çalışmada en fazla ${options.maxDays} gün seçebilirsiniz.`);
  return { targetSeasonEndYear, fromDate, toDate, annualPublicationId };
}
export function previewMatches(preview, selection) {
  return Boolean(preview && dailySelectionKey(preview) === dailySelectionKey(selection));
}
export function cardHalf(window, scope) {
  return window?.halves?.[scope] || window?.halves?.[scope === 'H1' ? '0' : '1'];
}
export const cardMetricLabels = { minutesPlayed: 'Süre (dk)', pts: 'Sayı', fgm: 'FG isabet', fga: 'FG deneme', fg2m: '2P isabet', fg2a: '2P deneme', fg3m: '3P isabet', fg3a: '3P deneme', ftm: 'FT isabet', fta: 'FT deneme', orb: 'Hücum ribaundu', drb: 'Savunma ribaundu', trb: 'Ribaund', ast: 'Asist', stl: 'Top çalma', blk: 'Blok', tov: 'Top kaybı', pf: 'Faul', rosterMinutesPlayed: 'Kadro gözlemi başına süre' };
export function metricLabel(key) {
  const [metric, kind] = String(key || '').split('/');
  const base = cardMetricLabels[metric] || ({ ft: 'FT', fg2: '2P', fg3: '3P', participation: 'Katılım', starterFrequency: 'İlk beş sıklığı', h2TimeShare: 'İkinci yarı süre payı', courtTimeShare: 'Sahada kalma payı', teamFgaShare: 'Takım atışlarındaki payı', teamFtaShare: 'Takım FT denemelerindeki payı', teamFg3aShare: 'Takım 3P denemelerindeki payı', fg2AttemptShare: '2P deneme payı', fg3AttemptShare: '3P deneme payı', ftAttemptRatio: 'FT / FG deneme oranı', efg: 'Efektif saha içi yüzdesi', astTov: 'Asist / top kaybı oranı' }[metric]) || metric;
  return kind ? `${base} · ${({ perGame: 'maç başı', weightedPerGame: 'ağırlıklı maç başı', ratio: 'oran', weightedRatio: 'ağırlıklı oran', smoothedRatio: 'dengelenmiş oran' }[kind] || kind)}` : base;
}
export function cardIssueText(issue) {
  const labels = { same_date_inactive_rosters_equivalent: 'Aynı gündeki eşdeğer inactive kadro kayıtları korunarak hesaplandı.', same_date_roster_order_ambiguous: 'Aynı gündeki maçların sırası belirsiz.', team_stints_unavailable_same_date: 'Aynı gün takım değişimi nedeniyle takım dönemleri gösterilemiyor.', duration_exceeds_period: 'Dönem sınırını aşan süre hesaplamaya alınmadı.', game_excluded_pending_review: 'İnceleme bekleyen maç hesaplamaya alınmadı.', pending_review_game_excluded: 'İnceleme bekleyen maç hesaplamaya alınmadı.', full_review_games_excluded: 'İnceleme bekleyen maçların istatistikleri ve kadroları tamamen dışlandı; oyuncuya ait dışlanan gözlem sayısı bilinmiyor.', annual_reference_missing: 'Önceki sezon referansı bulunmuyor.', incomplete_period_coverage: 'Dönem kapsamı eksik.', missing_period: 'Dönem verisi eksik.' };
  return labels[issue.code] || issue.code;
}

export function annualCardRequest(seasonEndYear, options) {
  const selected = options?.seasons.find(row => row.seasonEndYear === Number(seasonEndYear));
  if (!selected) throw new Error('Geçerli bir sezon seçin.');
  if (!selected.isPastSeason) throw new Error('Sabit kartlar yalnız tamamlanmış geçmiş sezonlar için hazırlanabilir.');
  return { seasonEndYear: selected.seasonEndYear };
}
export const annualPreviewMatches = (preview, seasonEndYear) => Boolean(preview && preview.seasonEndYear === Number(seasonEndYear));
