import { useEffect, useState } from 'react';

const refreshIntervalMs = 15_000;

// Keep the last successful result during a refresh, including when the refresh fails.
export default function useHalftimeRead(load, enabled, revision = 0) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    let timer;
    let inFlight;
    async function read() {
      if (document.hidden || inFlight) return;
      const controller = new AbortController();
      inFlight = controller;
      try {
        const data = await load(controller.signal);
        if (!controller.signal.aborted) setResult({ load, data });
      } catch (failure) {
        if (!controller.signal.aborted) setResult(previous => ({
          load, data: previous?.load === load ? previous.data : null, error: failure.message,
        }));
      } finally {
        if (inFlight === controller) {
          inFlight = null;
          if (!document.hidden) timer = window.setTimeout(read, refreshIntervalMs);
        }
      }
    }
    function visibilityChanged() {
      window.clearTimeout(timer);
      if (document.hidden) {
        inFlight?.abort();
        inFlight = null;
      } else {
        void read();
      }
    }
    void read();
    document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      window.clearTimeout(timer);
      inFlight?.abort();
      inFlight = null;
      document.removeEventListener('visibilitychange', visibilityChanged);
    };
  }, [load, enabled, revision]);
  return result?.load === load ? result : null;
}
