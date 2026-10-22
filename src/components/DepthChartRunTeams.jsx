import { useEffect, useState } from 'react';
import { integer, season } from '../format.js';
import { canRetryDepthTarget, canRetryDiscovery, depthLabels, depthTone } from '../depthCharts.js';

export default function DepthChartRunTeams({ api, run, blocked, retrying, onRetry, onShowTeam }) {
  const [group, setGroup] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const version = JSON.stringify([run.progress, run.status]);
  useEffect(() => { setGroup('all'); setPage(1); setData(null); }, [run.runId]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    api.depthRunTeams(run.runId, group, page, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (page > last) { setPage(last); return; }
      setData(value);
    }).catch(err => { if (err.name !== 'AbortError') setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, run.runId, group, page, version, refresh]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const retryable = run.status !== 'running' && ((run.progress?.failedTargets || 0) > 0 || run.seasons.some(canRetryDiscovery));
  return <section className="panel" aria-labelledby="depth-run-teams-title"><div className="section-heading"><h2 id="depth-run-teams-title">Çalışmanın takım hedefleri</h2><button className="text-button" disabled={loading} onClick={() => setRefresh(value => value + 1)}>Listeyi yenile</button></div>
    <div className="run-game-controls"><fieldset className="radio-options"><legend>Depth chart hedef listesi</legend>{[['all', 'Tümü'], ['saved', 'Kaydedilenler'], ['unsaved', 'Kaydedilemeyenler']].map(([value, label]) => <label key={value}><input name="depth-run-group" type="radio" checked={group === value} onChange={() => { setGroup(value); setPage(1); setData(null); }} />{label}</label>)}</fieldset>{retryable && <button className="secondary-button" disabled={blocked || retrying} onClick={() => onRetry({})}>{retrying ? 'Başlatılıyor…' : 'Eksik keşif ve chart’ları yeniden dene'}</button>}</div>
    {error && <p className="notice danger" role="alert">{error}</p>}
    {data?.items.length ? <><div className="table-scroll"><table className="games-table"><thead><tr><th>Sezon</th><th>Takım</th><th>Durum</th><th>Kaynak / açıklama</th><th></th></tr></thead><tbody>{data.items.map(({ team, attempt, sourceUrl }) => <tr key={team.teamSeasonId}><td>{season(team.seasonEndYear)}</td><td>{team.teamName}</td><td><span className={`badge ${depthTone(attempt.status)}`}>{depthLabels[attempt.status] || attempt.status}</span></td><td className="game-error">{attempt.errorText || '—'}{attempt.errorCode && <small className="muted">{attempt.errorCode}</small>}<a href={sourceUrl} target="_blank" rel="noreferrer" className="source-link">Kaynak sayfa</a></td><td>{run.status !== 'running' && canRetryDepthTarget(attempt) ? <button className="small-button" disabled={blocked || retrying} onClick={() => onRetry({ teamSeasonId: team.teamSeasonId })} aria-label={`${team.teamName} chart çekimini yeniden dene`}>Yeniden dene</button> : team.hasChart ? <button className="small-button" onClick={() => onShowTeam(team)}>Kaydı göster</button> : null}</td></tr>)}</tbody></table></div><div className="pagination"><button className="secondary-button" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Önceki</button><span className="muted small">{page} / {pages} · {integer(data.total)} hedef</span><button className="secondary-button" disabled={loading || page >= pages} onClick={() => setPage(value => value + 1)}>Sonraki</button></div></> : <p className="empty" role="status">{loading ? 'Takım hedefleri yükleniyor…' : run.progress?.totalTargets == null ? 'Takım keşfi sürüyor; doğrulanan hedefler burada görünecek.' : 'Bu grupta takım hedefi yok.'}</p>}
  </section>;
}
