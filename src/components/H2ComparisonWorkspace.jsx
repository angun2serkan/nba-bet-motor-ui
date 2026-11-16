import { useEffect, useState } from 'react';
import H2ComparisonLaunch from './H2ComparisonLaunch.jsx';
import H2ComparisonRun from './H2ComparisonRun.jsx';
import { h2Timestamp } from '../h2TestDefinitions.js';
import { supportsR09 } from '../h2Comparisons.js';

export default function H2ComparisonWorkspace({api,connected,query,onQueryChange,scope}) {
  const [page,setPage]=useState(1), [revision,refresh]=useState(0), [list,setList]=useState(null), [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    setError('');setList(null);
    if (connected) api.h2Comparisons(page,25,controller.signal,scope).then(data=>{if(!controller.signal.aborted)setList(data);})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[api,connected,page,revision,scope]);
  const ready = scope !== 'R09' || supportsR09(list);
  const selected = ready ? query.runId || list?.items[0]?.id : null;
  useEffect(()=>{
    if (!query.runId && selected) onQueryChange({runId:selected},{replace:true});
  },[query.runId,selected,onQueryChange]);
  function started(job) {
    setPage(1); onQueryChange({runId:job.id}); refresh(v=>v+1);
  }
  return <>
    <H2ComparisonLaunch api={api} disabled={!connected || !ready} onStarted={started} scope={scope} />
    {connected && <>{error && <p role="alert" className="notice danger">{error} <button className="text-button" onClick={()=>refresh(v=>v+1)}>Yeniden dene</button></p>}
      {list && !ready && <p className="notice warning" role="alert">Bağlı backend R09 çalışmalarını desteklemiyor. R09 için backend’i güncelleyip yeniden başlatın. <button className="text-button" onClick={()=>refresh(v=>v+1)}>Yeniden dene</button></p>}
      {ready && list && list.total>0 && <div className="compare-controls"><label>Kayıtlı çalışma<select value={selected || ''} onChange={e=>onQueryChange({runId:e.target.value})}>
        {selected && !list.items.some(j=>j.id===selected) && <option value={selected}>Seçili çalışma</option>}
        {list.items.map(j=><option key={j.id} value={j.id}>{j.title} · {h2Timestamp(j.createdAt)}</option>)}</select></label>
        {list.total>25 && <div className="pagination"><button className="secondary-button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Önceki çalışmalar</button><button className="secondary-button" disabled={page*25>=list.total} onClick={()=>setPage(p=>p+1)}>Sonraki çalışmalar</button></div>}
      </div>}
      {selected ? <H2ComparisonRun key={selected} api={api} id={selected} query={query} update={onQueryChange} onChange={()=>refresh(v=>v+1)} /> :
        !error && (ready || !list) && <p className="empty" role="status">{list?'Henüz kaydedilmiş karşılaştırma yok.':'Kayıtlı çalışmalar yükleniyor…'}</p>}
    </>}
  </>;
}

