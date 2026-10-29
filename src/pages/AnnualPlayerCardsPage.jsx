import { useEffect, useRef, useState } from 'react';
import { date, integer, number, percent, season } from '../format.js';
import { annualCardRequest, annualPreviewMatches, cardHalf, cardIssueText, cardMetricLabels, dailyJobActive, dailyStatusLabel, dailyStatusTone, metricLabel } from '../playerCards.js';
import { paths } from '../routes.js';
import useOtherCardJob from '../useOtherCardJob.js';
import Pagination from '../components/Pagination.jsx';

const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
const newKey = () => globalThis.crypto?.randomUUID?.() || `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`;
function Status({ value }) { return <span className={`badge ${dailyStatusTone(value)}`}>{dailyStatusLabel(value)}</span>; }
function ErrorNotice({ value }) { return value ? <p className="notice danger" role="alert">{value}</p> : null; }

function AnnualCardDetail({ card }) {
  const [scope, setScope] = useState('H1');
  const value = card.value, summary = value.summary, half = cardHalf(summary, scope);
  return <section className="panel daily-card-state annual-card-detail" aria-labelledby="annual-card-title">
    <div className="section-heading"><div><h2 id="annual-card-title">{card.playerName}</h2><p className="muted small">{season(value.seasonEndYear)} · sabit sezon kartı · <Status value={value.status} /></p></div></div>
    <p className="muted small">Yalnız bu tamamlanmış sezonun normal sezon verilerini içerir. Önceki sezon kartı veya günlük veri gerekmez. Yeni sezondaki form ve rol değişiklikleri günlük akışta ayrı hesaplanır.</p>
    {value.coverage && <p className={`notice ${value.coverage.excludedSeasonGameCount ? 'warning' : 'daily-preview-ready'}`}>Sezon kapsamı: {integer(value.coverage.seasonGameCount)} maç · {integer(value.coverage.includedSeasonGameCount)} dahil · {integer(value.coverage.excludedSeasonGameCount)} inceleme nedeniyle dışlanan. Oyuncunun {integer(value.coverage.includedPlayerGames)} dahil, {integer(value.coverage.excludedPlayerGames)} dışlanan kadro gözlemi var.</p>}
    <div className="scope-buttons" aria-label="Sabit kart yarı seçimi">{[['H1', 'İlk yarı'], ['H2', 'İkinci yarı']].map(([key, label]) => <button key={key} className={`scope-button ${scope === key ? 'active' : ''}`} aria-pressed={scope === key} onClick={() => setScope(key)}>{label}</button>)}</div>
    <p className="muted small">{integer(summary.gamesPlayed)} oynanan maç / {integer(summary.gamesObserved)} kadro gözlemi. Geçerli ve eksik maç sayıları her istatistik için ayrıdır. — eksik veya hesaplanamayan değer, 0 gerçek sıfırdır.</p>
    <div className="table-scroll"><table className="stats-table" aria-label="Sabit sezon kartı istatistikleri"><thead><tr><th>İstatistik</th><th>Toplam</th><th>Maç başı</th><th>Geçerli / eksik maç</th></tr></thead><tbody>{Object.entries(cardMetricLabels).map(([key, label]) => <tr key={key}><th>{label}</th><td>{number(half?.metrics?.[key]?.total)}</td><td>{number(half?.metrics?.[key]?.perGame)}</td><td>{integer(half?.metrics?.[key]?.validGames)} / {integer(half?.metrics?.[key]?.missingGames)}</td></tr>)}</tbody></table></div>
    <h3>Atış yüzdeleri</h3><p className="muted small">Sezonun toplam isabet / toplam deneme oranıdır. Sabit kart yüzdesi sonraki sezonun günlük isabet dengelemesine referans olur.</p>
    <div className="table-scroll"><table className="stats-table" aria-label="Sabit sezon atış yüzdeleri"><thead><tr><th>Atış</th><th>İsabet / deneme</th><th>Yüzde</th><th>Geçerli / eksik maç</th></tr></thead><tbody>{[['ft', 'FT'], ['fg2', '2P'], ['fg3', '3P']].map(([key, label]) => { const raw = half?.shooting?.[key]?.raw; return <tr key={key}><th>{label}</th><td>{number(raw?.numerator)} / {number(raw?.denominator)}</td><td>{percent(raw?.value)}</td><td>{integer(raw?.validGames)} / {integer(raw?.missingGames)}</td></tr>; })}</tbody></table></div>
    <h3>Rol ve atış dağılımı</h3><div className="table-scroll"><table className="stats-table" aria-label="Sabit sezon rol ve atış oranları"><thead><tr><th>Gösterge</th><th>Değer</th></tr></thead><tbody>
      {['participation', 'starterFrequency', 'h2TimeShare'].map(key => <tr key={key}><th>{metricLabel(key)}</th><td>{percent(summary[key]?.value)}</td></tr>)}
      {Object.entries(half?.ratios || {}).map(([key, ratio]) => <tr key={key}><th>{metricLabel(key)}</th><td>{key === 'astTov' ? number(ratio.value) : percent(ratio.value)}</td></tr>)}
    </tbody></table></div>
    {value.teamStints?.length > 0 && <details><summary>Takım dönemleri · {value.teamStints.length}</summary><ul>{value.teamStints.map(row => <li key={row.sequence}>Takım #{row.franchiseId} · {date(row.firstObservedDate)} – {date(row.lastObservedDate)} · {integer(row.gamesPlayed)} oynanan / {integer(row.gamesObserved)} kadro gözlemi</li>)}</ul></details>}
    {value.issues?.length > 0 && <details><summary>Veri kapsamı ve hesaplama açıklamaları · {value.issues.length}</summary><ul>{value.issues.map((issue, index) => <li key={index}>{cardIssueText(issue)}{issue.metricKey && ` · ${metricLabel(issue.metricKey)}`}{issue.gameId && ` · Maç #${issue.gameId}`}</li>)}</ul></details>}
    <details><summary>Kayıt bilgileri</summary><p className="muted small">Sabit kart #{card.cardId} · veri kesiti #{card.snapshotId} · {value.profileVersion} · hesaplama: {timestamp(card.calculatedAt)} · sezon kapanışı: {value.isSeasonClosed ? 'doğrulandı' : 'doğrulanmadı'}. Eski kart sürümü değişmez; yeniden üretim yeni kaynak varsa yeni bir sürüm oluşturabilir.</p></details>
  </section>;
}

export default function AnnualPlayerCardsPage({ api, connected, query, onQueryChange, onNavigate }) {
  const [options, setOptions] = useState(null), [optionsError, setOptionsError] = useState('');
  const [preview, setPreview] = useState(null), [previewing, setPreviewing] = useState(false), [previewError, setPreviewError] = useState('');
  const [jobs, setJobs] = useState([]), [job, setJob] = useState(null), [jobsError, setJobsError] = useState('');
  const [batches, setBatches] = useState([]), [batchesLoading, setBatchesLoading] = useState(false), [batchError, setBatchError] = useState('');
  const [players, setPlayers] = useState(null), [playersLoading, setPlayersLoading] = useState(false), [playersError, setPlayersError] = useState('');
  const [card, setCard] = useState(null), [cardLoading, setCardLoading] = useState(false), [cardError, setCardError] = useState('');
  const [action, setAction] = useState(''), [actionError, setActionError] = useState(''), [refresh, setRefresh] = useState(0), [resultRefresh, setResultRefresh] = useState(0);
  const latest = useRef(null), previewRequest = useRef(null), mutation = useRef(false), keys = useRef(new Map());
  const playersHeading = useRef(null), cardHeading = useRef(null);
  latest.current = { query, onQueryChange };
  const dailyJob = useOtherCardJob(api.dailyCardJobs, connected, refresh);
  const selectedSeason = options?.seasons.find(row => row.seasonEndYear === Number(query.seasonEndYear));
  const currentPreview = annualPreviewMatches(preview, query.seasonEndYear) ? preview : null;
  const activeJob = jobs.find(dailyJobActive);
  const currentJob = job?.jobId === query.jobId ? job : null;
  const currentPlayers = players?.publicationId === query.publicationId && players.page === query.page && players.pageSize === query.pageSize ? players : null;
  const currentCard = card?.cardId === query.cardId ? card : null;

  useEffect(() => { if (currentPlayers) { playersHeading.current?.focus({ preventScroll: true }); playersHeading.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [currentPlayers?.publicationId]);
  useEffect(() => { if (currentCard) { cardHeading.current?.focus({ preventScroll: true }); cardHeading.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [currentCard?.cardId]);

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
    const controller = new AbortController(); let timer, busy = false, hasActive = true;
    async function poll() {
      clearTimeout(timer); if (busy || document.hidden || controller.signal.aborted) return;
      busy = true;
      try {
        const rows = await api.annualCardJobs(controller.signal);
        if (controller.signal.aborted) return;
        setJobs(rows); setJobsError(''); hasActive = rows.some(dailyJobActive);
        if (!latest.current.query.jobId && rows.length) latest.current.onQueryChange({ jobId: (rows.find(dailyJobActive) || rows[0]).jobId }, { replace: true });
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
        else if (!finished) { finished = true; setResultRefresh(revision => revision + 1); }
      } catch (error) { if (!controller.signal.aborted) { setJobsError(error.message); if (error.status !== 404) timer = setTimeout(poll, 5000); } }
      finally { busy = false; }
    }
    const visible = () => { if (!document.hidden && !finished) void poll(); else if (document.hidden) clearTimeout(timer); };
    void poll(); document.addEventListener('visibilitychange', visible);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [api, connected, query.jobId, refresh]);

  useEffect(() => { previewRequest.current?.abort(); setPreviewing(false); setPreviewError(''); return () => previewRequest.current?.abort(); }, [query.seasonEndYear, connected]);

  useEffect(() => {
    if (!connected || !query.seasonEndYear) return;
    const controller = new AbortController(); setBatchesLoading(true); setBatchError('');
    api.annualCardBatches(query.seasonEndYear, controller.signal).then(value => { if (!controller.signal.aborted) setBatches(value); })
      .catch(error => { if (!controller.signal.aborted) setBatchError(error.message); }).finally(() => { if (!controller.signal.aborted) setBatchesLoading(false); });
    return () => controller.abort();
  }, [api, connected, query.seasonEndYear, refresh, resultRefresh]);

  useEffect(() => {
    if (!connected || !query.publicationId) return;
    const controller = new AbortController(); setPlayersLoading(true); setPlayersError('');
    api.annualCardBatchPlayers(query.publicationId, query.page, query.pageSize, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.publicationId !== query.publicationId || value.page !== query.page || value.pageSize !== query.pageSize) throw new Error('Oyuncu listesi seçilen sabit kart yayınıyla eşleşmiyor.');
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (query.page > last) { latest.current.onQueryChange({ page: last }, { replace: true }); return; }
      setPlayers(value);
    }).catch(error => { if (!controller.signal.aborted) setPlayersError(error.message); }).finally(() => { if (!controller.signal.aborted) setPlayersLoading(false); });
    return () => controller.abort();
  }, [api, connected, query.publicationId, query.page, query.pageSize, refresh, resultRefresh]);

  useEffect(() => {
    if (!connected || !query.cardId) return;
    const controller = new AbortController(); setCardLoading(true); setCardError('');
    api.annualCard(query.cardId, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.cardId !== query.cardId) throw new Error('Sabit kart yanıtı seçilen oyuncu kaydıyla eşleşmiyor.');
      setCard(value);
    }).catch(error => { if (!controller.signal.aborted) setCardError(error.message); }).finally(() => { if (!controller.signal.aborted) setCardLoading(false); });
    return () => controller.abort();
  }, [api, connected, query.cardId, refresh]);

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
  function showPublication(publicationId, year = Number(query.seasonEndYear)) { onQueryChange({ seasonEndYear: String(year), publicationId, cardId: null, page: 1 }); }

  if (!connected) return <p className="notice warning">Sabit sezon kartlarını yönetmek için backend bağlantısını yenileyin.</p>;
  const processed = currentJob ? currentJob.succeededPlayers + currentJob.failedPlayers : 0;
  return <div className="daily-cards-page annual-cards-page">
    <div className="section-heading"><div><h2>Sabit sezon kartları</h2><p className="muted small">Önce tamamlanmış sezonun referans kartlarını hazırlayın. Bu işlem önceki sezon kartı istemez.</p></div><button className="text-button" disabled={Boolean(action)} onClick={() => setRefresh(revision => revision + 1)}>Ekranı yenile</button></div>
    <ErrorNotice value={optionsError} /><ErrorNotice value={actionError} />
    <section className="panel" aria-labelledby="annual-form-title"><h2 id="annual-form-title">Sabit kartları hazırla</h2><p className="muted small">Yalnız seçtiğiniz sezonun tamamlanmış normal sezon maçları kullanılır. İnceleme bekleyen maçlar hesap ve paydalardan dışlanır. Günlük form pencereleri bu işleme dahil değildir.</p>
      {!options && !optionsError && <p className="empty" role="status">Sezonlar ve mevcut kart yayınları yükleniyor…</p>}
      {options && <form onSubmit={checkPreview}><fieldset disabled={Boolean(action)}><div className="annual-card-season-selection"><label className="field">Kartların sezonu<select aria-label="Kartların sezonu" value={query.seasonEndYear} onChange={event => { onQueryChange({ seasonEndYear: event.target.value, publicationId: null, cardId: null, page: 1 }); setBatches([]); }}><option value="">Sezon seçin</option>{query.seasonEndYear && !selectedSeason && <option value={query.seasonEndYear}>{season(query.seasonEndYear)} · arşivde yok</option>}{options.seasons.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{row.label || season(row.seasonEndYear)}{row.isPastSeason ? '' : ' · henüz tamamlanmadı'}</option>)}</select></label>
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
    <section className="panel" aria-labelledby="annual-jobs-title"><h2 id="annual-jobs-title">Sabit kart üretim çalışmaları</h2><ErrorNotice value={jobsError} />
      {jobs.length > 0 && <label className="run-history">Çalışma geçmişi<select value={query.jobId || ''} onChange={event => onQueryChange({ jobId: Number(event.target.value) || null })}><option value="">Çalışma seçin</option>{query.jobId && !jobs.some(row => row.jobId === query.jobId) && <option value={query.jobId}>#{query.jobId}</option>}{jobs.map(row => <option key={row.jobId} value={row.jobId}>#{row.jobId} · {season(row.seasonEndYear)} · {dailyStatusLabel(row.status)} · {timestamp(row.createdAt)}</option>)}</select></label>}
      {currentJob ? <><div className="section-heading"><div><h3>Çalışma #{currentJob.jobId} · {season(currentJob.seasonEndYear)}</h3>{currentJob.parentJobId && <p className="muted small">Yeniden denenen çalışma #{currentJob.parentJobId}</p>}</div><div className="status-actions"><Status value={currentJob.status} />{currentJob.canCancel && <button className="secondary-button" disabled={Boolean(action)} onClick={() => command('cancel')}>{action === 'cancel' ? 'Durduruluyor…' : 'Durdur'}</button>}{currentJob.canRetry && <button className="secondary-button" disabled={Boolean(action) || Boolean(activeJob) || Boolean(dailyJob)} onClick={() => command('retry')}>{action === 'retry' ? 'Başlatılıyor…' : 'Tamamlanamayan üretimi yeniden dene'}</button>}</div></div>
        <div className="metrics"><div><span>Hedef oyuncu</span><strong>{integer(currentJob.playerCount)}</strong></div><div><span>Başarılı</span><strong>{integer(currentJob.succeededPlayers)}</strong></div><div><span>Hatalı</span><strong>{integer(currentJob.failedPlayers)}</strong></div><div><span>Dışlanan maç</span><strong>{integer(currentJob.excludedGameCount)}</strong></div></div>
        <div className={`progress-track ${currentJob.playerCount == null ? 'indeterminate' : ''}`} role="progressbar" aria-label="Hesaplanan sabit oyuncu kartları" aria-valuemin={0} aria-valuemax={currentJob.playerCount == null ? undefined : Math.max(1, currentJob.playerCount)} aria-valuenow={currentJob.playerCount == null ? undefined : Math.min(processed, Math.max(1, currentJob.playerCount))}><div style={{ width: currentJob.playerCount == null ? '35%' : `${currentJob.playerCount ? Math.min(100, processed / currentJob.playerCount * 100) : 0}%` }} /></div>
        <p className="form-help">{integer(currentJob.gameCount)} maç · kaynak hazırlığı: {dailyStatusLabel(currentJob.readinessStatus)} · Başlangıç: {timestamp(currentJob.startedAt || currentJob.createdAt)} · Bitiş: {timestamp(currentJob.completedAt)}. Durdurmak önceki yayınları silmez; yeniden deneme hazır girdileri ve başarılı hesapları korur.</p>
        {currentJob.message && <p className={`notice ${['failed', 'partial', 'interrupted'].includes(currentJob.status) ? 'warning' : 'daily-preview-ready'}`}>{currentJob.message}</p>}
        {currentJob.errorCode && <details><summary>Çalışma hata kodu</summary><p>{currentJob.errorCode}</p></details>}
        {currentJob.publicationId && <div className="form-actions"><button className="secondary-button" onClick={() => showPublication(currentJob.publicationId, currentJob.seasonEndYear)}>Yayımlanan oyuncuları göster</button><button className="text-button" onClick={() => onNavigate(paths.dailyCards, { seasonEndYear: String(currentJob.seasonEndYear + 1), annualPublicationId: currentJob.publicationId })}>Bu kartlarla sonraki sezonun günlük verilerine geç</button></div>}
      </> : <p className="empty">{query.jobId ? jobsError ? 'Seçilen çalışma yüklenemedi.' : 'Çalışma yükleniyor…' : 'Henüz UI üzerinden sabit kart üretimi başlatılmamış.'}</p>}
    </section>
    <section className="panel" aria-labelledby="annual-batches-title"><div className="section-heading"><div><h2 id="annual-batches-title">Sabit sezon kartı yayınları</h2><p className="muted small">{query.seasonEndYear ? season(query.seasonEndYear) : 'Sezon seçin'} · son 50 yayın. Önceden hazırlanmış kartlar yeni üretim başlatmadan incelenebilir.</p></div></div><ErrorNotice value={batchError} />
      {batchesLoading ? <p className="empty" role="status">Sabit kart yayınları yükleniyor…</p> : batches.length ? <div className="table-scroll"><table className="games-table"><thead><tr><th>Yayın</th><th>Oyuncu</th><th>Dışlanan maç</th><th>Sürüm</th><th>Yayın zamanı</th><th></th></tr></thead><tbody>{batches.map(row => <tr key={row.publicationId} className={query.publicationId === row.publicationId ? 'selected-row' : ''}><td>#{row.publicationId}{row.isExactHead && <small className="muted"> · etkin sezon yayını</small>}</td><td>{integer(row.playerCount)}</td><td>{integer(row.excludedGameCount)}</td><td>{row.profileVersion}</td><td>{timestamp(row.publishedAt)}</td><td><button className="small-button" onClick={() => showPublication(row.publicationId, row.seasonEndYear)}>Oyuncuları göster</button></td></tr>)}</tbody></table></div> : <p className="empty">Bu sezon için yayımlanmış sabit kart yok. Kapsamı kontrol edip üretimi kendiniz başlatabilirsiniz.</p>}
    </section>
    {query.publicationId && <section className="panel" aria-labelledby="annual-players-title"><div className="section-heading"><div><h2 id="annual-players-title" ref={playersHeading} tabIndex={-1}>Sabit kart yayınının oyuncuları · #{query.publicationId}</h2>{currentPlayers && <p className="muted small">{season(currentPlayers.seasonEndYear)} · bu yayına sabitlenmiş kart sürümleri</p>}</div></div><ErrorNotice value={playersError} />{playersLoading && <p className="muted small" role="status">Oyuncular yükleniyor…</p>}
      {currentPlayers && <><div className="table-scroll"><table className="games-table"><thead><tr><th>Oyuncu</th><th>Durum</th><th>Oynanan / gözlenen maç</th><th>Açıklama sayısı</th><th></th></tr></thead><tbody>{currentPlayers.items.map(row => <tr key={row.annualCardId} className={query.cardId === row.annualCardId ? 'selected-row' : ''}><td>{row.name}</td><td><Status value={row.status} /></td><td>{integer(row.gamesPlayed)} / {integer(row.gamesObserved)}</td><td>{integer(row.issueCount)}</td><td><button className="small-button" onClick={() => onQueryChange({ cardId: row.annualCardId })}>Sabit kartı incele</button></td></tr>)}</tbody></table></div><Pagination data={currentPlayers} loading={playersLoading} onPage={page => onQueryChange({ page, cardId: null })} onPageSize={pageSize => onQueryChange({ pageSize, page: 1, cardId: null })} /></>}
    </section>}
    <ErrorNotice value={cardError} />{cardLoading && <p className="empty" role="status">Sabit oyuncu kartı yükleniyor…</p>}{currentCard && <div ref={cardHeading} tabIndex={-1}><AnnualCardDetail key={currentCard.cardId} card={currentCard} /></div>}
  </div>;
}
