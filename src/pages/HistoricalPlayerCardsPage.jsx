import { useEffect, useRef, useState } from 'react';
import { date, integer, season } from '../format.js';
import { historicalCardSelection, historicalPreviewMatches, historicalPreviewRange, historicalSeasonBounds,
  historicalSelectionKey, historicalSourceStatus } from '../historicalCards.js';
import { paths } from '../routes.js';
import Pagination from '../components/Pagination.jsx';
import HistoricalProductionPanel from '../components/HistoricalProductionPanel.jsx';
import HistoricalDatasetInspector from '../components/HistoricalDatasetInspector.jsx';
import '../historicalCards.css';

const referencePageSize = 25;
const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
const ErrorNotice = ({ message }) => message ? <p className="notice danger" role="alert">{message}</p> : null;

function HistoricalCardArchive({ api, connected, query, onQueryChange, onNavigate }) {
  const [options, setOptions] = useState(null), [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); setError('');
    api.playerCardArchiveOptions(controller.signal).then(value => { if (!controller.signal.aborted) setOptions(value); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [api, connected, refresh]);
  const refreshArchive = () => { api.invalidatePlayerCardArchive?.(); setRefresh(value => value + 1); };
  return <div className="historical-cards-page">
    <div className="section-heading"><div><h2>Tarihsel oyuncu kartları</h2><p className="muted small">Yayımlanmış veri setinden maç gününü ve oyuncuyu seçerek kayıtlı kartı incele.</p></div><button className="secondary-button" onClick={() => onNavigate(paths.historicalCards, { seasonEndYear: query.seasonEndYear })}>Kart üretimine git</button></div>
    <section className="panel"><label className="field historical-season-label">Arşiv sezonu<select value={query.seasonEndYear || ''} disabled={!connected || !options} onChange={event => onQueryChange({ seasonEndYear: event.target.value, datasetId: null, expectedManifestHash: '', datasetPage: 1, asOfDateExclusive: '', dayPage: 1, playerId: null, playerFilterId: null, playerPage: 1 })}><option value="">Tüm sezonlar</option>{options?.seasons.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{row.label || season(row.seasonEndYear)}</option>)}</select></label><ErrorNotice message={error} /></section>
    <HistoricalDatasetInspector api={api} connected={connected} query={query} onQueryChange={onQueryChange} onNavigate={onNavigate} publishedOnly progressive refreshKey={refresh} onRefresh={refreshArchive} />
  </div>;
}

export default function HistoricalPlayerCardsPage(props) {
  return props.mode === 'browse' ? <HistoricalCardArchive {...props} /> : <HistoricalCardManagement {...props} />;
}

