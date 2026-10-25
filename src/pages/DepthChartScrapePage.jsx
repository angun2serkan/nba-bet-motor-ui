import { useCallback, useEffect, useRef, useState } from 'react';
import { season } from '../format.js';
import { depthChartRequest, depthProviderLabel, timestamp } from '../depthCharts.js';
import { paths } from '../routes.js';
import DepthChartImportForm from '../components/DepthChartImportForm.jsx';
import DepthChartRunStatus from '../components/DepthChartRunStatus.jsx';
import EspnDepthIdentities from '../components/EspnDepthIdentities.jsx';
import DepthChartRunTeams from '../components/DepthChartRunTeams.jsx';

const savedRun = () => { try { return JSON.parse(localStorage.getItem('nba-depth-last-run'))?.runId ?? null; } catch { return null; } };

export default function DepthChartScrapePage({ api, connected, activeJob, query, onQueryChange, onNavigate }) {
  const runId = query.runId ? Number(query.runId) : null;
  const [coverage, setCoverage] = useState([]);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [coverageError, setCoverageError] = useState('');
  const [recentRuns, setRecentRuns] = useState([]);
  const [run, setRun] = useState(null);
  const [runError, setRunError] = useState('');
  const [actionError, setActionError] = useState('');
  const [starting, setStarting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const mounted = useRef(false);
  const lifetime = useRef(null);
  const latestCoverage = useRef(0);
  const current = useRef(null);
  current.current = { runId, onQueryChange, activeRun: activeJob.run };

  useEffect(() => {
    mounted.current = true;
    lifetime.current = new AbortController();
    return () => { mounted.current = false; lifetime.current.abort(); latestCoverage.current++; };
  }, []);

  const refreshCoverage = useCallback(async signal => {
    signal ??= lifetime.current?.signal;
    const generation = ++latestCoverage.current;
    setCoverageLoading(true);
    try {
      const rows = await api.depthCoverage(signal);
      if (mounted.current && !signal?.aborted && generation === latestCoverage.current) { setCoverage(rows); setCoverageError(''); }
    } catch (error) {
      if (mounted.current && error.name !== 'AbortError' && generation === latestCoverage.current) setCoverageError(error.message);
    } finally {
      if (mounted.current && !signal?.aborted && generation === latestCoverage.current) setCoverageLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    void refreshCoverage(controller.signal);
    api.depthRuns(controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setRecentRuns(previous => [...rows, ...previous.filter(row => !rows.some(item => item.runId === row.runId))].sort((a, b) => b.runId - a.runId).slice(0, 25));
      if (current.current.runId) return;
      const active = current.current.activeRun;
      const selectedId = (active?.jobType === 'depth_charts' ? active.runId : null)
        || rows.find(row => row.status === 'running')?.runId
        || rows.find(row => row.runId === savedRun())?.runId || rows[0]?.runId;
      if (selectedId) current.current.onQueryChange({ runId: selectedId }, { replace: true });
    }).catch(error => { if (error.name !== 'AbortError') setRunError(error.message); });
    return () => controller.abort();
  }, [api, connected, refreshCoverage]);

  useEffect(() => {
    if (!runId && activeJob.run?.jobType === 'depth_charts')
      current.current.onQueryChange({ runId: activeJob.run.runId }, { replace: true });
  }, [activeJob.run?.runId, activeJob.run?.jobType, runId]);

  useEffect(() => {
    if (!runId) return;
    try { localStorage.setItem('nba-depth-last-run', JSON.stringify({ runId })); } catch { /* Optional persistence. */ }
  }, [runId]);

  useEffect(() => {
    if (!connected || !runId) { setRun(null); return; }
    const controller = new AbortController();
    let timer;
    setRun(null); setRunError('');
    async function poll() {
      try {
        const response = await api.depthRun(runId, controller.signal);
        if (controller.signal.aborted) return;
        setRun(response); setRunError('');
        setRecentRuns(rows => [response, ...rows.filter(row => row.runId !== response.runId)].sort((a, b) => b.runId - a.runId).slice(0, 25));
        if (response.status === 'running') timer = setTimeout(poll, 1500);
        else { void refreshCoverage(controller.signal); void activeJob.refresh(); }
      } catch (error) {
        if (controller.signal.aborted || error.name === 'AbortError') return;
        setRunError(error.message); if (error.status !== 404) timer = setTimeout(poll, 3000);
      }
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, connected, runId, refreshCoverage, activeJob.refresh]);

  async function start(years, forceRefresh, provider) {
    setActionError(''); setStarting(true);
    try {
      const request = depthChartRequest(years, forceRefresh, provider);
      const accepted = await activeJob.runCommand('depth_charts', () => api.startDepth(request));
      if (mounted.current) current.current.onQueryChange({ runId: accepted.runId });
    } catch (error) { if (mounted.current) setActionError(error.message); }
    finally { if (mounted.current) setStarting(false); }
  }

  async function retry(body) {
    setActionError(''); setRetrying(true);
    try {
      const accepted = await activeJob.runCommand('depth_charts', () => api.retryDepth(runId, body));
      if (mounted.current) current.current.onQueryChange({ runId: accepted.runId });
    } catch (error) { if (mounted.current) setActionError(error.message); }
    finally { if (mounted.current) setRetrying(false); }
  }

  async function cancel() {
    setActionError(''); setCancelling(true);
    const cancelledId = runId;
    try {
      const response = await api.cancelDepth(runId);
      if (mounted.current && current.current.runId === cancelledId) setRun(response);
      void activeJob.refresh();
    } catch (error) { if (mounted.current) setActionError(error.message); }
    finally { if (mounted.current) setCancelling(false); }
  }

  if (!connected) return <p className="notice warning">Depth chart çekimi için backend bağlantısını yenileyin.</p>;
  return <>
    <div className="section-heading"><h2>Depth Charts · Scrape</h2><button className="text-button" disabled={coverageLoading} onClick={() => { void refreshCoverage(); void activeJob.refresh(); }}>Kapsamı yenile</button></div>
    {coverageError && <p className="notice danger" role="alert">{coverageError}</p>}{actionError && <p className="notice danger" role="alert">{actionError}</p>}
    <DepthChartImportForm coverage={coverage} loading={coverageLoading} connected={connected} blocked={activeJob.blocked} starting={starting} onStart={start} />
    {recentRuns.length > 0 && <label className="run-history">Depth chart çalışma geçmişi<select value={runId || ''} onChange={event => onQueryChange({ runId: Number(event.target.value) })} disabled={starting || retrying}>
      {runId && !recentRuns.some(row => row.runId === runId) && <option value={runId}>#{runId}</option>}
      {recentRuns.map(row => <option key={row.runId} value={row.runId}>#{row.runId} · {depthProviderLabel(row.provider)} · {row.seasons.map(value => season(value.seasonEndYear)).join(', ')} · {timestamp(row.startedAt)}</option>)}
    </select></label>}
    {runError && !run && <p className="notice danger" role="alert">{runError}</p>}
    <DepthChartRunStatus run={run} error={runError} cancelling={cancelling} retrying={retrying} blocked={activeJob.blocked} onCancel={cancel} onRetry={retry} />
    {run && <EspnDepthIdentities api={api} run={run} blocked={activeJob.blocked} retrying={retrying} onRetry={retry} />}
    {run && <DepthChartRunTeams key={run.runId} api={api} run={run} blocked={activeJob.blocked} retrying={retrying} onRetry={retry}
      onShowTeam={team => onNavigate(paths.depthChartDetail, { seasonEndYear: team.seasonEndYear, teamSeasonId: team.teamSeasonId })} />}
  </>;
}
