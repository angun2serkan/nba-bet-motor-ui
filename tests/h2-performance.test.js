import assert from 'node:assert/strict';
import test from 'node:test';
import { createApi } from '../src/api.js';
import { performanceDeviation, performanceSettings, performanceType, statLabels, validPerformanceJob, validPerformancePlayer } from '../src/h2Performance.js';
import { validH2Report } from '../src/h2TestDefinitions.js';

const id = 'ceac48c7-3cc8-468d-98ed-85572393c01c';
const metrics = {eligible:4,scored:3,games:2,under:1,over:1,tied:1,medianErrorSeconds:0,maeSeconds:10,
  biasSeconds:2,meanForecastSeconds:302,meanActualSeconds:300};
const pair = {group:'starter',reference:'base',candidate:'combined',referenceMetrics:metrics,candidateMetrics:metrics,gainSeconds:0,low95Seconds:-1,high95Seconds:1};
const evaluation = {games:2,playerGames:4,measured:3,groups:[{group:'starter',method:'base',metrics}],comparisons:[pair],
  margins:[{group:'starter',side:'leading',band:'1-5',comparison:pair,r05Comparison:{...pair,reference:'r05'},contributions:[{...pair,candidate:'rebounds'}]}],
  signals:[{group:'starter',statGroup:'rebounds',window:5,metric:'orb',band:'above',observed:3,games:2,meanH1Seconds:600,meanActualSeconds:300}],
  conditional:[{metric:'orb',window:0,strata:1,aboveCount:2,usualCount:2,aboveMeanSeconds:300,usualMeanSeconds:200,differenceSeconds:100}]};
const report = {id,title:'R08',purpose:'H1 üretimini ölç',version:'h2-performance-analysis-v1',status:'completed',reportType:performanceType,
  sourceRunId:id,baselineRunId:id,snapshotRunId:id,notes:[],cardWindow:'all',evaluation,seasons:[2023,2024,2025,2026].map(seasonEndYear=>({seasonEndYear,evaluation}))};

test('R08 stores one selected window mode and preserves unsupported values separately from zero',()=>{
  for(const cardWindow of ['all','season','last5','last10','last20']) assert.deepEqual(performanceSettings(cardWindow),{cardWindow});
  for(const invalid of [5,undefined,'last30']) assert.equal(performanceSettings(invalid),null);
  assert.equal(performanceDeviation(6,1.25),4.75);
  assert.equal(performanceDeviation(0,0),0);
  assert.equal(performanceDeviation(4,null),null);
  assert.equal(performanceDeviation(null,0),null);
  assert.equal(validPerformanceJob({id,sourceRunId:id,cardWindow:'last10',totalSeasons:4,processedSeasons:2,status:'running'},id),true);
});

test('R08 Reports rejects a mismatched run, source, paired sample, or signal definition',()=>{
  assert.equal(validH2Report(report,id),true);
  assert.equal(validH2Report(report,'other'),false);
  assert.equal(validH2Report({...report,snapshotRunId:null},id),false);
  assert.equal(validH2Report({...report,seasons:report.seasons.slice(1)},id),false);
  const mismatched = {...pair,candidateMetrics:{...metrics,scored:2,under:0}};
  assert.equal(validH2Report({...report,evaluation:{...evaluation,comparisons:[mismatched]}},id),false);
  assert.equal(validH2Report({...report,evaluation:{...evaluation,conditional:null}},id),false);
  assert.equal(validH2Report({...report,evaluation:{...evaluation,signals:[{...evaluation.signals[0],metric:'unknown'}]}},id),false);
});

test('R08 player evidence requires the requested game, all periods, and aligned observed and expected statistics',()=>{
  const metricKeys = Object.keys(statLabels), array = value => Array(metricKeys.length).fill(value);
  const item = {playerId:12,gameId:34,teamSeasonId:56};
  const player = {...item,seasonEndYear:2024,playerName:null,observed:array(0),
    windows:[0,5,10,20].map(size=>({size,source:'card',support:array(0),perMinute:array(null),expected:array(0)}))};
  const detail = {player,metricKeys,actualH2Seconds:0};
  assert.equal(validPerformancePlayer(detail,item,2024),true);
  assert.equal(validPerformancePlayer(detail,item,2025),false);
  assert.equal(validPerformancePlayer(detail,{...item,gameId:35},2024),false);
  for(const wrong of [{...player,observed:[]},{...player,windows:player.windows.slice(1)}, {...player,windows:Array(4).fill(player.windows[0])}])
    assert.equal(validPerformancePlayer({...detail,player:wrong},item,2024),false);
});

test('R08 API retries use a stable body and player reads retain season and search scope',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    requests.push([url,init.method || 'GET',init.body && JSON.parse(init.body)]);return new Response('{}');
  });
  const api=createApi(), path='/api/models/h2-minutes/performance-analyses';
  await api.latestH2Performance(); await api.createH2Performance({idempotencyKey:'first',cardWindow:'all',unused:1}); await api.h2Performance(id); await api.cancelH2Performance(id);
  await api.h2PerformancePlayers(id,{seasonEndYear:2024,page:2,pageSize:10,search:'A & B'});
  await api.h2PerformancePlayer(id,2024,12,34);
  assert.deepEqual(requests,[[path+'/latest','GET',undefined],[path,'POST',{idempotencyKey:'first',cardWindow:'all'}],
    [path+'/'+id,'GET',undefined],[path+'/'+id+'/cancel','POST',undefined],
    [path+'/'+id+'/players?seasonEndYear=2024&page=2&pageSize=10&search=A+%26+B','GET',undefined],
    [path+'/'+id+'/seasons/2024/games/12/players/34','GET',undefined]]);
});
