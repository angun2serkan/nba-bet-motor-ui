import test from 'node:test';
import assert from 'node:assert/strict';
import { createListingFixture } from './mock-api.mjs';
import { buildEdits, localIssues, updateReviewRow } from '../src/reviews.js';

const listing = { scenario: 'listing', available: false };
function call(fixture, path, method = 'GET', body = null, context = listing) {
  return fixture.handle(method, new URL(path, 'http://fixture.test'), body, context);
}

test('listing fixture offers 72 unique paged games without requiring a successful scrape', () => {
  const fixture = createListingFixture();
  const first = call(fixture, '/api/box-scores').body;
  const second = call(fixture, '/api/box-scores?page=2').body;
  const third = call(fixture, '/api/box-scores?page=3').body;
  assert.deepEqual([first.total, first.page, first.pageSize, first.items.length], [72, 1, 25, 25]);
  assert.deepEqual([second.total, second.items.length, third.total, third.items.length], [72, 25, 72, 22]);
  const items = [...first.items, ...second.items, ...third.items];
  assert.equal(new Set(items.map(row => row.gameId)).size, 72);
  assert.deepEqual(items, [...items].sort((a, b) => b.gameDate.localeCompare(a.gameDate) || b.gameId - a.gameId));
  assert.equal(first.items[0].gameId, 56);
  const detail = call(fixture, `/api/games/${first.items[0].gameId}?scopeNo=2`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.game.gameId, 56);
  assert.equal(detail.body.game.gameDate, first.items[0].gameDate);
  assert.equal(detail.body.teams.find(team => team.side === 'away').name, first.items[0].awayTeam);
  assert.equal(detail.body.scopeNo, 2);
  assert.equal(call(fixture, '/api/games/56?scopeNo=9').status, 404);
  assert.equal(call(fixture, '/api/box-scores?page=100').body.total, 72);
  assert.deepEqual(call(fixture, '/api/box-scores?page=100').body.items, []);
  assert.equal(call(fixture, '/api/box-scores', 'GET', null, { scenario: 'success', available: false }).body.total, 0);
  assert.equal(call(fixture, '/api/box-scores', 'GET', null, { scenario: 'success', available: true }).body.total, 1);
});

test('listing fixture applies season, literal team, dates, data and review filters before counts and paging', () => {
  const fixture = createListingFixture();
  for (const [query, total] of [
    ['seasonEndYear=2026', 48], ['seasonEndYear=2027', 24], ['team=hou', 24], ['team=bOs', 24],
    ['team=%25', 24], ['dataStatus=available', 35], ['dataStatus=partial', 18], ['dataStatus=missing', 19],
    ['reviewStatus=none', 71], ['reviewStatus=pending', 1], ['reviewStatus=draft', 0],
    ['fromDate=2025-10-21&toDate=2025-10-21', 1],
    ['seasonEndYear=2026&team=HOU&dataStatus=available', 7],
  ]) {
    const response = call(fixture, `/api/box-scores?${query}&pageSize=100`);
    assert.equal(response.status, 200, query);
    assert.equal(response.body.total, total, query);
    assert.equal(response.body.items.length, total, query);
  }
  const reviewGame = call(fixture, '/api/box-scores?reviewStatus=pending').body.items[0];
  assert.equal(reviewGame.gameId, 1);
  assert.equal(reviewGame.reviewId, 1);
  assert.equal(reviewGame.dataStatus, 'missing');
  for (const query of ['page=0', 'pageSize=101', 'pageSize=abc', 'seasonEndYear=1946', 'dataStatus=unknown',
    'reviewStatus=superseded', 'fromDate=2025-11-01&toDate=2025-10-21'])
    assert.equal(call(fixture, `/api/box-scores?${query}`).status, 400, query);
});

test('filter options follow their resource and selected season rather than the current page', () => {
  const fixture = createListingFixture();
  const options = call(fixture, '/api/box-scores/filter-options?seasonEndYear=2026').body;
  assert.deepEqual(options.seasons.map(row => row.seasonEndYear), [2027, 2026]);
  assert.equal(options.teams.length, 6);
  assert(options.teams.every(row => row.seasonEndYear === 2026));
  assert.equal(new Set(options.teams.map(row => row.teamSeasonId)).size, 6);
  assert.equal(call(fixture, '/api/box-scores/filter-options').body.teams.length, 12);
  const reviews = call(fixture, '/api/data-reviews/filter-options').body;
  assert.deepEqual(reviews.seasons.map(row => row.seasonEndYear), [2026]);
  assert.deepEqual(reviews.teams.map(row => row.brefCode).sort(), ['HOU', 'OKC']);
  assert.equal(call(fixture, '/api/data-reviews/filter-options?seasonEndYear=2027').body.teams.length, 0);
  assert.equal(call(fixture, '/api/box-scores/filter-options?seasonEndYear=1946').status, 400);
});

