import { useState } from 'react';
import { date, integer, number, percent } from '../format.js';
import { roleBand, roleLabel, roleTime } from '../h2Roles.js';
import { h2SeasonLabel } from '../h2TestDefinitions.js';
import { methods, rosterContexts, signed } from '../h2Trends.js';
import { paths, routeHref } from '../routes.js';
import H2AnalysisBrowser from './H2AnalysisBrowser.jsx';
import H2TrendPlayer from './H2TrendPlayer.jsx';
import './h2Role.css';

const labeled = method => methods[method] ?? method;
function MethodResults({ rows, total }) {
  return <div className="table-scroll"><table className="games-table" aria-label="H2 tahmin hataları"><thead><tr>
    <th>Yöntem</th><th>Ölçülen oyuncu-maç</th><th>Kapsam</th><th>Ortalama mutlak hata (sn)</th><th>Ortalama imzalı hata (sn)</th>
  </tr></thead><tbody>{rows.map(m => <tr key={m.method}><th scope="row">{labeled(m.method)}</th><td>{integer(m.scored)}</td>
    <td>{percent(total ? m.scored / total : null)}</td><td>{number(m.maeSeconds)}</td><td>{signed(m.biasSeconds)}</td></tr>)}</tbody></table></div>;
}
function PairedResults({ rows }) {
  return <div className="table-scroll"><table className="games-table" aria-label="Aynı oyuncu-maçlarda hata karşılaştırması"><thead><tr>
    <th>Referans</th><th>Karşılaştırılan yöntem</th><th>Ortak oyuncu-maç</th><th>Tahmini değişen</th><th>Referans hatası (sn)</th><th>Yöntem hatası (sn)</th><th>Hata azalması (sn)</th>
  </tr></thead><tbody>{rows.map(r => <tr key={r.reference + '-' + r.candidate}><th scope="row">{labeled(r.reference)}</th><td>{labeled(r.candidate)}</td>
    <td>{integer(r.paired)}</td><td>{integer(r.changed)}</td><td>{number(r.referenceMaeSeconds)}</td><td>{number(r.candidateMaeSeconds)}</td><td>{signed(r.gainSeconds)}</td></tr>)}</tbody></table></div>;
}
function Evaluation({ report }) {
  const [year, setYear] = useState('all'), [stage, setStage] = useState('all');
  const season = report.seasons.find(s => String(s.seasonEndYear) === year);
  const scope = season?.evaluation ?? report.evaluation;
  const e = scope.transferStages.find(s => s.stage === stage) ?? scope;
  return <section><div className="h2-role-fields">
    <label>Sonuç dönemi<select value={year} onChange={event => setYear(event.target.value)}><option value="all">Dört sezon</option>
      {report.seasons.map(s => <option key={s.seasonEndYear} value={s.seasonEndYear}>{h2SeasonLabel(s.seasonEndYear)}</option>)}</select></label>
    <label>Transfer dönemi<select value={stage} onChange={event => setStage(event.target.value)}><option value="all">Tüm oyuncular</option>
      {scope.transferStages.map(s => <option key={s.stage} value={s.stage}>{s.stage === '11+' ? 'Yeni takımda 11. maç ve sonrası' : 'Yeni takımda ' + s.stage.replace('-', '–') + '. maçlar'}</option>)}</select></label>
  </div>
  <p className="form-help">{year !== 'all' ? h2SeasonLabel(year) : 'Dört sezon'} · {integer(scope.games)} maç · seçilen grupta {integer(e.playerGames)} oyuncu-maç</p>
  <h4>Aynı oyuncu-maçlarda hata değişimi</h4>
  <p className="form-help">İki yöntemin de tahmin verdiği maçlar karşılaştırılır. Örneğin +10 saniye, ortalama mutlak hatanın 10 saniye azaldığını gösterir.</p>
  <PairedResults rows={e.comparisons} />
  <details><summary>Yöntemlerin hatası ve kapsamı</summary>
    <p className="form-help">{integer(e.playerGames)} aday oyuncu-maç, {integer(e.validTargets)} geçerli H2 sonucu. Kapsam, geçerli sonuçların ne kadarında tahmin ölçüldüğünü gösterir. Pozitif imzalı hata süreyi yüksek tahmin etmek demektir.</p>
    <MethodResults rows={e.methods} total={e.validTargets} /></details>
  </section>;
}
function TrendRoster({ data, selectedTeam, onPlayer }) {
  const rows = data.players.filter(p => !selectedTeam || p.teamSeasonId === Number(selectedTeam));
  return <div className="table-scroll"><table className="games-table" aria-label="Maçın oyuncu trendleri"><thead><tr>
    <th>Oyuncu</th><th>Takım ve rol</th><th>Bu takımda kaçıncı maç?</th><th>Kadro koşulu</th><th>H1</th><th>Trend ve kadro tahmini</th><th>Gerçekleşen H2</th><th></th>
  </tr></thead><tbody>{rows.map(p => <tr key={p.playerId}><th scope="row">{p.playerName}</th><td>{p.teamName}<small>{p.primaryPosition} · {roleLabel(p.role)}</small></td>
    <td>{integer(p.teamGameNumber)}{p.isTransfer && <small>Takım değiştirdi</small>}</td><td>{rosterContexts[p.context]}</td>
    <td>{roleTime(p.h1Seconds)}</td><td>{roleTime(p.contextSeconds)}</td><td>{roleTime(p.actualH2Seconds)}</td>
    <td><button className="small-button" onClick={() => onPlayer(p)} aria-label={p.playerName + ' trendini incele'}>İncele</button></td></tr>)}</tbody></table></div>;
}
function validTrendPlayer(result, game, player, report, year) {
  return result?.seasonEndYear === year && result?.gameId === game.gameId && result?.player?.playerId === player.playerId && result.player.gameId === game.gameId && result.player.gameDate === game.gameDate
    && Array.isArray(result.windows) && result.previous5 && result.allH1 && result.similarH1 && Array.isArray(result.ahead) && Array.isArray(result.timeline) && result.timeline.every(p => p.gameDate < game.gameDate);
}
export default function H2TrendReport({ value, api }) {
  const [browse, setBrowse] = useState(false), [entry, setEntry] = useState(null);
  return <section className="h2-snapshot-report h2-role-report" aria-label="R05 trend raporu">
    <p className="h2-study-purpose">{value.purpose}</p>
    <p>H1 yakınlığı <strong>{roleBand(value.toleranceSeconds)}</strong> · En az <strong>{value.minGames} maç</strong> · Benzer roldeki oyuncuların ağırlığı <strong>{value.peerWeight} maç</strong></p>
    <Evaluation report={value} />
    <details><summary>Örnek transfer maçlarını incele</summary><div className="table-scroll"><table className="games-table" aria-label="Transfer örnekleri"><thead><tr>
      <th>Maç günü</th><th>Oyuncu</th><th>Yeni takım</th><th>Bu takımdaki maçı</th><th></th>
    </tr></thead><tbody>{value.seasons.flatMap(s => (s.transferExamples ?? []).map(p => <tr key={p.gameId + '-' + p.playerId}>
      <td>{date(p.gameDate)}</td><th scope="row">{p.playerName}</th><td>{p.teamName}</td><td>{p.teamGameNumber}.</td>
      <td><button className="small-button" onClick={() => { setEntry({...p,seasonEndYear:s.seasonEndYear}); setBrowse(true); }}>Transferi incele</button></td>
    </tr>))}</tbody></table></div></details>
    <details><summary>Hesaplama ve kaynak</summary>
      <p>Aynı sezonun daha önceki maç günleri kullanılır. Takım değiştiğinde oyuncunun rol geçmişi yeniden başlar. Kadroda olup 0:00 oynayan oyuncular hesaba girer.</p>
      <p>Yakın dönem tahmini oyuncunun bu takımdaki son 5 aday maçının H2 ortalamasıdır. Geçerli son 10 H2 süresi varsa trend tahmini bu ortalamaya son 10 maçın eğiminin üç katını ekler.</p>
      <p>Her iki kadro koşulunda yeterli benzer maç olduğunda ilgili koşulun H2 ortalamasının iki grubun birleşik ortalamasından farkı trend tahminine eklenir. Hesaplanan süre 0–24 dakika aralığında tutulur.</p>
      {value.notes?.length > 0 && <ul>{value.notes.map(note => <li key={note}>{note}</li>)}</ul>}
      <a href={routeHref(paths.reports,{reportId:value.sourceRunId})}>Kaynak R03 raporunu aç</a>
    </details>
    <button className="secondary-button" aria-expanded={browse} onClick={() => {setEntry(null);setBrowse(!browse);}}>{browse ? 'Maç ve oyuncu incelemesini kapat' : 'Maç ve oyuncu incelemesini aç'}</button>
    {browse && <H2AnalysisBrowser key={value.id + '-' + (entry?.gameId ?? '') + '-' + (entry?.playerId ?? '')}
      api={api} report={value} entry={entry} Roster={TrendRoster} Player={H2TrendPlayer} validatePlayer={validTrendPlayer} />}
  </section>;
}
