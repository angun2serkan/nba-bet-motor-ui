import { useCallback, useEffect, useMemo, useState } from 'react';
import H2ArchiveRead from '../components/H2ArchiveRead.jsx';
import H2ComparisonCharts from '../components/H2ComparisonCharts.jsx';
import H2ComparisonDetails from '../components/H2ComparisonDetails.jsx';
import H2ComparisonLaunch, { ParameterValues } from '../components/H2ComparisonLaunch.jsx';
import { comparisonFilters, comparisonQuestions, comparisonSteps, variantName } from '../h2Comparisons.js';
import { deviationGroups, marginBands, marginSides } from '../h2Deviations.js';
import { h2ModelNames, h2SeasonLabel, h2Timestamp } from '../h2TestDefinitions.js';
import { date, integer, ratio } from '../format.js';
import { paths, routeHref } from '../routes.js';
import './h2Comparisons.css';

const seasonLabels=Object.fromEntries([2023,2024,2025,2026].map(y=>[String(y),h2SeasonLabel(y)]));
const states={queued:'Sırada',running:'Eğitim sürüyor',completed:'Tamamlandı',failed:'Başarısız',cancelled:'İptal edildi',interrupted:'Kesintiye uğradı'};
function Select({label,value,options,onChange}) {
  return <label>{label}<select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{Object.entries(options).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>;
}
function Results({ api,job,query,update }) {
  const { step,variant,seasonEndYear,group,side,band }=query;
  const filters=useMemo(()=>comparisonFilters({step,variant,seasonEndYear,group,side,band}),[step,variant,seasonEndYear,group,side,band]);
  const load=useCallback(signal=>api.h2ComparisonSummary(job.id,filters,signal),[api,job.id,filters]);
  return <section className="compare-results" aria-label="Kayıtlı karşılaştırma sonuçları">
    <div className="compare-controls">
      <Select label="Araştırma adımı" value={step} onChange={v=>update({step:v,variant:''})} options={Object.fromEntries(Object.entries(comparisonSteps).map(([k,v])=>[k,k+' · '+v]))} />
      <label>Sezon<select aria-label="Sezon" value={seasonEndYear} onChange={e=>update({seasonEndYear:e.target.value})}><option value="">Dört sezon birlikte</option>{Object.entries(seasonLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <Select label="Oyuncu grubu" value={group} onChange={v=>update({group:v})} options={deviationGroups} />
      <Select label="Takımın devre durumu" value={side} onChange={v=>update({side:v})} options={marginSides} />
      <label>Devre farkı<select aria-label="Devre farkı" value={band} onChange={e=>update({band:e.target.value})}><option value="all">Tüm farklar</option>{Object.entries(marginBands).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    </div>
    <h3>{step} · {comparisonSteps[step]}</h3><p>{comparisonQuestions[step]}</p>
    <H2ArchiveRead load={load}>{data=><>
      <div className="compare-controls"><Select label="Deney girdileri" value={data.variant} onChange={v=>update({variant:v})} options={Object.fromEntries(data.variants.map(v=>[v,variantName(step,v)]))} /></div>
      <H2ComparisonCharts data={data} />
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
function SelectedRun({api,id,query,update,onChange}) {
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
export default function H2ComparisonsPage({api,connected,query,onQueryChange}) {
  const [page,setPage]=useState(1), [revision,refresh]=useState(0), [list,setList]=useState(null), [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    setError('');setList(null);
    if (connected) api.h2Comparisons(page,25,controller.signal).then(data=>{if(!controller.signal.aborted)setList(data);})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[api,connected,page,revision]);
  const selected=query.runId || list?.items[0]?.id;
  useEffect(()=>{
    if (!query.runId && selected) onQueryChange({runId:selected},{replace:true});
  },[query.runId,selected,onQueryChange]);
  function started(job) {
    setPage(1); onQueryChange({runId:job.id}); refresh(v=>v+1);
  }
  return <section className="panel compare-page" aria-labelledby="compare-page-title">
    <div className="section-heading"><div><h2 id="compare-page-title">Model Karşılaştırma</h2>
      <p className="muted">Hangi modelin H2 süresini daha iyi tahmin ettiğini ve her araştırmada eklenen bilginin katkısını incele.</p></div></div>
    <H2ComparisonLaunch api={api} disabled={!connected} onStarted={started} />
    {connected && <>{error && <p role="alert" className="notice danger">{error} <button className="text-button" onClick={()=>refresh(v=>v+1)}>Yeniden dene</button></p>}
      {list && list.total>0 && <div className="compare-controls"><label>Kayıtlı çalışma<select value={selected || ''} onChange={e=>onQueryChange({runId:e.target.value})}>
        {selected && !list.items.some(j=>j.id===selected) && <option value={selected}>Seçili çalışma</option>}
        {list.items.map(j=><option key={j.id} value={j.id}>{j.title} · {h2Timestamp(j.createdAt)}</option>)}</select></label>
        {list.total>25 && <div className="pagination"><button className="secondary-button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Önceki çalışmalar</button><button className="secondary-button" disabled={page*25>=list.total} onClick={()=>setPage(p=>p+1)}>Sonraki çalışmalar</button></div>}
      </div>}
      {selected ? <SelectedRun key={selected} api={api} id={selected} query={query} update={onQueryChange} onChange={()=>refresh(v=>v+1)} /> :
        !error && <p className="empty" role="status">{list?'Henüz kaydedilmiş karşılaştırma yok.':'Kayıtlı çalışmalar yükleniyor…'}</p>}
    </>}
  </section>;
}
