const id = value => Number.isSafeInteger(value) && value > 0;
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const ids = value => Array.isArray(value) && value.length > 0 && value.every(id)
  && value.every((item, index) => index === 0 || item > value[index - 1]);
const countKeys = ['jobs', 'datasets', 'days', 'playerDays', 'windows', 'halves'];

export function historicalCleanupPreviewMatches(value, jobId) {
  return id(jobId) && value?.jobId === jobId && Number.isSafeInteger(value.seasonEndYear)
    && (value.datasetId == null || id(value.datasetId)) && ids(value.jobIds) && value.jobIds.includes(jobId)
    && countKeys.every(key => Number.isSafeInteger(value.counts?.[key]) && value.counts[key] >= 0)
    && value.counts.jobs === value.jobIds.length && value.counts.datasets === (value.datasetId == null ? 0 : 1)
    && typeof value.canDelete === 'boolean' && Array.isArray(value.blockers)
    && value.blockers.every(message => typeof message === 'string' && message.length > 0)
    && (!value.canDelete || value.blockers.length === 0) && hash(value.scopeFingerprint)
    && value.confirmationText === (value.datasetId == null ? `ÇALIŞMA #${jobId} SİL` : `VERİ SETİ #${value.datasetId} SİL`);
}

export function createHistoricalCleanupIntent(preview, confirmation, idempotencyKey, createdAt = new Date().toISOString()) {
  if (!historicalCleanupPreviewMatches(preview, preview?.jobId) || !preview.canDelete
    || confirmation !== preview.confirmationText) throw new Error('Silinecek kapsamı kontrol edip onay metnini aynen yazın.');
  return validateHistoricalCleanupIntent({ version: 1, kind: 'cleanup', jobId: preview.jobId,
    preview, body: { idempotencyKey, expectedFingerprint: preview.scopeFingerprint, confirmation }, createdAt })
    || (() => { throw new Error('Geçerli bir silme isteği oluşturulamadı.'); })();
}

export function validateHistoricalCleanupIntent(value) {
  const preview = value?.preview, body = value?.body;
  if (value?.version !== 1 || value.kind !== 'cleanup' || !historicalCleanupPreviewMatches(preview, value.jobId)
    || !preview.canDelete || typeof body?.idempotencyKey !== 'string' || !body.idempotencyKey.trim()
    || body.idempotencyKey.length > 160 || body.expectedFingerprint !== preview.scopeFingerprint
    || body.confirmation !== preview.confirmationText || typeof value.createdAt !== 'string'
    || Number.isNaN(Date.parse(value.createdAt))) return null;
  return { version: 1, kind: 'cleanup', jobId: value.jobId, preview: structuredClone(preview),
    body: { idempotencyKey: body.idempotencyKey, expectedFingerprint: body.expectedFingerprint, confirmation: body.confirmation }, createdAt: value.createdAt };
}

export function historicalCleanupReceiptMatches(intent, receipt) {
  intent = validateHistoricalCleanupIntent(intent);
  return Boolean(intent && typeof receipt?.cleanupId === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(receipt.cleanupId)
    && receipt.cleanupId !== '00000000-0000-0000-0000-000000000000' && receipt.jobId === intent.jobId
    && (receipt.deletedDatasetId ?? null) === (intent.preview.datasetId ?? null)
    && ids(receipt.deletedJobIds) && JSON.stringify(receipt.deletedJobIds) === JSON.stringify(intent.preview.jobIds)
    && countKeys.every(key => receipt.counts?.[key] === intent.preview.counts[key])
    && typeof receipt.deletedAt === 'string' && !Number.isNaN(Date.parse(receipt.deletedAt)) && typeof receipt.reused === 'boolean');
}

export function historicalCleanupSelectionPatch(receipt, query) {
  const patch = {};
  if (receipt.deletedJobIds.includes(query.jobId)) Object.assign(patch, { jobId: null, jobPage: 1 });
  if (receipt.deletedDatasetId != null && receipt.deletedDatasetId === query.datasetId)
    Object.assign(patch, { datasetId: null, datasetPage: 1, expectedManifestHash: '', asOfDateExclusive: '', dayPage: 1,
      playerId: null, playerFilterId: null, playerPage: 1 });
  return patch;
}
