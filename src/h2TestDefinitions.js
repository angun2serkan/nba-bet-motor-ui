import { validPerformanceReport, performanceType } from './h2Performance.js';
import { validFoulReport, foulType } from './h2Fouls.js';
import { deviationType, marginType, validDeviationReport } from './h2Deviations.js';
import { validTrendReport } from './h2Trends.js';
import { validRoleReport } from './h2Roles.js';
import { validSnapshotReport } from './h2Snapshots.js';
import { allocationType, validAllocationReport } from './h2Allocation.js';
import { ablationType, validAblationReport } from './h2Ablation.js';
import { researchType, validResearchReport } from './h2Research.js';
import { comparisonVariants } from './h2Comparisons.js';

export const h2ModelNames = { ridge: 'Ridge', random_forest: 'Random Forest', catboost: 'CatBoost', ebm: 'EBM' };
export const h2CardWindowLabel = value => Number(value) === 0 ? 'Sezon içi' : `Son ${value} maç`;
export const h2SeasonLabel = value => `${Number(value) - 1}–${value}`;
export const h2Timestamp = value => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString('tr-TR') : '—';
export const h2Metric = (value, digits = 1) => Number.isFinite(value) ? value.toLocaleString('tr-TR', { maximumFractionDigits: digits }) : '—';
export const h2Uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

export function h2DefinitionErrors(value) {
  const errors = {};
  if (!value.title?.trim() || value.title.trim().length > 160) errors.title = '1–160 karakter uzunluğunda bir test başlığı girin.';
  if (!value.purpose?.trim() || value.purpose.trim().length > 4000) errors.purpose = 'Neyi test edeceğinizi 1–4.000 karakterle açıklayın.';
  if (!Object.hasOwn(h2ModelNames, value.model)) errors.model = 'Karşılaştırılacak dört modelden birini seçin.';
  if (!Number.isInteger(value.cardWindow) || ![0, 5, 10, 20].includes(value.cardWindow)) errors.cardWindow = 'Geçerli bir kart penceresi seçin.';
  return errors;
}

export function h2DefinitionRequest(value) {
  return { title: value.title.trim(), purpose: value.purpose.trim(), model: value.model, cardWindow: Number(value.cardWindow) };
}

export function validH2Definition(value) {
  return Boolean(value && h2Uuid(value.id) && typeof value.title === 'string' && typeof value.purpose === 'string'
    && Object.hasOwn(h2ModelNames, value.model) && [0, 5, 10, 20].includes(value.cardWindow)
    && value.status === 'definition_saved' && value.protocol?.version === 'h2-daily-current-season-v1');
}

export function validH2Page(value, page, pageSize, itemValid) {
  return Boolean(value && value.page === page && value.pageSize === pageSize && Number.isSafeInteger(value.total)
    && value.total >= 0 && Array.isArray(value.items) && value.items.length <= pageSize
    && value.total >= value.items.length && value.items.every(itemValid));
}

export function validH2Options(value) {
  return Boolean(value && Array.isArray(value.models) && value.models.length === 4
    && new Set(value.models.map(model => model.id)).size === 4 && value.models.every(model => Object.hasOwn(h2ModelNames, model.id))
    && Array.isArray(value.cardWindows) && value.cardWindows.length === 4
    && new Set(value.cardWindows.map(window => window.value)).size === 4
    && value.cardWindows.every(window => [0, 5, 10, 20].includes(window.value))
    && value.protocol?.version === 'h2-daily-current-season-v1' && value.executionAvailable === false);
}

