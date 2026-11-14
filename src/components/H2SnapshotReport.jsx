import H2RosterScope from './H2RosterScope.jsx';
import { useCallback, useState } from 'react';
import { date, integer, minutes } from '../format.js';
import { h2SeasonLabel, validH2Page } from '../h2TestDefinitions.js';
import { cardSources, snapshotReason, validSnapshotGame } from '../h2Snapshots.js';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import Pagination from './Pagination.jsx';
import H2SnapshotPlayer from './H2SnapshotPlayer.jsx';
import './h2Snapshot.css';

const titleForGame = game => `${game.awayTeam || 'Deplasman'} – ${game.homeTeam || 'Ev sahibi'}`;
const teamName = (id, charts) => charts?.find(chart => chart.teamSeasonId === id)?.teamName || `Takım #${id}`;
function GameRoster({ value, onPlayer }) {
  const { game, players, depthCharts } = value;
  if (game.status === 'excluded') return <p className="notice warning">Maç kapsam dışında. {snapshotReason(game.exclusionReason)}</p>;
  const unlisted = value.unlistedRoster;
  return <>
    <p className="form-help">{integer(game.playerCount)} aday · H1’de 0:00 alan {integer(game.zeroH1Count)} oyuncu · {integer(game.validTargetCount)} geçerli H2 hedefi</p>
    <div className="table-scroll"><table className="games-table" aria-label="Devredeki aday oyuncular"><thead><tr><th>Oyuncu</th><th>Takım</th><th>H1 süresi</th><th>Maç öncesi kart</th><th>Depth chart</th><th>Gerçekleşen H2</th><th></th></tr></thead>
      <tbody>{players.map(row => <tr key={`${row.teamSeasonId}-${row.playerId}`}><th scope="row">{row.playerName}</th><td>{teamName(row.teamSeasonId, depthCharts)}</td>
        <td>{minutes(row.h1Seconds)}</td><td>{cardSources[row.cardSource] || row.cardSource || '—'}</td><td>{row.depthPositions?.map(item => `${item.positionCode} ${item.rank}`).join(' · ') || 'Sıra kaydı yok'}</td>
        <td>{minutes(row.h2Seconds)}</td><td><button className="small-button" aria-label={`${row.playerName} girdilerini incele`} onClick={() => onPlayer({ ...row, depth: depthCharts?.find(chart => chart.teamSeasonId === row.teamSeasonId) })}>İncele</button></td></tr>)}</tbody></table></div>
    <p className="form-help">0:00 kayıtlı sıfır süredir. — süre bilgisinin eksik olduğunu gösterir.</p>
    <RosterExclusions rows={unlisted} />
  </>;
}
function RosterExclusions({ rows }) {
  if (!Array.isArray(rows) || !rows.length) return null;
  return <details><summary>Aday dışı kadro kayıtları ({rows.length})</summary><ul className="h2-report-notes">{rows.map((row, i) => <li key={row.playerId ?? i}>{row.playerName ?? `Oyuncu #${row.playerId}`} · {snapshotReason(row.reason ?? 'Q1/Q2 kadro bilgisi yok')}</li>)}</ul></details>;
}
function SnapshotBrowser({ api, report }) {
  const [season, setSeason] = useState(''), [page, setPage] = useState(1), [pageSize, setPageSize] = useState(25);
  const [game, setGame] = useState(null), [player, setPlayer] = useState(null);
  const loadGames = useCallback(async signal => {
    const result = await api.h2SnapshotGames(report.id, { seasonEndYear: season, page, pageSize }, signal);
    if (!validH2Page(result, page, pageSize, row => validSnapshotGame(row) && (!season || row.seasonEndYear === Number(season))))
      throw new Error('Maç listesi seçilen sezon ve sayfayla eşleşmiyor.');
    return result;
  }, [api, report.id, season, page, pageSize]);
  const loadGame = useCallback(async signal => {
    const value = await api.h2SnapshotGame(report.id, game.gameId, signal);
    if (value?.game?.gameId !== game.gameId || !Array.isArray(value.players) || value.game.inputHash !== game.inputHash)
      throw new Error('Maç kaydı seçilen maç ve veri sürümüyle eşleşmiyor.');
    return value;
  }, [api, report.id, game]);
  const loadPlayer = useCallback(async signal => {
    const value = await api.h2SnapshotPlayer(report.id, game.gameId, player.playerId, signal);
    if (value?.playerId !== player.playerId || value.teamSeasonId !== player.teamSeasonId || !value.input || !value.target)
      throw new Error('Oyuncunun devre kaydı seçilen oyuncu ve takımla eşleşmiyor.');
    return value;
  }, [api, report.id, game?.gameId, player]);
  if (player) return <section className="h2-snapshot-drill"><div className="h2-snapshot-bar"><div><h4>{player.playerName}</h4><p className="form-help">{titleForGame(game)} · {date(game.gameDate)}</p></div><button className="secondary-button" onClick={() => setPlayer(null)}>Aday kadroya dön</button></div>
    <H2ArchiveRead load={loadPlayer}>{value => <H2SnapshotPlayer value={value} game={game} depth={player.depth} />}</H2ArchiveRead></section>;
  if (game) return <section className="h2-snapshot-drill"><div className="h2-snapshot-bar"><div><h4>{titleForGame(game)}</h4><p className="form-help">{date(game.gameDate)} · maç #{game.gameId}</p></div><button className="secondary-button" onClick={() => setGame(null)}>Maç listesine dön</button></div>
    <H2ArchiveRead load={loadGame}>{value => <GameRoster value={value} onPlayer={setPlayer} />}</H2ArchiveRead></section>;
  return <section className="h2-snapshot-drill"><div className="h2-snapshot-bar"><h4>Maç kapsamı</h4>{report.seasons.length > 1 && <label>Sezon<select value={season} onChange={event => { setSeason(event.target.value); setPage(1); }}><option value="">Tümü</option>{report.seasons.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{h2SeasonLabel(row.seasonEndYear)}</option>)}</select></label>}</div>
    <H2ArchiveRead load={loadGames}>{result => result.items.length ? <>
      <div className="table-scroll"><table className="games-table" aria-label="R03 maç kapsamı"><thead><tr><th>Maç günü</th><th>Maç</th><th>Kapsam</th><th>Aday</th><th>H1 sıfır</th><th>Geçerli H2</th><th></th></tr></thead><tbody>{result.items.map(row => <tr key={row.gameId}><td>{date(row.gameDate)}</td><th scope="row">{titleForGame(row)}</th>
        <td>{row.status === 'included' ? 'Değerlendirmeye dahil' : row.status === 'history_only' ? 'Yalnız eğitim geçmişi' : `Dışlandı · ${snapshotReason(row.exclusionReason)}`}</td><td>{integer(row.playerCount)}</td><td>{integer(row.zeroH1Count)}</td><td>{integer(row.validTargetCount)}</td><td><button className="small-button" aria-label={`Maç #${row.gameId} detaylarını incele`} onClick={() => setGame(row)}>İncele</button></td></tr>)}</tbody></table></div>
      <Pagination data={result} onPage={setPage} onPageSize={value => { setPageSize(value); setPage(1); }} />
    </> : <p className="empty">Bu kapsamda maç kaydı yok.</p>}</H2ArchiveRead>
  </section>;
}
export default function H2SnapshotReport({ api, value }) {
  const [browse, setBrowse] = useState(false);
  return <section className="h2-snapshot-report" aria-label="R03 kapsam raporu"><p className="h2-study-purpose">{value.purpose}</p>
    <H2RosterScope version={value.eligibleRosterVersion} />
    <div className="table-scroll"><table className="games-table" aria-label="R03 sezon sonuçları"><thead><tr><th>Sezon</th><th>Değerlendirme maçı</th><th>Yalnız geçmiş · maç / oyuncu-maç</th><th>Dışlanan maç</th><th>Değerlendirme oyuncu-maç</th><th>H1 sıfır</th><th>Geçerli H2</th><th>Eksik H2</th></tr></thead><tbody>{value.seasons.map(row => <tr key={row.seasonEndYear}><th scope="row">{h2SeasonLabel(row.seasonEndYear)}</th><td>{integer(row.games)}</td><td>{integer(row.historyOnlyGames)} / {integer(row.historyOnlyPlayerGames)}</td><td>{integer(row.excludedGames)}</td><td>{integer(row.playerGames)}</td><td>{integer(row.zeroH1)}</td><td>{integer(row.validTargets)}</td><td>{integer(row.missingTargets)}</td></tr>)}</tbody></table></div>
    <details className="h2-snapshot-manifest"><summary>Kaynaklar ve veri sürümü</summary><dl className="h2-study-definition"><div><dt>Hesaplama sürümü</dt><dd>{value.version}</dd></div><div><dt>Girdi hash’i</dt><dd><code>{value.inputHash}</code></dd></div><div><dt>Hedef hash’i</dt><dd><code>{value.targetHash}</code></dd></div></dl>
      {value.seasons.length > 1 && <details><summary>Sezonlara göre kayıt sürümleri</summary><dl className="h2-study-definition">{value.seasons.map(season => <div key={season.seasonEndYear}><dt>{h2SeasonLabel(season.seasonEndYear)}</dt><dd>Girdi <code>{season.inputHash}</code><br />Hedef <code>{season.targetHash}</code></dd></div>)}</dl></details>}
      <ul className="h2-report-notes">{value.notes.map((note, i) => <li key={i}>{note}</li>)}</ul></details>
    <button className="secondary-button" aria-expanded={browse} onClick={() => setBrowse(current => !current)}>{browse ? 'Maç ayrıntılarını kapat' : 'Maçları ve oyuncuları incele'}</button>
    {browse && <SnapshotBrowser api={api} report={value} />}
  </section>;
}
