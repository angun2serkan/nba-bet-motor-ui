import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { date, integer, season } from '../format.js';
import Pagination from './Pagination.jsx';
import SecondHalfActiveRun, { RunStatus } from './SecondHalfActiveRun.jsx';

const openingDay = '2023-10-24';
const openingWeekEnd = '2023-10-30';
const archiveMode = 'historical_reconstruction';
const pendingRunKey = 'nba-second-half-pending-run';
const noGames = [];
const runsApiMissing = 'Koşu API’si bulunamadı. Backend’i güncel sürümle yeniden başlatıp bağlantıyı yenileyin.';

function readPendingRun() {
  try { return JSON.parse(sessionStorage.getItem(pendingRunKey)); } catch { return null; }
}

function savePendingRun(value) {
  try {
    if (value) sessionStorage.setItem(pendingRunKey, JSON.stringify(value));
    else sessionStorage.removeItem(pendingRunKey);
  } catch { /* In-memory retry remains available. */ }
}

function runMatchName(game) {
  return `${game.awayTeam || 'Deplasman'} – ${game.homeTeam || 'Ev sahibi'}`;
}

function RunForm({ report, connected, games, initialGame, reportRun, onStarted }) {
  const [scope, setScope] = useState('single');
  const [singleDate, setSingleDate] = useState(initialGame?.gameDate ?? openingDay);
  const [gameId, setGameId] = useState(initialGame?.gameId ?? 1231);
  const [fromDate, setFromDate] = useState(openingDay);
  const [toDate, setToDate] = useState(openingWeekEnd);
  const [mode, setMode] = useState(archiveMode);
  const [weight, setWeight] = useState('50');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);
  const idempotency = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  const days = useMemo(() => [...new Set(games.map(game => game.gameDate))].sort(), [games]);
  const dayGames = useMemo(() => games.filter(game => game.gameDate === singleDate), [games, singleDate]);
  const selectedGame = dayGames.find(game => game.gameId === gameId) ?? dayGames[0];
  const start = scope === 'single' ? singleDate : scope === 'week' ? openingDay : fromDate;
  const end = scope === 'single' ? singleDate : scope === 'week' ? openingWeekEnd : toDate;
  const selection = games.filter(game => game.gameDate >= start && game.gameDate <= end
    && (scope !== 'single' || game.gameId === selectedGame?.gameId));
  const verified = selection.filter(game => game.verifiedReplayReady).length;
  const missingDevre = selection.some(game => game.reasonCodes.includes('missing_native_halftime_evidence'));
  const missingRoster = selection.some(game => game.reasonCodes.includes('missing_pregame_roster_evidence'));
  const validDates = Boolean(start && end && start <= end && start >= days[0] && end <= days.at(-1));
  const weightValid = weight !== '' && Number.isFinite(Number(weight)) && Number(weight) >= 0 && Number(weight) <= 100;
  const canStart = connected && report && validDates && selection.length > 0 && weightValid && mode === archiveMode;

  async function startRun(event) {
    event.preventDefault();
    if (!canStart || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSubmitting(true);
    setError('');
    const body = {
      seasonEndYear: report.seasonEndYear, datasetId: report.datasetId, expectedManifestHash: report.manifestHash,
      fromDate: start, toDate: end, gameId: scope === 'single' ? selectedGame.gameId : null,
      b2FirstHalfWeight: Number(weight) / 100, mode,
    };
    const signature = JSON.stringify(body);
    try {
      const pending = idempotency.current ?? readPendingRun();
      if (pending?.signature === signature && typeof pending.key === 'string') {
        idempotency.current = pending;
      } else {
        const key = globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
          byte => byte.toString(16).padStart(2, '0')).join('');
        idempotency.current = { signature, key: `ui-${key}` };
      }
      savePendingRun(idempotency.current);
      const run = await reportRun(body, idempotency.current.key, controller.signal);
      if (controller.signal.aborted) return;
      if (!run?.runId) throw new Error('Backend koşu kimliği döndürmedi.');
      idempotency.current = null;
      savePendingRun(null);
      onStarted(run.runId, scope === 'single' ? selectedGame.gameId : null);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSubmitting(false);
    }
  }

  return <form onSubmit={startRun} className="minutes-run-form" aria-label="Referans koşusu ayarları">
    <div className="review-filters">
      <label>Sezon<select disabled={!report || submitting}>
        <option value={report?.seasonEndYear ?? ''}>{report ? season(report.seasonEndYear) : 'Ön kontrol bekleniyor'}</option>
      </select></label>
      <label>Yayımlanmış kart seti<select disabled={!report || submitting}>
        <option value={report?.datasetId ?? ''}>{report ? `Veri seti #${report.datasetId}` : 'Ön kontrol bekleniyor'}</option>
      </select></label>
      <label>Koşu kapsamı<select value={scope} disabled={submitting} onChange={event => setScope(event.target.value)}>
        <option value="single">Tek maç</option><option value="week">Açılış haftası</option><option value="range">Özel tarih aralığı</option>
      </select></label>
      {scope === 'single' && <>
        <label>NBA maç günü<select value={singleDate} disabled={submitting || days.length === 0} onChange={event => {
          setSingleDate(event.target.value);
          setGameId(null);
        }}>
          {days.map(day => <option key={day} value={day}>{date(day)}</option>)}
        </select></label>
        <label>Maç<select value={selectedGame?.gameId ?? ''} disabled={submitting || dayGames.length === 0}
          onChange={event => setGameId(Number(event.target.value))}>
          {dayGames.map(game => <option key={game.gameId} value={game.gameId}>{runMatchName(game)} · #{game.gameId}</option>)}
        </select></label>
      </>}
      {scope === 'range' && <>
        <label>Başlangıç<input type="date" min={days[0]} max={days.at(-1)} value={fromDate} required disabled={submitting}
          onChange={event => setFromDate(event.target.value)} /></label>
        <label>Bitiş<input type="date" min={days[0]} max={days.at(-1)} value={toDate} required disabled={submitting}
          onChange={event => setToDate(event.target.value)} /></label>
      </>}
      <label>Replay modu<select value={mode} disabled={submitting} onChange={event => setMode(event.target.value)}>
        <option value={archiveMode}>Arşivden yeniden kur</option><option value="verified">Zamanı doğrulanmış</option>
      </select></label>
      <label>B2 ilk yarı ağırlığı (%)<input type="number" min="0" max="100" step="any" required value={weight}
        disabled={submitting} onChange={event => setWeight(event.target.value)} /></label>
    </div>
    {report && validDates && <p className="muted small">{date(start)}{start !== end && ` – ${date(end)}`} · {integer(selection.length)} maç · B0, B1 ve B2</p>}
    {report && !validDates && <p className="notice warning">Başlangıç ve bitişi pilot sezonun maç günleri içinde seçin.</p>}
    {report && validDates && selection.length === 0 && <p className="notice warning">Seçilen aralıkta maç bulunamadı.</p>}
    {mode !== archiveMode && <p className="notice warning" role="status">{integer(verified)} / {integer(selection.length)} maç için devre anındaki veri erişimi doğrulandı.
      {missingDevre && ' Devre anına ait box-score kaydı eksik.'}{missingRoster && ' Zaman damgalı aktif kadro kaydı eksik.'}
      {' Bu pilotta koşu başlatmak için Arşivden yeniden kur modunu seçin.'}</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
    <button className="primary-button" type="submit" disabled={!canStart || submitting}>
      {submitting ? 'Koşu açılıyor…' : 'Koşuyu başlat'}
    </button>
  </form>;
}

function RunHistory({ api, connected, refresh, runId, onChoose }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setError('');
    api.secondHalfMinutesRuns({ page, pageSize }, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(value?.items)) throw new Error('Koşu geçmişi okunamadı.');
      setData(value);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.status === 404 ? runsApiMissing : failure.message);
    });
    return () => controller.abort();
  }, [api, connected, page, pageSize, refresh, revision]);

  return <section className="minutes-run-history" aria-labelledby="minutes-run-history-title">
    <div className="section-heading"><h3 id="minutes-run-history-title">Koşu geçmişi</h3>
      <button type="button" className="text-button" disabled={!connected} onClick={() => setRevision(value => value + 1)}>Geçmişi yenile</button>
    </div>
    {error && <p className="notice danger" role="alert">{error}</p>}
    {!data && !error && <p className="muted small" role="status">{connected ? 'Koşu geçmişi yükleniyor…' : 'Koşuları okumak için backend bağlantısı gerekiyor.'}</p>}
    {data?.items.length === 0 && <p className="muted small">Henüz kayıtlı koşu yok.</p>}
    {data?.items.length > 0 && <div className="table-scroll"><table aria-label="Kayıtlı referans koşuları" className="minutes-run-table">
      <thead><tr><th scope="col">Koşu</th><th scope="col">Maç aralığı</th><th scope="col">Durum</th>
        <th scope="col">İşlenen maç</th><th scope="col">Ayrıntı</th></tr></thead>
      <tbody>{data.items.map(run => <tr key={run.runId}>
        <th scope="row">{run.runId.slice(0, 8)}{run.definition.selectedGameId && ` · Maç #${run.definition.selectedGameId}`}</th>
        <td>{date(run.fromDate)}{run.fromDate !== run.toDate && ` – ${date(run.toDate)}`}</td>
        <td><RunStatus value={run.status} /></td><td>{integer(run.processedGames)} / {integer(run.totalGames)}</td>
        <td><button className="small-button" type="button" aria-label={`${run.runId.slice(0, 8)} koşusunu göster`}
          disabled={runId === run.runId} onClick={() => onChoose(run.runId, run.definition.selectedGameId)}>
          {runId === run.runId ? 'Açık' : 'Koşuyu göster'}</button></td>
      </tr>)}</tbody>
    </table></div>}
    {data?.total > 25 && <Pagination data={data} loading={!connected}
      onPage={setPage} onPageSize={size => { setPageSize(size); setPage(1); }} />}
  </section>;
}

