import { useCallback, useEffect, useRef, useState } from 'react';
import { number } from '../format.js';
import useHalftimeRead from '../useHalftimeRead.js';
import NbaHalftimePanel, { NbaHalftimeStatus } from '../components/NbaHalftimePanel.jsx';
import BilyonerHalftimePanel from '../components/BilyonerHalftimePanel.jsx';
import BilyonerHalftimeControl, { BilyonerHalftimeJob, useBilyonerHalftimeControl } from '../components/BilyonerHalftimeControl.jsx';
import {
  halftimePrice, istanbulInputToUtc, istanbulInputValue, istanbulNight, istanbulTimestamp,
  manualOddsPayload, nbaHalftimeGameId, nbaTeams, nbaTrackingTime, savedHandicapRow, savedOddsDraft,
} from '../halftimeOdds.js';
import './halftimeOdds.css';

const markets = {
  totals: {
    title: 'Toplam Sayı Alt/Üst (Uzt. Dahil)',
    fields: [['line', 'Sayı çizgisi'], ['underOdds', 'Alt'], ['overOdds', 'Üst']],
  },
  handicaps: {
    title: 'Handikaplı Maç Sonucu (Uzt. Dahil)',
    fields: [['line', 'Handikap'], ['side', 'Handikap tarafı'], ['homeOdds', 'Ev sahibi oranı'], ['awayOdds', 'Deplasman oranı']],
  },
};

const numberSteps = {
  total: { step: 50, min: 1, first: 50, precision: 0 },
  handicap: { step: 50, min: 0, first: 50, precision: 0 },
  odds: { step: 1, min: 100, first: 100, precision: 2 },
};
const maxNumber = 99999;

function matchSideLabel(game, side) {
  return side === 'home' ? `Ev sahibi (${game.homeTeam})` : `Deplasman (${game.awayTeam})`;
}

function marketColumns(market, game) {
  const teams = { homeOdds: game.homeTeam, awayOdds: game.awayTeam };
  return markets[market].fields.map(([key, label]) => [key, teams[key] ? `${label} (${teams[key]})` : label]);
}

function NumberStepper({ label, value, kind, onChange }) {
  const { step, min, first, precision } = numberSteps[kind];
  const input = value.trim();
  const parsed = /^\d+(?:[.,]\d{0,2})?$/.test(input) ? Number(input.replace(',', '.')) : null;
  const cents = parsed == null ? null : Math.round(parsed * 100);
  const canIncrease = !input || (cents != null && cents < maxNumber);
  const canDecrease = cents != null && cents > min;
  function adjust(direction) {
    if (direction > 0 ? !canIncrease : !canDecrease) return;
    const next = cents == null ? first : Math.max(min, Math.min(maxNumber, cents + direction * step));
    const display = precision ? (next / 100).toFixed(precision) : String(next / 100);
    onChange(display.replace('.', ','));
  }
  return <div className="halftime-number">
    <input role="spinbutton" aria-label={label} aria-valuemin={min / 100} aria-valuemax={maxNumber / 100}
      aria-valuenow={parsed ?? undefined} inputMode="decimal" maxLength={6} value={value}
      placeholder={kind === 'odds' ? '—' : undefined} onChange={event => onChange(event.target.value)}
      onKeyDown={event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        adjust(event.key === 'ArrowUp' ? 1 : -1);
      }} />
    <div className="halftime-number-buttons">
      <button type="button" tabIndex={-1} disabled={!canIncrease} aria-label={`${label}, artır`} onClick={() => adjust(1)}>▴</button>
      <button type="button" tabIndex={-1} disabled={!canDecrease} aria-label={`${label}, azalt`} onClick={() => adjust(-1)}>▾</button>
    </div>
  </div>;
}

function blankRow(market, id) {
  return { id, ...Object.fromEntries(markets[market].fields.map(([field]) => [field, ''])) };
}

function freshDraft() {
  return {
    observedAt: istanbulInputValue(), totals: [blankRow('totals', 1)],
    handicaps: [blankRow('handicaps', 2)], submissionId: null, dirty: false,
  };
}

const emptyGameFields = { game: '', awayTeam: '', homeTeam: '', start: '' };

