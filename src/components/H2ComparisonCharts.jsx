import { integer, ratio } from '../format.js';
import { paths, routeHref } from '../routes.js';
import { h2ModelNames } from '../h2TestDefinitions.js';
import { gainExtent, gainPosition, signedGain, variantName } from '../h2Comparisons.js';
import H2LongMinutes from './H2LongMinutes.jsx';

function ErrorBars({ rows }) {
  const max = Math.max(1, ...rows.map(m => m.maeSeconds ?? 0));
  return <figure className="compare-plot"><figcaption>Ortalama mutlak hata <small>Saniye · düşük değer daha isabetli</small></figcaption>
    <ul>{rows.map(m => <li key={m.model}><strong>{h2ModelNames[m.model]}</strong><div className="compare-bar" aria-hidden="true">
      {Number.isFinite(m.maeSeconds) && <i style={{width: (100 * m.maeSeconds / max) + '%'}} />}</div><span>{ratio(m.maeSeconds)}</span></li>)}</ul>
  </figure>;
}
function GainPlot({ rows, baseline, step }) {
  const extent = gainExtent(rows);
  return <figure className="compare-plot"><figcaption>Bilgiyi eklemenin kazanımı <small>{variantName(step,baseline)} ile fark (sn) · çizgi %95 aralığı gösterir</small></figcaption>
    <ul>{rows.map(m => {
      const valid = Number.isFinite(m.gainSeconds), bounds = Number.isFinite(m.low95Seconds) && Number.isFinite(m.high95Seconds);
      return <li key={m.model}><strong>{h2ModelNames[m.model]}</strong><div className="compare-interval" aria-hidden="true">
        {bounds && <i style={{left: gainPosition(m.low95Seconds,extent)+'%',width: (gainPosition(m.high95Seconds,extent)-gainPosition(m.low95Seconds,extent))+'%'}} />}
        {valid && <b style={{left: gainPosition(m.gainSeconds,extent)+'%'}} />}</div><span>{signedGain(m.gainSeconds)}</span></li>;
    })}</ul><div className="compare-legend"><span>Hata arttı</span><span>0</span><span>Hata azaldı</span></div>
  </figure>;
}

export default function H2ComparisonCharts({ data }) {
  return <>
    <div className="compare-counts" aria-label="Karşılaştırma kapsamı">
      <span><strong>{integer(data.common)}</strong> ortak oyuncu-maç</span><span><strong>{integer(data.games)}</strong> ortak maç</span><span><strong>{integer(data.eligible)}</strong> aday oyuncu-maç</span>
    </div>
    {data.common === 0 ? <p className="empty">Bu seçimde dört modelin karşılaştırılabildiği oyuncu-maç yok.</p> :
      <>{data.narrative && <p className="compare-narrative">{data.narrative}</p>}
        <div className="compare-plots"><ErrorBars rows={data.models} />
          {data.variant !== data.baseline && <GainPlot rows={data.models} baseline={data.baseline} step={data.step} />}
        </div></>}
    {data.step === 'R09' && <H2LongMinutes data={data} />}
    <details><summary>Sayısal sonuçlar ve model kapsamı</summary>
      <div className="table-scroll"><table className="games-table" aria-label="Dört modelin sayısal sonuçları"><thead><tr>
        <th>Model</th><th>Tahmin kapsamı</th><th>Temel MAE (sn)</th><th>Seçili MAE (sn)</th><th>Kazanım (sn)</th><th>%95 aralık (sn)</th><th>İmzalı hata (sn)</th><th>RMSE (sn)</th>
      </tr></thead><tbody>{data.models.map(m => <tr key={m.model}><th scope="row">{m.experimentReportId ? <a href={routeHref(paths.reports,{reportId:m.experimentReportId})}>{h2ModelNames[m.model]}</a> : h2ModelNames[m.model]}</th><td>{integer(m.coverage)}</td><td>{ratio(m.baseMaeSeconds)}</td><td>{ratio(m.maeSeconds)}</td>
        <td>{signedGain(m.gainSeconds)}</td><td>{m.low95Seconds == null ? '—' : signedGain(m.low95Seconds)+' / '+signedGain(m.high95Seconds)}</td>
        <td>{signedGain(m.biasSeconds)}</td><td>{ratio(m.rmseSeconds)}</td></tr>)}</tbody></table></div>
      <p className="form-help">İmzalı hata tahmin eksi gerçekleşendir. Pozitif değer fazla, negatif değer eksik süre tahminidir. RMSE büyük hatalara daha fazla ağırlık verir.</p>
      {data.references?.length > 0 && <div className="table-scroll"><table className="games-table" aria-label="Arşivdeki referanslarla karşılaştırma"><thead><tr><th>Referans</th><th>Model</th><th>Ortak oyuncu-maç</th><th>Referans MAE (sn)</th><th>Model MAE (sn)</th></tr></thead>
        <tbody>{data.references.map(r => <tr key={r.name+r.model}><th>{r.name.toUpperCase()}</th><td>{h2ModelNames[r.model]}</td><td>{integer(r.count)}</td><td>{ratio(r.maeSeconds)}</td><td>{ratio(r.modelMaeSeconds)}</td></tr>)}</tbody></table></div>}
    </details>
  </>;
}
