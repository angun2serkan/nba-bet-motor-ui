import { useEffect, useRef, useState } from 'react';
import { depthReviewLabels, depthReviewRequest, depthReviewTone } from '../depthReview.js';
import { timestamp } from '../depthCharts.js';

export default function DepthChartReviewPanel({ api, connected, teamSeasonId, editor, dirty, disabled, revision, onChanged, onReload, onBusyChange }) {
  const [review, setReview] = useState(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const mounted = useRef(false);
  const current = useRef(teamSeasonId); current.current = teamSeasonId;
  const baseline = editor?.baseline;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    setReview(null); setNotes(''); setError(''); setMessage('');
    if (!connected || !teamSeasonId) return;
    const controller = new AbortController(); setLoading(true);
    api.depthReview(teamSeasonId, controller.signal).then(value => {
      if (!controller.signal.aborted) { setReview(value); setNotes(value.notes || ''); onChanged?.(); }
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, teamSeasonId, baseline?.currentSourceVersionId, baseline?.layoutRevisionId, refresh, revision]);
  const matches = review?.teamSeasonId === teamSeasonId && baseline && review.currentSourceVersionId === baseline.currentSourceVersionId && review.layoutRevisionId === baseline.layoutRevisionId;
  const blocked = !connected || disabled || dirty || !matches || loading || saving || Boolean(editor?.serverUpdate);
  async function save(status) {
    if (blocked) return;
    let body;
    try { body = depthReviewRequest(editor, review, status, notes); } catch (cause) { setError(cause.message); return; }
    const id = teamSeasonId; setSaving(true); onBusyChange?.(true); setError(''); setMessage('');
    try {
      const value = await api.saveDepthReview(id, body);
      if (mounted.current && current.current === id) {
        setReview(value); setNotes(value.notes || ''); setMessage('Kontrol kaydı kaydedildi.'); onChanged?.();
      }
    } catch (cause) {
      if (mounted.current && current.current === id) setError(cause.status === 409 ? 'Düzen veya kontrol başka bir işlemde değişti. Güncel bilgiyi yenileyip tekrar inceleyin.' : cause.message);
    } finally { if (mounted.current) { setSaving(false); onBusyChange?.(false); } }
  }
  return <div className="depth-review-controls" aria-labelledby="depth-review-title">
    <div className="section-heading"><div><h3 id="depth-review-title">Takım düzeni kontrolü</h3><p className="form-help">Düzeni inceledikten sonra kontrolünü kaydet. Bu işlem oyuncuların sırasını değiştirmez.</p></div><button className="text-button" disabled={loading || saving || disabled} onClick={() => { setRefresh(value => value + 1); onReload?.(); }}>Kontrol bilgisini yenile</button></div>
    {loading && <p className="muted" role="status">Kontrol bilgisi yükleniyor…</p>}
    {review && <p><span className={`badge ${depthReviewTone(matches ? review.status : 'pending')}`}>{depthReviewLabels[matches ? review.status : 'pending']}</span>{review.updatedAt && <span className="muted small"> · Son kayıt: {timestamp(review.updatedAt)}</span>}</p>}
    {review?.isStale && <p className="notice warning">Önceki kontrolün ardından düzen veya kaynak sürümü değişti. Güncel düzeni yeniden incele.</p>}
    {review && baseline && !matches && <p className="notice warning">Görünen düzen ile kontrol kaydı farklı sürümlere ait. Kontrol bilgisini yenile.</p>}
    {dirty && <p className="notice warning">Kaydedilmemiş düzen var. Kontrolü tamamlamadan önce değişikliklerini kaydet veya geri al. Takım değiştirirsen taslağın bu oturumda korunur.</p>}
    <label>Kontrol notu <span className="muted small">İsteğe bağlı</span><textarea value={notes} maxLength={2000} disabled={blocked} onChange={event => setNotes(event.target.value)} placeholder="Örneğin: pivot sıralaması kontrol edilecek." /></label>
    <div className="depth-review-actions"><button className="primary-button" disabled={blocked} onClick={() => save('reviewed')}>{saving ? 'Kaydediliyor…' : 'Kontrol edildi'}</button><button className="secondary-button" disabled={blocked} onClick={() => save('needs_changes')}>Düzenleme gerekiyor</button>{review?.status !== 'pending' && <button className="text-button" disabled={blocked} onClick={() => save('pending')}>Kontrolü geri al</button>}</div>
    {error && <p className="notice danger" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}
  </div>;
}
