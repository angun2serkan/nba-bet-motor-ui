import { historicalPreviewMatches, historicalSeasonBounds } from './historicalCards.js';
import { historicalCleanupJobMatches, historicalCleanupReceiptMatches, validateHistoricalCleanupIntent } from './historicalCleanup.js';

export const HISTORICAL_INTENT_STORAGE_KEY = 'nba-bet-motor.historical-production-intent.v1';
const maximumStoredIntentLength = 262144;
const statuses = ['queued', 'capturing', 'running', 'cancel_requested', 'prepared', 'succeeded', 'partial', 'failed', 'cancelled', 'interrupted'];
const id = value => Number.isSafeInteger(value) && value > 0;
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const key = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160;
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;

export const historicalJobActive = job => ['queued', 'capturing', 'running', 'cancel_requested', 'prepared'].includes(job?.status);
export const historicalJobCanCancel = job => ['queued', 'capturing', 'running'].includes(job?.status);
export const historicalJobCanRetry = job => ['partial', 'failed', 'cancelled', 'interrupted'].includes(job?.status);
export const historicalJobStatusLabel = status => ({ queued: 'Sırada', capturing: 'Kaynak hazırlanıyor', running: 'Oyuncu-günler hesaplanıyor',
  cancel_requested: 'İptal bekleniyor', prepared: 'Hesap hazır · yayın bekleniyor', succeeded: 'Başarılı', partial: 'Kısmen tamamlandı',
  failed: 'Başarısız', cancelled: 'İptal edildi', interrupted: 'Kesintiye uğradı', building: 'Hazırlanıyor', published: 'Yayımlandı' }[status] || status || '—');
export const historicalJobStatusTone = status => ['succeeded', 'published'].includes(status) ? 'success'
  : status === 'failed' ? 'danger' : ['partial', 'interrupted', 'cancelled', 'cancel_requested'].includes(status) ? 'warning' : 'neutral';

export function historicalProgress(job) {
  const progress = (ready, expected) => {
    ready = count(ready); expected = count(expected);
    return { ready, expected, percent: ready == null || expected == null || expected === 0 ? null : Math.min(100, Math.max(0, ready / expected * 100)) };
  };
  return { days: progress(job?.readyDayCount, job?.expectedDayCount), players: progress(job?.readyPlayerDayCount, job?.expectedPlayerDayCount) };
}

function scope(value) {
  if (!Number.isSafeInteger(value?.seasonEndYear) || !id(value?.referencePublicationId) || !validDate(value?.fromDate)
    || !validDate(value?.toDate) || value.fromDate > value.toDate) return null;
  let bounds;
  try { bounds = historicalSeasonBounds(value.seasonEndYear); } catch { return null; }
  if (value.fromDate < bounds.min || value.toDate > bounds.max) return null;
  return { seasonEndYear: value.seasonEndYear, referencePublicationId: value.referencePublicationId, fromDate: value.fromDate, toDate: value.toDate };
}

export function historicalProductionRequest(preview, selectionKey, kind, idempotencyKey) {
  const selection = scope(preview?.scope);
  if (!selection || !historicalPreviewMatches(preview, selection) || selectionKey !== JSON.stringify([
    String(selection.seasonEndYear), String(selection.referencePublicationId), selection.fromDate, selection.toDate,
  ]) || preview.status !== 'ready' || preview.canCapture !== true) throw new Error('Üretimden önce güncel seçimin kapsamını kontrol edin.');
  if (!key(idempotencyKey)) throw new Error('Geçerli bir istek anahtarı oluşturulamadı.');
  if (!['start', 'refresh'].includes(kind)) throw new Error('Geçersiz üretim işlemi.');
  if (kind === 'start' && preview.existingSourceId != null) {
    if (!id(preview.existingSourceId)) throw new Error('Dondurulmuş kaynak kimliği geçersiz.');
    return { kind: 'start', body: { ...selection, sourceId: preview.existingSourceId, idempotencyKey } };
  }
  if (!hash(preview.inputHash)) throw new Error('Kaynak sürümü doğrulanamadı. Kapsamı tekrar kontrol edin.');
  return { kind: 'refresh', body: { ...selection, expectedSourceHash: preview.inputHash, idempotencyKey } };
}

function parentSnapshot(job) {
  const selected = scope(job);
  if (!selected || !id(job?.jobId) || !id(job?.profileId) || !statuses.includes(job.status)
    || (job.sourceId != null && !id(job.sourceId)) || (job.datasetId != null && !id(job.datasetId))) return null;
  const mode = job.sourceSelectionMode ?? 'frozen';
  if (!['frozen', 'capture_expected'].includes(mode) || (mode === 'capture_expected' && !hash(job.expectedSourceHash))) return null;
  return { ...selected, jobId: job.jobId, profileId: job.profileId, sourceId: job.sourceId ?? null, datasetId: job.datasetId ?? null,
    sourceSelectionMode: mode, expectedSourceHash: mode === 'capture_expected' ? job.expectedSourceHash : null };
}