function GameForm({ api, connected, game, onSaved, onCancel, onBusyChange, hasDraft }) {
  const originalStart = game ? istanbulInputValue(game.scheduledStartAtUtc) : '';
  const [fields, setFields] = useState(() => game ? {
    game: game.nbaGameId, awayTeam: game.awayTeam, homeTeam: game.homeTeam, start: originalStart,
  } : emptyGameFields);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const choices = [...new Set([...nbaTeams, ...[game?.awayTeam, game?.homeTeam].filter(Boolean)])];
  function field(key, value) {
    setFields(current => ({ ...current, [key]: value }));
    setError('');
  }
  async function save(event) {
    event.preventDefault();
    if (saving || !connected) return;
    const nbaGameId = nbaHalftimeGameId(fields.game);
    const scheduledStartAtUtc = game && fields.start === originalStart
      ? game.scheduledStartAtUtc : istanbulInputToUtc(fields.start);
    const { homeTeam, awayTeam } = fields;
    if (!nbaGameId) { setError('NBA.com maç bağlantısı veya 10 haneli maç kimliği girin.'); return; }
    if (!homeTeam || !awayTeam || homeTeam === awayTeam) {
      setError('Ev sahibi ve deplasman için farklı takımlar seçin.'); return;
    }
    if (!scheduledStartAtUtc) { setError('Geçerli bir başlangıç tarihi ve saati girin.'); return; }
    setSaving(true);
    onBusyChange(true);
    setError('');
    try {
      const details = { homeTeam, awayTeam, scheduledStartAtUtc };
      const result = game
        ? await api.updateHalftimeGame(game.nbaGameId, { nbaGameId, ...details })
        : await api.registerHalftimeGame(nbaGameId, details);
      if (!game) setFields(emptyGameFields);
      onSaved(result);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
      onBusyChange(false);
    }
  }
  return <form onSubmit={save} aria-label={game ? 'Maçı düzenle' : 'Maç ekleme'}>
    <fieldset className="form-grid" disabled={saving}>
      <label className="field">NBA.com bağlantısı veya maç kimliği
        <input required autoFocus={Boolean(game)} value={fields.game}
          onChange={event => field('game', event.target.value)} placeholder="0022600189" />
      </label>
      {[
        ['awayTeam', 'Deplasman', fields.homeTeam],
        ['homeTeam', 'Ev sahibi', fields.awayTeam],
      ].map(([key, label, otherTeam]) => <label className="field" key={key}>{label}
        <select required value={fields[key]} onChange={event => field(key, event.target.value)}>
          <option value="">Takım seçin</option>
          {choices.map(team => <option key={team} value={team} disabled={team === otherTeam}>{team}</option>)}
        </select>
      </label>)}
      <label className="field">Planlanan başlangıç (TSİ)
        <input required type="datetime-local" value={fields.start} onChange={event => field('start', event.target.value)} />
      </label>
    </fieldset>
    {game?.oddsObservationCount > 0 && <p className="form-help">Bu maçın {game.oddsObservationCount} kayıtlı oran gözlemi korunur. Takımlar değişirse kayıtlı oranların taraflarını kontrol edin.</p>}
    {hasDraft && <p className="form-help">Maç kimliği veya takımlar değişirse bu maça ait açık oran taslağı temizlenir.</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
    <div className="form-actions">
      <button className="secondary-button" disabled={!connected || saving}>
        {game ? (saving ? 'Güncelleniyor…' : 'Maçı güncelle') : (saving ? 'Ekleniyor…' : 'Maçı ekle')}
      </button>
      {game && <button type="button" className="secondary-button" disabled={saving} onClick={onCancel}>Vazgeç</button>}
    </div>
  </form>;
}

function MarketFields({ market, rows, game, change, add, remove }) {
  const { title } = markets[market];
  const fields = marketColumns(market, game);
  return <fieldset className="halftime-market">
    <legend>{title}</legend>
    <div className="table-scroll">
      <table className="halftime-fields" aria-label={title}>
        <thead><tr>{fields.map(([key, label]) => <th scope="col" key={key}>{label}</th>)}<th scope="col">İşlem</th></tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id}>
          {fields.map(([field, label]) => {
            const inputLabel = `${title}, ${index + 1}. satır, ${label}`;
            return <td key={field}>{field === 'side'
              ? <select aria-label={inputLabel} value={row[field]} onChange={event => change(row.id, field, event.target.value)}>
                <option value="">Seçin</option>
                <option value="home">{matchSideLabel(game, 'home')}</option>
                <option value="away">{matchSideLabel(game, 'away')}</option>
              </select>
              : <NumberStepper label={inputLabel} value={row[field]}
                kind={field === 'line' ? (market === 'totals' ? 'total' : 'handicap') : 'odds'}
                onChange={value => change(row.id, field, value)} />}
            </td>;
          })}
          <td><button type="button" className="small-button" aria-label={`${title}, ${index + 1}. satırı sil`}
            onClick={() => remove(row.id)}>Sil</button></td>
        </tr>)}</tbody>
      </table>
    </div>
    <button type="button" className="small-button halftime-add-row" aria-label={`${title} satırı ekle`}
      disabled={rows.length >= 50} onClick={add}>+ Satır ekle</button>
  </fieldset>;
}

