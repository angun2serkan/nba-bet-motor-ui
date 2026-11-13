import { useState } from 'react';
import CardWorkspaceModal from './CardWorkspaceModal.jsx';
import { integer, season } from '../format.js';
import { historicalCleanupPhaseLabel, historicalCleanupProgress, historicalCleanupStatusLabel } from '../historicalCleanup.js';

const labels = { jobs: 'Üretim çalışması', datasets: 'Veri seti', days: 'Maç günü kaydı', playerDays: 'Oyuncu-gün kaydı', windows: 'Hesap penceresi', halves: 'Yarı sonucu' };
const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';

export default function HistoricalCleanupJobsPanel({ state, connected }) {
  const [selectedId, setSelectedId] = useState(null);
  const selected = state.jobs.find(job => job.cleanupId === selectedId);
  return <section className="panel historical-cleanup-jobs" aria-labelledby="historical-cleanup-jobs-title">
    <div className="section-heading"><div><h3 id="historical-cleanup-jobs-title">Kalıcı temizleme işleri</h3>
      <p className="muted small">İşler sunucuda saklanır. Sayfayı kapatmak temizlemeyi durdurmaz; ilerleme bu sayfa görünürken güncellenir.</p>
    </div><button type="button" className="secondary-button" disabled={!connected || state.loading} onClick={state.refresh}>Temizlemeleri yenile</button></div>
    {state.error && <p className="notice danger" role="alert">{state.error}</p>}
    {state.loading && !state.jobs.length && <p className="muted small" role="status">Temizleme işleri yükleniyor…</p>}
    {!state.loading && !state.error && !state.jobs.length && <p className="empty">Bu sezon seçimine ait temizleme işi bulunmuyor.</p>}
    {state.jobs.length > 0 && <div className="table-scroll"><table className="games-table"><thead><tr><th>Kapsam</th><th>Durum</th><th>İlerleme</th><th>Oluşturulma</th><th></th></tr></thead><tbody>{state.jobs.map(job => { const progress = historicalCleanupProgress(job); return <tr key={job.cleanupId} id={`historical-cleanup-${job.cleanupId}`}><th scope="row">{job.datasetId == null ? `Çalışma #${job.jobId}` : `Veri seti #${job.datasetId}`}</th><td>{historicalCleanupStatusLabel(job.status)}</td><td>{integer(progress.deleted)} / {integer(progress.expected)}</td><td>{timestamp(job.createdAt)}</td><td><button type="button" className="small-button" aria-label={`${job.datasetId == null ? `Çalışma #${job.jobId}` : `Veri seti #${job.datasetId}`} temizleme detaylarını aç`} onClick={() => setSelectedId(job.cleanupId)}>Detay</button></td></tr>; })}</tbody></table></div>}
    <CardWorkspaceModal open={Boolean(selected)} title="Kalıcı temizleme işi" id="historical-cleanup-modal" onClose={() => setSelectedId(null)}>
      {selected && <CleanupDetail job={selected} state={state} connected={connected} />}
    </CardWorkspaceModal>
  </section>;
}

function CleanupDetail({ job, state, connected }) {
  const progress = historicalCleanupProgress(job);
  const destructive = job.destructiveStartedAt != null || progress.deleted > 0;
  const tone = job.status === 'succeeded' ? 'success' : job.status === 'failed' ? 'danger'
    : ['paused', 'pause_requested', 'cancelled'].includes(job.status) ? 'warning' : 'neutral';
  return <article className="historical-cleanup-panel">
        <div className="section-heading"><div><h4>{job.datasetId == null ? `Çalışma #${job.jobId}` : `Veri seti #${job.datasetId}`} temizliği</h4>
          <p className="muted small">{season(job.seasonEndYear)} · Çalışmalar {job.jobIds.map(id => `#${id}`).join(', ')}</p>
        </div><span className={`badge ${tone}`}>{historicalCleanupStatusLabel(job.status)}</span></div>
        <p><strong>Aşama:</strong> {historicalCleanupPhaseLabel(job.phase)}</p>
        <div className="historical-job-progress"><div className="historical-progress-caption"><span>Kaydedilmiş silme ilerlemesi</span>
          <strong>{integer(progress.deleted)} / {integer(progress.expected)} · %{progress.percent.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</strong></div>
          <div className="progress-track" role="progressbar" aria-label={`${job.datasetId == null ? `Çalışma #${job.jobId}` : `Veri seti #${job.datasetId}`} silme ilerlemesi`}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}
            aria-valuetext={`${integer(progress.deleted)} / ${integer(progress.expected)} kayıt silindi. ${historicalCleanupStatusLabel(job.status)}`}>
            <div style={{ width: `${progress.percent}%` }} />
          </div>
        </div>
        <dl className="historical-source-counts historical-cleanup-counts">{Object.entries(labels).map(([key, label]) => <div key={key}>
          <dt>{label}</dt><dd>{integer(job.deletedCounts[key])} / {integer(job.expectedCounts[key])}</dd>
        </div>)}</dl>
        {!['succeeded', 'cancelled'].includes(job.status) && <p className="form-help">{destructive
          ? 'Silme başladı. Bu veri seti üretime ve yayına kapalıdır. İş duraklatılıp aynı noktadan devam ettirilebilir; silinen kayıtlar geri alınamaz.'
          : 'Henüz silme kaydedilmedi. Sunucunun izin verdiği sürece silme başlamadan iptal edilebilir. İlk silme kaydından sonra duraklatma ve devam etme kullanılabilir.'}</p>}
        {job.status === 'pause_requested' && <p className="notice warning" role="status">Mevcut parti tamamlandığında temizleme duraklatılacak.</p>}
        {(job.message || job.errorCode) && <p className={`notice ${job.status === 'failed' ? 'danger' : 'warning'}`}>
          {job.message}{job.errorCode && <small className="historical-job-parent">Hata kodu: {job.errorCode}</small>}
        </p>}
        <div className="form-actions">
          {job.canPause && <button type="button" className="secondary-button" disabled={!connected || Boolean(state.action)} onClick={() => state.control(job, 'pause')}>Duraklat</button>}
          {job.canResume && <button type="button" className="primary-button" disabled={!connected || Boolean(state.action)} onClick={() => state.control(job, 'resume')}>{job.status === 'failed' ? 'Aynı işi yeniden dene' : 'Devam et'}</button>}
          {job.canCancel && <button type="button" className="secondary-button" disabled={!connected || Boolean(state.action)} onClick={() => state.control(job, 'cancel')}>Silme başlamadan iptal et</button>}
          {state.action.startsWith(`${job.cleanupId}:`) && <span className="muted small" role="status">İstek gönderiliyor…</span>}
        </div>
        <dl className="historical-job-times"><div><dt>İş oluşturuldu</dt><dd>{timestamp(job.createdAt)}</dd></div>
          <div><dt>Son worker bildirimi</dt><dd>{timestamp(job.heartbeatAt)}</dd></div><div><dt>Tamamlanma</dt><dd>{timestamp(job.completedAt)}</dd></div></dl>
        <details className="historical-source-summary"><summary>Temizleme kimliği</summary><code>{job.cleanupId}</code></details>
      </article>;
}
