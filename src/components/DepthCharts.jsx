import { useCallback, useEffect, useRef, useState } from 'react';
import { season } from '../format.js';
import { depthChartRequest, timestamp } from '../depthCharts.js';
import DepthChartRecords from './DepthChartRecords.jsx';
import DepthChartDetails from './DepthChartDetails.jsx';
import DepthChartImportForm from './DepthChartImportForm.jsx';
import DepthChartRunStatus from './DepthChartRunStatus.jsx';
import DepthChartRunTeams from './DepthChartRunTeams.jsx';

const savedRun = () => { try { return JSON.parse(localStorage.getItem('nba-depth-last-run'))?.runId ?? null; } catch { return null; } };
export default function DepthCharts({ api, connected, activeJob, openRun }) {
  const [tab, setTab] = useState('records');
  const [coverage, setCoverage] = useState([]);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [coverageError, setCoverageError] = useState('');
  const [recentRuns, setRecentRuns] = useState([]);
  const [runId, setRunId] = useState(null);
  const [run, setRun] = useState(null);
  const [runError, setRunError] = useState('');
  const [actionError, setActionError] = useState('');
  const [starting, setStarting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [revision, setRevision] = useState(0);
  const [shownTeam, setShownTeam] = useState(null);
  const latestCoverage = useRef(0);
  const refreshCoverage = useCallback(async signal => {
    const version = ++latestCoverage.current;
    setCoverageLoading(true);
    try { const rows = await api.depthCoverage(signal); if (!signal?.aborted && version === latestCoverage.current) { setCoverage(rows); setCoverageError(''); } }
    catch (error) { if (error.name !== 'AbortError' && version === latestCoverage.current) setCoverageError(error.message); }
    finally { if (!signal?.aborted && version === latestCoverage.current) setCoverageLoading(false); }
  }, [api]);
  const chooseRun = useCallback(id => {
    setRunId(Number(id)); setShownTeam(null);
    try { localStorage.setItem('nba-depth-last-run', JSON.stringify({ runId: Number(id) })); } catch { /* Optional persistence. */ }
  }, []);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    void refreshCoverage(controller.signal);
    api.depthRuns(controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setRecentRuns(rows);
      setRunId(previous => previous || rows.find(row => row.status === 'running')?.runId || rows.find(row => row.runId === savedRun())?.runId || rows[0]?.runId || null);
    }).catch(error => { if (error.name !== 'AbortError') setRunError(error.message); });
    return () => controller.abort();
  }, [api, connected, refreshCoverage]);
  useEffect(() => {
    if (openRun?.runId) { chooseRun(openRun.runId); setTab('import'); }
  }, [openRun, chooseRun]);
  useEffect(() => {
    if (activeJob.run?.jobType === 'depth_charts' && !runId) { chooseRun(activeJob.run.runId); setTab('import'); }
  }, [activeJob.run, runId, chooseRun]);
  useEffect(() => {
    if (!connected || !runId) return;
    const controller = new AbortController(); let timer;
    setRun(null); setRunError('');
    async function poll() {
      try {
        const response = await api.depthRun(runId, controller.signal);
        if (controller.signal.aborted) return;
        setRun(response); setRunError('');
        setRecentRuns(rows => [response, ...rows.filter(row => row.runId !== response.runId)].sort((a, b) => b.runId - a.runId).slice(0, 25));
        if (response.status === 'running') timer = setTimeout(poll, 1500);
        else { setRevision(value => value + 1); void refreshCoverage(controller.signal); void activeJob.refresh(); }
      } catch (error) {
        if (controller.signal.aborted || error.name === 'AbortError') return;
        setRunError(error.message); timer = setTimeout(poll, 3000);
      }
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, connected, runId, refreshCoverage, activeJob.refresh]);
  async function start(years, forceRefresh) {
    setActionError(''); setStarting(true);
    try {
      const request = depthChartRequest(years, forceRefresh);
      const accepted = await activeJob.runCommand('depth_charts', () => api.startDepth(request));
      chooseRun(accepted.runId); setTab('import');
    } catch (error) { setActionError(error.message); }
    finally { setStarting(false); }
  }
  async function retry(body) {
    setActionError(''); setRetrying(true);
    try { const accepted = await activeJob.runCommand('depth_charts', () => api.retryDepth(runId, body)); chooseRun(accepted.runId); }
    catch (error) { setActionError(error.message); }
    finally { setRetrying(false); }
  }
  async function cancel() {
    setActionError(''); setCancelling(true);
    try { setRun(await api.cancelDepth(runId)); void activeJob.refresh(); }
    catch (error) { setActionError(error.message); }
    finally { setCancelling(false); }
  }
  return <>
    <div className="scope-buttons" role="group" aria-label="Depth chart görünümleri">{[['records', 'Kayıtlar'], ['import', 'Veri çekimi']].map(([value, label]) => <button key={value} className={`scope-button ${tab === value ? 'active' : ''}`} aria-pressed={tab === value} onClick={() => { setTab(value); setShownTeam(null); }}>{label}</button>)}<button className="text-button depth-refresh" disabled={!connected || coverageLoading} onClick={() => { void refreshCoverage(); setRevision(value => value + 1); void activeJob.refresh(); }}>Kapsamı yenile</button></div>
    {coverageError && <p className="notice danger" role="alert">{coverageError}</p>}{actionError && <p className="notice danger" role="alert">{actionError}</p>}
    {!connected ? <p className="notice warning">Depth chart verilerini görüntülemek için backend bağlantısını yenileyin.</p> : <>
      {tab === 'records' && <DepthChartRecords api={api} coverage={coverage} revision={revision} />}
      <div hidden={tab !== 'import'}>
        <DepthChartImportForm coverage={coverage} loading={coverageLoading} connected={connected} blocked={activeJob.blocked} starting={starting} onStart={start} />
        {recentRuns.length > 0 && <label className="run-history">Depth chart çalışma geçmişi<select value={runId || ''} onChange={event => chooseRun(event.target.value)} disabled={starting || retrying}>{recentRuns.map(row => <option key={row.runId} value={row.runId}>#{row.runId} · {row.seasons.map(value => season(value.seasonEndYear)).join(', ')} · {timestamp(row.startedAt)}</option>)}</select></label>}
        {runError && !run && <p className="notice danger" role="alert">{runError}</p>}
        <DepthChartRunStatus run={run} error={runError} cancelling={cancelling} retrying={retrying} blocked={activeJob.blocked} onCancel={cancel} onRetry={retry} />
        {run && <DepthChartRunTeams api={api} run={run} blocked={activeJob.blocked} retrying={retrying} onRetry={retry} onShowTeam={setShownTeam} />}
        {shownTeam && <DepthChartDetails key={shownTeam.teamSeasonId} api={api} team={shownTeam} revision={revision} />}
      </div>
    </>}
  </>;
}
