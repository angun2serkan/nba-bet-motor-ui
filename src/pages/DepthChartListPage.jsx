import { useEffect, useState } from 'react';
import { paths } from '../routes.js';
import { season } from '../format.js';
import { depthProviderLabel, timestamp } from '../depthCharts.js';
import { depthReviewLabels, depthReviewTone, filterDepthReviews, nextDepthReview } from '../depthReview.js';
import '../depthWorkspace.css';

export default function DepthChartListPage({ api, connected, query, onQueryChange, onNavigate }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState(query.team || '');
  useEffect(() => { setSearch(query.team || ''); }, [query.team]);
  const year = String(query.seasonEndYear || '');
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setLoading(true); setError('');
    api.depthReviews(year, controller.signal).then(value => { if (!controller.signal.aborted) setSnapshot({ year, value }); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, year, revision]);
  const data = snapshot?.year === year ? snapshot.value : null;
  const items = filterDepthReviews(data?.items || [], { ...query, team: search });
  const open = team => onNavigate(paths.depthChartDetail, { ...query, team: search, seasonEndYear: team.seasonEndYear, teamSeasonId: team.teamSeasonId, versionId: null });
  const next = nextDepthReview(data?.items || [], null);
  if (!connected) return <p className="notice warning">Depth chart kayıtlarını görüntülemek için backend bağlantısını yenileyin.</p>;
  return <>
    <div className="section-heading"><div><h2>Depth Charts</h2><p className="muted">Sezonu seç, takım düzenini incele ve kontrolünü kaydet.</p></div><button className="secondary-button" onClick={() => onNavigate(paths.scrapeDepthCharts)}>Veri çekimine git</button></div>
    <section className="panel depth-review-list" aria-labelledby="depth-review-list-title">
      <div className="section-heading"><h3 id="depth-review-list-title">Takım kontrol listesi</h3><button className="text-button" disabled={loading} onClick={() => { api.invalidateDepthReviews(); setRevision(value => value + 1); }}>Listeyi yenile</button></div>
      <div className="depth-workspace-filters">
        <label>Sezon<select value={year || data?.seasonEndYear || ''} disabled={!snapshot} onChange={event => onQueryChange({ seasonEndYear: event.target.value, page: 1 })}>{!snapshot && <option value="">Yükleniyor…</option>}{snapshot?.value.seasons.map(item => <option key={item.seasonEndYear} value={item.seasonEndYear}>{item.label || season(item.seasonEndYear)}</option>)}</select></label>
        <label>Takım ara<input value={search} onChange={event => setSearch(event.target.value)} onBlur={() => onQueryChange({ team: search, page: 1 }, { replace: true })} onKeyDown={event => { if (event.key === 'Enter') onQueryChange({ team: search, page: 1 }, { replace: true }); }} placeholder="Takım adı veya kodu" /></label>
        <label>Kontrol durumu<select value={query.depthReviewState || ''} onChange={event => onQueryChange({ depthReviewState: event.target.value, page: 1 })}><option value="">Tümü</option>{Object.entries(depthReviewLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Veri<select value={query.state || ''} onChange={event => onQueryChange({ state: event.target.value, page: 1 })}><option value="">Tümü</option><option value="saved">Veri var</option><option value="missing">Veri yok</option><option value="failed">Son çekim hatalı</option></select></label>
      </div>
      {data && <div className="depth-review-progress"><div><strong>{season(data.seasonEndYear)} · {data.summary.reviewed}/{data.summary.total} takım kontrol edildi</strong><p className="muted small">{data.summary.needsChanges} düzenleme gerekiyor · {data.summary.pending} kontrol edilmedi</p><progress value={data.summary.reviewed} max={Math.max(1, data.summary.total)} aria-label="Sezon kontrol ilerlemesi" /></div><button className="primary-button" disabled={!next || loading} onClick={() => open(next)}>Kontrole devam et</button></div>}
      {loading && <p role="status" className="muted">Takım özetleri yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
      {data && <div className="table-scroll"><table className="games-table"><thead><tr><th>Takım</th><th>Kaynak</th><th>Kontrol durumu</th><th>Son kontrol kaydı</th><th></th></tr></thead><tbody>{items.map(({ team, review }) => <tr key={team.teamSeasonId}>
        <td><strong>{team.teamName}</strong><small className="muted">{team.brefCode}{!team.hasChart && ' · Veri yok'}</small></td>
        <td>{team.hasChart ? depthProviderLabel(team.provider) : '—'}</td>
        <td><span className={`badge ${depthReviewTone(review.status)}`}>{depthReviewLabels[review.status]}</span>{review.isStale && <small className="muted">Düzen değişti; yeniden kontrol gerekli.</small>}</td>
        <td>{timestamp(review.updatedAt)}</td><td><button className="small-button" onClick={() => open(team)} aria-label={`${team.teamName} düzenini incele`}>İncele</button></td>
      </tr>)}</tbody></table></div>}
      {data && !items.length && <p className="empty">Bu filtrelerde takım bulunamadı.</p>}
      <p className="form-help">Kontrol, seçili sezonun kayıtlı düzenine aittir. Kaydetmek kontrolü tamamlamaz; takım sayfasında ayrıca “Kontrol edildi” seçilir.</p>
    </section>
  </>;
}
