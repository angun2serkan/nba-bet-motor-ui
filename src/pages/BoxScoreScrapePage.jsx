import { useEffect, useRef, useState } from 'react';
import { date, scrapeRequest, season } from '../format.js';
import { paths } from '../routes.js';
import ScrapeForm from '../components/ScrapeForm.jsx';
import RunStatus from '../components/RunStatus.jsx';
import RunGames from '../components/RunGames.jsx';
import { canRetryNbaRun, providerLabel } from '../sourceImports.js';

const defaults = { provider: 'basketball_reference', sourceGameUrl: '', seasonEndYear: 2026, mode: 'daily', fromDate: '2025-10-21', toDate: '2025-10-21' };
const readSaved = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Optional persistence. */ } };
function initialSelection() { const saved = readSaved('nba-selection'); try { scrapeRequest(saved); return { ...defaults, ...saved }; } catch { return defaults; } }
export default function BoxScoreScrapePage({ api, connected, activeJob, query, onQueryChange, onNavigate }) {
  const [selection, setSelection] = useState(initialSelection);
  const [recentRuns, setRecentRuns] = useState([]);
  const [run, setRun] = useState(null);
  const [sources, setSources] = useState([]);
  const [runError, setRunError] = useState('');
  const [actionError, setActionError] = useState('');
  const [starting, setStarting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const mounted = useRef(true);
  const currentRun = useRef(query.runId);
  currentRun.current = query.runId;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { save('nba-selection', selection); }, [selection]);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    api.runs(controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setRecentRuns(rows);
      if (!query.runId) {
        const selected = rows.find(row => row.status === 'running') || rows.find(row => row.runId === readSaved('nba-last-run')?.runId) || rows[0];
        if (selected) onQueryChange({ runId: selected.runId }, { replace: true });
      }
    }).catch(error => { if (error.name !== 'AbortError') setRunError(error.message); });
    return () => controller.abort();
  }, [api, connected, query.runId, onQueryChange]);
  useEffect(() => {
    setRun(null); setSources([]); setRunError('');
    if (!connected || !query.runId) return;
    const controller = new AbortController(); let timer;
    async function poll() {
      try {
        const response = await api.run(query.runId, controller.signal);
        if (controller.signal.aborted) return;
        if (!response?.run) { setRunError('Çalışma bulunamadı.'); return; }
        setRun(response.run); setSources(response.sourceSnapshots); setRunError('');
        setRecentRuns(rows => [response.run, ...rows.filter(row => row.runId !== response.run.runId)].sort((a, b) => b.runId - a.runId).slice(0, 10));
        if (response.run.status === 'running') timer = setTimeout(poll, 1500);
        else void activeJob.refresh();
      } catch (error) {
        if (controller.signal.aborted || error.name === 'AbortError') return;
        setRunError(error.message); if (error.status !== 404) timer = setTimeout(poll, 3000);
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, connected, query.runId, activeJob.refresh]);
  function chooseRun(runId) {
    save('nba-last-run', { runId }); onQueryChange({ runId });
  }
  async function start(event) {
    event.preventDefault(); setActionError('');
    let request;
    try { request = scrapeRequest(selection); } catch (error) { setActionError(error.message); return; }
    setStarting(true);
    try {
      const accepted = await activeJob.runCommand('box_scores', () => api.start(request));
      save('nba-last-run', { runId: accepted.runId });
      if (mounted.current) chooseRun(accepted.runId);
    } catch (error) { if (mounted.current) setActionError(error.message); }
    finally { if (mounted.current) setStarting(false); }
  }
  async function cancel() {
    setCancelling(true); setActionError('');
    const cancelledId = query.runId;
    try { const response = await api.cancel(cancelledId); if (mounted.current && currentRun.current === cancelledId) setRun(response); void activeJob.refresh(); }
    catch (error) { if (mounted.current) setActionError(error.message); }
    finally { if (mounted.current) setCancelling(false); }
  }
  async function retry(gameKey = null) {
    setRetrying(true); setActionError('');
    try {
      const accepted = await activeJob.runCommand('box_scores', () => api.retry(query.runId, gameKey));
      save('nba-last-run', { runId: accepted.runId }); if (mounted.current) chooseRun(accepted.runId);
    } catch (error) { if (mounted.current) setActionError(error.message); }
    finally { if (mounted.current) setRetrying(false); }
  }
  function browse() {
    try { const request = scrapeRequest(selection); onNavigate(paths.boxScores, { seasonEndYear: request.seasonEndYear, provider: request.provider, fromDate: request.fromDate, toDate: request.toDate }); }
    catch (error) { setActionError(error.message); }
  }
  const active = starting || retrying || run?.status === 'running';
  return <>
    <div className="list-heading"><h2>Box-Scores · Veri çekimi</h2><p className="muted small">Sezon ve tarih aralığını seçerek maçları çekin. Kalıcı kayıtları List / Box-Scores sayfasında inceleyin.</p></div>
    <ScrapeForm selection={selection} onChange={setSelection} onSubmit={start} onBrowse={browse} active={active} blocked={active || activeJob.blocked} starting={starting} connected={connected} />
    {actionError && <p className="notice danger" role="alert">{actionError}</p>}
    {recentRuns.length > 0 && <label className="run-history">Çalışma geçmişi<select value={query.runId || ''} disabled={starting || retrying} onChange={event => chooseRun(Number(event.target.value))}>
      {query.runId && !recentRuns.some(row => row.runId === query.runId) && <option value={query.runId}>#{query.runId}</option>}
      {recentRuns.map(row => <option key={row.runId} value={row.runId}>#{row.runId} · {providerLabel(row.provider)} · {row.seasonEndYear ? season(row.seasonEndYear) : 'Önceki çalışma'} · {date(row.startedAt?.slice(0, 10))}</option>)}
    </select></label>}
    {runError && !run && <p className="notice danger" role="alert">{runError}</p>}
    <RunStatus run={run} sources={sources} error={runError} cancelling={cancelling} onCancel={cancel} />
    {!active && canRetryNbaRun(run) && <div className="notice warning"><p>NBA sayfası okunamadığında maç takip satırı oluşmayabilir. Yeniden deneme aynı kaynağı ve maç URL’sini kullanır. HTTP 403 sürüyorsa backend’in NBA erişimi düzeltilmelidir.</p><button className="secondary-button" disabled={!connected || activeJob.blocked} onClick={() => retry()}>NBA sayfasını yeniden dene</button></div>}
    {run && <RunGames api={api} run={run} active={activeJob.blocked} retrying={retrying} onRetry={retry}
      onSelectGame={game => { if (game?.gameId) onNavigate(paths.boxScores, { seasonEndYear: run.seasonEndYear, gameId: game.gameId }); }}
      onOpenReviews={() => onNavigate(paths.reviews, { seasonEndYear: run.seasonEndYear, tab: run.provider === 'nba' ? 'source-imports' : '' })} />}
  </>;
}
