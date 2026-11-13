import { useEffect, useRef, useState } from 'react';
import { date, integer, number, percent, season } from '../format.js';
import { cardHalf, cardIssueText, cardMetricLabels, dailyStatusLabel, dailyStatusTone, metricLabel } from '../playerCards.js';
import { historicalFullReviewExclusion, historicalNumericReady } from '../historicalInspection.js';
import useHistoricalInspection from '../useHistoricalInspection.js';
import { paths } from '../routes.js';
import Pagination from './Pagination.jsx';
import '../historicalInspection.css';

const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
const coverageLabel = value => ({ complete: 'Tam kapsam', review_games_excluded: 'İnceleme bekleyen maçlar dışlandı', all_observed_games_excluded: 'Bütün gözlenen maçlar dışlandı' }[value] || dailyStatusLabel(value));
const excludedPlayerGamesLabel = value => value == null ? 'Bilinmiyor' : integer(value);
const stateLabel = value => ({ building: 'Hazırlanıyor', published: 'Yayımlandı', deleting: 'Temizleme için ayrıldı', pending: 'Henüz hesaplanmadı', ready: 'Kaydedildi' }[value] || dailyStatusLabel(value));
const ErrorNotice = ({ message }) => message ? <p className="notice danger" role="alert">{message}</p> : null;
function Status({ value }) { return <span className={`badge ${value === 'published' ? 'success' : dailyStatusTone(value)}`}>{stateLabel(value)}</span>; }
function Support({ value, effective = false }) {
  return <small className="historical-cell-support">{integer(value?.validGames)} geçerli / {integer(value?.missingGames)} eksik{effective && value?.effectiveGames != null ? ` · ${number(value.effectiveGames)} etkin maç` : ''}</small>;
}
function TableRegion({ label, children }) { return <div className="table-scroll historical-inspection-table-scroll" role="region" aria-label={label} tabIndex={0}>{children}</div>; }
function SourceMetadata({ dataset, detail }) {
  return <details className="historical-inspection-metadata"><summary>Veri seti sürümü ve kaynak bilgileri</summary>
    {historicalFullReviewExclusion(dataset) && <p className="form-help">İnceleme bekleyen maçların istatistikleri ve kadro gözlemleri tamamen dışlanır. Maçların kimlik ve tarihleri dışlama kaydı olarak korunur; bu maçlardan yeni oyuncu kimliği veya oyuncuya ait dışlanan gözlem sayısı çıkarılmaz.</p>}
    <dl className="historical-inspection-provenance">
      <div><dt>Veri seti</dt><dd>#{dataset.datasetId}</dd></div><div><dt>Kaynak / veri kesiti</dt><dd>#{dataset.sourceId} / #{dataset.snapshotId}</dd></div>
      <div><dt>Sabit referans yayını</dt><dd>#{dataset.referencePublicationId}</dd></div><div><dt>Hesap profili</dt><dd>#{dataset.profileId} · {dataset.profileVersion}</dd></div>
      <div><dt>Hesaplayıcı</dt><dd>{dataset.calculatorVersion}</dd></div><div><dt>Sayısal sözleşme</dt><dd>{dataset.numericContractVersion}</dd></div>
      <div><dt>Veri seti sözleşmesi</dt><dd>{dataset.contractVersion}</dd></div><div><dt>Yayınlayan çalışma</dt><dd>{dataset.publicationJobId ? `#${dataset.publicationJobId}` : 'Henüz yayımlanmadı'}</dd></div>
      <div><dt>Yayın zamanı</dt><dd>{timestamp(dataset.publishedAt)}</dd></div>{detail && <div><dt>Okuma sözleşmesi</dt><dd>{detail.readContractVersion}</dd></div>}
    </dl>
    {Object.entries({ 'Veri seti hash’i': dataset.datasetHash, 'Yayın manifest’i': dataset.manifestHash, 'Kaynak hash’i': dataset.sourceHash, 'Sabit yayın manifest’i': dataset.referenceManifestHash, 'Profil hash’i': dataset.profileHash }).map(([label, value]) => value && <p className="historical-inspection-hash" key={label}><span>{label}</span><code>{value}</code></p>)}
  </details>;
}

