import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { parseRoute, paths, routeHref } from '../src/routes.js';
import {
  bilyonerBrowserContact, bilyonerHalftimePrice, bilyonerHalftimeSourceUrl, bilyonerJobStatus,
  istanbulInputToUtc, istanbulInputValue, istanbulNight,
  manualOddsPayload, nbaHalftimeGameId, nbaHalftimeSourceUrl,
  nbaHalftimeStatus, nbaTrackingTime, savedHandicapRow, savedOddsDraft,
} from '../src/halftimeOdds.js';

const gameId = '0022600189';
const validDraft = () => ({
  observedAt: '2026-11-08T02:13',
  totals: [{ line: '148,5', underOdds: '1,58', overOdds: '' }, { line: '150.5', underOdds: '', overOdds: '1.85' }],
  handicaps: [{ line: '0', side: 'away', homeOdds: '1,40', awayOdds: '1.00' }],
});

test('Istanbul nights roll at noon and local input converts without using the host time zone', () => {
  assert.equal(istanbulNight('2026-11-08T08:59:00Z'), '2026-11-07');
  assert.equal(istanbulNight('2026-11-08T09:00:00Z'), '2026-11-08');
  assert.equal(istanbulInputValue('2026-11-07T23:13:18Z'), '2026-11-08T02:13');
  assert.equal(istanbulInputToUtc('2026-11-08T02:13'), '2026-11-07T23:13:00.000Z');
  assert.equal(istanbulInputToUtc('2026-02-31T02:13'), null);
  assert.equal(istanbulInputToUtc('2015-11-08T03:30'), null);
});

test('the route and official NBA URL parser preserve leading zeroes', () => {
  const query = { night: '2026-11-07', nbaGameId: gameId };
  assert.deepEqual(parseRoute(routeHref(paths.halftimeOdds, query)).query, query);
  assert.deepEqual(parseRoute('#/halftime?night=2026-02-31&nbaGameId=22600189').query, { night: '', nbaGameId: null });
  assert.equal(nbaHalftimeGameId(gameId), gameId);
  assert.equal(nbaHalftimeGameId(`https://www.nba.com/game/den-vs-ind-${gameId}/play-by-play`), gameId);
  assert.equal(nbaHalftimeGameId(`https://nba.com.example/game/den-vs-ind-${gameId}`), null);
});

test('NBA tracking distinguishes terminal and missing states and shows sub-minute chronology in Istanbul', () => {
  assert.deepEqual(nbaHalftimeStatus('captured'), { label: 'Alındı', tone: 'success' });
  assert.deepEqual(nbaHalftimeStatus('partial'), { label: 'Kısmi', tone: 'warning' });
  assert.deepEqual(nbaHalftimeStatus('source-error'), { label: 'Kaynak hatası', tone: 'danger' });
  assert.equal(nbaHalftimeStatus(null, false).label, 'Kayıt yok');
  assert.equal(nbaHalftimeStatus(null, true).label, 'Gözlem var');
  assert.match(nbaTrackingTime('2026-11-07T23:13:18.123456Z'), /02:13:18/);
  assert.match(nbaTrackingTime('2026-11-07T23:13:19.123456Z'), /02:13:19/);
});

test('NBA tracking only links to credential-free HTTPS NBA sources', () => {
  const trusted = 'https://www.nba.com/game/den-vs-ind-0022600189/box-score';
  assert.equal(nbaHalftimeSourceUrl(trusted), trusted);
  assert.equal(nbaHalftimeSourceUrl('https://cdn.nba.com/box-score.json'), 'https://cdn.nba.com/box-score.json');
  assert.equal(nbaHalftimeSourceUrl('https://www.nba.com.example/game'), null);
  assert.equal(nbaHalftimeSourceUrl('https://other@example.nba.com/game'), null);
  assert.equal(nbaHalftimeSourceUrl('javascript:alert(1)'), null);
});

