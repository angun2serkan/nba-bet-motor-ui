export const historicalModelReadVersion = 'historical-model-read-v1';
export const historicalFullReviewExclusion = dataset => dataset?.contractVersion === 'historical-player-day-v2';
const id = value => Number.isSafeInteger(value) && value > 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
const text = value => typeof value === 'string' && value.length > 0;
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const historicalInspectionDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
const timestamp = value => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const immutableFields = ['datasetId', 'datasetHash', 'manifestHash', 'publicationJobId', 'seasonEndYear', 'fromDate', 'toDate',
  'expectedDayCount', 'expectedPlayerDayCount', 'contractVersion', 'sourceId', 'snapshotId', 'sourceHash',
  'referencePublicationId', 'referenceManifestHash', 'profileId', 'profileHash', 'profileVersion', 'calculatorVersion', 'numericContractVersion'];

export function historicalDatasetMatches(value, datasetId, pinnedManifest = '') {
  if (!id(datasetId) || value?.datasetId !== datasetId || !Number.isSafeInteger(value.seasonEndYear)
    || value.seasonEndYear < 1947 || value.seasonEndYear > 9998
    || !historicalInspectionDate(value.fromDate) || !historicalInspectionDate(value.toDate) || value.fromDate > value.toDate
    || value.fromDate < `${value.seasonEndYear - 1}-10-01` || value.toDate > `${value.seasonEndYear}-10-01`
    || !['building', 'published', 'failed', 'deleting'].includes(value.status)) return false;
  if (value.cleanupJobId != null && (typeof value.cleanupJobId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value.cleanupJobId))) return false;
  if (!['sourceId', 'snapshotId', 'referencePublicationId', 'profileId'].every(field => id(value[field]))
    || !['sourceHash', 'referenceManifestHash', 'profileHash', 'datasetHash'].every(field => hash(value[field]))
    || !['profileVersion', 'calculatorVersion', 'numericContractVersion', 'contractVersion'].every(field => text(value[field]))
    || !['expectedDayCount', 'expectedPlayerDayCount', 'readyDayCount', 'readyPlayerDayCount'].every(field => count(value[field]))) return false;
  if (value.manifestHash != null && !hash(value.manifestHash)) return false;
  if (value.publicationJobId != null && !id(value.publicationJobId)) return false;
  if (value.status === 'published' && (!hash(value.manifestHash) || !id(value.publicationJobId) || !timestamp(value.publishedAt))) return false;
  return !pinnedManifest || hash(pinnedManifest) && value.manifestHash === pinnedManifest;
}

export const historicalNumericReady = (dataset, pinnedManifest = '') => Boolean(dataset?.status === 'published'
  && historicalDatasetMatches(dataset, dataset.datasetId, pinnedManifest));

export const historicalInspectionDatasetKey = dataset => dataset ? JSON.stringify([
  dataset.datasetId, dataset.datasetHash, dataset.manifestHash ?? null, dataset.sourceId, dataset.referencePublicationId, dataset.profileId,
  dataset.status, dataset.cleanupJobId ?? null,
]) : '';

export function historicalInspectionPage(value) {
  return Boolean(value && id(value.page) && [25, 50, 100].includes(value.pageSize) && count(value.total)
    && Array.isArray(value.items) && value.items.length <= value.pageSize);
}

export function historicalDayMatches(value, dataset, date = value?.asOfDateExclusive) {
  return Boolean(dataset && value?.datasetId === dataset.datasetId && historicalInspectionDate(date)
    && value.asOfDateExclusive === date && date >= dataset.fromDate && date <= dataset.toDate
    && count(value.gameCount) && count(value.excludedGameCount) && value.excludedGameCount <= value.gameCount
    && (value.expectedPlayerCount == null || count(value.expectedPlayerCount)) && count(value.storedPlayerCount) && text(value.status));
}

const envelopeMatches = (response, dataset) => Boolean(dataset && response?.datasetId === dataset.datasetId
  && response.datasetHash === dataset.datasetHash && (response.manifestHash ?? null) === (dataset.manifestHash ?? null));

