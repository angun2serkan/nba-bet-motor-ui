import test from 'node:test';
import assert from 'node:assert/strict';
import { observedBand, researchType, validResearchSlice } from '../src/h2Research.js';
import { validH2Report } from '../src/h2TestDefinitions.js';

test('R10 archive validation pins question, report and source representation', () => {
  const id='4df71c26-36df-416c-95e2-61f356e26a96';
  const report={id,title:'R10 H01',reportType:researchType,summary:'Bir sonuç',question:'H1 süreyi açıklıyor mu?',questionId:'H01',
    primaryVariant:'h1',candidates:[],scope:{seasons:[2023,2024,2025,2026]}};
  assert.equal(validH2Report(report,id),true);
  assert.equal(validH2Report({...report,questionId:'R01'},id),false);
  assert.equal(validH2Report({...report,id:'other'},id),false);
});

test('R10 bias intervals project onto the observed-time axis with reversed endpoints', () => {
  assert.deepEqual(observedBand({predictedSeconds:600,low95Seconds:-60,high95Seconds:-20}),[620,660]);
  assert.equal(observedBand({predictedSeconds:600,low95Seconds:null,high95Seconds:null}),null);
});

test('R10 slice cannot substitute another filter or model; empty slices remain readable', () => {
  const filters={season:2026,group:'bench_zero',model:'ridge'};
  const response={...filters,reportId:'id',metrics:{common:0,model:'ridge',calibration:[],variantEffects:[]}};
  assert.ok(validResearchSlice(response,'id',filters));
  assert.ok(validResearchSlice({...response,metrics:null},'id',filters));
  assert.equal(validResearchSlice(response,'id',{...filters,model:'ebm'}),false);
  assert.equal(validResearchSlice({...response,metrics:{...response.metrics,model:'ebm'}},'id',filters),false);
});
