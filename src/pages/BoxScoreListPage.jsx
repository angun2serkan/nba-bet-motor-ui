import { useEffect, useMemo, useState } from 'react';
import { date, season } from '../format.js';
import { reviewLabels } from '../reviews.js';
import { paths } from '../routes.js';
import GameDetails from '../components/GameDetails.jsx';
import Pagination from '../components/Pagination.jsx';
import GameSources from '../components/GameSources.jsx';
import { providerLabels } from '../sourceImports.js';

const dataLabels = { available: 'Veri var', partial: 'Kısmi veri', missing: 'Veri yok' };
export default function BoxScoreListPage({ api, connected, query, onQueryChange, onNavigate }) {
  const { seasonEndYear, team, fromDate, toDate, dataStatus, reviewStatus, provider, page, pageSize, gameId, scopeNo, sourceImportId } = query;
  const listQuery = useMemo(() => ({ seasonEndYear, team, fromDate, toDate, dataStatus, reviewStatus, provider, page, pageSize }), [seasonEndYear, team, fromDate, toDate, dataStatus, reviewStatus, provider, page, pageSize]);
  const [filters, setFilters] = useState(listQuery);
  const [data, setData] = useState(null);
  const [options, setOptions] = useState({ seasons: [], teams: [] });
  const [optionsError, setOptionsError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => { setFilters(listQuery); }, [listQuery]);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); setOptionsError('');
    api.boxScoreFilterOptions({ seasonEndYear }, controller.signal).then(value => { if (!controller.signal.aborted) setOptions(value); })
      .catch(error => { if (error.name !== 'AbortError') setOptionsError(error.message); });
    return () => controller.abort();
  }, [api, connected, seasonEndYear, revision]);
  useEffect(() => {
    setData(null); setError('');
    if (!connected) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    api.boxScores(listQuery, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (page > last) { onQueryChange({ page: last }, { replace: true }); return; }
      setData(value);
    }).catch(error => { if (error.name !== 'AbortError') setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, listQuery, onQueryChange, revision]);
  useEffect(() => {
    setDetail(null); setDetailError(''); setDetailLoading(false);
    if (!connected || !gameId) return;
    const controller = new AbortController(); setDetailLoading(true);
    api.game(gameId, scopeNo, controller.signal).then(value => { if (!controller.signal.aborted) setDetail(value); })
      .catch(error => { if (error.name !== 'AbortError') setDetailError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [api, connected, gameId, scopeNo, revision]);
  const change = (field, value) => setFilters(previous => ({ ...previous, [field]: value }));
  const selected = data?.items.find(row => row.gameId === gameId) || {
    gameId, gameDate: detail?.game.gameDate,
    awayTeam: detail?.teams.find(row => row.side === 'away')?.name, homeTeam: detail?.teams.find(row => row.side === 'home')?.name,
    awayScore: detail?.teams.find(row => row.side === 'away')?.reportedScore, homeScore: detail?.teams.find(row => row.side === 'home')?.reportedScore,
  };
  const teamOptions = [...new Map(options.teams.map(row => [row.brefCode, row])).values()];
  return <>
    <section className="panel" aria-labelledby="box-scores-title" aria-busy={loading}>
      <div className="section-heading"><div><h2 id="box-scores-title">Box-Scores</h2><p className="muted small">Her satır bir normal sezon maçı. Veri durumu, kullanılan maç toplamı takım istatistiklerini gösterir; inceleme durumu ayrıca belirtilir.</p></div><button className="text-button" disabled={loading || !connected} onClick={() => setRevision(value => value + 1)}>Listeyi yenile</button></div>
      <form className="review-filters" onSubmit={event => { event.preventDefault(); if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) { setError('Başlangıç tarihi bitiş tarihinden sonra olamaz.'); return; } onQueryChange({ ...filters, page: 1, gameId: null, scopeNo: 0, sourceImportId: null }); }}>
        <label>Sezon<select value={filters.seasonEndYear} onChange={event => change('seasonEndYear', event.target.value)}><option value="">Tümü</option>{seasonEndYear && !options.seasons.some(row => String(row.seasonEndYear) === seasonEndYear) && <option value={seasonEndYear}>{season(seasonEndYear)}</option>}{options.seasons.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{row.label || season(row.seasonEndYear)}</option>)}</select></label>
        <label>Takım<input type="search" maxLength={100} list="box-score-teams" value={filters.team} onChange={event => change('team', event.target.value)} placeholder="Takım adı veya kodu" /></label>
        <datalist id="box-score-teams">{teamOptions.map(row => <option key={row.brefCode} value={row.brefCode}>{row.name}</option>)}</datalist>
        <label>Başlangıç · NBA maç günü<input type="date" value={filters.fromDate} onChange={event => change('fromDate', event.target.value)} /></label>
        <label>Bitiş · NBA maç günü<input type="date" min={filters.fromDate || undefined} value={filters.toDate} onChange={event => change('toDate', event.target.value)} /></label>
        <label>Kaynak kaydı<select value={filters.provider} onChange={event => change('provider', event.target.value)}><option value="">Tümü</option>{Object.entries(providerLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Veri durumu<select value={filters.dataStatus} onChange={event => change('dataStatus', event.target.value)}><option value="">Tümü</option>{Object.entries(dataLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>İnceleme<select value={filters.reviewStatus} onChange={event => change('reviewStatus', event.target.value)}><option value="">Tümü</option><option value="none">İnceleme yok</option>{['pending', 'draft', 'approved'].map(value => <option key={value} value={value}>{reviewLabels[value]}</option>)}</select></label>
        <button className="secondary-button" disabled={!connected}>Filtrele</button>
        <button className="text-button" type="button" onClick={() => onNavigate(paths.boxScores, {})}>Temizle</button>
      </form>
      {optionsError && <p className="notice warning filter-options-error" role="alert">Filtre seçenekleri yüklenemedi. {optionsError}</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      <p className="muted small">Kaynak filtresi, o kaynaktan kaydı bulunan maçları seçer. Kullanılan istatistiklerin kaynağını değiştirmez; aynı maç iki kaynakta da bulunsa tek satırdır.</p>
      {data?.items.length > 0 && <div className="table-scroll"><table className="games-table" aria-label="Box-score maçları"><thead><tr><th>Sezon</th><th>NBA maç günü</th><th>Deplasman</th><th className="center">Skor</th><th>Ev sahibi</th><th>Veri</th><th>Kaynaklar</th><th>İnceleme</th><th></th></tr></thead><tbody>{data.items.map(row => <tr key={row.gameId} className={gameId === row.gameId ? 'selected-row' : ''}>
        <td>{season(row.seasonEndYear)}</td><td>{date(row.gameDate)}</td><td>{row.awayTeam || '—'} <small className="muted">{row.awayBrefCode}</small></td><td className="center score">{row.awayScore ?? '—'} – {row.homeScore ?? '—'}</td><td>{row.homeTeam || '—'} <small className="muted">{row.homeBrefCode}</small></td>
        <td><span className={`badge ${row.dataStatus === 'available' ? 'success' : row.dataStatus === 'partial' ? 'warning' : 'neutral'}`}>{dataLabels[row.dataStatus]}</span></td>
        <td><span className="source-badges">{(row.sources || []).map(source => <span key={source} className="badge neutral">{providerLabels[source] || source}</span>)}{!row.sources?.length && '—'}</span></td>
        <td>{row.reviewId ? <button className="text-button" onClick={() => onNavigate(paths.reviews, { reviewId: row.reviewId })}>{reviewLabels[row.reviewStatus] || row.reviewStatus}</button> : '—'}</td>
        <td><button className="small-button" aria-pressed={gameId === row.gameId} aria-label={`${row.awayTeam} ve ${row.homeTeam} maçını göster`} onClick={() => onQueryChange({ gameId: row.gameId, scopeNo: 0, sourceImportId: null })}>Göster</button></td>
      </tr>)}</tbody></table></div>}
      {loading && <p className="empty" role="status">Maçlar yükleniyor…</p>}
      {!loading && data?.items.length === 0 && <p className="empty">Bu filtrelerde maç kaydı yok.</p>}
      <Pagination data={data} loading={loading} onPage={page => onQueryChange({ page })} onPageSize={pageSize => onQueryChange({ pageSize, page: 1 })} />
    </section>
    {gameId && <><button className="text-button" onClick={() => onQueryChange({ gameId: null, scopeNo: 0, sourceImportId: null })}>Maç detayını kapat</button><GameDetails game={selected} detail={detail} scopes={detail?.scopes || []} scopeNo={scopeNo} onScope={scopeNo => onQueryChange({ scopeNo })} loading={detailLoading} error={detailError} onOpenReview={reviewId => onNavigate(paths.reviews, { reviewId })} /><GameSources api={api} connected={connected} gameId={gameId} sourceImportId={sourceImportId} onSourceChange={sourceImportId => onQueryChange({ sourceImportId })} onNavigate={onNavigate} /></>}
  </>;
}
