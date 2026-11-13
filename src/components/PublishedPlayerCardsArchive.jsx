import { useEffect, useRef, useState } from 'react';
import { date, integer, season } from '../format.js';
import { dailyStatusLabel, dailyStatusTone } from '../playerCards.js';
import { paths } from '../routes.js';
import { publicationRequest, publishedCardKinds, publishedCardMatches, publishedPlayersMatch } from '../publishedCardArchive.js';
import Pagination from './Pagination.jsx';
import CardWorkspaceModal from './CardWorkspaceModal.jsx';
import { AnnualCardDetail, DailyStateDetail } from './PublishedCardDetails.jsx';

const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
function Status({ value }) { return <span className={`badge ${dailyStatusTone(value)}`}>{dailyStatusLabel(value)}</span>; }

function CardDetail({ api, connected, kind, id, year, day, publicationId }) {
  const [data, setData] = useState(null), [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setData(null); setError('');
    if (!connected || !id) return;
    const controller = new AbortController();
    const read = kind === 'annual' ? api.annualCard : api.dailyCardState;
    read(id, controller.signal, publicationId).then(value => {
      if (controller.signal.aborted) return;
      if (!publishedCardMatches(kind, value, id, year, day)) throw new Error('Kart seçilen oyuncu kaydı, sezon veya kesim günüyle eşleşmiyor.');
      setData(value);
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [api, connected, kind, id, year, day, publicationId, revision]);
  if (!connected) return <p className="notice warning">Kartı incelemek için backend bağlantısını yenileyin.</p>;
  if (error) return <p className="notice danger" role="alert">{error} <button className="text-button" onClick={() => setRevision(value => value + 1)}>Yeniden dene</button></p>;
  if (!data) return <p className="empty" role="status">Oyuncu kartı yükleniyor…</p>;
  return kind === 'annual' ? <AnnualCardDetail card={data} /> : <DailyStateDetail state={data} />;
}

export default function PublishedPlayerCardsArchive({ api, connected, query, onQueryChange, onNavigate, kind }) {
  const config = publishedCardKinds[kind], annual = kind === 'annual';
  const [options, setOptions] = useState(null), [optionsError, setOptionsError] = useState('');
  const [publications, setPublications] = useState(null), [publicationsLoading, setPublicationsLoading] = useState(false), [publicationsError, setPublicationsError] = useState('');
  const [players, setPlayers] = useState(null), [playersLoading, setPlayersLoading] = useState(false), [playersError, setPlayersError] = useState('');
  const [revision, setRevision] = useState(0);
  const latest = useRef(null); latest.current = { query, onQueryChange };
  const detailId = query[config.cardKey];
  const request = publicationRequest(kind, query);
  const publicationKey = JSON.stringify([kind, request]);
  const playersKey = JSON.stringify([kind, query.publicationId, query.page, query.pageSize, query.seasonEndYear, query.asOfDateExclusive]);
  const currentPublications = publications?.key === publicationKey ? publications.value : null;
  const currentPlayers = players?.key === playersKey ? players.value : null;
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); setOptionsError('');
    api.playerCardArchiveOptions(controller.signal).then(value => {
      if (controller.signal.aborted) return;
      setOptions(value);
      const current = latest.current.query;
      if (!current.seasonEndYear && !current.publicationId && !current[config.cardKey] && value.seasons.length) {
        const selected = value.seasons.find(row => row[config.countKey] > 0) || value.seasons[0];
        latest.current.onQueryChange({ seasonEndYear: String(selected.seasonEndYear) }, { replace: true });
      }
    }).catch(cause => { if (!controller.signal.aborted) setOptionsError(cause.message); });
    return () => controller.abort();
  }, [api, connected, kind, config.cardKey, config.countKey, revision]);

  useEffect(() => {
    if (!connected || !query.seasonEndYear || query.publicationId) return;
    const controller = new AbortController(); setPublicationsLoading(true); setPublicationsError('');
    const read = annual ? api.annualCardPublications : api.dailyCardPublications;
    read(publicationRequest(kind, query), controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.page !== request.page || value.pageSize !== request.pageSize || value.items.some(row => row[config.yearKey] !== Number(query.seasonEndYear) || (!annual && query.asOfDateExclusive && row.asOfDateExclusive !== query.asOfDateExclusive)))
        throw new Error('Yayın listesi seçilen sezon, kesim günü veya sayfayla eşleşmiyor.');
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (request.page > last) { latest.current.onQueryChange({ publicationPage: last }, { replace: true }); return; }
      setPublications({ key: publicationKey, value });
    }).catch(cause => { if (!controller.signal.aborted) setPublicationsError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setPublicationsLoading(false); });
    return () => controller.abort();
  }, [api, connected, annual, kind, config.yearKey, publicationKey, query.publicationId, revision]);

  useEffect(() => {
    if (!connected || !query.publicationId) return;
    const controller = new AbortController(); setPlayersLoading(true); setPlayersError('');
    const read = annual ? api.annualCardBatchPlayers : api.dailyCardBatchPlayers;
    read(query.publicationId, query.page, query.pageSize, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (!publishedPlayersMatch(kind, value, query)) throw new Error('Oyuncu listesi seçilen yayın, sezon veya kesim günüyle eşleşmiyor.');
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (query.page > last) { latest.current.onQueryChange({ page: last }, { replace: true }); return; }
      if (!query.seasonEndYear) { latest.current.onQueryChange({ seasonEndYear: String(value[config.yearKey]) }, { replace: true }); return; }
      setPlayers({ key: playersKey, value });
    }).catch(cause => { if (!controller.signal.aborted) setPlayersError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setPlayersLoading(false); });
    return () => controller.abort();
  }, [api, connected, kind, annual, config.yearKey, playersKey, revision]);

  const selectSeason = value => onQueryChange({ seasonEndYear: value, publicationId: null, [config.cardKey]: null, page: 1, publicationPage: 1, ...(!annual ? { asOfDateExclusive: '' } : {}) });
  const openPublication = row => onQueryChange({ publicationId: row.publicationId, [config.cardKey]: null, page: 1 });
  const backToPublications = () => onQueryChange({ publicationId: null, [config.cardKey]: null, page: 1 });
  if (!connected) return <p className="notice warning">Yayımlanmış kartları incelemek için backend bağlantısını yenileyin.</p>;
  return <div className="daily-cards-page card-archive-page">
    <div className="section-heading"><div><h2>{config.title}</h2><p className="muted small">Hazır yayınları seç, oyuncuları listele ve kartı incele. Kart değerleri hesaplanmış sürümleriyle korunur.</p></div><div className="form-actions"><button className="secondary-button" onClick={() => onNavigate(annual ? paths.annualCards : paths.dailyCards, { seasonEndYear: query.seasonEndYear })}>Üretim ekranına git</button><button className="text-button" onClick={() => { api.invalidatePlayerCardArchive?.(); setRevision(value => value + 1); }}>Arşivi yenile</button></div></div>
    {optionsError && <p className="notice danger" role="alert">{optionsError}</p>}
    <section className="panel" aria-labelledby={`${kind}-archive-selection-title`}><h3 id={`${kind}-archive-selection-title`}>Arşiv seçimi</h3><div className="form-grid">
      <label className="field">Sezon<select aria-label="Arşiv sezonu" value={query.seasonEndYear || ''} disabled={!options} onChange={event => selectSeason(event.target.value)}><option value="">Sezon seçin</option>{query.seasonEndYear && !options?.seasons.some(row => row.seasonEndYear === Number(query.seasonEndYear)) && <option value={query.seasonEndYear}>{season(query.seasonEndYear)}</option>}{options?.seasons.map(row => <option key={row.seasonEndYear} value={row.seasonEndYear}>{row.label || season(row.seasonEndYear)} · {integer(row[config.countKey])} yayın</option>)}</select></label>
      {!annual && <label className="field">Kesim günü<input type="date" value={query.asOfDateExclusive || ''} onChange={event => onQueryChange({ asOfDateExclusive: event.target.value, publicationPage: 1, publicationId: null, stateId: null, page: 1 })} /></label>}
    </div>{!annual && <p className="form-help">Kesim günü, kartın hangi gün öncesindeki maçları içerdiğini gösterir. Tarihsel veri setleri ayrı arşiv sekmesindedir.</p>}</section>
    {!query.publicationId ? <section className="panel" aria-labelledby={`${kind}-archive-publications-title`}><div className="section-heading"><h3 id={`${kind}-archive-publications-title`}>Yayımlanmış {annual ? 'sabit sezon' : 'günlük'} kartlar</h3></div>
      {publicationsError && <p className="notice danger" role="alert">{publicationsError}</p>}{publicationsLoading && <p className="muted" role="status">Yayınlar yükleniyor…</p>}
      {currentPublications?.items.length ? <><div className="table-scroll"><table className="games-table"><thead><tr>{!annual && <th>Kesim günü</th>}<th>Yayın</th><th>Oyuncu</th><th>Dışlanan maç</th><th>Sürüm</th><th>Yayın zamanı</th><th></th></tr></thead><tbody>{currentPublications.items.map(row => <tr key={row.publicationId}>{!annual && <td>{date(row.asOfDateExclusive)}</td>}<td>#{row.publicationId}{row.isExactHead && <small className="muted"> · etkin yayın</small>}</td><td>{integer(row.playerCount)}</td><td>{integer(row.excludedGameCount)}</td><td>{row.profileVersion}</td><td>{timestamp(row.publishedAt)}</td><td><button className="small-button" onClick={() => openPublication(row)}>Oyuncuları göster</button></td></tr>)}</tbody></table></div><Pagination data={currentPublications} loading={publicationsLoading} onPage={publicationPage => onQueryChange({ publicationPage })} onPageSize={publicationPageSize => onQueryChange({ publicationPageSize, publicationPage: 1 })} /></> : !publicationsLoading && <p className="empty">{query.seasonEndYear ? 'Bu seçimde yayımlanmış kart yok.' : 'Yayınları listelemek için sezon seçin.'}</p>}
    </section> : <section className="panel" aria-labelledby={`${kind}-archive-players-title`}><div className="section-heading"><div><h3 id={`${kind}-archive-players-title`}>Yayın #{query.publicationId} · Oyuncular</h3>{currentPlayers && <p className="muted small">{season(currentPlayers[config.yearKey])}{!annual && ` · ${date(currentPlayers.asOfDateExclusive)} öncesi`} · bu yayına sabitlenmiş kart sürümleri</p>}</div><button className="secondary-button" onClick={backToPublications}>Yayın listesine dön</button></div>
      {playersError && <p className="notice danger" role="alert">{playersError}</p>}{playersLoading && <p className="muted" role="status">Oyuncular yükleniyor…</p>}
      {currentPlayers && <><div className="table-scroll"><table className="games-table"><thead><tr><th>Oyuncu</th><th>Durum</th>{!annual && <th>Önceki sezon</th>}<th>Oynanan / gözlenen</th><th>Açıklama</th><th></th></tr></thead><tbody>{currentPlayers.items.map(row => <tr key={row[config.rowCardKey]}><td>{row.name}</td><td><Status value={row.status} /></td>{!annual && <td>{dailyStatusLabel(row.referenceStatus)}</td>}<td>{integer(row.gamesPlayed)} / {integer(row.gamesObserved)}</td><td>{integer(row.issueCount)}</td><td><button className="small-button" aria-haspopup="dialog" aria-label={`${row.name} kartını incele`} onClick={() => onQueryChange({ [config.cardKey]: row[config.rowCardKey] })}>Kartı incele</button></td></tr>)}</tbody></table></div><Pagination data={currentPlayers} loading={playersLoading} onPage={page => onQueryChange({ page, [config.cardKey]: null })} onPageSize={pageSize => onQueryChange({ pageSize, page: 1, [config.cardKey]: null })} /></>}
    </section>}
    <CardWorkspaceModal open={Boolean(detailId)} id={`${kind}-card-detail`} title={annual ? 'Sabit sezon kartı' : 'Günlük oyuncu kartı'} onClose={() => onQueryChange({ [config.cardKey]: null })}>
      {detailId && (!query.publicationId || currentPlayers
        ? <CardDetail key={`${kind}:${query.publicationId || 'standalone'}:${detailId}`} api={api} connected={connected} kind={kind} id={detailId} year={query.seasonEndYear} day={currentPlayers?.asOfDateExclusive || query.asOfDateExclusive} publicationId={query.publicationId} />
        : playersError ? <p className="notice danger" role="alert">{playersError}</p>
          : <p className="empty" role="status">Seçilen yayın doğrulanıyor…</p>)}
    </CardWorkspaceModal>
  </div>;
}
