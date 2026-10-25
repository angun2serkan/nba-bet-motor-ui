import { useEffect, useMemo, useRef, useState } from 'react';
import { date, season } from '../format.js';
import { paths, routeHref } from '../routes.js';
import { acceptTeamSeasonResponse, teamSelection } from '../teams.js';
import Pagination from '../components/Pagination.jsx';
import DepthChartDetailPage from './DepthChartDetailPage.jsx';

export default function TeamDetailPage({ api, connected, query, onQueryChange, onNavigate, draftCache }) {
  const { franchiseId, seasonEndYear, page, pageSize } = query;
  const selection = useMemo(() => teamSelection(query), [franchiseId, seasonEndYear, page, pageSize]);
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const localCache = useRef(new Map());
  const cache = draftCache || localCache.current;
  const reload = () => setRevision(value => value + 1);
  useEffect(() => {
    setError('');
    if (!connected || !franchiseId) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    const baselines = new Map([...cache].map(([id, editor]) => [id, editor.baseline]));
    if (!seasonEndYear) {
      api.teams(controller.signal).then(value => { if (!controller.signal.aborted) onQueryChange({ seasonEndYear: String(value.defaultSeasonEndYear), page: 1 }, { replace: true }); })
        .catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    } else {
      api.teamSeason(franchiseId, seasonEndYear, { page, pageSize }, controller.signal).then(value => {
        if (controller.signal.aborted) return;
        acceptTeamSeasonResponse(value, selection, cache, baselines);
        const last = Math.max(1, Math.ceil(value.games.total / value.games.pageSize));
        if (page > last) { onQueryChange({ page: last }, { replace: true }); return; }
        setSnapshot({ selection, value });
      }).catch(cause => { if (!controller.signal.aborted) setError(cause.status === 404 ? 'Bu takım veya sezon bulunamadı.' : cause.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }
    return () => controller.abort();
  }, [api, connected, franchiseId, seasonEndYear, page, pageSize, selection, cache, revision, onQueryChange]);
  // During pagination the last complete snapshot remains visible; season changes hide both sections together.
  const data = snapshot?.selection.franchiseId === franchiseId && snapshot?.selection.seasonEndYear === seasonEndYear ? snapshot.value : null;
  const selectedSeasons = data?.availableSeasons || [];
  const seasons = data && !selectedSeasons.some(item => item.seasonEndYear === Number(seasonEndYear))
    ? [{ seasonEndYear: Number(seasonEndYear), label: season(seasonEndYear) }, ...selectedSeasons] : selectedSeasons;
  return <>
    <section className="panel team-heading" aria-labelledby="team-title">
      <div className="section-heading"><div><p className="eyebrow">TAKIM SAYFASI</p><h2 id="team-title">{data?.team.name || 'Takım'}</h2><p className="muted small">{seasonEndYear ? season(seasonEndYear) : 'Sezon seçiliyor…'} · Depth chart ve maçlar aynı sezona aittir.</p></div><button className="secondary-button" onClick={() => onNavigate(paths.teams)}>Takımlara dön</button></div>
      <div className="team-season-controls"><label>Sezon<select value={seasonEndYear} disabled={!data || loading} onChange={event => onQueryChange({ seasonEndYear: event.target.value, page: 1, versionId: null })}>{seasons.map(item => <option key={item.seasonEndYear} value={item.seasonEndYear}>{item.label || season(item.seasonEndYear)}</option>)}</select></label><button className="text-button" disabled={!connected || loading} onClick={reload}>Sayfayı yenile</button></div>
      {!franchiseId && <p className="empty">Takımlar sayfasından bir takım seçin.</p>}
      {loading && <p className="muted small" role="status">Takım, depth chart ve maçlar yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    </section>
    {data && <div className="team-season-content" aria-busy={loading}>
      <DepthChartDetailPage api={api} connected={connected} query={{ ...query, teamSeasonId: data.team.teamSeasonId }} onQueryChange={onQueryChange} onNavigate={onNavigate} draftCache={cache} suppliedLayout={data.depthChart} suppliedLoading={loading} onReload={reload} compact />
      <section className="panel" aria-labelledby="team-games-title"><div className="section-heading"><div><h2 id="team-games-title">Maçlar <span className="count">{season(data.selectedSeasonEndYear)}</span></h2><p className="muted small">Tamamlanan normal sezon maçları · yeniden eskiye</p></div></div>
        {data.games.items.length ? <div className="table-scroll"><table className="games-table team-games-table" aria-label={`${data.team.name} sezon maçları`}><thead><tr><th>Tarih</th><th>Rakip</th><th>Saha</th><th>Skor</th><th>Sonuç</th><th><span className="sr-only">Maç detayı</span></th></tr></thead><tbody>{data.games.items.map(game => {
          const detailQuery = { ...query, ...snapshot.selection, gameId: game.gameId, scopeNo: 0, sourceImportId: null };
          return <tr key={game.gameId}><td>{date(game.gameDate)}</td><td>{game.opponentName}</td><td>{game.side === 'home' ? 'Ev sahibi' : 'Deplasman'}</td><td className="score">{game.teamScore ?? '—'} – {game.opponentScore ?? '—'}{game.overtimeCount > 0 && <small className="muted"> · {game.overtimeCount} UZ</small>}</td><td><span className={`badge ${game.result === 'W' ? 'success' : game.result === 'L' ? 'danger' : 'neutral'}`}>{game.result === 'W' ? 'Galibiyet' : game.result === 'L' ? 'Mağlubiyet' : '—'}</span></td><td><a className="small-button detail-link" href={routeHref(paths.gameDetail, detailQuery)} onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); onNavigate(paths.gameDetail, detailQuery); }}>View details<span className="sr-only"> · {date(game.gameDate)} {game.opponentName}</span></a></td></tr>;
        })}</tbody></table></div> : <p className="empty">Bu sezonda kayıtlı tamamlanmış maç yok.</p>}
        <Pagination data={data.games} loading={loading} pageSizes={[5, 10, 25]} onPage={value => onQueryChange({ page: value })} onPageSize={value => onQueryChange({ page: 1, pageSize: value })} />
      </section>
    </div>}
  </>;
}