function SavedOdds({ observations, game, disabled, onEdit, onDelete }) {
  return <div className="halftime-observations">{observations.map(entry =>
    <details key={entry.submissionId} className="halftime-observation">
      <summary>{istanbulTimestamp(entry.observedAtUtc)} TSİ · Bilyoner · Manuel</summary>
      <p className="muted small">Kayıt saati {istanbulTimestamp(entry.recordedAtUtc)} TSİ</p>
      {Object.entries(markets).map(([market, { title }]) => {
        if (!entry[market]?.length) return null;
        const fields = marketColumns(market, game);
        return <div key={market}>
          <h4>{title}</h4>
          <div className="table-scroll"><table aria-label={title}>
            <thead><tr>{fields.map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr></thead>
            <tbody>{entry[market].map(row => {
              const values = market === 'handicaps' ? savedHandicapRow(row, entry.team1IsHome) : row;
              return <tr key={`${row.line}-${row.side ?? ''}`}>
                {fields.map(([field]) => <td key={field}>{field === 'line' ? number(values.line)
                  : field === 'side' ? (values.side ? matchSideLabel(game, values.side) : '—')
                    : halftimePrice(values[field])}</td>)}
              </tr>;
            })}</tbody>
          </table></div>
        </div>;
      })}
      <div className="halftime-actions halftime-observation-actions">
        <button type="button" className="small-button" aria-label="Oran kaydını düzenle"
          disabled={disabled} onClick={() => onEdit(entry)}>Düzenle</button>
        <button type="button" className="small-button" aria-label="Oran kaydını sil"
          disabled={disabled} onClick={() => onDelete(entry)}>Sil</button>
      </div>
    </details>)}</div>;
}

function OddsEditor({ api, connected, game, draftCache, onSaved, locked }) {
  const id = game.nbaGameId;
  const [newDraft, setNewDraft] = useState(() => draftCache.get(id) ?? freshDraft());
  const [editDraft, setEditDraft] = useState(null);
  const draft = editDraft ?? newDraft;
  const editedSubmissionId = editDraft?.submissionId;
  const draftKey = editedSubmissionId ? `${id}/${editedSubmissionId}` : id;
  const setDraft = editedSubmissionId ? setEditDraft : setNewDraft;
  const editHeading = useRef(null);
  const nextRow = useRef(Math.max(0, ...draft.totals.map(row => row.id), ...draft.handicaps.map(row => row.id)));
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState('');
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setHistoryError('');
    api.halftimeOdds(id, controller.signal).then(items => {
      if (!controller.signal.aborted) setHistory(items);
    }).catch(failure => {
      if (!controller.signal.aborted) setHistoryError(failure.message);
    });
    return () => controller.abort();
  }, [api, connected, id, revision]);
  useEffect(() => {
    if (editedSubmissionId) editHeading.current?.focus();
  }, [editedSubmissionId]);
  function update(patch) {
    const updated = { ...draft, ...patch, submissionId: editedSubmissionId ?? null, dirty: true };
    draftCache.set(draftKey, updated);
    setDraft(updated);
    setError('');
    setNotice('');
  }
  function startEdit(entry) {
    const saved = draftCache.get(`${id}/${entry.submissionId}`) ?? savedOddsDraft(entry);
    nextRow.current = Math.max(nextRow.current, ...saved.totals.map(row => row.id), ...saved.handicaps.map(row => row.id));
    setEditDraft(saved);
    setError('');
    setNotice('');
  }
  function cancelEdit() {
    if (draftCache.get(draftKey) === editDraft) draftCache.delete(draftKey);
    setEditDraft(null);
    setError('');
  }
  async function save(event) {
    event.preventDefault();
    if (saving || deleting || locked || !connected) return;
    let payload;
    try { payload = manualOddsPayload(draft); }
    catch (failure) { setError(failure.message); return; }
    const submitted = { ...draft, submissionId: draft.submissionId ?? crypto.randomUUID() };
    draftCache.set(draftKey, submitted);
    setDraft(submitted);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const body = { ...payload, submissionId: submitted.submissionId };
      if (editedSubmissionId)
        await api.updateHalftimeOdds(id, editedSubmissionId, submitted.expectedRecordedAtUtc, body);
      else
        await api.saveHalftimeOdds(id, body);
      if (draftCache.get(draftKey) === submitted) draftCache.delete(draftKey);
      setDraft(current => current === submitted ? (editedSubmissionId ? null : freshDraft()) : current);
      setNotice(editedSubmissionId ? 'Oran kaydı güncellendi.' : 'Oranlar kaydedildi.');
      setRevision(current => current + 1);
      onSaved();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }
  async function deleteObservation(entry) {
    if (!window.confirm(`${istanbulTimestamp(entry.observedAtUtc)} TSİ’de görülen oran kaydı silinsin mi?`)) return;
    const key = `${id}/${entry.submissionId}`;
    const cached = draftCache.get(key);
    setDeleting(true);
    setDeleteError('');
    setNotice('');
    try {
      await api.deleteHalftimeOdds(id, entry.submissionId, entry.recordedAtUtc);
      if (draftCache.get(key) === cached) draftCache.delete(key);
      setNotice('Oran kaydı silindi.');
      setRevision(current => current + 1);
      onSaved();
    } catch (failure) {
      setDeleteError(failure.message);
      if (failure.status === 409 || failure.status === 404) setRevision(current => current + 1);
    } finally {
      setDeleting(false);
    }
  }
  return <section className="panel" aria-labelledby="halftime-editor-title">
    <div className="section-heading">
      <div><h2 id="halftime-editor-title">{game.awayTeam} – {game.homeTeam}</h2>
        <p className="muted small">Devre skoru {halftimeScore(game)} · {game.nbaGameId}</p>
      </div>
      <span className="badge neutral">Bilyoner · Manuel</span>
    </div>
    <NbaHalftimePanel api={api} connected={connected} game={game} />
    <BilyonerHalftimePanel api={api} connected={connected} game={game} />
    {editedSubmissionId && <h3 tabIndex={-1} ref={editHeading}>Oran kaydını düzenle</h3>}
    <form onSubmit={save} aria-label={editedSubmissionId ? 'Oran kaydını düzenle' : 'Yeni oran girişi'}>
      <fieldset disabled={saving || deleting || locked}>
        <div className="halftime-entry-meta">
          <label className="field">Oranı gördüğünüz tarih ve saat (TSİ)
            <input type="datetime-local" required value={draft.observedAt}
              onChange={event => update({ observedAt: event.target.value })} />
          </label>
          <button type="button" className="small-button" onClick={() => update({ observedAt: istanbulInputValue() })}>Şimdi</button>
        </div>
        <p className="form-help">Sonradan giriyorsanız oranı ilk gördüğünüz saati seçin. Görünmeyen oranları boş bırakın.</p>
        {Object.keys(markets).map(market =>
          <MarketFields key={market} market={market} rows={draft[market]} game={game}
            change={(rowId, field, value) => update({ [market]: draft[market].map(row => row.id === rowId ? { ...row, [field]: value } : row) })}
            add={() => update({ [market]: [...draft[market], blankRow(market, ++nextRow.current)] })}
            remove={rowId => update({ [market]: draft[market].filter(row => row.id !== rowId) })} />)}
      </fieldset>
      {error && <p className="notice danger" role="alert">{error}</p>}
      {notice && <p className="halftime-saved" role="status">{notice}</p>}
      <div className="form-actions">
        <button className="primary-button" disabled={!connected || saving || deleting || locked}>
          {saving ? 'Kaydediliyor…' : editedSubmissionId ? 'Değişiklikleri kaydet' : 'Oranları kaydet'}
        </button>
        {editedSubmissionId && <button type="button" className="secondary-button" disabled={saving || locked}
          onClick={cancelEdit}>Vazgeç</button>}
      </div>
    </form>
    <div className="halftime-history">
      <div className="section-heading"><h3>Kayıtlı oranlar</h3>
        <button type="button" className="text-button" disabled={!connected} onClick={() => setRevision(current => current + 1)}>Kayıtları yenile</button>
      </div>
      {historyError && <p className="notice danger" role="alert">{historyError}</p>}
      {deleteError && <p className="notice danger" role="alert">{deleteError}</p>}
      {connected && !historyError && history === null && <p className="empty" role="status">Kayıtlar yükleniyor…</p>}
      {history?.length === 0 && <p className="empty">Bu maç için henüz oran girilmedi.</p>}
      {history?.length > 0 && <SavedOdds observations={history} game={game}
        disabled={!connected || saving || deleting || locked || Boolean(editedSubmissionId)}
        onEdit={startEdit} onDelete={deleteObservation} />}
    </div>
  </section>;
}

