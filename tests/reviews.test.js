import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEdits, localIssues, planReviewRowUpdate, reviewFields, updateReviewRow } from '../src/reviews.js';
import { createApi } from '../src/api.js';

const fixture = () => ({ gameTeams: [{ teamSeasonId: 1, reportedScore: 100 }], gameScopes: [0, 1, 2, 3, 4].map(scopeNo => ({ scopeNo })),
  lineScores: [1, 2, 3, 4].map(scopeNo => ({ teamSeasonId: 1, scopeNo, pts: 25 })),
  teamBoxScores: [0, 1, 2, 3, 4].map(scopeNo => ({ teamSeasonId: 1, scopeNo, fgm: scopeNo ? 12 : 48, fg3m: 0, ftm: scopeNo ? 1 : 4, pts: scopeNo ? 25 : 100 })),
  playerBoxScores: [],
});
test('review edits preserve immutable source rows and legitimate zero values', () => {
  const source = fixture();
  const next = updateReviewRow(source, source.teamBoxScores[1], 'fg3m', 0);
  assert.deepEqual(buildEdits(source, next), []);
  const changed = updateReviewRow(source, source.teamBoxScores[1], 'pts', 28);
  assert.equal(source.teamBoxScores[1].pts, 25);
  assert.deepEqual(buildEdits(source, changed), [{ teamSeasonId: 1, playerId: null, scopeNo: 1, field: 'pts', value: 28 }]);
  assert.throws(() => updateReviewRow(source, source.teamBoxScores[1], 'gameId', 9));
  assert.throws(() => updateReviewRow(source, source.teamBoxScores[1], 'pts', -1));
  assert.throws(() => updateReviewRow(source, source.teamBoxScores[1], 'pts', 1.5));
});
test('review feedback checks source score, shooting formula and period sums without making missing values zero', () => {
  const source = fixture();assert.deepEqual(localIssues(source), []);
  const changed = updateReviewRow(source, source.teamBoxScores[1], 'pts', 28);
  assert.deepEqual(new Set(localIssues(changed).map(x => x.code)), new Set(['line_score', 'scoring_formula', 'period_total']));
  const missing = updateReviewRow(source, source.teamBoxScores[1], 'fgm', null);
  assert.deepEqual(localIssues(missing), []);
});
test('review API sends versions and edits, omits empty filters and displays validation/conflict details', async () => {
  const original = globalThis.fetch;const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options });return new Response('{}', { status: 200 }); };
  try {
    const api = createApi();
    await api.reviews({ seasonEndYear: '', status: 'pending', page: 1 });
    assert.equal(calls[0].url, '/api/data-reviews?status=pending&page=1');
    await api.saveReview(4, { version: 2, edits: [], reason: 'checked', reviewer: 'local' });
    assert.equal(calls[1].options.method, 'PUT');assert.equal(JSON.parse(calls[1].options.body).version, 2);
    await api.approveReview(4, { version: 3, edits: [] });assert.equal(calls[2].url, '/api/data-reviews/4/approve');
    await api.reopenReview(4, 4);assert.deepEqual(JSON.parse(calls[3].options.body), { version: 4 });
    globalThis.fetch = async () => new Response(JSON.stringify({ title: 'Invalid correction', detail: 'Tutarsızlıklar giderilmeden onay verilemez.' }), { status: 400 });
    await assert.rejects(api.approveReview(4, {}), /Tutarsızlıklar/);
    globalThis.fetch = async () => new Response(JSON.stringify({ title: 'Review changed', detail: 'Güncel kaydı açın.' }), { status: 409 });
    await assert.rejects(api.saveReview(4, {}), /Güncel kaydı/);
  } finally { globalThis.fetch = original; }
});

