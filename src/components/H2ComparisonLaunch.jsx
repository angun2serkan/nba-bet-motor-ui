import { useRef, useState } from 'react';
import { h2ModelNames } from '../h2TestDefinitions.js';

const fields = {
  ridge: [['alpha','Ceza katsayısı',0,1000000,'any']],
  random_forest: [['n_estimators','Ağaç sayısı',1,256,1],['max_depth','En fazla derinlik',1,24,1],['min_samples_leaf','Yaprakta en az oyuncu-maç',1,256,1]],
  catboost: [['iterations','Ağaç sayısı',1,512,1],['depth','Derinlik',1,10,1],['learning_rate','Öğrenme hızı',0,1,'any']],
  ebm: [['max_rounds','En fazla tur',1,1024,1],['max_bins','En fazla aralık',4,256,1],['interactions','Etkileşim sayısı',0,10,1],['learning_rate','Öğrenme hızı',0,1,'any']],
};
export function ParameterValues({ settings }) {
  const params = settings?.parameters;
  if (!params) return null;
  return <details><summary>Kullanılan model ayarları</summary>
    <dl className="compare-params">{Object.entries(fields).map(([id,opts])=><div key={id}><dt>{h2ModelNames[id]}</dt><dd>{opts.filter(([key])=>params[id]?.[key]!=null).map(([key,label])=>label+' '+params[id][key]).join(' · ') || 'Varsayılan'}</dd></div>)}</dl>
  </details>;
}
export default function H2ComparisonLaunch({ api,onStarted,disabled,scope }) {
  const disclosure=useRef(null);
  const [params,setParams]=useState({}), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [request,setRequest]=useState(null);
  function change(model,key,value) {
    const next={...params,[model]:{...params[model]}};
    if (value==='') delete next[model][key]; else next[model][key]=value;
    if (!Object.keys(next[model]).length) delete next[model];
    setParams(next); setRequest(null); setError('');
  }
  async function start(event) {
    event.preventDefault();
    if (busy || disabled) return;
    const parameters=Object.fromEntries(Object.entries(params).map(([model, options]) =>
      [model, Object.fromEntries(Object.entries(options).map(([key, value])=>[key,Number(value)]))]));
    const body=request || {idempotencyKey:crypto.randomUUID(),parameters,scope};
    setRequest(body); setBusy(true); setError('');
    try {
      const result=await api.startH2Comparison(body);
      onStarted(result); setRequest(null);
      if (disclosure.current) disclosure.current.open=false;
    } catch(e) { setError(e.message); } finally { setBusy(false); }
  }
  return <details className="compare-launch" ref={disclosure}><summary>Yeni karşılaştırma başlat</summary>
    <p className="form-help">{scope === 'R09' ? 'R09 için dört girdi sürümü' : 'R04–R08 araştırmaları'} dört model ve dört sezon için çalışır. Değerlendirme 1 Ocak 2023’te başlar. Her maç günü için modeller yalnız o sezonun önceki günleriyle eğitilir.</p>
    <form onSubmit={start}><fieldset disabled={busy || disabled}>
      <legend>Model ayarları</legend><p className="form-help">Değiştirmek istediğin ayarı gir. Boş bıraktığın alanlar çalışmanın varsayılan değerlerini kullanır.</p>
      <div className="compare-settings">{Object.entries(fields).map(([model,opts])=><div key={model}><h4>{h2ModelNames[model]}</h4>{opts.map(([key,label,min,max,step])=><label key={key}>{label}
        <input type="number" aria-label={h2ModelNames[model]+' '+label} min={min} max={max} step={step} value={params[model]?.[key] ?? ''} placeholder="Varsayılan" onChange={e=>{
            const input=e.currentTarget;
            const positiveOnly=key==='alpha' || key==='learning_rate';
            input.setCustomValidity(positiveOnly && input.value!=='' && input.valueAsNumber<=0 ? 'Sıfırdan büyük bir değer gir.' : '');
            change(model,key,input.value);
          }} /></label>)}</div>)}</div>
    </fieldset>{error && <p className="notice danger" role="alert">{error}</p>}
      <button type="submit" className="primary-button" disabled={busy || disabled}>{busy?'Gönderiliyor…':request ? 'Aynı isteği yeniden dene' : 'Dört model için çalışmayı başlat'}</button>
    </form>
  </details>;
}
