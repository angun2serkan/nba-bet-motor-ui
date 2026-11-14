import H2RosterScope from './H2RosterScope.jsx';
import { useState } from 'react';
import { integer, percent } from '../format.js';
import { h2SeasonLabel } from '../h2TestDefinitions.js';
import { contextLabels, leaderLabel, roleBand, roleLabel, roleOrder, roleTime, supportLabel } from '../h2Roles.js';
import { paths, routeHref } from '../routes.js';
import H2AnalysisBrowser from './H2AnalysisBrowser.jsx';
import H2RolePlayer from './H2RolePlayer.jsx';
import './h2Role.css';

const coverage = (good, total) => total > 0 ? percent(good / total) : '—';

function GroupCoverage({ rows, name, title }) {
  return <div className="table-scroll"><table className="games-table" aria-label={title}><thead><tr>
    <th>{title}</th><th>Oyuncu-maç</th><th>Beklenti üretildi</th><th>Kapsam</th><th>Az örnek</th><th>Geçerli benzer maç yok</th><th>Eksik H1</th><th>Belirsiz kadro</th>
  </tr></thead><tbody>{rows.map(row => <tr key={row.role || row.context}><th scope="row">{name(row)}</th><td>{integer(row.playerGames)}</td>
    <td>{integer(row.covered)}</td><td>{coverage(row.covered,row.playerGames)}</td><td>{integer(row.lowSupport)}</td><td>{integer(row.noMatches)}</td>
    <td>{integer(row.missingH1)}</td><td>{integer(row.unknownContext)}</td></tr>)}</tbody></table></div>;
}
function TeamMinutes({ teams }) {
  return <div className="table-scroll"><table className="games-table" aria-label="Gerçekleşen takım ikinci yarı dakikaları"><thead><tr>
    <th>Takım</th><th>Birinci tercihler</th><th>İkinci tercihler</th><th>Diğer</th><th>Sırası bilinmeyen</th><th>Gerçekleşen toplam</th><th>120:00 farkı</th>
  </tr></thead><tbody>{teams.map(t => <tr key={t.teamSeasonId}><th scope="row">{t.teamName}</th><td>{roleTime(t.firstSeconds)}</td><td>{roleTime(t.secondSeconds)}</td>
    <td>{roleTime(t.otherSeconds)}</td><td>{roleTime(t.unrankedSeconds)}</td><td>{roleTime(t.totalSeconds)}</td>
    <td>{t.status === 'missing_target' ? (t.missingTargets ? integer(t.missingTargets) + ' eksik hedef' : 'Takım hedefi eksik') : (t.deltaSeconds > 0 ? '+' : '') + integer(t.deltaSeconds) + ' sn'}</td></tr>)}</tbody></table></div>;
}
const firstChoiceLabels = {present:'Kadroda', absent:'Kadroda yok', unknown:'Öncelik bilinmiyor', ambiguous:'Birden fazla birinci tercih'};
function FirstChoices({ rows }) {
  return <details><summary>Pozisyonlara göre birinci tercihlerin kadro durumu</summary>
    <div className="table-scroll"><table className="games-table" aria-label="Pozisyonların birinci tercihleri"><thead><tr>
      <th>Takım</th><th>Pozisyon</th><th>Birinci tercih</th><th>Durum</th><th>Maça ilk beş başladı</th><th>H1</th><th>Gerçekleşen H2</th>
    </tr></thead><tbody>{rows.map(row => <tr key={[row.teamSeasonId,row.positionCode,row.playerId].join('-')}>
      <th scope="row">{row.teamName}</th><td>{row.positionCode}</td><td>{row.playerName || (row.playerId ? 'Oyuncu #' + row.playerId : '—')}</td>
      <td>{firstChoiceLabels[row.status]}</td><td>{row.isStarter == null ? '—' : row.isStarter ? 'Evet' : 'Hayır'}</td>
      <td>{roleTime(row.h1Seconds)}</td><td>{roleTime(row.h2Seconds)}</td></tr>)}</tbody></table></div>
  </details>;
}
function Roster({ data, selectedTeam, onPlayer }) {
  const [which, setWhich] = useState('all');
  const rows = data.players.filter(p => (!selectedTeam || p.teamSeasonId === Number(selectedTeam)) && (which === 'all' || p.role === which))
    .sort((a,b) => roleOrder.indexOf(a.role) - roleOrder.indexOf(b.role) || a.teamSeasonId - b.teamSeasonId || a.rank - b.rank || a.playerName.localeCompare(b.playerName));
  return <><h4>Gerçekleşen takım dağılımı</h4><TeamMinutes teams={data.teams} />
    <p className="form-help">Normal ikinci yarıda takım süresi 120 oyuncu-dakikadır. Çok pozisyonlu oyuncular takım toplamına bir kez girer.</p>
    {data.firstChoices && <FirstChoices rows={data.firstChoices.filter(p => !selectedTeam || p.teamSeasonId === Number(selectedTeam))} />}
    <div className="h2-snapshot-bar"><h4>Oyuncular</h4><label>Depth chart grubu<select aria-label="Depth chart grubu" value={which} onChange={e => setWhich(e.target.value)}><option value="all">Tüm gruplar</option>{roleOrder.map(r => <option key={r} value={r}>{roleLabel(r)}</option>)}</select></label></div>
    {rows.length ? <div className="table-scroll"><table className="games-table" aria-label="Rol sırasına göre oyuncular"><thead><tr><th>Oyuncu</th><th>Takımdaki öncelik</th><th>Önündeki oyuncu</th><th>H1</th><th>Benzer maç</th><th>H2 beklentisi</th><th>Gerçekleşen H2</th><th></th></tr></thead>
      <tbody>{rows.map(p => <tr key={p.playerId}><th scope="row">{p.playerName}<small>{p.teamName}</small></th><td>{roleLabel(p.role)}<small>{p.primaryPosition}</small></td><td>{leaderLabel(p)}</td>
        <td>{roleTime(p.h1Seconds)}</td><td>{integer(p.matches)}</td><td>{roleTime(p.expectedH2Seconds)}<small>{supportLabel(p.status)}</small></td><td>{roleTime(p.h2Seconds)}</td>
        <td><button className="small-button" aria-label={p.playerName + ' süre analizini aç'} onClick={() => onPlayer(p)}>İncele</button></td></tr>)}</tbody></table></div>
      : <p className="empty">Bu grupta kayıt yok.</p>}
  </>;
}

