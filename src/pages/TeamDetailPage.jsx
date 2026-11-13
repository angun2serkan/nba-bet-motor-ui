import { useEffect, useState } from 'react';
import { season } from '../format.js';
import { paths } from '../routes.js';
import DepthChartDetailPage from './DepthChartDetailPage.jsx';
import TeamSeasonGames from '../components/TeamSeasonGames.jsx';

export default function TeamDetailPage({ api, connected, query, onQueryChange, onNavigate, draftCache }) {
  const { franchiseId, seasonEndYear } = query;
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!connected || !franchiseId) return;
    const controller = new AbortController(); setLoading(true); setError('');
    const load = async () => {
      if (!seasonEndYear) {
        const value = await api.teams(controller.signal);
        if (!controller.signal.aborted) onQueryChange({ seasonEndYear: String(value.defaultSeasonEndYear), page: 1 }, { replace: true });
        return;
      }
      const value = await api.teamSeasonSummary(franchiseId, seasonEndYear, controller.signal);
      if (controller.signal.aborted) return;
      if (value.team.franchiseId !== Number(franchiseId) || value.selectedSeasonEndYear !== Number(seasonEndYear) || value.team.seasonEndYear !== Number(seasonEndYear))
        throw new Error('Takım ve sezon yanıtı seçiminizle eşleşmiyor.');
      setSnapshot({ franchiseId, seasonEndYear, value });
    };
    load().catch(cause => { if (!controller.signal.aborted) setError(cause.status === 404 ? 'Bu takım veya sezon bulunamadı.' : cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, franchiseId, seasonEndYear, revision, onQueryChange]);
  const data = snapshot?.franchiseId === franchiseId && snapshot?.seasonEndYear === seasonEndYear ? snapshot.value : null;
  const selectedSeasons = data?.availableSeasons || [];
  const seasons = data && !selectedSeasons.some(item => item.seasonEndYear === Number(seasonEndYear))
    ? [{ seasonEndYear: Number(seasonEndYear), label: season(seasonEndYear) }, ...selectedSeasons] : selectedSeasons;
  return <>
    <section className="panel team-heading" aria-labelledby="team-title">
      <div className="section-heading"><div><p className="eyebrow">TAKIM SAYFASI</p><h2 id="team-title">{data?.team.name || 'Takım'}</h2><p className="muted small">{seasonEndYear ? season(seasonEndYear) : 'Sezon seçiliyor…'} · Depth chart ve maçlar aynı sezona aittir.</p></div><button className="secondary-button" onClick={() => onNavigate(paths.teams)}>Takımlara dön</button></div>
      <div className="team-season-controls"><label>Sezon<select value={seasonEndYear} disabled={!data || loading} onChange={event => onQueryChange({ seasonEndYear: event.target.value, page: 1, versionId: null })}>{seasons.map(item => <option key={item.seasonEndYear} value={item.seasonEndYear}>{item.label || season(item.seasonEndYear)}</option>)}</select></label><button className="text-button" disabled={!connected || loading} onClick={() => setRevision(value => value + 1)}>Takım bilgisini yenile</button></div>
      {!franchiseId && <p className="empty">Takımlar sayfasından bir takım seçin.</p>}
      {loading && <p className="muted small" role="status">Takım bilgisi yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    </section>
    {data && <div className="team-season-content">
      <DepthChartDetailPage api={api} connected={connected} query={{ ...query, teamSeasonId: data.team.teamSeasonId }} onQueryChange={onQueryChange} onNavigate={onNavigate} draftCache={draftCache} compact />
      <TeamSeasonGames api={api} connected={connected} query={query} teamName={data.team.name} onQueryChange={onQueryChange} onNavigate={onNavigate} />
    </div>}
  </>;
}
