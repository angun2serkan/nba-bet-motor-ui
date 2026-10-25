const integerFormat = new Intl.NumberFormat('tr-TR');
const decimalFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
const ratioFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 });
const percentFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

export const number = value => value == null ? '—' : decimalFormat.format(value);
export const ratio = value => value == null ? '—' : ratioFormat.format(value);
export const integer = value => value == null ? '—' : integerFormat.format(value);
export const percent = value => value == null ? '—' : `${percentFormat.format(value * 100)}%`;
export const madeAttempted = (made, attempted) => `${integer(made)}/${integer(attempted)}`;
export const minutes = seconds => seconds == null ? '—'
  : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
export const date = iso => !iso ? '—' : iso.split('T')[0].split('-').reverse().join('.');
export const season = year => `${year - 1}–${String(year).slice(-2)}`;
export const scope = no => no === 0 ? 'Maç toplamı' : no <= 4 ? `${no}. çeyrek` : `${no - 4}. uzatma`;

export function scrapeRequest(selection) {
  if (!selection || typeof selection !== 'object') throw new Error('Çekim seçeneklerini seçin.');
  const year = Number(selection.seasonEndYear);
  if (!Number.isInteger(year) || year < 1947 || year > 9999) throw new Error('Geçerli bir sezon seçin.');
  const provider = selection.provider || 'basketball_reference';
  if (!['basketball_reference', 'nba'].includes(provider)) throw new Error('Geçerli bir kaynak seçin.');
  if (provider === 'nba') {
    let url;
    try { url = new URL(String(selection.sourceGameUrl || '').trim()); } catch { throw new Error('Geçerli bir NBA.com maç URL’si girin.'); }
    if (url.protocol !== 'https:' || url.hostname !== 'www.nba.com' || url.port || url.username || url.password
      || !/^\/game\/[a-z0-9-]+-\d{10}\/box-score\/?$/i.test(url.pathname) || url.search || url.hash)
      throw new Error('NBA.com box-score URL’sini kullanın: https://www.nba.com/game/cle-vs-phi-0022600006/box-score');
    return { provider, sourceGameUrl: url.href.replace(/\/$/, ''), seasonEndYear: year, mode: 'manual' };
  }
  if (!['daily', 'historical'].includes(selection.mode)) throw new Error('Geçerli bir tarih seçimi yapın.');
  const from = selection.fromDate;
  const to = selection.mode === 'daily' ? from : selection.toDate;
  if (!from || !to) throw new Error('Maç tarihlerini seçin.');
  if (from > to) throw new Error('Başlangıç tarihi bitiş tarihinden sonra olamaz.');
  for (const value of [from, to]) {
    const parsed = new Date(`${value}T12:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value)
      throw new Error('Geçerli bir maç tarihi seçin.');
    if (![year - 1, year].includes(Number(value.slice(0, 4))))
      throw new Error('Tarihler seçilen sezonun yılları içinde olmalı.');
  }
  return { provider, seasonEndYear: year, mode: selection.mode, fromDate: from, toDate: to };
}

export const participation = {
  dnp: 'Oynamadı', dnd: 'Forma giymedi', inactive: 'Aktif kadroda değil', unknown: 'Durum bilinmiyor',
};

export const scrapeGameLabels = {
  pending: 'Bekliyor', processing: 'İşleniyor', needs_review: 'İnceleme bekliyor', succeeded: 'Kaydedildi', already_saved: 'Zaten kayıtlı',
  failed: 'Hatalı', interrupted: 'İşlem yarıda kaldı', not_ready: 'Maç tamamlanmamış', excluded: 'Kapsam dışında',
};
export const canRetryScrapeGame = game => ['failed', 'interrupted', 'pending'].includes(game.status);
