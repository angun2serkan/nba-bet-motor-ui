import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { annualCardRequest, annualPreviewMatches, dailyCardRequest, dailyJobActive } from '../src/playerCards.js';
import { parseRoute, routeHref, paths } from '../src/routes.js';
import { createAnnualCardsFixture } from './mock-annual-cards.mjs';
import { createPlayerCardsFixture } from './mock-player-cards.mjs';

const url = path => new URL(`http://fixture/api/player-cards/${path}`);
const options = { currentSeasonEndYear: 2027, seasons: [{ seasonEndYear: 2023, isPastSeason: true, latestPublicationId: null, publishedCardCount: 0 }, { seasonEndYear: 2027, isPastSeason: false }] };
test('first archived season needs only its own season, while current and unknown seasons cannot start', () => {
  assert.deepEqual(annualCardRequest('2023', options), { seasonEndYear: 2023 });
  assert.throws(() => annualCardRequest(2027, options), /tamamlanmış/);
  assert.throws(() => annualCardRequest(2022, options), /Geçerli/);
  assert.equal(annualPreviewMatches({ seasonEndYear: 2023, canStart: true }, '2023'), true);
  assert.equal(annualPreviewMatches({ seasonEndYear: 2023, canStart: true }, '2026'), false);
  assert.equal(annualPreviewMatches(null, '2023'), false);
});
test('annual default entry and independent tabs keep existing daily deep links intact', () => {
  assert.equal(parseRoute('#/player-cards').path, paths.annualCards);
  const annual = { seasonEndYear: '2023', jobId: 5, publicationId: 101, cardId: 101001, page: 2, pageSize: 50 };
  assert.deepEqual(parseRoute(routeHref(paths.annualCards, annual)), { path: paths.annualCards, query: annual });
  const daily = parseRoute('#/player-cards/daily?seasonEndYear=2027&annualPublicationId=4&stateId=1001&jobId=9');
  assert.equal(daily.path, paths.dailyCards); assert.equal(daily.query.annualPublicationId, 4); assert.equal(daily.query.stateId, 1001);
  const annualQuery = parseRoute('#/player-cards/annual?seasonEndYear=2023&annualPublicationId=4&stateId=1001&cardId=oops').query;
  assert.equal(annualQuery.cardId, null); assert.equal(Object.hasOwn(annualQuery, 'annualPublicationId'), false); assert.equal(Object.hasOwn(annualQuery, 'stateId'), false);
});
test('annual API reads never send a body and explicit start has no prior-season reference', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (target, request) => { calls.push({ url: new URL(target), request }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080'), signal = new AbortController().signal;
    await api.annualCardOptions(signal); await api.previewAnnualCards(2023, signal); await api.annualCardJobs(signal); await api.annualCardJob(5, signal);
    await api.annualCardBatches(2023, signal); await api.annualCardBatchPlayers(101, 2, 50, signal); await api.annualCard(101001, signal);
    assert.ok(calls.every(call => !call.request.method && !call.request.body && call.request.signal === signal));
    assert.equal(calls[1].url.searchParams.get('seasonEndYear'), '2023'); assert.equal(calls[5].url.searchParams.get('page'), '2');
    await api.startAnnualCards({ ...annualCardRequest(2023, options), idempotencyKey: 'stable-start' });
    await api.cancelAnnualCards(5); await api.retryAnnualCards(5, 'stable-retry');
    assert.deepEqual(JSON.parse(calls[7].request.body), { seasonEndYear: 2023, idempotencyKey: 'stable-start' });
    assert.equal(calls[7].request.method, 'POST'); assert.equal(calls[8].request.method, 'POST');
    assert.deepEqual(JSON.parse(calls[9].request.body), { idempotencyKey: 'stable-retry' });
    globalThis.fetch = async () => Response.json({ detail: 'Günlük veri üretimi sürüyor.' }, { status: 409 });
    await assert.rejects(api.startAnnualCards({}), error => error.status === 409 && /Günlük/.test(error.message));
  } finally { globalThis.fetch = original; }
});
test('readonly annual preview/options create no jobs and existing published cards are inspectable without production', () => {
  const fixture = createAnnualCardsFixture();
  const before = fixture.handle('GET', url('annual-options')).body;
  assert.equal(before.seasons.find(row => row.seasonEndYear === 2026).publishedCardCount, 31);
  fixture.handle('GET', url('annual-jobs/preview?seasonEndYear=2023'));
  assert.deepEqual(fixture.handle('GET', url('annual-jobs')).body, []);
  const players = fixture.handle('GET', url('annual-batches/4/players?page=2&pageSize=25')).body;
  assert.equal(players.total, 31); assert.equal(players.items.length, 6);
  const zero = fixture.handle('GET', url('annual-cards/4002')).body, missing = fixture.handle('GET', url('annual-cards/4003')).body;
  assert.equal(zero.value.summary.halves.H1.metrics.minutesPlayed.perGame, 0);
  assert.equal(zero.value.summary.halves.H1.shooting.ft.raw.value, null);
  assert.equal(missing.value.summary.halves.H1.metrics.minutesPlayed.perGame, null);
  assert.equal(missing.value.issues[0].code, 'pending_review_game_excluded');
  fixture.reset({ scenario: 'annual-source-missing' });
  const blocked = fixture.handle('GET', url('annual-jobs/preview?seasonEndYear=2023')).body;
  assert.equal(blocked.canStart, false); assert.equal(blocked.gameCount, null);
  assert.deepEqual(fixture.handle('GET', url('annual-jobs')).body, []);
});
test('annual explicit production supports idempotency, partial frozen retry, cancellation and preserved previous publication', () => {
  const fixture = createAnnualCardsFixture(); fixture.reset({ scenario: 'annual-partial' });
  const first = fixture.handle('POST', url('annual-jobs'), { seasonEndYear: 2026, idempotencyKey: 'one' }).body;
  assert.equal(fixture.handle('POST', url('annual-jobs'), { seasonEndYear: 2026, idempotencyKey: 'one' }).body.jobId, first.jobId);
  assert.equal(fixture.handle('POST', url('annual-jobs'), { seasonEndYear: 2023, idempotencyKey: 'other' }).status, 409);
  const clock = Date.now;
  try {
    Date.now = () => clock() + 3000;
    const partial = fixture.handle('GET', url(`annual-jobs/${first.jobId}`)).body;
    assert.equal(partial.status, 'partial'); assert.equal(partial.publicationId, null);
    assert.equal(fixture.handle('GET', url('annual-batches?seasonEndYear=2026')).body[0].publicationId, 4);
    const retry = fixture.handle('POST', url(`annual-jobs/${first.jobId}/retry`), { idempotencyKey: 'retry' }).body;
    assert.equal(retry.parentJobId, first.jobId); assert.equal(retry.snapshotId, first.snapshotId); assert.equal(retry.succeededPlayers, 30);
    Date.now = () => clock() + 6000;
    const result = fixture.handle('GET', url(`annual-jobs/${retry.jobId}`)).body;
    assert.equal(result.status, 'succeeded'); assert.equal(result.succeededPlayers, 31);
    assert.equal(fixture.handle('GET', url('annual-batches?seasonEndYear=2026')).body.length, 2);
  } finally { Date.now = clock; }
  fixture.reset({ scenario: 'annual-hold' });
  const held = fixture.handle('POST', url('annual-jobs'), { seasonEndYear: 2023, idempotencyKey: 'held' }).body;
  assert.equal(fixture.handle('POST', url(`annual-jobs/${held.jobId}/cancel`)).body.status, 'cancelled');
  assert.equal(fixture.handle('GET', url('annual-batches?seasonEndYear=2023')).body.length, 0);
  assert.equal(fixture.handle('POST', url('annual-jobs'), { seasonEndYear: 2027, idempotencyKey: 'current' }).status, 400);
});
test('shared fixture admission blocks annual/daily overlap and a new first-season publication becomes the daily reference', () => {
  const daily = createPlayerCardsFixture({ otherActive: () => annual.active(), getAnnualReferences: () => annual.references() });
  const annual = createAnnualCardsFixture({ otherActive: () => daily.active() });
  annual.reset({ scenario: 'annual-hold' }); daily.reset({ scenario: 'annual-hold' });
  const annualJob = annual.handle('POST', url('annual-jobs'), { seasonEndYear: 2023, idempotencyKey: 'first-annual' }).body;
  const dailyBody = { targetSeasonEndYear: 2027, fromDate: '2026-10-28', toDate: '2026-10-28', annualPublicationId: 4, idempotencyKey: 'daily' };
  assert.equal(daily.handle('POST', url('daily-jobs'), dailyBody).status, 409);
  annual.handle('POST', url(`annual-jobs/${annualJob.jobId}/cancel`));
  const dailyJob = daily.handle('POST', url('daily-jobs'), dailyBody).body;
  assert.equal(annual.handle('POST', url('annual-jobs'), { seasonEndYear: 2023, idempotencyKey: 'blocked' }).status, 409);
  daily.handle('POST', url(`daily-jobs/${dailyJob.jobId}/cancel`));
  annual.reset({ scenario: 'annual' });
  const first = annual.handle('POST', url('annual-jobs'), { seasonEndYear: 2023, idempotencyKey: 'bootstrap' }).body;
  const clock = Date.now;
  try {
    Date.now = () => clock() + 3000;
    const published = annual.handle('GET', url(`annual-jobs/${first.jobId}`)).body;
    const dailyOptions = daily.handle('GET', url('daily-options')).body;
    const reference = dailyOptions.seasons.find(row => row.seasonEndYear === 2024).referencePublications[0];
    assert.equal(reference.publicationId, published.publicationId); assert.equal(reference.seasonEndYear, 2023);
    assert.equal(dailyCardRequest({ targetSeasonEndYear: 2024, fromDate: '2023-10-01', toDate: '2023-10-01', annualPublicationId: reference.publicationId }, dailyOptions).annualPublicationId, reference.publicationId);
  } finally { Date.now = clock; }
});


