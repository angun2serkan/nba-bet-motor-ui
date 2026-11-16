import H2ComparisonWorkspace from '../components/H2ComparisonWorkspace.jsx';
import { ComparisonSelect } from '../components/H2ComparisonFilters.jsx';
import './h2Comparisons.css';

export default function H2ComparisonsPage({api,connected,query,onQueryChange}) {
  const scope = query.step === 'R09' ? 'R09' : 'R04-R08';
  return <section className="panel compare-page" aria-labelledby="compare-page-title">
    <div className="section-heading"><div><h2 id="compare-page-title">Model Karşılaştırma</h2>
      <p className="muted">Hangi modelin H2 süresini daha iyi tahmin ettiğini ve her araştırmada eklenen bilginin katkısını incele.</p></div></div>
    <div className="compare-controls"><ComparisonSelect label="Araştırma kapsamı" value={scope}
      options={{'R04-R08':'R04–R08 · Süre, rol, faul ve performans',R09:'R09 · Devre farkı, rol ve geçmiş Q4'}}
      onChange={value => onQueryChange({runId:null,step:value === 'R09' ? 'R09' : 'R04',variant:''})} /></div>
    <H2ComparisonWorkspace key={scope} {...{api,connected,query,onQueryChange,scope}} />
  </section>;
}
