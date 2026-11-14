import assert from 'node:assert/strict';
import test from 'node:test';
import { deviationSettings, deviationType, marginType, validDeviationJob } from '../src/h2Deviations.js';
import { validH2Report } from '../src/h2TestDefinitions.js';

const id = 'f49a6852-efdd-4548-9551-b253cb494edd';
const metrics = { eligible: 3, scored: 2, games: 1, under: 0, over: 1, tied: 1, medianErrorSeconds: 30,
  maeSeconds: 30, biasSeconds: 30, meanForecastSeconds: 210, meanActualSeconds: 180 };
const common = { playerGames:3, games:1, measured:2 };
const main = { ...common, groups: [{group:'all', method:'r05', metrics}], deviations:[], comparisons:[] };
const margin = { ...common, margins: [{group:'all',side:'leading',band:'21+',metrics}] };
const report = (type, data) => ({
  id, reportType:type, status:'completed', sourceRunId:id, snapshotRunId:id, historyWindow:10, minGames:5,
  sourceInputHash:'f'.repeat(64), sourceTargetHash:'e'.repeat(64), version:'h2-deviation-analysis-v1',
  title:'R06', purpose:'R06 araştırması', notes:[], evaluation:data,
  seasons:[2023,2024,2025,2026].map(seasonEndYear => ({seasonEndYear, evaluation:data})),
});

test('R06 requires at least two prior matches and respects the chosen window', () => {
  assert.deepEqual(deviationSettings('10','5'), {historyWindow:10,minGames:5});
  for (const [window,min] of [[2,3],[1,1],[10,1],[82,83],[83,5],['',2],[3.1,2],[10,'']]) {
    assert.equal(deviationSettings(window,min),null);
  }
  const job = { id, sourceRunId:id, historyWindow:10, minGames:5, status:'running', totalSeasons:4, processedSeasons:2 };
  assert.equal(validDeviationJob(job,id),true);
  assert.equal(validDeviationJob({...job,processedSeasons:5}),false);
});

test('R06 archive opens two independent report types and enforces the sign-count denominator', () => {
  assert.ok(validH2Report(report(deviationType,main),id));
  assert.ok(validH2Report(report(marginType,margin),id));
  assert.equal(validH2Report(report(deviationType,margin),id),false);
  assert.equal(validH2Report(report(marginType,main),id),false);
  assert.equal(validH2Report(report(marginType,margin),'wrong'),false);
  const invalid = {...margin, margins:[{...margin.margins[0], metrics:{...metrics,tied:2}}]};
  assert.equal(validH2Report(report(marginType,invalid),id),false);
});
