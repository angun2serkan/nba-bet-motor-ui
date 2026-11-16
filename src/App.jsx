import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createApi } from './api.js';
import { paths, routeHref } from './routes.js';
import useHashRoute from './useHashRoute.js';
import useActiveJob from './useActiveJob.js';
import { jobTypeLabel } from './depthCharts.js';
import BoxScoreScrapePage from './pages/BoxScoreScrapePage.jsx';
import BoxScoreListPage from './pages/BoxScoreListPage.jsx';
import DepthChartListPage from './pages/DepthChartListPage.jsx';
import DepthChartDetailPage from './pages/DepthChartDetailPage.jsx';
import ReviewPage from './pages/ReviewPage.jsx';
import TeamsPage from './pages/TeamsPage.jsx';
import TeamDetailPage from './pages/TeamDetailPage.jsx';
import GameDetailPage from './pages/GameDetailPage.jsx';
import PlayersPage from './pages/PlayersPage.jsx';
import PlayerDetailPage from './pages/PlayerDetailPage.jsx';
import PlayerCardTabs from './components/PlayerCardTabs.jsx';
import { PlayerNavigationContext } from './components/PlayerName.jsx';
import Sidebar from './components/Sidebar.jsx';
import { readSidebarPreference, writeSidebarPreference } from './sidebar.js';
import { cardWorkspace, cardWorkspaces, isCardArchive } from './cardWorkspace.js';

