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
  return Boolean(value && value.id === id && typeof value.title === 'string' && typeof value.purpose === 'string'
    && validH2Definition(value.testDefinition) && value.protocol?.version === 'h2-daily-current-season-v1'
    && Array.isArray(value.seasonResults) && value.seasonResults.every(row => row && [2023, 2024, 2025, 2026].includes(row.seasonEndYear))
    && Array.isArray(value.notes) && value.notes.every(note => typeof note === 'string'));
}