test('capturing remains active for annual polling, busy state and cross-flow admission', () => {
  const annual = createAnnualCardsFixture(); annual.reset({ scenario: 'annual-capturing' });
  const daily = createPlayerCardsFixture({ otherActive: () => annual.active() });
  const accepted = annual.handle('POST', url('annual-jobs'), { seasonEndYear: 2023, idempotencyKey: 'capture' }).body;
  assert.equal(accepted.status, 'capturing');
  const detail = annual.handle('GET', url(`annual-jobs/${accepted.jobId}`)).body;
  const jobs = annual.handle('GET', url('annual-jobs')).body;
  assert.equal(dailyJobActive(detail), true); // Selected-job polling continues.
  assert.equal(jobs.some(dailyJobActive), true); // History polling and own-flow busy state stay active.
  assert.equal(annual.active().jobId, accepted.jobId); // Other-flow polling sees this same active job.
  assert.equal(annual.handle('POST', url('annual-jobs'), { seasonEndYear: 2025, idempotencyKey: 'overlap' }).status, 409);
  assert.equal(daily.handle('POST', url('daily-jobs'), { targetSeasonEndYear: 2027, fromDate: '2026-10-28', toDate: '2026-10-28', annualPublicationId: 4, idempotencyKey: 'daily-overlap' }).status, 409);
  const cancelled = annual.handle('POST', url(`annual-jobs/${accepted.jobId}/cancel`)).body;
  assert.equal(dailyJobActive(cancelled), false);
  for (const status of ['succeeded', 'partial', 'failed', 'cancelled', 'interrupted']) assert.equal(dailyJobActive({ status }), false);
});
