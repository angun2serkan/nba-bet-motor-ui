import { useCallback, useEffect, useRef, useState } from 'react';
import { createApi } from './api.js';
import { date, scrapeRequest, season } from './format.js';
import ScrapeForm from './components/ScrapeForm.jsx';
import RunStatus from './components/RunStatus.jsx';
import RunGames from './components/RunGames.jsx';
import GameDetails from './components/GameDetails.jsx';
import DataReviews from './components/DataReviews.jsx';
import DepthCharts from './components/DepthCharts.jsx';
import useActiveJob from './useActiveJob.js';
import { jobTypeLabel } from './depthCharts.js';

const api = createApi(import.meta.env.VITE_API_BASE_URL || '');
const defaults = { seasonEndYear: 2026, mode: 'daily', fromDate: '2025-10-21', toDate: '2025-10-21' };
const readSaved = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Optional persistence. */ } };
function initialSelection() {
  const saved = readSaved('nba-selection');
  try { scrapeRequest(saved); return saved; } catch { return defaults; }
}

export default function App() {
  const [page, setPage] = useState('scraping');
  const [reviewId, setReviewId] = useState(null);
  const [openDepthRun, setOpenDepthRun] = useState(null);
  const [selection, setSelection] = useState(initialSelection);
  const selectionRef = useRef(selection);
  const [connection, setConnection] = useState('checking');
  const [runId, setRunId] = useState(null);
  const [recentRuns, setRecentRuns] = useState([]);
  const [listMode, setListMode] = useState('run');
  const listModeRef = useRef('run');
  const [runSelectedGame, setRunSelectedGame] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const [run, setRun] = useState(null);
  const [sources, setSources] = useState([]);
  const [runError, setRunError] = useState('');
  const [actionError, setActionError] = useState('');
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [games, setGames] = useState([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState('');
  const [browseQuery, setBrowseQuery] = useState(null);
  const [gameId, setGameId] = useState(null);
  const gameIdRef = useRef(null);
  const [scopeNo, setScopeNo] = useState(0);
  const [detail, setDetail] = useState(null);
  const [scopes, setScopes] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [revision, setRevision] = useState(0);
  const gamesRequest = useRef(null);
  const runQuery = useRef(null);
  const lastImported = useRef(-1);
  const activeJob = useActiveJob(api, connection === 'connected');

  const selectGame = useCallback(id => {
    if (id !== gameIdRef.current) {
      gameIdRef.current = id;
      setGameId(id); setScopeNo(0); setScopes([]); setDetail(null);
    }
  }, []);

  const loadGames = useCallback(async (query, reset = false) => {
    gamesRequest.current?.abort();
    const controller = new AbortController();
    gamesRequest.current = controller;
    if (reset) { setGames([]); selectGame(null); }
    setGamesLoading(true); setGamesError('');
    try {
      const rows = await api.games(query, controller.signal);
      if (controller.signal.aborted) return;
      setGames(rows); setBrowseQuery(query);
      selectGame(rows.some(row => row.gameId === gameIdRef.current) ? gameIdRef.current : rows[0]?.gameId ?? null);
      setRevision(value => value + 1);
    } catch (error) {
      if (error.name !== 'AbortError') setGamesError(error.message);
    } finally {
      if (gamesRequest.current === controller) setGamesLoading(false);
    }
  }, [selectGame]);

  const connect = useCallback(async signal => {
    setConnection('checking');
    try {
      const healthy = await api.health(signal);
      if (signal?.aborted) return;
      setConnection(healthy ? 'connected' : 'disconnected');
      if (!healthy) return;
      const recent = await api.runs(signal);
      setRecentRuns(recent);
      if (signal?.aborted) return;
      const saved = readSaved('nba-last-run');
      const current = recent.find(item => item.status === 'running')
        || recent.find(item => item.runId === saved?.runId) || recent[0];
      const currentQuery = scrapeRequest(selectionRef.current);
      if (current) {
        runQuery.current = current.seasonEndYear
          ? { seasonEndYear: current.seasonEndYear, fromDate: current.fromDate, toDate: current.toDate }
          : currentQuery;
        setRun(current); setRunId(current.runId); setListMode('run');
        if (current.status === 'running' && current.fromDate && current.toDate && current.seasonEndYear) {
          setSelection({ seasonEndYear: current.seasonEndYear,
            mode: current.fromDate === current.toDate ? 'daily' : 'historical',
            fromDate: current.fromDate, toDate: current.toDate });
        }
      } else {
        setRun(null); setRunId(null); setSources([]); setRunError('');
      }
      if (current) { setGames([]); selectGame(null); setRunSelectedGame(null); }
      else await loadGames(currentQuery, true);
      setActionError('');
    } catch (error) {
      if (error.name !== 'AbortError') setActionError(error.message);
    }
  }, [loadGames]);

  useEffect(() => { listModeRef.current = listMode; }, [listMode]);
  useEffect(() => {
    selectionRef.current = selection;
    save('nba-selection', selection);
  }, [selection]);
  useEffect(() => {
    const controller = new AbortController();
    connect(controller.signal);
    return () => { controller.abort(); gamesRequest.current?.abort(); };
  }, [connect]);

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    let timer;
    let disposed = false;
    lastImported.current = -1;
    async function poll() {
      try {
        const response = await api.run(runId, controller.signal);
        if (disposed) return;
        setRun(response.run); setSources(response.sourceSnapshots); setRunError('');
        setRecentRuns(items => items.some(item => item.runId === response.run.runId)
          ? items.map(item => item.runId === response.run.runId ? response.run : item)
          : [response.run, ...items].slice(0, 10));
        const imported = response.run.progress?.importedGames;
        const changed = imported != null && imported !== lastImported.current;
        const terminal = response.run.status !== 'running';
        if (changed) lastImported.current = imported;
        if ((changed || terminal) && runQuery.current && listModeRef.current === 'database') await loadGames(runQuery.current);
        else if (changed && gameIdRef.current) setRevision(value => value + 1);
        if (disposed) return;
        if (!terminal) timer = setTimeout(poll, 1500);
      } catch (error) {
        if (disposed || error.name === 'AbortError') return;
        setRunError(error.message);
        timer = setTimeout(poll, 3000);
      }
    }
    poll();
    return () => { disposed = true; controller.abort(); clearTimeout(timer); };
  }, [runId, loadGames]);

  useEffect(() => {
    if (!gameId) { setDetail(null); setDetailLoading(false); return; }
    const controller = new AbortController();
    setDetailLoading(true); setDetail(null); setDetailError('');
    api.game(gameId, scopeNo, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      setDetail(value); setScopes(value.scopes);
    }).catch(error => {
      if (error.name !== 'AbortError') setDetailError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setDetailLoading(false);
    });
    return () => controller.abort();
  }, [gameId, scopeNo, revision]);

  async function start(event) {
    event.preventDefault();
    setActionError('');
    let request;
    try { request = scrapeRequest(selection); } catch (error) { setActionError(error.message); return; }
    setStarting(true);
    try {
      const accepted = await activeJob.runCommand('box_scores', () => api.start(request));
      runQuery.current = request;
      setRun({ ...accepted, canCancel: true, executionState: 'queued', progress: null,
        seasonEndYear: request.seasonEndYear, fromDate: request.fromDate, toDate: request.toDate });
      setSources([]); setRunError(''); setRunId(accepted.runId); setListMode('run'); setRunSelectedGame(null); selectGame(null);
      save('nba-last-run', { runId: accepted.runId });
    } catch (error) {
      setActionError(error.message);
    } finally { setStarting(false); }
  }
  async function cancel() {
    setCancelling(true); setActionError('');
    try { setRun(await api.cancel(runId)); void activeJob.refresh(); }
    catch (error) { setActionError(error.message); }
    finally { setCancelling(false); }
  }
  async function retry(gameKey = null) {
    setRetrying(true); setActionError('');
    try {
      const accepted = await activeJob.runCommand('box_scores', () => api.retry(runId, gameKey));
      runQuery.current = { seasonEndYear: run.seasonEndYear, fromDate: run.fromDate, toDate: run.toDate };
      setRun({ ...accepted, canCancel: true, executionState: 'queued', progress: null, seasonEndYear: run.seasonEndYear, parentRunId: runId });
      setSources([]); setRunError(''); setRunId(accepted.runId); setListMode('run'); setRunSelectedGame(null); selectGame(null);
      save('nba-last-run', { runId: accepted.runId });
    } catch (error) { setActionError(error.message); }
    finally { setRetrying(false); }
  }
  function selectRun(id) {
    const selected = recentRuns.find(item => item.runId === Number(id));
    if (!selected) return;
    runQuery.current = selected.seasonEndYear ? { seasonEndYear: selected.seasonEndYear, fromDate: selected.fromDate, toDate: selected.toDate } : null;
    setRun(selected); setRunId(selected.runId); setListMode('run'); setSources([]); setRunSelectedGame(null); selectGame(null);
    save('nba-last-run', { runId: selected.runId });
  }
  function selectRunGame(game) {
    setRunSelectedGame(game ? { gameId: game.gameId, gameDate: game.gameDate, awayTeam: game.awayTeam,
      homeTeam: game.homeTeam, awayScore: game.awayScore, homeScore: game.homeScore } : null);
    selectGame(game?.gameId ?? null);
  }
  function browse() {
    setListMode('database'); setRunSelectedGame(null);
    try { const query = scrapeRequest(selection); setActionError(''); loadGames(query, true); }
    catch (error) { setActionError(error.message); }
  }
  async function showActiveRun() {
    const current = activeJob.run;
    if (!current) return;
    if (current.jobType === 'depth_charts') { setOpenDepthRun({ runId: current.runId }); setPage('depth'); return; }
    try {
      const response = await api.run(current.runId);
      const selected = response.run;
      runQuery.current = selected.seasonEndYear ? { seasonEndYear: selected.seasonEndYear, fromDate: selected.fromDate, toDate: selected.toDate } : null;
      setRun(selected); setRunId(selected.runId); setSources(response.sourceSnapshots); setListMode('run'); setRunSelectedGame(null); selectGame(null); setPage('scraping');
      setRecentRuns(rows => [selected, ...rows.filter(row => row.runId !== selected.runId)].slice(0, 10));
    } catch (error) { setActionError(error.message); }
  }

  const active = starting || retrying || run?.status === 'running';
  const launchBlocked = active || activeJob.blocked;
  const selectedGame = runSelectedGame || games.find(item => item.gameId === gameId);
  const connected = connection === 'connected';
  return (
    <main className="app">
      <header className="app-header">
        <div><p className="eyebrow">NBA VERİLERİ</p><h1>NBA Bet Motor</h1><p className="muted">Scrape başlat, maç istatistiklerini incele.</p></div>
        <div className="connection">
          <span className={`badge ${connected ? 'success' : connection === 'checking' ? 'neutral' : 'danger'}`}>
            {connected ? 'Backend bağlı' : connection === 'checking' ? 'Bağlantı kontrol ediliyor' : 'Backend bağlantısı yok'}
          </span>
          <button className="text-button" onClick={() => connect()} disabled={connection === 'checking'}>Bağlantıyı yenile</button>
        </div>
      </header>
      <nav className="scope-buttons" aria-label="Sayfalar"><button className={`scope-button ${page === 'scraping' ? 'active' : ''}`} aria-pressed={page === 'scraping'} onClick={() => setPage('scraping')}>Scrape ve maçlar</button><button className={`scope-button ${page === 'depth' ? 'active' : ''}`} aria-pressed={page === 'depth'} onClick={() => setPage('depth')}>Depth Chart</button><button className={`scope-button ${page === 'reviews' ? 'active' : ''}`} aria-pressed={page === 'reviews'} onClick={() => { setReviewId(null);setPage('reviews'); }}>Veri İnceleme</button></nav>
      {connected && activeJob.run && <div className="notice warning active-job" role="status"><span>{jobTypeLabel(activeJob.run.jobType)} çalışması #{activeJob.run.runId} aktif. Yeni veri çekimi bu iş tamamlanınca açılır.</span><button className="small-button" onClick={showActiveRun}>Çalışmayı göster</button></div>}
      {connected && activeJob.status === 'checking' && <p className="muted small" role="status">Aktif çalışma kontrol ediliyor…</p>}
      {connected && activeJob.error && <div className="notice warning active-job" role="alert"><span>Aktif çalışma bilgisi doğrulanamadı. {activeJob.error}</span><button className="small-button" onClick={() => activeJob.refresh()}>Durumu yenile</button></div>}
      <div hidden={page !== 'depth'}><DepthCharts api={api} connected={connected} activeJob={activeJob} openRun={openDepthRun} /></div>
      {page === 'reviews' && <DataReviews api={api} initialId={reviewId} onChanged={() => setRevision(x => x + 1)} />}
      <div hidden={page !== 'scraping'}>
      <ScrapeForm selection={selection} onChange={setSelection} onSubmit={start} onBrowse={browse}
        active={active} blocked={launchBlocked} starting={starting} connected={connected} loading={gamesLoading} />
      {!connected && connection !== 'checking' && <p className="notice warning" role="status">Backend bağlantısı kurulamadı. Backend’i çalıştırıp bağlantıyı yenile.</p>}
      {actionError && <p className="notice danger" role="alert">{actionError}</p>}
      {recentRuns.length > 0 && <label className="run-history">Çalışma geçmişi
        <select value={runId || ''} onChange={event => selectRun(event.target.value)} disabled={active}>
          {recentRuns.map(item => <option key={item.runId} value={item.runId}>#{item.runId} · {item.seasonEndYear ? season(item.seasonEndYear) : 'Önceki çalışma'} · {date(item.startedAt?.slice(0, 10))}</option>)}
        </select>
      </label>}
      <RunStatus run={run} sources={sources} error={runError} cancelling={cancelling} onCancel={cancel} />
      {run && listMode === 'run' ? <RunGames api={api} run={run} active={launchBlocked} retrying={retrying}
        onRetry={retry} onSelectGame={selectRunGame} selectedGameId={gameId} onOpenReviews={() => { setReviewId(null);setPage('reviews'); }} /> : <section className="panel" aria-labelledby="games-title">
        <div className="section-heading"><div><h2 id="games-title">Kaydedilen maçlar <span className="count">{games.length}</span></h2>
          <p className="muted small">{browseQuery ? `${season(browseQuery.seasonEndYear)} · ${browseQuery.fromDate ? `${date(browseQuery.fromDate)} – ${date(browseQuery.toDate)}` : 'Tüm sezon'}` : 'Seçtiğin sezon ve tarih aralığındaki maçlar.'}</p></div>
          {gamesLoading && <span className="muted small" role="status">Yükleniyor…</span>}
        </div>
        {gamesError && <p className="notice danger" role="alert">{gamesError}</p>}
        {games.length ? <div className="table-scroll games-scroll"><table className="games-table"><thead><tr><th>Tarih</th><th>Deplasman</th><th className="center">Skor</th><th>Ev sahibi</th><th></th></tr></thead><tbody>
          {games.map(game => <tr key={game.gameId} className={gameId === game.gameId ? 'selected-row' : ''}>
            <td>{date(game.gameDate)}</td><td>{game.awayTeam || '—'}</td><td className="center score">{game.awayScore ?? '—'} – {game.homeScore ?? '—'}</td><td>{game.homeTeam || '—'}</td>
            <td><button className="small-button" aria-label={`${game.awayTeam} ve ${game.homeTeam} maçını göster`} aria-pressed={gameId === game.gameId} onClick={() => selectGame(game.gameId)}>Göster</button></td>
          </tr>)}
        </tbody></table></div> : <p className="empty">{gamesLoading ? 'Maçlar yükleniyor…' : 'Bu seçimler için kaydedilmiş maç yok.'}</p>}
      </section>}
      {selectedGame && <GameDetails game={selectedGame} detail={detail} scopes={scopes} scopeNo={scopeNo}
        onScope={setScopeNo} loading={detailLoading} error={detailError} onOpenReview={id => { setReviewId(id);setPage('reviews'); }} />}
      </div>
      <footer className="app-footer">Yalnızca normal sezon · Basketball Reference</footer>
    </main>
  );
}
