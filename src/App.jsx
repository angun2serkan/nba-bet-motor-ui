import { useCallback, useEffect, useRef, useState } from 'react';
import { createApi } from './api.js';
import { paths } from './routes.js';
import useHashRoute from './useHashRoute.js';
import useActiveJob from './useActiveJob.js';
import { jobTypeLabel } from './depthCharts.js';
import BoxScoreScrapePage from './pages/BoxScoreScrapePage.jsx';
import BoxScoreListPage from './pages/BoxScoreListPage.jsx';
import DepthChartScrapePage from './pages/DepthChartScrapePage.jsx';
import DepthChartListPage from './pages/DepthChartListPage.jsx';
import DepthChartDetailPage from './pages/DepthChartDetailPage.jsx';
import ReviewPage from './pages/ReviewPage.jsx';

const api = createApi(import.meta.env.VITE_API_BASE_URL || '');
const groups = [
  { id: 'scrape', label: 'Scrape', pages: [[paths.scrapeBoxScores, 'Box-Scores'], [paths.scrapeDepthCharts, 'Depth Charts']] },
  { id: 'list', label: 'List', pages: [[paths.reviews, 'Review'], [paths.boxScores, 'Box-Scores'], [paths.depthCharts, 'Depth Charts']] },
];
export default function App() {
  const route = useHashRoute();
  const [connection, setConnection] = useState('checking');
  const [openMenu, setOpenMenu] = useState(null);
  const navRef = useRef(null);
  const connectionRequest = useRef(null);
  const draftCache = useRef(new Map());
  const layoutDraftCache = useRef(new Map());
  const sourceDraftCache = useRef(new Map());
  useEffect(() => {
    const preserveDrafts = event => {
      if ([...draftCache.current.values(), ...layoutDraftCache.current.values(), ...sourceDraftCache.current.values()].some(value => value.dirty)) {
        event.preventDefault(); event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', preserveDrafts);
    return () => window.removeEventListener('beforeunload', preserveDrafts);
  }, []);
  const connect = useCallback(async () => {
    connectionRequest.current?.abort();
    const controller = new AbortController(); connectionRequest.current = controller;
    setConnection('checking');
    try { const healthy = await api.health(controller.signal); if (!controller.signal.aborted) setConnection(healthy ? 'connected' : 'disconnected'); }
    catch (error) { if (error.name !== 'AbortError') setConnection('disconnected'); }
  }, []);
  useEffect(() => { void connect(); return () => connectionRequest.current?.abort(); }, [connect]);
  useEffect(() => {
    const dismiss = event => { if (!navRef.current?.contains(event.target)) setOpenMenu(null); };
    const escape = event => { if (event.key === 'Escape') { setOpenMenu(null); navRef.current?.querySelector('[aria-expanded="true"]')?.focus(); } };
    document.addEventListener('pointerdown', dismiss); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape); };
  }, []);
  useEffect(() => { setOpenMenu(null); }, [route.path]);
  const connected = connection === 'connected';
  const activeJob = useActiveJob(api, connected);
  const props = { api, connected, query: route.query, onQueryChange: route.changeQuery, onNavigate: route.navigate };
  const depthDetail = route.path === paths.depthChartDetail;
  const activePage = depthDetail ? paths.depthCharts : route.path;
  const showActiveRun = () => route.navigate(activeJob.run.jobType === 'depth_charts' ? paths.scrapeDepthCharts : paths.scrapeBoxScores, { runId: activeJob.run.runId });
  return <main className="app">
    <header className="app-header">
      <div><p className="eyebrow">NBA VERİLERİ</p><h1>NBA Bet Motor</h1><p className="muted">Maç ve depth chart verilerini çek, filtrele ve incele.</p></div>
      <div className="connection"><span className={`badge ${connected ? 'success' : connection === 'checking' ? 'neutral' : 'danger'}`}>{connected ? 'Backend bağlı' : connection === 'checking' ? 'Bağlantı kontrol ediliyor' : 'Backend bağlantısı yok'}</span>
        <button className="text-button" disabled={connection === 'checking'} onClick={connect}>Bağlantıyı yenile</button></div>
    </header>
    <nav className="main-nav" aria-label="Ana menü" ref={navRef}>{groups.map(group => <div className="nav-group" key={group.id}>
      <button className={`nav-toggle ${route.path.startsWith(`/${group.id}/`) ? 'active' : ''}`} aria-expanded={openMenu === group.id} aria-controls={`nav-${group.id}`} onClick={() => setOpenMenu(value => value === group.id ? null : group.id)}>{group.label} <span aria-hidden="true">▾</span></button>
      {openMenu === group.id && <div className="nav-menu" id={`nav-${group.id}`}>{group.pages.map(([path, title]) => <a key={path} href={route.href(path)} aria-current={activePage === path ? 'page' : undefined} onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); route.navigate(path); setOpenMenu(null); } }}>{title}</a>)}</div>}
    </div>)}</nav>
    <p className="page-location">{route.path.startsWith('/scrape/') ? 'Scrape' : 'List'} <span aria-hidden="true">/</span> {groups.flatMap(group => group.pages).find(([path]) => path === activePage)?.[1]}{depthDetail && <> <span aria-hidden="true">/</span> Takım detayı</>}</p>
    {connected && activeJob.run && <div className="notice warning active-job" role="status"><span>{jobTypeLabel(activeJob.run.jobType)} çalışması #{activeJob.run.runId} aktif. Yeni veri çekimi bu iş tamamlanınca açılır.</span><button className="small-button" onClick={showActiveRun}>Çalışmayı göster</button></div>}
    {connected && activeJob.status === 'checking' && <p className="muted small" role="status">Aktif çalışma kontrol ediliyor…</p>}
    {connected && activeJob.error && <div className="notice warning active-job" role="alert"><span>Aktif çalışma bilgisi doğrulanamadı. {activeJob.error}</span><button className="small-button" onClick={() => activeJob.refresh()}>Durumu yenile</button></div>}
    {!connected && connection !== 'checking' && <p className="notice warning" role="status">Backend bağlantısı kurulamadı. Backend’i çalıştırıp bağlantıyı yenileyin.</p>}
    {route.path === paths.scrapeBoxScores && <BoxScoreScrapePage {...props} activeJob={activeJob} />}
    {route.path === paths.scrapeDepthCharts && <DepthChartScrapePage {...props} activeJob={activeJob} />}
    {route.path === paths.reviews && <ReviewPage {...props} draftCache={draftCache.current} sourceDraftCache={sourceDraftCache.current} onChanged={() => {}} />}
    {route.path === paths.boxScores && <BoxScoreListPage {...props} />}
    {route.path === paths.depthCharts && <DepthChartListPage {...props} />}
    {depthDetail && <DepthChartDetailPage {...props} draftCache={layoutDraftCache.current} />}
    <footer className="app-footer">Yalnızca normal sezon · Basketball Reference / NBA.com / ESPN</footer>
  </main>;
}
