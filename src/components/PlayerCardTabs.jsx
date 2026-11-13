import { cardWorkspace, cardWorkspaces, isCardArchive } from '../cardWorkspace.js';
import '../cardWorkspace.css';

export default function PlayerCardTabs({ route }) {
  const archive = isCardArchive(route.path), current = cardWorkspace(route.path);
  if (!current) return null;
  function navigate(event, path, query = {}) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); route.navigate(path, query);
  }
  const opposite = archive ? current.manage : current.browse;
  const selection = { seasonEndYear: route.query.seasonEndYear };
  return <>
    <div className="card-workspace-switch"><div><strong>{archive ? 'Oyuncu kartları arşivi' : 'Kart üretimi'}</strong><p className="muted small">{archive ? 'Hazır kartları sezon, yayın ve oyuncuya göre incele.' : 'Kapsamı seç, üretimi başlat ve çalışmalarını takip et.'}</p></div><a className="secondary-button detail-link" href={route.href(opposite, selection)} onClick={event => navigate(event, opposite, selection)}>{archive ? 'Kart üretimine git' : 'Hazır kartları incele'}</a></div>
    <nav className="player-card-tabs" aria-label={archive ? 'Kart arşivi türleri' : 'Kart üretim türleri'}>{cardWorkspaces.map(item => {
      const path = archive ? item.browse : item.manage;
      return <a key={path} href={route.href(path, selection)} aria-current={route.path === path ? 'page' : undefined} onClick={event => navigate(event, path, selection)}><strong>{item.label}</strong><span>{archive ? item.browseDescription : item.manageDescription}</span></a>;
    })}</nav>
  </>;
}
