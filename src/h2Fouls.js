import { deviationGroups, marginBands, marginSides, validDirectionMetrics } from './h2Deviations.js';
import { snapshotStatus } from './h2Snapshots.js';

export const foulType = 'foul_load_analysis';
export const foulMethods = {
  r05: 'R05 birleşik tahmini', raw: 'Faulsüz temel', linear: 'Temel + faul sayısı',
  category: 'Temel + faul grubu', quarters: 'Faul grubu + çeyrek dağılımı',
};
export const foulBands = {'0':'0 faul','1':'1 faul','2':'2 faul','3':'3 faul','4+':'4 veya daha fazla faul',unknown:'Faul bilinmiyor'};

export function foulSettings(value) {
  const h1BandMinutes = Number(value);
  return Number.isInteger(h1BandMinutes) && h1BandMinutes >= 1 && h1BandMinutes <= 6 ? { h1BandMinutes } : null;
}
export function h1BandLabel(key, width) {
  if (key === 'all') return 'Tüm H1 süreleri';
  if (key === 'zero') return 'H1 0:00';
  if (key === 'unknown') return 'H1 bilinmiyor';
  const upper = Number(key) * width;
  return (upper - width) + ':01–' + Math.min(upper, 24) + ':00';
}

const count = n => Number.isSafeInteger(n) && n >= 0;
const seconds = n => n === null || Number.isFinite(n);
const uuid = s => typeof s === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(s);
const list = (rows, fn) => Array.isArray(rows) && rows.every(r => r && fn(r));
const group = r => Object.hasOwn(deviationGroups, r.group);
const method = s => Object.hasOwn(foulMethods, s);

export function validFoulJob(r, id) {
  return Boolean(r && uuid(r.id) && (!id || r.id === id) && uuid(r.sourceRunId) && foulSettings(r.h1BandMinutes)
    && Object.hasOwn(snapshotStatus, r.status) && r.totalSeasons === 4 && count(r.processedSeasons) && r.processedSeasons <= 4);
}
function paired(r) {
  return group(r) && method(r.reference) && method(r.candidate) && validDirectionMetrics(r.referenceMetrics)
    && validDirectionMetrics(r.candidateMetrics) && r.referenceMetrics.scored === r.candidateMetrics.scored
    && [r.gainSeconds,r.low95Seconds,r.high95Seconds].every(seconds);
}
function matched(c) {
  return group(c) && [c.strata,c.oneCount,c.threeCount,c.games].every(count)
    && [c.oneMeanH2Seconds,c.threeMeanH2Seconds,c.differenceSeconds,c.low95Seconds,c.high95Seconds].every(seconds);
}
function evaluation(r) {
  return r && [r.playerGames,r.games,r.measured].every(count)
    && list(r.groups, c => group(c) && method(c.method) && validDirectionMetrics(c.metrics))
    && list(r.comparisons, paired)
    && list(r.margins, c => group(c) && Object.hasOwn(marginSides,c.side) && Object.hasOwn(marginBands,c.band)
      && c.comparison && paired(c.comparison) && c.r05Comparison && paired(c.r05Comparison))
    && list(r.fouls, c => group(c) && Object.hasOwn(foulBands,c.foulBand) && typeof c.h1Band === 'string'
      && [c.eligible,c.observed,c.games].every(count) && c.observed <= c.eligible
      && [c.meanH1Seconds,c.meanH2Seconds,c.meanQ1Pf,c.meanQ2Pf,c.low95Seconds,c.high95Seconds].every(seconds))
    && list(r.matched, matched) && list(r.playerMatched, matched);
}
export function validFoulReport(r, id) {
  return Boolean(r && r.reportType === foulType && r.version === 'h2-foul-analysis-v1' && r.status === 'completed'
    && [r.id,r.sourceRunId,r.baselineRunId,r.snapshotRunId].every(uuid) && (!id || id === r.id) && foulSettings(r.h1BandMinutes)
    && typeof r.title === 'string' && typeof r.purpose === 'string' && evaluation(r.evaluation)
    && Array.isArray(r.notes) && r.notes.every(s => typeof s === 'string') && Array.isArray(r.seasons) && r.seasons.length === 4
    && [2023,2024,2025,2026].every(y => r.seasons.some(s => s?.seasonEndYear === y && evaluation(s.evaluation))));
}
