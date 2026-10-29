import { useEffect, useState } from 'react';
import { dailyJobActive } from './playerCards.js';

// Both flows use the same backend admission lock. This read never creates work.
export default function useOtherCardJob(loadJobs, connected, refresh) {
  const [job, setJob] = useState(null);
  useEffect(() => {
    if (!connected) { setJob(null); return; }
    const controller = new AbortController(); let timer, busy = false;
    async function poll() {
      clearTimeout(timer); if (busy || document.hidden || controller.signal.aborted) return;
      busy = true;
      try {
        const rows = await loadJobs(controller.signal);
        if (controller.signal.aborted) return;
        const active = rows.find(dailyJobActive) || null; setJob(active);
        if (active) timer = setTimeout(poll, 3000);
      } catch (error) { if (!controller.signal.aborted) setJob(null); }
      finally { busy = false; }
    }
    const visible = () => { if (document.hidden) clearTimeout(timer); else void poll(); };
    void poll(); document.addEventListener('visibilitychange', visible);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [loadJobs, connected, refresh]);
  return job;
}
