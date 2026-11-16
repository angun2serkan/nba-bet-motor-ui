import { useCallback, useState } from 'react';
import H2ComparisonWorkspace from './H2ComparisonWorkspace.jsx';
import { defaultCohort } from './H2ComparisonFilters.jsx';
import { paths, routeHref } from '../routes.js';
import { r09Q4Explanation } from '../h2Comparisons.js';

export default function H2MarginWorkspace({ api, connected }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState({ ...defaultCohort, step:'R09', variant:'', runId:null });
  const update = useCallback(patch => setQuery(previous => ({...previous,...patch})),[]);
  return <section className="h2-r00-section" aria-labelledby="h2-r09-heading">
    <div className="h2-r00-header">
      <h3 id="h2-r09-heading">R09 — Devre farkı, rol ve geçmiş Q4 kullanımı</h3>
      <button type="button" className="secondary-button h2-r00-toggle" aria-label={open ? 'R09 bölümünü kapat' : 'R09 bölümünü aç'}
        aria-expanded={open} aria-controls="h2-r09-content" onClick={() => setOpen(v => !v)}>
        {open ? 'Kapat' : 'Aç'} <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
    </div>
    <div id="h2-r09-content" className="h2-r00-content compare-report" hidden={!open}>{open && <>
      <p>Ridge, Random Forest, CatBoost ve EBM aynı oyuncu-maçlarda dört girdi sürümüyle karşılaştırılır. Her sürümde önceki girdiler korunur.</p>
      <ol><li>İlk yarı süresi, rol, kadro, fauller ve ilk yarı istatistikleriyle temel tahmin yapılır.</li>
        <li>Takımın devrede önde veya geride olduğu ve sayı farkı eklenir.</li>
        <li>İlk beş ile yedeklerin sürelerinin bu farka nasıl tepki verdiği modellenir.</li>
        <li>{r09Q4Explanation}</li></ol>
      <p><a href={routeHref(paths.h2Comparisons,query)}>R09’u Model Karşılaştırma sayfasında aç</a></p>
      {connected ? <H2ComparisonWorkspace api={api} connected={connected} query={query} onQueryChange={update} scope="R09" />
        : <p className="notice warning">R09 sonuçları için backend bağlantısı gerekli.</p>}
    </>}</div>
  </section>;
}
