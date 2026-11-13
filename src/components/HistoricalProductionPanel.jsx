import { useEffect, useRef } from 'react';
import { date, integer, season } from '../format.js';
import { historicalJobCanCancel, historicalJobCanRetry, historicalJobStatusLabel, historicalJobStatusTone, historicalProgress } from '../historicalProduction.js';
import useHistoricalProduction from '../useHistoricalProduction.js';
import Pagination from './Pagination.jsx';
import HistoricalCleanupJobsPanel from './HistoricalCleanupJobsPanel.jsx';
import CardWorkspaceModal from './CardWorkspaceModal.jsx';
import { paths } from '../routes.js';

const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
const statuses = ['queued', 'capturing', 'running', 'cancel_requested', 'prepared', 'succeeded', 'partial', 'failed', 'interrupted', 'cancelled'];
const intentLabels = { start: 'Seçili kaynakla üretim', refresh: 'Kaynağı dondurarak üretim', retry: 'Kaldığı yerden yeniden deneme', cancel: 'İptal talebi', cleanup: 'Hesap kayıtlarını kalıcı silme' };
const ErrorNotice = ({ message }) => message ? <p className="notice danger" role="alert">{message}</p> : null;
function Status({ value }) {
  return <span className={`badge ${historicalJobStatusTone(value)}`}>{historicalJobStatusLabel(value)}</span>;
}
function Scope({ value }) {
  return <>{season(value.seasonEndYear)} · Sabit yayın #{value.referencePublicationId} · {date(value.fromDate)} – {date(value.toDate)}</>;
}
function Progress({ label, value }) {
  const known = value.expected != null && value.ready != null;
  const maximum = Math.max(1, value.expected ?? 0);
  return <div className="historical-job-progress">
    <div className="historical-progress-caption"><span>{label}</span><strong>{integer(value.ready)} / {integer(value.expected)}</strong></div>
    <div className={`progress-track ${known ? '' : 'indeterminate'}`} role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={known ? maximum : undefined}
      aria-valuenow={known ? Math.min(value.ready, maximum) : undefined}
      aria-valuetext={known ? `${integer(value.ready)} / ${integer(value.expected)}` : 'Kaynak hazırlığı tamamlandığında kapsam belli olacak'}>
      <div style={{ width: known ? `${value.percent ?? 0}%` : '35%' }} />
    </div>
  </div>;
}