function halftimeScore(game) {
  return game.halftimeAwayScore == null || game.halftimeHomeScore == null
    ? '—' : `${game.halftimeAwayScore} – ${game.halftimeHomeScore}`;
}

function gameDrafts(cache, nbaGameId) {
  return [...cache].filter(([key]) => key === nbaGameId || key.startsWith(`${nbaGameId}/`));
}

function discardGameDrafts(cache, drafts) {
  for (const [key, draft] of drafts) {
    if (cache.get(key) === draft) cache.delete(key);
  }
}

export default function HalftimeOddsPage({ api, connected, query, onQueryChange, draftCache }) {
  const [initialNight] = useState(() => istanbulNight());
  const night = query.night || initialNight;
  const [revision, setRevision] = useState(0);
  const [editorRevision, setEditorRevision] = useState(0);
  const [editingGame, setEditingGame] = useState(null);
  const [savingGame, setSavingGame] = useState(false);
  const [deletingGame, setDeletingGame] = useState(false);
  const [gameError, setGameError] = useState('');
  const [gameNotice, setGameNotice] = useState('');
  const visibleSelection = useRef(null);
  const refresh = () => setRevision(current => current + 1);
  useEffect(() => {
    visibleSelection.current = { night, nbaGameId: query.nbaGameId };
    return () => { visibleSelection.current = null; };
  }, [night, query.nbaGameId]);
  const loadGames = useCallback(signal => api.halftimeGames(night, signal), [api, night]);
  const result = useHalftimeRead(loadGames, connected, revision);
  const games = result?.data;
  const bilyoner = useBilyonerHalftimeControl(api, connected, night, revision);
  const bilyonerJobs = new Map((bilyoner.control?.jobs ?? []).map(job => [job.nbaGameId, job]));
  const selected = games?.find(game => game.nbaGameId === query.nbaGameId);
  const gameActionsLocked = Boolean(editingGame || savingGame || deletingGame);
  function openGameEdit(game) {
    setGameError('');
    setGameNotice('');
    setEditingGame({ game, drafts: gameDrafts(draftCache, game.nbaGameId) });
  }
  function gameSaved(game) {
    if (editingGame) {
      const previous = editingGame.game;
      if (previous.nbaGameId !== game.nbaGameId || previous.homeTeam !== game.homeTeam || previous.awayTeam !== game.awayTeam) {
        discardGameDrafts(draftCache, editingGame.drafts);
        if (previous.nbaGameId === game.nbaGameId && visibleSelection.current?.nbaGameId === game.nbaGameId)
          setEditorRevision(current => current + 1);
      }
      setEditingGame(null);
    }
    setGameNotice(editingGame ? 'Maç güncellendi.' : 'Maç eklendi.');
    if (visibleSelection.current?.night === night && visibleSelection.current.nbaGameId === query.nbaGameId)
      onQueryChange({ night: istanbulNight(game.scheduledStartAtUtc), nbaGameId: game.nbaGameId });
    refresh();
  }
  async function deleteGame(game) {
    const { nbaGameId, awayTeam, homeTeam, oddsObservationCount } = game;
    if (!window.confirm(`${awayTeam} – ${homeTeam} maçı silinsin mi? Bu işlem maçın ${oddsObservationCount} manuel oran kaydını da siler.`))
      return;
    const drafts = gameDrafts(draftCache, nbaGameId);
    setDeletingGame(true);
    setGameError('');
    setGameNotice('');
    try {
      await api.deleteHalftimeGame(nbaGameId, oddsObservationCount);
      discardGameDrafts(draftCache, drafts);
      if (visibleSelection.current?.nbaGameId === nbaGameId) onQueryChange({ nbaGameId: null });
      setGameNotice('Maç silindi.');
      refresh();
    } catch (failure) {
      setGameError(failure.message);
      if (failure.status === 409 || failure.status === 404) refresh();
    } finally {
      setDeletingGame(false);
    }
  }
  return <>
    <section className="panel" aria-labelledby="halftime-title" aria-busy={connected && !result}>
      <div className="section-heading"><div>
        <h2 id="halftime-title">Devre Arası Oranları</h2>
        <p className="muted small">Gece, seçilen gün 12.00 ile ertesi gün 12.00 arasını kapsar (TSİ).</p>
      </div><button type="button" className="text-button" disabled={!connected || gameActionsLocked} onClick={refresh}>Maçları yenile</button></div>
      <BilyonerHalftimeControl model={bilyoner} connected={connected} />
      <label className="field halftime-night">Gece başlangıcı (TSİ)
        <input type="date" disabled={gameActionsLocked} value={night}
          onChange={event => {
            setGameError('');
            setGameNotice('');
            onQueryChange({ night: event.target.value, nbaGameId: null });
          }} />
      </label>
      {connected && !result && <p className="empty" role="status">Maçlar yükleniyor…</p>}
      {result?.error && <p className="notice danger" role="alert">{result.error}</p>}
      {gameError && <p className="notice danger" role="alert">{gameError}</p>}
      {gameNotice && <p className="halftime-saved" role="status">{gameNotice}</p>}
      {games?.length === 0 && <p className="empty">Bu gece için maç kaydı bulunmuyor.</p>}
      {games?.length > 0 && <div className="table-scroll">
        <table className="games-table" aria-label="Devre arası maçları">
          <thead><tr><th scope="col">Başlangıç (TSİ)</th><th scope="col">Deplasman</th><th scope="col">Ev sahibi</th>
            <th scope="col">Devre skoru</th><th scope="col">NBA ilk yarı</th><th scope="col">Manuel oran</th><th scope="col">Otomatik oran</th><th scope="col">İşlem</th></tr></thead>
          <tbody>{games.map(game => <tr key={game.nbaGameId} className={selected === game ? 'selected-row' : undefined}>
            <td>{istanbulTimestamp(game.scheduledStartAtUtc)}</td><td>{game.awayTeam}</td><td>{game.homeTeam}</td>
            <td>{halftimeScore(game)}</td><td><NbaHalftimeStatus status={game.nbaTrackingStatus} hasObservation={game.hasNbaObservation} />
              {game.nbaLastCheckedAtUtc && <time className="halftime-last-check muted" title="Son kontrol" dateTime={game.nbaLastCheckedAtUtc}>
                {nbaTrackingTime(game.nbaLastCheckedAtUtc)} TSİ
              </time>}
            </td><td>{game.oddsObservationCount}</td><td>
              {game.bilyonerBrowserCaptureCount ?? 0}
              {(bilyonerJobs.has(game.nbaGameId) || (bilyoner.control?.configured && bilyoner.enabled))
                && <BilyonerHalftimeJob job={bilyonerJobs.get(game.nbaGameId)} />}
            </td>
            <td><div className="halftime-actions halftime-game-actions">
              <button type="button" className="small-button" aria-pressed={selected === game} disabled={gameActionsLocked}
                aria-label={`${game.awayTeam} – ${game.homeTeam} oranlarını aç`}
                onClick={() => onQueryChange({ night, nbaGameId: game.nbaGameId })}>Oran gir</button>
              {!game.hasNbaObservation && !game.bilyonerBrowserCaptureCount && <>
                <button type="button" className="small-button" disabled={!connected || gameActionsLocked}
                  aria-label={`${game.awayTeam} – ${game.homeTeam} maçını düzenle`} onClick={() => openGameEdit(game)}>Düzenle</button>
                <button type="button" className="small-button" disabled={!connected || gameActionsLocked}
                  aria-label={`${game.awayTeam} – ${game.homeTeam} maçını sil`} onClick={() => deleteGame(game)}>Sil</button>
              </>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {editingGame
        ? <div className="halftime-register">
          <h3>Maçı düzenle</h3>
          <GameForm key={editingGame.game.nbaGameId} api={api} connected={connected} game={editingGame.game}
            hasDraft={editingGame.drafts.some(([, draft]) => draft.dirty)}
            onSaved={gameSaved} onCancel={() => setEditingGame(null)} onBusyChange={setSavingGame} />
        </div>
        : <details className="halftime-register" open={games?.length === 0 || undefined}>
          <summary>Listede olmayan maçı ekle</summary>
          <GameForm api={api} connected={connected && !deletingGame} onSaved={gameSaved} onBusyChange={setSavingGame} />
        </details>}
    </section>
    {selected && <OddsEditor key={`${selected.nbaGameId}/${editorRevision}`}
      api={api} connected={connected} game={selected} draftCache={draftCache} onSaved={refresh} locked={gameActionsLocked} />}
  </>;
}
