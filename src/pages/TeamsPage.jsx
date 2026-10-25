import { useEffect, useState } from 'react';
import { paths, routeHref } from '../routes.js';
import { season } from '../format.js';

export default function TeamsPage({ api, connected, onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setError('');
    if (!connected) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    api.teams(controller.signal).then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, revision]);
  return <section className="panel teams-page" aria-labelledby="teams-title" aria-busy={loading}>
    <div className="section-heading"><div><p className="eyebrow">TAKIMLAR</p><h2 id="teams-title">Teams</h2><p className="muted small">{data ? `${season(data.defaultSeasonEndYear)} · ${data.items.length} takım` : 'NBA takımları'} · Depth chart ve maçlar için bir takım seçin.</p></div><button className="text-button" disabled={!connected || loading} onClick={() => setRevision(value => value + 1)}>Listeyi yenile</button></div>
    {loading && !data && <p className="empty" role="status">Takımlar yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    {data && <ul className="team-grid">{data.items.map(team => {
      const query = { franchiseId: team.franchiseId, seasonEndYear: String(data.defaultSeasonEndYear) };
      return <li key={team.franchiseId}><a href={routeHref(paths.teamDetail, query)} onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); onNavigate(paths.teamDetail, query);
      }}><span className="team-code" aria-hidden="true">{team.brefCode}</span><span>{team.name}</span><span className="team-arrow" aria-hidden="true">↗</span></a></li>;
    })}</ul>}
    {data && !data.items.length && <p className="empty">Günümüz sezonunda kayıtlı takım bulunamadı.</p>}
    <div className="team-secondary-links"><a href={routeHref(paths.boxScores)}>Bütün Box-Scores</a><a href={routeHref(paths.depthCharts)}>Depth chart arşivi</a></div>
  </section>;
}
