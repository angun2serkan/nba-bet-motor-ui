import { ratio } from './format.js';

export const comparisonSteps = {
  R04: 'H1 süresi ve geçmiş H2', R05: 'Trend, rol ve kadro', R06: 'H1 sapması ve çeyrek süreleri',
  R07: 'İlk yarı faulleri', R08: 'İlk yarı performansı', R09: 'Devre farkı, rol ve geçmiş Q4 kullanımı',
};
export const comparisonVariants = {
  R04: ['history','h1'], R05: ['base','trend','context','transfer'], R06: ['base','deviation','quarters'],
  R07: ['base','linear','categories','quarters'], R08: ['base','raw','deviation','combined','shooting','handling','rebounds','defense'],
  R09: ['base','margin','role_margin','q4'],
};
export const comparisonQuestions = {
  R04: 'Geçmiş rolü bilinen oyuncunun bu maçtaki H1 süresi, H2 tahminini ne kadar değiştiriyor?',
  R05: 'Yakın dönem süreleri, takım değişimi ve kadro koşulları H2 için ne kadar bilgi sağlıyor?',
  R06: 'Alışılmış H1 süresinden sapma ve Q1/Q2 süre dağılımı tahmine ne katıyor?',
  R07: 'İlk yarı süresi ve rol biliniyorken faul yükü, H2 süresini daha iyi tahmin ettiriyor mu?',
  R08: 'Ham üretim ve oyuncunun kendi normalinden sapması, H2 tahminini nasıl etkiliyor?',
  R09: 'Takımın devrede kaç sayı önde veya geride olduğu, oyuncunun rolü ve son maçlardaki Q4 süresi H2 tahminini iyileştiriyor mu?',
};
export const r09Inputs = {
  base: 'H1 süresi, rol, kadro, faul ve ham H1 istatistikleri',
  margin: 'Temel girdiler + devre farkının yönü ve büyüklüğü',
  role_margin: 'Devre farkı + farkın oyuncu rolüne göre etkisi',
  q4: 'Role göre devre farkı + geçmiş Q4 kullanımı',
};
export const r09Q4Explanation = 'Q4 geçmişi, oyuncunun o sezon aynı takımla kadroya girdiği önceki son dört maçı kapsar. Q4 oynama sıklığı ve ortalama Q4 süresi hesaplanırken Q4’te hiç oynamadığı maçlar da sayılır. Takım değişince bu geçmiş yeniden başlar.';
const variants = {
  base: 'Temel girdiler', raw: 'Ham H1 istatistikleri', h1: 'Güncel H1 süresi',
  h1_role: 'Güncel H1 süresi ve rol', history: 'Geçmiş süre ve rol', recent: 'Yakın dönem kullanımı',
  trend: 'Süre trendi', context: 'Trend ve kadro koşulları', transfer: 'Transfer ve rol',
  deviation: 'Kişisel beklentiden sapma', quarters: 'Q1/Q2 dağılımı', combined: 'Ham değerler ve kişisel sapmalar',
  linear: 'Toplam faul', categories: 'Faul düzeyleri', category: 'Faul düzeyleri', total: 'Toplam faul',
  shooting: 'Şutlar', handling: 'Asist ve top kaybı', rebounds: 'Ribaund', defense: 'Top çalma ve blok',
};
export function variantName(step, id) {
  if (step === 'R09') return r09Inputs[id] || id;
  if (id === 'base') return { R05: 'Geçmiş süre, rol ve H1', R06: 'H1 ve rol', R07: 'H1, rol ve kadro', R08: 'H1, rol, kadro ve faul' }[step] || 'Temel girdiler';
  if (step === 'R07' && id === 'quarters') return 'Faul düzeyi ve Q1/Q2 faul dağılımı';
  return variants[id] || id;
}
export function gainExtent(models) {
  const values = models.flatMap(m => [m.gainSeconds, m.low95Seconds, m.high95Seconds]).filter(Number.isFinite);
  return Math.max(0.001, ...values.map(Math.abs)) * 1.05;
}
export function gainPosition(n, extent) {
  return Math.min(100, Math.max(0, 50 + 50 * n / extent));
}
export const signedGain = n => Number.isFinite(n) ? (n > 0 ? '+' : '') + ratio(n) : '—';
export function comparisonFilters(query) {
  return { step: query.step, variant: query.variant, season: query.seasonEndYear, group: query.group, side: query.side, band: query.band };
}

export function supportsR09(list) {
  return list?.scope === 'R09' || Boolean(list?.items?.length && list.items.every(row => row.scope === 'R09'));
}