test('resolved issues remain in the checklist and only explicit checks enable signoff', async () => {
  const { reviewChecklist, reviewEvidence, reviewIssueKey, confirmedReviewChecks } = await import('../src/reviews.js');
  const source = fixture();
  const invalid = updateReviewRow(source, source.teamBoxScores[1], 'pts', 28);
  const items = localIssues(invalid).map(issue => ({ issue, key: reviewIssueKey(issue) }));
  assert.equal(items.length, 3);
  assert(reviewChecklist(items, invalid, []).every(item => !item.resolved && !item.checked));
  const fixed = reviewChecklist(items, source, []);
  assert.equal(fixed.length, 3);assert(fixed.every(item => item.resolved && !item.checked));
  const signed = fixed.map(item => ({ key: item.key, evidence: reviewEvidence(item.issue, source) }));
  assert.equal(confirmedReviewChecks(reviewChecklist(items, source, signed)).length, 3);
  const unrelated = updateReviewRow(source, source.teamBoxScores[2], 'ast', 2);
  assert.equal(confirmedReviewChecks(reviewChecklist(items, unrelated, signed)).length, 3);
  const changedAgain = updateReviewRow(source, source.teamBoxScores[1], 'pts', 28);
  assert.equal(confirmedReviewChecks(reviewChecklist(items, changedAgain, signed)).length, 0);
  assert.equal(confirmedReviewChecks(reviewChecklist(items, source, [])).length, 0);
});

test('shooting rule identities distinguish constraints and evidence matches the backend canonical arrays', async () => {
  const { reviewEvidence, reviewIssueKey } = await import('../src/reviews.js');
  const source = fixture();
  const issue = { code: 'line_score', teamSeasonId: 1, playerId: null, scopeNo: 1, field: 'pts' };
  assert.equal(reviewIssueKey(issue), 'line_score:1:team:1:pts:');
  assert.equal(reviewEvidence(issue, source), '[["line",1,null,1,"pts",25],["team",1,null,1,"pts",25]]');
  assert.notEqual(reviewIssueKey({ ...issue, code: 'shooting', field: 'fgm', rule: 'fgm:fga' }), reviewIssueKey({ ...issue, code: 'shooting', field: 'fgm', rule: 'fg2' }));
});


test('unattributed team turnovers preserve the true total and do not block review signoff', async () => {
  const { reviewChecklist, reviewIssueKey } = await import('../src/reviews.js');
  const batch = fixture();
  const periods = [3, 2, 4, 3];
  for (const row of batch.teamBoxScores) row.tov = row.scopeNo === 0 ? 14 : periods[row.scopeNo - 1];
  batch.playerBoxScores = [0, 1, 2, 3, 4].map(scopeNo => ({ teamSeasonId: 1, playerId: 11, scopeNo,
    secondsPlayed: scopeNo === 0 ? 2880 : 720, pts: scopeNo === 0 ? 24 : 6, tov: scopeNo === 0 ? 12 : periods[scopeNo - 1] }));
  const before = JSON.stringify(batch);
  assert.equal(localIssues(batch).filter(x => x.field === 'tov').length, 0);
  const legacy = { code: 'period_total', teamSeasonId: 1, playerId: null, scopeNo: 0, field: 'tov', expected: 14, actual: 12 };
  assert.deepEqual(reviewChecklist([{ key: reviewIssueKey(legacy), issue: legacy }], batch, []), []);
  assert.equal(JSON.stringify(batch), before);
  const badPlayer = structuredClone(batch);badPlayer.playerBoxScores[1].tov++;
  assert(localIssues(badPlayer).some(x => x.code === 'period_total' && x.field === 'tov' && x.playerId === 11));
});


const propagationFixture = () => {
  const batch = fixture();
  for (const row of batch.teamBoxScores) {
    for (const field of reviewFields) row[field] = row.scopeNo === 0 ? 12 : 3;
    row.tov = row.scopeNo === 0 ? 14 : 3;
  }
  batch.playerBoxScores = batch.teamBoxScores.map(row => ({ ...row, playerId: 11, tov: row.scopeNo === 0 ? 12 : 3 }));
  batch.teamBoxScores.push(...batch.teamBoxScores.map(row => ({ ...row, teamSeasonId: 2 })));
  batch.playerBoxScores.push(...batch.playerBoxScores.map(row => ({ ...row, teamSeasonId: 2, playerId: 22 })));
  return batch;
};
const stat = (batch, playerId, scopeNo, field, teamSeasonId = 1) => batch[playerId == null ? 'teamBoxScores' : 'playerBoxScores']
  .find(row => row.teamSeasonId === teamSeasonId && (row.playerId ?? null) === playerId && row.scopeNo === scopeNo)?.[field];

