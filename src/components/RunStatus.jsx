import { date, integer, season } from '../format.js';
import { providerLabel } from '../sourceImports.js';

const stages = { queued: 'Sırada', discovering_schedule: 'Takvim okunuyor', processing_games: 'Maçlar işleniyor',
  fetching_boxscore: 'Box-score okunuyor', importing_game: 'Maç kaydediliyor', completed: 'İşlem tamamlandı',
  source_blocked: 'Kaynak erişimi engellendi', finalizing: 'Sonuç kaydediliyor', finished: 'İşlem tamamlandı' };

export default function RunStatus({ run, sources, error, cancelling, onCancel }) {
  if (!run) return null;
  const cancelled = run.errorText === 'Scrape cancelled.';
  const labels = { running: 'Devam ediyor', succeeded: 'Tamamlandı', partial: 'Kısmen tamamlandı', failed: 'Başarısız' };
  const label = cancelled ? 'Durduruldu' : run.executionState === 'cancelling' ? 'Durduruluyor' : labels[run.status] || 'Başlatılıyor';
  const tone = cancelled ? 'neutral' : run.status === 'succeeded' ? 'success' : run.status === 'failed' ? 'danger' : run.status === 'partial' ? 'warning' : 'neutral';
  const progress = run.progress;
  const processed = (progress?.importedGames || 0) + (progress?.skippedGames || 0) + (progress?.failedGames || 0);
  const percent = progress?.totalGames ? Math.min(100, processed / progress.totalGames * 100) : 0;
  const blocked = /HTTP\s*403/i.test(run.errorText || '') || sources.some(source => source.httpStatus === 403 || (source.httpStatus == null && /blocked.*403|403.*blocked/i.test(source.errorText || '')));
  const badSources = sources.filter(source => source.errorText || source.httpStatus == null || source.httpStatus >= 400);
  return (
    <section className="panel" aria-labelledby="run-title">
      <div className="section-heading"><div><h2 id="run-title">Scrape durumu <span className="count">#{run.runId}</span></h2>
        <p className="muted small">{providerLabel(run.provider)} · {run.seasonEndYear ? `${season(run.seasonEndYear)} · ${run.mode === 'manual' ? 'Tek maç URL’si' : run.fromDate ? `${date(run.fromDate)} – ${date(run.toDate)} · NBA maç günü` : 'Tüm sezon'}` : 'Önceki çalışma'}</p>{run.sourceGameUrl && <a className="small source-link" href={run.sourceGameUrl} target="_blank" rel="noreferrer">Çekilen maçın kaynak sayfası</a>}</div>
        <div className="status-actions"><span className={`badge ${tone}`}>{label}</span>
          {run.status === 'running' && <button className="secondary-button" onClick={onCancel} disabled={!run.canCancel || cancelling}>{cancelling || run.executionState === 'cancelling' ? 'Durduruluyor…' : 'Durdur'}</button>}
        </div>
      </div>
      {progress ? <>
        <div className="metrics">{[['Toplam', progress.totalGames], ['Kaydedilen', progress.importedGames], ['Atlanan', progress.skippedGames], ['Hatalı', progress.failedGames]].map(([name, value]) => <div key={name}><span>{name}</span><strong>{integer(value)}</strong></div>)}</div>
        <div className="progress-track" role="progressbar" aria-label="İşlenen maçlar" aria-valuemin={0} aria-valuemax={progress.totalGames || 1} aria-valuenow={Math.min(processed, progress.totalGames || 1)}><div style={{ width: `${percent}%` }} /></div>
        <p className="muted small" role="status">{run.executionState === 'finalization_pending' ? 'Sonuç veritabanına kaydedilmeyi bekliyor.' : stages[progress.stage] || 'Maçlar işleniyor'}{progress.totalGames > 0 ? ` · ${processed}/${progress.totalGames} maç` : ''}</p>
      </> : <p className="muted small">{run.status === 'running' ? 'İlerleme bekleniyor…' : 'Bu çalışma için ilerleme sayaçları bulunmuyor.'}</p>}
      {blocked && <p className="notice danger" role="alert">{providerLabel(run.provider)} erişimi reddetti (HTTP 403). Kaynak verisi alınamadı; erişim sağlanmış gibi kayıt oluşturulmadı.</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      {run.errorText && !cancelled && <details className="error-detail"><summary>Hata ayrıntısı</summary><pre>{run.errorText}</pre></details>}
      {sources.length > 0 && <details className="source-detail"><summary>Kaynak yanıtları · {sources.length} istek{badSources.length ? `, ${badSources.length} hata` : ''}</summary>
        {badSources.length ? <ul>{badSources.slice(-5).map(source => <li key={source.snapshotId}><strong>HTTP {source.httpStatus ?? 'yanıt yok'}</strong> · {source.url}<br />{source.errorText || 'Kaynak okunamadı.'}</li>)}</ul>
          : <p className="muted small">Kaynak yanıtları başarılı.</p>}
      </details>}
    </section>
  );
}
