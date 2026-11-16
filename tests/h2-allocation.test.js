import test from 'node:test';
import assert from 'node:assert/strict';
import { allocationMethods, allocationType, teamSeconds, validAllocationSlice } from '../src/h2Allocation.js';
import { validH2Report } from '../src/h2TestDefinitions.js';
import { createApi } from '../src/api.js';

const id='e59316a4-2c1f-4672-972d-a5ce4251d42c';
const methods=allocationMethods.map(id=>({id,label:id,formula:'y'}));
test('R11 archive pins report and all seven methods without duplicates',()=>{
  const data={id,reportType:allocationType,title:'R11',summary:'Sonuç',scope:{eligibleGames:12},settings:{alpha:.75},methods};
  assert.ok(validH2Report(data,id));
  assert.equal(validH2Report(data,'20000000-0000-4000-8000-000000000000'),false);
  assert.equal(validH2Report({...data,methods:[...methods.slice(0,-1),methods[0]]},id),false);
});
test('R11 cohort validation separates reference coverage and rejects stale filter results',()=>{
  const selection={season:2024,group:'starter'};
  const slice={reportId:id,...selection,metrics:{eligible:3,common:0,methods,referenceOnly:methods.slice(0,3),teamTotals:[]}};
  assert.ok(validAllocationSlice(slice,id,selection));
  assert.ok(!validAllocationSlice(slice,id,{...selection,group:'all'}));
  assert.ok(!validAllocationSlice({...slice,metrics:{...slice.metrics,referenceOnly:methods}},id,selection));
});
test('R11 full roster sums preserve observed zeros and do not silently sum missing forecasts',()=>{
  const rows=[0,1440,120.4].map(v=>({forecast:{raw:{ridge:v},allocated:{ridge:Math.floor(v)}}}));
  assert.equal(teamSeconds(rows,'raw','ridge'),1560.4);
  assert.equal(teamSeconds(rows,'allocated','ridge'),1560);
  assert.equal(teamSeconds([...rows,{forecast:{raw:{ridge:null}}}],'raw','ridge'),null);
  assert.equal(teamSeconds([],'raw','ridge'),null);
});
test('R11 CSV URL uses the configured backend and only the requested data filters',()=>{
  const api=createApi('https://local.example/');
  const url=new URL(api.h2AllocationCsvUrl(id,{season:2025,group:'all',search:'O’Neal & Jr.'}));
  assert.equal(url.origin,'https://local.example');
  assert.equal(url.pathname,'/api/models/h2-minutes/allocations/'+id+'/players.csv');
  assert.equal(url.searchParams.get('search'),'O’Neal & Jr.');
  assert.equal(url.searchParams.has('group'),false);
});