test('automatic Bilyoner prices preserve closed and missing selections and follow home/away order', () => {
  const row = { line: 4.5, side: 'team2', hms1Odds: { odds: null, status: 'closed' }, hms2Odds: { odds: 1.7, status: 'open' } };
  const awayFirst = savedHandicapRow(row, false);
  assert.equal(awayFirst.side, 'home');
  assert.equal(bilyonerHalftimePrice(awayFirst.homeOdds), '1,70');
  assert.equal(bilyonerHalftimePrice(awayFirst.awayOdds), 'Kapalı');
  const homeFirst = savedHandicapRow(row, true);
  assert.equal(homeFirst.side, 'away');
  assert.equal(bilyonerHalftimePrice(homeFirst.homeOdds), 'Kapalı');
  assert.equal(bilyonerHalftimePrice(homeFirst.awayOdds), '1,70');
  assert.equal(bilyonerHalftimePrice({ odds: null, status: null }), '—');
  assert.equal(bilyonerHalftimePrice(null), '—');
});

test('automatic odds link only to the matching Bilyoner event detail', () => {
  const trusted = 'https://www.bilyoner.com/mac-karti/basketbol/3276089/oranlar/1';
  assert.equal(bilyonerHalftimeSourceUrl(trusted, '3276089'), trusted);
  assert.equal(bilyonerHalftimeSourceUrl(trusted, '3276090'), null);
  assert.equal(bilyonerHalftimeSourceUrl(trusted.replace('bilyoner.com', 'bilyoner.com.example'), '3276089'), null);
  assert.equal(bilyonerHalftimeSourceUrl(`${trusted}?foo=bar`, '3276089'), null);
  assert.equal(bilyonerHalftimeSourceUrl('javascript:alert(1)', '3276089'), null);
});

test('automatic Bilyoner monitoring distinguishes missing and stale browser contact and unreported jobs', () => {
  const seen = '2026-11-07T23:13:18.123456Z';
  assert.equal(bilyonerBrowserContact(null).label, 'Tarayıcı teması yok');
  assert.equal(bilyonerBrowserContact(seen, Date.parse(seen) + 119_999).tone, 'success');
  assert.equal(bilyonerBrowserContact(seen, Date.parse(seen) + 120_000).tone, 'warning');
  assert.equal(bilyonerJobStatus(null).label, 'Tarayıcı bildirimi bekleniyor');
  assert.equal(bilyonerJobStatus({ status: 'waiting', updatedAtUtc: null }).label, 'Tarayıcı bildirimi bekleniyor');
  assert.equal(bilyonerJobStatus({ status: 'completed', updatedAtUtc: seen }).label, 'İzleme tamamlandı');
  assert.equal(bilyonerJobStatus({ status: 'blocked', updatedAtUtc: seen }).tone, 'danger');
  assert.equal(bilyonerJobStatus({ status: 'unknown', updatedAtUtc: seen }).label, 'Durum bilinmiyor');
});

test('automatic Bilyoner controls read the selected night and save only the global enabled flag', async () => {
  const original = globalThis.fetch;
  const calls = [];
  const state = { configured: true, enabled: false, lastBrowserSeenAtUtc: null, lastScheduleSyncAtUtc: null, scheduleError: null, jobs: [] };
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return Response.json(options.body ? { enabled: JSON.parse(options.body).enabled } : state);
  };
  try {
    const api = createApi();
    const { signal } = new AbortController();
    assert.deepEqual(await api.bilyonerHalftimeControl('2026-11-07', signal), state);
    assert.deepEqual(await api.updateBilyonerHalftimeControl(true), { enabled: true });
    await api.bilyonerHalftimeControl(null);
    assert.equal(calls[0].url, '/api/halftime/bilyoner/control?night=2026-11-07');
    assert.equal(calls[0].options.signal, signal);
    assert.equal(calls[1].url, '/api/halftime/bilyoner/control');
    assert.equal(calls[1].options.method, 'PUT');
    assert.deepEqual(JSON.parse(calls[1].options.body), { enabled: true });
    assert.equal(calls[2].url, '/api/halftime/bilyoner/control');
  } finally {
    globalThis.fetch = original;
  }
});