const api = createApi(import.meta.env.VITE_API_BASE_URL || '');
const HistoricalPlayerCardsPage = lazy(() => import('./pages/HistoricalPlayerCardsPage.jsx'));
const AnnualPlayerCardsPage = lazy(() => import('./pages/AnnualPlayerCardsPage.jsx'));
const DailyPlayerCardsPage = lazy(() => import('./pages/DailyPlayerCardsPage.jsx'));
const HalftimeOddsPage = lazy(() => import('./pages/HalftimeOddsPage.jsx'));
const H2ComparisonsPage = lazy(() => import('./pages/H2ComparisonsPage.jsx'));
const H2MinutesModelPage = lazy(() => import('./pages/H2MinutesModelPage.jsx'));
const H2ModelMethodsPage = lazy(() => import('./pages/H2ModelMethodsPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const DepthChartScrapePage = lazy(() => import('./pages/DepthChartScrapePage.jsx'));
export default function App() {
  const route = useHashRoute();
  const [connection, setConnection] = useState('checking');
  const [collapsed, setCollapsed] = useState(() => { try { return readSidebarPreference(window.localStorage); } catch { return false; } });
  const toggleSidebar = () => setCollapsed(value => { try { writeSidebarPreference(window.localStorage, !value); } catch { /* Storage access can be disabled by the browser. */ } return !value; });
  const connectionRequest = useRef(null);
  const draftCache = useRef(new Map());
  const layoutDraftCache = useRef(new Map());
  const sourceDraftCache = useRef(new Map());
  const halftimeDraftCache = useRef(new Map());
  useEffect(() => {
    const preserveDrafts = event => {
      if ([...draftCache.current.values(), ...layoutDraftCache.current.values(), ...sourceDraftCache.current.values(), ...halftimeDraftCache.current.values()].some(value => value.dirty)) {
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
  const connected = connection === 'connected';
  const activeJob = useActiveJob(api, connected);
  const props = { api, connected, query: route.query, onQueryChange: route.changeQuery, onNavigate: route.navigate };
  const depthDetail = route.path === paths.depthChartDetail;
  const cardSection = cardWorkspace(route.path), cardMode = isCardArchive(route.path) ? 'browse' : 'manage';
  const pageTitles = { [paths.historicalCards]: 'Oyuncu kartları / Tarihsel veri setleri', [paths.annualCards]: 'Oyuncu kartları / Sabit sezon kartları', [paths.dailyCards]: 'Oyuncu kartları / Günlük üretim', [paths.scrapeBoxScores]: 'Scrape / Box-score', [paths.scrapeDepthCharts]: 'Veri yönetimi / Depth chart çekimi', [paths.reviews]: 'Scrape / Review', [paths.teams]: 'Teams', [paths.teamDetail]: 'Teams / Takım detayı', [paths.gameDetail]: 'Maç detayı', [paths.players]: 'Players', [paths.playerDetail]: 'Players / Oyuncu profili', [paths.boxScores]: 'Box-Scores', [paths.depthCharts]: 'Depth Charts / Takım kontrol listesi', [paths.depthChartDetail]: 'Depth Charts / Takım düzeni', [paths.halftimeOdds]: 'Devre Arası Oranları', [paths.h2MinutesModel]: 'Modeller / H2 süre modeli', [paths.h2Comparisons]: 'Modeller / Model Karşılaştırma', [paths.h2ModelMethods]: 'Modeller / Model açıklamaları', [paths.reports]: 'Reports' };
  for (const section of cardWorkspaces) { pageTitles[section.manage] = `Veri yönetimi / Kart üretimi / ${section.label}`; pageTitles[section.browse] = `Oyuncu kartları / Arşiv / ${section.label}`; }
  const showActiveRun = () => route.navigate(activeJob.run.jobType === 'depth_charts' ? paths.scrapeDepthCharts : paths.scrapeBoxScores, { runId: activeJob.run.runId });
  return <div className={`app-shell ${collapsed ? 'sidebar-is-collapsed' : ''}`}><Sidebar route={route} collapsed={collapsed} onCollapse={toggleSidebar} /><main className="app app-content" id="main-content">
    <header className="app-header">
      <div><p className="eyebrow">NBA VERİLERİ</p><h1>NBA Bet Motor</h1><p className="muted">Maç, kadro ve oyuncu kartı verilerini yönet ve incele.</p></div>
      <div className="connection"><span className={`badge ${connected ? 'success' : connection === 'checking' ? 'neutral' : 'danger'}`}>{connected ? 'Backend bağlı' : connection === 'checking' ? 'Bağlantı kontrol ediliyor' : 'Backend bağlantısı yok'}</span>
        <button className="text-button" disabled={connection === 'checking'} onClick={connect}>Bağlantıyı yenile</button></div>
    </header>
    <p className="page-location">{pageTitles[route.path]}</p>
    {connected && activeJob.run && <div className="notice warning active-job" role="status"><span>{jobTypeLabel(activeJob.run.jobType)} çalışması #{activeJob.run.runId} aktif. Yeni veri çekimi bu iş tamamlanınca açılır.</span><button className="small-button" onClick={showActiveRun}>Çalışmayı göster</button></div>}
    {connected && activeJob.status === 'checking' && <p className="muted small" role="status">Aktif çalışma kontrol ediliyor…</p>}
    {connected && activeJob.error && <div className="notice warning active-job" role="alert"><span>Aktif çalışma bilgisi doğrulanamadı. {activeJob.error}</span><button className="small-button" onClick={() => activeJob.refresh()}>Durumu yenile</button></div>}
    {!connected && connection !== 'checking' && <p className="notice warning" role="status">Backend bağlantısı kurulamadı. Backend’i çalıştırıp bağlantıyı yenileyin.</p>}
    {cardSection && <PlayerCardTabs route={route} />}
    <PlayerNavigationContext value={{ seasonEndYear: route.query.seasonEndYear, returnTo: routeHref(route.path, route.query), onNavigate: route.navigate }}>
    {route.path === paths.players && <PlayersPage {...props} />}
    {cardSection?.kind === 'annual' && <Suspense fallback={<p className="empty" role="status">Sabit sezon kartları yükleniyor…</p>}><AnnualPlayerCardsPage key={cardMode} {...props} mode={cardMode} /></Suspense>}
    {cardSection?.kind === 'daily' && <Suspense fallback={<p className="empty" role="status">Günlük kartlar yükleniyor…</p>}><DailyPlayerCardsPage key={cardMode} {...props} mode={cardMode} /></Suspense>}
    {cardSection?.kind === 'historical' && <Suspense fallback={<p className="empty" role="status">Tarihsel veri seti ekranı yükleniyor…</p>}><HistoricalPlayerCardsPage key={cardMode} {...props} mode={cardMode} /></Suspense>}
    {route.path === paths.playerDetail && <PlayerDetailPage {...props} />}
    {route.path === paths.teams && <TeamsPage {...props} />}
    {route.path === paths.teamDetail && <TeamDetailPage {...props} draftCache={layoutDraftCache.current} />}
    {route.path === paths.gameDetail && <GameDetailPage {...props} />}
    {route.path === paths.scrapeBoxScores && <BoxScoreScrapePage {...props} activeJob={activeJob} />}
    {route.path === paths.scrapeDepthCharts && <Suspense fallback={<p className="empty" role="status">Veri çekme ekranı yükleniyor…</p>}><DepthChartScrapePage {...props} activeJob={activeJob} /></Suspense>}
    {route.path === paths.reviews && <ReviewPage {...props} draftCache={draftCache.current} sourceDraftCache={sourceDraftCache.current} onChanged={() => {}} />}
    {route.path === paths.boxScores && <BoxScoreListPage {...props} />}
    {route.path === paths.halftimeOdds && <Suspense fallback={<p className="empty" role="status">Devre arası ekranı yükleniyor…</p>}>
      <HalftimeOddsPage {...props} draftCache={halftimeDraftCache.current} />
    </Suspense>}
    {route.path === paths.h2MinutesModel && <Suspense fallback={<p className="empty" role="status">H2 süre modeli ekranı yükleniyor…</p>}>
      <H2MinutesModelPage {...props} />
    </Suspense>}
    {route.path === paths.h2Comparisons && <Suspense fallback={<p className="empty" role="status">Karşılaştırma yükleniyor…</p>}><H2ComparisonsPage {...props} /></Suspense>}
    {route.path === paths.h2ModelMethods && <Suspense fallback={<p className="empty" role="status">Model açıklamaları yükleniyor…</p>}><H2ModelMethodsPage /></Suspense>}
    {route.path === paths.reports && <Suspense fallback={<p className="empty" role="status">Raporlar yükleniyor…</p>}><ReportsPage {...props} /></Suspense>}
    {route.path === paths.depthCharts && <DepthChartListPage {...props} />}
    {depthDetail && <DepthChartDetailPage {...props} draftCache={layoutDraftCache.current} />}
    </PlayerNavigationContext>
    <footer className="app-footer">Yalnızca normal sezon · Basketball Reference / NBA.com / ESPN</footer>
  </main></div>;
}
