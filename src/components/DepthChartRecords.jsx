import { useEffect, useMemo, useRef, useState } from 'react';
import { integer, season } from '../format.js';
import { depthLabels, depthListQuery, depthProviderLabel, depthTone, timestamp } from '../depthCharts.js';
import { paths } from '../routes.js';
import Pagination from './Pagination.jsx';

export default function DepthChartRecords({ api, coverage, query, onQueryChange, onNavigate, revision = 0 }) {
  const listQuery = useMemo(() => depthListQuery(query), [query.seasonEndYear, query.team, query.state, query.page, query.pageSize]);
  const [filters, setFilters] = useState(() => ({ seasonEndYear: listQuery.seasonEndYear, team: listQuery.team, state: listQuery.state }));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const callbacks = useRef({ onQueryChange });
  callbacks.current = { onQueryChange };
  useEffect(() => {
    setFilters({ seasonEndYear: listQuery.seasonEndYear, team: listQuery.team, state: listQuery.state });
  }, [listQuery.seasonEndYear, listQuery.team, listQuery.state]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    api.depthCharts(listQuery, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (listQuery.page > last) { callbacks.current.onQueryChange({ page: last }, { replace: true }); return; }
      setData(value);
    }).catch(err => { if (err.name !== 'AbortError') setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, listQuery, revision]);
  const unknown = coverage.filter(row => (listQuery.seasonEndYear === '' || row.seasonEndYear === Number(listQuery.seasonEndYear)) && row.expectedTeamCount == null);
  return <>
    <section className="panel" aria-labelledby="depth-records-title"><h2 id="depth-records-title">Takım depth chart kayıtları</h2>
      <form className="review-filters" onSubmit={event => { event.preventDefault(); onQueryChange({ ...filters, page: 1, teamSeasonId: null, versionId: null }); }}>
        <label>Sezon<select value={filters.seasonEndYear} onChange={event => setFilters({ ...filters, seasonEndYear: event.target.value })}><option value="">Tümü</option>{coverage.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{season(row.seasonEndYear)}</option>)}</select></label>
        <label>Takım<input value={filters.team} onChange={event => setFilters({ ...filters, team: event.target.value })} placeholder="Takım adı veya kodu" /></label>
        <label>Veri durumu<select value={filters.state} onChange={event => setFilters({ ...filters, state: event.target.value })}><option value="">Tümü</option><option value="saved">Veri var</option><option value="missing">Veri yok</option><option value="failed">Son deneme hatalı</option></select></label><button className="secondary-button" type="submit">Filtrele</button>
      </form>
      {unknown.length > 0 && <p className="notice warning">{unknown.map(row => season(row.seasonEndYear)).join(', ')} için tam takım kataloğu henüz doğrulanmadı. Liste şu anda bilinen takımları içerir; eksiksiz lig listesi sayılmaz.</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      {data?.items.length ? <div className="table-scroll"><table className="games-table"><thead><tr><th>Sezon</th><th>Takım</th><th>Chart</th><th>Kaynak</th><th>Kaynakta oyuncu</th><th>Son başarılı çekim</th><th>Son deneme</th><th></th></tr></thead><tbody>{data.items.map(row => <tr key={row.teamSeasonId}><td>{season(row.seasonEndYear)}</td><td>{row.teamName} <small className="muted">{row.brefCode}</small></td><td><span className={`badge ${row.hasChart ? 'success' : 'neutral'}`}>{row.hasChart ? 'Veri var' : 'Veri yok'}</span></td><td>{depthProviderLabel(row.provider)}</td><td>{row.hasChart ? integer(row.playerCount) : '—'}</td><td>{timestamp(row.lastSuccessfulFetchedAt)}</td><td className="game-error">{row.lastAttempt ? <span className={`badge ${depthTone(row.lastAttempt.status)}`}>{depthLabels[row.lastAttempt.status] || row.lastAttempt.status}</span> : 'Henüz çekilmedi'}{row.lastAttempt?.errorText && <small className="depth-error">{row.lastAttempt.errorText}</small>}</td><td><button className="small-button" onClick={() => onNavigate(paths.depthChartDetail, { ...listQuery, teamSeasonId: row.teamSeasonId })} aria-label={`${row.teamName} ${season(row.seasonEndYear)} depth chart göster`}>Göster</button></td></tr>)}</tbody></table></div> : <p className="empty" role="status">{loading ? 'Takımlar yükleniyor…' : 'Bu filtrelerde takım kaydı yok.'}</p>}
      {data && <Pagination data={data} loading={loading} onPage={page => onQueryChange({ page, teamSeasonId: null, versionId: null })} onPageSize={pageSize => onQueryChange({ pageSize, page: 1, teamSeasonId: null, versionId: null })} />}
      {loading && data?.items.length > 0 && <p className="form-help" role="status">Liste güncelleniyor…</p>}
    </section>
  </>;
}
