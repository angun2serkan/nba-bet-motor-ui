import { useCallback, useEffect, useRef, useState } from 'react';

// The coordinator owns the slot. A selected historical run never releases it.
export default function useActiveJob(api, connected) {
  const [state, setState] = useState({ status: 'checking', run: null, error: '' });
  const stateRef = useRef(state);
  const generation = useRef(0);
  const launching = useRef(false);
  const [launchPending, setLaunchPending] = useState(false);
  const publish = useCallback(value => { stateRef.current = value; setState(value); }, []);
  const refresh = useCallback(async signal => {
    const version = ++generation.current;
    try {
      const response = await api.activeRun(signal);
      if (!signal?.aborted && version === generation.current) publish({ status: 'ready', run: response.run, error: '' });
      return response.run;
    } catch (error) {
      if (error.name !== 'AbortError' && version === generation.current)
        publish({ ...stateRef.current, status: 'error', error: error.message });
      return undefined;
    }
  }, [api, publish]);

  useEffect(() => {
    if (!connected) { generation.current++; publish({ status: 'checking', run: null, error: '' }); return; }
    const controller = new AbortController();
    let timer;
    async function poll() {
      await refresh(controller.signal);
      if (!controller.signal.aborted) timer = setTimeout(poll, stateRef.current.run ? 1500 : 5000);
    }
    const focus = () => { void refresh(controller.signal); };
    poll(); window.addEventListener('focus', focus);
    return () => { controller.abort(); clearTimeout(timer); window.removeEventListener('focus', focus); generation.current++; };
  }, [connected, refresh, publish]);

  const runCommand = useCallback(async (jobType, command) => {
    if (launching.current || stateRef.current.run) throw new Error('Başka bir veri çekimi devam ediyor.');
    if (stateRef.current.status !== 'ready') throw new Error('Aktif çalışma bilgisi henüz doğrulanamadı. Durumu yenileyin.');
    launching.current = true; setLaunchPending(true);
    try {
      const accepted = await command();
      generation.current++;
      publish({ status: 'ready', run: { ...accepted, jobType, canCancel: true, executionState: 'queued' }, error: '' });
      void refresh();
      return accepted;
    } catch (error) {
      if (error.status === 409 && error.runId && error.jobType) {
        generation.current++;
        publish({ status: 'ready', run: { runId: error.runId, jobType: error.jobType, canCancel: false }, error: '' });
      }
      void refresh();
      throw error;
    } finally { launching.current = false; setLaunchPending(false); }
  }, [publish, refresh]);
  return { ...state, launchPending, blocked: state.status !== 'ready' || Boolean(state.run) || launchPending, refresh, runCommand };
}
