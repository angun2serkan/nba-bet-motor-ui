import { useEffect, useRef, useState } from 'react';
import { createHistoricalCommandCoordinator, createHistoricalIntent, historicalJobActive, historicalJobCanCancel,
  historicalJobCanRetry, historicalProductionRequest } from './historicalProduction.js';
import { createHistoricalCleanupIntent, historicalCleanupFences, historicalCleanupJobValid, historicalCleanupPreviewMatches, historicalCleanupSelectionPatch } from './historicalCleanup.js';
import useHistoricalCleanupJobs from './useHistoricalCleanupJobs.js';

const newKey = () => globalThis.crypto?.randomUUID?.() || `historical-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const validId = value => Number.isSafeInteger(value) && value > 0;
const statuses = ['queued', 'capturing', 'running', 'cancel_requested', 'prepared', 'succeeded', 'partial', 'failed', 'cancelled', 'interrupted'];
const validJob = job => validId(job?.jobId) && statuses.includes(job.status) && Number.isSafeInteger(job.seasonEndYear)
  && validId(job.referencePublicationId) && typeof job.fromDate === 'string' && typeof job.toDate === 'string';

export default function useHistoricalProduction({ api, connected, query, onQueryChange, preview, selectionKey, onCleanup, onCleanupChange }) {
  const coordinator = useRef(null), latest = useRef(null), commandContext = useRef(null);
  if (!coordinator.current) {
    let storage;
    try { storage = globalThis.sessionStorage; } catch { /* The controller fails closed without durable request storage. */ }
    coordinator.current = createHistoricalCommandCoordinator({ api, storage });
  }
  const [command, setCommand] = useState(() => coordinator.current.snapshot());
  const [historyState, setHistoryState] = useState(null), [jobState, setJobState] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false), [jobLoading, setJobLoading] = useState(false);
  const [historyErrorState, setHistoryError] = useState(null), [jobErrorState, setJobError] = useState(null);
  const [refreshToken, setRefreshToken] = useState(0), [visible, setVisible] = useState(() => !document.hidden);
  const [localError, setLocalError] = useState('');
  const [cleanupState, setCleanupState] = useState(null), [cleanupLoading, setCleanupLoading] = useState(false);
  const [cleanupError, setCleanupError] = useState(''), [cleanupNotice, setCleanupNotice] = useState('');
  const [cleanupConfirmation, setCleanupConfirmation] = useState('');
  const cleanupRequest = useRef({ controller: null, generation: 0, open: false });
  const generation = useRef(0);
  const historyKey = JSON.stringify([query.seasonEndYear, query.jobPage, query.jobPageSize, query.jobStatus]);
  const detailKey = query.jobId || null;
  latest.current = { query, connected, selectionKey, historyKey, detailKey, onQueryChange, onCleanup, onCleanupChange };
  const history = historyState?.key === historyKey ? historyState.value : null;
  const job = jobState?.id === detailKey ? jobState.value : null;
  const historyError = historyErrorState?.key === historyKey ? historyErrorState.message : '';
  const jobError = jobErrorState?.id === detailKey ? jobErrorState.message : '';
  const cleanupPreview = cleanupState?.jobId === detailKey ? cleanupState : null;

  function completeCleanup(receipt, followed = true) {
    const patch = historicalCleanupSelectionPatch(receipt, latest.current.query);
    if (!followed && !Object.keys(patch).length) return;
    generation.current++;
    setCleanupNotice(`${receipt.deletedJobIds.map(id => `#${id}`).join(', ')} çalışmaları${receipt.deletedDatasetId == null ? '' : ` ve #${receipt.deletedDatasetId} veri setinin hesap kayıtları`} kalıcı olarak silindi. Ortak kaynak ve sabit sezon yayınları korundu.`);
    if (receipt.deletedJobIds.includes(latest.current.detailKey)) { setJobState(null); setJobError(null); }
    if (Object.keys(patch).length) latest.current.onQueryChange(patch, { replace: true });
    latest.current.onCleanup?.(receipt);
    setHistoryState(null); setRefreshToken(token => token + 1);
  }
  const cleanupJobs = useHistoricalCleanupJobs({ api, connected, visible, seasonEndYear: query.seasonEndYear,
    pendingIntent: command.pendingIntent, coordinator: coordinator.current, onCompleted: completeCleanup,
    onChanged: () => latest.current.onCleanupChange?.() });
  const targetCleanup = cleanupJobs.jobs.find(item => historicalCleanupFences(item)
    && (item.jobIds.includes(job?.jobId) || (item.datasetId != null && item.datasetId === job?.datasetId)));
  const targetDeleting = Boolean(targetCleanup || job?.datasetStatus === 'deleting');

  useEffect(() => {
    return coordinator.current.subscribe(value => {
      setCommand(value);
      if (value.acceptedCleanup) {
        cleanupRequest.current.controller?.abort(); cleanupRequest.current.generation++; cleanupRequest.current.open = false;
        setCleanupState(null); setCleanupConfirmation(''); setCleanupError(''); setCleanupLoading(false);
        if (historicalCleanupJobValid(value.acceptedCleanup)) {
          cleanupJobs.track(value.acceptedCleanup);
          if (value.acceptedCleanup.status !== 'succeeded') setCleanupNotice('Temizleme işi kaydedildi. İlerlemesi aşağıdan izlenebilir; sayfa kapansa da devam eder.');
          setRefreshToken(token => token + 1);
        } else completeCleanup(value.acceptedCleanup);
        return;
      }
      if (!value.acceptedJob) return;
      generation.current++;
      const accepted = value.acceptedJob, context = commandContext.current;
      // Late POST completion updates durable intent storage, but never redirects a newer selection.
      if (context && latest.current.selectionKey === context.selectionKey && latest.current.detailKey === context.detailKey) {
        setJobState({ id: accepted.jobId, value: accepted });
        latest.current.onQueryChange({ jobId: accepted.jobId });
      }
      setRefreshToken(token => token + 1);
    });
  }, []);

  useEffect(() => {
    cleanupRequest.current.controller?.abort(); cleanupRequest.current.generation++; cleanupRequest.current.open = false;
    setCleanupState(null); setCleanupConfirmation(''); setCleanupError(''); setCleanupLoading(false);
    return () => { cleanupRequest.current.controller?.abort(); cleanupRequest.current.generation++; };
  }, [detailKey, connected]);

  useEffect(() => {
    const changed = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', changed);
    return () => document.removeEventListener('visibilitychange', changed);
  }, []);

  useEffect(() => {
    const current = ++generation.current;
    if (!connected || !visible) { setHistoryLoading(false); setJobLoading(false); return; }
    const controller = new AbortController(); let timer, busy = false;
    const isCurrent = () => !controller.signal.aborted && generation.current === current && !document.hidden
      && latest.current.connected && latest.current.historyKey === historyKey && latest.current.detailKey === detailKey;
    let lastHistory = historyState?.key === historyKey ? historyState.value : null;
    let lastJob = jobState?.id === detailKey ? jobState.value : null;
    async function poll() {
      clearTimeout(timer);
      if (!isCurrent() || busy) return;
      busy = true; setHistoryLoading(true); setJobLoading(Boolean(detailKey));
      const filters = { ...(query.seasonEndYear ? { seasonEndYear: Number(query.seasonEndYear) } : {}),
        ...(query.jobStatus ? { status: query.jobStatus } : {}), page: query.jobPage, pageSize: query.jobPageSize };
      const reads = await Promise.allSettled([
        api.historicalCardJobs(filters, controller.signal),
        detailKey ? api.historicalCardJob(detailKey, controller.signal) : Promise.resolve(null),
      ]);
      if (!isCurrent()) { busy = false; return; }
      const [historyResult, jobResult] = reads;
      if (historyResult.status === 'fulfilled') {
        const value = historyResult.value;
        if (!value || value.page !== query.jobPage || value.pageSize !== query.jobPageSize || !Number.isSafeInteger(value.total)
          || value.total < 0 || !Array.isArray(value.items) || value.items.some(item => !validJob(item)
            || (query.seasonEndYear && item.seasonEndYear !== Number(query.seasonEndYear)) || (query.jobStatus && item.status !== query.jobStatus))) {
          setHistoryError({ key: historyKey, message: 'Çalışma listesi seçili sezon veya sayfayla eşleşmiyor. Durumu yenileyin.' });
          setHistoryState(null); lastHistory = null;
        } else {
          const lastPage = Math.max(1, Math.ceil(value.total / value.pageSize));
          if (query.jobPage > lastPage) latest.current.onQueryChange({ jobPage: lastPage }, { replace: true });
          else {
            lastHistory = value; setHistoryState({ key: historyKey, value }); setHistoryError(null);
            coordinator.current.reconcile(value.items);
          }
        }
      } else if (historyResult.reason.name !== 'AbortError') setHistoryError({ key: historyKey, message: historyResult.reason.message });
      if (!isCurrent()) { busy = false; return; }
      if (jobResult.status === 'fulfilled') {
        const value = jobResult.value;
        if (detailKey && (!validJob(value) || value.jobId !== detailKey)) {
          setJobError({ id: detailKey, message: 'Çalışma yanıtı seçili kimlikle eşleşmiyor. Durumu yenileyin.' });
          setJobState(null); lastJob = null;
        } else {
          lastJob = value; setJobState(value ? { id: detailKey, value } : null); setJobError(null);
          if (value) coordinator.current.reconcile([value]);
        }
      } else if (jobResult.reason.name !== 'AbortError') {
        setJobError({ id: detailKey, message: jobResult.reason.message });
        if (jobResult.reason.status === 404) { lastJob = null; setJobState(null); }
      }
      if (!isCurrent()) { busy = false; return; }
      busy = false; setHistoryLoading(false); setJobLoading(false);
      if (isCurrent() && (historicalJobActive(lastJob) || lastHistory?.items.some(historicalJobActive))) timer = setTimeout(poll, 3000);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, connected, visible, historyKey, detailKey, refreshToken]);

  const blocked = !connected || Boolean(command.action || command.pendingIntent || command.storageError || cleanupLoading || cleanupPreview);
  const active = historicalJobActive(job) || history?.items.some(historicalJobActive);
  let startValid = false, refreshValid = false;
  try { historicalProductionRequest(preview, selectionKey, 'start', 'validation'); startValid = true; } catch { /* Preview is required. */ }
  try { historicalProductionRequest(preview, selectionKey, 'refresh', 'validation'); refreshValid = true; } catch { /* A verified hash is required. */ }

  function refresh() { setRefreshToken(value => value + 1); cleanupJobs.refresh(); }
  async function run(kind) {
    if (!latest.current.connected || coordinator.current.snapshot().action || cleanupRequest.current.open || (kind === 'retry' && targetDeleting)) return;
    setLocalError('');
    try {
      const intent = createHistoricalIntent(kind, { preview, selectionKey, job, idempotencyKey: newKey() });
      commandContext.current = { selectionKey: latest.current.selectionKey, detailKey: latest.current.detailKey };
      await coordinator.current.send(intent);
    } catch (error) { setLocalError(error.message); }
  }
  async function resendPending() {
    if (!latest.current.connected) return;
    setLocalError(''); commandContext.current = { selectionKey: latest.current.selectionKey, detailKey: latest.current.detailKey };
    await coordinator.current.resend();
  }
  function closeCleanup() {
    if (coordinator.current.snapshot().action || coordinator.current.snapshot().pendingIntent) return;
    cleanupRequest.current.controller?.abort(); cleanupRequest.current.generation++; cleanupRequest.current.open = false;
    setCleanupState(null); setCleanupConfirmation(''); setCleanupError(''); setCleanupLoading(false);
  }
  async function previewCleanup() {
    const pending = coordinator.current.snapshot();
    if (!latest.current.connected || pending.action || pending.pendingIntent || pending.storageError || targetDeleting || !historicalJobCanRetry(job)) return;
    cleanupRequest.current.controller?.abort();
    const controller = new AbortController(), current = ++cleanupRequest.current.generation, jobId = job.jobId;
    cleanupRequest.current.controller = controller; cleanupRequest.current.open = true;
    setCleanupLoading(true); setCleanupError(''); setCleanupConfirmation(''); setCleanupState(null); setCleanupNotice('');
    try {
      const value = await api.previewHistoricalCleanup(jobId, controller.signal);
      if (controller.signal.aborted || current !== cleanupRequest.current.generation || latest.current.detailKey !== jobId || !latest.current.connected) return;
      if (!historicalCleanupPreviewMatches(value, jobId) || value.seasonEndYear !== job.seasonEndYear)
        throw new Error('Silme önizlemesi seçili çalışmayla eşleşmiyor. Kapsamı yeniden kontrol edin.');
      setCleanupState(value);
    } catch (error) {
      if (!controller.signal.aborted && current === cleanupRequest.current.generation) { setCleanupError(error.message); cleanupRequest.current.open = false; }
    } finally {
      if (current === cleanupRequest.current.generation) setCleanupLoading(false);
    }
  }
  async function cleanup() {
    const pending = coordinator.current.snapshot();
    if (!latest.current.connected || pending.action || pending.pendingIntent || pending.storageError || cleanupLoading
      || latest.current.detailKey !== cleanupPreview?.jobId) return;
    setLocalError('');
    try {
      const intent = createHistoricalCleanupIntent(cleanupPreview, cleanupConfirmation, newKey());
      await coordinator.current.send(intent);
      // A definitive rejection (for example stale scope) requires a fresh preview.
      if (!coordinator.current.snapshot().pendingIntent && !coordinator.current.snapshot().actionError) return;
      if (!coordinator.current.snapshot().pendingIntent) { setCleanupState(null); setCleanupConfirmation(''); cleanupRequest.current.open = false; }
    } catch (error) { setCleanupError(error.message); }
  }
  return { history, job, historyLoading, jobLoading, historyError, jobError, ...command,
    actionError: localError || command.actionError,
    canStart: !blocked && !active && startValid, canRefresh: !blocked && !active && refreshValid,
    canCancel: !blocked && !jobLoading && !jobError && historicalJobCanCancel(job),
    canRetry: !blocked && !active && !targetDeleting && !jobLoading && !jobError && historicalJobCanRetry(job),
    cleanupPreview, cleanupLoading, cleanupError, cleanupNotice, cleanupConfirmation, setCleanupConfirmation,
    cleanupJobs, targetCleanup, targetDeleting,
    canPreviewCleanup: !blocked && !targetDeleting && !jobLoading && !jobError && historicalJobCanRetry(job),
    canCleanup: connected && !command.action && !command.pendingIntent && !command.storageError && !cleanupLoading
      && !targetDeleting && historicalJobCanRetry(job) && cleanupPreview?.canDelete === true && cleanupConfirmation === cleanupPreview.confirmationText,
    previewCleanup, closeCleanup, cleanup,
    refresh, start: () => run('start'), refreshSource: () => run('refresh'), cancel: () => run('cancel'), retry: () => run('retry'), resendPending };
}