function HistoricalCardManagement({ api, connected, query, onQueryChange, onNavigate }) {
  const [catalogue, setCatalogue] = useState(null), [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState(''), [refresh, setRefresh] = useState(0);
  const [referenceState, setReferenceState] = useState(null), [referenceLoading, setReferenceLoading] = useState(false);
  const [referenceError, setReferenceError] = useState(null), [referenceCache, setReferenceCache] = useState({});
  const [previewState, setPreviewState] = useState(null), [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const requests = useRef({ catalogue: null, references: null, preview: null });
  const generations = useRef({ catalogue: 0, references: 0, preview: 0 });
  const latest = useRef(null), previewHeading = useRef(null);
  const scopeKey = historicalSelectionKey(query);
  const selectedYear = Number(query.seasonEndYear);
  const currentCatalogue = catalogue?.refresh === refresh ? catalogue.value : null;
  const seasons = catalogue?.value.seasons || [];
  const selectedSeason = seasons.find(row => row.seasonEndYear === selectedYear);
  const referenceKey = `${query.seasonEndYear}:${query.referencePage}:${refresh}`;
  const references = connected && referenceState?.key === referenceKey ? referenceState.value : null;
  const selectedReference = referenceCache[`${query.seasonEndYear}:${query.referencePublicationId}`];
  let selection = null, validation = '';
  try { selection = historicalCardSelection(query, currentCatalogue); } catch (error) { validation = error.message; }
  const preview = connected && currentCatalogue && previewState?.refresh === refresh
    && previewState.key === scopeKey && historicalPreviewMatches(previewState.value, selection) ? previewState.value : null;
  const currentPreviewError = previewError?.key === scopeKey && previewError.refresh === refresh ? previewError.message : '';
  const currentReferenceError = referenceError?.key === referenceKey ? referenceError.message : '';
  latest.current = { query, connected, scopeKey, referenceKey, refresh, onQueryChange };

  function invalidatePreview() {
    requests.current.preview?.abort(); generations.current.preview++;
    setPreviewState(null); setPreviewLoading(false); setPreviewError(null);
  }

  function changeSelection(patch) {
    invalidatePreview();
    onQueryChange({ ...patch, page: 1 });
  }

  function refreshOptions() {
    invalidatePreview();
    requests.current.catalogue?.abort(); requests.current.references?.abort();
    generations.current.catalogue++; generations.current.references++;
    setRefresh(value => value + 1);
  }

  useEffect(() => {
    if (!connected) { setCatalogueLoading(false); return; }
    const controller = new AbortController(), generation = ++generations.current.catalogue;
    requests.current.catalogue = controller; setCatalogueLoading(true); setCatalogueError('');
    api.historicalCardOptions({}, controller.signal).then(value => {
      if (controller.signal.aborted || generation !== generations.current.catalogue) return;
      if (!Array.isArray(value?.seasons) || value.selectedSeasonEndYear != null || value.references != null)
        throw new Error('Sezon seçenekleri beklenen kapsamla eşleşmiyor. Seçenekleri yenileyin.');
      setCatalogue({ refresh, value });
      const current = latest.current.query;
      if (!current.seasonEndYear && !current.referencePublicationId && !current.fromDate && !current.toDate) {
        const initial = value.seasons.find(row => row.isPastSeason);
        if (initial) {
          const { fromDate, toDate } = historicalSeasonBounds(initial.seasonEndYear);
          latest.current.onQueryChange({ seasonEndYear: String(initial.seasonEndYear), referencePublicationId: null,
            fromDate, toDate, referencePage: 1, page: 1 }, { replace: true });
        }
      }
    }).catch(error => {
      if (!controller.signal.aborted && generation === generations.current.catalogue) setCatalogueError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted && generation === generations.current.catalogue) setCatalogueLoading(false);
    });
    return () => controller.abort();
  }, [api, connected, refresh]);

  useEffect(() => {
    if (!connected || !currentCatalogue || !selectedSeason?.isPastSeason) { setReferenceLoading(false); return; }
    const controller = new AbortController(), generation = ++generations.current.references;
    requests.current.references = controller; setReferenceLoading(true); setReferenceError(null);
    api.historicalCardOptions({ seasonEndYear: selectedYear, page: query.referencePage, pageSize: referencePageSize }, controller.signal).then(value => {
      if (controller.signal.aborted || generation !== generations.current.references || latest.current.referenceKey !== referenceKey) return;
      const page = value?.references;
      if (value?.selectedSeasonEndYear !== selectedYear || !page || page.page !== query.referencePage || page.pageSize !== referencePageSize
        || !Number.isSafeInteger(page.total) || page.total < 0 || !Array.isArray(page.items)
        || page.items.some(row => row.seasonEndYear !== selectedYear - 1 || !Number.isSafeInteger(row.publicationId) || row.publicationId < 1))
        throw new Error('Sabit yayın seçenekleri seçilen sezon veya sayfayla eşleşmiyor. Seçenekleri yenileyin.');
      const lastPage = Math.max(1, Math.ceil(page.total / page.pageSize));
      if (query.referencePage > lastPage) {
        latest.current.onQueryChange({ referencePage: lastPage }, { replace: true }); return;
      }
      setReferenceState({ key: referenceKey, value: page });
      setReferenceCache(cache => ({ ...cache, ...Object.fromEntries(page.items.map(row => [`${selectedYear}:${row.publicationId}`, row])) }));
    }).catch(error => {
      if (!controller.signal.aborted && generation === generations.current.references && latest.current.referenceKey === referenceKey)
        setReferenceError({ key: referenceKey, message: error.message });
    }).finally(() => {
      if (!controller.signal.aborted && generation === generations.current.references && latest.current.referenceKey === referenceKey)
        setReferenceLoading(false);
    });
    return () => controller.abort();
  }, [api, connected, currentCatalogue, selectedYear, selectedSeason?.isPastSeason, query.referencePage, referenceKey]);

  useEffect(() => {
    invalidatePreview();
    return () => { requests.current.preview?.abort(); generations.current.preview++; };
  }, [scopeKey, connected]);

  useEffect(() => {
    if (preview) {
      previewHeading.current?.focus({ preventScroll: true });
      previewHeading.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }, [preview]);

  useEffect(() => {
    if (!preview) return;
    const total = Array.isArray(preview.coverage?.days) ? preview.coverage.days.length : 0;
    const lastPage = Math.max(1, Math.ceil(total / query.pageSize));
    if (query.page > lastPage) onQueryChange({ page: lastPage }, { replace: true });
  }, [preview, query.page, query.pageSize, onQueryChange]);

  async function checkScope(event) {
    event.preventDefault();
    let request;
    try { request = historicalCardSelection(query, currentCatalogue); }
    catch (error) { setPreviewError({ key: scopeKey, refresh, message: error.message }); return; }
    if (!connected || catalogueLoading || !currentCatalogue) return;
    requests.current.preview?.abort();
    const controller = new AbortController(), generation = ++generations.current.preview;
    requests.current.preview = controller; setPreviewState(null); setPreviewError(null); setPreviewLoading(true);
    try {
      const value = await api.previewHistoricalCards(request, controller.signal);
      if (controller.signal.aborted || generation !== generations.current.preview || latest.current.scopeKey !== scopeKey
        || latest.current.refresh !== refresh || !latest.current.connected) return;
      if (!historicalPreviewMatches(value, request)) throw new Error('Önizleme yanıtı seçilen sezon, yayın veya tarihlerle eşleşmiyor. Kapsamı tekrar kontrol edin.');
      setPreviewState({ key: scopeKey, refresh, value });
    } catch (error) {
      if (!controller.signal.aborted && generation === generations.current.preview && latest.current.scopeKey === scopeKey
        && latest.current.refresh === refresh) setPreviewError({ key: scopeKey, refresh, message: error.message });
    } finally {
      if (!controller.signal.aborted && generation === generations.current.preview) setPreviewLoading(false);
    }
  }

  let bounds = null;
  try { bounds = historicalSeasonBounds(query.seasonEndYear); } catch { /* An empty/invalid URL season remains an explicit selection. */ }
  const range = historicalPreviewRange(preview?.coverage), sourceStatus = historicalSourceStatus(preview);
  const days = preview?.coverage?.days || [];
  const visibleDays = days.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);

  return <div className="historical-cards-page">
    <div className="section-heading"><div><h2>Tarihsel veri setleri</h2><p className="muted small">Geçmiş sezonun kapsamını kontrol edin, oyuncu-gün üretimini başlatın ve izleyin.</p></div>
      <button type="button" className="secondary-button" onClick={() => onNavigate(paths.historicalCardArchive, { seasonEndYear: query.seasonEndYear })}>Hazır kartları incele</button>
    </div>
    {query.datasetId && <p className="notice">Bu bağlantı veri seti #{query.datasetId} seçimini içeriyor. <button type="button" className="text-button" onClick={() => onNavigate(paths.historicalCardArchive, { seasonEndYear: query.seasonEndYear, datasetId: query.datasetId, expectedManifestHash: query.expectedManifestHash, asOfDateExclusive: query.asOfDateExclusive, playerId: query.playerId })}>Veri setini arşivde aç</button></p>}
    <section className="panel historical-selection" aria-labelledby="historical-selection-title">
      <div className="section-heading"><h3 id="historical-selection-title">Sezon ve referans seçimi</h3><button type="button" className="secondary-button"
        disabled={!connected || catalogueLoading} onClick={refreshOptions}>Seçenekleri yenile</button></div>
      <p className="muted small">Önceki sezonun sabit oyuncu kartları referans alınır. Seçilen günün geçmişi yalnız o günden önceki maçlardan oluşur.</p>
      <p className="form-help">Yeni üretimde inceleme bekleyen maçların istatistikleri ve kadro gözlemleri tamamen dışlanır. Bu maçlar oyuncu formuna, katılımına ve oyuncu evrenine katkı yapmaz; eksik kadro sıfır performans veya oynamadı sayılmaz.</p>
      <ErrorNotice message={catalogueError} />
      {catalogueLoading && <p className="muted small" role="status">Sezon seçenekleri yükleniyor…</p>}
      <label className="field historical-season-label">Hedef sezon<select value={query.seasonEndYear} disabled={!connected || catalogueLoading} onChange={event => {
        const year = event.target.value;
        const dates = year ? historicalSeasonBounds(year) : { fromDate: '', toDate: '' };
        changeSelection({ seasonEndYear: year, referencePublicationId: null, referencePage: 1,
          fromDate: dates.fromDate, toDate: dates.toDate });
      }}><option value="">Sezon seçin</option>
        {query.seasonEndYear && !selectedSeason && <option value={query.seasonEndYear} disabled>{query.seasonEndYear} · sezon bulunamadı</option>}
        {seasons.map(row => <option value={row.seasonEndYear} key={row.seasonEndYear} disabled={!row.isPastSeason}>{row.label || season(row.seasonEndYear)}{!row.isPastSeason ? ' · devam ediyor' : ''}</option>)}
      </select></label>
      {currentCatalogue && !seasons.length && <p className="empty">Kaynak veritabanında seçilebilir sezon bulunmuyor.</p>}
      {query.seasonEndYear && currentCatalogue && !selectedSeason && <p className="notice warning" role="status">Seçilen sezon seçeneklerde bulunmuyor. Listeden bir sezon seçin.</p>}
      {selectedSeason && !selectedSeason.isPastSeason && <p className="notice warning" role="status">Tarihsel kapsam için tamamlanmış bir geçmiş sezon seçin.</p>}
      {selectedSeason?.isPastSeason && <fieldset className="historical-references"><legend>Önceki sezonun sabit yayını</legend>
        <p className="muted small">{season(selectedYear - 1)} sezonunun tam yayınlarından birini seçin. Yayın kimliği seçiminizle birlikte korunur.</p>
        <ErrorNotice message={currentReferenceError} />
        {referenceLoading && <p className="muted small" role="status">Sabit yayınlar yükleniyor…</p>}
        {query.referencePublicationId && <p className="historical-selected-reference" role="status"><strong>Seçili yayın #{query.referencePublicationId}</strong>
          {selectedReference ? <span>{integer(selectedReference.playerCount)} oyuncu · {timestamp(selectedReference.publishedAt)}</span>
            : <span>Referans uygunluğu kapsam kontrolünde doğrulanır.</span>}</p>}
        {references?.items.length > 0 && <div className="table-scroll" role="region" aria-label="Sabit yayın seçenekleri" tabIndex={0}><table className="historical-reference-table"><thead><tr><th>Yayın</th><th>Sezon</th><th>Oyuncu</th><th>Yayın zamanı</th></tr></thead><tbody>
          {references.items.map(row => <tr key={row.publicationId} className={query.referencePublicationId === row.publicationId ? 'selected-row' : ''}><th scope="row"><label><input type="radio" name="historical-reference" value={row.publicationId}
            aria-label={`Sabit yayın #${row.publicationId}`} checked={query.referencePublicationId === row.publicationId} disabled={!connected}
            onChange={() => changeSelection({ referencePublicationId: row.publicationId })} /><span>Yayın #{row.publicationId}</span></label></th><td>{season(row.seasonEndYear)}</td><td>{integer(row.playerCount)}</td><td>{timestamp(row.publishedAt)}</td></tr>)}
        </tbody></table></div>}
        {references?.total === 0 && <div className="notice warning" role="status"><p>Önceki sezon için uyumlu, tam ve yayımlanmış sabit kart bulunmuyor.</p>
          {selectedYear > 1947 && <button type="button" className="text-button" onClick={() => onNavigate(paths.annualCards, { seasonEndYear: String(selectedYear - 1) })}>Önceki sezonun sabit kartlarını üret</button>}</div>}
        {references && references.total > 0 && <Pagination data={references} loading={referenceLoading || !connected} pageSizes={[referencePageSize]}
          onPage={referencePage => onQueryChange({ referencePage })} onPageSize={() => {}} />}
      </fieldset>}
      <form className="historical-date-form" onSubmit={checkScope}>
        <div className="historical-date-fields"><label className="field">Başlangıç tarihi<input type="date" required min={bounds?.min} max={bounds?.max} value={query.fromDate}
          disabled={!connected || !selectedSeason?.isPastSeason} onChange={event => changeSelection({ fromDate: event.target.value })} /></label>
          <label className="field">Bitiş tarihi<input type="date" required min={bounds?.min} max={bounds?.max} value={query.toDate}
            disabled={!connected || !selectedSeason?.isPastSeason} onChange={event => changeSelection({ toDate: event.target.value })} /></label></div>
        <div className="form-actions"><button className="primary-button" type="submit" aria-describedby="historical-selection-help"
          disabled={!connected || catalogueLoading || !currentCatalogue || Boolean(catalogueError) || !selection || previewLoading}>
          {previewLoading ? 'Kapsam kontrol ediliyor…' : 'Kapsamı kontrol et'}</button></div>
        <p id="historical-selection-help" className="form-help">{validation && currentCatalogue ? `${validation} ` : ''}Kapsam kontrolü kaynak ve oyuncu-gün kaydı oluşturmaz.</p>
      </form>
      <ErrorNotice message={currentPreviewError} />
      {previewLoading && <p className="muted small" role="status">Seçilen kaynak ve tarih aralığı doğrulanıyor…</p>}
    </section>
    {preview && <section className="panel historical-preview" aria-labelledby="historical-preview-title">
      <div className="section-heading"><div><h3 id="historical-preview-title" tabIndex={-1} ref={previewHeading}>Kapsam önizlemesi</h3>
        <p className="muted small">{season(preview.scope.seasonEndYear)} · Yayın #{preview.scope.referencePublicationId} · {date(preview.scope.fromDate)} – {date(preview.scope.toDate)}</p></div>
        <span className={`badge ${sourceStatus.tone}`}>{sourceStatus.label}</span></div>
      <p className={`notice ${preview.canCapture ? 'historical-scope-ready' : sourceStatus.tone === 'danger' ? 'danger' : 'warning'}`} role="status">{preview.message}</p>
      <p className="muted small">Bu sonuç kaynak kapsamını gösterir; üretilmiş bir model veri seti anlamına gelmez.</p>
      {preview.coverage ? <>
        <h4>Seçilen tarih aralığı</h4>
        <div className="metrics historical-range-metrics"><div><span>Maç günü</span><strong>{integer(range.matchDayCount)}</strong></div><div><span>Maç</span><strong>{integer(range.gameCount)}</strong></div>
          <div><span>İnceleme nedeniyle dışlanan maç</span><strong>{integer(range.excludedGameCount)}</strong></div><div><span>Beklenen oyuncu-gün</span><strong>{integer(range.expectedPlayerDayCount)}</strong></div></div>
        <p className="muted small">{integer(range.includedGameCount)} maç hesaplamaya dahil edilir. Oyuncu-gün, bir oyuncunun bir maç günü öncesindeki durumudur; aynı oyuncu farklı günlerde yeniden sayılır.</p>
        <div className="table-scroll historical-day-scroll" role="region" aria-label="Seçilen maç günlerinin kapsamı" tabIndex={0}><table className="stats-table historical-day-table"><thead><tr><th>Tarih</th><th>Maç</th><th>Dışlanan maç</th><th>Gün başında bilinen oyuncu</th></tr></thead><tbody>
          {visibleDays.map(day => <tr key={day.asOfDateExclusive}><th scope="row">{date(day.asOfDateExclusive)}</th><td>{integer(day.gameCount)}</td><td>{integer(day.excludedGameCount)}</td><td>{integer(day.playerCount)}</td></tr>)}
        </tbody></table></div>
        {!days.length && <p className="empty">Seçilen aralıkta maç günü bulunmuyor.</p>}
        <Pagination data={{ page: query.page, pageSize: query.pageSize, total: days.length }} loading={!connected}
          onPage={page => onQueryChange({ page })} onPageSize={pageSize => onQueryChange({ pageSize, page: 1 })} />
        <p className="form-help">Oyuncu sayısı, önceki sabit yayındaki ve bu günden önce dahil edilen maçlarda gözlenmiş oyuncuları kapsar; yalnız o gün maç yapan takımların kadrosu değildir. İnceleme bekleyen maçların istatistikleri ve kadro gözlemleri tamamen dışlanır.</p>
        <details className="historical-source-summary"><summary>Sezon kaynağının tamamı</summary><dl className="historical-source-counts">
          <div><dt>Sezonun toplam maçı</dt><dd>{integer(preview.coverage.seasonGameCount)}</dd></div><div><dt>Dahil edilen sezon maçı</dt><dd>{integer(preview.coverage.includedSeasonGameCount)}</dd></div>
          <div><dt>Dışlanan sezon maçı</dt><dd>{integer(preview.coverage.excludedSeasonGameCount)}</dd></div><div><dt>Oyuncu-maç gözlemi</dt><dd>{integer(preview.coverage.observationCount)}</dd></div><div><dt>Sezonda gözlenen oyuncu</dt><dd>{integer(preview.coverage.seasonRosterPlayerCount)}</dd></div>
        </dl><p className="muted small">Bu sayılar tüm sezon kaynağına aittir; yukarıdaki seçili aralığın sayılarıyla aynı kapsamı ifade etmez.</p></details>
      </> : <p className="empty">Kaynak doğrulanamadığı için kapsam sayıları henüz bilinmiyor.</p>}
      {preview.warnings?.length > 0 && <div className="historical-warnings"><h4>Kapsam açıklamaları</h4><ul>{preview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}
      {(preview.inputHash || preview.existingSourceId || preview.existingSnapshotId) && <details className="historical-source-summary"><summary>Kaynak bilgisi</summary><dl className="historical-source-counts">
        <div><dt>Dondurulmuş kaynak</dt><dd>{preview.existingSourceId ? `#${preview.existingSourceId}` : 'Henüz oluşturulmamış'}</dd></div><div><dt>Saklanan veri kesiti</dt><dd>{preview.existingSnapshotId ? `#${preview.existingSnapshotId}` : 'Henüz oluşturulmamış'}</dd></div>
      </dl>{preview.inputHash && <p className="historical-source-hash"><span>Kaynak hash'i</span><code>{preview.inputHash}</code></p>}</details>}
    </section>}
    <HistoricalProductionPanel api={api} connected={connected} query={query} onQueryChange={onQueryChange} onNavigate={onNavigate} preview={preview} selectionKey={scopeKey}
      onCleanup={refreshOptions} />
  </div>;
}
