import { date, integer, season } from '../format.js';
import { dailyJobActive, dailyStatusLabel, dailyStatusTone } from '../playerCards.js';

export default function CardProductionHistory({ kind, jobs, error, onShow }) {
  const annual = kind === 'annual';
  const active = jobs.find(dailyJobActive);
  const total = active && (annual ? active.playerCount : active.totalDays);
  const complete = active && (annual ? active.succeededPlayers + active.failedPlayers : active.succeededDays + active.failedDays);
  return <section className="panel" aria-labelledby={`${kind}-jobs-title`}>
    <div className="section-heading"><div><h2 id={`${kind}-jobs-title`}>Üretim geçmişi</h2><p className="muted small">Son 25 çalışma. Ayrıntıları incelemek için Detay butonunu kullanın.</p></div></div>
    {error && <p className="notice danger" role="alert">{error}</p>}
    {active && <div className="notice" role="status"><div className="section-heading"><strong>Aktif çalışma #{active.jobId} · {dailyStatusLabel(active.status)}</strong><button className="small-button" onClick={() => onShow(active.jobId)}>Aktif çalışmayı incele</button></div><p>{integer(complete)} / {integer(total)} {annual ? 'oyuncu' : 'gün'} işlendi.</p><progress value={total == null ? undefined : complete} max={Math.max(1, total || 0)} aria-label="Aktif kart üretimi ilerlemesi" /></div>}
    {jobs.length ? <div className="table-scroll"><table className="games-table"><thead><tr><th>Çalışma</th><th>Sezon</th>{!annual && <th>Tarih aralığı</th>}<th>Durum</th><th>İşlenen / toplam</th><th></th></tr></thead><tbody>{jobs.map(row => <tr key={row.jobId}>
      <th scope="row">#{row.jobId}</th><td>{season(annual ? row.seasonEndYear : row.targetSeasonEndYear)}</td>{!annual && <td>{date(row.fromDate)} – {date(row.toDate)}</td>}
      <td><span className={`badge ${dailyStatusTone(row.status)}`}>{dailyStatusLabel(row.status)}</span></td><td>{integer(annual ? row.succeededPlayers + row.failedPlayers : row.succeededDays + row.failedDays)} / {integer(annual ? row.playerCount : row.totalDays)}</td>
      <td><button className="small-button" aria-haspopup="dialog" aria-label={`Çalışma #${row.jobId} detaylarını aç`} onClick={() => onShow(row.jobId)}>Detay</button></td>
    </tr>)}</tbody></table></div> : !error && <p className="empty">Henüz üretim çalışması yok.</p>}
  </section>;
}