export function validH2Report(value, id) {
  if (value?.reportType === ablationType) return h2Uuid(id) && validAblationReport(value,id);
  if (value?.reportType === allocationType) return h2Uuid(id) && validAllocationReport(value,id);
  if (value?.reportType === researchType) return h2Uuid(id) && validResearchReport(value,id);
  if (['h2_model_comparison','h2_model_experiment'].includes(value?.reportType))
    return value.id === id && h2Uuid(value.id) && h2Uuid(value.runId) && value.status === 'completed' && typeof value.title === 'string'
      && (value.reportType === 'h2_model_comparison' || (Object.hasOwn(h2ModelNames,value.model)
        && Object.hasOwn(comparisonVariants,value.step) && comparisonVariants[value.step].includes(value.variant)));
  if (value?.reportType === performanceType) return validPerformanceReport(value,id);
  if (value?.reportType === foulType) return validFoulReport(value,id);
  if ([deviationType, marginType].includes(value?.reportType)) return validDeviationReport(value,id);
  if (value?.reportType === 'trend_analysis') return validTrendReport(value, id);
  if (value?.reportType === 'role_analysis') return validRoleReport(value, id);
  if (value?.reportType === 'halftime_snapshot') return validSnapshotReport(value) && value.id === id;
  if (value?.reportType === 'data_inventory') return validH2DataInventory(value) && value.id === id;
  if (value?.reportType != null) return false;
  return Boolean(value && value.id === id && typeof value.title === 'string' && typeof value.purpose === 'string'
    && validH2Definition(value.testDefinition) && value.protocol?.version === 'h2-daily-current-season-v1'
    && Array.isArray(value.seasonResults) && value.seasonResults.every(row => row && [2023, 2024, 2025, 2026].includes(row.seasonEndYear))
    && Array.isArray(value.notes) && value.notes.every(note => typeof note === 'string'));
}

const inventoryStatuses = ['ready', 'derivable', 'attention', 'unavailable'];
const inventoryText = value => typeof value === 'string';
const inventoryCount = value => Number.isSafeInteger(value) && value >= 0;
const uniqueBy = (values, key) => new Set(values.map(row => row?.[key])).size === values.length;
const validInventoryCheck = row => Boolean(row && inventoryText(row.id) && inventoryText(row.title)
  && inventoryStatuses.includes(row.status) && inventoryText(row.source) && inventoryText(row.detail)
  && (row.observedCount == null || inventoryCount(row.observedCount))
  && (row.expectedCount == null || inventoryCount(row.expectedCount)));

export function validH2DataInventory(value) {
  if (!value || !h2Uuid(value.id) || value.reportType !== 'data_inventory' || value.version !== 'h2-data-inventory-v1'
    || value.status !== 'completed' || !inventoryText(value.title) || !inventoryText(value.purpose)
    || !inventoryText(value.createdAt) || Number.isNaN(Date.parse(value.createdAt)) || value.protocol?.version !== 'h2-daily-current-season-v1'
    || !Array.isArray(value.seasons) || value.seasons.length !== 4 || !uniqueBy(value.seasons, 'seasonEndYear')) return false;
  let metricKeys;
  for (const season of value.seasons) {
    if (!season || ![2023, 2024, 2025, 2026].includes(season.seasonEndYear)
      || !Array.isArray(season.metrics) || !season.metrics.length || !uniqueBy(season.metrics, 'key')
      || !season.metrics.every(row => row && inventoryText(row.key) && inventoryText(row.label)
        && inventoryCount(row.value) && inventoryText(row.unit) && inventoryText(row.note))
      || !Array.isArray(season.checks) || !uniqueBy(season.checks, 'id') || !season.checks.every(validInventoryCheck)) return false;
    const keys = season.metrics.map(row => row.key).sort().join('|');
    if (metricKeys != null && keys !== metricKeys) return false;
    metricKeys = keys;
  }
  return Boolean(Array.isArray(value.fields) && uniqueBy(value.fields, 'id')
    && value.fields.every(row => validInventoryCheck(row) && inventoryText(row.question))
    && Array.isArray(value.findings) && uniqueBy(value.findings, 'id') && value.findings.every(validInventoryCheck)
    && Array.isArray(value.notes) && value.notes.every(inventoryText));
}