export function historicalDaysMatch(response, dataset) {
  return envelopeMatches(response, dataset) && historicalInspectionPage(response.days)
    && response.days.items.every(day => historicalDayMatches(day, dataset));
}

export function historicalPlayerRowMatches(row, dataset) {
  const excludedCountMatches = historicalFullReviewExclusion(dataset)
    ? row?.coverageStatus === 'review_games_excluded' ? row.excludedPlayerGames === null
      : row?.coverageStatus === 'complete' && row.excludedPlayerGames === 0
    : count(row?.excludedPlayerGames);
  return Boolean(id(row?.playerDayId) && id(row.playerId) && (row.annualCardId == null || id(row.annualCardId))
    && hash(row.inputHash) && hash(row.resultHash) && text(row.status) && text(row.coverageStatus)
    && count(row.includedPlayerGames) && excludedCountMatches
    && (row.daysSinceLastObservation == null || count(row.daysSinceLastObservation))
    && (row.daysSinceLastParticipation == null || count(row.daysSinceLastParticipation)));
}

export function historicalPlayersMatch(response, dataset, date) {
  return envelopeMatches(response, dataset) && historicalDayMatches(response.day, dataset, date)
    && historicalInspectionPage(response.players) && response.players.items.every(row => historicalPlayerRowMatches(row, dataset));
}

export function historicalInspectionHalf(window, half) {
  if (!['H1', 'H2'].includes(half)) return null;
  return window?.halves?.[half] ?? window?.halves?.[half === 'H1' ? '0' : '1'] ?? null;
}

function windowMatches(window, size, cutoff) {
  if (!window || window.windowSize !== size || (size === 0 ? window.halfLife != null : window.halfLife !== size)
    || !['gamesObserved', 'gamesPlayed', 'gamesParticipationKnown'].every(field => count(window[field]))) return false;
  if (!['firstObservedDate', 'latestObservedDate', 'latestPlayedDate'].every(field => window[field] == null
    || historicalInspectionDate(window[field]) && window[field] < cutoff)) return false;
  return ['H1', 'H2'].every(scope => {
    const half = historicalInspectionHalf(window, scope);
    return half && (half.scope === scope || half.scope === (scope === 'H1' ? 0 : 1))
      && half.metrics && typeof half.metrics === 'object' && !Array.isArray(half.metrics)
      && half.shooting && typeof half.shooting === 'object' && !Array.isArray(half.shooting)
      && half.ratios && typeof half.ratios === 'object' && !Array.isArray(half.ratios);
  });
}

export function historicalPlayerDetailMatches(response, dataset, date, playerId) {
  if (!historicalNumericReady(dataset) || response?.readContractVersion !== historicalModelReadVersion || !id(playerId)
    || !historicalInspectionDate(date) || date < dataset.fromDate || date > dataset.toDate) return false;
  const header = response.dataset, value = response.value;
  if (!header || !immutableFields.every(field => header[field] === dataset[field])
    || !timestamp(header.publishedAt) || Date.parse(header.publishedAt) !== Date.parse(dataset.publishedAt)
    || value?.datasetId !== dataset.datasetId || value.playerId !== playerId || value.asOfDateExclusive !== date
    || !historicalPlayerRowMatches(value, dataset) || (value.referenceSeasonEndYear != null && value.referenceSeasonEndYear !== dataset.seasonEndYear - 1)
    || !['available', 'annual_reference_missing'].includes(value.referenceStatus)) return false;
  if (value.annualCardId == null ? value.referenceStatus !== 'annual_reference_missing' || value.referenceSeasonEndYear != null
    : value.referenceStatus !== 'available' || value.referenceSeasonEndYear !== dataset.seasonEndYear - 1) return false;
  return [0, 5, 10, 20].every(size => windowMatches(value.windows?.[size], size, date))
    && Array.isArray(value.teamStints) && Array.isArray(value.issues);
}
