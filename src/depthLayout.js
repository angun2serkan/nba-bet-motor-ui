import { depthPositions } from './depthCharts.js';

export function normalizeLayoutCards(cards, preserveSourceOrder = false) {
  const ids = new Set();
  for (const card of cards) {
    if (!card.cardId || ids.has(card.cardId) || !Number.isSafeInteger(card.playerId) || card.playerId < 1 || !depthPositions.includes(card.positionCode)
      || !Number.isInteger(card.order) || card.order < 1)
      throw new Error('Oyuncu kartı kimliği veya pozisyonu geçersiz.');
    ids.add(card.cardId);
  }
  return depthPositions.flatMap(position => cards.filter(card => card.positionCode === position)
    .map((card, index) => ({ card, index })).sort((left, right) => left.card.order - right.card.order || left.index - right.index)
    .map(({ card }, index) => ({ ...card, order: preserveSourceOrder ? card.order : index + 1 })));
}

export function moveLayoutCard(cards, cardId, positionCode, targetIndex) {
  if (!depthPositions.includes(positionCode) || !Number.isInteger(targetIndex)) throw new Error('Geçerli bir pozisyon ve sıra seçin.');
  const card = cards.find(item => item.cardId === cardId);
  if (!card) throw new Error('Taşınacak kart bulunamadı.');
  const others = normalizeLayoutCards(cards.filter(item => item.cardId !== cardId));
  const destination = others.filter(item => item.positionCode === positionCode);
  const index = Math.max(0, Math.min(targetIndex, destination.length));
  destination.splice(index, 0, { ...card, positionCode });
  return normalizeLayoutCards([...others.filter(item => item.positionCode !== positionCode), ...destination.map((item, order) => ({ ...item, order: order + 1 }))]);
}

export function copyLayoutCard(cards, cardId, newCardId) {
  const source = cards.find(item => item.cardId === cardId);
  if (!source || !newCardId || cards.some(item => item.cardId === newCardId)) throw new Error('Kopya için bağımsız bir kart kimliği gerekli.');
  const normalized = normalizeLayoutCards(cards);
  const position = normalized.filter(item => item.positionCode === source.positionCode);
  position.splice(position.findIndex(item => item.cardId === cardId) + 1, 0, { ...source, cardId: newCardId });
  return normalizeLayoutCards([...normalized.filter(item => item.positionCode !== source.positionCode), ...position.map((item, index) => ({ ...item, order: index + 1 }))]);
}

export function deleteLayoutCard(cards, cardId) {
  if (!cards.some(card => card.cardId === cardId)) throw new Error('Silinecek kart bulunamadı.');
  return normalizeLayoutCards(cards.filter(card => card.cardId !== cardId));
}

export const layoutPlacements = cards => normalizeLayoutCards(cards).map(({ cardId, playerId, positionCode, order }) => ({ cardId, playerId, positionCode, order }));
export const layoutKey = cards => JSON.stringify(normalizeLayoutCards(cards, true).map(({ cardId, playerId, positionCode, order }) => ({ cardId, playerId, positionCode, order })));
export function createLayoutEditor(layout) {
  return { baseline: layout, cards: normalizeLayoutCards(layout.cards, layout.mode === 'source'), baseSourceVersionId: layout.baseSourceVersionId,
    intent: 'manual', serverUpdate: null, pendingRequestId: null, requestError: '', message: '' };
}
export function isLayoutDirty(editor) {
  if (!editor?.baseline) return false;
  return layoutKey(editor.cards) !== layoutKey(editor.baseline.cards)
    || editor.baseSourceVersionId !== editor.baseline.baseSourceVersionId
    || (editor.intent === 'reset' && editor.baseline.mode !== 'source');
}
export function changeLayoutCards(editor, cards) {
  if (layoutKey(cards) === layoutKey(editor.cards)) return editor;
  return { ...editor, cards: normalizeLayoutCards(cards), intent: 'manual', requestError: '', message: '' };
}
export function stageSourceLayout(editor) {
  const latest = editor.serverUpdate || editor.baseline;
  return { ...createLayoutEditor(latest), cards: normalizeLayoutCards(latest.sourceCards, true), baseSourceVersionId: latest.currentSourceVersionId,
    intent: 'reset', message: 'Kaynak düzeni taslağa alındı. Kalıcı olması için Kaydet’i kullanın.' };
}
export function reconcileLayoutEditor(cached, server) {
  if (!cached || (!isLayoutDirty(cached) && !cached.pendingRequestId)) return createLayoutEditor(server);
  const old = cached.baseline;
  const changed = old.layoutRevisionId !== server.layoutRevisionId || old.currentSourceVersionId !== server.currentSourceVersionId
    || old.baseSourceVersionId !== server.baseSourceVersionId || old.provider !== server.provider;
  return { ...cached, serverUpdate: changed ? server : null };
}
export function reconcileLayoutRead(baselineAtStart, cached, server) {
  // A save/reset or an explicit reload may have advanced the baseline while GET was in flight.
  if (cached?.baseline !== baselineAtStart) return { editor: cached, ignored: true };
  return { editor: reconcileLayoutEditor(cached, server), ignored: false };
}
export function layoutSaveRequest(editor) {
  if (editor.serverUpdate) throw new Error('Kaynak veya kayıtlı düzen değişti. Kaydetmeden önce güncel durumu inceleyin.');
  const body = { expectedRevisionId: editor.baseline.layoutRevisionId, expectedSourceVersionId: editor.baseline.currentSourceVersionId };
  return editor.intent === 'reset' ? body : { ...body, baseSourceVersionId: editor.baseSourceVersionId, placements: layoutPlacements(editor.cards) };
}
export const historicalLayoutCards = (entries, versionId) => normalizeLayoutCards(entries.map(entry => ({
  cardId: `source:${versionId}:${entry.positionCode}:${entry.sourceOrder}:${entry.playerId}`,
  playerId: entry.playerId, playerName: entry.playerName, positionCode: entry.positionCode, order: entry.sourceOrder,
})), true);

// App owns the Map; subscribers also receive saves that finish after navigation.
const subscriptions = new WeakMap();
export function storeLayoutEditor(cache, teamSeasonId, editor) {
  const value = { ...editor, dirty: isLayoutDirty(editor) };
  cache.set(teamSeasonId, value);
  for (const listener of subscriptions.get(cache)?.get(teamSeasonId) || []) listener(value);
  return value;
}
export function subscribeLayoutEditor(cache, teamSeasonId, listener) {
  if (!subscriptions.has(cache)) subscriptions.set(cache, new Map());
  const teams = subscriptions.get(cache);
  if (!teams.has(teamSeasonId)) teams.set(teamSeasonId, new Set());
  const listeners = teams.get(teamSeasonId); listeners.add(listener);
  return () => { listeners.delete(listener); if (!listeners.size) teams.delete(teamSeasonId); };
}