test('pending review detail is consistent, isolated and persists draft changes by version', () => {
  const fixture = createListingFixture();
  const page = call(fixture, '/api/data-reviews?seasonEndYear=2026&team=HOU&status=pending').body;
  assert.deepEqual([page.total, page.pageSize, page.items[0].reviewId], [1, 25, 1]);
  assert.equal(call(fixture, '/api/data-reviews?status=approved').body.total, 0);
  assert.equal(call(fixture, '/api/data-reviews?seasonEndYear=2027').body.total, 0);
  assert.equal(call(fixture, '/api/data-reviews?status=superseded').status, 400);
  const detail = call(fixture, '/api/data-reviews/1').body;
  assert.deepEqual(detail.draft, detail.source);
  assert.deepEqual(localIssues(detail.source), []);
  assert.deepEqual(detail.checklist, []);
  let working = updateReviewRow(detail.source, detail.source.playerBoxScores.find(row => row.playerId === 1 && row.scopeNo === 1), 'ast', 7);
  const edits = buildEdits(detail.source, working);
  assert.equal(edits.length, 4);
  assert.deepEqual(localIssues(working), []);
  const request = { version: 1, edits, reason: 'Dört AST alanı kontrol edildi.', reviewer: 'Yerel test', checks: [] };
  const draft = call(fixture, '/api/data-reviews/1/draft', 'PUT', request);
  assert.equal(draft.status, 200);
  assert.equal(draft.body.summary.status, 'draft');
  assert.equal(draft.body.summary.version, 2);
  assert.deepEqual(draft.body.draft, working);
  assert.deepEqual(draft.body.source, detail.source);
  assert.equal(draft.body.reason, request.reason);
  assert.equal(call(fixture, '/api/data-reviews/1/draft', 'PUT', request).status, 409);
  draft.body.source.teamBoxScores[0].pts = 999;
  assert.equal(call(fixture, '/api/data-reviews/1').body.source.teamBoxScores[0].pts, 100);
  assert.equal(call(fixture, '/api/data-reviews?status=draft').body.total, 1);
  assert.equal(call(fixture, '/api/box-scores?reviewStatus=draft').body.total, 1);
  assert.equal(call(fixture, '/api/data-reviews/2').status, 404);
});

test('approval validates evidence and reason, changes list state and records immutable source history', () => {
  const fixture = createListingFixture();
  const empty = { version: 1, edits: [], reason: '', reviewer: '', checks: [] };
  assert.equal(call(fixture, '/api/data-reviews/1/approve', 'POST', empty).status, 400);
  assert.equal(call(fixture, '/api/data-reviews/1/draft', 'PUT', { ...empty, edits: [{ teamSeasonId: 1, playerId: null, scopeNo: 0, field: 'pts', value: -1 }] }).status, 400);
  const approved = call(fixture, '/api/data-reviews/1/approve', 'POST', { ...empty, reason: 'Kaynakla karşılaştırıldı.', reviewer: 'Yerel test' });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.summary.status, 'approved');
  assert.equal(approved.body.summary.version, 2);
  assert.equal(approved.body.history.length, 1);
  assert.deepEqual(JSON.parse(approved.body.history[0].changesJson), []);
  assert.equal(call(fixture, '/api/box-scores?reviewStatus=pending').body.total, 0);
  assert.equal(call(fixture, '/api/box-scores?reviewStatus=approved').body.total, 1);
  assert.equal(call(fixture, '/api/box-scores?dataStatus=available').body.total, 36);
  assert.equal(call(fixture, '/api/data-reviews/1/draft', 'PUT', { ...empty, version: 2 }).status, 409);
  fixture.reset();
  assert.equal(call(fixture, '/api/data-reviews/1').body.summary.status, 'pending');
  assert.equal(call(fixture, '/api/data-reviews/1').body.summary.version, 1);
});

test('reset clears a saved draft without changing its original review source', () => {
  const fixture = createListingFixture();
  const source = call(fixture, '/api/data-reviews/1').body.source;
  call(fixture, '/api/data-reviews/1/draft', 'PUT', { version: 1, edits: [], reason: 'Taslak', reviewer: 'Yazar', checks: [] });
  const reset = call(fixture, '/api/data-reviews/1/reset', 'POST', { version: 2 });
  assert.equal(reset.status, 200);
  assert.equal(reset.body.summary.version, 3);
  assert.equal(reset.body.summary.status, 'pending');
  assert.equal(reset.body.reason, '');
  assert.equal(reset.body.reviewer, '');
  assert.deepEqual(reset.body.source, source);
  assert.deepEqual(reset.body.draft, source);
});
