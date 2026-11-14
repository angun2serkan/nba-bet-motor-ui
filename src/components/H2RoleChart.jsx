import { useId, useRef, useState } from 'react';
import { date } from '../format.js';
import { leaderLabel, roleLabel, roleTime } from '../h2Roles.js';

export function HistoryTimeline({ points, markStints = false }) {
  const id = useId();
  const left = 53, top = 15, right = 539, bottom = 205;
  const x = i => left + i / Math.max(points.length - 1, 1) * (right - left);
  const y = seconds => bottom - seconds / 1440 * (bottom - top);
  if (!points.length) return <p className="empty">Bu sezon daha önce aday olduğu maç yok.</p>;
  return <><svg role="img" aria-labelledby={id} viewBox="0 0 560 255">
    <title id={id}>{points.length} geçmiş maçta tarih sırasıyla H1 ve H2 süreleri</title>
    {[0,6,12,18,24].map(n => <g key={n}><line x1={left} x2={right} y1={y(n*60)} y2={y(n*60)} className="role-grid" />
      <text x={left-9} y={y(n*60)+4} textAnchor="end">{n}</text></g>)}
    <text transform="translate(13 115) rotate(-90)" textAnchor="middle">Süre (dakika)</text>
    <text x={left} y={bottom+20}>{date(points[0].gameDate)}</text>
    {points.length > 1 && <text x={right} y={bottom+20} textAnchor="end">{date(points.at(-1).gameDate)}</text>}
    <text x="293" y="249" textAnchor="middle">Aday olduğu maçlar, eskiden yeniye</text>
    {markStints && points.map((p,i) => i > 0 && p.teamSeasonId !== points[i-1].teamSeasonId && <g key={p.gameId}>
      <line x1={x(i)} x2={x(i)} y1={top} y2={bottom} stroke="#6d526c" strokeDasharray="4 3" />
      <title>{date(p.gameDate)} · {p.teamName} takımındaki ilk aday maç</title></g>)}
    {markStints && points.map((p,i) => p.context === 'absent' && <g key={p.gameId}>
      <circle cx={x(i)} cy={bottom+5} r="2.7" fill="#6d526c"><title>{date(p.gameDate)} · Önünde {p.missingAhead} oyuncu eksik</title></circle></g>)}
    {['h1Seconds','h2Seconds'].map((key,half) => {
      const color = half === 0 ? '#476d91' : '#ac481c';
      return <g key={key}>{points.map((p,i) => {
        if (!Number.isFinite(p[key])) return null;
        return <g key={p.gameId}>{i > 0 && (!markStints || p.teamSeasonId === points[i-1].teamSeasonId) && Number.isFinite(points[i-1][key]) &&
          <line x1={x(i-1)} x2={x(i)} y1={y(points[i-1][key])} y2={y(p[key])} stroke={color} strokeWidth="1.25" />}
          <circle cx={x(i)} cy={y(p[key])} r="2.8" fill={color}><title>{date(p.gameDate)} · {p.teamName} · H{half+1} {roleTime(p[key])}</title></circle></g>;
      })}</g>;
    })}
  </svg><p className="form-help"><span className="role-dot" /> H1 <span className="role-dot similar" /> H2 {markStints && <span> · Mor nokta, pozisyonda önündeki en az bir oyuncunun eksik olduğu maçı gösterir.</span>}</p></>;
}

