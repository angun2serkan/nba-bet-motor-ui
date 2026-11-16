export const allocationType = 'h2_minutes_allocation';
export const allocationMethods = ['b0','b1','b2','ridge','random_forest','catboost','ebm'];

export const referenceSource = {
  h1: 'İlk yarı süresi', bench_role_prior: 'Yedek için başlangıç süresi', h1_unavailable: 'H1 eksik',
  history_current: 'Bu sezonun geçmişi', history_prior_season: 'Önceki sezonun geçmişi',
  history_mixed: 'Bu sezon ve önceki sezon', history_shrunk_team_role: 'Oyuncu ve takımda aynı rol',
  history_shrunk_league_role: 'Oyuncu ve ligde aynı rol', insufficient_history_b0: 'Geçmiş yetersiz, B0 kullanıldı',
  blend: 'H1 ve geçmiş H2 birleşimi', missing_h1_b1: 'H1 eksik, B1 kullanıldı',
};
export const allocationStatus = {
  ready: 'Ortak karşılaştırmada', insufficient_candidates: 'Uygun oyuncu sayısı yetersiz',
  missing_reference_input: 'Referans girdisi eksik', missing_model_forecast: 'Model tahmini eksik',
  missing_actual: 'Gerçekleşen süre eksik',
};

function hasMethods(rows, expected) {
  if (!Array.isArray(rows) || rows.length !== expected.length) return false;
  const ids = new Set(rows.map(r => r?.id));
  return expected.every(id => ids.has(id));
}
export function validAllocationReport(value, id) {
  return value?.id === id && value.reportType === allocationType && typeof value.title === 'string'
    && typeof value.summary === 'string' && hasMethods(value.methods,allocationMethods)
    && value.methods.every(m => typeof m.label === 'string' && typeof m.formula === 'string')
    && Number.isFinite(value.settings?.alpha) && Number.isSafeInteger(value.scope?.eligibleGames);
}
export function validAllocationSlice(value, id, filters) {
  if (value?.reportId !== id || value.season !== filters.season || value.group !== filters.group) return false;
  const m = value.metrics;
  return m === null || (Number.isSafeInteger(m?.common) && Number.isSafeInteger(m?.eligible)
    && hasMethods(m.methods,allocationMethods) && hasMethods(m.referenceOnly,['b0','b1','b2'])
    && Array.isArray(m.teamTotals));
}
export function teamSeconds(rows, stage, method) {
  const values = rows.map(row => row.forecast[stage]?.[method]);
  return values.length && values.every(Number.isFinite) ? values.reduce((sum,n) => sum+n,0) : null;
}