export function createHistoricalIntent(kind, { preview, selectionKey, job, idempotencyKey, createdAt = new Date().toISOString() } = {}) {
  let value;
  if (kind === 'start' || kind === 'refresh') value = { version: 1, ...historicalProductionRequest(preview, selectionKey, kind, idempotencyKey), createdAt };
  else {
    const parent = parentSnapshot(job);
    if (!parent || (kind === 'cancel' ? !historicalJobCanCancel(job) : kind !== 'retry' || !historicalJobCanRetry(job)))
      throw new Error('Bu çalışma için işlem artık uygun değil. Durumu yenileyin.');
    value = { version: 1, kind, jobId: job.jobId, parent, body: kind === 'retry' ? { idempotencyKey } : null, createdAt };
  }
  const valid = validateHistoricalIntent(value);
  if (!valid) throw new Error('Üretim isteği güvenli biçimde oluşturulamadı.');
  return valid;
}

export function validateHistoricalIntent(value) {
  if (value?.kind === 'cleanup') return validateHistoricalCleanupIntent(value);
  if (!value || value.version !== 1 || !['start', 'refresh', 'cancel', 'retry'].includes(value.kind)
    || typeof value.createdAt !== 'string' || Number.isNaN(Date.parse(value.createdAt))) return null;
  const { kind, createdAt } = value;
  if (kind === 'start' || kind === 'refresh') {
    const selected = scope(value.body);
    if (!selected || !key(value.body.idempotencyKey)) return null;
    if (kind === 'start' ? !id(value.body.sourceId) : !hash(value.body.expectedSourceHash)) return null;
    return { version: 1, kind, body: { ...selected, ...(kind === 'start' ? { sourceId: value.body.sourceId }
      : { expectedSourceHash: value.body.expectedSourceHash }), idempotencyKey: value.body.idempotencyKey }, createdAt };
  }
  const parent = parentSnapshot({ ...value.parent, status: kind === 'cancel' ? 'running' : 'failed' });
  if (!parent || !id(value.jobId) || parent.jobId !== value.jobId || (kind === 'retry' && !key(value.body?.idempotencyKey))) return null;
  return { version: 1, kind, jobId: value.jobId, parent, body: kind === 'retry' ? { idempotencyKey: value.body.idempotencyKey } : null, createdAt };
}

export function historicalIntentMatchesJob(intent, job) {
  intent = validateHistoricalIntent(intent);
  if (!intent || !id(job?.jobId) || !statuses.includes(job.status)) return false;
  if (intent.kind === 'cancel') return job.jobId === intent.jobId && ['cancel_requested', 'prepared', 'succeeded', 'cancelled', 'failed', 'partial', 'interrupted'].includes(job.status);
  const expected = intent.kind === 'retry' ? intent.parent : intent.body;
  if (job.idempotencyKey !== intent.body.idempotencyKey || !historicalPreviewMatches({ scope: job }, expected)) return false;
  if (intent.kind === 'start') return job.sourceId === intent.body.sourceId && (job.sourceSelectionMode ?? 'frozen') === 'frozen';
  if (intent.kind === 'refresh') return job.sourceSelectionMode === 'capture_expected' && job.expectedSourceHash === intent.body.expectedSourceHash;
  return job.parentJobId === intent.jobId && job.profileId === expected.profileId
    && (job.sourceSelectionMode ?? 'frozen') === expected.sourceSelectionMode
    && (expected.sourceId == null || job.sourceId === expected.sourceId)
    && (expected.datasetId == null || job.datasetId === expected.datasetId)
    && (expected.expectedSourceHash == null || job.expectedSourceHash === expected.expectedSourceHash);
}

export function readHistoricalIntent(storage) {
  if (!storage) throw new Error('İstek anahtarını korumak için bu sekmede oturum depolaması gerekli.');
  const raw = storage.getItem(HISTORICAL_INTENT_STORAGE_KEY);
  if (raw == null) return null;
  let value;
  if (raw.length <= maximumStoredIntentLength) { try { value = validateHistoricalIntent(JSON.parse(raw)); } catch { /* Preserve corrupt pending data for manual recovery. */ } }
  if (!value) throw new Error('Saklanan üretim isteği okunamadı. Yeni istek güvenlik için engellendi; mevcut çalışmaları kontrol edin.');
  return value;
}

