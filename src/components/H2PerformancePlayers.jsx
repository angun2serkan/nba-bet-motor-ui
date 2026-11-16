import { useCallback, useState } from 'react';
import { date, integer, number, ratio } from '../format.js';
import { deviationGroups } from '../h2Deviations.js';
import { performanceDeviation, statLabels, validPerformancePlayer, windowName } from '../h2Performance.js';
import { roleLabel, roleTime } from '../h2Roles.js';
import { h2SeasonLabel, validH2Page } from '../h2TestDefinitions.js';
import { signed } from '../h2Trends.js';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import Pagination from './Pagination.jsx';

const sources = {card:'Maç öncesi oyuncu kartı', stint:'Bu takımdaki önceki maçlar', reconstructed:'Önceki maçların H1 kayıtları', mixed:'Kart ve önceki H1 kayıtları'};
const selectedWindow = {all:0,season:0,last5:5,last10:10,last20:20};
function PlayerEvidence({ detail, cardWindow }) {
  const { player, metricKeys, actualH2Seconds } = detail;
  const [size,setSize] = useState(selectedWindow[cardWindow]);
  const window = player.windows.find(w => w.size === size);
  return <>
    <p>{date(player.gameDate)} · {deviationGroups[player.group]} · {roleLabel(player.role)}</p>
    <dl className="h2-report-metrics">
      {[['Güncel H1',player.h1Seconds],['Temel H2 tahmini',player.baseSeconds],['Ham istatistiklerle H2 tahmini',player.rawSeconds],
        ['Kişisel sapmalarla H2 tahmini',player.deviationSeconds],['Ham + sapma H2 tahmini',player.combinedSeconds],
        ['Gerçekleşen H2',actualH2Seconds]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{roleTime(value)}</dd></div>)}
    </dl>
    <label className="h2-role-filter">İstatistikleri karşılaştıracağın dönem<select aria-label="Oyuncunun kart dönemi" value={size} onChange={e => setSize(Number(e.target.value))}>
      {[0,5,10,20].map(s => <option key={s} value={s}>{windowName(s)}</option>)}</select></label>
    <p className="form-help">Beklenen H1 = bu maçın ilk yarı dakikası × geçmiş H1 dakikası başına üretim. Sapma, gerçekleşen eksi beklenendir. Bu dönem için kullanılan kaynak {sources[window.source]?.toLocaleLowerCase('tr') || window.source}.</p>
    <div className="table-scroll"><table className="games-table" aria-label="Oyuncunun gerçekleşen ve beklenen ilk yarı istatistikleri">
      <thead><tr><th>İstatistik</th><th>Gerçekleşen H1</th><th>Beklenen H1</th><th>Sapma</th><th>Geçmiş H1 dakika başına</th><th>Geçerli geçmiş maç</th></tr></thead>
      <tbody>{metricKeys.map((key,i) => <tr key={key}><th scope="row">{statLabels[key]}</th><td>{integer(player.observed[i])}</td>
        <td>{number(window.expected[i])}</td><td>{signed(performanceDeviation(player.observed[i],window.expected[i]))}</td>
        <td>{ratio(window.perMinute[i])}</td><td>{integer(window.support[i])}</td></tr>)}</tbody>
    </table></div>
    <p className="form-help">Çizgi, hesaplanamayan değeri gösterir. Kişisel üretim hızı için en az 12 dakika geçerli H1 geçmişi gerekir.</p>
  </>;
}
function PlayerList({ report, api, reportYear }) {
  const [year,setYear] = useState(reportYear === 'all' ? report.seasons[0].seasonEndYear : Number(reportYear));
  const [draft,setDraft] = useState(''), [search,setSearch] = useState(''), [page,setPage] = useState(1), [size,setSize] = useState(25);
  const [selected,setSelected] = useState(null);
  const load = useCallback(async signal => {
    const data = await api.h2PerformancePlayers(report.id,{seasonEndYear:year,page,pageSize:size,search},signal);
    if (!validH2Page(data,page,size,r => Number.isSafeInteger(r?.gameId) && Number.isSafeInteger(r?.playerId) && Number.isSafeInteger(r?.teamSeasonId)))
      throw new Error('Oyuncu listesi seçilen sayfayla eşleşmiyor.');
    return data;
  },[api,report.id,year,page,size,search]);
  const readPlayer = useCallback(async signal => {
    const detail = await api.h2PerformancePlayer(report.id,year,selected.gameId,selected.playerId,signal);
    if (!validPerformancePlayer(detail,selected,year)) throw new Error('Oyuncu istatistikleri seçilen maçla eşleşmiyor.');
    return detail;
  },[api,report.id,year,selected]);
  if (selected) return <section className="h2-snapshot-drill">
    <div className="h2-snapshot-bar"><h4>{selected.playerName || 'Oyuncu #' + selected.playerId}</h4>
      <button className="secondary-button" type="button" onClick={() => setSelected(null)}>Oyuncu-maç listesine dön</button></div>
    <H2ArchiveRead load={readPlayer}>{detail => <PlayerEvidence detail={detail} cardWindow={report.cardWindow} />}</H2ArchiveRead>
  </section>;
  return <section className="h2-snapshot-drill">
    <form className="h2-role-fields" onSubmit={e => {e.preventDefault();setSearch(draft.trim());setPage(1);}}>
      <label className="h2-role-filter">Oyuncu-maç sezonu<select aria-label="Oyuncu-maç sezonu" value={year} onChange={e => {setYear(Number(e.target.value));setPage(1);}}>
        {report.seasons.map(s => <option key={s.seasonEndYear} value={s.seasonEndYear}>{h2SeasonLabel(s.seasonEndYear)}</option>)}</select></label>
      <label className="h2-role-filter">Oyuncu adı veya numarası<input type="search" value={draft} maxLength={80} onChange={e=>setDraft(e.target.value)} /></label>
      <button className="secondary-button" type="submit">Oyuncuyu ara</button>
    </form>
    <H2ArchiveRead load={load}>{data => data.items.length ? <><div className="table-scroll"><table className="games-table" aria-label="R08 oyuncu-maç listesi"><thead>
      <tr><th>Maç günü</th><th>Oyuncu</th><th>Güncel H1</th><th>Ham + sapma H2 tahmini</th><th>Gerçekleşen H2</th><th></th></tr></thead>
      <tbody>{data.items.map(p=><tr key={p.gameId+'-'+p.playerId}><td>{date(p.gameDate)}</td><th scope="row">{p.playerName || 'Oyuncu #' + p.playerId}</th>
        <td>{roleTime(p.h1Seconds)}</td><td>{roleTime(p.combinedSeconds)}</td><td>{roleTime(p.actualH2Seconds)}</td>
        <td><button type="button" className="small-button" onClick={()=>setSelected(p)}>H1 istatistiklerini incele</button></td></tr>)}</tbody></table></div>
      <Pagination data={data} pageSizes={[10,25,50]} onPage={setPage} onPageSize={n=>{setSize(n);setPage(1);}} /></> : <p className="empty">Bu seçimde oyuncu-maç bulunamadı.</p>}</H2ArchiveRead>
  </section>;
}
export default function H2PerformancePlayers(props) {
  const [open,setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>Oyuncunun H1 istatistiklerini incele</summary>
    {open && <PlayerList key={props.reportYear} {...props} />}</details>;
}
