import { useEffect, useRef, useState } from 'react';
import H2RoleReport from './H2RoleReport.jsx';
import { activeRoleJob, roleBand, roleSettings, validRoleJob, validRoleReport } from '../h2Roles.js';
import { h2Timestamp } from '../h2TestDefinitions.js';
import { snapshotStatus } from '../h2Snapshots.js';
import { paths, routeHref } from '../routes.js';
import './h2Role.css';

const pendingKey = 'nba.h2.r04.pending';
function pendingRequest() {
  try {
    const request = JSON.parse(sessionStorage.getItem(pendingKey));
    return request?.idempotencyKey && roleSettings(request.toleranceSeconds / 60, request.minGames) ? request : null;
  } catch { return null; }
}
function remember(request) {
  try {
    if (request) sessionStorage.setItem(pendingKey, JSON.stringify(request));
    else sessionStorage.removeItem(pendingKey);
  } catch { /* In-memory retry remains available. */ }
}
function validateJob(value, id) {
  if (!validRoleJob(value, id)) throw new Error('Analiz kaydı seçilen çalışmayla eşleşmiyor.');
  return value;
}

function RoleControls({ api }) {
  const [pending, setPending] = useState(pendingRequest);
  const [band, setBand] = useState(String((pending?.toleranceSeconds ?? 60) / 60));
  const [min, setMin] = useState(String(pending?.minGames ?? 5));
  const [job, setJob] = useState(null), [initializing, setInitializing] = useState(true);
  const [refresh, setRefresh] = useState(0), [error, setError] = useState(''), [posting, setPosting] = useState(false);
  const write = useRef(null);
  const config = roleSettings(band, min);
  useEffect(() => () => write.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    setInitializing(true); setError('');
    api.latestH2Role(controller.signal).then(data => {
      if (!controller.signal.aborted) setJob(validateJob(data));
    }).catch(err => {
      if (controller.signal.aborted) return;
      if (err.status === 404) setJob(null);
      else setError(err.message);
    }).finally(() => { if (!controller.signal.aborted) setInitializing(false); });
    return () => controller.abort();
  }, [api, refresh]);
  useEffect(() => {
    if (!activeRoleJob(job) || posting || initializing) return;
    const controller = new AbortController(), id = job.id;
    let timer;
    async function poll() {
      try {
        const next = validateJob(await api.h2Role(id, controller.signal), id);
        if (controller.signal.aborted) return;
        setJob(next); setError('');
        if (activeRoleJob(next)) timer = setTimeout(poll, 1600);
      } catch (err) { if (!controller.signal.aborted) setError(err.message); }
    }
    timer = setTimeout(poll, 750);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [api, job?.id, job?.status, posting, initializing]);

  async function submit(cancel = false) {
    if (write.current || (!cancel && !pending && !config)) return;
    const controller = new AbortController();
    write.current = controller; setPosting(true); setError('');
    try {
      if (cancel) {
        const next = validateJob(await api.cancelH2Role(job.id, controller.signal), job.id);
        if (!controller.signal.aborted) setJob(next);
      } else {
        const request = pending || { ...config, idempotencyKey: crypto.randomUUID() };
        remember(request); setPending(request);
        const next = validateJob(await api.createH2Role(request, controller.signal));
        if (controller.signal.aborted) return;
        if (next.toleranceSeconds !== request.toleranceSeconds || next.minGames !== request.minGames)
          throw new Error('Kaydedilen analiz ayarları istekle eşleşmiyor.');
        setJob(next); setPending(null); remember(null);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.message);
        if (!cancel && [400,404,409].includes(err.status)) { setPending(null); remember(null); }
      }
    } finally { write.current = null; if (!controller.signal.aborted) setPosting(false); }
  }
  const occupied = initializing || posting || activeRoleJob(job);
  return <>
    <p className="h2-study-purpose">Oyuncunun bugünkü ilk yarı süresine yakın geçmiş maçlarında ikinci yarıda kaç dakika oynadığını incele. Analiz son yayımlanan dört sezonluk R03 kaydını kullanır.</p>
    <form onSubmit={e => { e.preventDefault(); submit(); }}><fieldset className="h2-snapshot-form" disabled={occupied || !!pending}>
      <legend>Yeni analiz ayarları</legend><div className="h2-role-fields">
        <label>H1 yakınlığı (± dakika)<input type="number" min="0" max="24" step="any" value={band} onChange={e => setBand(e.target.value)} required /></label>
        <label>En az benzer maç<input type="number" min="1" max="82" step="1" value={min} onChange={e => setMin(e.target.value)} required /></label>
      </div><p className="form-help">H1’i 0:00 olan oyuncu yalnız H1’i 0:00 olan geçmiş maçlarla eşleşir.</p>
      {!config && <p className="notice warning">H1 yakınlığını 0–24 dakika arasında tam saniyeye karşılık gelecek şekilde, maç sayısını 1–82 arasında gir.</p>}
    </fieldset><div className="h2-inventory-actions">
      <button className="primary-button" type="submit" disabled={posting || initializing || (!pending && (!config || activeRoleJob(job)))}>{posting ? 'İstek gönderiliyor…' : pending ? 'Aynı isteği yeniden dene' : 'Dört sezonu analiz et'}</button>
      <button type="button" className="secondary-button" disabled={posting || initializing} onClick={() => setRefresh(v => v + 1)}>Son çalışmayı yenile</button>
    </div></form>
    {error && <p className="notice danger" role="alert">{error}</p>}
    {initializing && <p role="status" className="muted small">Son analiz okunuyor…</p>}
    {!initializing && !error && !job && <p className="empty">Henüz kaydedilmiş R04 analizi yok.</p>}
    {job && <section className="h2-snapshot-job" aria-label="Son R04 analizi"><div className="section-heading"><div><h4>Son analiz</h4><p className="form-help">{h2Timestamp(job.createdAt)} · {roleBand(job.toleranceSeconds)} · en az {job.minGames} maç</p></div>
      <strong role="status">{snapshotStatus[job.status]}</strong></div>
      {activeRoleJob(job) && <><p role="status">{job.processedSeasons} / {job.totalSeasons} sezon tamamlandı</p><progress aria-label="Analiz edilen sezonlar" value={job.processedSeasons} max={job.totalSeasons} /><button className="secondary-button" disabled={posting} onClick={() => submit(true)}>Analizi iptal et</button></>}
      {job.error && <p className="notice danger" role="alert">{job.error}</p>}
      {job.status === 'completed' && <><p><a href={routeHref(paths.reports, { reportId: job.reportId || job.id })}>R04 raporunu Reports’ta aç</a></p>
        {validRoleReport(job.report, job.id) ? <H2RoleReport key={job.id} value={job.report} api={api} /> : <p className="notice warning">Sonuçları kayıtlı raporda inceleyebilirsin.</p>}</>}
    </section>}
  </>;
}

export default function H2RoleWorkspace({ api, connected }) {
  const [open, setOpen] = useState(false);
  return <section className="h2-r00-section" aria-labelledby="h2-r04-heading"><div className="h2-r00-header">
    <h3 id="h2-r04-heading">R04 — İlk yarı süresine göre ikinci yarı beklentisi</h3>
    <button type="button" className="secondary-button h2-r00-toggle" aria-label={open ? 'R04 bölümünü kapat' : 'R04 bölümünü aç'} aria-expanded={open} aria-controls="h2-r04-content" onClick={() => setOpen(v => !v)}>{open ? 'Kapat' : 'Aç'} <span aria-hidden="true">{open ? '−' : '+'}</span></button>
  </div><div hidden={!open} id="h2-r04-content" className="h2-r00-content">{open && (connected ? <RoleControls api={api} /> : <p className="notice warning">Analiz için backend bağlantısı gerekli.</p>)}</div></section>;
}
