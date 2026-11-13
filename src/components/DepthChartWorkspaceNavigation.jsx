import { useEffect, useState } from 'react';
import { paths } from '../routes.js';
import { season } from '../format.js';
import { nextDepthReview } from '../depthReview.js';

export default function DepthChartWorkspaceNavigation({ api, connected, year, teamSeasonId, query, onNavigate, revision = 0, disabled }) {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!connected || !year) return;
    const controller = new AbortController(); setError('');
    api.depthReviews(year, controller.signal).then(value => { if (!controller.signal.aborted) setSnapshot(value); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [api, connected, year, revision]);
  const data = Number(year) === snapshot?.seasonEndYear ? snapshot : null;
  const items = data?.items || [];
  const index = items.findIndex(row => row.team.teamSeasonId === teamSeasonId);
  const next = nextDepthReview(items, teamSeasonId);
  const open = team => team && onNavigate(paths.depthChartDetail, { ...query, seasonEndYear: team.seasonEndYear, teamSeasonId: team.teamSeasonId, versionId: null });
  return <div className="depth-workspace-nav">
    {data && <>
      <div className="depth-workspace-navigation"><label>Sezon<select value={year} disabled={disabled} onChange={event => onNavigate(paths.depthCharts, { seasonEndYear: event.target.value })}>{data.seasons.map(item => <option key={item.seasonEndYear} value={item.seasonEndYear}>{item.label || season(item.seasonEndYear)}</option>)}</select></label><label>Takım<select value={teamSeasonId || ''} disabled={disabled} onChange={event => open(items.find(row => row.team.teamSeasonId === Number(event.target.value))?.team)}>{index < 0 && <option value={teamSeasonId || ''}>Takım seçin</option>}{items.map(({ team, review }) => <option key={team.teamSeasonId} value={team.teamSeasonId}>{team.teamName}{review.status === 'reviewed' ? ' · ✓' : ''}</option>)}</select></label></div>
      <div className="depth-workspace-stepper"><button className="secondary-button" disabled={disabled || index <= 0} onClick={() => open(items[index - 1]?.team)}>Önceki takım</button><button className="secondary-button" disabled={disabled || index < 0 || index >= items.length - 1} onClick={() => open(items[index + 1]?.team)}>Sonraki takım</button><button className="secondary-button" disabled={disabled || !next} onClick={() => open(next)}>Sonraki kontrol edilmemiş takım</button><span className="muted small">{data.summary.reviewed}/{data.summary.total} takım kontrol edildi</span></div>
    </>}
    {error && <p className="notice warning" role="alert">Takım geçişleri yüklenemedi. {error}</p>}
  </div>;
}
