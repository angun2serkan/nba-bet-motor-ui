import PlayerName from './PlayerName.jsx';
import { useEffect, useRef, useState } from 'react';
import { depthPositions, depthRankLabel } from '../depthCharts.js';
import { copyLayoutCard, deleteLayoutCard, layoutKey, moveLayoutCard } from '../depthLayout.js';

export default function DepthChartBoard({ cards, seasonEndYear, editable = false, showEmptyRanks = false, onChange, onGestureChange }) {
  const board = useRef(null);
  const scrollArea = useRef(null);
  const handles = useRef(new Map());
  const gesture = useRef(null);
  const frame = useRef(null);
  const latest = useRef({ cards, onChange, onGestureChange });
  latest.current = { cards, onChange, onGestureChange };
  const [drag, setDrag] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const visible = drag?.active && drag.positionCode ? moveLayoutCard(drag.origin, drag.cardId, drag.positionCode, drag.index) : cards;
  const draggingCard = drag?.active ? cards.find(card => card.cardId === drag.cardId) : null;

  function publish(next) { gesture.current = next; setDrag(next); }
  function focusCard(cardId, positionCode) {
    requestAnimationFrame(() => { const handle = handles.current.get(cardId); if (handle) handle.focus({ preventScroll: true }); else board.current?.querySelector(`[data-layout-position="${positionCode}"] h3`)?.focus({ preventScroll: true }); });
  }
  function stop(commit = false) {
    const current = gesture.current;
    if (!current) return;
    const next = commit && current.active && current.positionCode
      ? moveLayoutCard(current.origin, current.cardId, current.positionCode, current.index) : null;
    gesture.current = null; setDrag(null); cancelAnimationFrame(frame.current);
    if (current.pointerId != null && board.current?.hasPointerCapture(current.pointerId)) board.current.releasePointerCapture(current.pointerId);
    latest.current.onGestureChange?.(false);
    if (next) {
      latest.current.onChange(next);
      const moved = next.find(card => card.cardId === current.cardId);
      setAnnouncement(`${moved.playerName}, ${moved.positionCode}, sıra ${moved.order} olarak taşındı.`);
      focusCard(moved.cardId, moved.positionCode);
    } else {
      setAnnouncement('Taşıma iptal edildi. Düzen değişmedi.');
      const original = current.origin.find(card => card.cardId === current.cardId);
      focusCard(current.cardId, original?.positionCode);
    }
  }
  function targetAt(x, y, cardId) {
    const element = document.elementFromPoint(x, y)?.closest('[data-layout-position]');
    if (!element || !board.current?.contains(element)) return null;
    const siblings = [...element.querySelectorAll('[data-layout-card]')].filter(node => node.dataset.layoutCard !== cardId);
    const before = siblings.findIndex(node => { const bounds = node.getBoundingClientRect(); return y < bounds.top + bounds.height / 2; });
    return { positionCode: element.dataset.layoutPosition, index: before < 0 ? siblings.length : before };
  }
  function point(x, y) {
    const current = gesture.current;
    if (!current || current.mode !== 'pointer') return;
    const active = current.active || Math.hypot(x - current.startX, y - current.startY) >= 6;
    const target = active ? targetAt(x, y, current.cardId) : null;
    publish({ ...current, x, y, active, positionCode: target?.positionCode ?? null, index: target?.index ?? 0 });
  }
  function autoScroll() {
    const current = gesture.current;
    if (!current || current.mode !== 'pointer') return;
    if (current.active && scrollArea.current) {
      const bounds = scrollArea.current.getBoundingClientRect();
      if (current.y >= bounds.top && current.y <= bounds.bottom) {
        const delta = current.x < bounds.left + 35 ? -10 : current.x > bounds.right - 35 ? 10 : 0;
        if (delta) scrollArea.current.scrollLeft += delta;
      }
      const vertical = current.y < 55 ? -8 : current.y > window.innerHeight - 55 ? 8 : 0;
      if (vertical) window.scrollBy(0, vertical);
      point(current.x, current.y);
    }
    frame.current = requestAnimationFrame(autoScroll);
  }
  function startPointer(event, card) {
    if (!editable || gesture.current || event.button !== 0 || event.isPrimary === false) return;
    event.preventDefault();
    publish({ mode: 'pointer', pointerId: event.pointerId, cardId: card.cardId, origin: cards, active: false,
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, positionCode: null, index: 0 });
    board.current.setPointerCapture(event.pointerId);
    board.current.focus({ preventScroll: true });
    latest.current.onGestureChange?.(true);
    frame.current = requestAnimationFrame(autoScroll);
  }
  function startKeyboard(event, card) {
    if (!editable || gesture.current || ![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    publish({ mode: 'keyboard', cardId: card.cardId, origin: cards, active: true, positionCode: card.positionCode, index: cards.filter(item => item.positionCode === card.positionCode).findIndex(item => item.cardId === card.cardId) });
    board.current.focus({ preventScroll: true }); latest.current.onGestureChange?.(true);
    setAnnouncement(`${card.playerName} seçildi. Yön tuşlarıyla taşıyın; Enter ile bırakın, Escape ile iptal edin.`);
  }
  function keyboard(event) {
    const current = gesture.current;
    if (!current) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); stop(); return; }
    if (current.mode !== 'keyboard') return;
    if ([' ', 'Enter'].includes(event.key)) { event.preventDefault(); stop(true); return; }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const preview = moveLayoutCard(current.origin, current.cardId, current.positionCode, current.index);
    const card = preview.find(item => item.cardId === current.cardId);
    let positionCode = card.positionCode;
    let index = card.order - 1;
    if (event.key === 'ArrowUp') index--;
    if (event.key === 'ArrowDown') index++;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') positionCode = depthPositions[Math.max(0, Math.min(4, depthPositions.indexOf(positionCode) + (event.key === 'ArrowLeft' ? -1 : 1)))];
    const max = preview.filter(item => item.positionCode === positionCode && item.cardId !== card.cardId).length;
    index = Math.max(0, Math.min(index, max));
    publish({ ...current, positionCode, index });
    setAnnouncement(`${card.playerName}, ${positionCode}, sıra ${index + 1}.`);
  }
  function apply(next, message, focusId, position) {
    latest.current.onChange(next); setAnnouncement(message); focusCard(focusId, position);
  }
  useEffect(() => {
    if (!editable && gesture.current) stop();
  }, [editable]);
  useEffect(() => {
    if (gesture.current && layoutKey(gesture.current.origin) !== layoutKey(cards)) stop();
  }, [cards]);
  useEffect(() => () => {
    gesture.current = null; cancelAnimationFrame(frame.current); latest.current.onGestureChange?.(false);
  }, []);

  return <>
    {editable && <p className="form-help" id="depth-board-help">İsimleri tutamaçtan sürükleyin. Klavye: tutamaçta Enter, yön tuşları, Enter ile bırak; Escape ile iptal. Pozisyon seçimi ve sıra düğmeleri de kullanılabilir.</p>}
    <div className="depth-board-scroll" ref={scrollArea}>
      <div className="depth-board" ref={board} tabIndex={-1} role="group" aria-label="Pozisyonlara göre oyuncu kartları" aria-describedby={editable ? 'depth-board-help' : undefined}
        onKeyDown={keyboard} onPointerMove={event => { if (gesture.current?.mode === 'pointer' && event.pointerId === gesture.current.pointerId) point(event.clientX, event.clientY); }}
        onPointerUp={event => { if (gesture.current?.mode === 'pointer' && event.pointerId === gesture.current.pointerId) { point(event.clientX, event.clientY); stop(true); } }}
        onPointerCancel={event => { if (gesture.current?.mode === 'pointer' && event.pointerId === gesture.current.pointerId) stop(); }}
        onLostPointerCapture={event => { if (gesture.current?.mode === 'pointer' && event.pointerId === gesture.current.pointerId) stop(); }}>
        {depthPositions.map(position => {
          const entries = visible.filter(card => card.positionCode === position);
          return <section className={`depth-board-column ${drag?.active && drag.positionCode === position ? 'drop-active' : ''}`} key={position} data-layout-position={position} aria-labelledby={`layout-${position}`}>
            <h3 id={`layout-${position}`} tabIndex={-1}>{position} <span className="count">{entries.length}</span></h3>
            <ol className="depth-card-list">{(showEmptyRanks && !drag?.active ? Array.from({ length: Math.max(5, ...entries.map(card => card.order)) }, (_, index) => entries.find(card => card.order === index + 1) || { empty: true, order: index + 1 }) : entries).map(card => card.empty ? <li key={`empty:${position}:${card.order}`} className="depth-empty-rank"><span>{depthRankLabel(card.order)}</span><span>—</span></li> : <li key={card.cardId} value={card.order} className={`depth-player-card ${draggingCard?.cardId === card.cardId ? 'is-dragged' : ''}`} data-layout-card={card.cardId}>
              <div className="depth-card-heading"><span className="depth-card-rank" title={`${card.order}. tercih`}>{depthRankLabel(card.order)}</span><strong><PlayerName playerId={card.playerId} name={card.playerName} seasonEndYear={seasonEndYear} /></strong>{editable && <button className="depth-drag-handle" ref={node => { if (node) handles.current.set(card.cardId, node); else handles.current.delete(card.cardId); }} aria-label={`${card.playerName}, ${position}, sıra ${card.order}: taşı`} aria-pressed={draggingCard?.cardId === card.cardId} disabled={Boolean(drag && drag.cardId !== card.cardId)} onPointerDown={event => startPointer(event, card)} onKeyDown={event => startKeyboard(event, card)}>↕</button>}</div>
              {editable && <div className="depth-card-controls">
                <label>Pozisyon<select value={position} disabled={Boolean(drag)} aria-label={`${card.playerName} kartının pozisyonu`} onChange={event => {
                  const target = event.target.value; const next = moveLayoutCard(cards, card.cardId, target, cards.filter(item => item.positionCode === target).length);
                  apply(next, `${card.playerName}, ${target} pozisyonuna taşındı.`, card.cardId, target);
                }}>{depthPositions.map(code => <option key={code}>{code}</option>)}</select></label>
                <div className="depth-card-actions"><button className="small-button" disabled={Boolean(drag) || entries.indexOf(card) === 0} aria-label={`${card.playerName} kartını yukarı taşı`} onClick={() => apply(moveLayoutCard(cards, card.cardId, position, entries.indexOf(card) - 1), `${card.playerName} yukarı taşındı.`, card.cardId, position)}>↑</button>
                  <button className="small-button" disabled={Boolean(drag) || entries.indexOf(card) === entries.length - 1} aria-label={`${card.playerName} kartını aşağı taşı`} onClick={() => apply(moveLayoutCard(cards, card.cardId, position, entries.indexOf(card) + 1), `${card.playerName} aşağı taşındı.`, card.cardId, position)}>↓</button>
                  <button className="small-button" disabled={Boolean(drag)} onClick={() => { const id = crypto.randomUUID(); apply(copyLayoutCard(cards, card.cardId, id), `${card.playerName} için ayrı bir kart kopyalandı.`, id, position); }}>Kopyala</button>
                  <button className="small-button" disabled={Boolean(drag)} aria-label={`${card.playerName} kartını sil`} onClick={() => { const next = deleteLayoutCard(cards, card.cardId); const neighbour = next.filter(item => item.positionCode === position)[Math.max(0, entries.indexOf(card) - 1)]; apply(next, `${card.playerName} kartı taslaktan silindi.`, neighbour?.cardId, position); }}>Sil</button></div>
              </div>}
            </li>)}</ol>
            {!entries.length && !showEmptyRanks && <p className="depth-empty-position">{editable ? 'Kartları buraya taşıyabilirsiniz.' : 'Bu pozisyonda oyuncu yok.'}</p>}
          </section>;
        })}
      </div>
    </div>
    {drag?.mode === 'pointer' && draggingCard && <div className="depth-drag-preview" style={{ left: drag.x + 14, top: drag.y + 14 }} aria-hidden="true">{draggingCard.playerName}</div>}
    <p className="depth-board-announcement" role="status" aria-live="polite">{announcement}</p>
  </>;
}
