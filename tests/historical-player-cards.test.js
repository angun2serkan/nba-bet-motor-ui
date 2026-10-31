import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { date, integer } from '../src/format.js';
import { paths, parseRoute, routeHref } from '../src/routes.js';
import { historicalSeasonBounds, historicalCardSelection, historicalSelectionKey, historicalPreviewMatches,
  historicalPreviewRange, historicalSourceStatus } from '../src/historicalCards.js';
import { createHistoricalCardsFixture } from './mock-historical-cards.mjs';

const fixtureUrl = path => new URL(`http://fixture/api/player-cards/${path}`);
const selection = { seasonEndYear: '2026', referencePublicationId: 2601, fromDate: '2025-10-22', toDate: '2025-10-24' };
const options = { seasons: [{ seasonEndYear: 2026, isPastSeason: true }, { seasonEndYear: 2027, isPastSeason: false }],
  references: { page: 1, pageSize: 25, total: 31, items: [{ publicationId: 2631, seasonEndYear: 2025 }] } };
const inspectionDefaults = { datasetId: null, datasetStatus: '', datasetPage: 1, datasetPageSize: 25, expectedManifestHash: '',
  asOfDateExclusive: '', dayPage: 1, dayPageSize: 25, playerId: null, playerFilterId: null, playerPage: 1, playerPageSize: 25, cardHalf: 'H1', cardMode: 'perGame' };

test('historical URL preserves explicit reference, date interval and independent reference/preview pagination', () => {
  const query = { ...selection, referencePage: 2, page: 2, pageSize: 50, jobId: null, jobPage: 1, jobPageSize: 25, jobStatus: '', ...inspectionDefaults };
  assert.deepEqual(parseRoute(routeHref(paths.historicalCards, query)), { path: paths.historicalCards, query });
  assert.equal(routeHref(paths.historicalCards), '#/player-cards/historical');
  assert.equal(parseRoute('#/player-cards').path, paths.annualCards);
  const other = parseRoute('#/player-cards/daily?seasonEndYear=2027&annualPublicationId=4&referencePage=2').query;
  assert.equal(other.annualPublicationId, 4);
  assert.equal(Object.hasOwn(other, 'referencePage'), false);
});

test('malformed historical URL selection cannot retain impossible dates, unsafe IDs or unbounded pages', () => {
  const invalid = parseRoute('#/player-cards/historical?seasonEndYear=9999&referencePublicationId=9007199254740992&referencePage=-2&page=99999999999&pageSize=999&fromDate=2026-02-29&toDate=oops&jobId=-22').query;
  assert.deepEqual(invalid, { seasonEndYear: '', referencePublicationId: null, referencePage: 1, page: 1,
    pageSize: 25, fromDate: '', toDate: '', jobId: null, jobPage: 1, jobPageSize: 25, jobStatus: '', ...inspectionDefaults });
  const leap = parseRoute('#/player-cards/historical?seasonEndYear=2024&fromDate=2024-02-29&toDate=2024-03-01&referencePage=2').query;
  assert.equal(leap.fromDate, '2024-02-29'); assert.equal(leap.referencePage, 2);
});

test('season defaults and date validation follow backend October bounds without choosing a latest reference', () => {
  assert.deepEqual(historicalSeasonBounds(2026), { min: '2025-10-01', max: '2026-10-01', fromDate: '2025-10-01', toDate: '2026-09-30' });
  assert.deepEqual(historicalCardSelection(selection, options), { ...selection, seasonEndYear: 2026 });
  assert.deepEqual(historicalCardSelection({ ...selection, toDate: '2026-10-01' }, options).toDate, '2026-10-01');
  assert.throws(() => historicalSeasonBounds(9999), /sezon/);
  assert.throws(() => historicalCardSelection({ ...selection, seasonEndYear: '2023' }, options), /Geçerli bir sezon/);
  assert.throws(() => historicalCardSelection({ ...selection, seasonEndYear: '2027' }, options), /Tamamlanmış/);
  for (const id of [null, 0, -1, 2.5, '9007199254740992'])
    assert.throws(() => historicalCardSelection({ ...selection, referencePublicationId: id }, options), /sabit yayın/);
  for (const fromDate of ['', '2026-02-29', '2024-10-01'])
    assert.throws(() => historicalCardSelection({ ...selection, fromDate }, options), /tarih|Tarihler/);
  assert.throws(() => historicalCardSelection({ ...selection, toDate: '2025-10-21' }, options), /Başlangıç/);
  assert.throws(() => historicalCardSelection({ ...selection, toDate: '2026-10-02' }, options), /Tarihler/);
});

test('off-page bookmarked publication stays explicit and can be validated by the backend', () => {
  assert.equal(options.references.items.some(row => row.publicationId === selection.referencePublicationId), false);
  const first = historicalCardSelection(selection, options);
  const second = historicalCardSelection({ ...selection, referencePage: 2 }, { ...options, references: { ...options.references, page: 2, items: [] } });
  assert.equal(first.referencePublicationId, 2601); assert.deepEqual(first, second);
  assert.notEqual(first.referencePublicationId, options.references.items[0].publicationId);
});