export function writeHistoricalIntent(storage, intent) {
  if (!storage) throw new Error('İstek anahtarı oturumda saklanamadı.');
  if (intent == null) { storage.removeItem(HISTORICAL_INTENT_STORAGE_KEY); return; }
  const value = validateHistoricalIntent(intent);
  if (!value) throw new Error('Geçersiz üretim isteği saklanamaz.');
  const encoded = JSON.stringify(value);
  if (encoded.length > maximumStoredIntentLength) throw new Error('İstek kapsamı oturumda güvenle saklanamayacak kadar büyük.');
  storage.setItem(HISTORICAL_INTENT_STORAGE_KEY, encoded);
}

// This controller never sends a request during construction, reload, reads, or reconciliation.
export function createHistoricalCommandCoordinator({ api, storage }) {
  const listeners = new Set();
  let state = { pendingIntent: null, action: '', actionError: '', storageError: '' };
  try { state.pendingIntent = readHistoricalIntent(storage); } catch (error) { state.storageError = error.message; }
  const snapshot = () => ({ ...state, pendingIntent: state.pendingIntent ? JSON.parse(JSON.stringify(state.pendingIntent)) : null });
  const emit = (acceptedJob, acceptedCleanup) => { const value = { ...snapshot(), ...(acceptedJob ? { acceptedJob } : {}),
    ...(acceptedCleanup ? { acceptedCleanup } : {}) }; listeners.forEach(listener => listener(value)); };
  function clear(intent) {
    try {
      const current = readHistoricalIntent(storage);
      if (current && JSON.stringify(current) !== JSON.stringify(intent)) { state.pendingIntent = current; return false; }
      writeHistoricalIntent(storage, null); state.pendingIntent = null; state.storageError = ''; return true;
    }
    catch { state.storageError = 'Tamamlanan isteğin oturum kaydı temizlenemedi. Aynı istek korunuyor; yeni üretim engellendi.'; return false; }
  }
  async function dispatch(intent) {
    if (state.action || !intent) return null;
    state.action = intent.kind; state.actionError = ''; emit();
    try {
      const job = await (intent.kind === 'cleanup' ? api.cleanupHistoricalCards(intent.jobId, intent.body)
        : intent.kind === 'start' ? api.startHistoricalCards(intent.body)
        : intent.kind === 'refresh' ? api.refreshHistoricalSource(intent.body)
          : intent.kind === 'retry' ? api.retryHistoricalCards(intent.jobId, intent.body.idempotencyKey) : api.cancelHistoricalCards(intent.jobId));
      if (!(intent.kind === 'cleanup' ? historicalCleanupReceiptMatches(intent, job) || historicalCleanupJobMatches(intent, job) : historicalIntentMatchesJob(intent, job)))
        throw new Error('İşlem yanıtı gönderilen istekle eşleşmiyor. Sonuç belirsiz; aynı istek korunuyor.');
      clear(intent); state.actionError = ''; emit(intent.kind === 'cleanup' ? null : job, intent.kind === 'cleanup' ? job : null); return job;
    } catch (error) {
      if (Number.isInteger(error.status) && error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)) clear(intent);
      state.actionError = error.message || 'İşlem sonucu doğrulanamadı.'; emit(); return null;
    } finally { state.action = ''; emit(); }
  }
  return {
    snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async send(value) {
      if (state.action || state.pendingIntent || state.storageError) return null;
      const intent = validateHistoricalIntent(value);
      if (!intent) { state.actionError = 'Geçersiz üretim isteği.'; emit(); return null; }
      try {
        const current = readHistoricalIntent(storage);
        if (current) { state.pendingIntent = current; emit(); return null; }
        writeHistoricalIntent(storage, intent);
      } catch {
        state.storageError = 'İstek anahtarı saklanamadığı için üretim gönderilmedi. Oturum depolamasını kontrol edin.'; emit(); return null;
      }
      state.pendingIntent = intent; emit(); return await dispatch(intent);
    },
    async resend() { return await dispatch(state.pendingIntent); },
    reconcile(jobs) {
      if (state.action || !state.pendingIntent || state.pendingIntent.kind === 'cleanup' || !Array.isArray(jobs)) return null;
      const job = jobs.find(value => historicalIntentMatchesJob(state.pendingIntent, value));
      if (!job) return null;
      clear(state.pendingIntent); state.actionError = ''; emit(job); return job;
    },
    reconcileCleanup(value) {
      const intent = state.pendingIntent;
      if (state.action || intent?.kind !== 'cleanup' || !(historicalCleanupJobMatches(intent, value) || historicalCleanupReceiptMatches(intent, value))) return null;
      clear(intent); state.actionError = ''; emit(null, value); return value;
    },
  };
}
