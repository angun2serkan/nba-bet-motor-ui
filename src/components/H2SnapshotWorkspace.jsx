import { useEffect, useRef, useState } from 'react';
import H2SnapshotGamePicker from './H2SnapshotGamePicker.jsx';
import H2SnapshotReport from './H2SnapshotReport.jsx';
import { activeSnapshot, snapshotScope, snapshotStatus, validSnapshotJob, validSnapshotReport } from '../h2Snapshots.js';
import { h2Timestamp } from '../h2TestDefinitions.js';
import { paths, routeHref } from '../routes.js';
import './h2Snapshot.css';

const pendingKey = 'nba.h2.r03.pending';
function pendingBuild() {
  try {
    const value = JSON.parse(sessionStorage.getItem(pendingKey));
    if (value?.idempotencyKey && (value.scope === 'four_seasons' || (value.scope === 'single_game' && Number.isSafeInteger(value.gameId)))) return value;
  } catch { /* Optional recovery after navigation. */ }
  return null;
}
function saveIntent(value) {
  try {
    if (value) sessionStorage.setItem(pendingKey, JSON.stringify(value));
    else sessionStorage.removeItem(pendingKey);
  } catch { /* The component retains the request while this page is open. */ }
}
function checkJob(value, expectedId) {
  if (!validSnapshotJob(value, expectedId)) throw new Error('Üretim kaydı istenen R03 çalışmasıyla eşleşmiyor.');
  return value;
}