function PlayerNumericDetail({ detail, playerName, query, onQueryChange, onNavigate }) {
  const { value, dataset } = detail;
  const scope = query.cardHalf, mode = query.cardMode;
  const columns = [[0, 'Sezon içi'], [5, 'Son 5'], [10, 'Son 10'], [20, 'Son 20']].map(([key, label]) => ({ key, label, window: value.windows?.[key] }));
  const ratioKeys = [...new Set(columns.flatMap(column => Object.keys(cardHalf(column.window, scope)?.ratios || {})))];
  const halfIssues = columns.flatMap(column => (cardHalf(column.window, scope)?.issues || []).map(issue => ({ label: column.label, issue })));
  const title = useRef(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); title.current?.scrollIntoView({ block: 'start', behavior: 'auto' }); }, [value.playerDayId]);
  const headers = <tr><th scope="col">İstatistik</th>{columns.map(column => <th scope="col" key={column.key}>{column.label}</th>)}</tr>;
  return <section className="historical-player-numerics" aria-labelledby="historical-player-numerics-title">
    <div className="section-heading"><div><h3 id="historical-player-numerics-title" ref={title} tabIndex={-1}>{playerName || `Oyuncu #${value.playerId}`} · {date(value.asOfDateExclusive)}</h3>
      <p className="muted small">Oyuncu #{value.playerId} · oyuncu-gün #{value.playerDayId} · veri seti #{dataset.datasetId} · {season(dataset.seasonEndYear)}</p></div><Status value={value.status} /></div>
    <p className="notice historical-scope-ready">Bu kayıt yalnız {date(value.asOfDateExclusive)} gününden önceki maçları içerir. Seçilen günün maçları, maçın devre arası gözlemi ve tahmin hedefleri bu kayıtta bulunmaz.</p>
    <div className="historical-record-quality"><p><strong>Veri kapsamı:</strong> {coverageLabel(value.coverageStatus)} · {integer(value.includedPlayerGames)} dahil kadro gözlemi · oyuncuya ait dışlanan gözlem: {excludedPlayerGamesLabel(value.excludedPlayerGames)}.</p>
      {value.excludedPlayerGames === null && <p>İnceleme bekleyen maçların kadroları kullanılmadığından bu oyuncuya ait dışlanan gözlem sayısı bilinmiyor. Bu durum sıfır performans veya oynamadı anlamına gelmez.</p>}
      <p>Son kadro gözlemi: {integer(value.daysSinceLastObservation)} gün önce · son oynadığı maç: {integer(value.daysSinceLastParticipation)} gün önce.</p></div>
    <p className="form-help">— eksik veya hesaplanamayan değer, 0 gerçek sıfırdır. Bu tablolarda kayıtlı sonuçlar gösterilir; ekranda yeniden hesaplama yapılmaz.</p>
    <div className="historical-inspection-controls"><div className="scope-buttons" role="group" aria-label="Tarihsel oyuncu-gün yarı seçimi">{[['H1', 'İlk yarı'], ['H2', 'İkinci yarı']].map(([key, label]) => <button type="button" key={key} className={`scope-button ${scope === key ? 'active' : ''}`} aria-pressed={scope === key} onClick={() => onQueryChange({ cardHalf: key })}>{label}</button>)}</div>
      <label className="field">Tarihsel istatistik gösterimi<select value={mode} onChange={event => onQueryChange({ cardMode: event.target.value })}><option value="total">Toplam</option><option value="perGame">Maç başı</option><option value="weightedPerGame">Yakın maç ağırlıklı maç başı</option></select></label></div>
    {mode === 'weightedPerGame' && <p className="form-help">Son 5/10/20 pencereleri aynı sayıda maç yarı ömrü kullanır. Her hücre, kaydedilmiş ağırlıklı maç başı değeri ve varsa etkin maç desteğini gösterir.</p>}
    <TableRegion label="Tarihsel oyuncu-gün istatistikleri"><table className="stats-table historical-numeric-table"><thead>{headers}</thead><tbody>
      <tr><th scope="row">Oynanan / kadro gözlemi</th>{columns.map(column => <td key={column.key}>{integer(column.window?.gamesPlayed)} / {integer(column.window?.gamesObserved)}</td>)}</tr>
      <tr><th scope="row">Katılımı bilinen gözlem</th>{columns.map(column => <td key={column.key}>{integer(column.window?.gamesParticipationKnown)}</td>)}</tr>
      <tr><th scope="row">İlk / son gözlem</th>{columns.map(column => <td key={column.key}>{date(column.window?.firstObservedDate)}<small className="historical-cell-support">{date(column.window?.latestObservedDate)}</small></td>)}</tr>
      {Object.entries(cardMetricLabels).map(([key, label]) => <tr key={key}><th scope="row">{label}</th>{columns.map(column => { const metric = cardHalf(column.window, scope)?.metrics?.[key]; return <td key={column.key} title={metric?.[mode] == null ? undefined : String(metric[mode])}>{number(metric?.[mode])}<Support value={metric} effective={mode === 'weightedPerGame'} /></td>; })}</tr>)}
    </tbody></table></TableRegion>
    <h4>Atış hacmi ve isabet yüzdeleri</h4><p className="muted small">Dengelenmiş yüzde, seçili yarı ve atış türündeki önceki sezon referansından 20 denemelik başlangıç desteği alır. Ham ve yakın maç ağırlıklı değerler ayrı korunur; kişisel referans yoksa dengeleme eksik kalabilir.</p>
    <TableRegion label="Tarihsel atış yüzdeleri ve veri desteği"><table className="stats-table historical-numeric-table"><thead>{headers}</thead><tbody>{[['ft', 'FT'], ['fg2', '2P'], ['fg3', '3P']].flatMap(([key, label]) => [
      <tr key={`${key}-volume`}><th scope="row">{label} · isabet / deneme</th>{columns.map(column => { const raw = cardHalf(column.window, scope)?.shooting?.[key]?.raw; return <td key={column.key}>{number(raw?.numerator)} / {number(raw?.denominator)}<Support value={raw} /></td>; })}</tr>,
      <tr key={`${key}-raw`}><th scope="row">{label} · ham yüzde</th>{columns.map(column => <td key={column.key}>{percent(cardHalf(column.window, scope)?.shooting?.[key]?.raw?.value)}</td>)}</tr>,
      <tr key={`${key}-weighted`}><th scope="row">{label} · yakın maç ağırlıklı</th>{columns.map(column => <td key={column.key}>{percent(cardHalf(column.window, scope)?.shooting?.[key]?.raw?.weightedValue)}</td>)}</tr>,
      <tr key={`${key}-smoothed`}><th scope="row">{label} · dengelenmiş</th>{columns.map(column => { const shooting = cardHalf(column.window, scope)?.shooting?.[key]; return <td key={column.key}>{percent(shooting?.smoothedValue)}<small className="historical-cell-support">Başlangıç: {number(shooting?.priorAttempts)} deneme{shooting?.annualOnly ? ' · yalnız sabit referans' : ''}{shooting?.missingReason ? ` · ${dailyStatusLabel(shooting.missingReason)}` : ''}</small></td>; })}</tr>,
    ])}</tbody></table></TableRegion>
    <h4>Rol ve süre göstergeleri</h4><p className="form-help">Katılım, ilk beş ve ikinci yarı süre payı pencerenin genel rol göstergeleridir. Diğer oranlar seçili yarıya aittir. Her hücrede ham ve yakın maç ağırlıklı değer ayrı gösterilir.</p>
    <TableRegion label="Tarihsel rol ve atış dağılımı"><table className="stats-table historical-numeric-table"><thead>{headers}</thead><tbody>
      {['participation', 'starterFrequency', 'h2TimeShare', ...ratioKeys].map(key => <tr key={key}><th scope="row">{metricLabel(key)}</th>{columns.map(column => { const ratio = ['participation', 'starterFrequency', 'h2TimeShare'].includes(key) ? column.window?.[key] : cardHalf(column.window, scope)?.ratios?.[key]; const format = key === 'astTov' ? number : percent; return <td key={column.key}>{format(ratio?.value)}<small className="historical-cell-support">Ağırlıklı: {format(ratio?.weightedValue)}</small><Support value={ratio} /></td>; })}</tr>)}
    </tbody></table></TableRegion>
    <div className="historical-reference-info"><h4>Sabit sezon referansı</h4><p>{dailyStatusLabel(value.referenceStatus)} · {value.referenceSeasonEndYear ? season(value.referenceSeasonEndYear) : 'Kişisel sabit kart yok'} · sabit yayın #{dataset.referencePublicationId}{value.annualCardId ? ` · kart #${value.annualCardId}` : ''}</p>
      <p className="form-help">Yukarıdaki sayılar hedef sezonun o gün öncesindeki durumudur. Önceki sezonun kart istatistikleri bu yanıtta bulunmaz; bağlı sabit yayın ayrıca açılabilir.</p>
      <button type="button" className="secondary-button" onClick={() => onNavigate(paths.annualCardArchive, { seasonEndYear: String(value.referenceSeasonEndYear || dataset.seasonEndYear - 1), publicationId: dataset.referencePublicationId, cardId: value.annualCardId || null })}>{value.annualCardId ? 'Önceki sezonun sabit kartını aç' : 'Seçili sabit yayını aç'}</button>
    </div>
    {value.teamStints?.length > 0 && <details className="historical-inspection-metadata"><summary>Takım dönemleri · {value.teamStints.length}</summary><ul>{value.teamStints.map(row => <li key={row.sequence}>Takım #{row.franchiseId} · {date(row.firstObservedDate)} – {date(row.lastObservedDate)} · {integer(row.gamesPlayed)} oynanan / {integer(row.gamesObserved)} kadro gözlemi</li>)}</ul></details>}
    {value.issues?.length > 0 && <details className="historical-inspection-metadata"><summary>Veri kapsamı ve hesaplama açıklamaları · {value.issues.length}</summary><ul>{value.issues.map((issue, index) => <li key={index}>{cardIssueText(issue)}{issue.metricKey ? ` · ${metricLabel(issue.metricKey)}` : ''}{issue.gameId ? ` · Maç #${issue.gameId}` : ''}</li>)}</ul></details>}
    {halfIssues.length > 0 && <details className="historical-inspection-metadata"><summary>{scope === 'H1' ? 'İlk yarı' : 'İkinci yarı'} pencere açıklamaları · {halfIssues.length}</summary><ul>{halfIssues.map(({ label, issue }, index) => <li key={index}><strong>{label}</strong> · {cardIssueText(issue)}{issue.metricKey ? ` · ${metricLabel(issue.metricKey)}` : ''}{issue.gameId ? ` · Maç #${issue.gameId}` : ''}</li>)}</ul></details>}
    <details className="historical-inspection-metadata"><summary>Oyuncu-gün kayıt bilgileri</summary><p className="muted small">Hesaplama: {timestamp(value.calculatedAt)} · kayıt #{value.playerDayId}</p><p className="historical-inspection-hash"><span>Girdi hash’i</span><code>{value.inputHash}</code></p><p className="historical-inspection-hash"><span>Sonuç hash’i</span><code>{value.resultHash}</code></p></details>
    <SourceMetadata dataset={dataset} detail={detail} />
  </section>;
}

export default function HistoricalDatasetInspector({ api, connected, query, onQueryChange, onNavigate, headingRef, refreshKey = 0, publishedOnly = false, progressive = false, onRefresh }) {
  const inspection = useHistoricalInspection({ api, connected, query, onQueryChange, refreshKey, publishedOnly, progressive });
  const { datasets, dataset, days, day, players, playerDetail, datasetsLoading, datasetLoading, daysLoading, dayLoading, playersLoading, playerLoading,
    datasetsError, datasetError, daysError, dayError, playersError, playerError } = inspection;
  const [playerFilter, setPlayerFilter] = useState(query.playerFilterId ? String(query.playerFilterId) : ''), [filterError, setFilterError] = useState('');
  const datasetHeading = useRef(null), playersHeading = useRef(null), focusedDataset = useRef(null), focusedDay = useRef(null);
  useEffect(() => { setPlayerFilter(query.playerFilterId ? String(query.playerFilterId) : ''); setFilterError(''); }, [query.playerFilterId]);
  useEffect(() => { if (dataset && focusedDataset.current !== dataset.datasetId) { focusedDataset.current = dataset.datasetId;
    datasetHeading.current?.focus({ preventScroll: true }); datasetHeading.current?.scrollIntoView({ block: 'start', behavior: 'auto' }); } }, [dataset?.datasetId]);
  useEffect(() => { const key = day && `${day.datasetId}:${day.asOfDateExclusive}`;
    if (day && focusedDay.current !== key) { focusedDay.current = key;
      playersHeading.current?.focus({ preventScroll: true }); playersHeading.current?.scrollIntoView({ block: 'start', behavior: 'auto' }); } }, [day?.datasetId, day?.asOfDateExclusive]);
  const numericReady = historicalNumericReady(dataset, query.expectedManifestHash);
  const showList = !progressive || !query.datasetId;
  const showDays = !progressive || !query.asOfDateExclusive;
  const showPlayers = !progressive || !query.playerId;
  const publishedUnavailable = publishedOnly && dataset && dataset.status !== 'published';
  function filterPlayers(event) {
    event.preventDefault(); const id = playerFilter ? Number(playerFilter) : null;
    if (id != null && (!Number.isSafeInteger(id) || id < 1)) { setFilterError('Geçerli pozitif oyuncu kimliği girin.'); return; }
    setFilterError(''); onQueryChange({ playerFilterId: id, playerId: null, playerPage: 1 });
  }
  const selectedPlayerName = players?.players.items.find(row => row.playerId === query.playerId)?.playerName;
  return <section className="panel historical-dataset-inspector" aria-labelledby="historical-inspector-title">
    <div className="section-heading"><div><h3 id="historical-inspector-title" ref={headingRef} tabIndex={-1}>Tarihsel veri setlerini incele</h3><p className="muted small">{query.seasonEndYear ? `${season(query.seasonEndYear)} sezonu` : 'Tüm sezonlar'} · Kayıtları incelemek üretim başlatmaz. Seçilen veri seti kendi kaynak ve sabit yayın sürümünde kalır.</p></div><button type="button" className="secondary-button" disabled={!connected || datasetsLoading || datasetLoading} onClick={() => onRefresh ? onRefresh() : inspection.refresh()}>Veri setlerini yenile</button></div>
    {!publishedOnly && <label className="field historical-dataset-filter">Veri seti durumu<select value={query.datasetStatus} disabled={!connected} onChange={event => onQueryChange({ datasetStatus: event.target.value, datasetPage: 1 })}><option value="">Tüm durumlar</option><option value="building">Hazırlanıyor</option><option value="published">Yayımlandı</option><option value="failed">Başarısız</option><option value="deleting">Temizleme için ayrıldı</option></select></label>}
    {progressive && query.datasetId && <div className="form-actions historical-archive-navigation"><button type="button" className="secondary-button" onClick={() => onQueryChange({ datasetId: null, expectedManifestHash: '', asOfDateExclusive: '', dayPage: 1, playerId: null, playerFilterId: null, playerPage: 1 })}>Veri seti listesine dön</button>{query.asOfDateExclusive && <button type="button" className="secondary-button" onClick={() => onQueryChange({ asOfDateExclusive: '', playerId: null, playerFilterId: null, playerPage: 1 })}>Maç günlerine dön</button>}{query.playerId && <button type="button" className="secondary-button" onClick={() => onQueryChange({ playerId: null })}>Günün oyuncularına dön</button>}</div>}
    <ErrorNotice message={datasetsError} />{datasetsLoading && <p className="muted small" role="status">Veri setleri yükleniyor…</p>}
    {showList && datasets && <>{datasets.items.length ? <TableRegion label="Tarihsel veri setleri"><table className="historical-datasets-table"><thead><tr><th>Veri seti</th><th>Sezon ve kapsam</th><th>Sabit yayın</th><th>Durum</th><th>Hazır gün</th><th>Yayın zamanı</th><th>İşlem</th></tr></thead><tbody>{datasets.items.map(row => <tr key={row.datasetId} className={query.datasetId === row.datasetId ? 'selected-row' : ''}><th scope="row">#{row.datasetId}</th><td>{season(row.seasonEndYear)}<small className="historical-cell-support">{date(row.fromDate)} – {date(row.toDate)}</small></td><td>#{row.referencePublicationId}</td><td><Status value={row.status} /></td><td>{integer(row.readyDayCount)} / {integer(row.expectedDayCount)}</td><td>{timestamp(row.publishedAt)}</td><td><button type="button" className="small-button" aria-label={`#${row.datasetId} veri setini incele`} onClick={() => inspection.selectDataset(row)}>Veri setini incele</button></td></tr>)}</tbody></table></TableRegion> : <p className="empty">Bu filtreye uygun veri seti bulunmuyor.</p>}
      <Pagination data={datasets} loading={datasetsLoading || !connected} onPage={datasetPage => onQueryChange({ datasetPage })} onPageSize={datasetPageSize => onQueryChange({ datasetPageSize, datasetPage: 1 })} /></>}
    <ErrorNotice message={datasetError} />{datasetLoading && !dataset && <p className="muted small" role="status">Seçilen veri seti yükleniyor…</p>}
    {dataset ? <div className="historical-selected-dataset" role="region" aria-labelledby="historical-dataset-title">
      <div className="section-heading"><div><h3 id="historical-dataset-title" ref={datasetHeading} tabIndex={-1}>Veri seti #{dataset.datasetId}</h3><p className="muted small">{season(dataset.seasonEndYear)} · {date(dataset.fromDate)} – {date(dataset.toDate)} · sabit yayın #{dataset.referencePublicationId}</p></div><Status value={dataset.status} /></div>
      {showDays && <div className="metrics historical-inspection-metrics"><div><span>Beklenen maç günü</span><strong>{integer(dataset.expectedDayCount)}</strong></div><div><span>Hazır maç günü</span><strong>{integer(dataset.readyDayCount)}</strong></div><div><span>Beklenen oyuncu-gün</span><strong>{integer(dataset.expectedPlayerDayCount)}</strong></div><div><span>Hazır oyuncu-gün</span><strong>{integer(dataset.readyPlayerDayCount)}</strong></div></div>}
      {publishedUnavailable ? <p className="notice warning" role="status">Bu veri setinin yayımlanmış kartları kullanıma açık değil. Durumunu ve üretim işlemlerini yönetim ekranından inceleyebilirsin. <button type="button" className="secondary-button" onClick={() => onNavigate(paths.historicalCards, { seasonEndYear: String(dataset.seasonEndYear), jobId: dataset.publicationJobId || null, datasetId: dataset.datasetId })}>Üretim yönetimine git</button></p> : dataset.status === 'deleting' ? <p className="notice warning" role="status">Bu veri seti temizleme için ayrıldı. Kısmen silinen kayıtlar tutarlı bir veri seti olarak gösterilmez; gün ve oyuncu ayrıntıları kapalıdır.
        {dataset.cleanupJobId && <> <button type="button" className="text-button" onClick={() => onNavigate(paths.historicalCards, { seasonEndYear: String(dataset.seasonEndYear) })}>Temizleme ilerlemesini yönetimde göster</button></>}
      </p> : !numericReady && <p className="notice warning" role="status">Bu veri setinin doğrulanmış yayını yok. Gün ve oyuncu kapsamı incelenebilir; sayısal oyuncu-gün ayrıntıları yalnız doğrulanmış yayında açılır.</p>}
      {showDays && <SourceMetadata dataset={dataset} />}
      {showDays && !publishedUnavailable && dataset.status !== 'deleting' && <><h4>Maç günleri</h4><p className="form-help">Her tarih, o gün başlamadan önce bilinen durumu temsil eder. Hesaplanmayı bekleyen günler de dondurulmuş maç takviminden gösterilir.</p></>}
      <ErrorNotice message={daysError} />{daysLoading && <p className="muted small" role="status">Maç günleri yükleniyor…</p>}
      {showDays && !publishedUnavailable && days && <>{days.days.items.length ? <TableRegion label="Veri setinin maç günleri"><table className="historical-days-table"><thead><tr><th>Tarih</th><th>Maç / dışlanan</th><th>Durum</th><th>Beklenen oyuncu</th><th>Kaydedilen oyuncu</th><th>İşlem</th></tr></thead><tbody>{days.days.items.map(row => <tr key={row.asOfDateExclusive} className={query.asOfDateExclusive === row.asOfDateExclusive ? 'selected-row' : ''}><th scope="row">{date(row.asOfDateExclusive)}</th><td>{integer(row.gameCount)} / {integer(row.excludedGameCount)}</td><td><Status value={row.status} /></td><td>{integer(row.expectedPlayerCount)}</td><td>{integer(row.storedPlayerCount)}</td><td><button type="button" className="small-button" aria-label={`${row.asOfDateExclusive} gününü incele`} onClick={() => inspection.selectDay(row)}>Günü incele</button></td></tr>)}</tbody></table></TableRegion> : <p className="empty">Bu veri setinde gösterilecek maç günü bulunmuyor.</p>}
        <Pagination data={days.days} loading={daysLoading || !connected} onPage={dayPage => onQueryChange({ dayPage })} onPageSize={dayPageSize => onQueryChange({ dayPageSize, dayPage: 1 })} /></>}
      <ErrorNotice message={dayError} />{dayLoading && !day && <p className="muted small" role="status">Seçilen gün yükleniyor…</p>}
      {!publishedUnavailable && day && showPlayers && <div className="historical-selected-day" role="region" aria-labelledby="historical-day-title"><div className="section-heading"><div><h3 id="historical-day-title" ref={playersHeading} tabIndex={-1}>Günün oyuncuları · {date(day.asOfDateExclusive)}</h3><p className="muted small">Veri seti #{day.datasetId} · {integer(day.storedPlayerCount)} kaydedilmiş / {integer(day.expectedPlayerCount)} beklenen oyuncu · <Status value={day.status} /></p></div></div>
        {day.status === 'pending' && <p className="notice warning" role="status">Bu gün henüz hesaplanmadı. Oyuncu-gün kaydı bulunmaması, oyuncuların istatistiklerinin sıfır olduğu anlamına gelmez.</p>}
        {day.message && <p className="notice warning">{day.message}</p>}{day.errorCode && <details><summary>Gün hata kodu</summary><code>{day.errorCode}</code></details>}
        <form className="historical-player-filter" onSubmit={filterPlayers}><label className="field">Oyuncu kimliği<input type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" value={playerFilter} disabled={!connected} onChange={event => setPlayerFilter(event.target.value)} /></label><button type="submit" className="secondary-button" disabled={!connected}>Oyuncuyu filtrele</button>{query.playerFilterId && <button type="button" className="text-button" onClick={() => onQueryChange({ playerFilterId: null, playerId: null, playerPage: 1 })}>Oyuncu filtresini temizle</button>}</form>
        <ErrorNotice message={filterError} /><ErrorNotice message={playersError} />{playersLoading && <p className="muted small" role="status">Oyuncu-gün kayıtları yükleniyor…</p>}
        {players && <>{players.players.items.length ? <TableRegion label="Günün oyuncu-gün kayıtları"><table className="historical-day-players-table"><thead><tr><th>Oyuncu</th><th>Durum / kapsam</th><th>Dahil / dışlanan gözlem</th><th>Son gözlem / katılım</th><th>Sabit kart</th><th>İşlem</th></tr></thead><tbody>{players.players.items.map(row => <tr key={row.playerDayId} className={query.playerId === row.playerId ? 'selected-row' : ''}><th scope="row">{row.playerName || `Oyuncu #${row.playerId}`}<small className="historical-cell-support">Oyuncu #{row.playerId} · kayıt #{row.playerDayId}</small></th><td><Status value={row.status} /><small className="historical-cell-support">{coverageLabel(row.coverageStatus)}</small></td><td>{integer(row.includedPlayerGames)} / {excludedPlayerGamesLabel(row.excludedPlayerGames)}{row.excludedPlayerGames === null && <small className="historical-cell-support">Dışlanan maçların kadroları kullanılmıyor.</small>}</td><td>{integer(row.daysSinceLastObservation)} / {integer(row.daysSinceLastParticipation)} gün</td><td>{row.annualCardId ? `#${row.annualCardId}` : 'Kişisel referans yok'}</td><td><button type="button" className="small-button" disabled={!numericReady} aria-label={`#${row.playerId} oyuncu-gününü incele`} onClick={() => inspection.selectPlayer(row)}>Oyuncu-günü incele</button></td></tr>)}</tbody></table></TableRegion> : <p className="empty">{query.playerFilterId ? 'Seçilen oyuncunun bu günde kaydı bulunmuyor.' : day.status === 'pending' ? 'Bu günün oyuncu-günleri henüz kaydedilmemiş.' : 'Bu gün için kaydedilmiş oyuncu-gün bulunmuyor.'}</p>}
          <Pagination data={players.players} loading={playersLoading || !connected} onPage={playerPage => onQueryChange({ playerPage })} onPageSize={playerPageSize => onQueryChange({ playerPageSize, playerPage: 1 })} /></>}
        <p className="form-help">Oyuncu adları güncel gösterim adıdır; tarihsel kaydın kimliği canonical oyuncu ve seçili veri seti/gündür.</p>
      </div>}
      <ErrorNotice message={playerError} />{playerLoading && <p className="muted small" role="status">Yayımlanmış oyuncu-gün ayrıntıları yükleniyor…</p>}
      {!publishedUnavailable && playerDetail && <PlayerNumericDetail detail={playerDetail} playerName={selectedPlayerName} query={query} onQueryChange={onQueryChange} onNavigate={onNavigate} />}
    </div> : !query.datasetId && <p className="empty">Günleri ve oyuncu-günleri görmek için bir veri seti seçin. Eski veri setleri kendi değişmez yayınlarıyla açılır.</p>}
  </section>;
}
