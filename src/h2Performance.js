import { deviationGroups, marginBands, marginSides, validDirectionMetrics } from './h2Deviations.js';
import { snapshotStatus } from './h2Snapshots.js';

export const performanceType = 'halftime_performance_analysis';
export const performanceWindows = {all:'Dört dönem birlikte', season:'Sezon içi', last5:'Son 5 maç', last10:'Son 10 maç', last20:'Son 20 maç'};
export const windowName = size => size === 0 ? 'Sezon içi' : 'Son ' + size + ' maç';
export const statGroups = {shooting:'Sayı ve şut', handling:'Asist ve top kaybı', rebounds:'Ribaund', defense:'Top çalma ve blok'};
export const performanceMethods = {
  base:'Temel tahmin', raw:'Ham H1 istatistikleri', deviation:'Kişisel sapmalar',
  combined:'Ham istatistikler + kişisel sapmalar', r05:'R05 birleşik tahmini', ...statGroups,
};
export const statLabels = {pts:'Sayı', fgm:'Saha içi isabet', fga:'Saha içi deneme', fg3m:'Üçlük isabet', fg3a:'Üçlük deneme',
  ftm:'Serbest atış isabeti', fta:'Serbest atış denemesi', orb:'Hücum ribaundu', drb:'Savunma ribaundu',
  ast:'Asist', tov:'Top kaybı', stl:'Top çalma', blk:'Blok'};
export const performanceSettings = cardWindow => Object.hasOwn(performanceWindows, cardWindow) ? { cardWindow } : null;
export const performanceDeviation = (actual, expected) => Number.isFinite(actual) && Number.isFinite(expected) ? actual - expected : null;

const uuid = s => typeof s === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(s);
const count = n => Number.isSafeInteger(n) && n >= 0;
const windowSize = n => [0,5,10,20].includes(n);
const metric = n => n === null || Number.isFinite(n);
const list = (rows, fn) => Array.isArray(rows) && rows.every(r => r && fn(r));
const group = r => Object.hasOwn(deviationGroups, r.group);
const method = key => Object.hasOwn(performanceMethods,key);

export function validPerformanceJob(r, id) {
  return Boolean(r && uuid(r.id) && (!id || id === r.id) && uuid(r.sourceRunId) && performanceSettings(r.cardWindow)
    && Object.hasOwn(snapshotStatus,r.status) && r.totalSeasons === 4 && count(r.processedSeasons) && r.processedSeasons <= 4);
}
function paired(p) {
  return p && group(p) && method(p.reference) && method(p.candidate) && validDirectionMetrics(p.referenceMetrics)
    && validDirectionMetrics(p.candidateMetrics) && p.referenceMetrics.scored === p.candidateMetrics.scored
    && [p.gainSeconds,p.low95Seconds,p.high95Seconds].every(metric);
}
function evaluation(e) {
  return e && [e.games,e.playerGames,e.measured].every(count)
    && list(e.groups,c => group(c) && method(c.method) && validDirectionMetrics(c.metrics))
    && list(e.comparisons,paired)
    && list(e.margins,c => group(c) && Object.hasOwn(marginBands,c.band) && Object.hasOwn(marginSides,c.side)
      && paired(c.comparison) && paired(c.r05Comparison) && list(c.contributions,paired))
    && list(e.signals,s => group(s) && Object.hasOwn(statLabels,s.metric) && Object.hasOwn(statGroups,s.statGroup)
      && windowSize(s.window) && ['below','usual','above'].includes(s.band) && count(s.observed) && count(s.games)
      && [s.meanActualSeconds,s.meanH1Seconds].every(metric))
    && list(e.conditional,c => Object.hasOwn(statLabels,c.metric) && windowSize(c.window)
      && [c.strata,c.aboveCount,c.usualCount].every(count) && [c.aboveMeanSeconds,c.usualMeanSeconds,c.differenceSeconds].every(metric));
}
export function validPerformanceReport(r, id) {
  return Boolean(r && r.reportType === performanceType && r.status === 'completed' && (!id || r.id === id)
    && [r.id,r.sourceRunId,r.baselineRunId,r.snapshotRunId].every(uuid) && performanceSettings(r.cardWindow)
    && r.version === 'h2-performance-analysis-v1' && typeof r.title === 'string' && typeof r.purpose === 'string' && evaluation(r.evaluation) && Array.isArray(r.notes) && r.notes.every(note => typeof note === 'string')
    && Array.isArray(r.seasons) && r.seasons.length === 4 && [2023,2024,2025,2026].every(y => r.seasons.some(s => s?.seasonEndYear === y && evaluation(s.evaluation))));
}
export function validPerformancePlayer(r, item, year) {
  const f = r?.player, keys = r?.metricKeys;
  if (!f || !Array.isArray(keys) || keys.length !== Object.keys(statLabels).length || !keys.every(k => Object.hasOwn(statLabels,k)) || new Set(keys).size !== keys.length) return false;
  const vector = (v, valid) => Array.isArray(v) && v.length === keys.length && v.every(valid);
  return f.gameId === item.gameId && f.playerId === item.playerId && f.seasonEndYear === year && f.teamSeasonId === item.teamSeasonId
    && (f.playerName === null || typeof f.playerName === 'string') && metric(r.actualH2Seconds) && vector(f.observed,metric) && Array.isArray(f.windows)
    && f.windows.length === 4 && [0,5,10,20].every(size => f.windows.some(w => w.size === size && typeof w.source === 'string'
      && vector(w.support,count) && vector(w.expected,metric) && vector(w.perMinute,metric)));
}