test('each player count edit adjusts exactly the same team period and both game totals by its delta', () => {
  for (const field of reviewFields) {
    const source = propagationFixture();const before = structuredClone(source);
    const player = source.playerBoxScores.find(row => row.playerId === 11 && row.scopeNo === 2);
    const next = updateReviewRow(source, player, field, 5);
    assert.equal(stat(next, 11, 2, field), 5);
    assert.equal(stat(next, null, 2, field), 5);
    assert.equal(stat(next, 11, 0, field), 14);
    assert.equal(stat(next, null, 0, field), field === 'tov' ? 16 : 14);
    assert.equal(buildEdits(source, next).length, 4);
    assert.deepEqual(source, before);
    assert.deepEqual(next.lineScores, source.lineScores);assert.deepEqual(next.gameTeams, source.gameTeams);
    assert.deepEqual(next.playerBoxScores.filter(row => row.playerId === 22), source.playerBoxScores.filter(row => row.playerId === 22));
    assert.deepEqual(next.teamBoxScores.filter(row => row.teamSeasonId === 2), source.teamBoxScores.filter(row => row.teamSeasonId === 2));
    for (const row of next.playerBoxScores.filter(row => row.playerId === 11 && row.scopeNo !== 0 && row.scopeNo !== 2))
      assert.deepEqual(row, source.playerBoxScores.find(x => x.playerId === row.playerId && x.scopeNo === row.scopeNo));
  }
});

test('successive edits, zero, reversion and a loaded draft use current values without accumulating twice', () => {
  const source = propagationFixture();const stale = source.playerBoxScores[1];
  let next = updateReviewRow(source, stale, 'ast', 5);
  next = updateReviewRow(next, stale, 'ast', 7);
  assert.equal(stat(next, null, 1, 'ast'), 7);assert.equal(stat(next, null, 0, 'ast'), 16);
  assert.strictEqual(updateReviewRow(next, stale, 'ast', 7), next);
  next = updateReviewRow(JSON.parse(JSON.stringify(next)), stale, 'ast', 0);
  assert.equal(stat(next, null, 1, 'ast'), 0);assert.equal(stat(next, 11, 0, 'ast'), 9);
  next = updateReviewRow(next, stale, 'ast', 3);
  assert.deepEqual(buildEdits(source, next), []);
});

test('full game edits change its team once, preserve unassigned TOV and never distribute into periods', () => {
  const source = propagationFixture();const player = source.playerBoxScores[0];
  const next = updateReviewRow(source, player, 'tov', 13);
  assert.equal(stat(next, null, 0, 'tov'), 15);assert.equal(stat(next, 11, 0, 'tov'), 13);
  assert.equal(buildEdits(source, next).length, 2);
  assert.deepEqual(next.teamBoxScores.filter(row => row.scopeNo > 0), source.teamBoxScores.filter(row => row.scopeNo > 0));
  const manual = updateReviewRow(next, next.teamBoxScores[1], 'tov', 8);
  const after = updateReviewRow(manual, manual.playerBoxScores[1], 'tov', 4);
  assert.equal(stat(after, null, 1, 'tov'), 9); // Preserve independent manual team adjustment too.
  assert.equal(stat(after, null, 0, 'tov'), 16);
});

test('overtime player changes propagate with the same scope rules', () => {
  const source = propagationFixture();source.gameScopes.push({ scopeNo: 5 });
  source.teamBoxScores.push({ ...source.teamBoxScores[1], scopeNo: 5 });
  const player = { ...source.playerBoxScores[1], scopeNo: 5 };source.playerBoxScores.push(player);
  const next = updateReviewRow(source, player, 'ast', 4);
  assert.equal(stat(next, null, 5, 'ast'), 4);assert.equal(stat(next, 11, 0, 'ast'), 13);
  assert.equal(stat(next, null, 0, 'ast'), 13);assert.equal(buildEdits(source, next).length, 4);
});

