import PlayerName from './PlayerName.jsx';
import { useEffect, useRef } from 'react';
import { date, integer, madeAttempted, minutes, number, participation, percent, ratio, scope } from '../format.js';

import { cellWarnings, warningText } from '../statWarnings.js';

const basicColumns = [
  ['DK', value => minutes(value.secondsPlayed), 'Dakika:saniye', ['secondsPlayed']],
  ['FG', value => madeAttempted(value.fgm, value.fga), 'Başarılı saha içi atış / deneme', ['fgm', 'fga']],
  ['3P', value => madeAttempted(value.fg3m, value.fg3a), 'Başarılı üçlük / deneme', ['fg3m', 'fg3a']],
  ['FT', value => madeAttempted(value.ftm, value.fta), 'Başarılı serbest atış / deneme', ['ftm', 'fta']],
  ...[['ORB', 'orb', 'Hücum ribaundu'], ['DRB', 'drb', 'Savunma ribaundu'], ['REB', 'trb', 'Toplam ribaund'],
    ['AST', 'ast', 'Asist'], ['STL', 'stl', 'Top çalma'], ['BLK', 'blk', 'Blok'], ['TOV', 'tov', 'Top kaybı'],
    ['PF', 'pf', 'Faul'], ['PTS', 'pts', 'Sayı']].map(([label, key, title]) => [label, value => integer(value[key]), title, [key]]),
];
const playerColumns = [...basicColumns,
  ['GmSc', value => number(value.gameScore), 'Game Score', ['gameScore']],
  ['+/−', value => number(value.plusMinus), 'Artı/eksi', ['plusMinus']],
];
const advancedColumn = (label, key, format = number) => [label, value => format(value[key]), label, [key]];
const teamAdvancedColumns = [
  advancedColumn('Pace', 'pace'), advancedColumn('eFG%', 'efgRatio', percent), advancedColumn('TOV%', 'tovRatio', percent),
  advancedColumn('ORB%', 'orbRatio', percent), advancedColumn('FT/FGA', 'ftPerFga', ratio),
  advancedColumn('ORtg', 'offensiveRating'), advancedColumn('DRtg', 'defensiveRating'), advancedColumn('Poss.', 'possessionsEstimate'),
];
const playerAdvancedColumns = [
  advancedColumn('TS%', 'tsRatio', percent), advancedColumn('eFG%', 'efgRatio', percent),
  advancedColumn('3PA/FGA', 'threePaRate', ratio), advancedColumn('FTA/FGA', 'ftRate', ratio),
  ...[['ORB%', 'orbRatio'], ['DRB%', 'drbRatio'], ['REB%', 'trbRatio'], ['AST%', 'astRatio'],
    ['STL%', 'stlRatio'], ['BLK%', 'blkRatio'], ['TOV%', 'tovRatio'], ['USG%', 'usgRatio']]
    .map(([label, key]) => advancedColumn(label, key, percent)),
  advancedColumn('ORtg', 'offensiveRating'), advancedColumn('DRtg', 'defensiveRating'), advancedColumn('BPM', 'bpm'),
];
const datasetNames = { team_basic: 'Takım temel', player_basic: 'Oyuncu temel', team_advanced: 'Takım gelişmiş', player_advanced: 'Oyuncu gelişmiş', line_score: 'Çeyrek skoru' };

