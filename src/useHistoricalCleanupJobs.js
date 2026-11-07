import { useEffect, useRef, useState } from 'react';
import { historicalCleanupActive, historicalCleanupJobValid, mergeHistoricalCleanupJob } from './historicalCleanup.js';

// The server owns accepted jobs. Polling and browser lifecycle never stop a cleanup.
export default function useHistoricalCleanupJobs({ api, connected, visible, seasonEndYear, pendingIntent, coordinator, onCompleted, onChanged }) {
  const [jobsState, setJobs] = useState({ key: null, items: [] });
  const [loading, setLoading] = useState(false), [error, setError] = useState('');
  const [action, setAction] = useState(''), [refreshToken, setRefreshToken] = useState(0);
  const completed = useRef(new Set()), latest = useRef(null), acceptedIds = useRef(new Set()), knownStatuses = useRef(new Map());
  const cached = useRef({ key: null, items: [] }), requestGeneration = useRef(0);
  const key = String(seasonEndYear || '');
  const pendingKey = pendingIntent?.kind === 'cleanup' ? pendingIntent.body.idempotencyKey : null;
  latest.current = { onCompleted, onChanged, connected, key };
  const jobs = jobsState.key === key ? jobsState.items : [];

  function process(items) {
    let changed = false;
    for (const job of items) {
      if (knownStatuses.current.get(job.cleanupId) !== job.status) { knownStatuses.current.set(job.cleanupId, job.status); changed = true; }
      if (historicalCleanupActive(job)) acceptedIds.current.add(job.cleanupId);
      if (job.status === 'succeeded' && !completed.current.has(job.cleanupId)) {
        completed.current.add(job.cleanupId);
        latest.current.onCompleted(job.receipt, acceptedIds.current.has(job.cleanupId));
      }
    }
    if (changed) latest.current.onChanged?.();
  }
  function track(job) {
    if (!historicalCleanupJobValid(job)) return;
    requestGeneration.current++;
    acceptedIds.current.add(job.cleanupId);
    if (!latest.current.key || String(job.seasonEndYear) === latest.current.key) {
      const previous = cached.current.key === latest.current.key ? cached.current.items : [];
      job = mergeHistoricalCleanupJob(previous.find(item => item.cleanupId === job.cleanupId), job);
      cached.current = { key: latest.current.key, items: [job, ...previous.filter(item => item.cleanupId !== job.cleanupId)] };
      setJobs(cached.current);
    }
    process([job]); setRefreshToken(value => value + 1);
  }

  useEffect(() => {
    if (!connected || !visible) { setLoading(false); return; }
    const controller = new AbortController(), generation = ++requestGeneration.current; let timer;
    const isCurrent = () => !controller.signal.aborted && requestGeneration.current === generation && latest.current.connected && latest.current.key === key;
    async function poll() {
      if (!isCurrent()) return;
      setLoading(true);
      let shouldPoll = Boolean(pendingKey);
      const results = await Promise.allSettled([
        api.historicalCleanupJobs({ ...(key ? { seasonEndYear: Number(key) } : {}), limit: 100 }, controller.signal),
        pendingKey ? api.historicalCleanupByRequestKey(pendingKey, controller.signal) : Promise.resolve(null),
      ]);
      if (!isCurrent()) return;
      const [list, pending] = results;
      if (list.status === 'fulfilled') {
        const items = list.value;
        if (!Array.isArray(items) || items.some(job => !historicalCleanupJobValid(job) || (key && job.seasonEndYear !== Number(key)))) {
          setError('Temizleme listesi doğrulanamadı. Durumu yenileyin.');
        } else {
          const previous = cached.current.key === key ? cached.current.items : [];
          const merged = items.map(job => mergeHistoricalCleanupJob(previous.find(item => item.cleanupId === job.cleanupId), job));
          cached.current = { key, items: merged }; setJobs(cached.current); setError(''); process(merged);
          shouldPoll ||= items.some(historicalCleanupActive);
          if (pendingKey) for (const job of items) coordinator.reconcileCleanup(job);
        }
      } else if (list.reason.name !== 'AbortError') setError(list.reason.message);
      if (pending.status === 'fulfilled' && pending.value) {
        const recovered = coordinator.reconcileCleanup(pending.value);
        const stillPending = coordinator.snapshot().pendingIntent;
        if (!recovered && stillPending?.kind === 'cleanup' && stillPending.body.idempotencyKey === pendingKey && !coordinator.snapshot().action)
          setError('Sunucudaki temizleme işi bekleyen isteğin kapsamıyla eşleşmiyor. Aynı istek korunuyor.');
      } else if (pending.status === 'rejected' && pending.reason.status !== 404 && pending.reason.name !== 'AbortError') {
        setError(pending.reason.message);
      }
      if (!isCurrent()) return;
      setLoading(false);
      // Retry read failures too: a transient outage must not strand a running job view.
      if (shouldPoll || list.status === 'rejected') timer = setTimeout(poll, 3000);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, connected, visible, key, pendingKey, refreshToken, coordinator]);

  async function control(job, kind) {
    const capability = { pause: 'canPause', resume: 'canResume', cancel: 'canCancel' }[kind];
    if (!connected || action || !capability || !job[capability]) return;
    setAction(`${job.cleanupId}:${kind}`); setError('');
    try {
      const result = await ({ pause: api.pauseHistoricalCleanup, resume: api.resumeHistoricalCleanup, cancel: api.cancelHistoricalCleanup }[kind])(job.cleanupId);
      if (!historicalCleanupJobValid(result) || result.cleanupId !== job.cleanupId || result.scopeFingerprint !== job.scopeFingerprint)
        throw new Error('Temizleme yanıtı seçilen işle eşleşmiyor. Durumu yenileyin.');
      track(result);
    } catch (reason) {
      setError(reason.message); setRefreshToken(value => value + 1);
    } finally { setAction(''); }
  }
  return { jobs, loading, error, action, track, control, refresh: () => setRefreshToken(value => value + 1) };
}
