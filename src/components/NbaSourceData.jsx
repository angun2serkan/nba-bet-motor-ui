import { date, integer, madeAttempted, minutes, participation } from '../format.js';
import { turkeyTime } from '../sourceImports.js';

const columns = [
  ['DK', value => minutes(value.secondsPlayed)], ['FG', value => madeAttempted(value.fgm, value.fga)],
  ['3P', value => madeAttempted(value.fg3m, value.fg3a)], ['FT', value => madeAttempted(value.ftm, value.fta)],
  ...[['ORB', 'orb'], ['DRB', 'drb'], ['REB', 'trb'], ['AST', 'ast'], ['STL', 'stl'], ['BLK', 'blk'], ['TOV', 'tov'], ['PF', 'pf'], ['PTS', 'pts'], ['+/−', 'plusMinus']].map(([label, field]) => [label, value => integer(value[field])]),
];
const warningReasons = { team_total_turnovers_unverified: 'Takım top kaybı toplamı kaynaktan doğrulanamadı.',
  out_of_range: 'Kaynak değeri geçerli sayı aralığının dışında.', negative_value: 'Bu alan için negatif kaynak değeri geçersiz.',
  inconsistent_shooting_counts: 'Kaynak şut sayıları birbiriyle tutarlı değil.' };
function StatRow({ name, statistics, reason }) {
  return <tr><th>{name}</th>{reason || !statistics ? <td colSpan={columns.length} className="no-data">{reason || 'Kaynakta veri yok'}</td> : columns.map(([label, format]) => <td key={label}>{format(statistics)}</td>)}</tr>;
}
function StatsTable({ team }) {
  return <div className="table-scroll"><table className="stats-table" aria-label={`${team.city} ${team.name} NBA kaynak değerleri`}><thead><tr><th>Takım / oyuncu</th>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>
    <StatRow name={`${team.city} ${team.name} · Takım`} statistics={team.statistics} />
    {team.players.map(player => <StatRow key={player.sourcePlayerId} name={<>{player.fullName || `${player.firstName} ${player.familyName}`} <small className="muted">NBA #{player.sourcePlayerId}{player.isStarter ? ' · İlk beş' : ''}</small></>} statistics={player.statistics} reason={player.participationStatus !== 'played' ? participation[player.participationStatus] || player.comment || 'Oynamadı' : null} />)}
  </tbody></table></div>;
}
export default function NbaSourceData({ source }) {
  if (!source) return null;
  const teams = [source.awayTeam, source.homeTeam];
  const periods = [...new Set(teams.flatMap(team => team.periods.map(row => row.period)))].sort((a, b) => a - b);
  const localStart = source.scheduledStartAt ? turkeyTime(source.scheduledStartAt) : null;
  return <div className="nba-source-data">
    <p className="muted small">NBA maç günü: {date(source.gameDate)}{localStart && ` · Başlangıç (Türkiye saati): ${localStart}`} · NBA maç ID: {source.sourceGameId}</p>
    <p className="form-help">Salt okunur kaynak kaydı. Bu görünüm kullanılan istatistikleri değiştirmez. Maç toplamı temel istatistikleri ve dönem skorları gösterilir; dönem box-score ve gelişmiş istatistik verisi bu kayıtta yoktur.</p>
    <div className="table-scroll"><table className="line-table" aria-label="NBA kaynak dönem skorları"><thead><tr><th>Takım</th>{periods.map(period => <th key={period}>{period <= 4 ? `Q${period}` : `OT${period - 4}`}</th>)}<th>Toplam</th></tr></thead><tbody>{teams.map(team => <tr key={team.sourceTeamId}><th>{team.city} {team.name}</th>{periods.map(period => <td key={period}>{team.periods.find(row => row.period === period)?.score ?? '—'}</td>)}<td>{team.score}</td></tr>)}</tbody></table></div>
    {teams.map(team => <div className="team-section" key={team.sourceTeamId}><h4>{team.city} {team.name} <small className="muted">{team.tricode} · NBA #{team.sourceTeamId}</small></h4><StatsTable team={team} /></div>)}
    {source.warnings?.length > 0 && <details className="notice warning"><summary>Kaynak alan uyarıları · {source.warnings.length}</summary><ul>{source.warnings.map((warning, index) => <li key={index}>{warning.sourcePlayerId ? `Oyuncu #${warning.sourcePlayerId}` : `Takım #${warning.sourceTeamId}`} · {warning.statistic.toUpperCase()} · {warningReasons[warning.reason] || warning.reason}{warning.rawValue !== '' && ` · Ham değer: ${warning.rawValue}`}</li>)}</ul></details>}
    <p className="muted small">—: kaynakta olmayan veya geçersiz değer. Gerçek sıfır 0 olarak korunur.</p>
  </div>;
}