test('unknown player baselines and missing totals remain unknown and produce visible review notes', () => {
  const source = propagationFixture();const player = source.playerBoxScores[1];player.ast = null;
  const unknown = planReviewRowUpdate(source, player, 'ast', 4);
  assert.equal(unknown.notices.length, 1);assert.equal(buildEdits(source, unknown.batch).length, 1);
  assert.equal(stat(unknown.batch, null, 1, 'ast'), 3);
  const sparse = propagationFixture();sparse.teamBoxScores[1].ast = null;
  sparse.playerBoxScores = sparse.playerBoxScores.filter(row => !(row.playerId === 11 && row.scopeNo === 0));
  const result = planReviewRowUpdate(sparse, sparse.playerBoxScores[0], 'ast', 4);
  assert.equal(result.notices.length, 2);assert.equal(stat(result.batch, null, 1, 'ast'), null);
  assert.equal(stat(result.batch, null, 0, 'ast'), 13);
  assert.equal(result.batch.playerBoxScores.length, sparse.playerBoxScores.length);
});

test('negative or overflowing propagated totals reject the whole edit without changing source', () => {
  for (const [total, newPlayerValue] of [[0, 0], [2147483647, 4]]) {
    const source = propagationFixture();source.teamBoxScores[0].ast = total;
    const before = structuredClone(source);
    assert.throws(() => updateReviewRow(source, source.playerBoxScores[1], 'ast', newPlayerValue), /Hiçbir değişiklik uygulanmadı/);
    assert.deepEqual(source, before);
  }
});

test('propagated values invalidate affected checklist evidence and are submitted as explicit final values', async () => {
  const { reviewChecklist, reviewEvidence, reviewIssueKey, confirmedReviewChecks } = await import('../src/reviews.js');
  const source = fixture();source.playerBoxScores = source.teamBoxScores.map(row => ({ ...row, playerId: 11 }));
  const issue = { code: 'line_score', teamSeasonId: 1, playerId: null, scopeNo: 1, field: 'pts' };
  const item = { key: reviewIssueKey(issue), issue };
  const checks = [{ key: item.key, evidence: reviewEvidence(issue, source) }];
  assert.equal(confirmedReviewChecks(reviewChecklist([item], source, checks)).length, 1);
  const unrelated = updateReviewRow(source, source.playerBoxScores[1], 'ast', 2);
  assert.equal(confirmedReviewChecks(reviewChecklist([item], unrelated, checks)).length, 1);
  const next = updateReviewRow(source, source.playerBoxScores[1], 'pts', 26);
  assert.equal(confirmedReviewChecks(reviewChecklist([item], next, checks)).length, 0);
  assert.equal(stat(next, null, 1, 'pts'), 26);assert.equal(stat(next, null, 0, 'pts'), 101);
  assert.equal(buildEdits(source, next).length, 4);
  assert(localIssues(next).some(x => x.code === 'line_score'));
  assert.equal(next.lineScores[0].pts, 25);assert.equal(next.gameTeams[0].reportedScore, 100);
});


test('resetting a saved draft sends only its current version and preserves server conflict details', async () => {
  const original = globalThis.fetch;const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options });return new Response('{}', { status: 200 }); };
  try {
    const api = createApi();await api.resetReview(7, 4);
    assert.equal(calls[0].url, '/api/data-reviews/7/reset');assert.equal(calls[0].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[0].options.body), { version: 4 });
    globalThis.fetch = async () => new Response(JSON.stringify({ title: 'Review changed', detail: 'İnceleme değişti veya onaylandı. Güncel kaydı açın.' }), { status: 409 });
    await assert.rejects(api.resetReview(7, 4), /Güncel kaydı açın/);
  } finally { globalThis.fetch = original; }
});
