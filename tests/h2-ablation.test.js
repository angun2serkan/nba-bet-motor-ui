import test from 'node:test';
import assert from 'node:assert/strict';
import { validH2Report } from '../src/h2TestDefinitions.js';
import { validAblationSlice } from '../src/h2Ablation.js';
import { fixtureReport as report, fixtureSlice } from './h2-ablation-fixture.js';

test('R12 report requires eight distinct groups, four learners and a decision for every group', () => {
  assert.ok(validH2Report(report,report.id));
  assert.ok(!validH2Report({...report,models:report.models.slice(1)},report.id));
  assert.ok(!validH2Report({...report,groups:report.groups.map(()=>report.groups[0])},report.id));
  assert.ok(!validH2Report({...report,decisions:[]},report.id));
});
test('R12 never presents a mismatched cohort, double-counted contrast or swapped pair', () => {
  const filters = {season:2024,group:'starter'}, slice = fixtureSlice(2024,'starter');
  assert.ok(validAblationSlice(slice,report,filters));
  assert.ok(!validAblationSlice(slice,report,{...filters,season:0}));
  const rows = slice.metrics.rows;
  assert.equal(rows.length,64);
  const check = rows => validAblationSlice({...slice,metrics:{...slice.metrics,rows}},report,filters);
  assert.ok(!check([...rows.slice(1),rows[1]]));
  assert.ok(!check([{...rows[0],beforeVariant:rows[0].afterVariant},...rows.slice(1)]));
  assert.ok(!check([{...rows[0],common:{...rows[0].common,gain:'0'}},...rows.slice(1)]));
});
