import { useCallback, useEffect, useMemo, useState } from 'react';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import H2ComparisonCharts from './H2ComparisonCharts.jsx';
import H2MarginVariants from './H2MarginVariants.jsx';
import H2ComparisonDetails from './H2ComparisonDetails.jsx';
import { ParameterValues } from './H2ComparisonLaunch.jsx';
import { comparisonFilters, comparisonQuestions, comparisonSteps, variantName } from '../h2Comparisons.js';
import H2ComparisonFilters, { ComparisonSelect, seasonLabels } from './H2ComparisonFilters.jsx';
import { h2ModelNames, h2SeasonLabel, h2Timestamp } from '../h2TestDefinitions.js';
import { date, integer, ratio } from '../format.js';
import { paths, routeHref } from '../routes.js';
import '../pages/h2Comparisons.css';

const states={queued:'Sırada',running:'Eğitim sürüyor',completed:'Tamamlandı',failed:'Başarısız',cancelled:'İptal edildi',interrupted:'Kesintiye uğradı'};
function Results({ api,job,query,update }) {
  const { seasonEndYear,group,side,band } = query;
  const steps = job.stepKeys || (job.scope === 'R09' ? ['R09'] : Object.keys(comparisonSteps).filter(key => key !== 'R09'));
  const step = steps.includes(query.step) ? query.step : steps[0];
  const variant = step === query.step ? query.variant : '';
  const filters=useMemo(()=>comparisonFilters({step,variant,seasonEndYear,group,side,band}),[step,variant,seasonEndYear,group,side,band]);
  const load=useCallback(signal=>api.h2ComparisonSummary(job.id,filters,signal),[api,job.id,filters]);
  return <section className="compare-results" aria-label="Kayıtlı karşılaştırma sonuçları">
    <div className="compare-controls">
      {steps.length > 1 && <ComparisonSelect label="Araştırma adımı" value={step} onChange={v=>update({step:v,variant:''})}
        options={Object.fromEntries(steps.map(key => [key,key+' · '+comparisonSteps[key]]))} />}
      <H2ComparisonFilters query={query} update={patch => update({step,...patch})} />
    </div>
    <h3>{step} · {comparisonSteps[step]}</h3><p>{comparisonQuestions[step]}</p>
    <H2ArchiveRead load={load}>{data=><>
      <div className="compare-controls"><ComparisonSelect label="Deney girdileri" value={data.variant} onChange={v=>update({step,variant:v})} options={Object.fromEntries(data.variants.map(v=>[v,variantName(step,v)]))} /></div>
      <H2ComparisonCharts data={data} />
      {step === 'R09' && <H2MarginVariants api={api} runId={job.id} filters={filters} current={data} />}
      <H2ComparisonDetails api={api} runId={job.id} filters={filters} />
    </>}</H2ArchiveRead>
    <a href={routeHref(paths.reports,{reportId:job.id})}>Karşılaştırma raporunu aç</a>
  </section>;
}
function TrainingProgress({ job }) {
  const [year,setYear]=useState('');
  if (!job.progress?.length) return null;
  const rows=job.progress.filter(r=>!year || String(r.season)===year);
  return <details><summary>Günlük eğitim ilerlemesi ve süreleri</summary>
    <div className="compare-controls"><label>Eğitim sezonu<select value={year} onChange={e=>setYear(e.target.value)}>
      <option value="">Tüm sezonlar</option>{Object.entries(seasonLabels).map(([k,label])=><option key={k} value={k}>{label}</option>)}
    </select></label></div>
    <p className="form-help">İşlem süresi, o sezonun kaydedilmiş günlük görevlerinde eğitim, tahmin ve arşive yazma için geçen sürelerin toplamıdır.</p>
    {rows.length ? <div className="table-scroll"><table className="games-table" aria-label="Araştırmaya ve modele göre eğitim ilerlemesi"><thead><tr>
      <th>Araştırma</th><th>Model</th><th>Sezon</th><th>Tamamlanan gün</th><th>Son gün</th><th>İşlem süresi (sn)</th>
    </tr></thead><tbody>{rows.map(r=><tr key={[r.step,r.model,r.season].join('-')}><th>{r.step}</th><td>{h2ModelNames[r.model]}</td><td>{h2SeasonLabel(r.season)}</td>
      <td>{integer(r.days)}</td><td>{date(r.lastDay)}</td><td>{Number.isFinite(r.trainingMs) ? ratio(r.trainingMs/1000) : '—'}</td></tr>)}</tbody></table></div>
      : <p className="empty">Bu sezonda henüz tamamlanan gün yok.</p>}
  </details>;
}
export default function H2ComparisonRun({api,id,query,update,onChange}) {
  const [job,setJob]=useState(null), [error,setError]=useState(''), [revision,reload]=useState(0), [resuming,setResuming]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let timer;
    async function read() {
      try {
        const next=await api.h2Comparison(id,controller.signal);
        if (controller.signal.aborted) return;
        if (next.id!==id) throw new Error('Çalışma kimliği seçimle eşleşmiyor.');
        setJob(next); setError('');
        if (['queued','running'].includes(next.status)) timer=setTimeout(read,5000);
      } catch(e) { if (!controller.signal.aborted) setError(e.message); }
    }
    read();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[api,id,revision]);
  async function resume() {
    setResuming(true);
    try { await api.resumeH2Comparison(id); reload(v=>v+1); onChange(); } catch(e){setError(e.message);} finally {setResuming(false);}
  }
  if (error) return <p role="alert" className="notice danger">{error} <button className="text-button" onClick={()=>{setError('');reload(v=>v+1);}}>Yeniden dene</button></p>;
  if (!job) return <p className="empty" role="status">Çalışma yükleniyor…</p>;
  if (query.step === 'R09' && job.scope !== 'R09' && !job.stepKeys?.includes('R09'))
    return <p className="notice warning" role="alert">Seçilen kayıt R09 kapsamına ait değil. Kayıtlı çalışmalardan bir R09 kaydı seçin.</p>;
  return <>
    <div className="compare-status" role="status"><strong>{states[job.status] || job.status}</strong><span>{h2Timestamp(job.createdAt)}</span>
      <span>{integer(job.daysCompleted)}{Number.isFinite(job.totalDays) ? ' / '+integer(job.totalDays) : ''} günlük görev tamamlandı</span></div>
    {job.status==='failed' && <div className="notice danger"><p>{job.error || 'Eğitim tamamlanamadı.'}</p><button className="secondary-button" disabled={resuming} onClick={resume}>Kaldığı yerden sürdür</button></div>}
    <TrainingProgress job={job} />
    <ParameterValues settings={job.settings} />
    {job.sourceRunId && <div className="h2-study-links"><a href={routeHref(paths.reports,{reportId:job.sourceRunId})}>Kaynak R08 raporunu aç</a></div>}
    {job.status==='completed' && <Results api={api} job={job} query={query} update={update} />}
    {['running','queued'].includes(job.status) && <p className="form-help">Günlük görevler araştırma ve model için ayrı sayılır. Dört sezon tamamlandığında sonuçlar bu sayfada açılır.</p>}
  </>;
}
