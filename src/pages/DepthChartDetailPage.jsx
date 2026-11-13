import { useEffect, useRef, useState } from 'react';
import { paths } from '../routes.js';
import { season } from '../format.js';
import { depthListQuery, depthProviderLabel, timestamp } from '../depthCharts.js';
import { changeLayoutCards, createLayoutEditor, historicalLayoutCards, isLayoutDirty, layoutSaveRequest,
  reconcileLayoutEditor, reconcileLayoutRead, stageSourceLayout, storeLayoutEditor, subscribeLayoutEditor } from '../depthLayout.js';
import DepthChartBoard from '../components/DepthChartBoard.jsx';
import CompactDepthChart from '../components/CompactDepthChart.jsx';
import DepthChartWorkspaceNavigation from '../components/DepthChartWorkspaceNavigation.jsx';
import DepthChartReviewPanel from '../components/DepthChartReviewPanel.jsx';
import '../depthWorkspace.css';

export default function DepthChartDetailPage({ api, connected, query, onQueryChange, onNavigate, draftCache, suppliedLayout, suppliedLoading = false, onReload, compact = false }) {
  const supplied = suppliedLayout !== undefined;
  const [editing, setEditing] = useState(false);
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewRevision, setReviewRevision] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const teamSeasonId = query.teamSeasonId ? Number(query.teamSeasonId) : null;
  const versionId = query.versionId ? Number(query.versionId) : null;
  const localCache = useRef(new Map());
  const cache = draftCache || localCache.current;
  const [editor, setEditor] = useState(() => cache.get(teamSeasonId) || null);
  const editorRef = useRef(editor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const [versions, setVersions] = useState([]);
  const [versionsError, setVersionsError] = useState('');
  const [sourceDetail, setSourceDetail] = useState(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const [revision, setRevision] = useState(0);
  const [gesturing, setGesturing] = useState(false);
  const heading = useRef(null);
  const focusedTeam = useRef(null);
  const mounted = useRef(false);
  const activeTeam = useRef(teamSeasonId);
  activeTeam.current = teamSeasonId;

  useEffect(() => { setEditing(false); setHistoryOpen(false); setReviewSaving(false); }, [teamSeasonId, compact]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const receive = value => { editorRef.current = value; setEditor(value); };
    receive(cache.get(teamSeasonId) || null);
    return subscribeLayoutEditor(cache, teamSeasonId, receive);
  }, [cache, teamSeasonId]);

  useEffect(() => {
    setError(''); setMissing(false);
    if (!teamSeasonId || !connected) { setLoading(false); return; }
    if (supplied) { setLoading(false); setMissing(!suppliedLayout); return; }
    const controller = new AbortController();
    const baselineAtStart = cache.get(teamSeasonId)?.baseline;
    setLoading(true); setVersionsError('');
    api.depthLayout(teamSeasonId, controller.signal).then(server => {
      if (controller.signal.aborted) return;
      const resolved = reconcileLayoutRead(baselineAtStart, cache.get(teamSeasonId), server);
      if (!resolved.ignored) storeLayoutEditor(cache, teamSeasonId, resolved.editor);
    }).catch(cause => { if (!controller.signal.aborted) { if (cause.status === 404) setMissing(true); else setError(cause.message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, teamSeasonId, cache, revision, supplied, suppliedLayout]);

  useEffect(() => {
    setVersions([]); setVersionsError('');
    if (!connected || !teamSeasonId || !historyOpen) return;
    const controller = new AbortController();
    api.depthVersions(teamSeasonId, controller.signal).then(rows => { if (!controller.signal.aborted) setVersions(rows); })
      .catch(cause => { if (!controller.signal.aborted) setVersionsError(cause.message); });
    return () => controller.abort();
  }, [api, connected, teamSeasonId, supplied, historyOpen, versionId, revision]);

  useEffect(() => {
    setSourceDetail(null); setSourceError(''); setSourceLoading(false);
    if (!connected || !teamSeasonId || !versionId) return;
    const controller = new AbortController(); setSourceLoading(true);
    api.depthVersion(teamSeasonId, versionId, controller.signal).then(detail => { if (!controller.signal.aborted) setSourceDetail(detail); })
      .catch(cause => { if (!controller.signal.aborted) setSourceError(cause.status === 404 ? 'Seçilen kaynak sürümü bulunamadı.' : cause.message); })
      .finally(() => { if (!controller.signal.aborted) setSourceLoading(false); });
    return () => controller.abort();
  }, [api, connected, teamSeasonId, versionId]);

  const currentEditor = !supplied || suppliedLayout ? editor?.baseline.team.teamSeasonId === teamSeasonId ? editor : null : null;
  const baseline = currentEditor?.baseline;
  const team = baseline?.team || sourceDetail?.team;
  const busy = Boolean(currentEditor?.pendingRequestId);
  const dirty = isLayoutDirty(currentEditor);
  const readOnly = Boolean(versionId);
  const editable = connected && editing && Boolean(currentEditor) && !readOnly && !loading && !suppliedLoading && !busy && !reviewSaving && !missing;
  const cards = readOnly ? sourceDetail ? historicalLayoutCards(sourceDetail.entries, versionId) : [] : currentEditor?.cards || [];
  const displayedProvider = readOnly ? sourceDetail?.source?.provider || sourceDetail?.version?.provider : baseline?.provider;
  const displayedSourceUrl = readOnly ? sourceDetail?.source?.url : baseline?.sourceUrl;
  const displayedFetchedAt = readOnly ? sourceDetail?.source?.fetchedAt : baseline?.fetchedAt;
  const sourceMode = readOnly || currentEditor?.intent === 'reset' || baseline?.mode === 'source' && !dirty;
  const playerCount = new Set(cards.map(card => card.playerId)).size;
  const reload = () => {
    api.invalidateDepthReviews?.(teamSeasonId);
    setReviewRevision(value => value + 1);
    if (supplied) onReload?.(); else setRevision(value => value + 1);
  };

  useEffect(() => {
    if (compact || !teamSeasonId || focusedTeam.current === teamSeasonId || (!team && !missing)) return;
    heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: 'start' });
    focusedTeam.current = teamSeasonId;
  }, [teamSeasonId, team, missing, compact]);

  function changeCards(next) {
    const latest = cache.get(teamSeasonId);
    if (!latest || latest.pendingRequestId) return;
    storeLayoutEditor(cache, teamSeasonId, changeLayoutCards(latest, next));
  }
  function discard() {
    const latest = cache.get(teamSeasonId);
    if (!latest || latest.pendingRequestId) return;
    storeLayoutEditor(cache, teamSeasonId, { ...createLayoutEditor(latest.serverUpdate || latest.baseline), message: 'Son kayıtlı düzen yüklendi. Yerel değişiklikler geri alındı.' });
  }
  function useSource() {
    const latest = cache.get(teamSeasonId);
    if (!latest || latest.pendingRequestId) return;
    storeLayoutEditor(cache, teamSeasonId, stageSourceLayout(latest));
  }
  async function save() {
    const submitted = cache.get(teamSeasonId);
    if (!submitted || submitted.pendingRequestId || !isLayoutDirty(submitted)) return;
    let body;
    try { body = layoutSaveRequest(submitted); }
    catch (cause) { storeLayoutEditor(cache, teamSeasonId, { ...submitted, requestError: cause.message }); return; }
    const requestId = crypto.randomUUID();
    storeLayoutEditor(cache, teamSeasonId, { ...submitted, pendingRequestId: requestId, requestError: '', message: '' });
    try {
      const result = submitted.intent === 'reset' ? await api.resetDepthLayout(teamSeasonId, body) : await api.saveDepthLayout(teamSeasonId, body);
      if (cache.get(teamSeasonId)?.pendingRequestId === requestId)
        storeLayoutEditor(cache, teamSeasonId, { ...createLayoutEditor(result), message: submitted.intent === 'reset' ? 'Kaynak düzeni kaydedildi.' : 'Manuel düzen kaydedildi.' });
      if (mounted.current && activeTeam.current === teamSeasonId) setReviewRevision(value => value + 1);
    } catch (cause) {
      const latest = cache.get(teamSeasonId);
      if (latest?.pendingRequestId !== requestId) return;
      storeLayoutEditor(cache, teamSeasonId, { ...latest, pendingRequestId: null, requestError: cause.message });
      // Keep the draft after a conflict; only an explicit user action replaces it.
      if (cause.status === 409 && mounted.current && activeTeam.current === teamSeasonId) {
        if (supplied) { onReload?.(); return; }
        try {
          const server = await api.depthLayout(teamSeasonId);
          const cached = cache.get(teamSeasonId);
          if (cached && !cached.pendingRequestId) storeLayoutEditor(cache, teamSeasonId, reconcileLayoutEditor(cached, server));
        } catch { /* Keep the original conflict and unsaved draft. */ }
      }
    }
  }

  return <section className="panel depth-layout-page" aria-labelledby="depth-detail-title">
    <div className="section-heading"><div><h2 id="depth-detail-title" tabIndex={-1} ref={heading}>{compact ? 'Depth chart' : team ? `${team.teamName} · ${season(team.seasonEndYear)}` : 'Depth chart detayı'}</h2><p className="muted small">Pozisyon ve tercih sırası{editing ? ' · aynı oyuncu birden fazla pozisyonda yer alabilir.' : ''}</p></div><div className="depth-view-actions"><button className="secondary-button" disabled={busy || reviewSaving || gesturing || !currentEditor || readOnly} aria-pressed={editing} onClick={() => setEditing(value => !value)}>{editing ? 'Görüntülemeye dön' : 'Düzenle'}</button><button className="text-button" disabled={!teamSeasonId || reviewSaving} aria-expanded={historyOpen} aria-controls="depth-source-history" onClick={() => setHistoryOpen(value => !value)}>Kaynak geçmişi</button>{!compact && <button className="secondary-button" disabled={busy || reviewSaving} onClick={() => onNavigate(paths.depthCharts, { ...depthListQuery(query), depthReviewState: query.depthReviewState, seasonEndYear: team?.seasonEndYear || query.seasonEndYear })}>Listeye dön</button>}</div></div>
    {!compact && <DepthChartWorkspaceNavigation api={api} connected={connected} year={team?.seasonEndYear || query.seasonEndYear} teamSeasonId={teamSeasonId} query={query} onNavigate={onNavigate} revision={reviewRevision} disabled={busy || reviewSaving || gesturing} />}
    {!teamSeasonId && <p className="empty">Detayını görmek için listeden bir takım seçin.</p>}
    {!connected && <p className="notice warning">Backend bağlantısı yok. Yerel taslağınız korunuyor; kaydetmek için bağlantıyı yenileyin.</p>}
    {loading && <p className="muted small" role="status">Güncel düzen kontrol ediliyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    {missing && <p className="empty">Bu takım için kayıtlı depth chart bulunamadı.</p>}
    {team && <div className="depth-layout-summary"><span className={`badge ${dirty && !readOnly ? 'warning' : 'neutral'}`}>{readOnly ? 'Kaynak sürümü · salt okunur' : busy ? 'Kaydediliyor…' : dirty ? 'Kaydedilmemiş değişiklikler' : baseline?.mode === 'manual' ? 'Kaydedilmiş manuel düzen' : 'Kaynak düzeni'}</span><span className="muted small">{cards.length} kart · {playerCount} oyuncu</span><span className="badge neutral">{depthProviderLabel(displayedProvider)}</span><span className="muted small">Kaynak çekimi · {timestamp(displayedFetchedAt)}</span>{displayedSourceUrl && <a href={displayedSourceUrl} target="_blank" rel="noreferrer">Kaynak sayfa</a>}</div>}
    {historyOpen && <div className="depth-history" id="depth-source-history"><h3>Kaynak geçmişi</h3><p className="form-help">Kaynak sürümleri salt okunur. Kayıtlı manuel düzenin korunur.</p>{versionsError && <p className="notice warning">Kaynak sürümleri yüklenemedi. {versionsError}</p>}<label className="depth-version">Görünüm<select value={versionId || ''} disabled={busy || reviewSaving || gesturing} onChange={event => onQueryChange({ versionId: event.target.value ? Number(event.target.value) : null })}><option value="">Güncel düzen</option>{versionId && !versions.some(version => version.versionId === versionId) && <option value={versionId}>Kaynak sürümü #{versionId}</option>}{versions.map(version => <option key={version.versionId} value={version.versionId}>Kaynak #{version.versionId} · {depthProviderLabel(version.provider)} · {timestamp(version.fetchedAt || version.createdAt)}</option>)}</select></label>{editing && !readOnly && <button className="secondary-button" disabled={!editable || gesturing} onClick={useSource}>Kaynak düzenini taslağa al</button>}</div>}
    {readOnly && <button className="secondary-button" onClick={() => onQueryChange({ versionId: null })}>Güncel düzene dön</button>}
    {readOnly && dirty && <p className="notice warning">Kaydedilmemiş düzeniniz korunuyor. Düzenlemeye devam etmek için Güncel düzen’i açın.</p>}
    {readOnly && <p className="form-help">{displayedProvider === 'espn' ? 'ESPN’in pozisyon başına Starter–5th tercih sırası gösterilir. Boş tercihler boş kalır.' : 'Bu görünüm saklanan kaynak sırasıdır. Günlük aktif kadro veya ilk beş anlamı yüklenmez.'}</p>}
    {!readOnly && currentEditor && editing && <>
      {currentEditor.serverUpdate && <div className="notice warning" role="alert"><p>Kaynak veya kayıtlı düzen başka bir işlemle değişti. Yerel taslağınız korunuyor; güncel durumu almadan kaydedilemez.</p><button className="small-button" disabled={busy || gesturing} onClick={discard}>Güncel kayıtlı düzeni yükle</button></div>}
      {baseline.newSourceAvailable && !currentEditor.serverUpdate && <p className="notice warning">Kaynakta daha yeni bir sürüm var. Manuel düzeniniz korunuyor. Güncel kaynak düzenini taslağa alarak başlayabilirsiniz.</p>}
      <div className="depth-layout-toolbar"><button className="primary-button" disabled={!editable || gesturing || !dirty || Boolean(currentEditor.serverUpdate)} onClick={save}>{busy ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}</button><button className="secondary-button" disabled={busy || reviewSaving || gesturing || !dirty} onClick={discard}>Değişiklikleri geri al</button><button className="text-button" disabled={!connected || loading || busy || reviewSaving || gesturing} onClick={reload}>Güncel durumu kontrol et</button></div>
      <p className="form-help">Taşıma, Kopyala ve Sil yalnız taslağı değiştirir. Kaynak düzenini yüklemek de Kaydet’e kadar kalıcı değildir.</p>
      {currentEditor.requestError && <p className="notice danger" role="alert">{currentEditor.requestError}</p>}{currentEditor.message && <p className="depth-layout-message" role="status">{currentEditor.message}</p>}
      {!cards.length && <p className="notice warning">{baseline.mode === 'manual' && !dirty ? 'Kaydedilmiş manuel düzen boş.' : dirty ? 'Taslak boş. Kaydettiğinizde boş manuel düzen saklanır.' : 'Kaynak düzeninde oyuncu kartı yok.'}</p>}
    </>}
    {sourceLoading && <p className="empty" role="status">Kaynak sürümü yükleniyor…</p>}{sourceError && <div className="notice danger" role="alert">{sourceError} <button className="small-button" onClick={() => onQueryChange({ versionId: null })}>Güncel düzeni aç</button></div>}
    {((!readOnly && currentEditor) || (readOnly && sourceDetail)) && (!editing ? <CompactDepthChart cards={cards} seasonEndYear={team?.seasonEndYear} /> : <DepthChartBoard cards={cards} seasonEndYear={team?.seasonEndYear} editable={editable} showEmptyRanks={displayedProvider === 'espn' && sourceMode} onChange={changeCards} onGestureChange={setGesturing} />)}
    {!compact && !readOnly && currentEditor && <DepthChartReviewPanel key={teamSeasonId} api={api} connected={connected} teamSeasonId={teamSeasonId} editor={currentEditor} dirty={dirty} disabled={busy || gesturing || loading || suppliedLoading} revision={revision} onChanged={() => setReviewRevision(value => value + 1)} onReload={reload} onBusyChange={setReviewSaving} />}
    {compact && team && <p><button className="secondary-button" onClick={() => onNavigate(paths.depthChartDetail, { seasonEndYear: team.seasonEndYear, teamSeasonId })}>Takım kontrol ekranını aç</button></p>}
  </section>;
}
