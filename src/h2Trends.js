import { number } from './format.js';
import { roleSettings, validAnalysisSource } from './h2Roles.js';

export const methods = {
  recent: 'Yakın dönem ortalaması', trend: 'Süre trendi', context: 'Trend ve kadro koşulu',
  personal: 'Oyuncunun benzer maçları', peer: 'Benzer roldeki oyuncular',
  blended: 'Oyuncu ve rol ortalaması', r04: 'R04 benzer H1 beklentisi',
};
export const rosterContexts = {
  present: 'Önündeki oyuncular kadroda', absent: 'Önünde eksik var',
  unknown: 'Kadro koşulu belirsiz', not_applicable: 'Öncelik karşılaştırması uygulanmıyor',
};

export function analysisSettings(band, min, trend, weight) {
  const settings = roleSettings(band, min);
  if (!settings || !trend) return settings;
  const peerWeight = Number(weight);
  return Number.isInteger(peerWeight) && peerWeight >= 1 && peerWeight <= 82 ? { ...settings, peerWeight } : null;
}

const count = value => Number.isSafeInteger(value) && value >= 0;
const metric = value => value === null || Number.isFinite(value);
const validMetrics = row => row && count(row.playerGames) && count(row.validTargets) && row.validTargets <= row.playerGames
  && Array.isArray(row.methods) && row.methods.every(m => typeof m.method === 'string' && count(m.scored) && metric(m.maeSeconds) && metric(m.biasSeconds))
  && Array.isArray(row.comparisons) && row.comparisons.every(c => typeof c.reference === 'string' && typeof c.candidate === 'string'
    && count(c.paired) && count(c.changed) && c.changed <= c.paired && metric(c.gainSeconds) && metric(c.candidateMaeSeconds) && metric(c.referenceMaeSeconds));
const validEvaluation = row => validMetrics(row) && Array.isArray(row.transferStages) && row.transferStages.every(validMetrics);
export function validTrendReport(value, id) {
  return validAnalysisSource(value, id) && value.reportType === 'trend_analysis' && value.version === 'h2-trend-analysis-v1'
    && !!analysisSettings(value.toleranceSeconds / 60, value.minGames, true, value.peerWeight)
    && validEvaluation(value.evaluation) && Array.isArray(value.seasons) && value.seasons.length === 4
    && [2023,2024,2025,2026].every(year => value.seasons.some(s => s.seasonEndYear === year && validEvaluation(s.evaluation)));
}
export const signed = n => Number.isFinite(n) ? (n > 0 ? '+' : '') + number(n) : '—';
