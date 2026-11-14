import test from 'node:test';
import assert from 'node:assert/strict';
import { activeRoleJob, leaderLabel, roleSettings, roleTime, validRoleJob, validRoleReport } from '../src/h2Roles.js';

const id = 'f49a6852-efdd-4548-9551-b253cb494edd';
test('R04 translates the editable H1 tolerance to exact seconds and validates the sample size', () => {
  assert.deepEqual(roleSettings('1','5'), { toleranceSeconds: 60, minGames: 5 });
  assert.deepEqual(roleSettings('0.5','8'), { toleranceSeconds: 30, minGames: 8 });
  assert.deepEqual(roleSettings('0','1'), { toleranceSeconds: 0, minGames: 1 });
  assert.deepEqual(roleSettings('24','82'), { toleranceSeconds: 1440, minGames: 82 });
  for (const args of [['','5'],['-1','5'],['1',''],['1','0'],['1','83'],['1','5.1'],['0.001','5'],['25','5']])
    assert.equal(roleSettings(...args), null);
});
test('R04 keeps missing duration, actual zero, and roster presence with zero H1 distinct', () => {
  assert.equal(roleTime(null), '—'); assert.equal(roleTime(0), '0:00'); assert.equal(roleTime(89.8), '1:30');
  assert.equal(leaderLabel({context:'present',leaderH1Zero:true}), 'Kadroda · H1 0:00');
  assert.equal(leaderLabel({context:'absent'}), 'Kadroda yok');
});
test('R04 pins job identity, four-season progress, settings and archive structure', () => {
  const job = { id, sourceRunId:id, toleranceSeconds:60, minGames:5, totalSeasons:4, processedSeasons:1, status:'running' };
  assert.ok(activeRoleJob(job)); assert.ok(validRoleJob(job,id)); assert.ok(!validRoleJob({...job, processedSeasons:5}));
  assert.ok(!validRoleJob({...job, minGames:0})); assert.ok(!validRoleJob(job,'another-id'));
  assert.ok(!validRoleReport({...job,reportType:'role_analysis',status:'completed'}));
});