test('preview identity uses all four scope fields and ignores only display pagination', () => {
  const normalized = historicalCardSelection(selection, options);
  const preview = { scope: normalized, canCapture: true, status: 'ready' };
  assert.equal(historicalPreviewMatches(preview, normalized), true);
  assert.equal(historicalSelectionKey({ ...selection, page: 4, referencePage: 2 }), historicalSelectionKey(selection));
  for (const patch of [{ seasonEndYear: 2025 }, { referencePublicationId: 2602 }, { fromDate: '2025-10-23' }, { toDate: '2025-10-25' }])
    assert.equal(historicalPreviewMatches(preview, { ...normalized, ...patch }), false);
  assert.equal(historicalPreviewMatches(null, normalized), false);
  assert.equal(historicalPreviewMatches(preview, null), false);
});

test('selected-range counters sum daily scope while whole-season counts stay separate', () => {
  const coverage = { seasonGameCount: 1230, includedSeasonGameCount: 1227, excludedSeasonGameCount: 3,
    observationCount: 29800, seasonRosterPlayerCount: 690, matchDayCount: 2, expectedPlayerDayCount: 1161,
    days: [{ gameCount: 1, excludedGameCount: 0, playerCount: 580 }, { gameCount: 2, excludedGameCount: 1, playerCount: 581 }] };
  assert.deepEqual(historicalPreviewRange(coverage), { gameCount: 3, includedGameCount: 2, excludedGameCount: 1,
    matchDayCount: 2, expectedPlayerDayCount: 1161 });
  assert.equal(coverage.seasonGameCount, 1230);
  assert.notEqual(historicalPreviewRange(coverage).excludedGameCount, coverage.excludedSeasonGameCount);
});

test('unavailable coverage is unknown and real zero remains zero', () => {
  assert.deepEqual(historicalPreviewRange(null), { gameCount: null, excludedGameCount: null, includedGameCount: null,
    matchDayCount: null, expectedPlayerDayCount: null });
  const zero = historicalPreviewRange({ matchDayCount: 0, expectedPlayerDayCount: 0, days: [] });
  assert.deepEqual(zero, { gameCount: 0, excludedGameCount: 0, includedGameCount: 0, matchDayCount: 0, expectedPlayerDayCount: 0 });
  assert.equal(historicalPreviewRange({ days: [{ gameCount: null, excludedGameCount: 0 }] }).gameCount, null);
  assert.equal(integer(null), '—'); assert.equal(integer(0), '0'); assert.equal(date('2025-10-22'), '22.10.2025');
});

test('source readiness is labelled as verified scope, not generated dataset success', () => {
  assert.deepEqual(historicalSourceStatus({ status: 'ready', canCapture: true }), { label: 'Kapsam doğrulandı', tone: 'success' });
  assert.equal(historicalSourceStatus({ status: 'ready', canCapture: false }).tone, 'warning');
  assert.equal(historicalSourceStatus({ status: 'blocked_quality', canCapture: false }).tone, 'danger');
  assert.equal(historicalSourceStatus({ status: 'waiting_source', canCapture: false }).label, 'Kaynak hazır değil');
});

