import { useId } from 'react';
import { integer, number } from '../format.js';
import { observedBand } from '../h2Research.js';

const ticks = [0,6,12,18,24];
const x = seconds => 54 + 470 * seconds / 1440;
const y = seconds => 242 - 209 * seconds / 1440;
const fmtMinutes = seconds => Number.isFinite(seconds) ? number(seconds / 60) : '—';
const interval = row => Number.isFinite(row.low95Seconds) && Number.isFinite(row.high95Seconds)
  ? number(row.low95Seconds)+' … '+number(row.high95Seconds) : '—';

export default function H2ResearchCalibration({ rows }) {
  const clip = useId();
  const points = rows.filter(row => row.count > 0 && Number.isFinite(row.predictedSeconds) && Number.isFinite(row.actualSeconds));
  return <section className="r10-curve" aria-label="Beklenen ve gerçekleşen ikinci yarı süresi">
    <h4>Modelin beklediği süre sahada gerçekleşiyor mu?</h4>
    <p>Yatay eksen, seçilen modelin yuvarlanmamış tahminlerinin grup ortalamasıdır. İki dakikalık aralıklar yalnız gösterim içindir. Model değişince aynı oyuncu-maç başka bir aralığa düşebilir. Çizginin üstünde gerçekleşen ortalama süre tahmini aşar, altında daha kısadır.</p>
    {points.length ? <figure>
      <svg viewBox="0 0 555 295" role="img" aria-label="Tahmin ve gerçekleşen H2 süresi, dakika. Kesikli çizgi iki sürenin eşit olduğu düzeydir.">
        <defs><clipPath id={clip}><rect x="51" y="30" width="476" height="215" /></clipPath></defs>
        {ticks.map(t => <g key={t} className="r10-grid">
          <line x1={x(t*60)} y1={y(0)} x2={x(t*60)} y2={y(1440)} />
          <line x1={x(0)} y1={y(t*60)} x2={x(1440)} y2={y(t*60)} />
          <text x={x(t*60)} y="262" textAnchor="middle">{t}</text>
          <text x="45" y={y(t*60)+4} textAnchor="end">{t}</text>
        </g>)}
        <text x="54" y="19" className="r10-axis-label">Gerçekleşen H2 (dk)</text>
        <text x="289" y="285" textAnchor="middle" className="r10-axis-label">Devrede tahmin edilen H2 (dk)</text>
        <g clipPath={'url(#'+clip+')'}>
          <line x1={x(0)} y1={y(0)} x2={x(1440)} y2={y(1440)} className="r10-identity" />
          {points.map(row => {
            const band = observedBand(row), cx = x(row.predictedSeconds);
            return <g key={row.fromSeconds}>
              <title>{fmtMinutes(row.predictedSeconds)} dk tahmin · {fmtMinutes(row.actualSeconds)} dk gerçekleşen · {integer(row.count)} oyuncu-maç</title>
              {band && <g className="r10-error-bar">
                <line x1={cx} x2={cx} y1={y(band[0])} y2={y(band[1])} />
                {band.map((limit,i) => <line key={i} x1={cx-3} x2={cx+3} y1={y(limit)} y2={y(limit)} />)}
              </g>}
              <circle cx={cx} cy={y(row.actualSeconds)} r="4" className="r10-mean" />
            </g>;
          })}
        </g>
      </svg>
      <figcaption>İkişer dakikalık tahmin aralıkları · kesikli çizgi tam uyum · dikey çubuklar ortalama hatanın maç bazlı %95 belirsizlik aralığını gösterir.</figcaption>
    </figure> : <p className="empty">Bu seçimde süre eğrisi için ortak tahmin bulunmuyor.</p>}
    <details><summary>Süre aralıklarının sayısal sonuçları</summary>
      <p>Her aralık sol sınırını içerir. Son aralık 24:00’ü de içerir. Belirsizlik aralığı grup ortalaması içindir ve en az iki maç gerektirir. Boş aralıklar grafiğe nokta eklemez.</p>
      <div className="table-scroll"><table className="games-table" aria-label="Beklenen süre aralıklarında hata ve örnek sayısı">
        <thead><tr><th>Tahmin aralığı (dk)</th><th>Oyuncu-maç</th><th>Maç</th><th>Ort. tahmin (dk)</th><th>Ort. gerçekleşen (dk)</th><th>İmzalı hata (sn)</th><th>İmzalı hata %95 aralığı (sn)</th><th>MAE (sn)</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.fromSeconds}><th scope="row">{row.fromSeconds/60}–{row.toSeconds/60}</th>
          <td>{integer(row.count)}</td><td>{integer(row.games)}</td><td>{fmtMinutes(row.predictedSeconds)}</td><td>{fmtMinutes(row.actualSeconds)}</td>
          <td>{number(row.biasSeconds)}</td><td>{interval(row)}</td><td>{number(row.maeSeconds)}</td></tr>)}</tbody>
      </table></div>
    </details>
  </section>;
}
