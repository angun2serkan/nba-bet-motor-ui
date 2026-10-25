import { createContext, useContext } from 'react';
import { paths, routeHref } from '../routes.js';

export const PlayerNavigationContext = createContext({ seasonEndYear: '', returnTo: '', onNavigate: null });

// Only canonical IDs become profile links. A source ID or a copied card ID is never a player ID.
export default function PlayerName({ playerId, name, seasonEndYear }) {
  const context = useContext(PlayerNavigationContext);
  if (!Number.isSafeInteger(Number(playerId)) || Number(playerId) <= 0)
    return <span className="canonical-player-name">{name || '—'}</span>;
  const query = { playerId: Number(playerId), seasonEndYear: seasonEndYear || context.seasonEndYear || '', returnTo: context.returnTo || '' };
  return <a className="canonical-player-name player-profile-link" data-player-id={playerId} href={routeHref(paths.playerDetail, query)} draggable={false} onClick={event => {
    if (!context.onNavigate || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); context.onNavigate(paths.playerDetail, query);
  }}>{name || '—'}</a>;
}