test('historical selection API keeps GET options/preview with abort signals and whitelisted fields', async () => {
  const previous = globalThis.fetch, calls = [];
  globalThis.fetch = async (target, request) => { calls.push({ url: new URL(target), request }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080/'), signal = new AbortController().signal;
    await api.historicalCardOptions({}, signal);
    await api.historicalCardOptions({ seasonEndYear: 2026, page: 2, pageSize: 25, idempotencyKey: 'never-send', status: 'running' }, signal);
    await api.previewHistoricalCards({ ...historicalCardSelection(selection, options), sourceId: 44, idempotencyKey: 'never-send' }, signal);
    assert.ok(calls.every(call => !call.request.method && !call.request.body && call.request.signal === signal));
    assert.equal(calls[0].url.href, 'http://localhost:5080/api/player-cards/historical-options');
    assert.equal(calls[1].url.pathname, '/api/player-cards/historical-options');
    assert.deepEqual(Object.fromEntries(calls[1].url.searchParams), { seasonEndYear: '2026', page: '2', pageSize: '25' });
    assert.equal(calls[2].url.pathname, '/api/player-cards/historical-jobs/preview');
    assert.deepEqual(Object.fromEntries(calls[2].url.searchParams), { seasonEndYear: '2026', referencePublicationId: '2601', fromDate: '2025-10-22', toDate: '2025-10-24' });
    assert.equal(typeof api.historicalCardOptions, 'function'); assert.equal(typeof api.previewHistoricalCards, 'function');
    globalThis.fetch = async () => Response.json({ detail: 'Seçili önceki sezon yayını bulunamadı.' }, { status: 400 });
    await assert.rejects(api.previewHistoricalCards(selection), error => error.status === 400 && /önceki sezon/.test(error.message));
    globalThis.fetch = async () => { throw new DOMException('Cancelled', 'AbortError'); };
    await assert.rejects(api.historicalCardOptions({}, signal), error => error.name === 'AbortError');
  } finally { globalThis.fetch = previous; }
});

test('GET-only fixture paginates explicit older references and source-preview days without producing data', () => {
  const fixture = createHistoricalCardsFixture(), before = fixture.snapshot();
  const initial = fixture.handle('GET', fixtureUrl('historical-options')).body;
  assert.equal(initial.selectedSeasonEndYear, null); assert.equal(initial.references, null);
  assert.equal(initial.seasons.find(row => row.seasonEndYear === 2027).isPastSeason, false);
  const first = fixture.handle('GET', fixtureUrl('historical-options?seasonEndYear=2026&page=1&pageSize=25')).body.references;
  const second = fixture.handle('GET', fixtureUrl('historical-options?seasonEndYear=2026&page=2&pageSize=25')).body.references;
  assert.equal(first.total, 31); assert.equal(first.items.length, 25); assert.equal(second.items.length, 6);
  assert.ok(second.items.some(row => row.publicationId === 2601));
  assert.equal(new Set([...first.items, ...second.items].map(row => row.publicationId)).size, 31);
  const value = fixture.handle('GET', fixtureUrl('historical-jobs/preview?' + new URLSearchParams(selection))).body;
  assert.equal(value.canCapture, true); assert.equal(value.coverage.matchDayCount, 3);
  assert.deepEqual(historicalPreviewRange(value.coverage), { gameCount: 6, includedGameCount: 5, excludedGameCount: 1,
    matchDayCount: 3, expectedPlayerDayCount: 1743 });
  assert.equal(value.coverage.seasonGameCount, 1230); assert.equal(value.existingSourceId, null);
  assert.equal(value.inputHash.length, 64);
  const full = fixture.handle('GET', fixtureUrl('historical-jobs/preview?' + new URLSearchParams({ ...selection, fromDate: '2025-10-01', toDate: '2026-09-30' }))).body;
  assert.equal(full.coverage.days.length, 36); assert.equal(full.coverage.days.slice(25, 50).length, 11);
  assert.equal(fixture.handle('POST', fixtureUrl('historical-jobs'), {}).status, 405);
  assert.deepEqual(fixture.snapshot(), before);
});

test('fixture missing references and blocked/failed source previews preserve null coverage', () => {
  const fixture = createHistoricalCardsFixture(), request = fixtureUrl('historical-jobs/preview?' + new URLSearchParams(selection));
  fixture.reset({ scenario: 'historical-no-references' });
  assert.equal(fixture.handle('GET', fixtureUrl('historical-options?seasonEndYear=2026')).body.references.total, 0);
  assert.equal(fixture.handle('GET', request).body.errorCode, 'historical_reference_missing');
  for (const [scenario, status] of [['historical-waiting-source', 'waiting_source'], ['historical-blocked-quality', 'blocked_quality']]) {
    fixture.reset({ scenario }); const preview = fixture.handle('GET', request).body;
    assert.equal(preview.status, status); assert.equal(preview.canCapture, false); assert.equal(preview.coverage, null);
    assert.equal(historicalPreviewRange(preview.coverage).gameCount, null);
  }
  fixture.reset({ scenario: 'historical-error' });
  assert.equal(fixture.handle('GET', fixtureUrl('historical-options')).status, 503);
  assert.equal(fixture.handle('GET', request).status, 503);
  assert.deepEqual(fixture.snapshot(), { sources: 0, datasets: 0, jobs: 0, playerDays: 0 });
});

test('fixture can delay old preview/reference requests and surface mismatched scope without writing data', () => {
  const fixture = createHistoricalCardsFixture();
  fixture.reset({ scenario: 'historical-delayed-preview' });
  const slow = fixture.handle('GET', fixtureUrl('historical-jobs/preview?' + new URLSearchParams(selection)));
  const fast = fixture.handle('GET', fixtureUrl('historical-jobs/preview?' + new URLSearchParams({ ...selection, referencePublicationId: 2602 })));
  assert.ok(slow.delayMs > fast.delayMs);
  fixture.reset({ scenario: 'historical-delayed-references' });
  assert.equal(fixture.handle('GET', fixtureUrl('historical-options?seasonEndYear=2026&page=2')).delayMs, 1000);
  fixture.reset({ scenario: 'historical-mismatched-preview' });
  const mismatch = fixture.handle('GET', fixtureUrl('historical-jobs/preview?' + new URLSearchParams(selection))).body;
  assert.equal(historicalPreviewMatches(mismatch, selection), false);
  assert.deepEqual(fixture.snapshot(), { sources: 0, datasets: 0, jobs: 0, playerDays: 0 });
});
