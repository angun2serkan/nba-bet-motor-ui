import { integer, number } from '../format.js';

export default function H2AblationExpectedChart({ rows }) {
  const points = rows.filter(row => row.players > 0 && Number.isFinite(row.gain) && /^\d+$/.test(row.id));
  if (!points.length) return null;
  const width = 640, left = 60, right = 18, top = 34, bottom = 215;
  const values = points.flatMap(row => [row.gain,row.low95,row.high95]).filter(Number.isFinite);
  const bound = Math.max(1,Math.ceil(Math.max(...values.map(Math.abs))));
  const middle = (top+bottom)/2;
  const x = minutes => left + (width-left-right)*minutes/24;
  const y = seconds => middle - seconds*(bottom-top)/(2*bound);
  return <figure className="r12-expected-chart">
    <svg viewBox="0 0 640 276" role="img" aria-label="Beklenen H2 dakika aralıklarına göre bilgi grubunun kazanımı ve yüzde 95 aralığı">
      <text x={left} y="18">Grubun kazanımı (saniye)</text>
      {[bound,0,-bound].map(t => <g key={t}><line x1={left} x2={width-right} y1={y(t)} y2={y(t)} className={t===0 ? 'r12-zero' : 'r12-grid'} />
        <text x={left-7} y={y(t)+4} textAnchor="end">{number(t)}</text></g>)}
      {[0,6,12,18,24].map(t => <text key={t} x={x(t)} y={bottom+20} textAnchor="middle">{t}</text>)}
      <text x={(width+left-right)/2} y="261" textAnchor="middle">Devrede B2 ile beklenen H2 (dakika)</text>
      {points.map(row => {
        const center = x(Number(row.id)*2+1);
        return <g key={row.id}><title>{row.label} · {number(row.gain)} sn kazanım · {integer(row.players)} oyuncu-maç</title>
          {Number.isFinite(row.low95) && Number.isFinite(row.high95) && <g className="r12-whisker">
            <line x1={center} x2={center} y1={y(row.low95)} y2={y(row.high95)} />
            {[row.low95,row.high95].map((n,i) => <line key={i} x1={center-4} x2={center+4} y1={y(n)} y2={y(n)} />)}
          </g>}
          <circle cx={center} cy={y(row.gain)} r="4" />
        </g>;
      })}
    </svg>
    <figcaption>Her nokta bir süre diliminde ölçülen ortalama hata azalmasıdır. Dikey çizgi %95 aralığını gösterir.
      Sıfırın üstündeki noktalarda bilgi grubu tahmin hatasını azalttı.</figcaption>
  </figure>;
}
