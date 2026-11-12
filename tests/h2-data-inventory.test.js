import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';
import { validH2DataInventory, validH2Report } from '../src/h2TestDefinitions.js';

const id = '69d279d1-48ed-4c3a-bcf3-b64bc2a224d1';
const check = { id: 'cards', title: 'Maç öncesi kart', status: 'attention', source: 'historical_player_days', detail: 'Kapsam, aynı günün maç öncesi tarihiyle eşleştirilir.', observedCount: 0, expectedCount: 20 };
const inventory = {
  id, title: 'R02 veri envanteri', purpose: 'Dört sezonun kaynak ve tarih kapsamını incele.', createdAt: '2026-11-12T12:00:00Z',
  reportType: 'data_inventory', version: 'h2-data-inventory-v1', status: 'completed', protocol: { version: 'h2-daily-current-season-v1' },
  seasons: [2023, 2024, 2025, 2026].map(seasonEndYear => ({ seasonEndYear, metrics: [{ key: 'games', label: 'Maç', value: 0, unit: 'maç', note: 'Review dışlanmış test kapsamı.' }], checks: [check] })),
  fields: [{ ...check, id: 'H01-time', question: 'H01', status: 'ready', observedCount: null, expectedCount: null }], findings: [check], notes: ['Bu bir model başarı raporu değildir.'],
};

test('R02 report distinguishes completed inventory from model prediction results and preserves zero coverage', () => {
  assert.equal(validH2DataInventory(inventory), true);
  assert.equal(validH2Report(inventory, id), true);
  assert.equal(validH2Report(inventory, '3b93e0fe-1244-4b0d-ac29-78e807237472'), false);
  assert.equal(validH2Report({ ...inventory, reportType: 'unrecognized_report' }, id), false);
  assert.equal(validH2DataInventory({ ...inventory, status: 'ready' }), false);
  assert.equal(validH2DataInventory({ ...inventory, version: 'h2-data-inventory-v0' }), false);
});

test('R02 rejects duplicate or missing seasons and misaligned numeric scope instead of displaying partial coverage', () => {
  assert.equal(validH2DataInventory({ ...inventory, seasons: inventory.seasons.slice(1) }), false);
  assert.equal(validH2DataInventory({ ...inventory, seasons: [...inventory.seasons.slice(0, 3), inventory.seasons[0]] }), false);
  assert.equal(validH2DataInventory({ ...inventory, seasons: [...inventory.seasons.slice(0, 3), null] }), false);
  const modified = structuredClone(inventory);
  modified.seasons[1].metrics[0].key = 'different_denominator';
  assert.equal(validH2DataInventory(modified), false);
  modified.seasons[1].metrics[0].key = 'games';
  modified.seasons[1].metrics[0].value = null;
  assert.equal(validH2DataInventory(modified), false);
});

test('R02 rejects invalid counts, duplicate fields and unknown finding states without coercing absent measurements', () => {
  for (const value of [-1, 1.5, '0', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(validH2DataInventory({ ...inventory, findings: [{ ...check, observedCount: value }] }), false);
  }
  assert.equal(validH2DataInventory({ ...inventory, fields: [...inventory.fields, inventory.fields[0]] }), false);
  assert.equal(validH2DataInventory({ ...inventory, findings: [{ ...check, status: 'model_passed' }] }), false);
  assert.equal(validH2DataInventory({ ...inventory, notes: [{}] }), false);
  assert.equal(validH2DataInventory({ ...inventory, createdAt: 'not-a-date' }), false);
});

test('R02 inventory API has an abortable read and idempotent creation without client-supplied audit results or season overrides', async () => {
  const fetchBefore = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, request = {}) => { calls.push({ url, request }); return Response.json(inventory); };
  try {
    const api = createApi('http://localhost:5080'), signal = new AbortController().signal;
    await api.h2DataInventory(signal);
    await api.createH2DataInventory({ idempotencyKey: 'retry-same-audit', seasons: [2026], reportType: 'model', metrics: { mae: 0 } }, signal);
    assert.ok(calls.every(call => call.url === 'http://localhost:5080/api/models/h2-minutes/data-inventory' && call.request.signal === signal));
    assert.equal(calls[0].request.method, undefined); assert.equal(calls[0].request.body, undefined);
    assert.equal(calls[1].request.method, 'POST');
    assert.deepEqual(JSON.parse(calls[1].request.body), { idempotencyKey: 'retry-same-audit' });
  } finally { globalThis.fetch = fetchBefore; }
});

test('R02 preserves 404 for an empty inventory and server failure explanations for retry', async () => {
  const fetchBefore = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ detail: 'Henüz veri envanteri oluşturulmadı.' }, { status: 404 });
    await assert.rejects(createApi().h2DataInventory(), error => error.status === 404 && error.message.includes('oluşturulmadı'));
    globalThis.fetch = async () => Response.json({ detail: 'Kaynak incelemesi tamamlanamadı.' }, { status: 503 });
    await assert.rejects(createApi().createH2DataInventory({ idempotencyKey: 'retry' }), error => error.status === 503 && error.message.includes('incelemesi'));
  } finally { globalThis.fetch = fetchBefore; }
});
