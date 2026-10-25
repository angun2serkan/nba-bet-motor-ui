import test from 'node:test';
import assert from 'node:assert/strict';
import { changeLayoutCards, copyLayoutCard, createLayoutEditor, deleteLayoutCard, historicalLayoutCards,
  isLayoutDirty, layoutKey, layoutPlacements, layoutSaveRequest, moveLayoutCard, normalizeLayoutCards,
  reconcileLayoutEditor, reconcileLayoutRead, stageSourceLayout, storeLayoutEditor, subscribeLayoutEditor } from '../src/depthLayout.js';

const id = number => `00000000-0000-4000-8000-${number.toString(16).padStart(12, '0')}`;
const card = (number, playerId, positionCode, order) => ({ cardId: id(number), playerId, playerName: `Oyuncu ${playerId}`, positionCode, order });
const cards = [card(1, 10, 'PG', 1), card(2, 20, 'PG', 2), card(3, 10, 'SG', 1), card(4, 30, 'C', 1)];
const source = (overrides = {}) => ({ team: { teamSeasonId: 7, seasonEndYear: 2026, teamName: 'Takım', brefCode: 'TST' },
  layoutRevisionId: null, currentSourceVersionId: 11, baseSourceVersionId: 11, mode: 'source', newSourceAvailable: false,
  cards, sourceCards: cards, ...overrides });
const orders = (items, position) => items.filter(item => item.positionCode === position).map(item => item.order);