function Headers({ columns, first }) {
  return <thead><tr><th>{first}</th>{columns.map(([label, , title]) => <th key={label} title={title}>{label}</th>)}</tr></thead>;
}
function Cells({ columns, value, detail, teamId, playerId = null, dataset }) {
  return columns.map(([label, format, , fields]) => {
    const warnings = cellWarnings(detail, teamId, playerId, dataset, fields);
    const text = warnings.map(warningText).join(' ');
    return <td key={label} className={warnings.length ? 'invalid-stat' : undefined}>
      {value ? format(value) : '—'}
      {warnings.length > 0 && <span className="stat-warning" tabIndex={0} title={text} aria-label={text} role="img"> ⚠</span>}
    </td>;
  });
}
function retained(detail, teamId, dataset, data) {
  return data && detail.coverage.some(row => row.teamSeasonId === teamId && row.dataset === dataset && row.state !== 'available');
}
function PlayerTable({ detail, team, advanced = false }) {
  const columns = advanced ? playerAdvancedColumns : playerColumns;
  const entries = detail.players.filter(player => player.teamSeasonId === team.teamSeasonId);
  const dataset = advanced ? 'player_advanced' : 'player_basic';
  return <div className="table-scroll"><table className="stats-table" aria-label={`${team.name} ${advanced ? 'gelişmiş' : 'temel'} oyuncu istatistikleri`}>
    <Headers columns={columns} first="Oyuncu" /><tbody>{entries.map(player => {
      const value = advanced ? player.advanced : player.basic;
      const didNotPlay = !advanced && player.basic?.participatedInScope === false;
      let reason = participation[player.participationStatus];
      if (didNotPlay) reason = 'Bu dönemde oynamadı';
      return <tr key={player.playerId}>
        <th className="player-name"><PlayerName playerId={player.playerId} name={player.name} seasonEndYear={detail.seasonEndYear} />{player.isStarter && <small>İlk beş</small>}
          {retained(detail, team.teamSeasonId, dataset, value) && <small className="old-data">Önceki kayıt</small>}</th>
        {reason ? <td colSpan={columns.length} className="no-data">{reason}</td>
          : value ? <Cells columns={columns} value={value} detail={detail} teamId={team.teamSeasonId} playerId={player.playerId} dataset={dataset} /> : <td colSpan={columns.length} className="no-data">Bu dönem için veri yok</td>}
      </tr>;
    })}</tbody></table></div>;
}