export default function SecondHalfRunPanel({ api, connected, query, onQueryChange, report, gameSelection, headingRef, onPreflight, onReferenceReport }) {
  const [historyRevision, setHistoryRevision] = useState(0);
  const activeHeading = useRef(null);
  const shouldFocus = useRef(false);
  const refreshHistory = useCallback(() => setHistoryRevision(value => value + 1), []);
  const choose = (runId, runGameId = null) => {
    shouldFocus.current = true;
    onQueryChange({ runId, runGameId, runGamePage: 1 });
  };
  useEffect(() => {
    if (shouldFocus.current) activeHeading.current?.focus();
    shouldFocus.current = false;
  }, [query.runId]);
  const names = useMemo(() => new Map(report?.games.map(game => [game.gameId, runMatchName(game)])), [report]);
  return <section className="panel minutes-run-panel" aria-labelledby="minutes-run-title">
    <div className="section-heading"><div>
      <h2 id="minutes-run-title" ref={headingRef} tabIndex={-1}>Referans koşuları</h2>
      <p className="muted small">Devre verisinden B0, B1 ve B2 tahminlerini üretin ve gerçekleşen ikinci yarı süreleriyle karşılaştırın.</p>
    </div><div className="minutes-run-actions">
      <button type="button" className="secondary-button" onClick={onReferenceReport}>Referans raporunu aç</button>
      <button type="button" className="secondary-button" onClick={onPreflight}>Veri ön kontrolünü aç</button>
    </div></div>
    <RunForm key={gameSelection?.revision ?? 'default'} report={report} connected={connected}
      games={report?.games ?? noGames} initialGame={gameSelection?.game}
      reportRun={(body, idempotencyKey, signal) => api.startSecondHalfMinutesRun({ ...body, idempotencyKey }, signal)}
      onStarted={(id, gameId) => { refreshHistory(); choose(id, gameId); }} />
    {query.runId && <SecondHalfActiveRun key={query.runId} api={api} connected={connected} query={query} names={names}
      onQueryChange={onQueryChange} onChanged={refreshHistory} headingRef={activeHeading} />}
    <RunHistory api={api} connected={connected} refresh={historyRevision} runId={query.runId} onChoose={choose} />
  </section>;
}
