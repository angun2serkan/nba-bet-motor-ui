import { useCallback, useState } from 'react';
import { h2ModelNames, h2Timestamp } from '../h2TestDefinitions.js';
import { comparisonSteps, variantName } from '../h2Comparisons.js';
import { paths, routeHref } from '../routes.js';
import { ParameterValues } from './H2ComparisonLaunch.jsx';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import H2ComparisonCharts from './H2ComparisonCharts.jsx';
import '../pages/h2Comparisons.css';

export default function H2ComparisonArchive({ value, api }) {
  const experiment = value.reportType === 'h2_model_experiment';
  const [selected,setSelected] = useState(value.step || 'R08');
  const step = experiment ? value.step : selected;
  const summary = value.studyResults?.find(r => r.step === step) || (value.metrics?.step === step ? value.metrics : null);
  const variant = experiment ? value.variant : summary?.variant || (step === 'R08' ? 'combined' : undefined);
  const load = useCallback(signal => api.h2ComparisonSummary(value.runId,{step,variant},signal),[api,value.runId,step,variant]);
  function render(data) {
    const visible = experiment ? {
      ...data,
      models: data.models.filter(m => m.model === value.model),
      references: data.references?.filter(r => r.model === value.model),
      narrative: value.narrative || data.narrative,
    } : data;
    return <H2ComparisonCharts data={visible} />;
  }
  return <section className="compare-report" aria-label="Arşivlenmiş karşılaştırma sonuçları">
    {experiment ? <p><strong>{step} · {comparisonSteps[step]}</strong> · {variantName(step,variant)} · {h2ModelNames[value.model]}</p>
      : <div className="compare-controls"><label>Rapordaki araştırma<select value={step} onChange={e=>setSelected(e.target.value)}>
        {Object.entries(comparisonSteps).map(([key,name])=><option key={key} value={key}>{key} · {name}</option>)}
      </select></label></div>}
    <p className="form-help">{h2Timestamp(value.createdAt)} · Dört sezon · Günlük eğitim</p>
    {summary ? render(summary) : <H2ArchiveRead load={load}>{render}</H2ArchiveRead>}
    <ParameterValues settings={value.settings} />
    {value.sourceRunId && <p><a href={routeHref(paths.reports,{reportId:value.sourceRunId})}>Kaynak R08 performans raporunu aç</a></p>}
    <p><a href={routeHref(paths.h2Comparisons,{runId:value.runId,step,variant})}>Model Karşılaştırma sayfasında incele</a></p>
  </section>;
}
