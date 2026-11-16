import { useCallback, useState } from 'react';
import { h2ModelNames } from '../h2TestDefinitions.js';
import { comparisonVariants, signedGain, variantName } from '../h2Comparisons.js';
import { integer, percent, ratio } from '../format.js';
import H2ArchiveRead from './H2ArchiveRead.jsx';

function VariantTable({ rows, model }) {
  return <div className="table-scroll"><table className="games-table" aria-label="Dört R09 girdi sürümünün karşılaştırması">
    <thead><tr><th>Girdi sürümü</th><th>Ortak oyuncu-maç</th><th>MAE (sn)</th><th>İmzalı hata (sn)</th>
      <th>Önceki sürüme göre kazanım (sn)</th><th>H2 ≥ 18 dk oyuncu-maç</th><th>3+ dk eksik (sayı ve oran)</th></tr></thead>
    <tbody>{rows.map(row => {
      const metrics = row.models.find(item => item.model === model);
      const cohort = metrics?.longMinutes?.actual18Plus;
      return <tr key={row.variant}><th scope="row">{variantName('R09',row.variant)}</th><td>{integer(row.common)}</td>
        <td>{ratio(metrics?.maeSeconds)}</td><td>{signedGain(metrics?.biasSeconds)}</td><td>{signedGain(metrics?.incrementalGainSeconds)}</td>
        <td>{integer(cohort?.count)}</td><td>{integer(cohort?.under180Count)} ({percent(cohort?.under180Rate)})</td></tr>;
    })}</tbody>
  </table></div>;
}

export default function H2MarginVariants({ api, runId, filters, current, archived }) {
  const [open,setOpen] = useState(false), [model,setModel] = useState('ridge');
  const load = useCallback(signal => Promise.all(comparisonVariants.R09.map(variant =>
    variant === current.variant ? current : api.h2ComparisonSummary(runId,{...filters,step:'R09',variant},signal)
  )),[api,runId,filters,current]);
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>Dört girdi sürümünü karşılaştır</summary>
    {open && <><div className="compare-controls"><label>Girdi karşılaştırmasındaki model<select value={model} onChange={e => setModel(e.target.value)}>
      {Object.entries(h2ModelNames).map(([id,name]) => <option value={id} key={id}>{name}</option>)}
    </select></label></div>
      <p className="form-help">Pozitif kazanım, son eklenen bilgiden sonra ortalama mutlak hatanın kaç saniye azaldığını gösterir. Son iki sütun ikinci yarıda en az 18 dakika oynayanları kapsar.</p>
      {archived ? <VariantTable rows={archived} model={model} /> : <H2ArchiveRead load={load}>{rows => <VariantTable rows={rows} model={model} />}</H2ArchiveRead>}
    </>}
  </details>;
}