test('moving a card keeps its ID, moves only that occurrence, accepts the same player in a destination, and fills empty positions', () => {
  const before = structuredClone(cards);
  const moved = moveLayoutCard(cards, id(1), 'SG', 1);
  assert.deepEqual(cards, before);
  assert.equal(moved.filter(item => item.positionCode === 'SG' && item.playerId === 10).length, 2);
  assert.deepEqual(orders(moved, 'PG'), [1]); assert.deepEqual(orders(moved, 'SG'), [1, 2]);
  assert.equal(moved.find(item => item.cardId === id(3)).positionCode, 'SG');
  const empty = moveLayoutCard(moved, id(1), 'SF', 100);
  assert.equal(empty.find(item => item.cardId === id(1)).order, 1);
  assert.deepEqual(new Set(empty.map(item => item.cardId)), new Set(cards.map(item => item.cardId)));
});
test('same-position moves use insertion indices after removal and preserve contiguous order', () => {
  let moved = moveLayoutCard(cards, id(1), 'PG', 1);
  assert.deepEqual(moved.filter(item => item.positionCode === 'PG').map(item => item.cardId), [id(2), id(1)]);
  moved = moveLayoutCard(moved, id(1), 'PG', 0);
  assert.equal(layoutKey(moved), layoutKey(cards));
  assert.throws(() => moveLayoutCard(cards, id(99), 'PG', 0));
  assert.throws(() => moveLayoutCard(cards, id(1), 'OTHER', 0));
});
test('copy creates an independent same-position card; deleting it never removes the player’s other occurrences', () => {
  const copied = copyLayoutCard(cards, id(1), id(5));
  assert.deepEqual(copied.filter(item => item.positionCode === 'PG').map(item => item.cardId), [id(1), id(5), id(2)]);
  assert.equal(copied.filter(item => item.playerId === 10).length, 3);
  assert.equal(layoutKey(deleteLayoutCard(copied, id(5))), layoutKey(cards));
  const deletedSource = deleteLayoutCard(copied, id(1));
  assert(deletedSource.some(item => item.cardId === id(5))); assert(deletedSource.some(item => item.cardId === id(3)));
  assert.deepEqual(orders(deletedSource, 'PG'), [1, 2]);
  assert.throws(() => copyLayoutCard(cards, id(1), id(2)));
  assert.throws(() => normalizeLayoutCards([...cards, cards[0]]));
});
test('delete-all is a valid dirty manual layout and its payload sends an empty placements array', () => {
  const editor = createLayoutEditor(source());
  const deleted = cards.reduce((working, item) => deleteLayoutCard(working, item.cardId), cards);
  const empty = changeLayoutCards(editor, deleted);
  assert.deepEqual(empty.cards, []); assert.equal(isLayoutDirty(empty), true);
  assert.deepEqual(layoutSaveRequest(empty), { expectedRevisionId: null, expectedSourceVersionId: 11, baseSourceVersionId: 11, placements: [] });
  assert.equal(source().cards.length, 4);
});
test('dirty checks ignore display names and source stats; save carries only identity, position and order', () => {
  const editor = createLayoutEditor(source());
  assert.equal(isLayoutDirty({ ...editor, cards: editor.cards.map(item => ({ ...item, playerName: 'Yeni görünen ad', pointsPerGame: 99 })) }), false);
  assert.deepEqual(Object.keys(layoutPlacements(cards)[0]), ['cardId', 'playerId', 'positionCode', 'order']);
  const history = historicalLayoutCards([{ playerId: 10, playerName: 'Oyuncu', positionCode: 'PG', sourceOrder: 1, minutesPlayed: 123 }], 11);
  assert.equal(history[0].minutesPlayed, undefined); assert.equal(history[0].playerName, 'Oyuncu');
});
test('source reset is staged locally, uses the latest source, and differs from reverting the saved manual layout', () => {
  const manual = source({ mode: 'manual', layoutRevisionId: 4, cards: [], currentSourceVersionId: 12, newSourceAvailable: true,
    sourceCards: [card(9, 90, 'PF', 1)] });
  const editor = createLayoutEditor(manual);
  assert.equal(isLayoutDirty(editor), false);
  const reset = stageSourceLayout(editor);
  assert.equal(reset.baseline, manual); assert.equal(reset.cards[0].playerId, 90); assert.equal(reset.baseSourceVersionId, 12);
  assert.equal(isLayoutDirty(reset), true);
  assert.deepEqual(layoutSaveRequest(reset), { expectedRevisionId: 4, expectedSourceVersionId: 12 });
  const changed = changeLayoutCards(reset, copyLayoutCard(reset.cards, id(9), id(10)));
  assert.equal(changed.intent, 'manual'); assert.equal(layoutSaveRequest(changed).baseSourceVersionId, 12);
  assert.deepEqual(createLayoutEditor(manual).cards, []);
});
test('navigation keeps unsaved duplicates and deletions; changed source/revision blocks stale publication without replacing the draft', () => {
  let cached = changeLayoutCards(createLayoutEditor(source()), copyLayoutCard(cards, id(1), id(5)));
  cached = changeLayoutCards(cached, deleteLayoutCard(cached.cards, id(4)));
  const originalDraft = layoutKey(cached.cards);
  const current = source({ layoutRevisionId: 8, currentSourceVersionId: 13, baseSourceVersionId: 13, cards: [] });
  const restored = reconcileLayoutEditor(cached, current);
  assert.equal(layoutKey(restored.cards), originalDraft); assert.equal(restored.serverUpdate, current);
  assert.throws(() => layoutSaveRequest(restored), /değişti/);
  assert.equal(reconcileLayoutEditor(createLayoutEditor(source()), current).baseline, current);
});
test('a delayed GET cannot roll back a save/reset accepted after the read started; edits during a valid read survive', () => {
  const initial = createLayoutEditor(source());
  const saved = createLayoutEditor(source({ layoutRevisionId: 9, mode: 'manual', cards: [] }));
  const delayed = reconcileLayoutRead(initial.baseline, saved, source());
  assert.equal(delayed.ignored, true); assert.equal(delayed.editor, saved); assert.deepEqual(delayed.editor.cards, []);
  const edits = changeLayoutCards(initial, copyLayoutCard(cards, id(1), id(5)));
  const reading = reconcileLayoutRead(initial.baseline, edits, source());
  assert.equal(reading.ignored, false); assert.equal(reading.editor.cards.length, 5);
});
test('App-owned cache publishes a late save to a remounted editor without leaking into another team', () => {
  const cache = new Map(); const team7 = []; const team8 = [];
  const unsubscribe7 = subscribeLayoutEditor(cache, 7, value => team7.push(value));
  const unsubscribe8 = subscribeLayoutEditor(cache, 8, value => team8.push(value));
  const dirty = changeLayoutCards(createLayoutEditor(source()), []);
  storeLayoutEditor(cache, 7, { ...dirty, pendingRequestId: 'request' });
  assert.equal(cache.get(7).dirty, true); unsubscribe7();
  const returned = [];
  const stop = subscribeLayoutEditor(cache, 7, value => returned.push(value));
  storeLayoutEditor(cache, 7, createLayoutEditor(source({ layoutRevisionId: 9, mode: 'manual', cards: [] })));
  assert.equal(returned[0].dirty, false); assert.equal(returned[0].pendingRequestId, null); assert.equal(team8.length, 0);
  stop(); unsubscribe8();
});

