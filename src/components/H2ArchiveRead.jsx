import { useEffect, useState } from 'react';

export default function H2ArchiveRead({ load, children }) {
  const [state, setState] = useState(null), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(value => { if (!controller.signal.aborted) setState({ load, value }); })
      .catch(reason => { if (!controller.signal.aborted) setState({ load, error: reason.message }); });
    return () => controller.abort();
  }, [load, attempt]);
  if (state?.load !== load) return <p className="empty" role="status">Kayıt yükleniyor…</p>;
  if (state.error) return <p className="notice danger" role="alert">{state.error} <button className="text-button" onClick={() => { setState(null); setAttempt(value => value + 1); }}>Yeniden dene</button></p>;
  return children(state.value);
}
