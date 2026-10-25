import { useEffect, useMemo, useRef, useState } from 'react';
import { date, integer, madeAttempted, minutes, participation, season } from '../format.js';
import { paths, parseRoute, routeHref } from '../routes.js';
import { acceptPlayerSeasonResponse, coverageText, playerExtraColumns, playerGameQuery, playerSeasonPatch, playerSelection, playerStat, playerSummaryColumns, samePlayerSelection, teamEvidence } from '../players.js';
import Pagination from '../components/Pagination.jsx';

function ProfileLink({ path, query, onNavigate, children, className = 'detail-link' }) {
  return <a className={className} href={routeHref(path, query)} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); onNavigate(path, query);
  }}>{children}</a>;
}
function SummaryTable({ rows, label, extra = false }) {
  const columns = [...playerSummaryColumns, ...(extra ? playerExtraColumns : [])];
  return <div className="table-scroll"><table className="stats-table player-summary-table" aria-label={label}><thead><tr><th>Dönem</th>{columns.map(([label, key, title]) => <th key={key} title={title}>{label}</th>)}<th>Veri kapsamı</th></tr></thead><tbody>{rows.map(([label, summary]) => <tr key={label}><th>{label}</th>{columns.map(([, key]) => <td key={key}>{playerStat(summary, key)}</td>)}<td className="player-coverage-cell">{coverageText(summary)}</td></tr>)}</tbody></table></div>;
}
const gameColumns = [
  ['MIN', row => minutes(row.secondsPlayed)], ['PTS', row => integer(row.pts)], ['REB', row => integer(row.trb)], ['AST', row => integer(row.ast)],
];
const extraGameColumns = [
  ['FG', row => madeAttempted(row.fgm, row.fga)], ['3P', row => madeAttempted(row.fg3m, row.fg3a)], ['FT', row => madeAttempted(row.ftm, row.fta)],
  ...[['ORB', 'orb'], ['DRB', 'drb'], ['STL', 'stl'], ['BLK', 'blk'], ['TOV', 'tov'], ['PF', 'pf'], ['+/−', 'plusMinus']].map(([label, field]) => [label, row => integer(row[field])]),
];
export default function PlayerDetailPage({ api, connected, query, onQueryChange, onNavigate }) {
  const { playerId, seasonEndYear, teamSeasonId, page, pageSize } = query;
  const selection = useMemo(() => playerSelection(query), [playerId, seasonEndYear, teamSeasonId, page, pageSize]);
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [expandedGames, setExpandedGames] = useState(false);
  const heading = useRef(null), focusedPlayer = useRef(null);
  useEffect(() => {
    setError('');
    if (!connected || !playerId) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    if (!seasonEndYear) {
      api.teams(controller.signal).then(value => { if (!controller.signal.aborted) onQueryChange(playerSeasonPatch(value.defaultSeasonEndYear), { replace: true }); })
        .catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    } else {
      api.playerSeason(playerId, seasonEndYear, { teamSeasonId, page, pageSize }, controller.signal).then(value => {
        if (controller.signal.aborted) return;
        acceptPlayerSeasonResponse(value, selection);
        const last = Math.max(1, Math.ceil(value.gameLog.total / value.gameLog.pageSize));
        if (page > last) { onQueryChange({ page: last }, { replace: true }); return; }
        setSnapshot({ selection, value });
      }).catch(cause => { if (!controller.signal.aborted) setError(cause.status === 404 ? 'Bu oyuncu bulunamadı.' : cause.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }
    return () => controller.abort();
  }, [api, connected, playerId, seasonEndYear, teamSeasonId, page, pageSize, selection, revision, onQueryChange]);
  const data = snapshot && samePlayerSelection(snapshot.selection, selection, false) ? snapshot.value : null;
  useEffect(() => {
    if (!data || focusedPlayer.current === playerId) return;
    heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: 'start' });
    focusedPlayer.current = playerId;
  }, [data, playerId]);
  const metadata = snapshot?.value.player.playerId === playerId ? snapshot.value : null;
  const options = metadata?.availableSeasons || [];
  const seasons = seasonEndYear && !options.some(item => item.seasonEndYear === Number(seasonEndYear)) ? [{ seasonEndYear: Number(seasonEndYear), label: season(seasonEndYear) }, ...options] : options;
  const back = query.returnTo ? parseRoute(query.returnTo) : { path: paths.players, query: { seasonEndYear } };
  const backLabel = back.path === paths.teamDetail ? 'Takım sayfasına dön' : back.path === paths.gameDetail ? 'Maça dön' : back.path === paths.depthChartDetail ? 'Depth chart’a dön' : back.path === paths.boxScores ? 'Box-Scores’a dön' : 'Oyunculara dön';
  const columns = [...gameColumns, ...(expandedGames ? extraGameColumns : [])];
  return <>
    <section className="panel player-heading" aria-labelledby="player-title">
      <div className="section-heading"><div><p className="eyebrow">OYUNCU PROFİLİ</p><h2 id="player-title" ref={heading} tabIndex={-1}>{metadata?.player.fullName || 'Oyuncu'}</h2><p className="muted small">{seasonEndYear ? season(seasonEndYear) : 'Sezon seçiliyor…'} · {data?.positions.length ? data.positions.join(' · ') : 'Pozisyon bilgisi yok'}</p></div><ProfileLink path={back.path} query={back.query} onNavigate={onNavigate} className="secondary-button detail-link">{backLabel}</ProfileLink></div>
      <div className="player-season-controls"><label>Sezon<select value={seasonEndYear} disabled={!metadata} onChange={event => onQueryChange(playerSeasonPatch(event.target.value))}>{seasons.map(item => <option key={item.seasonEndYear} value={item.seasonEndYear}>{item.label || season(item.seasonEndYear)}</option>)}</select></label>
        <label>Takım<select value={teamSeasonId || ''} disabled={!data || loading} onChange={event => onQueryChange({ teamSeasonId: Number(event.target.value) || null, page: 1 })}><option value="">Bütün takımlar</option>{metadata?.availableTeams.filter(team => team.seasonEndYear === Number(seasonEndYear)).map(team => <option key={team.teamSeasonId} value={team.teamSeasonId}>{team.name}</option>)}</select></label>
        <button className="text-button" disabled={!connected || loading} onClick={() => setRevision(value => value + 1)}>Profili yenile</button>
      </div>
      {data && <div className="player-profile-teams">{data.teams.length ? data.teams.map(team => <div key={team.teamSeasonId}><strong>{team.name}</strong><span className="muted small">{teamEvidence(team)}{team.depthChartFetchedAt ? ` · ${date(team.depthChartFetchedAt)}` : ''}</span></div>) : <p className="muted small">Bu sezonda takım kaydı yok.</p>}</div>}
      {!playerId && <p className="empty">Players sayfasından bir oyuncu seçin.</p>}{loading && <p className="muted small" role="status">Oyuncu, özetler ve maçlar yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    </section>
    {data && <div className="player-season-content" aria-busy={loading}>
      <section className="panel" aria-labelledby="player-summary-title"><div className="section-heading"><div><h2 id="player-summary-title">Sezon performansı</h2><p className="muted small">{season(data.selectedSeasonEndYear)} · {teamSeasonId ? data.availableTeams.find(team => team.teamSeasonId === teamSeasonId)?.name : 'Bütün takımlar'}</p></div></div>
        <div className="player-metric-grid">{playerSummaryColumns.map(([label, field, title]) => <div className="player-metric" key={field}><span title={title}>{label}</span><strong>{playerStat(data.seasonSummary, field)}</strong><small>{title}</small></div>)}</div>
        <details className="player-extra-stats"><summary>Top çalma, blok ve top kaybı</summary><div className="player-metric-grid player-metric-grid-extra">{playerExtraColumns.map(([label, field, title]) => <div className="player-metric" key={field}><span>{label}</span><strong>{playerStat(data.seasonSummary, field)}</strong><small>{title}</small></div>)}</div></details>
        <p className="muted small">{coverageText(data.seasonSummary)}{data.latestGameDate && ` Son maç kaydı: ${date(data.latestGameDate)}.`}</p>
        {data.seasonSummary.gamesMissingBasicBoxscore > 0 && <p className="notice warning">{data.seasonSummary.gamesMissingBasicBoxscore} oynanmış maçın temel istatistik kaydı eksik. Tam hesaplanamayan alanlar — gösterilir.</p>}
        <p className="muted small legend">Ortalamalar oynanan maçlardan hesaplanır; DNP/inactive dahil edilmez. — veri yok veya hesaplanamıyor; gerçek sıfır 0’dır. Yüzdeler toplam isabet / toplam deneme üzerinden hesaplanır.</p>
      </section>
      <section className="panel" aria-labelledby="player-form-title"><h2 id="player-form-title">Yakın dönem karşılaştırması</h2><p className="muted small">Son 5 ve son 10, seçili sezon ve takımdaki oynanmış maçları kapsar; aşağıdaki sayfalamadan bağımsızdır.</p><SummaryTable rows={[["Sezon", data.seasonSummary], ["Son 5 maç", data.last5], ["Son 10 maç", data.last10]]} label="Sezon ve son maçların ortalamaları" extra /></section>
      <section className="panel" aria-labelledby="player-games-title"><div className="section-heading"><div><h2 id="player-games-title">Maç maç veriler <span className="count">{season(data.selectedSeasonEndYear)}</span></h2><p className="muted small">Tamamlanan normal sezon maçları · yeniden eskiye · DNP/inactive kayıtları dahil</p></div><button className="secondary-button" aria-pressed={expandedGames} onClick={() => setExpandedGames(value => !value)}>{expandedGames ? 'Temel istatistikler' : 'Bütün istatistikler'}</button></div>
        {data.gameLog.items.length > 0 ? <div className="table-scroll"><table className="games-table player-game-log" aria-label="Oyuncunun maç maç istatistikleri"><thead><tr><th>Tarih</th><th>Takım</th><th>Rakip</th><th>Saha</th><th>İlk beş</th>{columns.map(([label]) => <th key={label}>{label}</th>)}<th><span className="sr-only">Maç detayı</span></th></tr></thead><tbody>{data.gameLog.items.map(row => <tr key={row.gameId}>
          <td>{date(row.gameDate)}</td><td>{row.teamCode || row.teamName}</td><td>{row.opponentName}</td><td>{row.neutralSite ? 'Tarafsız' : row.side === 'home' ? 'Ev' : row.side === 'away' ? 'Dep.' : '—'}</td><td>{row.isStarter == null ? '—' : row.isStarter ? 'Evet' : 'Hayır'}</td>
          {row.participationStatus !== 'played' ? <td colSpan={columns.length} className="no-data">{participation[row.participationStatus] || row.statusRaw || 'Oynamadı'}{row.statusRaw && row.statusRaw !== participation[row.participationStatus] && <small className="muted"> · {row.statusRaw}</small>}</td> : columns.map(([label, format]) => <td key={label}>{format(row)}</td>)}
          <td><ProfileLink path={paths.gameDetail} query={playerGameQuery({ ...query, ...snapshot.selection }, row.gameId)} onNavigate={onNavigate} className="small-button detail-link">View details<span className="sr-only"> · {date(row.gameDate)} {row.opponentName}</span></ProfileLink></td>
        </tr>)}</tbody></table></div> : <p className="empty">Bu seçimde kayıtlı maç yok.</p>}
        <Pagination data={data.gameLog} loading={loading} pageSizes={[10, 25, 50]} onPage={value => onQueryChange({ page: value })} onPageSize={value => onQueryChange({ page: 1, pageSize: value })} />
      </section>
      <section className="panel" aria-labelledby="player-history-title"><h2 id="player-history-title">Sezon geçmişi</h2><p className="muted small">Bütün takımların sezon geneli ortalamaları. Bir sezon seçerek profili güncelleyebilirsiniz.</p>{data.seasonHistory.length > 0 ? <div className="table-scroll"><table className="stats-table player-history" aria-label="Oyuncunun sezon geçmişi"><thead><tr><th>Sezon</th>{playerSummaryColumns.map(([label, key]) => <th key={key}>{label}</th>)}<th>Veri kapsamı</th></tr></thead><tbody>{data.seasonHistory.map(item => <tr key={item.seasonEndYear} className={item.seasonEndYear === data.selectedSeasonEndYear ? 'selected-season-row' : undefined}><th><button className="text-button" aria-current={item.seasonEndYear === data.selectedSeasonEndYear ? 'true' : undefined} onClick={() => onQueryChange(playerSeasonPatch(item.seasonEndYear))}>{item.label || season(item.seasonEndYear)}</button></th>{playerSummaryColumns.map(([, field]) => <td key={field}>{playerStat(item.summary, field)}</td>)}<td className="player-coverage-cell">{coverageText(item.summary)}</td></tr>)}</tbody></table></div> : <p className="empty">Kayıtlı sezon geçmişi yok.</p>}</section>
    </div>}
  </>;
}