test('manual odds preserve missing prices and encode handicaps in home and away order', () => {
  assert.deepEqual(manualOddsPayload(validDraft()), {
    observedAtUtc: '2026-11-07T23:13:00.000Z',
    team1IsHome: true,
    totals: [{ line: 148.5, underOdds: 1.58, overOdds: null }, { line: 150.5, underOdds: null, overOdds: 1.85 }],
    handicaps: [{ line: 0, side: 'team2', hms1Odds: 1.4, hms2Odds: 1 }],
  });
  const totalsOnly = { ...validDraft(), handicaps: [{ line: '', side: '', homeOdds: '', awayOdds: '' }] };
  assert.equal(manualOddsPayload(totalsOnly).team1IsHome, null);
  assert.deepEqual(manualOddsPayload(totalsOnly).handicaps, []);
});

test('saved handicaps keep the side and each price attached to the correct team in either storage order', () => {
  const row = { line: 0.5, side: 'team1', hms1Odds: 1.65, hms2Odds: null };
  assert.deepEqual(savedHandicapRow(row, true), { line: 0.5, side: 'home', homeOdds: 1.65, awayOdds: null });
  assert.deepEqual(savedHandicapRow(row, false), { line: 0.5, side: 'away', homeOdds: null, awayOdds: 1.65 });
});

test('editing preserves precise observation and version times and prefills legacy handicap sides', () => {
  const entry = {
    submissionId: '9dfd3795-7d92-41c9-b6a9-5481c28e9905',
    observedAtUtc: '2026-11-07T23:13:18.123456+00:00',
    recordedAtUtc: '2026-11-07T23:15:19.654321+00:00',
    team1IsHome: false,
    totals: [{ line: 148.5, underOdds: 1.58, overOdds: null }],
    handicaps: [{ line: 0.5, side: 'team1', hms1Odds: 1.65, hms2Odds: null }],
  };
  const draft = savedOddsDraft(entry);
  assert.equal(draft.submissionId, entry.submissionId);
  assert.equal(draft.expectedRecordedAtUtc, entry.recordedAtUtc);
  assert.equal(draft.observedAt, '2026-11-08T02:13');
  assert.deepEqual(draft.totals, [{ id: 1, line: '148,5', underOdds: '1,58', overOdds: '' }]);
  assert.deepEqual(draft.handicaps, [{ id: 2, line: '0,5', side: 'away', homeOdds: '', awayOdds: '1,65' }]);
  assert.deepEqual(manualOddsPayload(draft), {
    observedAtUtc: entry.observedAtUtc, team1IsHome: true, totals: entry.totals,
    handicaps: [{ line: 0.5, side: 'team2', hms1Odds: null, hms2Odds: 1.65 }],
  });
  assert.equal(manualOddsPayload({ ...draft, observedAt: '2026-11-08T02:14' }).observedAtUtc, '2026-11-07T23:14:00.000Z');
});

test('partially filled, duplicate and out-of-range rows cannot be submitted', () => {
  const missingSide = validDraft();
  missingSide.handicaps[0].side = '';
  assert.throws(() => manualOddsPayload(missingSide), /handikap tarafını/);
  for (const [key, value, reason] of [
    ['line', '0', /çizgisi/],
    ['underOdds', '0.99', /oranı/],
    ['underOdds', '1.123', /oranı/],
    ['underOdds', '1000', /oranı/],
    ['underOdds', '', /en az bir oran/],
  ]) {
    const draft = validDraft();
    draft.totals[0][key] = value;
    assert.throws(() => manualOddsPayload(draft), reason);
  }
  const duplicate = validDraft();
  duplicate.totals.push({ line: '148.50', underOdds: '1.80', overOdds: '' });
  assert.throws(() => manualOddsPayload(duplicate), /zaten girilmiş/);
  const opposite = validDraft();
  opposite.handicaps.push({ ...opposite.handicaps[0], side: 'home' });
  assert.deepEqual(manualOddsPayload(opposite).handicaps.map(row => row.side), ['team2', 'team1']);
  opposite.handicaps[1].side = 'away';
  assert.throws(() => manualOddsPayload(opposite), /zaten girilmiş/);
});

