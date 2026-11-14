import { snapshotStatus } from './h2Snapshots.js';

export const deviationType = 'h1_deviation_analysis';
export const marginType = 'halftime_margin_audit';
export const deviationGroups = {
  all: 'Tüm oyuncular', starter: 'Maça ilk beşte başlayanlar', bench_played: 'H1’de oynayan yedekler',
  bench_zero: 'H1’de hiç oynamayan yedekler', unknown: 'Grubu belirlenemeyenler',
};
export const deviationMethods = {
  r05: 'R05 · oyuncu ve rol ortalaması', raw: 'Temel · güncel H1 ve rol',
  deviation: 'Temel + alışılmış H1’den sapma', quarters: 'H1 sapması + çeyrek düzeni',
};
export const deviationBands = {
  below: 'Alışılmıştan düşük', usual: 'Alışılmış aralıkta (±2 dk)', above: 'Alışılmıştan yüksek', insufficient: 'Yeterli geçmiş yok',
};
export const marginSides = {
  all: 'Mutlak fark · iki takım birlikte', leading: 'Takım önde', trailing: 'Takım geride', tied: 'Berabere', unknown: 'Skor farkı bilinmiyor',
};
export const marginBands = {
  '0': '0 (berabere)', '1-5': '1–5', '6-10': '6–10', '11-15': '11–15', '16-20': '16–20', '21+': '21 ve üzeri', unknown: 'Bilinmiyor',
};

const uuid = value => typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
const digest = value => typeof value === 'string' && /^[\da-f]{64}$/i.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const metric = value => value === null || Number.isFinite(value);
const allRows = (rows, validate) => Array.isArray(rows) && rows.every(row => row && validate(row));

export function deviationSettings(window, min) {
  const historyWindow = Number(window), minGames = Number(min);
  if (!Number.isInteger(historyWindow) || historyWindow < 2 || historyWindow > 82 ||
      !Number.isInteger(minGames) || minGames < 2 || minGames > historyWindow) return null;
  return { historyWindow, minGames };
}

export function validDeviationJob(value, id) {
  return !!(value && uuid(value.id) && (!id || value.id === id) && uuid(value.sourceRunId)
    && Object.hasOwn(snapshotStatus, value.status) && value.totalSeasons === 4
    && count(value.processedSeasons) && value.processedSeasons <= 4
    && deviationSettings(value.historyWindow, value.minGames));
}

export function validDirectionMetrics(row) {
  return row && ['eligible','scored','games','under','over','tied'].every(k => count(row[k]))
    && row.scored <= row.eligible && row.scored === row.under + row.over + row.tied
    && ['biasSeconds','maeSeconds','medianErrorSeconds','meanForecastSeconds','meanActualSeconds'].every(k => metric(row[k]));
}
function validEvaluation(value, type) {
  if (!value || ![value.games,value.playerGames,value.measured].every(count) || value.measured > value.playerGames) return false;
  if (type === marginType) return allRows(value.margins, r => Object.hasOwn(marginSides,r.side)
    && Object.hasOwn(marginBands,r.band) && Object.hasOwn(deviationGroups,r.group) && validDirectionMetrics(r.metrics));
  return allRows(value.groups, r => Object.hasOwn(deviationGroups,r.group) && Object.hasOwn(deviationMethods,r.method) && validDirectionMetrics(r.metrics))
    && allRows(value.comparisons, r => Object.hasOwn(deviationGroups,r.group) && Object.hasOwn(deviationMethods,r.reference)
      && Object.hasOwn(deviationMethods,r.candidate) && validDirectionMetrics(r.referenceMetrics) && validDirectionMetrics(r.candidateMetrics) && metric(r.gainSeconds))
    && allRows(value.deviations, r => Object.hasOwn(deviationBands,r.band) && Object.hasOwn(deviationGroups,r.group)
      && count(r.eligible) && count(r.withTarget) && ['meanH1Seconds','meanExpectedH1Seconds','meanDeltaSeconds','meanQ1Seconds','meanQ2Seconds','meanH2Seconds',
        'p25H2Seconds','medianH2Seconds','p75H2Seconds'].every(k => metric(r[k])));
}
export function validDeviationReport(value, id) {
  if (!value || ![deviationType,marginType].includes(value.reportType) || value.status !== 'completed'
    || value.version !== 'h2-deviation-analysis-v1' || !uuid(value.id) || (id && id !== value.id) || !uuid(value.sourceRunId) || !uuid(value.snapshotRunId)
    || !digest(value.sourceInputHash) || !digest(value.sourceTargetHash) || !deviationSettings(value.historyWindow, value.minGames)
    || typeof value.title !== 'string' || typeof value.purpose !== 'string' || !validEvaluation(value.evaluation,value.reportType)) return false;
  return Array.isArray(value.notes) && value.notes.every(note => typeof note === 'string')
    && Array.isArray(value.seasons) && value.seasons.length === 4
    && [2023,2024,2025,2026].every(y => value.seasons.some(s => s?.seasonEndYear === y && validEvaluation(s.evaluation,value.reportType)));
}
