import { useEffect, useMemo, useState } from 'react';
import { season } from '../format.js';
import { teamEvidence } from '../players.js';
import Pagination from '../components/Pagination.jsx';
import PlayerName from '../components/PlayerName.jsx';

export default function PlayersPage({ api, connected, query, onQueryChange }) {
  const { seasonEndYear, teamSeasonId, search, page, pageSize } = query;
  const selection = useMemo(() => ({ seasonEndYear, teamSeasonId, search, page, pageSize }), [seasonEndYear, teamSeasonId, search, page, pageSize]);
  const [snapshot, setSnapshot] = useState(null);
  const [filters, setFilters] = useState({ seasonEndYear, teamSeasonId, search });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setError('');
    if (!connected) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    api.players(selection, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (page > last) { onQueryChange({ page: last }, { replace: true }); return; }
      setSnapshot({ selection, value });
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, selection, page, revision, onQueryChange]);
  const metadata = snapshot?.value;
  const data = snapshot?.selection === selection ? snapshot.value : null;
  const selectedYear = seasonEndYear || metadata?.selectedSeasonEndYear || '';
  useEffect(() => { setFilters({ seasonEndYear: String(selectedYear), teamSeasonId, search }); }, [selectedYear, teamSeasonId, search]);
  return <section className="panel players-page" aria-labelledby="players-title" aria-busy={loading}>
    <div className="section-heading"><div><p className="eyebrow">OYUNCULAR</p><h2 id="players-title">Players</h2><p className="muted small">Sezon performansı, son maçlar ve oyuncu geçmişi.</p></div><button className="text-button" disabled={!connected || loading} onClick={() => setRevision(value => value + 1)}>Listeyi yenile</button></div>
    <form className="review-filters player-list-filters" onSubmit={event => { event.preventDefault(); onQueryChange({ ...filters, page: 1 }); }}>
      <label>Oyuncu<input type="search" value={filters.search} maxLength={100} placeholder="Oyuncu adı" onChange={event => setFilters({ ...filters, search: event.target.value })} /></label>
      <label>Sezon<select value={filters.seasonEndYear} disabled={!metadata} onChange={event => onQueryChange({ seasonEndYear: event.target.value, search: filters.search, teamSeasonId: null, page: 1 })}>{metadata?.availableSeasons.map(item => <option key={item.seasonEndYear} value={item.seasonEndYear}>{item.label || season(item.seasonEndYear)}</option>)}</select></label>
      <label>Takım<select value={filters.teamSeasonId || ''} disabled={!metadata || loading} onChange={event => setFilters({ ...filters, teamSeasonId: Number(event.target.value) || null })}><option value="">Bütün takımlar</option>{metadata?.availableTeams.map(team => <option key={team.teamSeasonId} value={team.teamSeasonId}>{team.name}</option>)}</select></label>
      <button className="secondary-button" type="submit" disabled={!connected || loading}>Filtrele</button>
    </form>
    {error && <p className="notice danger" role="alert">{error}</p>}
    {data && data.items.length > 0 && <div className="table-scroll"><table className="games-table player-list-table" aria-label="Oyuncular"><thead><tr><th>Oyuncu</th><th>Sezon</th><th>Takım kayıtları</th><th>Pozisyonlar</th></tr></thead><tbody>{data.items.map(player => <tr key={player.playerId}>
      <th><PlayerName playerId={player.playerId} name={player.fullName} seasonEndYear={data.selectedSeasonEndYear} /></th><td>{season(data.selectedSeasonEndYear)}</td>
      <td>{player.teams.length ? player.teams.map(team => <div className="player-team-evidence" key={team.teamSeasonId}><span>{team.name}</span><small className="muted">{teamEvidence(team)}</small></div>) : '—'}</td>
      <td>{player.positions.length ? player.positions.join(' · ') : <span className="muted">—</span>}</td>
    </tr>)}</tbody></table></div>}
    {loading && <p className="empty" role="status">Oyuncular yükleniyor…</p>}
    {!loading && data?.items.length === 0 && <p className="empty">Bu filtrelerde oyuncu kaydı yok.</p>}
    <Pagination data={data} loading={loading} onPage={value => onQueryChange({ page: value })} onPageSize={value => onQueryChange({ page: 1, pageSize: value })} />
    <p className="muted small legend">Her oyuncu tek kimlikle listelenir. Takım ve pozisyonlar seçili sezonun maç/kaynak depth chart kayıtlarından gelir; manuel kart yerleşimleri profili değiştirmez.</p>
  </section>;
}