export default function GameDetails({ game, detail, scopes, scopeNo, onScope, loading, error, onOpenReview }) {
  const heading = useRef(null);
  const scrolledGame = useRef(null);
  useEffect(() => {
    if ((!detail && !error) || scrolledGame.current === game.gameId) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
    scrolledGame.current = game.gameId;
  }, [game.gameId, detail, error]);
  const teams = detail ? [...detail.teams].sort((left, right) => left.side === 'away' ? -1 : right.side === 'away' ? 1 : 0) : [];
  const missing = detail?.coverage.filter(row => row.state !== 'available') || [];
  const basicMissing = missing.some(row => row.dataset === 'team_basic' || row.dataset === 'player_basic');
  const periods = detail?.scopes.filter(item => item.scopeNo > 0) || [];
  return <section className="panel game-detail" aria-labelledby="game-title">
    <div className="section-heading"><div><p className="eyebrow">MAÇ DETAYI</p><h2 id="game-title" ref={heading} tabIndex={-1}>{game.awayTeam || 'Deplasman'} <span className="score">{game.awayScore ?? '—'} – {game.homeScore ?? '—'}</span> {game.homeTeam || 'Ev sahibi'}</h2>
      <p className="muted small">{date(game.gameDate)}{game.overtimeCount ? ` · ${game.overtimeCount} uzatma` : ''}{detail?.game.attendance != null ? ` · ${integer(detail.game.attendance)} seyirci` : ''}</p></div></div>
    <div className="scope-buttons" aria-label="Maç dönemi seçimi">{(scopes.length ? scopes : [{ scopeNo: 0 }]).map(item =>
      <button key={item.scopeNo} className={scopeNo === item.scopeNo ? 'scope-button active' : 'scope-button'} aria-pressed={scopeNo === item.scopeNo} onClick={() => onScope(item.scopeNo)}>{scope(item.scopeNo)}</button>)}</div>
    {loading && <p className="empty" role="status">İstatistikler yükleniyor…</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
    {detail && <>
      {detail.review && <aside className="notice warning"><strong>{detail.review.status === 'approved' ? 'Bu maçta onaylı manuel düzeltmeler var.' : 'Bu maç için veri incelemesi var.'}</strong><p>İnceleme bekleyen kaynak istatistikleri, onaylanana kadar gösterilmez. Yeni bir düzeltme taslağı açılmışsa önceki onaylı veriler geçerliliğini korur.</p><button className="small-button" onClick={() => onOpenReview?.(detail.review.reviewId)}>İnceleme kaydını aç</button></aside>}
      {(detail.warnings?.length > 0) && <aside className="notice warning statistic-warnings" aria-label="İstatistik uyarıları">
        <strong>Bu dönemde {detail.warnings.length} hatalı kaynak değeri var.</strong>
        <p>Bu alanlar — olarak gösteriliyor. Diğer istatistikler kaydedildi.</p>
        <ul>{detail.warnings.map(warning => <li key={warning.warningId ?? `${warning.teamSeasonId}-${warning.playerId}-${warning.dataset}-${warning.statistic}`}>
          <strong>{warning.playerId != null ? detail.players.find(player => player.playerId === warning.playerId)?.name
            : teams.find(team => team.teamSeasonId === warning.teamSeasonId)?.name}</strong> · {warningText(warning)}
        </li>)}</ul>
      </aside>}
      <h3>Çeyrek skorları</h3>
      <div className="table-scroll"><table className="line-table" aria-label="Çeyrek ve uzatma skorları"><thead><tr><th>Takım</th>{periods.map(item => <th key={item.scopeNo}>{item.label}</th>)}<th>Toplam</th></tr></thead><tbody>
        {teams.map(team => <tr key={team.teamSeasonId}><th>{team.name}</th>{periods.map(item => <td key={item.scopeNo}>{detail.lineScores.find(row => row.teamSeasonId === team.teamSeasonId && row.scopeNo === item.scopeNo)?.pts ?? '—'}</td>)}<td className="score">{team.reportedScore ?? '—'}</td></tr>)}
      </tbody></table></div>
      <h3>Takım istatistikleri <span className="muted normal-weight">· {scope(scopeNo)}</span></h3>
      {basicMissing && <p className="notice warning">Bu dönemde bazı temel istatistikler kaynakta eksik. Varsa önceki başarılı kayıtlar gösteriliyor.</p>}
      <div className="table-scroll"><table className="stats-table" aria-label="Temel takım istatistikleri"><Headers columns={basicColumns} first="Takım" /><tbody>
        {teams.map(team => <tr key={team.teamSeasonId}><th>{team.name}{retained(detail, team.teamSeasonId, 'team_basic', team.basic) && <small className="old-data">Önceki kayıt</small>}</th><Cells columns={basicColumns} value={team.basic} detail={detail} teamId={team.teamSeasonId} dataset="team_basic" /></tr>)}
      </tbody></table></div>
      <h3>Oyuncu istatistikleri <span className="muted normal-weight">· {scope(scopeNo)}</span></h3>
      {teams.map(team => <div className="team-section" key={team.teamSeasonId}><h4>{team.name}</h4><PlayerTable detail={detail} team={team} /></div>)}
      <details className="advanced"><summary>Gelişmiş istatistikler</summary>
        <h4>Takımlar</h4><div className="table-scroll"><table className="stats-table" aria-label="Gelişmiş takım istatistikleri"><Headers columns={teamAdvancedColumns} first="Takım" /><tbody>
          {teams.map(team => <tr key={team.teamSeasonId}><th>{team.name}{retained(detail, team.teamSeasonId, 'team_advanced', team.advanced) && <small className="old-data">Önceki kayıt</small>}</th><Cells columns={teamAdvancedColumns} value={team.advanced} detail={detail} teamId={team.teamSeasonId} dataset="team_advanced" /></tr>)}
        </tbody></table></div>
        {teams.map(team => <div className="team-section" key={team.teamSeasonId}><h4>{team.name}</h4><PlayerTable detail={detail} team={team} advanced /></div>)}
      </details>
      {missing.length > 0 && <details className="source-detail"><summary>Bu dönemde kaynakta bulunmayan veriler · {missing.length}</summary><ul>
        {missing.map(row => <li key={`${row.teamSeasonId}-${row.dataset}`}>{teams.find(team => team.teamSeasonId === row.teamSeasonId)?.name} · {datasetNames[row.dataset] || row.dataset}</li>)}
      </ul></details>}
      <p className="muted small legend">—: veri yok veya geçersiz · ⚠: hatalı kaynak değeri · DK: dakika:saniye · Atışlar: başarılı/deneme · Yüzdeler kaynak oranlarından hesaplanır.</p>
    </>}
  </section>;
}
