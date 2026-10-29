import { useEffect, useMemo, useRef, useState } from 'react';
import { date, integer, number, percent, season } from '../format.js';
import { cardHalf, cardIssueText, cardMetricLabels, dailyCardRequest, dailyJobActive, dailySelectionKey, dailyStatusLabel, dailyStatusTone, metricLabel, previewMatches } from '../playerCards.js';
import Pagination from '../components/Pagination.jsx';
import { paths, routeHref } from '../routes.js';
import useOtherCardJob from '../useOtherCardJob.js';

const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
const newKey = () => globalThis.crypto?.randomUUID?.() || `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`;
function Status({ value }) { return <span className={`badge ${dailyStatusTone(value)}`}>{dailyStatusLabel(value)}</span>; }
function ErrorNotice({ value }) { return value ? <p className="notice danger" role="alert">{value}</p> : null; }

function DailyStateDetail({ state }) {
  const [scope, setScope] = useState('H1'), [mode, setMode] = useState('perGame');
  const value = state.value;
  const columns = [[`Sabit ${value.referenceSeasonEndYear ? season(value.referenceSeasonEndYear) : 'referans'}`, state.annualReference?.summary], ['Sezon içi', value.seasonToDate], ...[5, 10, 20].map(size => [`Son ${size}`, value.windows?.[size]])];
  const metricValue = (window, key, index) => {
    const metric = cardHalf(window, scope)?.metrics?.[key];
    return number(metric?.[mode === 'weightedPerGame' && index === 0 ? 'perGame' : mode]);
  };
  return <section className="panel daily-card-state" aria-labelledby="daily-state-title">
    <div className="section-heading"><div><h2 id="daily-state-title">{state.playerName}</h2><p className="muted small">{season(value.targetSeasonEndYear)} · {date(value.asOfDateExclusive)} öncesi · <Status value={value.status} /></p></div></div>
    <p className="muted small">Bu kayıt seçilen günün maçlarını içermez. Sabit referans ile sezon içi hesaplamalar ayrı gösterilir. — eksik veya hesaplanamayan değer, 0 gerçek sıfırdır.</p>
    {value.coverage && <p className="notice warning">Sezonun bu kesiminde {integer(value.coverage.seasonGameCount)} maçın {integer(value.coverage.includedSeasonGameCount)} tanesi hesaplamaya uygun; {integer(value.coverage.excludedSeasonGameCount)} maç inceleme nedeniyle dışlandı. Oyuncunun kapsama giren {integer(value.coverage.includedPlayerGames)}, dışlanan {integer(value.coverage.excludedPlayerGames)} kadro kaydı var.</p>}
    <div className="daily-card-view-controls"><div className="scope-buttons" aria-label="Yarı seçimi">{[['H1', 'İlk yarı'], ['H2', 'İkinci yarı']].map(([key, label]) => <button key={key} className={`scope-button ${scope === key ? 'active' : ''}`} aria-pressed={scope === key} onClick={() => setScope(key)}>{label}</button>)}</div><label>İstatistik gösterimi<select value={mode} onChange={event => setMode(event.target.value)}><option value="perGame">Maç başı</option><option value="total">Toplam</option><option value="weightedPerGame">Yakın maç ağırlıklı maç başı</option></select></label></div>
    {mode === 'weightedPerGame' && <p className="form-help">Son 5/10/20 pencereleri sırasıyla 5/10/20 maç yarı ömrü kullanır. Sabit kart sütununda maç başı değer gösterilir.</p>}
    <div className="table-scroll"><table className="stats-table" aria-label="Oyuncu kartı istatistikleri"><thead><tr><th>İstatistik</th>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>
      <tr><th>Oynanan / kadro gözlemi</th>{columns.map(([label, window]) => <td key={label}>{integer(window?.gamesPlayed)} / {integer(window?.gamesObserved)}</td>)}</tr>
      {Object.entries(cardMetricLabels).map(([key, label]) => <tr key={key}><th>{label}</th>{columns.map(([name, window], index) => <td key={name} title={window ? `${integer(cardHalf(window, scope)?.metrics?.[key]?.validGames)} geçerli, ${integer(cardHalf(window, scope)?.metrics?.[key]?.missingGames)} eksik maç` : ''}>{metricValue(window, key, index)}</td>)}</tr>)}
    </tbody></table></div>
    <h3>Atış yüzdeleri</h3><p className="muted small">Dengelenmiş yüzde, aynı yarı ve atış türündeki önceki sezon yüzdesinden 20 denemelik destek alır. Ham değerler de korunur.</p>
    <div className="table-scroll"><table className="stats-table" aria-label="Ham ve dengelenmiş atış yüzdeleri"><thead><tr><th>Atış / değer</th>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{[['ft', 'FT'], ['fg2', '2P'], ['fg3', '3P']].flatMap(([key, label]) => [
      <tr key={`${key}-raw`}><th>{label} · ham</th>{columns.map(([name, window]) => <td key={name}>{percent(cardHalf(window, scope)?.shooting?.[key]?.raw?.value)}</td>)}</tr>,
      <tr key={`${key}-weighted`}><th>{label} · yakın maç ağırlıklı</th>{columns.map(([name, window]) => <td key={name}>{percent(cardHalf(window, scope)?.shooting?.[key]?.raw?.weightedValue)}</td>)}</tr>,
      <tr key={`${key}-smoothed`}><th>{label} · dengelenmiş</th>{columns.map(([name, window], index) => <td key={name}>{index === 0 ? '—' : percent(cardHalf(window, scope)?.shooting?.[key]?.smoothedValue)}</td>)}</tr>,
    ])}</tbody></table></div>
    <h3>Rol ve süre göstergeleri</h3><div className="table-scroll"><table className="stats-table" aria-label="Oyuncunun rol göstergeleri"><thead><tr><th>Gösterge</th>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{[['participation', 'Katılım oranı'], ['starterFrequency', 'İlk beş sıklığı'], ['h2TimeShare', 'İkinci yarı süre payı']].map(([key, label]) => <tr key={key}><th>{label}</th>{columns.map(([name, window]) => <td key={name}>{percent(window?.[key]?.value)}</td>)}</tr>)}</tbody></table></div>
    <p className="form-help">Son kadro gözleminden bu yana {integer(value.daysSinceLastObservation)} gün · son katılımdan bu yana {integer(value.daysSinceLastParticipation)} gün. Katılım ve ilk beş oranları kadro gözlemleri üzerinden değerlendirilir.</p>
    {value.differences?.length > 0 && <details><summary>Form ve rol pencerelerinin karşılaştırması</summary><div className="table-scroll daily-comparisons"><table className="games-table"><thead><tr><th>Karşılaştırma</th><th>Yarı</th><th>Gösterge</th><th>Kısa pencere</th><th>Uzun pencere</th><th>Fark</th><th>Veri desteği</th></tr></thead><tbody>{value.differences.filter(row => row.metricKey !== 'secondsPlayed' && (row.scope == null || row.scope === scope || row.scope === (scope === 'H1' ? 0 : 1))).map((row, index) => <tr key={index}><td>{row.shortWindow} / {row.longWindow}</td><td>{row.scope == null ? 'Genel' : row.scope === 0 || row.scope === 'H1' ? 'İlk yarı' : 'İkinci yarı'}</td><td>{metricLabel(`${row.metricKey}/${row.valueKind}`)}</td><td>{number(row.shortValue)}</td><td>{number(row.longValue)}</td><td>{number(row.difference)}</td><td>{dailyStatusLabel(row.status)}</td></tr>)}</tbody></table></div></details>}
    {value.teamStints?.length > 0 && <details><summary>Takım dönemleri · {value.teamStints.length}</summary><ul>{value.teamStints.map(row => <li key={row.sequence}>Takım #{row.franchiseId} · {date(row.firstObservedDate)} – {date(row.lastObservedDate)} · {row.gamesPlayed} oynanan / {row.gamesObserved} kadro gözlemi</li>)}</ul></details>}
    {value.issues?.length > 0 && <details><summary>Veri kapsamı ve hesaplama açıklamaları · {value.issues.length}</summary><ul>{value.issues.map((issue, index) => <li key={index}>{cardIssueText(issue)}{issue.metricKey && ` · ${metricLabel(issue.metricKey)}`}{issue.gameId && ` · Maç #${issue.gameId}`}</li>)}</ul></details>}
    <details><summary>Kayıt bilgileri</summary><p className="muted small">Günlük kayıt #{state.stateId} · veri kesiti #{state.snapshotId} · sabit kart #{state.annualCardId ?? 'yok'} · {value.profileVersion} · hesaplama: {timestamp(state.calculatedAt)} · referans: {dailyStatusLabel(value.referenceStatus)}</p></details>
  </section>;
}

export default function DailyPlayerCardsPage({ api, connected, query, onQueryChange, onNavigate }) {
  const [options, setOptions] = useState(null), [optionsError, setOptionsError] = useState('');
  const [preview, setPreview] = useState(null), [previewing, setPreviewing] = useState(false), [previewError, setPreviewError] = useState('');
  const [jobs, setJobs] = useState([]), [job, setJob] = useState(null), [jobsError, setJobsError] = useState('');
  const [batches, setBatches] = useState([]), [batchesLoading, setBatchesLoading] = useState(false), [batchError, setBatchError] = useState('');
  const [players, setPlayers] = useState(null), [playersLoading, setPlayersLoading] = useState(false), [playersError, setPlayersError] = useState('');
  const [state, setState] = useState(null), [stateError, setStateError] = useState(''), [stateLoading, setStateLoading] = useState(false);
  const [action, setAction] = useState(''), [actionError, setActionError] = useState(''), [refresh, setRefresh] = useState(0), [batchRefresh, setBatchRefresh] = useState(0);
  const previewRequest = useRef(null), mutation = useRef(false), keys = useRef(new Map()), latest = useRef(null);
  const playersHeading = useRef(null), stateHeading = useRef(null);
  latest.current = { query, onQueryChange };
  const annualJob = useOtherCardJob(api.annualCardJobs, connected, refresh);
  const selectedSeason = options?.seasons.find(row => row.seasonEndYear === Number(query.seasonEndYear));
  const selection = useMemo(() => ({ targetSeasonEndYear: Number(query.seasonEndYear), fromDate: query.fromDate, toDate: query.toDate, annualPublicationId: query.annualPublicationId }), [query.seasonEndYear, query.fromDate, query.toDate, query.annualPublicationId]);
  const selectionKey = dailySelectionKey(selection);
  const currentPreview = previewMatches(preview, selection) ? preview : null;
  const activeJob = jobs.find(dailyJobActive);
  const currentJob = job?.jobId === query.jobId ? job : null;
  const currentPlayers = players?.publicationId === query.publicationId && players.page === query.page && players.pageSize === query.pageSize ? players : null;
  const currentState = state?.stateId === query.stateId ? state : null;

  useEffect(() => { if (currentPlayers) { playersHeading.current?.focus({ preventScroll: true }); playersHeading.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [currentPlayers?.publicationId]);
  useEffect(() => { if (currentState) { stateHeading.current?.focus({ preventScroll: true }); stateHeading.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [currentState?.stateId]);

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
    const controller = new AbortController(); let timer, busy = false, hasActive = true;
    async function poll() {
      clearTimeout(timer); if (busy || controller.signal.aborted || document.hidden) return;
      busy = true;
      try {
        const rows = await api.dailyCardJobs(controller.signal);
        if (controller.signal.aborted) return;
        setJobs(rows); setJobsError(''); hasActive = rows.some(dailyJobActive);
        if (!latest.current.query.jobId && rows.length) latest.current.onQueryChange({ jobId: (rows.find(dailyJobActive) || rows[0]).jobId }, { replace: true });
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
        setJob(value); setJobsError(''); setJobs(rows => [value, ...rows.filter(row => row.jobId !== value.jobId)].sort((a, b) => b.jobId - a.jobId).slice(0, 25));
        if (dailyJobActive(value)) timer = setTimeout(poll, 1500);
        else if (!finished) { finished = true; setBatchRefresh(value => value + 1); }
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

  useEffect(() => {
    if (!connected || !query.seasonEndYear) return;
    const controller = new AbortController(); setBatchesLoading(true); setBatchError('');
    api.dailyCardBatches({ targetSeasonEndYear: query.seasonEndYear, asOfDateExclusive: query.asOfDateExclusive }, controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setBatches(rows);
    }).catch(error => { if (!controller.signal.aborted) setBatchError(error.message); }).finally(() => { if (!controller.signal.aborted) setBatchesLoading(false); });
    return () => controller.abort();
  }, [api, connected, query.seasonEndYear, query.asOfDateExclusive, refresh, batchRefresh]);

  useEffect(() => {
    if (!connected || !query.publicationId) return;
    const controller = new AbortController(); setPlayersLoading(true); setPlayersError('');
    api.dailyCardBatchPlayers(query.publicationId, query.page, query.pageSize, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.publicationId !== query.publicationId || value.page !== query.page || value.pageSize !== query.pageSize) throw new Error('Oyuncu listesi seçilen günlük kayıtla eşleşmiyor.');
      const lastPage = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (query.page > lastPage) { latest.current.onQueryChange({ page: lastPage }, { replace: true }); return; }
      setPlayers(value);
    }).catch(error => { if (!controller.signal.aborted) setPlayersError(error.message); }).finally(() => { if (!controller.signal.aborted) setPlayersLoading(false); });
    return () => controller.abort();
  }, [api, connected, query.publicationId, query.page, query.pageSize, refresh, batchRefresh]);

  useEffect(() => {
    if (!connected || !query.stateId) return;
    const controller = new AbortController(); setStateLoading(true); setStateError('');
    api.dailyCardState(query.stateId, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.stateId !== query.stateId) throw new Error('Oyuncu kartı seçilen kayıtla eşleşmiyor.');
      setState(value);
    }).catch(error => { if (!controller.signal.aborted) setStateError(error.message); }).finally(() => { if (!controller.signal.aborted) setStateLoading(false); });
    return () => controller.abort();
  }, [api, connected, query.stateId, refresh]);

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
    setBatches([]);
  }
  function showBatch(publicationId) { onQueryChange({ publicationId, stateId: null, page: 1 }); }

  if (!connected) return <p className="notice warning">Oyuncu kartlarını yönetmek için backend bağlantısını yenileyin.</p>;
  return <div className="daily-cards-page">
    <div className="section-heading"><div><h2>Oyuncu kartları · Günlük sezon içi durum</h2><p className="muted small">Tek gün veya geçmiş tarih aralığı için üretimi siz başlatın, ilerlemeyi ve kayıtları buradan inceleyin.</p></div><button className="text-button" disabled={Boolean(action)} onClick={() => setRefresh(value => value + 1)}>Ekranı yenile</button></div>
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
    <section className="panel" aria-labelledby="daily-jobs-title"><div className="section-heading"><h2 id="daily-jobs-title">Üretim çalışmaları</h2></div><ErrorNotice value={jobsError} />
      {jobs.length > 0 && <label className="run-history">Çalışma geçmişi<select value={query.jobId || ''} onChange={event => onQueryChange({ jobId: Number(event.target.value) || null })}><option value="">Çalışma seçin</option>{query.jobId && !jobs.some(row => row.jobId === query.jobId) && <option value={query.jobId}>#{query.jobId}</option>}{jobs.map(row => <option key={row.jobId} value={row.jobId}>#{row.jobId} · {season(row.targetSeasonEndYear)} · {date(row.fromDate)} – {date(row.toDate)} · {dailyStatusLabel(row.status)}</option>)}</select></label>}
      {currentJob ? <><div className="section-heading"><div><h3>Çalışma #{currentJob.jobId}</h3><p className="muted small">{season(currentJob.targetSeasonEndYear)} · sabit yayın #{currentJob.annualPublicationId}{currentJob.parentJobId && ` · yeniden denenen çalışma #${currentJob.parentJobId}`}</p></div><div className="status-actions"><Status value={currentJob.status} />{currentJob.canCancel && <button className="secondary-button" disabled={Boolean(action)} onClick={() => command('cancel')}>{action === 'cancel' ? 'Durduruluyor…' : 'Durdur'}</button>}{currentJob.canRetry && <button className="secondary-button" disabled={Boolean(action) || Boolean(activeJob) || Boolean(annualJob)} onClick={() => command('retry')}>{action === 'retry' ? 'Başlatılıyor…' : 'Tamamlanamayan günleri yeniden dene'}</button>}</div></div>
        <div className="metrics"><div><span>Toplam gün</span><strong>{integer(currentJob.totalDays)}</strong></div><div><span>Tamamlanan</span><strong>{integer(currentJob.succeededDays)}</strong></div><div><span>Tamamlanamayan</span><strong>{integer(currentJob.failedDays)}</strong></div><div><span>Bekleyen / devam eden</span><strong>{integer(Math.max(0, currentJob.totalDays - currentJob.succeededDays - currentJob.failedDays))}</strong></div></div>
        <div className="progress-track" role="progressbar" aria-label="İşlenen kart günleri" aria-valuemin={0} aria-valuemax={Math.max(1, currentJob.totalDays)} aria-valuenow={Math.min(currentJob.totalDays, currentJob.succeededDays + currentJob.failedDays)}><div style={{ width: `${currentJob.totalDays ? Math.min(100, (currentJob.succeededDays + currentJob.failedDays) / currentJob.totalDays * 100) : 0}%` }} /></div>
        <p className="form-help">Başlatma: {timestamp(currentJob.startedAt || currentJob.createdAt)} · Bitiş: {timestamp(currentJob.completedAt)}. Durdurmak tamamlanmış günlük kayıtları silmez. Yeniden deneme, tamamlanamayan günler için yeni çalışma açar.</p>
        {currentJob.days?.length > 0 && <div className="table-scroll daily-job-days"><table className="games-table"><thead><tr><th>Kesim günü</th><th>Durum</th><th>Maç / dışlanan</th><th>Başarılı / hatalı oyuncu</th><th>Açıklama</th><th>Sonuç</th></tr></thead><tbody>{currentJob.days.map(row => <tr key={row.asOfDateExclusive}><td>{date(row.asOfDateExclusive)}</td><td><Status value={row.status} /></td><td>{integer(row.gameCount)} / {integer(row.excludedGameCount)}</td><td>{integer(row.succeededPlayers)} / {integer(row.failedPlayers)}</td><td className="game-error">{row.message || row.errorCode || '—'}</td><td>{row.publicationId && <button className="small-button" onClick={() => { const target = options?.seasons.find(item => item.seasonEndYear === currentJob.targetSeasonEndYear); onQueryChange({ ...(String(currentJob.targetSeasonEndYear) !== query.seasonEndYear ? { seasonEndYear: String(currentJob.targetSeasonEndYear), fromDate: target?.defaultFromDate || '', toDate: target?.defaultFromDate || '', annualPublicationId: target?.referencePublications[0]?.publicationId ?? null, asOfDateExclusive: '' } : {}), publicationId: row.publicationId, stateId: null, page: 1 }); }}>Oyuncuları göster</button>}</td></tr>)}</tbody></table></div>}
      </> : <p className="empty">{query.jobId ? 'Çalışma yükleniyor…' : 'Henüz günlük kart üretimi başlatılmamış.'}</p>}
    </section>
    <section className="panel" aria-labelledby="daily-batches-title"><div className="section-heading"><div><h2 id="daily-batches-title">Kaydedilmiş günlük sonuçlar</h2><p className="muted small">{query.seasonEndYear ? season(query.seasonEndYear) : 'Sezon seçin'} · en son 50 yayın. Eski bir güne ulaşmak için kesim gününü seçin.</p></div><label className="field">Kesim günü filtresi<input type="date" value={query.asOfDateExclusive} onChange={event => onQueryChange({ asOfDateExclusive: event.target.value })} /></label></div><ErrorNotice value={batchError} />
      {batchesLoading ? <p className="empty" role="status">Günlük yayınlar yükleniyor…</p> : batches.length ? <div className="table-scroll"><table className="games-table"><thead><tr><th>Kesim günü</th><th>Yayın</th><th>Oyuncu</th><th>Dışlanan maç</th><th>Sürüm</th><th></th></tr></thead><tbody>{batches.map(row => <tr key={row.publicationId} className={query.publicationId === row.publicationId ? 'selected-row' : ''}><td>{date(row.asOfDateExclusive)}</td><td>#{row.publicationId}{row.isExactHead && <small className="muted"> · günün etkin yayını</small>}</td><td>{integer(row.playerCount)}</td><td>{integer(row.excludedGameCount)}</td><td>{row.profileVersion}</td><td><button className="small-button" onClick={() => showBatch(row.publicationId)}>Oyuncuları göster</button></td></tr>)}</tbody></table></div> : <p className="empty">Bu seçimde yayımlanmış günlük kayıt yok. Üretim kendiliğinden başlamaz.</p>}
    </section>
    {query.publicationId && <section className="panel" aria-labelledby="daily-players-title"><div className="section-heading"><div><h2 id="daily-players-title" tabIndex={-1} ref={playersHeading}>Günlük yayının oyuncuları · #{query.publicationId}</h2>{currentPlayers && <p className="muted small">{season(currentPlayers.targetSeasonEndYear)} · {date(currentPlayers.asOfDateExclusive)} öncesi · sabit referans yayını #{currentPlayers.annualPublicationId ?? 'yok'}</p>}</div></div><ErrorNotice value={playersError} />{playersLoading && <p className="muted small" role="status">Oyuncular yükleniyor…</p>}
      {currentPlayers && <><div className="table-scroll"><table className="games-table"><thead><tr><th>Oyuncu</th><th>Durum</th><th>Önceki sezon</th><th>Oynanan / gözlenen</th><th>Açıklama</th><th></th></tr></thead><tbody>{currentPlayers.items.map(row => <tr key={row.dailyStateId} className={query.stateId === row.dailyStateId ? 'selected-row' : ''}><td>{row.name}</td><td><Status value={row.status} /></td><td>{dailyStatusLabel(row.referenceStatus)}</td><td>{integer(row.gamesPlayed)} / {integer(row.gamesObserved)}</td><td>{integer(row.issueCount)}</td><td><button className="small-button" onClick={() => onQueryChange({ stateId: row.dailyStateId })}>Kartı incele</button></td></tr>)}</tbody></table></div><Pagination data={currentPlayers} loading={playersLoading} onPage={page => onQueryChange({ page, stateId: null })} onPageSize={pageSize => onQueryChange({ pageSize, page: 1, stateId: null })} /></>}
    </section>}
    <ErrorNotice value={stateError} />{stateLoading && <p className="empty" role="status">Oyuncunun günlük kartı yükleniyor…</p>}{currentState && <div ref={stateHeading} tabIndex={-1}><DailyStateDetail key={currentState.stateId} state={currentState} /></div>}
  </div>;
}
