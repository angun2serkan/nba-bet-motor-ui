import { useCallback, useMemo, useState } from 'react';
import { h2ModelNames, h2Timestamp } from '../h2TestDefinitions.js';
import { comparisonFilters, comparisonQuestions, comparisonSteps, comparisonVariants, r09Q4Explanation, variantName } from '../h2Comparisons.js';
import H2ComparisonFilters, { ComparisonSelect, defaultCohort } from './H2ComparisonFilters.jsx';
import { paths, routeHref } from '../routes.js';
import { ParameterValues } from './H2ComparisonLaunch.jsx';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import H2ComparisonCharts from './H2ComparisonCharts.jsx';
import H2MarginVariants from './H2MarginVariants.jsx';
import '../pages/h2Comparisons.css';

export default function H2ComparisonArchive({ value, api }) {
  const experiment = value.reportType === 'h2_model_experiment';
  const [selected,setSelected] = useState(value.step || value.metrics?.step || 'R08');
  const [chosenVariant,setVariant] = useState('');
  const [cohort,setCohort] = useState(defaultCohort);
  const step = experiment ? value.step : selected;
  const summary = value.studyResults?.find(r => r.step === step) || (value.metrics?.step === step ? value.metrics : null);
  const variant = experiment ? value.variant : chosenVariant || summary?.variant || (step === 'R08' ? 'combined' : undefined);
  const steps = value.studyResults?.map(row => row.step) || [step];
  const filtered = Object.keys(defaultCohort).some(key => cohort[key] !== defaultCohort[key]);
  const filters = useMemo(() => comparisonFilters({step,variant,...cohort}),[step,variant,cohort]);
  const load = useCallback(signal => api.h2ComparisonSummary(value.runId,filters,signal),[api,value.runId,filters]);
  const saved = value.variantResults?.find(row => row.step === step && row.variant === variant) || (summary?.variant === variant ? summary : null);
  function render(data) {
    const visible = experiment ? {
      ...data,
      models: data.models.filter(m => m.model === value.model),
      references: data.references?.filter(r => r.model === value.model),
      narrative: filtered ? '' : value.narrative || data.narrative,
    } : data;
    return <><H2ComparisonCharts data={visible} />
      {step === 'R09' && !experiment && <H2MarginVariants api={api} runId={value.runId} filters={filters} current={data}
        archived={!filtered && value.variantResults?.length === 4 ? value.variantResults : null} />}
    </>;
  }
  return <section className="compare-report" aria-label="Arşivlenmiş karşılaştırma sonuçları">
    {experiment || steps.length === 1 ? <p><strong>{step} · {comparisonSteps[step]}</strong>{experiment && <> · {variantName(step,variant)} · {h2ModelNames[value.model]}</>}</p>
      : <div className="compare-controls"><label>Rapordaki araştırma<select value={step} onChange={e=>{setSelected(e.target.value);setVariant('');}}>
        {steps.map(key=><option key={key} value={key}>{key} · {comparisonSteps[key]}</option>)}
      </select></label></div>}
    {step === 'R09' && <>
      <p>{comparisonQuestions.R09}</p>
      <p className="form-help">{r09Q4Explanation}</p>
      <div className="compare-controls">
        {!experiment && <ComparisonSelect label="Rapordaki girdi sürümü" value={variant} onChange={setVariant}
          options={Object.fromEntries(comparisonVariants.R09.map(key => [key,variantName('R09',key)]))} />}
        <H2ComparisonFilters query={cohort} update={patch => setCohort(values => ({...values,...patch}))} />
      </div>
    </>}
    <p className="form-help">{h2Timestamp(value.createdAt)} · Dört sezon · Günlük eğitim</p>
    {saved && !filtered ? render(saved) : <H2ArchiveRead load={load}>{render}</H2ArchiveRead>}
    <ParameterValues settings={value.settings} />
    {value.sourceRunId && <p><a href={routeHref(paths.reports,{reportId:value.sourceRunId})}>Kaynak R08 performans raporunu aç</a></p>}
    <p><a href={routeHref(paths.h2Comparisons,{runId:value.runId,step,variant,...cohort})}>Model Karşılaştırma sayfasında incele</a></p>
  </section>;
}