function SeasonCoverage({ season }) {
  const [open, setOpen] = useState(false);
  const total = season.teamTotals;
  const observed = total.observed;
  return <div className="h2-role-season-coverage"><button className="text-button" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Sezon kırılımını kapat' : 'Sezonun rol ve kadro kırılımını göster'}</button>
    {open && <><GroupCoverage rows={season.roles} name={r => roleLabel(r.role)} title="Depth chart grubu" />
      <h4>İkinci tercihlerin kadro koşulları</h4><GroupCoverage rows={season.secondContexts} name={r => contextLabels[r.context] ?? '—'} title="Birinci tercih" />
      <h4>Takım sürelerinin kapsamı</h4><p>{integer(total.completeTeams)} / {integer(total.teams)} takım-maçta 120:00 doğrulandı. {integer(total.offBudgetTeams)} takım-maçta toplam farklı, {integer(total.missingTargetTeams)} takım-maçta hedef eksik.</p>
      {observed.teams > 0 && <><div className="table-scroll"><table className="games-table" aria-label="Takım-maç başına gerçekleşen H2"><thead><tr><th>Takım-maç başına gerçekleşen H2</th><th>Ortalama süre</th><th>Pay</th></tr></thead>
        <tbody>{roleOrder.map((role,i) => {
          const seconds = [observed.firstSeconds,observed.secondSeconds,observed.otherSeconds,observed.unrankedSeconds][i];
          return <tr key={role}><th scope="row">{roleLabel(role)}</th><td>{roleTime(seconds / observed.teams)}</td><td>{coverage(seconds,observed.totalSeconds)}</td></tr>;
        })}</tbody></table></div><p className="form-help">{integer(observed.teams)} takım-maçın tüm hedefleri biliniyor. Ortalama ve pay, 120:00'dan sapmalar dahil kaydedilen süreleri kullanır. En büyük mutlak fark {integer(observed.maxAbsoluteDeltaSeconds)} saniye.</p></>}
    </>}
  </div>;
}

function validPlayer(result, game, player, report, year) {
  return result?.gameId === game.gameId && result?.player?.playerId === player.playerId && result.seasonEndYear === year
    && result.toleranceSeconds === report.toleranceSeconds && result.minGames === report.minGames
    && Array.isArray(result.windows) && Array.isArray(result.points) && result.points.every(p => p.gameDate < result.gameDate);
}

export default function H2RoleReport({ value, api }) {
  const [browse, setBrowse] = useState(false);
  const candidate = value.seasons.reduce((n,s) => n + s.playerGames,0);
  const covered = value.seasons.reduce((n,s) => n + s.covered,0);
  return <section className="h2-snapshot-report h2-role-report" aria-label="R04 süre analizi raporu">
    <p className="h2-study-purpose">{value.purpose}</p>
    <H2RosterScope version={value.eligibleRosterVersion} />
    <div className="h2-role-metrics"><div><span>Benzer H1 aralığı</span><strong>{roleBand(value.toleranceSeconds)}</strong></div><div><span>Gerekli örnek</span><strong>{value.minGames} maç</strong></div>
      <div className="role-expectation"><span>Beklenti üretilebilen kayıt</span><strong>{coverage(covered,candidate)}</strong><small>{integer(covered)} / {integer(candidate)} oyuncu-maç</small></div></div>
    <div className="table-scroll"><table className="games-table" aria-label="R04 sezon kapsamı"><thead><tr><th>Sezon</th><th>Değerlendirilen maç</th><th>Yalnız geçmiş maç</th><th>Oyuncu-maç</th><th>Beklenti üretildi</th><th>Kapsam</th></tr></thead><tbody>{value.seasons.map(s => <tr key={s.seasonEndYear}><th scope="row">{h2SeasonLabel(s.seasonEndYear)}</th><td>{integer(s.games)}</td><td>{integer(s.historyOnlyGames)}</td>
      <td>{integer(s.playerGames)}</td><td>{integer(s.covered)}</td><td>{coverage(s.covered,s.playerGames)}</td></tr>)}</tbody></table></div>
    <details><summary>Hesaplama ve kaynak</summary><p>Geçerli benzer maçların H2 süreleri toplamı, bu maçların sayısına bölünür. Gerçekleşen 0:00 ortalamaya girer. Eksik hedefler kapsam sayısında ayrıca izlenir.</p>
      <p><a href={routeHref(paths.reports, {reportId:value.sourceRunId})}>Kullanılan R03 raporunu aç</a></p>
      <dl className="h2-study-definition"><div><dt>Sürüm</dt><dd>{value.version}</dd></div><div><dt>Kaynak girdi hash’i</dt><dd><code>{value.sourceInputHash}</code></dd></div><div><dt>Kaynak hedef hash’i</dt><dd><code>{value.sourceTargetHash}</code></dd></div></dl>
      {value.notes.length > 0 && <ul>{value.notes.map((note,i) => <li key={i}>{note}</li>)}</ul>}</details>
    <button className="secondary-button" type="button" aria-expanded={browse} onClick={() => setBrowse(!browse)}>{browse ? 'Maç ve oyuncu analizlerini kapat' : 'Maç ve oyuncu analizlerini aç'}</button>
    {browse && <H2AnalysisBrowser key={value.id} api={api} report={value} Roster={Roster} Player={H2RolePlayer} SeasonDetails={SeasonCoverage} validatePlayer={validPlayer} />}
  </section>;
}
