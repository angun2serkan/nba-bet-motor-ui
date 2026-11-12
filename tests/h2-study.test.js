import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { paths, parseRoute, routeHref } from '../src/routes.js';
import { h2DefinitionErrors, h2DefinitionRequest, h2Metric, validH2Definition, validH2Options, validH2Page, validH2Report } from '../src/h2TestDefinitions.js';

const id = 'c69d272b-2fab-40bc-922a-ce0ae2aca201';
const protocol = { version: 'h2-daily-current-season-v1', scoredFromDate: '2023-01-01', seasonEndYears: [2023, 2024, 2025, 2026], trainingHistory: 'current_season_before_game_day', refitFrequency: 'daily_after_game_day', historyCutoff: 'game_date_exclusive', sourceGameDay: 'source_game_date', reviewPolicy: 'exclude_review_games', previousSeasonAnnualCardAllowed: true, firstGameDayPolicy: 'reference_only_when_no_current_season_training', target: 'q3_seconds_plus_q4_seconds', evaluationType: 'chronological_development_comparison' };
const definition = { id, title: 'CatBoost — Son 10 maç', purpose: 'Faul bilgisinin ek faydasını ölç.', model: 'catboost', modelName: 'CatBoost', cardWindow: 10, createdAt: '2026-11-11T12:00:00Z', status: 'definition_saved', protocol };
const options = { models: ['ridge', 'random_forest', 'catboost', 'ebm'].map(id => ({ id, name: id })), cardWindows: [5, 10, 20, 0].map(value => ({ value, label: String(value) })), protocol, executionAvailable: false };

test('H2 study validates four independent model choices and all approved windows', () => {
  assert.equal(validH2Options(options), true);
  for (const model of options.models) for (const window of options.cardWindows) {
    assert.deepEqual(h2DefinitionErrors({ ...definition, model: model.id, cardWindow: window.value }), {});
  }
  assert.equal(validH2Options({ ...options, models: [...options.models.slice(0, 3), options.models[0]] }), false);
  assert.equal(validH2Options({ ...options, executionAvailable: true }), false);
});

test('H2 form rejects invalid or empty settings rather than coercing an empty window into a season', () => {
  for (const cardWindow of ['', null, undefined, 1, 7, -1, '10']) assert.ok(h2DefinitionErrors({ ...definition, cardWindow }).cardWindow);
  assert.ok(h2DefinitionErrors({ ...definition, title: ' ' }).title);
  assert.ok(h2DefinitionErrors({ ...definition, purpose: ' ' }).purpose);
  assert.ok(h2DefinitionErrors({ ...definition, model: 'unknown' }).model);
  assert.deepEqual(h2DefinitionRequest({ ...definition, title: ' Test ', purpose: ' Amaç ' }), { title: 'Test', purpose: 'Amaç', model: 'catboost', cardWindow: 10 });
});

test('H2 and Reports preserve only their own paginated UUID detail bookmarks', () => {
  const study = parseRoute(routeHref(paths.h2MinutesModel, { page: 2, pageSize: 50, testDefinitionId: id.toUpperCase(), reportId: id }));
  assert.deepEqual(study.query, { page: 2, pageSize: 50, testDefinitionId: id });
  const report = parseRoute(routeHref(paths.reports, { page: 3, pageSize: 100, reportId: id, testDefinitionId: id }));
  assert.deepEqual(report.query, { page: 3, pageSize: 100, reportId: id });
  assert.equal(parseRoute('#/reports?reportId=../other').query.reportId, null);
  assert.equal(parseRoute('#/models/h2-minutes?testDefinitionId=42').query.testDefinitionId, null);
  assert.equal(parseRoute(routeHref(paths.h2ModelMethods)).path, paths.h2ModelMethods);
});

test('R01 creates only a definition contract and keeps fixed chronology out of client overrides', async () => {
  const fetchBefore = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, request = {}) => { calls.push({ url, request }); return Response.json(definition); };
  try {
    const api = createApi('http://localhost:5080'), signal = new AbortController().signal;
    await api.createH2TestDefinition({ ...definition, idempotencyKey: 'fixed-key', scoredFromDate: '2025-01-01', refitFrequency: 'monthly', seasonEndYears: [2026] }, signal);
    assert.equal(calls[0].url, 'http://localhost:5080/api/models/h2-minutes/test-definitions');
    assert.equal(calls[0].request.method, 'POST'); assert.equal(calls[0].request.signal, signal);
    assert.deepEqual(JSON.parse(calls[0].request.body), { idempotencyKey: 'fixed-key', title: definition.title, purpose: definition.purpose, model: 'catboost', cardWindow: 10 });
  } finally { globalThis.fetch = fetchBefore; }
});

test('R01 list/detail/report APIs are abortable reads and preserve separate report navigation', async () => {
  const fetchBefore = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, request = {}) => { calls.push({ url: new URL(url), request }); return Response.json({}); };
  try {
    const api = createApi('http://localhost:5080'), signal = new AbortController().signal;
    await api.h2TestOptions(signal); await api.h2TestDefinitions({ page: 2, pageSize: 50 }, signal);
    await api.h2TestDefinition(id, signal); await api.modelReports({ page: 3, pageSize: 25 }, signal); await api.modelReport(id, signal);
    assert.deepEqual(calls.map(call => call.url.pathname), ['/api/models/h2-minutes/options', '/api/models/h2-minutes/test-definitions', `/api/models/h2-minutes/test-definitions/${id}`, '/api/reports', `/api/reports/${id}`]);
    assert.equal(calls[1].url.searchParams.get('page'), '2'); assert.equal(calls[3].url.searchParams.get('page'), '3');
    assert.ok(calls.every(call => call.request.signal === signal && call.request.body == null && call.request.method == null));
  } finally { globalThis.fetch = fetchBefore; }
});

test('R01 rejects mismatched definitions and pages while preserving measured zero versus absent metrics', () => {
  assert.equal(validH2Definition(definition), true);
  assert.equal(validH2Definition({ ...definition, status: 'completed' }), false);
  assert.equal(validH2Page({ page: 1, pageSize: 25, total: 1, items: [definition] }, 1, 25, validH2Definition), true);
  assert.equal(validH2Page({ page: 2, pageSize: 25, total: 1, items: [definition] }, 1, 25, validH2Definition), false);
  const report = { id, title: 'Rapor', purpose: 'Amaç', testDefinition: definition, protocol, metrics: null, seasonResults: [], notes: [] };
  assert.equal(validH2Report(report, id), true);
  assert.equal(validH2Report({ ...report, id: 'wrong' }, id), false);
  assert.equal(validH2Report({ ...report, notes: [{}] }, id), false);
  assert.equal(h2Metric(null), '—'); assert.equal(h2Metric(0), '0');
});

test('definition conflict explanation remains actionable in the UI API client', async () => {
  const fetchBefore = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ title: 'H2 definition conflict', detail: 'Aynı istek anahtarı farklı bir tanım için kullanıldı.' }, { status: 409 });
  try {
    await assert.rejects(createApi().createH2TestDefinition({}), error => error.status === 409 && error.message.includes('farklı bir tanım'));
  } finally { globalThis.fetch = fetchBefore; }
});
