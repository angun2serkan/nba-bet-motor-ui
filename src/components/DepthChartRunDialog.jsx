import { useEffect, useRef, useState } from 'react';
import { timestamp } from '../depthCharts.js';
import DepthChartRunStatus from './DepthChartRunStatus.jsx';
import DepthChartRunTeams from './DepthChartRunTeams.jsx';
import EspnDepthIdentities from './EspnDepthIdentities.jsx';

function SourceResponses({ api, runId, status }) {
  const [data, setData] = useState(null), [error, setError] = useState(''), [revision, setRevision] = useState(0), [page, setPage] = useState(1);
  useEffect(() => {
    const controller = new AbortController(); setError('');
    api.depthRun(runId, controller.signal).then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(cause => { if (!controller.signal.aborted && cause.name !== 'AbortError') setError(cause.message); });
    return () => controller.abort();
  }, [api, runId, status, revision]);
  const sources = data?.sources || [], pages = Math.max(1, Math.ceil(sources.length / 25));
  const selectedPage = Math.min(page, pages);
  return <div className="depth-source-responses">
    <button className="text-button" onClick={() => setRevision(value => value + 1)}>Kaynak yanıtlarını yenile</button>
    {error && <p className="notice danger" role="alert">{error}</p>}
    {!data && !error && <p role="status">Kaynak yanıtları yükleniyor…</p>}
    {data && (sources.length ? <><p className="muted small">{sources.length} kaynak yanıtı · {selectedPage} / {pages}</p><ul>{sources.slice((selectedPage - 1) * 25, selectedPage * 25).map(source => <li key={source.snapshotId}><span>HTTP {source.httpStatus ?? 'yanıt yok'} · {timestamp(source.fetchedAt)}</span><a href={source.url} target="_blank" rel="noreferrer">{source.url}</a>{source.errorText && <p className="notice warning">{source.errorText}</p>}</li>)}</ul><div className="pagination"><button className="secondary-button" disabled={selectedPage <= 1} onClick={() => setPage(selectedPage - 1)}>Önceki kaynaklar</button><button className="secondary-button" disabled={selectedPage >= pages} onClick={() => setPage(selectedPage + 1)}>Sonraki kaynaklar</button></div></> : <p className="empty">Kaynak yanıtı henüz yok.</p>)}
  </div>;
}

export default function DepthChartRunDialog({ api, runId, liveRun, blocked, cancelling, retrying, onCancel, onRetry, onClose, onShowTeam }) {
  const dialog = useRef(null), callbacks = useRef(null);
  callbacks.current = { onClose };
  const [snapshot, setSnapshot] = useState(null), [error, setError] = useState(''), [revision, setRevision] = useState(0), [actionError, setActionError] = useState('');
  const [teamsOpen, setTeamsOpen] = useState(false), [identitiesOpen, setIdentitiesOpen] = useState(false), [sourcesOpen, setSourcesOpen] = useState(false);
  const [identitiesLoaded, setIdentitiesLoaded] = useState(false);
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement, overflow = document.body.style.overflow;
    element.showModal(); document.body.style.overflow = 'hidden';
    return () => { element.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController(); setError('');
    api.depthRunStatus(runId, controller.signal).then(value => { if (!controller.signal.aborted) setSnapshot(value); })
      .catch(cause => { if (!controller.signal.aborted && cause.name !== 'AbortError') setError(cause.message); });
    return () => controller.abort();
  }, [api, runId, revision]);
  const run = liveRun || snapshot;
  async function perform(action) {
    setActionError('');
    try { await action(); } catch (cause) { setActionError(cause.message); }
  }
  return <dialog ref={dialog} className="depth-run-dialog" aria-labelledby="depth-run-dialog-title" onCancel={event => { event.preventDefault(); callbacks.current.onClose(); }}>
    <header className="depth-run-dialog-header"><div><p className="eyebrow">VERİ ÇEKME ÇALIŞMASI</p><h2 id="depth-run-dialog-title">Çalışma #{runId}</h2></div><button type="button" className="secondary-button" aria-label="Çalışma detaylarını kapat" onClick={onClose}>Kapat ×</button></header>
    <div className="depth-run-dialog-body">
      {error && <p className="notice danger" role="alert">{error} <button className="text-button" onClick={() => setRevision(value => value + 1)}>Yeniden dene</button></p>}
      {actionError && <p className="notice danger" role="alert">{actionError}</p>}
      {!run && !error && <p className="empty" role="status">Çalışma detayları yükleniyor…</p>}
      {run && <>
        <DepthChartRunStatus run={run} cancelling={cancelling} retrying={retrying} blocked={blocked} onCancel={() => { void perform(onCancel); }} onRetry={body => { void perform(() => onRetry(body)); }} />
        <section className="depth-import-disclosure"><div className="section-heading"><h3>Takım sonuçları</h3><button className="secondary-button" aria-expanded={teamsOpen} aria-controls="depth-run-team-results" onClick={() => setTeamsOpen(value => !value)}>{teamsOpen ? 'Takım sonuçlarını kapat' : 'Takım sonuçlarını aç'}</button></div>{teamsOpen && <div id="depth-run-team-results"><DepthChartRunTeams api={api} run={run} blocked={blocked} retrying={retrying} onRetry={body => { void perform(() => onRetry(body)); }} onShowTeam={onShowTeam} /></div>}</section>
        {run.provider === 'espn' && run.status !== 'running' && <section className="depth-import-disclosure"><div className="section-heading"><h3>Oyuncu kimlik eşleştirmeleri</h3><button className="secondary-button" aria-expanded={identitiesOpen} aria-controls="depth-run-identities" onClick={() => { setIdentitiesLoaded(true); setIdentitiesOpen(value => !value); }}>{identitiesOpen ? 'Eşleştirmeleri kapat' : 'Eşleştirmeleri aç'}</button></div>{identitiesLoaded && <div id="depth-run-identities" hidden={!identitiesOpen}><EspnDepthIdentities api={api} run={run} enabled={identitiesOpen} blocked={blocked} retrying={retrying} onRetry={body => { void perform(() => onRetry(body)); }} showEmpty /></div>}</section>}
        <section className="depth-import-disclosure"><div className="section-heading"><h3>Kaynak yanıtları</h3><button className="secondary-button" aria-expanded={sourcesOpen} aria-controls="depth-run-source-responses" onClick={() => setSourcesOpen(value => !value)}>{sourcesOpen ? 'Kaynak yanıtlarını kapat' : 'Kaynak yanıtlarını aç'}</button></div>{sourcesOpen && <div id="depth-run-source-responses"><SourceResponses api={api} runId={runId} status={run.status} /></div>}</section>
      </>}
    </div>
  </dialog>;
}
