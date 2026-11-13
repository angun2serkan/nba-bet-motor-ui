import { useEffect, useMemo, useRef, useState } from 'react';
import { date, integer, season } from '../format.js';
import { dailyCardRequest, dailyJobActive, dailySelectionKey, dailyStatusLabel, dailyStatusTone, previewMatches } from '../playerCards.js';
import PublishedPlayerCardsArchive from '../components/PublishedPlayerCardsArchive.jsx';
import CardProductionHistory from '../components/CardProductionHistory.jsx';
import CardWorkspaceModal from '../components/CardWorkspaceModal.jsx';
import { paths, routeHref } from '../routes.js';
import useOtherCardJob from '../useOtherCardJob.js';

const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
const newKey = () => globalThis.crypto?.randomUUID?.() || `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`;
function Status({ value }) { return <span className={`badge ${dailyStatusTone(value)}`}>{dailyStatusLabel(value)}</span>; }
function ErrorNotice({ value }) { return value ? <p className="notice danger" role="alert">{value}</p> : null; }

export default function DailyPlayerCardsPage({ mode = 'manage', ...props }) {
  return mode === 'browse' ? <PublishedPlayerCardsArchive {...props} kind="daily" /> : <DailyPlayerCardsPageProduction {...props} />;
}

function DailyPlayerCardsPageProduction({ api, connected, query, onQueryChange, onNavigate }) {
  const [options, setOptions] = useState(null), [optionsError, setOptionsError] = useState('');
  const [preview, setPreview] = useState(null), [previewing, setPreviewing] = useState(false), [previewError, setPreviewError] = useState('');
  const [jobs, setJobs] = useState([]), [job, setJob] = useState(null), [jobsError, setJobsError] = useState('');
  const [action, setAction] = useState(''), [actionError, setActionError] = useState(''), [refresh, setRefresh] = useState(0);
  const previewRequest = useRef(null), mutation = useRef(false), keys = useRef(new Map()), latest = useRef(null);
  latest.current = { query, onQueryChange };
  const annualJob = useOtherCardJob(api.annualCardJobs, connected, refresh);
  const selectedSeason = options?.seasons.find(row => row.seasonEndYear === Number(query.seasonEndYear));
  const selection = useMemo(() => ({ targetSeasonEndYear: Number(query.seasonEndYear), fromDate: query.fromDate, toDate: query.toDate, annualPublicationId: query.annualPublicationId }), [query.seasonEndYear, query.fromDate, query.toDate, query.annualPublicationId]);
  const selectionKey = dailySelectionKey(selection);
  const currentPreview = previewMatches(preview, selection) ? preview : null;
  const activeJob = jobs.find(dailyJobActive);
  const currentJob = job?.jobId === query.jobId ? job : null;


  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); setOptionsError('');
    api.dailyCardOptions(controller.signal).then(value => {
      if (controller.signal.aborted) return;
      setOptions(value);
      const currentQuery = latest.current.query;
      if (!currentQuery.seasonEndYear && value.seasons.length) {
        const selected = value.seasons.find(row => row.referencePublications.length) || value.seasons[0];
        latest.current.onQueryChange({ seasonEndYear: String(selected.seasonEndYear), fromDate: selected.defaultFromDate, toDate: selected.defaultFromDate, annualPublicationId: selected.referencePublications[0]?.publicationId ?? null }, { replace: true });
      } else {
        const selected = value.seasons.find(row => row.seasonEndYear === Number(currentQuery.seasonEndYear));
        if (selected && (!currentQuery.fromDate || !currentQuery.toDate || !currentQuery.annualPublicationId && selected.referencePublications.length))
          latest.current.onQueryChange({ fromDate: currentQuery.fromDate || selected.defaultFromDate, toDate: currentQuery.toDate || selected.defaultFromDate, annualPublicationId: currentQuery.annualPublicationId || selected.referencePublications[0]?.publicationId || null }, { replace: true });
      }
    }).catch(error => { if (!controller.signal.aborted) setOptionsError(error.message); });
    return () => controller.abort();
  }, [api, connected, refresh]);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); let timer, busy = false, hasActive = true, previouslyActive = new Set();
    async function poll() {
      clearTimeout(timer); if (busy || controller.signal.aborted || document.hidden) return;
      busy = true;
      try {
        const rows = await api.dailyCardJobs(controller.signal);
        if (controller.signal.aborted) return;
        if (rows.some(row => previouslyActive.has(row.jobId) && !dailyJobActive(row))) api.invalidatePlayerCardArchive?.();
        previouslyActive = new Set(rows.filter(dailyJobActive).map(row => row.jobId));
        setJobs(rows); setJobsError(''); hasActive = rows.some(dailyJobActive);
        // A historical selection must not leave another active job's buttons stale.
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
      clearTimeout(timer);
      if (document.hidden || busy || controller.signal.aborted) return;
      busy = true;
      try {
        const value = await api.dailyCardJob(query.jobId, controller.signal);
        if (controller.signal.aborted) return;
        if (value.jobId !== query.jobId) throw new Error('Çalışma yanıtı seçilen günlük kart işiyle eşleşmiyor.');
        setJob(value); setJobsError(''); setJobs(rows => [value, ...rows.filter(row => row.jobId !== value.jobId)].sort((a, b) => b.jobId - a.jobId).slice(0, 25));
        if (dailyJobActive(value)) timer = setTimeout(poll, 1500);
        else if (!finished) { finished = true; api.invalidatePlayerCardArchive?.(); }
      } catch (error) {
        if (!controller.signal.aborted) { setJobsError(error.message); if (error.status !== 404) timer = setTimeout(poll, 5000); }
      } finally { busy = false; }
    }
    const visible = () => { if (!document.hidden && !finished) void poll(); else if (document.hidden) clearTimeout(timer); };
    void poll(); document.addEventListener('visibilitychange', visible);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [api, connected, query.jobId, refresh]);

  useEffect(() => {
    previewRequest.current?.abort(); setPreviewing(false); setPreviewError('');
    return () => previewRequest.current?.abort();
  }, [selectionKey, connected]);

  async function checkPreview(event) {
    event.preventDefault(); previewRequest.current?.abort(); const controller = new AbortController(); previewRequest.current = controller;
    setPreviewing(true); setPreviewError(''); setPreview(null);
    try {
      const request = dailyCardRequest(selection, options);
      const result = await api.previewDailyCards(request, controller.signal);
      if (!controller.signal.aborted) {
        if (!previewMatches(result, request)) throw new Error('Önizleme seçilen sezon ve tarihlerle eşleşmiyor. Yeniden kontrol edin.');
        setPreview(result);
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
        const request = dailyCardRequest(selection, options);
        const key = `start:${dailySelectionKey(request)}`;
        if (!keys.current.has(key)) keys.current.set(key, newKey());
        value = await api.startDailyCards({ ...request, idempotencyKey: keys.current.get(key) });
        keys.current.delete(key); setPreview(null);
      } else if (kind === 'retry') {
        const key = `retry:${query.jobId}`;
        if (!keys.current.has(key)) keys.current.set(key, newKey());
        value = await api.retryDailyCards(query.jobId, keys.current.get(key)); keys.current.delete(key);
      } else value = await api.cancelDailyCards(query.jobId);
      setJob(value); setJobs(rows => [value, ...rows.filter(row => row.jobId !== value.jobId)]);
      latest.current.onQueryChange({ jobId: value.jobId }); setRefresh(value => value + 1);
    } catch (error) { setActionError(error.message); setRefresh(value => value + 1); }
    finally { mutation.current = false; setAction(''); }
  }

  function changeSeason(year) {
    const selected = options?.seasons.find(row => row.seasonEndYear === Number(year));
    onQueryChange({ seasonEndYear: year, fromDate: selected?.defaultFromDate || '', toDate: selected?.defaultFromDate || '', annualPublicationId: selected?.referencePublications[0]?.publicationId ?? null, asOfDateExclusive: '', publicationId: null, stateId: null, page: 1 });
  }


  if (!connected) return <p className="notice warning">Oyuncu kartlarını yönetmek için backend bağlantısını yenileyin.</p>;
  return <div className="daily-cards-page">
    <div className="section-heading"><div><h2>Günlük kart üretimi</h2><p className="muted small">Tek gün veya tarih aralığı için üretimi başlatın ve ilerlemeyi izleyin. Hazır kartlar arşivde incelenir.</p></div><button className="secondary-button" onClick={() => onNavigate(paths.dailyCardArchive, { seasonEndYear: query.seasonEndYear, publicationId: query.publicationId, stateId: query.stateId, asOfDateExclusive: query.asOfDateExclusive, page: query.page, pageSize: query.pageSize })}>Arşivde incele</button><button className="text-button" disabled={Boolean(action)} onClick={() => setRefresh(value => value + 1)}>Ekranı yenile</button></div>
    <ErrorNotice value={optionsError} /><ErrorNotice value={actionError} />
    <section className="panel" aria-labelledby="daily-card-form-title"><h2 id="daily-card-form-title">Üretim kapsamı</h2><p className="muted small">Seçilen günün öncesindeki tamamlanmış NBA maçları kullanılır. Örneğin 15 Ocak kaydı, 15 Ocak maçlarını içermez. İnceleme bekleyen maçlar hesaplardan dışlanır.</p>
      {!options && !optionsError && <p className="empty" role="status">Sezonlar ve sabit kart referansları yükleniyor…</p>}
      {options && <form onSubmit={checkPreview}>
        <fieldset disabled={Boolean(action)}><div className="form-grid"><label className="field">Sezon<select aria-label="Sezon" value={query.seasonEndYear} onChange={event => changeSeason(event.target.value)}><option value="">Sezon seçin</option>{options.seasons.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{row.label || season(row.seasonEndYear)}{row.referencePublications.length ? '' : ' · sabit referans eksik'}</option>)}</select></label>
          <label className="field">Başlangıç günü<input type="date" required min={selectedSeason?.minDate} max={selectedSeason?.maxDate} value={query.fromDate} onChange={event => onQueryChange({ fromDate: event.target.value })} /></label>
          <label className="field">Bitiş günü<input type="date" required min={query.fromDate || selectedSeason?.minDate} max={selectedSeason?.maxDate} value={query.toDate} onChange={event => onQueryChange({ toDate: event.target.value })} /></label>
          <label className="field">Önceki sezonun sabit kartları<select value={query.annualPublicationId || ''} onChange={event => onQueryChange({ annualPublicationId: Number(event.target.value) || null })}><option value="">Referans seçin</option>{selectedSeason?.referencePublications.map(row => <option key={row.publicationId} value={row.publicationId}>{season(row.seasonEndYear)} · {row.playerCount} oyuncu · yayın #{row.publicationId}</option>)}</select></label></div>
          <p className="form-help">Tek gün için başlangıç ve bitiş aynı olmalı. En fazla {options.maxDays} gün; mevcut günlük kayıtlar korunur. Sayfa açılması ve kapsam kontrolü üretim başlatmaz.</p>
          {selectedSeason && !selectedSeason.referencePublications.length && <p className="notice warning">Bu sezon için önceki sezonun yayımlanmış sabit kartı bulunmuyor. Referans hazırlanıp yayımlanınca üretim açılır. <a className="detail-link" href={routeHref(paths.annualCards, { seasonEndYear: String(selectedSeason.seasonEndYear - 1) })} onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); onNavigate(paths.annualCards, { seasonEndYear: String(selectedSeason.seasonEndYear - 1) }); }}>Sabit kartları hazırla</a></p>}
          <div className="form-actions"><button className="secondary-button" type="submit" disabled={previewing || !query.annualPublicationId}>{previewing ? 'Kapsam kontrol ediliyor…' : 'Kapsamı kontrol et'}</button><button className="primary-button" type="button" disabled={!currentPreview?.canStart || Boolean(activeJob) || Boolean(annualJob)} onClick={() => command('start')}>{action === 'start' ? 'Başlatılıyor…' : 'Üretimi başlat'}</button></div>
        </fieldset>
      </form>}
      <ErrorNotice value={previewError} />
      {currentPreview && <div className={`notice ${currentPreview.canStart ? 'daily-preview-ready' : 'warning'}`} role="status"><strong>{currentPreview.canStart ? 'Kapsam üretime hazır.' : 'Bu kapsamda üretim başlatılamıyor.'}</strong><p>{currentPreview.message}</p><p>{integer(currentPreview.dayCount)} gün · son kesimde {integer(currentPreview.gameCount)} maç · {integer(currentPreview.playerCount)} oyuncu · {integer(currentPreview.excludedGameCount)} dışlanan maç</p>{currentPreview.warnings?.length > 0 && <ul>{currentPreview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}</div>}
      {activeJob && <p className="notice warning">Kart üretimi #{activeJob.jobId} devam ediyor. Yeni üretim başlatmak için tamamlanmasını bekleyin. <button className="text-button" onClick={() => onQueryChange({ jobId: activeJob.jobId })}>Çalışmayı göster</button></p>}
    </section>
    {annualJob && <p className="notice warning">Sabit sezon kartı üretimi #{annualJob.jobId} devam ediyor. Günlük üretim aynı iş sırasını kullanır. <button className="text-button" onClick={() => onNavigate(paths.annualCards, { jobId: annualJob.jobId, seasonEndYear: String(annualJob.seasonEndYear) })}>Sabit kart çalışmasını göster</button></p>}
    <CardProductionHistory kind="daily" jobs={jobs} error={jobsError} onShow={jobId => onQueryChange({ jobId })} />
    <CardWorkspaceModal open={Boolean(query.jobId)} id="daily-job-detail" title={`Üretim çalışması #${query.jobId}`} onClose={() => onQueryChange({ jobId: null })}>
      <ErrorNotice value={jobsError} />
      <ErrorNotice value={actionError} />
      {currentJob ? <><div className="section-heading"><div><h3>Çalışma #{currentJob.jobId}</h3><p className="muted small">{season(currentJob.targetSeasonEndYear)} · sabit yayın #{currentJob.annualPublicationId}{currentJob.parentJobId && ` · yeniden denenen çalışma #${currentJob.parentJobId}`}</p></div><div className="status-actions"><Status value={currentJob.status} />{currentJob.canCancel && <button className="secondary-button" disabled={Boolean(action)} onClick={() => command('cancel')}>{action === 'cancel' ? 'Durduruluyor…' : 'Durdur'}</button>}{currentJob.canRetry && <button className="secondary-button" disabled={Boolean(action) || Boolean(activeJob) || Boolean(annualJob)} onClick={() => command('retry')}>{action === 'retry' ? 'Başlatılıyor…' : 'Tamamlanamayan günleri yeniden dene'}</button>}</div></div>
        <div className="metrics"><div><span>Toplam gün</span><strong>{integer(currentJob.totalDays)}</strong></div><div><span>Tamamlanan</span><strong>{integer(currentJob.succeededDays)}</strong></div><div><span>Tamamlanamayan</span><strong>{integer(currentJob.failedDays)}</strong></div><div><span>Bekleyen / devam eden</span><strong>{integer(Math.max(0, currentJob.totalDays - currentJob.succeededDays - currentJob.failedDays))}</strong></div></div>
        <div className="progress-track" role="progressbar" aria-label="İşlenen kart günleri" aria-valuemin={0} aria-valuemax={Math.max(1, currentJob.totalDays)} aria-valuenow={Math.min(currentJob.totalDays, currentJob.succeededDays + currentJob.failedDays)}><div style={{ width: `${currentJob.totalDays ? Math.min(100, (currentJob.succeededDays + currentJob.failedDays) / currentJob.totalDays * 100) : 0}%` }} /></div>
        <p className="form-help">Başlatma: {timestamp(currentJob.startedAt || currentJob.createdAt)} · Bitiş: {timestamp(currentJob.completedAt)}. Durdurmak tamamlanmış günlük kayıtları silmez. Yeniden deneme, tamamlanamayan günler için yeni çalışma açar.</p>
        {currentJob.days?.length > 0 && <div className="table-scroll daily-job-days"><table className="games-table"><thead><tr><th>Kesim günü</th><th>Durum</th><th>Maç / dışlanan</th><th>Başarılı / hatalı oyuncu</th><th>Açıklama</th><th>Sonuç</th></tr></thead><tbody>{currentJob.days.map(row => <tr key={row.asOfDateExclusive}><td>{date(row.asOfDateExclusive)}</td><td><Status value={row.status} /></td><td>{integer(row.gameCount)} / {integer(row.excludedGameCount)}</td><td>{integer(row.succeededPlayers)} / {integer(row.failedPlayers)}</td><td className="game-error">{row.message || row.errorCode || '—'}</td><td>{row.publicationId && <button className="small-button" onClick={() => onNavigate(paths.dailyCardArchive, { seasonEndYear: String(currentJob.targetSeasonEndYear), asOfDateExclusive: row.asOfDateExclusive, publicationId: row.publicationId, page: 1 })}>Oyuncuları göster</button>}</td></tr>)}</tbody></table></div>}
      </> : <p className="empty">{query.jobId ? 'Çalışma yükleniyor…' : 'Henüz günlük kart üretimi başlatılmamış.'}</p>}

    </CardWorkspaceModal>
  </div>;
}
