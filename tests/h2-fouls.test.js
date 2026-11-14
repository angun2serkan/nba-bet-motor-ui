import assert from 'node:assert/strict';
import test from 'node:test';
import { foulSettings, foulType, h1BandLabel, validFoulJob } from '../src/h2Fouls.js';
import { validH2Report } from '../src/h2TestDefinitions.js';
import { createApi } from '../src/api.js';

const id = '4359cde8-39f7-4c4c-b937-0dbe0ab9eb5f';
const metrics = {eligible:4,scored:3,games:2,under:1,over:2,tied:0,medianErrorSeconds:1,
  maeSeconds:25,biasSeconds:10,meanForecastSeconds:300,meanActualSeconds:290};
const pair = {group:'all',reference:'raw',candidate:'category',referenceMetrics:metrics,candidateMetrics:metrics,gainSeconds:0,low95Seconds:0,high95Seconds:0};
const matched = {group:'all',strata:0,oneCount:0,threeCount:0,games:0,oneMeanH2Seconds:null,threeMeanH2Seconds:null,
  differenceSeconds:null,low95Seconds:null,high95Seconds:null};
const ev = {playerGames:4,games:2,measured:3,groups:[{group:'all',method:'raw',metrics}],
  comparisons:[pair],margins:[{group:'all',side:'all',band:'1-5',comparison:pair,r05Comparison:{...pair,reference:'r05'}}],
  matched:[matched],playerMatched:[matched],fouls:[]};
const report = {id,reportType:foulType,status:'completed',title:'Faul',purpose:'Süre ve faul',sourceRunId:id,
  baselineRunId:id,snapshotRunId:id,h1BandMinutes:2,version:'h2-foul-analysis-v1',evaluation:ev,
  notes:[],seasons:[2023,2024,2025,2026].map(seasonEndYear => ({seasonEndYear,evaluation:ev}))};

test('R07 H1 strata keep zero separate and end at 24 minutes even for uneven widths', () => {
  assert.deepEqual(foulSettings('2'),{h1BandMinutes:2});
  for (const x of ['',0,1.5,7]) assert.equal(foulSettings(x),null);
  assert.equal(h1BandLabel('zero',2),'H1 0:00');
  assert.equal(h1BandLabel('6',2),'10:01–12:00');
  assert.equal(h1BandLabel('5',5),'20:01–24:00');
  assert.equal(validFoulJob({id,sourceRunId:id,status:'queued',processedSeasons:0,totalSeasons:4,h1BandMinutes:2},id),true);
});

test('R07 archived research enforces paired cohorts, season scope, sources and matched sensitivity outputs', () => {
  assert.equal(validH2Report(report,id),true);
  assert.equal(validH2Report({...report,baselineRunId:null},id),false);
  assert.equal(validH2Report({...report,seasons:report.seasons.slice(1)},id),false);
  assert.equal(validH2Report({...report,evaluation:{...ev,playerMatched:null}},id),false);
  assert.equal(validH2Report({...report,evaluation:{...ev,comparisons:[{...pair,candidateMetrics:{...metrics,scored:2,over:1}}]}},id),false);
});

test('R07 UI creates a reproducible request and reads status and cancellation through its own endpoints',async t=>{
  const requests = [];
  t.mock.method(globalThis,'fetch',async (url,init) => {
    requests.push([url,init.method || 'GET',init.body && JSON.parse(init.body)]);
    return new Response('{}');
  });
  const api = createApi(), path = '/api/models/h2-minutes/foul-analyses';
  await api.latestH2Foul();
  await api.createH2Foul({h1BandMinutes:2,idempotencyKey:'try-once',extraneous:true});
  await api.h2Foul(id); await api.cancelH2Foul(id);
  assert.deepEqual(requests,[[path+'/latest','GET',undefined],[path,'POST',{h1BandMinutes:2,idempotencyKey:'try-once'}],
    [path+'/'+id,'GET',undefined],[path+'/'+id+'/cancel','POST',undefined]]);
});
