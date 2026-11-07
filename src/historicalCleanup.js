const id = value => Number.isSafeInteger(value) && value > 0;
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const ids = value => Array.isArray(value) && value.length > 0 && value.every(id)
  && value.every((item, index) => index === 0 || item > value[index - 1]);
const countKeys = ['jobs', 'datasets', 'days', 'playerDays', 'windows', 'halves'];
const cleanupStatuses = ['queued', 'running', 'pause_requested', 'paused', 'failed', 'succeeded', 'cancelled'];
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)
  && value !== '00000000-0000-0000-0000-000000000000';
const validCounts = value => countKeys.every(key => Number.isSafeInteger(value?.[key]) && value[key] >= 0);

export const historicalCleanupActive = value => ['queued', 'running', 'pause_requested'].includes(value?.status);
export const historicalCleanupFences = value => !['succeeded', 'cancelled'].includes(value?.status);
export const historicalCleanupStatusLabel = value => ({ queued: 'Sırada', running: 'Temizleniyor', pause_requested: 'Duraklatma bekleniyor',
  paused: 'Duraklatıldı', failed: 'Hata · devam ettirilebilir', succeeded: 'Tamamlandı', cancelled: 'Silme başlamadan iptal edildi' }[value] || value || '—');
export const historicalCleanupPhaseLabel = value => ({ validate: 'Kapsam doğrulanıyor', validating: 'Kapsam doğrulanıyor', queued: 'Başlaması bekleniyor',
  halves: 'Yarı sonuçları', windows: 'Hesap pencereleri', player_days: 'Oyuncu-gün kayıtları', playerDays: 'Oyuncu-gün kayıtları',
  days: 'Maç günü kayıtları', jobs: 'Üretim çalışmaları', dataset: 'Veri seti ve son doğrulama', datasets: 'Veri seti ve son doğrulama',
  finalize: 'Son doğrulama', finalizing: 'Son doğrulama', completed: 'Tamamlandı', succeeded: 'Tamamlandı' }[value] || value || '—');

export function historicalCleanupJobValid(value) {
  return Boolean(uuid(value?.cleanupId) && id(value.jobId) && Number.isSafeInteger(value.seasonEndYear)
    && (value.datasetId == null || id(value.datasetId)) && ids(value.jobIds) && value.jobIds.includes(value.jobId)
    && cleanupStatuses.includes(value.status) && typeof value.phase === 'string'
    && typeof value.idempotencyKey === 'string' && value.idempotencyKey.length > 0 && hash(value.scopeFingerprint)
    && validCounts(value.expectedCounts) && validCounts(value.deletedCounts)
    && value.expectedCounts.jobs === value.jobIds.length && value.expectedCounts.datasets === (value.datasetId == null ? 0 : 1)
    && countKeys.every(key => value.deletedCounts[key] <= value.expectedCounts[key])
    && ['canPause', 'canResume', 'canCancel'].every(key => typeof value[key] === 'boolean')
    && !(value.canCancel && (value.destructiveStartedAt != null || countKeys.some(key => value.deletedCounts[key] > 0)))
    && (value.status !== 'succeeded' || (countKeys.every(key => value.deletedCounts[key] === value.expectedCounts[key])
      && historicalCleanupJobReceiptMatches(value))));
}

export function historicalCleanupJobReceiptMatches(value) {
  const receipt = value?.receipt;
  return Boolean(receipt && receipt.cleanupId === value.cleanupId && receipt.jobId === value.jobId
    && (receipt.deletedDatasetId ?? null) === (value.datasetId ?? null)
    && JSON.stringify(receipt.deletedJobIds) === JSON.stringify(value.jobIds)
    && countKeys.every(key => receipt.counts?.[key] === value.expectedCounts?.[key])
    && typeof receipt.deletedAt === 'string' && !Number.isNaN(Date.parse(receipt.deletedAt)));
}

export function historicalCleanupJobMatches(intent, job) {
  intent = validateHistoricalCleanupIntent(intent);
  return Boolean(intent && historicalCleanupJobValid(job) && job.jobId === intent.jobId
    && job.idempotencyKey === intent.body.idempotencyKey && job.scopeFingerprint === intent.body.expectedFingerprint
    && job.seasonEndYear === intent.preview.seasonEndYear && (job.datasetId ?? null) === (intent.preview.datasetId ?? null)
    && JSON.stringify(job.jobIds) === JSON.stringify(intent.preview.jobIds)
    && countKeys.every(key => job.expectedCounts[key] === intent.preview.counts[key]));
}

export function historicalCleanupProgress(job) {
  if (!validCounts(job?.expectedCounts) || !validCounts(job?.deletedCounts)) return { deleted: null, expected: null, percent: null };
  const expected = countKeys.reduce((sum, key) => sum + job.expectedCounts[key], 0);
  const deleted = countKeys.reduce((sum, key) => sum + job.deletedCounts[key], 0);
  return { deleted, expected, percent: job.status === 'succeeded' ? 100 : Math.min(99.9, Math.max(0, expected ? deleted / expected * 100 : 0)) };
}

// A delayed acceptance/read may describe an earlier committed checkpoint.
export function mergeHistoricalCleanupJob(previous, incoming) {
  if (!previous || previous.cleanupId !== incoming.cleanupId || previous.scopeFingerprint !== incoming.scopeFingerprint) return incoming;
  if (['succeeded', 'cancelled'].includes(previous.status) && previous.status !== incoming.status) return previous;
  return historicalCleanupProgress(previous).deleted > historicalCleanupProgress(incoming).deleted ? previous : incoming;
}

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
