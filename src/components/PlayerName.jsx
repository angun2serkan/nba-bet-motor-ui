// Canonical identity stays separate from a source name or depth-chart card identity.
// A future player route can be added here without changing tables or card storage.
export default function PlayerName({ playerId, name }) {
  return <span className="canonical-player-name" data-player-id={playerId || undefined}>{name || '—'}</span>;
}