test('edit and delete send the original match key and exact concurrency guards', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: new URL(url, 'http://test'), options });
    return options.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({});
  };
  try {
    const api = createApi();
    const fixture = { nbaGameId: '0022600190', homeTeam: 'Indiana', awayTeam: 'Denver', scheduledStartAtUtc: '2026-11-07T22:00:00Z' };
    const submissionId = '9dfd3795-7d92-41c9-b6a9-5481c28e9905';
    const version = '2026-11-07T23:15:19.654321+00:00';
    const odds = { submissionId, ...manualOddsPayload(validDraft()) };
    await api.updateHalftimeGame(gameId, fixture);
    await api.deleteHalftimeGame(gameId, 0);
    await api.updateHalftimeOdds(gameId, submissionId, version, odds);
    await api.deleteHalftimeOdds(gameId, submissionId, version);
    assert.deepEqual(calls.map(({ url, options }) => [url.pathname, options.method]), [
      [`/api/halftime/games/${gameId}`, 'PATCH'],
      [`/api/halftime/games/${gameId}`, 'DELETE'],
      [`/api/halftime/games/${gameId}/odds/${submissionId}`, 'PUT'],
      [`/api/halftime/games/${gameId}/odds/${submissionId}`, 'DELETE'],
    ]);
    assert.deepEqual(JSON.parse(calls[0].options.body), fixture);
    assert.equal(calls[1].url.searchParams.get('expectedOddsObservationCount'), '0');
    assert.deepEqual(JSON.parse(calls[2].options.body), odds);
    for (const { url } of calls.slice(2)) assert.equal(url.searchParams.get('expectedRecordedAtUtc'), version);
  } finally {
    globalThis.fetch = original;
  }
});

test('the API uses game-key routes and passes manual payloads and conflict details through', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return Response.json(options.body ? JSON.parse(options.body) : []);
  };
  try {
    const api = createApi();
    const game = { homeTeam: 'Indiana', awayTeam: 'Denver', scheduledStartAtUtc: '2026-11-07T22:00:00Z' };
    const observation = { submissionId: '9dfd3795-7d92-41c9-b6a9-5481c28e9905', ...manualOddsPayload(validDraft()) };
    await api.halftimeGames('2026-11-07');
    await api.registerHalftimeGame(gameId, game);
    await api.halftimeOdds(gameId);
    await api.saveHalftimeOdds(gameId, observation);
    const controller = new AbortController();
    await api.nbaHalftimeObservation(gameId, controller.signal);
    await api.bilyonerHalftimeObservations(gameId, controller.signal);
    assert.deepEqual(calls.map(({ url, options }) => [url, options.method ?? 'GET']), [
      ['/api/halftime/games?night=2026-11-07', 'GET'],
      [`/api/halftime/games/${gameId}`, 'PUT'],
      [`/api/halftime/games/${gameId}/odds`, 'GET'],
      [`/api/halftime/games/${gameId}/odds`, 'POST'],
      [`/api/halftime/games/${gameId}/nba-observation`, 'GET'],
      [`/api/halftime/games/${gameId}/bilyoner-observations`, 'GET'],
    ]);
    assert.deepEqual(JSON.parse(calls[1].options.body), game);
    assert.deepEqual(JSON.parse(calls[3].options.body), observation);
    assert.equal(calls[4].options.signal, controller.signal);
    assert.equal(calls[5].options.signal, controller.signal);
    globalThis.fetch = async () => Response.json({ detail: 'Gönderim anahtarı kullanıldı.' }, { status: 409 });
    await assert.rejects(api.saveHalftimeOdds(gameId, observation), { status: 409, message: 'Gönderim anahtarı kullanıldı.' });
  } finally {
    globalThis.fetch = original;
  }
});
