import { useCallback, useEffect, useRef, useState } from 'react';
import { season } from '../format.js';
import { depthChartRequest, depthProviderLabel, depthTone, timestamp } from '../depthCharts.js';
import { paths } from '../routes.js';
import DepthChartImportForm from '../components/DepthChartImportForm.jsx';
import DepthChartRunStatus from '../components/DepthChartRunStatus.jsx';
import DepthChartRunDialog from '../components/DepthChartRunDialog.jsx';
import Pagination from '../components/Pagination.jsx';
import './depthChartImport.css';

const runLabels = { running: 'Devam ediyor', succeeded: 'Tamamlandı', partial: 'Kısmen tamamlandı', failed: 'Başarısız', cancelled: 'Durduruldu' };
const runLabel = run => /cancelled/i.test(run.errorText || '') ? 'Durduruldu' : runLabels[run.status] || run.status;

export default function DepthChartScrapePage({ api, connected, activeJob, query, onQueryChange, onNavigate }) {
  const selectedRunId = query.runId ? Number(query.runId) : null;
  const [coverage, setCoverage] = useState([]), [coverageLoading, setCoverageLoading] = useState(false), [coverageError, setCoverageError] = useState('');
  const [history, setHistory] = useState(null), [historyLoading, setHistoryLoading] = useState(false), [historyError, setHistoryError] = useState('');
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [historyRevision, setHistoryRevision] = useState(0);
  const [trackedId, setTrackedId] = useState(null), [liveRun, setLiveRun] = useState(null), [runError, setRunError] = useState('');
  const [actionError, setActionError] = useState(''), [starting, setStarting] = useState(false), [retrying, setRetrying] = useState(false), [cancelling, setCancelling] = useState(false);
  const mounted = useRef(false), lifetime = useRef(null), coverageGeneration = useRef(0), completed = useRef(new Set());
  const current = useRef(null);
  current.current = { activeJob, onQueryChange };

  useEffect(() => {
    mounted.current = true; lifetime.current = new AbortController();
    return () => { mounted.current = false; lifetime.current.abort(); coverageGeneration.current++; };
  }, []);

  const refreshCoverage = useCallback(async (signal = lifetime.current?.signal, force = false) => {
    if (force) api.invalidateDepthCoverage?.();
    const generation = ++coverageGeneration.current;
    setCoverageLoading(true);
    try {
      const rows = await api.depthCoverage(signal);
      if (mounted.current && !signal?.aborted && generation === coverageGeneration.current) { setCoverage(rows); setCoverageError(''); }
    } catch (error) {
      if (mounted.current && !signal?.aborted && error.name !== 'AbortError' && generation === coverageGeneration.current) setCoverageError(error.message);
    } finally {
      if (mounted.current && !signal?.aborted && generation === coverageGeneration.current) setCoverageLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    void refreshCoverage(controller.signal);
    return () => controller.abort();
  }, [connected, refreshCoverage]);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); setHistoryLoading(true); setHistoryError('');
    api.depthRunSummaries({ page, pageSize }, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (page > last) { setPage(last); return; }
      setHistory(value);
      const running = value.items.find(row => row.status === 'running');
      if (running && !completed.current.has(running.runId)) setTrackedId(previous => previous || running.runId);
    }).catch(error => { if (!controller.signal.aborted && error.name !== 'AbortError') setHistoryError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, [api, connected, page, pageSize, historyRevision]);

  useEffect(() => {
    if (activeJob.run?.jobType === 'depth_charts' && !completed.current.has(activeJob.run.runId)) setTrackedId(activeJob.run.runId);
  }, [activeJob.run?.runId, activeJob.run?.jobType]);

  useEffect(() => {
    if (!connected || !trackedId) return;
    const controller = new AbortController(); let timer;
    setRunError(''); setLiveRun(previous => previous?.runId === trackedId ? previous : null);
    async function poll() {
      try {
        const value = await api.depthRunStatus(trackedId, controller.signal);
        if (controller.signal.aborted) return;
        setLiveRun(value); setRunError('');
        if (value.status === 'running') timer = setTimeout(poll, 1500);
        else {
          if (!completed.current.has(value.runId)) {
            completed.current.add(value.runId);
            void refreshCoverage(lifetime.current.signal, true);
            setHistoryRevision(revision => revision + 1);
            void current.current.activeJob.refresh();
          }
          setTrackedId(null);
        }
      } catch (error) {
        if (controller.signal.aborted || error.name === 'AbortError') return;
        setRunError(error.message);
        if (error.status !== 404) timer = setTimeout(poll, 3000);
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, connected, trackedId, refreshCoverage]);

  function trackAccepted(accepted) {
    if (!mounted.current) return;
    setTrackedId(accepted.runId); setPage(1); setHistoryRevision(value => value + 1);
    current.current.onQueryChange({ runId: null });
  }
  async function start(years, forceRefresh, provider) {
    setActionError(''); setStarting(true);
    try { trackAccepted(await activeJob.runCommand('depth_charts', () => api.startDepth(depthChartRequest(years, forceRefresh, provider)))); }
    catch (error) { if (mounted.current) setActionError(error.message); }
    finally { if (mounted.current) setStarting(false); }
  }
  async function retry(runId, body) {
    setActionError(''); setRetrying(true);
    try { trackAccepted(await activeJob.runCommand('depth_charts', () => api.retryDepth(runId, body))); }
    catch (error) { if (mounted.current) { setActionError(error.message); throw error; } }
    finally { if (mounted.current) setRetrying(false); }
  }
  async function cancel(runId) {
    setActionError(''); setCancelling(true);
    try {
      const value = await api.cancelDepth(runId);
      if (mounted.current) { setLiveRun(value); setTrackedId(runId); }
      void activeJob.refresh();
    } catch (error) { if (mounted.current) { setActionError(error.message); throw error; } }
    finally { if (mounted.current) setCancelling(false); }
  }
  const visibleHistory = history?.page === page && history?.pageSize === pageSize ? history : null;
  const openDetail = runId => onQueryChange({ runId });
  if (!connected) return <p className="notice warning">Depth chart çekimi için backend bağlantısını yenileyin.</p>;
  return <>
    <div className="section-heading"><div><h2>Depth chart veri çekimi</h2><p className="muted small">Kaynak verilerini güncelle. Takım düzenlerini incelemek ve değiştirmek için Depth Charts sayfasını kullan.</p></div><button className="secondary-button" onClick={() => onNavigate(paths.depthCharts)}>Takım düzenlerini aç</button></div>
    {coverageError && <p className="notice danger" role="alert">{coverageError}</p>}{actionError && <p className="notice danger" role="alert">{actionError}</p>}
    <DepthChartImportForm coverage={coverage} loading={coverageLoading} connected={connected} blocked={activeJob.blocked} starting={starting} onStart={start} />
    {trackedId && !liveRun && <p className="notice" role="status">Aktif çalışmanın ilerlemesi yükleniyor…</p>}
    {liveRun?.status === 'running' && <><DepthChartRunStatus run={liveRun} error={runError} cancelling={cancelling} retrying={retrying} blocked={activeJob.blocked} onCancel={() => { void cancel(liveRun.runId).catch(() => {}); }} onRetry={() => {}} compact /><button className="secondary-button depth-active-detail" aria-haspopup="dialog" onClick={() => openDetail(liveRun.runId)}>Aktif çalışmanın detayları</button></>}
    {runError && liveRun?.status !== 'running' && <p className="notice danger" role="alert">{runError}</p>}
    {!trackedId && liveRun && liveRun.status !== 'running' && <div className="notice depth-import-completed" role="status"><span>Çalışma #{liveRun.runId}: {runLabel(liveRun)}.</span><button className="small-button" aria-haspopup="dialog" onClick={() => openDetail(liveRun.runId)}>Sonucu incele</button></div>}
    <section className="panel" aria-labelledby="depth-history-title"><div className="section-heading"><div><h2 id="depth-history-title">Veri çekme geçmişi</h2><p className="muted small">Her satır bir veri çekme çalışmasıdır. Takım sonuçları ve kaynak ayrıntıları Detay butonuyla açılır.</p></div><button className="text-button" disabled={historyLoading || coverageLoading} onClick={() => { setHistoryRevision(value => value + 1); void refreshCoverage(undefined, true); void activeJob.refresh(); }}>Listeyi ve kapsamı yenile</button></div>
      {historyError && <p className="notice danger" role="alert">{historyError}</p>}
      {historyLoading && <p className="muted small" role="status">Çalışmalar yükleniyor…</p>}
      {visibleHistory?.items.length > 0 ? <div className="table-scroll"><table className="games-table depth-import-history"><thead><tr><th>Çalışma / kaynak</th><th>Sezon</th><th>Başlangıç</th><th>Durum</th><th></th></tr></thead><tbody>{visibleHistory.items.map(row => <tr key={row.runId}><th scope="row">#{row.runId} · {depthProviderLabel(row.provider)}</th><td>{row.seasons.map(value => season(value.seasonEndYear)).join(', ')}</td><td>{timestamp(row.startedAt)}</td><td><span className={`badge ${depthTone(row.status)}`}>{runLabel(row)}</span></td><td><button className="small-button" aria-haspopup="dialog" aria-label={`Çalışma #${row.runId} detaylarını aç`} onClick={() => openDetail(row.runId)}>Detay</button></td></tr>)}</tbody></table></div> : !historyLoading && !historyError && <p className="empty">Henüz veri çekme çalışması yok.</p>}
      {visibleHistory && <Pagination data={visibleHistory} loading={historyLoading} pageSizes={[10, 25, 50]} onPage={setPage} onPageSize={value => { setPageSize(value); setPage(1); }} />}
    </section>
    {selectedRunId && <DepthChartRunDialog key={selectedRunId} api={api} runId={selectedRunId} liveRun={liveRun?.runId === selectedRunId ? liveRun : null} blocked={activeJob.blocked} cancelling={cancelling} retrying={retrying}
      onCancel={() => cancel(selectedRunId)} onRetry={body => retry(selectedRunId, body)} onClose={() => onQueryChange({ runId: null })}
      onShowTeam={team => onNavigate(paths.depthChartDetail, { seasonEndYear: team.seasonEndYear, teamSeasonId: team.teamSeasonId })} />}
  </>;
}
