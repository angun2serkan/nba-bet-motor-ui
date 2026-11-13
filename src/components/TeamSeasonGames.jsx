import { useEffect, useState } from 'react';
import { date, season } from '../format.js';
import { paths, routeHref } from '../routes.js';
import Pagination from './Pagination.jsx';

export default function TeamSeasonGames({ api, connected, query, teamName, onQueryChange, onNavigate }) {
  const { franchiseId, seasonEndYear, page, pageSize } = query;
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!connected || !franchiseId || !seasonEndYear) return;
    const controller = new AbortController(); setLoading(true); setError('');
    api.teamGames(franchiseId, seasonEndYear, { page, pageSize }, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (page > last) { onQueryChange({ page: last }, { replace: true }); return; }
      if (value.page !== page || value.pageSize !== pageSize) throw new Error('Maç listesi seçilen sayfayla eşleşmiyor.');
      setSnapshot({ franchiseId, seasonEndYear, value });
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, franchiseId, seasonEndYear, page, pageSize, onQueryChange, revision]);
  const data = snapshot?.franchiseId === franchiseId && snapshot?.seasonEndYear === seasonEndYear ? snapshot.value : null;
  return <section className="panel" aria-labelledby="team-games-title" aria-busy={loading}>
    <div className="section-heading"><div><h2 id="team-games-title">Maçlar <span className="count">{season(seasonEndYear)}</span></h2><p className="muted small">Tamamlanan normal sezon maçları · yeniden eskiye</p></div><button className="text-button" disabled={loading || !connected} onClick={() => setRevision(value => value + 1)}>Maçları yenile</button></div>
    {loading && <p role="status" className="muted small">Maçlar yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    {data?.items.length ? <div className="table-scroll"><table className="games-table team-games-table" aria-label={`${teamName} sezon maçları`}><thead><tr><th>Tarih</th><th>Rakip</th><th>Saha</th><th>Skor</th><th>Sonuç</th><th><span className="sr-only">Maç detayı</span></th></tr></thead><tbody>{data.items.map(game => {
      const detailQuery = { ...query, page: data.page, pageSize: data.pageSize, gameId: game.gameId, scopeNo: 0, sourceImportId: null };
      return <tr key={game.gameId}><td>{date(game.gameDate)}</td><td>{game.opponentName}</td><td>{game.side === 'home' ? 'Ev sahibi' : 'Deplasman'}</td><td className="score">{game.teamScore ?? '—'} – {game.opponentScore ?? '—'}{game.overtimeCount > 0 && <small className="muted"> · {game.overtimeCount} UZ</small>}</td><td><span className={`badge ${game.result === 'W' ? 'success' : game.result === 'L' ? 'danger' : 'neutral'}`}>{game.result === 'W' ? 'Galibiyet' : game.result === 'L' ? 'Mağlubiyet' : '—'}</span></td><td><a className="small-button detail-link" href={routeHref(paths.gameDetail, detailQuery)} onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); onNavigate(paths.gameDetail, detailQuery); }}>Maçı incele<span className="sr-only"> · {date(game.gameDate)} {game.opponentName}</span></a></td></tr>;
    })}</tbody></table></div> : data && <p className="empty">Bu sezonda kayıtlı tamamlanmış maç yok.</p>}
    {data && <Pagination data={data} loading={loading} pageSizes={[5, 10, 25]} onPage={value => onQueryChange({ page: value })} onPageSize={value => onQueryChange({ page: 1, pageSize: value })} />}
  </section>;
}