export default function HistoricalProductionPanel({ api, connected, query, onQueryChange, onNavigate, preview, selectionKey, onCleanup, onCleanupChange }) {
  const production = useHistoricalProduction({ api, connected, query, onQueryChange, preview, selectionKey, onCleanup, onCleanupChange });
  const { history, job, historyLoading, jobLoading, historyError, jobError, action, actionError, pendingIntent,
    storageError, canStart, canRefresh, canCancel, canRetry } = production;
  const heading = useRef(null);
  useEffect(() => {
    if (!job) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }, [job?.jobId]);
  const progress = historicalProgress(job);
  const published = job?.status === 'succeeded' && job.datasetStatus === 'published' && Boolean(job.manifestHash);
  useEffect(() => { if (published) api.invalidatePlayerCardArchive?.(); }, [api, published, job?.jobId, job?.manifestHash]);
  const differs = job && preview && (job.seasonEndYear !== preview.scope.seasonEndYear
    || job.referencePublicationId !== preview.scope.referencePublicationId
    || job.fromDate !== preview.scope.fromDate || job.toDate !== preview.scope.toDate);
  const blocked = Boolean(action) || Boolean(pendingIntent) || !connected;
  const cleanup = production.cleanupPreview;
  return <>
    <section className="panel historical-production-actions" aria-labelledby="historical-start-title">
      <h3 id="historical-start-title">Tarihsel veri seti üretimi</h3>
      {preview ? <>
        <p className="muted small"><Scope value={preview.scope} /></p>
        <p>Üretim, seçilen kaynağı ve sabit yayını koruyarak oyuncu-gün kayıtlarını hazırlar; tüm günler doğrulandığında veri setini yayımlar.</p>
        {!preview.canCapture && <p className="notice warning" role="status">Bu kapsam üretime hazır değil. Kaynak uyarılarını giderip kapsamı yeniden kontrol edin.</p>}
        <div className="form-actions historical-production-buttons">
          <button type="button" className="primary-button" disabled={!canStart} onClick={() => production.start()}>
            {action === 'start' || (action === 'refresh' && !preview.existingSourceId) ? 'Üretim başlatılıyor…' : 'Üretimi başlat'}
          </button>
          {preview.existingSourceId && <button type="button" className="secondary-button" disabled={!canRefresh} onClick={() => production.refreshSource()}>
            {action === 'refresh' ? 'Kaynak üretimi başlatılıyor…' : 'Kaynağı yenileyerek üret'}
          </button>}
        </div>
        <p className="form-help">{preview.existingSourceId
          ? `Başlatma dondurulmuş #${preview.existingSourceId} kaynağını kullanır. Kaynağı yenileme, son kapsam kontrolündeki kaynak sürümünü seçer; içerik değişmişse ayrı bir veri seti sürümü oluşur.`
          : 'İlk üretimde kaynak, bu kapsam kontrolünde görülen sürümle dondurulur; ardından oyuncu-gün hesabı başlar.'} Önceki yayımlanmış veri setleri korunur.</p>
      </> : <p className="empty">Yeni üretim başlatmak için sezon, sabit yayın ve tarih aralığını seçip kapsamı kontrol edin. Önceki çalışmalar aşağıdan izlenebilir.</p>}
      <ErrorNotice message={storageError} />
      <ErrorNotice message={actionError} />
      {production.cleanupNotice && <p className="notice historical-scope-ready" role="status">{production.cleanupNotice}</p>}
      {action && <p className="muted small" role="status">{intentLabels[action] || 'Üretim işlemi'} sunucuya gönderiliyor…</p>}
      {pendingIntent && !action && <div className="notice warning historical-pending-request" role="status">
        <h4>Sonucu doğrulanmamış istek</h4>
        <p>{intentLabels[pendingIntent.kind]}{pendingIntent.jobId ? ` · Çalışma #${pendingIntent.jobId}` : ''}</p>
        {pendingIntent.body?.seasonEndYear && <p className="small"><Scope value={pendingIntent.body} /></p>}
        {pendingIntent.kind === 'cleanup' && <p>Silme kapsamı: {pendingIntent.preview.datasetId == null ? 'kaynağa bağlanmamış çalışma' : `veri seti #${pendingIntent.preview.datasetId}`} · çalışmalar {pendingIntent.preview.jobIds.map(id => `#${id}`).join(', ')} · {integer(pendingIntent.preview.counts.playerDays)} oyuncu-gün kaydı.</p>}
        <p>İsteğin sunucuda kabul edilip edilmediği henüz doğrulanamadı. Aynı isteği yeniden göndermek, aynı çalışmanın sonucunu getirir. Bu sırada yeni bir üretim isteği başlatılamaz.</p>
        <button type="button" className="secondary-button" disabled={!connected || Boolean(action)} onClick={() => production.resendPending()}>Aynı isteği yeniden gönder</button>
      </div>}
    </section>
    <section className="panel historical-job-history" aria-labelledby="historical-jobs-title">
      <div className="section-heading"><div><h3 id="historical-jobs-title">Tarihsel üretim çalışmaları</h3>
        <p className="muted small">{query.seasonEndYear ? `${season(query.seasonEndYear)} sezonu` : 'Tüm sezonlar'} · Çalışma seçmek üretim başlatmaz. İlerleme bu sayfa görünürken güncellenir.</p>
      </div><button type="button" className="secondary-button" disabled={!connected || historyLoading || jobLoading} onClick={() => production.refresh()}>Çalışmaları yenile</button></div>
      <label className="field historical-job-filter">Çalışma durumu<select value={query.jobStatus || ''} disabled={!connected} onChange={event => onQueryChange({ jobStatus: event.target.value, jobPage: 1 })}>
        <option value="">Tüm durumlar</option>{statuses.map(status => <option key={status} value={status}>{historicalJobStatusLabel(status)}</option>)}
      </select></label>
      <ErrorNotice message={historyError} />
      {historyLoading && <p className="muted small" role="status">Çalışma geçmişi yükleniyor…</p>}
      {history && <>
        {history.items.length ? <div className="table-scroll" role="region" aria-label="Tarihsel çalışma geçmişi" tabIndex={0}><table className="historical-jobs-table"><thead><tr><th>Çalışma</th><th>Sezon ve kapsam</th><th>Durum</th><th>Hazır gün</th><th>Oluşturulma</th><th>İşlem</th></tr></thead><tbody>
          {history.items.map(row => <tr key={row.jobId} className={query.jobId === row.jobId ? 'selected-row' : ''}>
            <th scope="row">#{row.jobId}{row.parentJobId && <small className="muted historical-job-parent">#{row.parentJobId} yeniden denemesi</small>}</th>
            <td><span>{season(row.seasonEndYear)}</span><small className="muted historical-job-range">{date(row.fromDate)} – {date(row.toDate)}</small></td>
            <td><Status value={row.status} /></td><td>{integer(row.readyDayCount)} / {integer(row.expectedDayCount)}</td>
            <td>{timestamp(row.createdAt)}</td><td><button type="button" className="small-button" aria-label={`#${row.jobId} çalışmasını göster`} onClick={() => onQueryChange({ jobId: row.jobId })}>Çalışmayı göster</button></td>
          </tr>)}
        </tbody></table></div> : <p className="empty">Bu filtreye uygun tarihsel çalışma bulunmuyor.</p>}
        <Pagination data={history} loading={historyLoading || !connected} onPage={jobPage => onQueryChange({ jobPage })}
          onPageSize={jobPageSize => onQueryChange({ jobPageSize, jobPage: 1 })} />
      </>}
      <CardWorkspaceModal open={Boolean(query.jobId)} title={job ? `Tarihsel üretim çalışması #${job.jobId}` : 'Tarihsel üretim çalışması'} id="historical-job-modal" onClose={() => onQueryChange({ jobId: null })}>
      <ErrorNotice message={jobError} />
      {jobLoading && !job && <p className="muted small" role="status">Seçilen çalışma yükleniyor…</p>}
      {job ? <div className="historical-job-detail" aria-labelledby="historical-job-title" role="region">
        <div className="section-heading"><div><h3 id="historical-job-title" ref={heading} tabIndex={-1}>Çalışma #{job.jobId}</h3>
          <p className="muted small"><Scope value={job} /></p></div><div className="status-actions"><Status value={job.status} />
          {historicalJobCanCancel(job) && <button type="button" className="secondary-button" disabled={blocked || !canCancel} onClick={() => production.cancel()}>İptal iste</button>}
          {historicalJobCanRetry(job) && <button type="button" className="secondary-button" disabled={blocked || !canRetry} onClick={() => production.retry()}>Kaldığı yerden yeniden dene</button>}
          {historicalJobCanRetry(job) && <button type="button" className="secondary-button historical-cleanup-trigger" disabled={!production.canPreviewCleanup} onClick={() => production.previewCleanup()}>Verileri kalıcı sil</button>}
        </div></div>
        {differs && <p className="notice warning">Bu çalışma yukarıdaki kapsam seçiminden farklıdır. Aşağıdaki durum ve işlemler yalnız #{job.jobId} çalışmasına aittir.</p>}
        {production.targetDeleting && <p className="notice warning" role="status">Bu kapsam bir temizleme işi için ayrıldı. Üretim veya yeniden deneme başlatılamaz.
          {production.targetCleanup && <> <a href={`#historical-cleanup-${production.targetCleanup.cleanupId}`} onClick={event => {
            event.preventDefault(); onQueryChange({ jobId: null }); requestAnimationFrame(() => document.getElementById(`historical-cleanup-${production.targetCleanup.cleanupId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
          }}>Temizleme ilerlemesini göster</a></>}
        </p>}
        {job.parentJobId && <p className="muted small">Bu, #{job.parentJobId} çalışmasının aynı sabit girdilerle yeniden denemesidir. <button type="button" className="text-button" onClick={() => onQueryChange({ jobId: job.parentJobId })}>Önceki denemeyi göster</button></p>}
        <ErrorNotice message={production.cleanupError} />
        {production.cleanupLoading && <p className="muted small" role="status">Silinecek kayıtlar ve ortak veri setini kullanan çalışmalar kontrol ediliyor…</p>}
        {cleanup && <section className="historical-cleanup-panel" aria-labelledby="historical-cleanup-title">
          <h4 id="historical-cleanup-title">Kalıcı silme önizlemesi</h4>
          <p><strong>{cleanup.datasetId == null ? `Çalışma #${cleanup.jobId}` : `Veri seti #${cleanup.datasetId}`}</strong> · {season(cleanup.seasonEndYear)}</p>
          <p>Birlikte silinecek çalışmalar: <strong>{cleanup.jobIds.map(id => `#${id}`).join(', ')}</strong></p>
          {cleanup.jobIds.length > 1 && <p>Bu çalışmalar aynı veri setini paylaşıyor. Temizleme tümünü ve ortak hesap kayıtlarını birlikte kaldırır.</p>}
          <dl className="historical-source-counts historical-cleanup-counts">
            {Object.entries({ jobs: 'Çalışma', datasets: 'Veri seti', days: 'Maç günü kaydı', playerDays: 'Oyuncu-gün kaydı', windows: 'Hesap penceresi', halves: 'Yarı sonucu' }).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{integer(cleanup.counts[key])}</dd></div>)}
          </dl>
          <p>Ham sezon kaynağı, veri kesitleri, sabit sezon yayınları ve diğer veri setleri korunur. Silme işleminin sayım ve zaman bilgisi denetim kaydı olarak saklanır.</p>
          {cleanup.blockers.length > 0 && <div className="notice warning" role="status"><strong>Bu kapsam silinemiyor.</strong><ul>{cleanup.blockers.map((reason, index) => <li key={index}>{reason}</li>)}</ul></div>}
          {cleanup.canDelete && <>
            <p className="notice danger">Bu işlem hesap kayıtlarını veritabanından partiler halinde kalıcı olarak siler. İlk silme kaydedildikten sonra geri alınamaz; iş duraklatılıp devam ettirilebilir. İptal yalnızca silme başlamadan mümkündür.</p>
            <label className="field historical-cleanup-confirmation">Onaylamak için <strong>{cleanup.confirmationText}</strong> yazın
              <input value={production.cleanupConfirmation} disabled={blocked} autoComplete="off" spellCheck={false}
                onChange={event => production.setCleanupConfirmation(event.target.value)} />
            </label>
          </>}
          <div className="form-actions">
            {cleanup.canDelete && <button type="button" className="primary-button historical-cleanup-delete" disabled={!production.canCleanup} onClick={() => production.cleanup()}>{action === 'cleanup' ? 'Temizleme işi kaydediliyor…' : 'Onaylanan kayıtları kalıcı sil'}</button>}
            <button type="button" className="secondary-button" disabled={blocked} onClick={() => production.closeCleanup()}>Vazgeç</button>
          </div>
        </section>}
        <div className="metrics historical-production-metrics">
          <div><span>Beklenen maç günü</span><strong>{integer(job.expectedDayCount)}</strong></div>
          <div><span>Hazır maç günü</span><strong>{integer(job.readyDayCount)}</strong></div>
          <div><span>Beklenen oyuncu-gün</span><strong>{integer(job.expectedPlayerDayCount)}</strong></div>
          <div><span>Hazır oyuncu-gün</span><strong>{integer(job.readyPlayerDayCount)}</strong></div>
        </div>
        <Progress label="Tamamlanan maç günleri" value={progress.days} />
        <Progress label="Hazır oyuncu-gün kayıtları" value={progress.players} />
        <p className="form-help">Hazır sayımları kalıcı kaydedilmiş sonuçları gösterir; yeniden denemede önceki denemenin tamamlanan günleri de dahildir. —, kapsamın henüz belirlenmediğini gösterir.</p>
        {published ? <p className="notice historical-scope-ready" role="status">Veri seti #{job.datasetId} tamamlandı ve yayımlandı. Önceki yayımlar korunuyor.</p>
          : job.status === 'prepared' || job.status === 'succeeded' ? <p className="notice warning" role="status">Hesaplama tamamlandı; veri setinin atomik yayın doğrulaması bekleniyor. Henüz yayımlanmış veri seti olarak kullanılmamalı.</p>
            : job.status === 'cancel_requested' ? <p className="notice warning" role="status">İptal isteği alındı. Çalışmanın durduğu kesinleşene kadar durum izleniyor; tamamlanan günler korunur.</p>
              : ['queued', 'capturing'].includes(job.status) && job.datasetId == null ? <p className="notice warning" role="status">Kaynak ve veri seti hazırlanmayı bekliyor. Kapsam sayıları kaynak bağlandıktan sonra belli olacak.</p> : null}
        {published && <div className="form-actions"><button type="button" className="secondary-button" onClick={() => onNavigate(paths.historicalCardArchive, { seasonEndYear: String(job.seasonEndYear), datasetId: job.datasetId, expectedManifestHash: job.manifestHash,
          asOfDateExclusive: '', dayPage: 1, playerId: null, playerFilterId: null, playerPage: 1 })}>Yayımlanan veri setini incele</button></div>}
        {job.message && <p className={`notice ${['failed', 'partial', 'interrupted'].includes(job.status) ? 'warning' : 'historical-job-message'}`}>{job.message}</p>}
        <dl className="historical-job-times"><div><dt>Son tamamlanan gün</dt><dd>{date(job.lastCompletedDate)}</dd></div><div><dt>Başlangıç</dt><dd>{timestamp(job.startedAt)}</dd></div><div><dt>Bitiş</dt><dd>{timestamp(job.completedAt)}</dd></div></dl>
        <details className="historical-source-summary"><summary>Çalışma kaynağı ve kayıt bilgileri</summary><dl className="historical-source-counts">
          <div><dt>Dondurulmuş kaynak</dt><dd>{job.sourceId == null ? 'Henüz bağlanmamış' : `#${job.sourceId}`}</dd></div>
          <div><dt>Veri seti</dt><dd>{job.datasetId == null ? 'Henüz bağlanmamış' : `#${job.datasetId}`}</dd></div>
          <div><dt>Veri seti durumu</dt><dd>{job.datasetStatus === 'published' ? 'Yayımlandı' : job.datasetStatus === 'building' ? 'Hazırlanıyor' : job.datasetStatus === 'deleting' ? 'Temizleme için ayrıldı' : job.datasetStatus || 'Henüz belirlenmemiş'}</dd></div>
          <div><dt>Kaynak seçimi</dt><dd>{job.sourceSelectionMode === 'capture_expected' ? 'Kontrol edilen kaynak sürümü' : 'Dondurulmuş kaynak'}</dd></div>
          <div><dt>Hesap profili</dt><dd>#{job.profileId}</dd></div>
          <div><dt>Oluşturulma</dt><dd>{timestamp(job.createdAt)}</dd></div>
        </dl>
          {job.errorCode && <p className="historical-source-hash"><span>Çalışma hata kodu</span><code>{job.errorCode}</code></p>}
          {job.expectedSourceHash && <p className="historical-source-hash"><span>Seçilen kaynak hash'i</span><code>{job.expectedSourceHash}</code></p>}
          {job.manifestHash && <p className="historical-source-hash"><span>Yayın manifest'i</span><code>{job.manifestHash}</code></p>}
        </details>
      </div> : null}
      </CardWorkspaceModal>
    </section>
    <HistoricalCleanupJobsPanel state={production.cleanupJobs} connected={connected} />
  </>;
}
