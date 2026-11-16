import { number } from './format.js';

export const ablationType = 'h2_minutes_ablation';
export const ablationModels = ['ridge', 'random_forest', 'catboost', 'ebm'];
export const decisionLabels = { retain: 'Tut', uncertain: 'Kararsız', remove: 'Ele' };
export const ablationModes = { add: 'Sade modele ekleme', drop: 'Tam modelden çıkarma' };
export const signedGain = value => Number.isFinite(value) && value > 0 ? '+'+number(value) : number(value);
export const gainInterval = m => Number.isFinite(m.low95) && Number.isFinite(m.high95) ? signedGain(m.low95)+' … '+signedGain(m.high95) : '—';

const count = value => Number.isSafeInteger(value) && value >= 0;
const text = value => typeof value === 'string' && value.length > 0;
const distinct = values => new Set(values).size === values.length;
const metric = value => value === null || Number.isFinite(value);

export function validAblationReport(value, id) {
  if (value?.id !== id || value.reportType !== ablationType || !text(value.title) || !text(value.summary)
    || !count(value.scope?.eligiblePlayerGames) || !count(value.scope?.commonPlayerGames)
    || !Array.isArray(value.models) || value.models.length !== ablationModels.length
    || !ablationModels.every(key => value.models.some(m => m?.id === key && text(m.label)))
    || !Array.isArray(value.groups) || value.groups.length !== 8
    || !value.groups.every(g => text(g?.id) && text(g.label) && text(g.description)
      && [g.addBefore,g.addAfter,g.dropBefore,g.dropAfter].every(text))
    || !distinct(value.groups.map(g => g.id))) return false;
  return Array.isArray(value.decisions) && value.decisions.length === value.groups.length
    && value.groups.every(g => value.decisions.some(d => d?.groupId === g.id && Object.hasOwn(decisionLabels,d.status) && text(d.reason)
      && (d.models === undefined || (Array.isArray(d.models) && d.models.length === ablationModels.length
        && ablationModels.every(id => d.models.some(m => m?.model === id && Object.hasOwn(decisionLabels,m.status)
          && count(m.positiveSeasons) && count(m.negativeSeasons)))))));
}

function validMeasures(value, fallback) {
  return count(value?.players) && count(value.games) && count(value.teams)
    && [value.rawBeforeMae,value.rawAfterMae,value.rawGain,value.allocatedBeforeMae,value.allocatedAfterMae,
      value.gain,value.low95,value.high95,value.beforeRmse,value.afterRmse,value.rmseGain,value.beforeBias,
      value.afterBias,value.b2Mae,value.gainVsB2].every(metric)
    && (!fallback || (count(value.beforeFallbackPlayers) && count(value.afterFallbackPlayers)));
}

function validBreakdown(value) {
  return count(value?.players) && count(value.games)
    && [value.gain,value.low95,value.high95,value.beforeBias,value.afterBias,value.rawGain].every(metric)
    && [value.beforeFallbackPlayers,value.afterFallbackPlayers,value.bothLearnedPlayers].every(count);
}

const validBucket = b => ['expected','margin','condition'].includes(b?.kind) && text(b.id) && text(b.label)
  && validBreakdown(b) && validBreakdown(b.operational);

export function validAblationSlice(value, report, filters) {
  if (value?.reportId !== report.id || value.season !== filters.season || value.group !== filters.group) return false;
  const data = value.metrics;
  if (data === null) return true;
  if (!count(data?.commonPlayerGames) || !count(data.eligiblePlayerGames) || !Array.isArray(data.rows)
    || data.rows.length !== report.groups.length * ablationModels.length * 2) return false;
  const unique = new Set();
  for (const row of data.rows) {
    if (!ablationModels.includes(row?.model) || !Object.hasOwn(ablationModes,row.mode)) return false;
    const group = report.groups.find(g => g.id === row.groupId);
    if (!group || row.beforeVariant !== group[row.mode+'Before'] || row.afterVariant !== group[row.mode+'After']
      || !validMeasures(row.common,false) || !validMeasures(row.operational,true)
      || !Array.isArray(row.breakdowns) || !row.breakdowns.every(validBucket)) return false;
    unique.add(JSON.stringify([row.model,row.groupId,row.mode]));
  }
  if (unique.size !== data.rows.length || !Array.isArray(data.components)) return false;
  return data.components.every(c => ablationModels.includes(c?.model) && report.groups.some(g => g.id === c.groupId)
    && text(c.componentId) && text(c.label) && validMeasures(c.common,false) && validMeasures(c.operational,true)
    && Array.isArray(c.breakdowns) && c.breakdowns.every(b => b?.kind === 'condition' && validBucket(b)))
    && distinct(data.components.map(c => JSON.stringify([c.model,c.groupId,c.componentId])));
}