test('source preference gaps survive current, historical and reset views; a manual edit creates its own contiguous order', () => {
  const gaps = [card(1, 10, 'PG', 1), card(2, 20, 'PG', 3), card(3, 10, 'SG', 5)];
  const layout = source({ provider: 'espn', cards: gaps, sourceCards: gaps });
  const editor = createLayoutEditor(layout);
  assert.deepEqual(orders(editor.cards, 'PG'), [1, 3]); assert.deepEqual(orders(editor.cards, 'SG'), [5]);
  assert.equal(isLayoutDirty(editor), false);
  const historical = historicalLayoutCards(gaps.map(item => ({ ...item, sourceOrder: item.order })), 11);
  assert.deepEqual(orders(historical, 'PG'), [1, 3]);
  const staged = stageSourceLayout(createLayoutEditor(source({ mode: 'manual', cards: [], sourceCards: gaps })));
  assert.deepEqual(orders(staged.cards, 'PG'), [1, 3]);
  const changed = changeLayoutCards(editor, moveLayoutCard(editor.cards, id(2), 'PG', 0));
  assert.equal(isLayoutDirty(changed), true);
  assert.deepEqual(orders(changed.cards, 'PG'), [1, 2]);
  assert.deepEqual(orders(changed.cards, 'SG'), [1]);
  assert.deepEqual(layoutSaveRequest(changed).placements.filter(item => item.positionCode === 'PG').map(item => item.order), [1, 2]);
  assert.deepEqual(orders(layout.sourceCards, 'PG'), [1, 3]);
});

test('a pre-ESPN unsaved draft cannot silently overwrite the first ESPN transition', () => {
  const cached = changeLayoutCards(createLayoutEditor(source({ provider: 'basketball_reference' })), copyLayoutCard(cards, id(1), id(5)));
  const espn = source({ provider: 'espn', currentSourceVersionId: 12, baseSourceVersionId: 12, layoutRevisionId: 20, cards: [card(9, 90, 'C', 1)] });
  const reconciled = reconcileLayoutEditor(cached, espn);
  assert.equal(reconciled.serverUpdate, espn); assert.equal(reconciled.cards.length, 5);
  assert.throws(() => layoutSaveRequest(reconciled), /değişti/);
  assert.equal(createLayoutEditor(reconciled.serverUpdate).baseline.provider, 'espn');
});

test('dragging a third source preference into the empty second slot records a manual rank change', () => {
  const gaps = [card(1, 10, 'PG', 1), card(2, 20, 'PG', 3)];
  const editor = createLayoutEditor(source({ cards: gaps, sourceCards: gaps }));
  const moved = changeLayoutCards(editor, moveLayoutCard(editor.cards, id(2), 'PG', 1));
  assert.equal(isLayoutDirty(moved), true); assert.equal(moved.intent, 'manual');
  assert.deepEqual(orders(moved.cards, 'PG'), [1, 2]);
  assert.deepEqual(orders(editor.cards, 'PG'), [1, 3]);
});
