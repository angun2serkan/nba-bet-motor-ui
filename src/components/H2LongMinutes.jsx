import { useState } from 'react';
import { integer, percent, ratio } from '../format.js';
import { h2ModelNames } from '../h2TestDefinitions.js';
import { signedGain, variantName } from '../h2Comparisons.js';

export default function H2LongMinutes({ data }) {
  const [cohort, setCohort] = useState('actual18Plus');
  const actual = cohort === 'actual18Plus';
  const previous = data.models.find(m => m.previousVariant)?.previousVariant;
  return <><section className="compare-long">
    <h4>{actual ? 'H2’de 18+ dakika oynayanlarda eksik tahmin' : 'Temel H2 tahmini 18+ dakika olanlarda eksik tahmin'}</h4>
    <div className="compare-controls"><label>18 dakika ölçütü<select value={cohort} onChange={e => setCohort(e.target.value)}>
      <option value="actual18Plus">Gerçekleşen H2 ≥ 18 dakika</option>
      <option value="baseline18Plus">Temel H2 tahmini ≥ 18 dakika</option>
    </select></label></div>
    <p className="form-help">{actual
      ? 'Payda, ikinci yarıda en az 18 dakika oynayan oyuncu-maçlardır. Bu grup maçtan sonra belirlenir ve dört model için aynıdır.'
      : 'Payda, ilgili modelin temel tahmini en az 18 dakika olan oyuncu-maçlardır. Bu grup devrede belirlenebilir. Aynı modelin dört girdi sürümünde sabittir.'}
      {' '}Gerçekleşen süre tahmini en az 180 saniye aştığında bir eksik tahmin sayılır.</p>
    <div className="table-scroll"><table className="games-table" aria-label="18 dakika grubunda en az 3 dakika eksik tahminler"><thead><tr>
      <th>Model</th><th>Oyuncu-maç (payda)</th><th>Temelde 3+ dk eksik</th><th>Seçili sürümde 3+ dk eksik</th><th>Temel MAE (sn)</th><th>Seçili MAE (sn)</th><th>İmzalı hata (sn)</th>
    </tr></thead><tbody>{data.models.map(m => {
      const group = m.longMinutes?.[cohort];
      return <tr key={m.model}><th scope="row">{h2ModelNames[m.model]}</th><td>{integer(group?.count)}</td>
        <td>{integer(group?.baseUnder180Count)} <small>({percent(group?.baseUnder180Rate)})</small></td>
        <td>{integer(group?.under180Count)} <small>({percent(group?.under180Rate)})</small></td>
        <td>{ratio(group?.baseMaeSeconds)}</td><td>{ratio(group?.maeSeconds)}</td><td>{signedGain(group?.biasSeconds)}</td></tr>;
    })}</tbody></table></div>
  </section>
    {previous && <details><summary>Son eklenen bilginin katkısı</summary>
      <p className="form-help">Tüm seçili oyuncu-maçlarda önceki sürümün MAE değerinden yeni sürümün MAE değeri çıkarılır. Pozitif kazanım, hatanın azaldığını gösterir.</p>
      <div className="table-scroll"><table className="games-table" aria-label="Bir önceki sürüme göre MAE kazanımı"><caption>Önceki sürüm · {variantName('R09',previous)}</caption>
        <thead><tr><th>Model</th><th>Önceki MAE (sn)</th><th>Seçili MAE (sn)</th><th>Ek kazanım (sn)</th><th>%95 aralık (sn)</th></tr></thead>
        <tbody>{data.models.map(m => <tr key={m.model}><th scope="row">{h2ModelNames[m.model]}</th><td>{ratio(m.previousMaeSeconds)}</td>
          <td>{ratio(m.maeSeconds)}</td><td>{signedGain(m.incrementalGainSeconds)}</td><td>{Number.isFinite(m.incrementalLow95Seconds)
            ? signedGain(m.incrementalLow95Seconds)+' / '+signedGain(m.incrementalHigh95Seconds) : '—'}</td></tr>)}</tbody>
      </table></div>
    </details>}
  </>;
}
