import { useEffect, useRef, useState } from 'react';
import { paths } from '../routes.js';
import { isCardArchive, isCardManagement } from '../cardWorkspace.js';

const scrapePages = [[paths.scrapeBoxScores, 'Box-score çekimi', 'B'], [paths.scrapeDepthCharts, 'Depth chart çekimi', 'D'], [paths.reviews, 'Review', 'R']];
export default function Sidebar({ route, collapsed, onCollapse }) {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const [open, setOpen] = useState(false);
  const panel = useRef(null);
  const opener = useRef(null);
  const closeButton = useRef(null);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 800px)');
    const sync = event => { setMobile(event.matches); setOpen(false); };
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useEffect(() => { setOpen(false); }, [route.path, route.query.franchiseId, route.query.playerId]);
  useEffect(() => {
    if (!mobile || !open) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; closeButton.current?.focus();
    const trap = event => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); return; }
      if (event.key !== 'Tab') return;
      const focusable = [...panel.current.querySelectorAll('button, a[href]')].filter(node => !node.disabled && node.getClientRects().length > 0);
      const first = focusable[0], last = focusable.at(-1);
      if (event.shiftKey && (document.activeElement === first || !panel.current.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !panel.current.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', trap); if (previous?.isConnected) previous.focus(); else opener.current?.focus(); };
  }, [mobile, open]);
  function link(event, path) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); route.navigate(path); setOpen(false);
  }
  const playersActive = [paths.players, paths.playerDetail].includes(route.path) || route.path === paths.gameDetail && route.query.returnTo?.startsWith('#/players');
  const teamsActive = [paths.teams, paths.teamDetail].includes(route.path) || route.path === paths.gameDetail && !playersActive;
  return <>
    <button className="mobile-menu-toggle" ref={opener} aria-label="Ana menüyü aç" aria-expanded={open} aria-controls="app-sidebar" onClick={() => setOpen(true)}>☰</button>
    {mobile && open && <div className="sidebar-backdrop" onPointerDown={() => setOpen(false)} aria-hidden="true" />}
    <aside id="app-sidebar" className={`sidebar ${collapsed && !mobile ? 'sidebar-collapsed' : ''} ${open ? 'sidebar-open' : ''}`} ref={panel}
      role={mobile && open ? 'dialog' : undefined} aria-modal={mobile && open ? true : undefined} aria-label="Ana menü" inert={mobile && !open ? true : undefined}>
      <div className="sidebar-brand"><span className="brand-mark" aria-hidden="true">N</span><span className="sidebar-label">NBA Bet Motor</span></div>
      <button className="sidebar-collapse" onClick={onCollapse} aria-label={collapsed ? 'Sol menüyü genişlet' : 'Sol menüyü daralt'} aria-expanded={!collapsed} aria-controls="sidebar-navigation"><span aria-hidden="true">{collapsed ? '›' : '‹'}</span><span className="sidebar-label">Menüyü daralt</span></button>
      <button className="sidebar-mobile-close" ref={closeButton} onClick={() => setOpen(false)} aria-label="Ana menüyü kapat">✕ <span>Kapat</span></button>
      <nav id="sidebar-navigation" aria-label="Sayfalar"><div className="sidebar-section"><p className="sidebar-section-label">Veri yönetimi</p>
        {scrapePages.map(([path, label, icon]) => <a key={path} href={route.href(path)} onClick={event => link(event, path)} aria-current={route.path === path ? 'page' : undefined} title={collapsed ? `Scrape · ${label}` : undefined}><span className="sidebar-icon" aria-hidden="true">{icon}</span><span className="sidebar-label">{label}</span></a>)}
        <a href={route.href(paths.annualCards)} onClick={event => link(event, paths.annualCards)} aria-current={isCardManagement(route.path) ? 'page' : undefined} title={collapsed ? 'Kart üretimi' : undefined}><span className="sidebar-icon" aria-hidden="true">K</span><span className="sidebar-label">Kart üretimi</span></a>
      </div><a className="sidebar-teams" href={route.href(paths.teams)} onClick={event => link(event, paths.teams)} aria-current={teamsActive ? 'page' : undefined} title={collapsed ? 'Teams' : undefined}><span className="sidebar-icon" aria-hidden="true">T</span><span className="sidebar-label">Teams</span></a><a href={route.href(paths.players)} onClick={event => link(event, paths.players)} aria-current={playersActive ? 'page' : undefined} title={collapsed ? 'Players' : undefined}><span className="sidebar-icon" aria-hidden="true">P</span><span className="sidebar-label">Players</span></a><a className="sidebar-card-link" href={route.href(paths.annualCardArchive)} onClick={event => link(event, paths.annualCardArchive)} aria-current={isCardArchive(route.path) ? 'page' : undefined} title={collapsed ? 'Oyuncu kartları' : undefined}><span className="sidebar-icon" aria-hidden="true">K</span><span className="sidebar-label">Oyuncu kartları</span></a>
        <a href={route.href(paths.depthCharts)} onClick={event => link(event, paths.depthCharts)} aria-current={[paths.depthCharts, paths.depthChartDetail].includes(route.path) ? 'page' : undefined} title={collapsed ? 'Depth Charts' : undefined}>
          <span className="sidebar-icon" aria-hidden="true">D</span><span className="sidebar-label">Depth Charts</span>
        </a>
        <a href={route.href(paths.halftimeOdds)} onClick={event => link(event, paths.halftimeOdds)}
          aria-current={route.path === paths.halftimeOdds ? 'page' : undefined} title={collapsed ? 'Devre Arası Oranları' : undefined}>
          <span className="sidebar-icon" aria-hidden="true">O</span><span className="sidebar-label">Devre Arası Oranları</span>
        </a>
        <div className="sidebar-section"><p className="sidebar-section-label">Modeller</p>
          <a href={route.href(paths.h2MinutesModel)} onClick={event => link(event, paths.h2MinutesModel)}
            aria-current={route.path === paths.h2MinutesModel ? 'page' : undefined} title={collapsed ? 'H2 süre modeli' : undefined}>
            <span className="sidebar-icon" aria-hidden="true">M</span><span className="sidebar-label">H2 süre modeli</span>
          </a>
          <a href={route.href(paths.h2Comparisons)} onClick={event => link(event, paths.h2Comparisons)} aria-current={route.path === paths.h2Comparisons ? 'page' : undefined} title={collapsed ? 'Model Karşılaştırma' : undefined}>
            <span className="sidebar-icon" aria-hidden="true">≋</span><span className="sidebar-label">Model Karşılaştırma</span>
          </a>
          <a href={route.href(paths.h2ModelMethods)} onClick={event => link(event, paths.h2ModelMethods)} aria-current={route.path === paths.h2ModelMethods ? 'page' : undefined} title={collapsed ? 'Model açıklamaları' : undefined}>
            <span className="sidebar-icon" aria-hidden="true">ƒ</span><span className="sidebar-label">Model açıklamaları</span>
          </a>
        </div>
        <a href={route.href(paths.reports)} onClick={event => link(event, paths.reports)} aria-current={route.path === paths.reports ? 'page' : undefined} title={collapsed ? 'Reports' : undefined}>
          <span className="sidebar-icon" aria-hidden="true">R</span><span className="sidebar-label">Reports</span>
        </a>
      </nav>

      <p className="sidebar-bottom sidebar-label">Takımlar, maçlar ve kadrolar</p>
    </aside>
  </>;
}
