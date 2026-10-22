import { useEffect, useState } from 'react';
import { integer, season } from '../format.js';
import { depthLabels, depthTone, timestamp } from '../depthCharts.js';
import DepthChartDetails from './DepthChartDetails.jsx';

export default function DepthChartRecords({ api, coverage, revision }) {
  const [filters, setFilters] = useState({ seasonEndYear: '', team: '', state: '' });
  const [query, setQuery] = useState({ ...filters, page: 1, pageSize: 50 });
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    api.depthCharts(query, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (query.page > last) { setQuery(previous => ({ ...previous, page: last })); return; }
      setData(value); setSelected(previous => previous ? value.items.find(row => row.teamSeasonId === previous.teamSeasonId) || null : null);
    }).catch(err => { if (err.name !== 'AbortError') setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, query, revision]);
  const unknown = coverage.filter(row => (query.seasonEndYear === '' || row.seasonEndYear === Number(query.seasonEndYear)) && row.expectedTeamCount == null);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return <>
    <section className="panel" aria-labelledby="depth-records-title"><h2 id="depth-records-title">Takım depth chart kayıtları</h2>
      <form className="review-filters" onSubmit={event => { event.preventDefault(); setSelected(null); setData(null); setQuery({ ...filters, page: 1, pageSize: 50 }); }}>
        <label>Sezon<select value={filters.seasonEndYear} onChange={event => setFilters({ ...filters, seasonEndYear: event.target.value })}><option value="">Tümü</option>{coverage.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{season(row.seasonEndYear)}</option>)}</select></label>
        <label>Takım<input value={filters.team} onChange={event => setFilters({ ...filters, team: event.target.value })} placeholder="Takım adı veya kodu" /></label>
        <label>Veri durumu<select value={filters.state} onChange={event => setFilters({ ...filters, state: event.target.value })}><option value="">Tümü</option><option value="saved">Veri var</option><option value="missing">Veri yok</option><option value="failed">Son deneme hatalı</option></select></label><button className="secondary-button" type="submit">Filtrele</button>
      </form>
      {unknown.length > 0 && <p className="notice warning">{unknown.map(row => season(row.seasonEndYear)).join(', ')} için tam takım kataloğu henüz doğrulanmadı. Liste şu anda bilinen takımları içerir; eksiksiz lig listesi sayılmaz.</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      {data?.items.length ? <><div className="table-scroll"><table className="games-table"><thead><tr><th>Sezon</th><th>Takım</th><th>Chart</th><th>Oyuncu</th><th>Son başarılı çekim</th><th>Son deneme</th><th></th></tr></thead><tbody>{data.items.map(row => <tr key={row.teamSeasonId} className={selected?.teamSeasonId === row.teamSeasonId ? 'selected-row' : ''}><td>{season(row.seasonEndYear)}</td><td>{row.teamName} <small className="muted">{row.brefCode}</small></td><td><span className={`badge ${row.hasChart ? 'success' : 'neutral'}`}>{row.hasChart ? 'Veri var' : 'Veri yok'}</span></td><td>{row.hasChart ? integer(row.playerCount) : '—'}</td><td>{timestamp(row.lastSuccessfulFetchedAt)}</td><td className="game-error">{row.lastAttempt ? <span className={`badge ${depthTone(row.lastAttempt.status)}`}>{depthLabels[row.lastAttempt.status] || row.lastAttempt.status}</span> : 'Henüz çekilmedi'}{row.lastAttempt?.errorText && <small className="depth-error">{row.lastAttempt.errorText}</small>}</td><td><button className="small-button" onClick={() => setSelected(row)} aria-label={`${row.teamName} ${season(row.seasonEndYear)} depth chart göster`}>Göster</button></td></tr>)}</tbody></table></div><div className="pagination"><button className="secondary-button" disabled={loading || query.page <= 1} onClick={() => setQuery(previous => ({ ...previous, page: previous.page - 1 }))}>Önceki</button><span className="muted small">{query.page} / {pages} · {integer(data.total)} takım</span><button className="secondary-button" disabled={loading || query.page >= pages} onClick={() => setQuery(previous => ({ ...previous, page: previous.page + 1 }))}>Sonraki</button></div></> : <p className="empty" role="status">{loading ? 'Takımlar yükleniyor…' : 'Bu filtrelerde takım kaydı yok.'}</p>}
      {loading && data?.items.length > 0 && <p className="form-help" role="status">Liste güncelleniyor…</p>}
    </section>
    {selected && <DepthChartDetails key={selected.teamSeasonId} api={api} team={selected} revision={revision} />}
  </>;
}