export default function H2RoleChart({ points, h1, tolerance, second }) {
  const [selection, setSelection] = useState('condition');
  const [chart, setChart] = useState('scatter');
  const [selectedPoint, setPoint] = useState(null);
  const plot = useRef(null);
  const label = useId();
  const valid = points.filter(p => Number.isFinite(p.h1Seconds) && Number.isFinite(p.h2Seconds));
  const rows = points.filter(p => selection === 'all' || (selection === 'h1' ? p.h1Match : p.conditionMatch));
  const width = 560, height = 255, left = 53, right = 15, top = 15, bottom = 45;
  const x = v => left + v / 1440 * (width - left - right);
  const y = v => height - bottom - v / 1440 * (height - bottom - top);
  const ticks = [0, 6, 12, 18, 24];
  const active = valid.find(p => p.gameId === selectedPoint);
  // Chronological DOM order enables arrow-key navigation without a tab stop for every game.
  function navigate(event, p) {
    if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); setPoint(p.gameId); return; }
    const i = valid.findIndex(item => item.gameId === p.gameId);
    const next = { ArrowRight: i+1, ArrowDown: i+1, ArrowLeft: i-1, ArrowUp: i-1, Home:0, End:valid.length-1 }[event.key];
    if (next == null) return;
    event.preventDefault();
    const nextId = valid[Math.max(0,Math.min(valid.length-1,next))].gameId;
    setPoint(nextId);
    plot.current?.querySelector('[data-point="' + nextId + '"]')?.focus();
  }
  const describe = p => date(p.gameDate) + ' · ' + p.teamName + ' · H1 ' + roleTime(p.h1Seconds) + ' · H2 ' + roleTime(p.h2Seconds);
  return <section className="h2-role-chart"><h4>Önceki maçlarda H1 ve H2</h4>
    <div className="h2-role-chartswitch" role="group" aria-label="Grafik görünümü">
      <button className="small-button" type="button" aria-pressed={chart === 'scatter'} onClick={() => setChart('scatter')}>H1–H2 ilişkisi</button>
      <button className="small-button" type="button" aria-pressed={chart === 'timeline'} onClick={() => setChart('timeline')}>Maç sırasına göre süreler</button>
    </div>
    {chart === 'timeline' ? <HistoryTimeline points={points} /> : !valid.length ? <p className="empty">Her iki yarı süresi bilinen önceki maç yok.</p> : <>
      <svg ref={plot} viewBox={'0 0 ' + width + ' ' + height} role="group" aria-labelledby={label}>
        <title id={label}>{valid.length} geçmiş maçta ilk ve ikinci yarı süreleri. Turuncu noktalar seçilen koşula uyan maçlardır.</title>
        {Number.isFinite(h1) && <rect x={x(Math.max(0, h1 === 0 ? 0 : h1 - tolerance))} y={top}
          width={Math.max(2, x(Math.min(1440, h1 === 0 ? 0 : h1 + tolerance)) - x(Math.max(0, h1 - tolerance)))} height={height - top - bottom} fill="#fff1df" />}
        {ticks.map(n => <g key={n}><line x1={left} x2={width-right} y1={y(n*60)} y2={y(n*60)} className="role-grid" /><text x={left-9} y={y(n*60)+4} textAnchor="end">{n}</text>
          <line x1={x(n*60)} x2={x(n*60)} y1={top} y2={height-bottom} className="role-grid" /><text x={x(n*60)} y={height-bottom+16} textAnchor="middle">{n}</text></g>)}
        <text x={width/2} y={height-6} textAnchor="middle">İlk yarı (dakika)</text>
        <text transform={'translate(13 ' + (height-bottom+top)/2 + ') rotate(-90)'} textAnchor="middle">İkinci yarı (dakika)</text>
        {[...valid].sort((a,b) => Number(a.conditionMatch) - Number(b.conditionMatch)).map(p => <g key={p.gameId}
          data-point={p.gameId} tabIndex={p.gameId === (active?.gameId ?? valid[0].gameId) ? 0 : -1}
          role="button" aria-label={describe(p)} aria-pressed={p.gameId === active?.gameId}
          onFocus={() => setPoint(p.gameId)} onClick={() => setPoint(p.gameId)} onKeyDown={event => navigate(event,p)}>
          <circle cx={x(p.h1Seconds)} cy={y(p.h2Seconds)} r="8" fill="transparent" />
          <circle cx={x(p.h1Seconds)} cy={y(p.h2Seconds)} r={p.conditionMatch ? 4.7 : 3.5}
            fill={p.conditionMatch ? '#b44714' : '#63809c'} stroke={p.conditionMatch ? '#71300e' : '#fff'} strokeWidth=".8"><title>{describe(p)}</title></circle>
        </g>)}
        {active && <circle cx={x(active.h1Seconds)} cy={y(active.h2Seconds)} r="7" fill="none" pointerEvents="none" stroke="#172e42" strokeWidth="1.8" />}
      </svg>
      <p className="form-help"><span className="role-dot similar" /> {second ? 'H1 ve kadro koşulu benzer' : 'H1 süresi benzer'} <span className="role-dot" /> Diğer geçmiş maçlar</p>
      <p className="h2-role-point" aria-live="polite">{active ? describe(active) + ' · Maç #' + active.gameId
        : 'Bir noktaya dokunarak maçı incele. Klavyede ok tuşlarıyla önceki veya sonraki maça geçebilirsin.'}</p>
    </>}
    <details><summary>Grafiğin dayandığı geçmiş maçlar ({points.length})</summary>
      <label className="h2-role-filter">Göster<select aria-label="Göster" value={selection} onChange={e => setSelection(e.target.value)}>
        <option value="condition">{second ? 'Aynı H1 ve kadro koşulu' : 'Benzer H1 süreleri'}</option>
        {second && <option value="h1">Tüm benzer H1 süreleri</option>}<option value="all">Tüm önceki maçlar</option>
      </select></label>
      {rows.length ? <div className="table-scroll h2-role-evidence"><table className="games-table" aria-label="Geçmiş oyuncu maçları"><thead><tr><th>Maç günü</th><th>Takım</th><th>Rol</th><th>Önündeki oyuncu</th><th>İlk beş başladı</th><th>H1</th><th>H2</th></tr></thead>
        <tbody>{[...rows].reverse().map(p => <tr key={p.gameId}><th scope="row">{date(p.gameDate)} <small>#{p.gameId}</small></th><td>{p.teamName}</td>
          <td>{p.primaryPosition ? p.primaryPosition + ' · ' : ''}{roleLabel(p.role)}</td><td>{leaderLabel(p)}</td><td>{p.isStarter == null ? '—' : p.isStarter ? 'Evet' : 'Hayır'}</td><td>{roleTime(p.h1Seconds)}</td><td>{roleTime(p.h2Seconds)}</td></tr>)}</tbody></table></div> : <p className="empty">Bu koşulda önceki maç yok.</p>}
    </details>
  </section>;
}
