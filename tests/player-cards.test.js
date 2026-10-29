import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { dailyCardRequest, dailyJobActive, previewMatches, cardHalf, dailyStatusLabel } from '../src/playerCards.js';
import { parseRoute, routeHref, paths } from '../src/routes.js';
import { createPlayerCardsFixture } from './mock-player-cards.mjs';

const options = { today: '2026-10-28', maxDays: 366, seasons: [{ seasonEndYear: 2027, minDate: '2026-10-01', maxDate: '2026-10-28', referencePublications: [{ publicationId: 4, seasonEndYear: 2026 }] }, { seasonEndYear: 2023, minDate: '2022-10-01', maxDate: '2023-09-30', referencePublications: [] }] };
const selection = { targetSeasonEndYear: '2027', fromDate: '2026-10-26', toDate: '2026-10-28', annualPublicationId: '4' };
test('daily card request preserves exclusive cutoff dates and explicit annual publication', () => {
  assert.deepEqual(dailyCardRequest(selection, options), { ...selection, targetSeasonEndYear: 2027, annualPublicationId: 4 });
  assert.throws(() => dailyCardRequest({ ...selection, fromDate: '2026-02-30' }, options), /Geçerli/);
  assert.throws(() => dailyCardRequest({ ...selection, toDate: '2026-10-29' }, options), /en geç bugün/);
  assert.throws(() => dailyCardRequest({ ...selection, fromDate: '2026-09-30' }, options), /aralığında/);
  assert.throws(() => dailyCardRequest({ ...selection, toDate: '2026-10-25' }, options), /Başlangıç/);
  assert.throws(() => dailyCardRequest({ ...selection, annualPublicationId: 3 }, options), /önceki sezonun/);
  assert.throws(() => dailyCardRequest({ ...selection, targetSeasonEndYear: 2023 }, options), /önceki sezonun/);
  assert.throws(() => dailyCardRequest(selection, { ...options, maxDays: 2 }), /en fazla 2/);
});
test('preview readiness applies only to the exact selected season, dates and reference', () => {
  const preview = { ...selection, canStart: true };
  assert.equal(previewMatches(preview, { ...selection, targetSeasonEndYear: 2027, annualPublicationId: 4 }), true);
  for (const changed of [{ fromDate: '2026-10-25' }, { toDate: '2026-10-27' }, { targetSeasonEndYear: 2026 }, { annualPublicationId: 3 }]) assert.equal(previewMatches(preview, { ...selection, ...changed }), false);
  assert.equal(previewMatches(null, selection), false);
  assert.equal(dailyJobActive({ status: 'queued' }), true); assert.equal(dailyJobActive({ status: 'succeeded' }), false);
  assert.equal(dailyJobActive({ status: 'cancel_requested' }), true);
  assert.equal(dailyStatusLabel('annual_reference_missing'), 'Önceki sezon kartı yok');
  assert.equal(cardHalf({ halves: { H1: { scope: 0 } } }, 'H1').scope, 0);
  assert.equal(cardHalf({ halves: { 1: { scope: 1 } } }, 'H2').scope, 1);
  assert.equal(dailyStatusLabel('no_played_games'), 'Oynanmış maç yok');
});
test('daily management links retain separate job, publication, player and exact-day state', () => {
  const query = { seasonEndYear: '2027', ...Object.fromEntries(['fromDate', 'toDate'].map(key => [key, selection[key]])), annualPublicationId: 4, jobId: 9, publicationId: 101, stateId: 10101, asOfDateExclusive: '2026-10-28', page: 2, pageSize: 50 };
  assert.deepEqual(parseRoute(routeHref(paths.dailyCards, query)), { path: paths.dailyCards, query });
  assert.equal(parseRoute('#/player-cards/daily?asOfDateExclusive=2026-02-30&jobId=oops').query.asOfDateExclusive, '');
  assert.equal(parseRoute('#/player-cards/daily?asOfDateExclusive=2026-02-30&jobId=oops').query.jobId, null);
});
test('management API separates reads from explicit idempotent writes and preserves server explanations', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080/'), controller = new AbortController();
    await api.dailyCardOptions(controller.signal); await api.previewDailyCards(dailyCardRequest(selection, options), controller.signal);
    await api.dailyCardJobs(controller.signal); await api.dailyCardJob(9, controller.signal);
    await api.dailyCardBatches({ targetSeasonEndYear: 2027, asOfDateExclusive: '' }, controller.signal);
    await api.dailyCardBatchPlayers(101, 2, 50, controller.signal); await api.dailyCardState(10101, controller.signal);
    assert.ok(calls.every(call => !call.options.method && !call.options.body && call.options.signal === controller.signal));
    assert.equal(calls[1].url.searchParams.get('toDate'), '2026-10-28'); assert.equal(calls[4].url.searchParams.has('asOfDateExclusive'), false);
    await api.startDailyCards({ ...dailyCardRequest(selection, options), idempotencyKey: 'stable-key' });
    await api.cancelDailyCards(9); await api.retryDailyCards(9, 'retry-key');
    assert.equal(calls[7].options.method, 'POST'); assert.equal(JSON.parse(calls[7].options.body).idempotencyKey, 'stable-key');
    assert.deepEqual(JSON.parse(calls[9].options.body), { idempotencyKey: 'retry-key' });
    globalThis.fetch = async () => Response.json({ title: 'Card worker unavailable', detail: 'Kart üretim işçisi henüz hazır değil.' }, { status: 503 });
    await assert.rejects(api.startDailyCards({}), error => error.status === 503 && /işçisi/.test(error.message));
  } finally { globalThis.fetch = original; }
});
test('synthetic fixture reads and preview create no jobs; explicit writes support idempotency, cancellation and retry', () => {
  const fixture = createPlayerCardsFixture(); fixture.reset({ scenario: 'cards-hold' });
  const url = path => new URL(`http://fixture/api/player-cards/${path}`), request = { ...dailyCardRequest(selection, options), idempotencyKey: 'one' };
  fixture.handle('GET', url('daily-options')); fixture.handle('GET', url(`daily-jobs/preview?${new URLSearchParams(request)}`));
  assert.deepEqual(fixture.handle('GET', url('daily-jobs')).body, []);
  assert.deepEqual(fixture.handle('GET', url('daily-batches?targetSeasonEndYear=2027')).body, []);
  const first = fixture.handle('POST', url('daily-jobs'), request);
  assert.equal(first.status, 202); assert.equal(first.body.totalDays, 3);
  assert.equal(fixture.handle('POST', url('daily-jobs'), request).body.jobId, first.body.jobId);
  assert.equal(fixture.handle('POST', url('daily-jobs'), { ...request, idempotencyKey: 'other' }).status, 409);
  const cancelled = fixture.handle('POST', url(`daily-jobs/${first.body.jobId}/cancel`));
  assert.equal(cancelled.body.status, 'cancelled'); assert.equal(cancelled.body.canRetry, true);
  const retried = fixture.handle('POST', url(`daily-jobs/${first.body.jobId}/retry`), { idempotencyKey: 'retry' });
  assert.equal(retried.body.parentJobId, first.body.jobId); assert.equal(retried.body.totalDays, 3);
});
test('synthetic partial job publishes successful days only and exposes exact-day player pagination and missing data', () => {
  const fixture = createPlayerCardsFixture(); fixture.reset({ scenario: 'cards-partial' });
  const url = path => new URL(`http://fixture/api/player-cards/${path}`);
  const first = fixture.handle('POST', url('daily-jobs'), { ...dailyCardRequest(selection, options), idempotencyKey: 'partial' }).body;
  const now = Date.now;
  try {
    Date.now = () => now() + 3000;
    const finished = fixture.handle('GET', url(`daily-jobs/${first.jobId}`)).body;
    assert.equal(finished.status, 'partial'); assert.equal(finished.succeededDays, 2); assert.equal(finished.failedDays, 1);
    const batch = fixture.handle('GET', url('daily-batches?targetSeasonEndYear=2027&asOfDateExclusive=2026-10-26')).body[0];
    assert.equal(batch.asOfDateExclusive, '2026-10-26');
    const page = fixture.handle('GET', url(`daily-batches/${batch.publicationId}/players?page=2&pageSize=25`)).body;
    assert.equal(page.items.length, 6); assert.equal(page.total, 31);
    const state = fixture.handle('GET', url(`daily-states/${batch.publicationId * 100 + 2}`)).body;
    assert.equal(state.value.seasonToDate.halves.H1.metrics.minutesPlayed.perGame, 0);
    assert.equal(state.value.seasonToDate.halves.H1.metrics.pts.perGame, null);
    const retry = fixture.handle('POST', url(`daily-jobs/${first.jobId}/retry`), { idempotencyKey: 'only-failed' }).body;
    assert.equal(retry.totalDays, 3); assert.equal(retry.succeededDays, 2); assert.equal(retry.days.filter(day => day.status === 'pending')[0].asOfDateExclusive, '2026-10-28');
  } finally { Date.now = now; }
});
