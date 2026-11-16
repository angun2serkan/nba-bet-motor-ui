export const researchType = 'h2_research_synthesis';

export function validResearchReport(report, id) {
  return report?.reportType === researchType && report.id === id && /^H0[1-6]$/.test(report.questionId)
    && typeof report.question === 'string' && typeof report.summary === 'string' && typeof report.title === 'string'
    && typeof report.primaryVariant === 'string' && Array.isArray(report.candidates) && Array.isArray(report.scope?.seasons);
}

export function validResearchSlice(value, id, filters) {
  if (value?.reportId !== id || value.model !== filters.model || value.season !== filters.season || value.group !== filters.group)
    return false;
  const m = value.metrics;
  return m === null || (Number.isSafeInteger(m?.common) && m.common >= 0 && m.model === filters.model
    && Array.isArray(m.calibration) && Array.isArray(m.variantEffects));
}

export const observedBand = row => Number.isFinite(row.low95Seconds) && Number.isFinite(row.high95Seconds)
  ? [row.predictedSeconds - row.high95Seconds, row.predictedSeconds - row.low95Seconds] : null;
