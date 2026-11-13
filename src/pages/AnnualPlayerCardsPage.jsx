import { useEffect, useRef, useState } from 'react';
import { date, integer, season } from '../format.js';
import { annualCardRequest, annualPreviewMatches, dailyJobActive, dailyStatusLabel, dailyStatusTone } from '../playerCards.js';
import { paths } from '../routes.js';
import useOtherCardJob from '../useOtherCardJob.js';
import PublishedPlayerCardsArchive from '../components/PublishedPlayerCardsArchive.jsx';
import CardProductionHistory from '../components/CardProductionHistory.jsx';
import CardWorkspaceModal from '../components/CardWorkspaceModal.jsx';

const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
const newKey = () => globalThis.crypto?.randomUUID?.() || `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`;
function Status({ value }) { return <span className={`badge ${dailyStatusTone(value)}`}>{dailyStatusLabel(value)}</span>; }
function ErrorNotice({ value }) { return value ? <p className="notice danger" role="alert">{value}</p> : null; }

export default function AnnualPlayerCardsPage({ mode = 'manage', ...props }) {
  return mode === 'browse' ? <PublishedPlayerCardsArchive {...props} kind="annual" /> : <AnnualPlayerCardsPageProduction {...props} />;
}

function AnnualPlayerCardsPageProduction({ api, connected, query, onQueryChange, onNavigate }) {
  const [options, setOptions] = useState(null), [optionsError, setOptionsError] = useState('');
  const [preview, setPreview] = useState(null), [previewing, setPreviewing] = useState(false), [previewError, setPreviewError] = useState('');
  const [jobs, setJobs] = useState([]), [job, setJob] = useState(null), [jobsError, setJobsError] = useState('');
  const [action, setAction] = useState(''), [actionError, setActionError] = useState(''), [refresh, setRefresh] = useState(0), [resultRefresh, setResultRefresh] = useState(0);
  const latest = useRef(null), previewRequest = useRef(null), mutation = useRef(false), keys = useRef(new Map());
  latest.current = { query, onQueryChange };
  const dailyJob = useOtherCardJob(api.dailyCardJobs, connected, refresh);
  const selectedSeason = options?.seasons.find(row => row.seasonEndYear === Number(query.seasonEndYear));
  const currentPreview = annualPreviewMatches(preview, query.seasonEndYear) ? preview : null;
  const activeJob = jobs.find(dailyJobActive);
  const currentJob = job?.jobId === query.jobId ? job : null;


  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); setOptionsError('');
    api.annualCardOptions(controller.signal).then(value => {
      if (controller.signal.aborted) return;
      setOptions(value);
      if (!latest.current.query.seasonEndYear && value.seasons.length) {
        const selected = value.seasons.find(row => row.isPastSeason) || value.seasons[0];
        latest.current.onQueryChange({ seasonEndYear: String(selected.seasonEndYear) }, { replace: true });
      }
    }).catch(error => { if (!controller.signal.aborted) setOptionsError(error.message); });
    return () => controller.abort();
  }, [api, connected, refresh, resultRefresh]);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); let timer, busy = false, hasActive = true, previouslyActive = new Set();
    async function poll() {
      clearTimeout(timer); if (busy || document.hidden || controller.signal.aborted) return;
      busy = true;
      try {
        const rows = await api.annualCardJobs(controller.signal);
        if (controller.signal.aborted) return;
        if (rows.some(row => previouslyActive.has(row.jobId) && !dailyJobActive(row))) {
          api.invalidatePlayerCardArchive?.(); setResultRefresh(revision => revision + 1);
        }
        previouslyActive = new Set(rows.filter(dailyJobActive).map(row => row.jobId));
        setJobs(rows); setJobsError(''); hasActive = rows.some(dailyJobActive);
        if (hasActive) timer = setTimeout(poll, 3000);
      } catch (error) { if (!controller.signal.aborted) setJobsError(error.message); }
      finally { busy = false; }
    }
    const visible = () => { if (!document.hidden && hasActive) void poll(); else if (document.hidden) clearTimeout(timer); };
    void poll(); document.addEventListener('visibilitychange', visible);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [api, connected, refresh]);

  useEffect(() => {
    if (!connected || !query.jobId) return;
    const controller = new AbortController(); let timer, busy = false, finished = false;
    async function poll() {
      clearTimeout(timer); if (document.hidden || busy || controller.signal.aborted) return;
      busy = true;
      try {
        const value = await api.annualCardJob(query.jobId, controller.signal);
        if (controller.signal.aborted) return;
        if (value.jobId !== query.jobId) throw new Error('Çalışma yanıtı seçilen sabit kart işiyle eşleşmiyor.');
        setJob(value); setJobsError(''); setJobs(rows => [value, ...rows.filter(row => row.jobId !== value.jobId)].sort((a, b) => b.jobId - a.jobId).slice(0, 25));
        if (dailyJobActive(value)) timer = setTimeout(poll, 1500);
        else if (!finished) { finished = true; api.invalidatePlayerCardArchive?.(); setResultRefresh(revision => revision + 1); }
      } catch (error) { if (!controller.signal.aborted) { setJobsError(error.message); if (error.status !== 404) timer = setTimeout(poll, 5000); } }
      finally { busy = false; }
    }
    const visible = () => { if (!document.hidden && !finished) void poll(); else if (document.hidden) clearTimeout(timer); };
    void poll(); document.addEventListener('visibilitychange', visible);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [api, connected, query.jobId, refresh]);

  useEffect(() => { previewRequest.current?.abort(); setPreviewing(false); setPreviewError(''); return () => previewRequest.current?.abort(); }, [query.seasonEndYear, connected]);

  async function checkPreview(event) {
    event.preventDefault(); previewRequest.current?.abort(); const controller = new AbortController(); previewRequest.current = controller;
    setPreviewing(true); setPreviewError(''); setPreview(null);
    try {
      const request = annualCardRequest(query.seasonEndYear, options);
      const value = await api.previewAnnualCards(request.seasonEndYear, controller.signal);
      if (!controller.signal.aborted) {
        if (!annualPreviewMatches(value, request.seasonEndYear)) throw new Error('Önizleme seçilen sezonla eşleşmiyor. Yeniden kontrol edin.');
        setPreview(value);
      }
    } catch (error) { if (!controller.signal.aborted) setPreviewError(error.message); }
    finally { if (!controller.signal.aborted) setPreviewing(false); }
  }
  async function command(kind) {
    if (mutation.current) return;
    mutation.current = true; setAction(kind); setActionError('');
    try {
      let value;
      if (kind === 'start') {
        if (!currentPreview?.canStart) throw new Error('Önce kapsamı kontrol edin ve hazır önizleme alın.');
        const request = annualCardRequest(query.seasonEndYear, options), key = `annual:${request.seasonEndYear}`;
        if (!keys.current.has(key)) keys.current.set(key, newKey());
        value = await api.startAnnualCards({ ...request, idempotencyKey: keys.current.get(key) }); keys.current.delete(key); setPreview(null);
      } else if (kind === 'retry') {
        const key = `annual-retry:${query.jobId}`;
        if (!keys.current.has(key)) keys.current.set(key, newKey());
        value = await api.retryAnnualCards(query.jobId, keys.current.get(key)); keys.current.delete(key);
      } else value = await api.cancelAnnualCards(query.jobId);
      setJob(value); setJobs(rows => [value, ...rows.filter(row => row.jobId !== value.jobId)]);
      latest.current.onQueryChange({ jobId: value.jobId }); setRefresh(revision => revision + 1);
    } catch (error) { setActionError(error.message); setRefresh(revision => revision + 1); }
    finally { mutation.current = false; setAction(''); }
  }
  function showPublication(publicationId, year = Number(query.seasonEndYear)) { onNavigate(paths.annualCardArchive, { seasonEndYear: String(year), publicationId, page: 1 }); }

  if (!connected) return <p className="notice warning">Sabit sezon kartlarını yönetmek için backend bağlantısını yenileyin.</p>;
  const processed = currentJob ? currentJob.succeededPlayers + currentJob.failedPlayers : 0;
  return <div className="daily-cards-page annual-cards-page">
    <div className="section-heading"><div><h2>Sabit sezon kartı üretimi</h2><p className="muted small">Önce tamamlanmış sezonun referans kartlarını hazırlayın. Bu işlem önceki sezon kartı istemez.</p></div><button className="secondary-button" onClick={() => onNavigate(paths.annualCardArchive, { seasonEndYear: query.seasonEndYear, publicationId: query.publicationId, cardId: query.cardId, page: query.page, pageSize: query.pageSize })}>Arşivde incele</button><button className="text-button" disabled={Boolean(action)} onClick={() => setRefresh(revision => revision + 1)}>Ekranı yenile</button></div>
    <ErrorNotice value={optionsError} /><ErrorNotice value={actionError} />
    <section className="panel" aria-labelledby="annual-form-title"><h2 id="annual-form-title">Sabit kartları hazırla</h2><p className="muted small">Yalnız seçtiğiniz sezonun tamamlanmış normal sezon maçları kullanılır. İnceleme bekleyen maçlar hesap ve paydalardan dışlanır. Günlük form pencereleri bu işleme dahil değildir.</p>
      {!options && !optionsError && <p className="empty" role="status">Sezonlar ve mevcut kart yayınları yükleniyor…</p>}
      {options && <form onSubmit={checkPreview}><fieldset disabled={Boolean(action)}><div className="annual-card-season-selection"><label className="field">Kartların sezonu<select aria-label="Kartların sezonu" value={query.seasonEndYear} onChange={event => { onQueryChange({ seasonEndYear: event.target.value, publicationId: null, cardId: null, page: 1 });  }}><option value="">Sezon seçin</option>{query.seasonEndYear && !selectedSeason && <option value={query.seasonEndYear}>{season(query.seasonEndYear)} · arşivde yok</option>}{options.seasons.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{row.label || season(row.seasonEndYear)}{row.isPastSeason ? '' : ' · henüz tamamlanmadı'}</option>)}</select></label>
        {selectedSeason && <div className="annual-existing-summary"><strong>{integer(selectedSeason.publishedCardCount)} yayımlanmış oyuncu kartı</strong>{selectedSeason.latestPublicationId ? <button className="text-button" type="button" onClick={() => showPublication(selectedSeason.latestPublicationId)}>Mevcut yayını incele · #{selectedSeason.latestPublicationId}</button> : <span className="muted small">Bu sezon için henüz sabit kart yayını yok.</span>}</div>}</div>
        {selectedSeason && !selectedSeason.isPastSeason && <p className="notice warning">Bu sezon henüz tamamlanmadığı için sabit kart üretimi kapalı. Sezon devam ederken güncel durum için günlük sezon içi verileri kullanın.</p>}
        {query.seasonEndYear && !selectedSeason && <p className="notice warning">Seçilen sezon arşivde bulunmuyor. Önce bu sezonun kaynak verileri hazırlanmalıdır.</p>}
        <p className="form-help">Kapsam kontrolü yalnız okur; üretim başlatmaz. Var olan yayınlar korunur. Yeni kaynak düzeltmesi yeni bir sürüm olarak hazırlanabilir.</p>
        <div className="form-actions"><button className="secondary-button" type="submit" disabled={previewing || !selectedSeason?.isPastSeason}>{previewing ? 'Kapsam kontrol ediliyor…' : 'Kapsamı kontrol et'}</button><button className="primary-button" type="button" disabled={!selectedSeason?.isPastSeason || !currentPreview?.canStart || Boolean(activeJob) || Boolean(dailyJob)} onClick={() => command('start')}>{action === 'start' ? 'Başlatılıyor…' : 'Sabit kart üretimini başlat'}</button></div>
      </fieldset></form>}
      <ErrorNotice value={previewError} />
      {currentPreview && <div className={`notice ${currentPreview.canStart ? 'daily-preview-ready' : 'warning'}`} role="status"><strong>{currentPreview.canStart ? 'Sabit kart kapsamı hazır.' : 'Bu sezon için üretim başlatılamıyor.'}</strong><p>{currentPreview.message}</p><p>{integer(currentPreview.gameCount)} maç · {integer(currentPreview.playerCount)} oyuncu · {integer(currentPreview.excludedGameCount)} dışlanan maç</p>{currentPreview.postseasonStartsOn && <p>Sezon kapanış sınırı: {date(currentPreview.postseasonStartsOn)}</p>}{currentPreview.existingPublicationId && <p>Önceki yayın #{currentPreview.existingPublicationId} korunur.</p>}{currentPreview.warnings?.length > 0 && <ul>{currentPreview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}</div>}
      {activeJob && <p className="notice warning">Sabit kart üretimi #{activeJob.jobId} devam ediyor. <button className="text-button" onClick={() => onQueryChange({ jobId: activeJob.jobId })}>Çalışmayı göster</button></p>}
      {dailyJob && <p className="notice warning">Günlük sezon içi veri üretimi #{dailyJob.jobId} devam ediyor. Sabit kartlar aynı iş sırasını kullanır. <button className="text-button" onClick={() => onNavigate(paths.dailyCards, { jobId: dailyJob.jobId, seasonEndYear: String(dailyJob.targetSeasonEndYear) })}>Günlük çalışmayı göster</button></p>}
    </section>
    <CardProductionHistory kind="annual" jobs={jobs} error={jobsError} onShow={jobId => onQueryChange({ jobId })} />
    <CardWorkspaceModal open={Boolean(query.jobId)} id="annual-job-detail" title={`Üretim çalışması #${query.jobId}`} onClose={() => onQueryChange({ jobId: null })}>
      <ErrorNotice value={jobsError} />
      <ErrorNotice value={actionError} />
      {currentJob ? <><div className="section-heading"><div><h3>Çalışma #{currentJob.jobId} · {season(currentJob.seasonEndYear)}</h3>{currentJob.parentJobId && <p className="muted small">Yeniden denenen çalışma #{currentJob.parentJobId}</p>}</div><div className="status-actions"><Status value={currentJob.status} />{currentJob.canCancel && <button className="secondary-button" disabled={Boolean(action)} onClick={() => command('cancel')}>{action === 'cancel' ? 'Durduruluyor…' : 'Durdur'}</button>}{currentJob.canRetry && <button className="secondary-button" disabled={Boolean(action) || Boolean(activeJob) || Boolean(dailyJob)} onClick={() => command('retry')}>{action === 'retry' ? 'Başlatılıyor…' : 'Tamamlanamayan üretimi yeniden dene'}</button>}</div></div>
        <div className="metrics"><div><span>Hedef oyuncu</span><strong>{integer(currentJob.playerCount)}</strong></div><div><span>Başarılı</span><strong>{integer(currentJob.succeededPlayers)}</strong></div><div><span>Hatalı</span><strong>{integer(currentJob.failedPlayers)}</strong></div><div><span>Dışlanan maç</span><strong>{integer(currentJob.excludedGameCount)}</strong></div></div>
        <div className={`progress-track ${currentJob.playerCount == null ? 'indeterminate' : ''}`} role="progressbar" aria-label="Hesaplanan sabit oyuncu kartları" aria-valuemin={0} aria-valuemax={currentJob.playerCount == null ? undefined : Math.max(1, currentJob.playerCount)} aria-valuenow={currentJob.playerCount == null ? undefined : Math.min(processed, Math.max(1, currentJob.playerCount))}><div style={{ width: currentJob.playerCount == null ? '35%' : `${currentJob.playerCount ? Math.min(100, processed / currentJob.playerCount * 100) : 0}%` }} /></div>
        <p className="form-help">{integer(currentJob.gameCount)} maç · kaynak hazırlığı: {dailyStatusLabel(currentJob.readinessStatus)} · Başlangıç: {timestamp(currentJob.startedAt || currentJob.createdAt)} · Bitiş: {timestamp(currentJob.completedAt)}. Durdurmak önceki yayınları silmez; yeniden deneme hazır girdileri ve başarılı hesapları korur.</p>
        {currentJob.message && <p className={`notice ${['failed', 'partial', 'interrupted'].includes(currentJob.status) ? 'warning' : 'daily-preview-ready'}`}>{currentJob.message}</p>}
        {currentJob.errorCode && <details><summary>Çalışma hata kodu</summary><p>{currentJob.errorCode}</p></details>}
        {currentJob.publicationId && <div className="form-actions"><button className="secondary-button" onClick={() => showPublication(currentJob.publicationId, currentJob.seasonEndYear)}>Yayımlanan oyuncuları göster</button><button className="text-button" onClick={() => onNavigate(paths.dailyCards, { seasonEndYear: String(currentJob.seasonEndYear + 1), annualPublicationId: currentJob.publicationId })}>Bu kartlarla sonraki sezonun günlük verilerine geç</button></div>}
      </> : <p className="empty">{query.jobId ? jobsError ? 'Seçilen çalışma yüklenemedi.' : 'Çalışma yükleniyor…' : 'Henüz UI üzerinden sabit kart üretimi başlatılmamış.'}</p>}

    </CardWorkspaceModal>
  </div>;
}