function SnapshotControls({ api }) {
  const [scope, setScope] = useState('single_game');
  const [selection, setSelection] = useState({ year: 2024, day: '2023-10-24', gameId: '' });
  const [intent, setIntent] = useState(pendingBuild);
  const [job, setJob] = useState(null), [reading, setReading] = useState(true);
  const [refresh, setRefresh] = useState(0), [error, setError] = useState('');
  const [sending, setSending] = useState(false), [cancelling, setCancelling] = useState(false);
  const write = useRef(null);
  useEffect(() => () => write.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    setReading(true); setError('');
    api.latestH2Snapshot(controller.signal).then(value => {
      if (!controller.signal.aborted) setJob(checkJob(value));
    }).catch(reason => {
      if (controller.signal.aborted) return;
      if (reason.status === 404) setJob(null);
      else setError(reason.message);
    }).finally(() => { if (!controller.signal.aborted) setReading(false); });
    return () => controller.abort();
  }, [api, refresh]);
  useEffect(() => {
    if (!activeSnapshot(job) || cancelling || sending || reading) return;
    const id = job.id;
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        const value = checkJob(await api.h2Snapshot(id, controller.signal), id);
        if (controller.signal.aborted) return;
        setJob(value); setError('');
        if (activeSnapshot(value)) timer = setTimeout(poll, 1500);
      } catch (reason) { if (!controller.signal.aborted) setError(reason.message); }
    }
    timer = setTimeout(poll, 1000);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [api, job?.id, job?.status, reading, sending, cancelling, refresh]);

  function clearIntent() { setIntent(null); saveIntent(null); }
  async function submit() {
    if (write.current) return;
    const body = intent || { scope, ...(scope === 'single_game' ? { gameId: Number(selection.gameId) } : {}), idempotencyKey: crypto.randomUUID() };
    setIntent(body); saveIntent(body); setSending(true); setError('');
    const controller = new AbortController(); write.current = controller;
    try {
      const value = checkJob(await api.createH2Snapshot(body, controller.signal));
      if (controller.signal.aborted) return;
      if (value.scope !== body.scope || (body.scope === 'single_game' && value.gameId !== body.gameId)) throw new Error('Onaylanan üretim kapsamı istekle eşleşmiyor.');
      setJob(value); clearIntent();
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(reason.message);
      if (reason.status === 400 || reason.status === 404 || reason.status === 409) clearIntent();
    } finally { write.current = null; if (!controller.signal.aborted) setSending(false); }
  }
  async function cancel() {
    if (!job || write.current) return;
    setCancelling(true); setError('');
    const controller = new AbortController(); write.current = controller;
    try {
      const value = checkJob(await api.cancelH2Snapshot(job.id, controller.signal), job.id);
      if (!controller.signal.aborted) setJob(value);
    } catch (reason) { if (!controller.signal.aborted) setError(reason.message); }
    finally { write.current = null; if (!controller.signal.aborted) setCancelling(false); }
  }
  const occupied = reading || sending || cancelling || activeSnapshot(job);
  const report = job?.report && validSnapshotReport(job.report) ? job.report : null;
  return <>
    <p className="h2-study-purpose">Her aday oyuncunun maç öncesi kartını, sezonluk depth chart sırasını ve ilk yarı box-score’unu kaydet. Gerçekleşen ikinci yarı süresi kendi hedef kaydında tutulur.</p>
    <fieldset className="h2-snapshot-form" disabled={occupied || Boolean(intent)}><legend>Üretim kapsamı</legend>
      <div className="h2-snapshot-radios">{[['single_game', 'Tek maçı kontrol et'], ['four_seasons', 'Dört sezonu hazırla']].map(([key, label]) => <label key={key}>
        <input type="radio" name="h2-snapshot-scope" value={key} checked={scope === key} onChange={() => setScope(key)} />{label}
      </label>)}</div>
      {scope === 'single_game' ? <H2SnapshotGamePicker api={api} {...selection} onChange={setSelection} disabled={occupied || Boolean(intent)} />
        : <p className="form-help">2022–2023 ile 2025–2026 arasındaki dört normal sezon. Değerlendirme 1 Ocak 2023’te başlar. Daha eski 2022–2023 maçları eğitim geçmişine girer.</p>}
    </fieldset>
    <div className="h2-inventory-actions"><button className="primary-button" disabled={sending || cancelling || reading || (!intent && (activeSnapshot(job) || (scope === 'single_game' && !selection.gameId)))} onClick={submit}>
      {sending ? 'İstek gönderiliyor…' : intent ? 'Aynı isteği yeniden dene' : scope === 'single_game' ? 'Seçili maçı hazırla' : 'Dört sezonu hazırla'}
    </button><button className="secondary-button" disabled={sending || cancelling || reading} onClick={() => setRefresh(value => value + 1)}>Son çalışmayı yenile</button></div>
    {intent && !sending && <p className="notice warning">{snapshotScope(intent.scope)}{intent.gameId ? ` · maç #${intent.gameId}` : ''} isteğinin sonucunu doğrulamak için aynı isteği yeniden dene.</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
    {reading && <p className="muted small" role="status">Son çalışma yükleniyor…</p>}
    {!reading && !job && !error && <p className="empty">Henüz R03 çalışması yok.</p>}
    {job && <section className="h2-snapshot-job" aria-label="Son R03 çalışması"><h4>{snapshotScope(job.scope)}{job.gameId ? ` · maç #${job.gameId}` : ''}</h4>
      <p className="h2-inventory-timestamp">{h2Timestamp(job.createdAt)}</p>
      <div role="status"><strong>{snapshotStatus[job.status]}</strong>{activeSnapshot(job) && job.stage === 'inputs' && ' · Devre girdileri'}{activeSnapshot(job) && job.stage === 'targets' && ' · Gerçekleşen H2'} · {job.processedGames.toLocaleString('tr-TR')} / {job.totalGames.toLocaleString('tr-TR')} maç işlendi</div>
      {activeSnapshot(job) && <><progress aria-label="İşlenen maçlar" value={job.totalGames ? job.processedGames : undefined} max={job.totalGames || undefined} /><button className="secondary-button" disabled={cancelling || sending} onClick={cancel}>{cancelling ? 'İptal isteniyor…' : 'Üretimi iptal et'}</button></>}
      {job.error && <p className="notice danger" role="alert">{job.error}</p>}
      {job.status === 'completed' && job.reportId && <p><a href={routeHref(paths.reports, { reportId: job.reportId })}>Raporu Reports’ta aç</a></p>}
      {report && <H2SnapshotReport key={report.id} api={api} value={report} />}
    </section>}
  </>;
}

export default function H2SnapshotWorkspace({ api, connected }) {
  const [open, setOpen] = useState(false);
  return <section className="h2-r00-section" aria-labelledby="h2-r03-title"><div className="h2-r00-header">
    <h3 id="h2-r03-title">R03 — Devre girdisi ve aday kadro</h3>
    <button className="secondary-button h2-r00-toggle" aria-label={open ? 'R03 bölümünü kapat' : 'R03 bölümünü aç'} aria-expanded={open} aria-controls="h2-r03-content" onClick={() => setOpen(value => !value)}>{open ? 'Kapat' : 'Aç'} <span aria-hidden="true">{open ? '−' : '+'}</span></button>
  </div><div id="h2-r03-content" hidden={!open} className="h2-r00-content h2-inventory-content">{open && (connected
    ? <SnapshotControls api={api} /> : <p className="notice warning">Üretim ve kayıtları incelemek için backend bağlantısı gerekli.</p>)}</div></section>;
}
