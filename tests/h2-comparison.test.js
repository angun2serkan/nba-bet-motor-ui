import assert from 'node:assert/strict';
import test from 'node:test';
import { comparisonFilters, gainExtent, gainPosition, supportsR09 } from '../src/h2Comparisons.js';
import { parseRoute, paths, routeHref } from '../src/routes.js';
import { validH2Report } from '../src/h2TestDefinitions.js';
import { createApi } from '../src/api.js';

const id='4745a212-00df-4900-bc62-d9210404bc18';

test('comparison bookmark roundtrip retains historical run, cohort, step and variant', () => {
  const route=parseRoute(routeHref(paths.h2Comparisons,{runId:id,step:'R08',variant:'raw',seasonEndYear:'2026',group:'bench_zero',band:'21+',side:'leading'}));
  assert.equal(route.query.runId,id);
  assert.deepEqual(comparisonFilters(route.query),{step:'R08',variant:'raw',season:'2026',group:'bench_zero',band:'21+',side:'leading'});
  assert.equal(parseRoute('#/models/h2-minutes/comparisons?runId=17&step=R10&variant=/bad').query.variant,'');
  assert.equal(parseRoute('#/models/h2-minutes/comparisons?step=constructor&variant=base').query.variant,'');
});

test('gain chart has a common scale including uncertainty and both directions', () => {
  const extent=gainExtent([{gainSeconds:1,low95Seconds:-2,high95Seconds:3},{gainSeconds:null,low95Seconds:null,high95Seconds:null}]);
  assert.ok(extent>3);
  assert.equal(gainPosition(0,extent),50);
  assert.ok(gainPosition(-2,extent)<50 && gainPosition(3,extent)>50 && gainPosition(3,extent)<100);
});

test('comparison reports require a valid parent run and experiment identity', () => {
  const value={reportType:'h2_model_experiment',runId:id,id,title:'R07',status:'completed',model:'ebm',step:'R07',variant:'quarters'};
  assert.ok(validH2Report(value,id)); assert.equal(validH2Report({...value,model:'missing'},id),false);
  assert.equal(validH2Report({...value,runId:null},id),false);
});

test('R09 filters and archive links preserve the four supported cumulative variants', () => {
  for (const variant of ['base','margin','role_margin','q4']) {
    const query = parseRoute(routeHref(paths.h2Comparisons,{runId:id,step:'R09',variant,group:'starter',side:'trailing',band:'21+'})).query;
    assert.equal(query.step,'R09');
    assert.equal(query.variant,variant);
    assert.equal(query.side,'trailing');
    assert.ok(validH2Report({reportType:'h2_model_experiment',runId:id,id,title:'R09',status:'completed',model:'ebm',step:'R09',variant},id));
  }
  assert.equal(parseRoute('#/models/h2-minutes/comparisons?step=R09&variant=combined').query.variant,'');
});

test('R09 starts only when the API identifies the supported scope, including before its first run', () => {
  assert.equal(supportsR09({items:[]}),false);
  assert.equal(supportsR09(null),false);
  assert.equal(supportsR09({items:[{id}]}),false);
  assert.equal(supportsR09({items:[{scope:'R04-R08'},{scope:'R09'}]}),false);
  assert.equal(supportsR09({items:[{scope:'R09'}]}),true);
  assert.equal(supportsR09({scope:'R09',items:[]}),true);
});

test('player and breakdown reads use the same filters including signed-side and positive-margin band',async()=>{
  const saved=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,init)=>{calls.push({url:new URL(url),init});return new Response(JSON.stringify({}),{status:200});};
  const api=createApi('http://127.0.0.1:5310');
  try {
    const options={step:'R08',variant:'raw',season:'',group:'all',side:'leading',band:'21+'};
    await api.h2ComparisonSummary(id,options); await api.h2ComparisonBreakdown(id,options);
    await api.h2ComparisonPlayers(id,{...options,page:2,pageSize:25,search:"O'Neale"});
    for(const c of calls) {
      assert.equal(c.url.searchParams.get('band'),'21+');assert.equal(c.url.searchParams.get('side'),'leading');
      assert.equal(c.url.searchParams.has('season'),false);assert.equal(c.url.searchParams.has('group'),false);
      assert.equal(c.init.method,undefined);
    }
    assert.equal(calls[2].url.searchParams.get('page'),'2');assert.equal(calls[2].url.searchParams.get('search'),"O'Neale");
  } finally {globalThis.fetch=saved;}
});
