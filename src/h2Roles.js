import { minutes } from './format.js';

const isCount = x => Number.isSafeInteger(x) && x >= 0;
const uuid = x => typeof x === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/i.test(x);
export const roleTime = seconds => Number.isFinite(seconds) ? minutes(Math.round(seconds)) : '—';
export const roleBand = seconds => '±' + (seconds % 60 === 0 ? (seconds / 60) + ' dk' : seconds + ' sn');
export const activeRoleJob = job => job?.status === 'queued' || job?.status === 'running';

export function roleSettings(bandMinutes, sample) {
  if (String(bandMinutes).trim() === '' || String(sample).trim() === '') return null;
  const rawSeconds = Number(bandMinutes) * 60;
  const toleranceSeconds = Math.round(rawSeconds), minGames = Number(sample);
  if (!isCount(toleranceSeconds) || toleranceSeconds > 1440 || Math.abs(toleranceSeconds - rawSeconds) > 1e-6
    || !Number.isSafeInteger(minGames) || minGames < 1 || minGames > 82) return null;
  return { toleranceSeconds, minGames };
}

export function validRoleJob(value, id) {
  return value && uuid(value.id) && (!id || value.id === id) && uuid(value.sourceRunId)
    && ['queued', 'running', 'completed', 'failed', 'cancelled'].includes(value.status)
    && validSettings(value) && value.totalSeasons === 4 && isCount(value.processedSeasons) && value.processedSeasons <= 4;
}

function validSettings(value) {
  return isCount(value.toleranceSeconds) && value.toleranceSeconds <= 1440
    && Number.isInteger(value.minGames) && value.minGames >= 1 && value.minGames <= 82;
}
function validSeason(s) {
  const counts = ['playerGames','covered','lowSupport','noMatches','missingH1','unknownContext'];
  const amounts = ['firstSeconds','secondSeconds','otherSeconds','unrankedSeconds','totalSeconds'];
  const groups = list => Array.isArray(list) && list.every(r => r && counts.every(key => isCount(r[key])));
  const t = s?.teamTotals, o = t?.observed;
  return s && [s.games,s.historyOnlyGames,s.playerGames,s.covered].every(isCount) && s.covered <= s.playerGames
    && groups(s.roles) && groups(s.secondContexts) && t && o
    && ['teams','completeTeams','offBudgetTeams','missingTargetTeams'].every(key => isCount(t[key]))
    && ['teams','maxAbsoluteDeltaSeconds',...amounts].every(key => isCount(o[key]));
}

export function validAnalysisSource(value, id) {
  return value && uuid(value.id) && (!id || value.id === id) && uuid(value.sourceRunId) && value.status === 'completed'
    && typeof value.title === 'string' && typeof value.purpose === 'string' && digest(value.sourceInputHash) && digest(value.sourceTargetHash)
    && validSettings(value);
}
export function validRoleReport(value, id) {
  return validAnalysisSource(value, id) && value.reportType === 'role_analysis' && value.version === 'h2-role-analysis-v1'
    && Array.isArray(value.seasons) && value.seasons.length === 4 && [2023,2024,2025,2026].every(y => value.seasons.some(s => s?.seasonEndYear === y))
    && value.seasons.every(validSeason) && Array.isArray(value.notes) && value.notes.every(note => typeof note === 'string');
}

export const roleLabels = { first: 'Birinci tercih', second: 'İkinci tercih', other: 'Diğer tercihler', unranked: 'Sırası bilinmiyor' };
export const contextLabels = { present: 'Kadroda', absent: 'Kadroda yok', unknown: 'Bilinmiyor', not_applicable: '—' };
export const supportLabels = { supported: 'Yeterli örnek', low_support: 'Az örnek', no_matches: 'Geçerli benzer maç yok', missing_h1: 'H1 eksik', unknown_context: 'Kadro koşulu bilinmiyor' };
export const roleOrder = ['first', 'second', 'other', 'unranked'];
export const roleLabel = key => roleLabels[key] || 'Bilinmiyor';
export const leaderLabel = row => row.context === 'present' && row.leaderH1Zero === true ? 'Kadroda · H1 0:00' : contextLabels[row.context] ?? '—';
export const supportLabel = key => supportLabels[key] || 'Kapsam bilinmiyor';
