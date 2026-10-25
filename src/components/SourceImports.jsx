import { useEffect, useMemo, useRef, useState } from 'react';
import { date, scope, season } from '../format.js';
import { paths } from '../routes.js';
import { applySourceSuggestions, createSourceImportEditor, providerLabel, reconcileSourceImportEditor, sourceImportLabel,
  sourceImportFinished, sourceImportLabels, sourceResolveRequest, storeSourceImportEditor, subscribeSourceImportEditor, turkeyTime } from '../sourceImports.js';
import Pagination from './Pagination.jsx';
import NbaSourceData from './NbaSourceData.jsx';

function PlayerMapping({ row, editor, change, terminal }) {
  const knownBref = row.playerId ? row.candidates.find(candidate => candidate.id === row.playerId)?.code : null;
  return <div className="source-player-mapping"><label>{row.name} <small>NBA #{row.sourcePlayerId}</small>
    <select disabled={terminal || Boolean(row.playerId)} value={editor.players[row.sourcePlayerId] || ''} onChange={event => change({ players: { ...editor.players, [row.sourcePlayerId]: event.target.value } })}>
      <option value="">Oyuncu seçin</option>
      {row.playerId && !row.candidates.some(candidate => candidate.id === row.playerId) && <option value={`player:${row.playerId}`}>Eşleşmiş oyuncu #{row.playerId}</option>}
      {row.candidates.map(candidate => <option key={candidate.id} value={`player:${candidate.id}`}>{candidate.name}{candidate.code ? ` · BRef ${candidate.code}` : ''} · oyuncu #{candidate.id}</option>)}
      <option value="new">Yeni oyuncu oluştur</option>
    </select></label>
    {knownBref ? <small>Mevcut BRef kimliği: {knownBref}</small> : <><label><span className="small">BRef oyuncu kimliği (isteğe bağlı)</span>
      <input type="text" value={editor.brefPlayerIds?.[row.sourcePlayerId] || ''} maxLength={32} placeholder="Örn. jamesle01" aria-label={`${row.name} BRef oyuncu kimliği`} onChange={event => change({ brefPlayerIds: { ...editor.brefPlayerIds, [row.sourcePlayerId]: event.target.value } })} />
      </label><small>Yalnız doğruladığınız BRef kimliğini girin; isimden kimlik üretilmez.</small></>}
  </div>;
}

export default function SourceImports({ api, connected, query, onQueryChange, onNavigate, draftCache }) {
  const id = query.importId;
  const localCache = useRef(new Map());
  const cache = draftCache || localCache.current;
  const [editor, setEditor] = useState(() => cache.get(id) || null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState('');
  const [listError, setListError] = useState('');
  const [revision, setRevision] = useState(0);
  const [reloadConfirm, setReloadConfirm] = useState(false);
  const heading = useRef(null), focusedId = useRef(null);
  const activeId = useRef(id), mounted = useRef(false);
  activeId.current = id;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const filters = useMemo(() => ({ status: query.importStatus, page: query.importPage, pageSize: query.importPageSize }), [query.importStatus, query.importPage, query.importPageSize]);
  useEffect(() => {
    setEditor(cache.get(id) || null); setReloadConfirm(false);
    return subscribeSourceImportEditor(cache, id, setEditor);
  }, [cache, id]);
  useEffect(() => {
    setData(null); setListError('');
    if (!connected) { setListLoading(false); return; }
    const controller = new AbortController(); setListLoading(true);
    api.sourceImports(filters, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (filters.page > last) { onQueryChange({ importPage: last }, { replace: true }); return; }
      setData(value);
    }).catch(cause => { if (!controller.signal.aborted) setListError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setListLoading(false); });
    return () => controller.abort();
  }, [api, connected, filters, onQueryChange, revision]);
  useEffect(() => {
    setError('');
    if (!id || !connected) { setLoading(false); return; }
    const controller = new AbortController();
    const baseline = cache.get(id)?.detail;
    setLoading(true);
    api.sourceImport(id, controller.signal).then(detail => {
      if (controller.signal.aborted) return;
      const current = cache.get(id);
      // A read started before a successful resolve must not replace the new version.
      if (current?.detail !== baseline && current?.detail.summary.version > detail.summary.version) return;
      storeSourceImportEditor(cache, id, reconcileSourceImportEditor(current, detail));
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, id, cache, revision]);
  const current = editor?.detail.summary.importId === id ? editor : null;
  const detail = current?.detail;
  const busy = Boolean(current?.pending);
  const terminal = Boolean(detail && sourceImportFinished(detail.summary.status));
  const editable = Boolean(connected && detail && !loading && !busy && !current.serverUpdate);
  const hasAlias = Object.values(current?.brefPlayerIds || {}).some(value => value.trim());
  useEffect(() => {
    if (!detail || focusedId.current === id) return;
    heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: 'start' }); focusedId.current = id;
  }, [detail, id]);
  function change(patch) {
    const latest = cache.get(id);
    if (!latest || latest.pending) return;
    storeSourceImportEditor(cache, id, { ...latest, ...patch, dirty: true, error: '', message: '' });
  }
  function reload() {
    const latest = cache.get(id);
    if (!latest || latest.pending) return;
    storeSourceImportEditor(cache, id, createSourceImportEditor(latest.serverUpdate || latest.detail));
    setReloadConfirm(false); setRevision(value => value + 1);
  }
  async function resolve(event) {
    event.preventDefault();
    const submitted = cache.get(id);
    if (!submitted || submitted.pending) return;
    let body;
    try { body = sourceResolveRequest(submitted); }
    catch (cause) { storeSourceImportEditor(cache, id, { ...submitted, error: cause.message }); return; }
    storeSourceImportEditor(cache, id, { ...submitted, pending: true, error: '', message: '' });
    try {
      const result = await api.resolveSourceImport(id, body);
      storeSourceImportEditor(cache, id, { ...createSourceImportEditor(result), message: sourceImportFinished(result.summary.status) ? 'Kaynak kaydı işlendi. Kullanılan veriyi Box-Scores sayfasından kontrol edebilirsiniz.' : 'Eşleştirmeler kaydedildi. Kaynak farkları aşağıda inceleme için korunuyor.' });
      if (mounted.current && activeId.current === id) setRevision(value => value + 1);
    } catch (cause) {
      const latest = cache.get(id);
      storeSourceImportEditor(cache, id, { ...latest, pending: false, error: cause.message });
      if (cause.status === 409) {
        try { const latest = await api.sourceImport(id); storeSourceImportEditor(cache, id, reconcileSourceImportEditor(cache.get(id), latest)); }
        catch { /* Keep the local mappings and original conflict. */ }
      }
    }
  }
  return <section className="panel" aria-labelledby="source-imports-title">
    <div className="section-heading"><div><h2 id="source-imports-title">NBA kaynak kayıtları</h2><p className="muted small">Kaynak kimliklerini eşleştirin ve mevcut verilerle farkları inceleyin. İsim benzerliği otomatik eşleştirme veya onay değildir.</p></div><button className="text-button" disabled={!connected || listLoading || busy} onClick={() => setRevision(value => value + 1)}>Listeyi yenile</button></div>
    <label className="source-status-filter">Durum<select value={query.importStatus} onChange={event => onQueryChange({ importStatus: event.target.value, importPage: 1 })}><option value="">Tümü</option>{Object.entries(sourceImportLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    {listError && <p className="notice danger" role="alert">{listError}</p>}{listLoading && <p role="status">Kaynak kayıtları yükleniyor…</p>}
    {data?.items.length > 0 && <div className="table-scroll"><table className="games-table" aria-label="NBA kaynak kayıtları"><thead><tr><th>NBA maç günü</th><th>Maç</th><th>Skor</th><th>Durum</th><th></th></tr></thead><tbody>{data.items.map(row => <tr key={row.importId} className={id === row.importId ? 'selected-row' : ''}><td>{date(row.gameDate)}</td><td>{row.awayTeam} – {row.homeTeam}</td><td>{row.awayScore} – {row.homeScore}</td><td><span className={`badge ${sourceImportFinished(row.status) ? 'success' : 'warning'}`}>{sourceImportLabel(row.status)}</span></td><td><button className="small-button" onClick={() => onQueryChange({ importId: row.importId })}>İncele</button></td></tr>)}</tbody></table></div>}
    {!listLoading && data?.items.length === 0 && <p className="empty">Bu durumda NBA kaynak kaydı yok.</p>}
    <Pagination data={data} loading={listLoading} onPage={importPage => onQueryChange({ importPage })} onPageSize={importPageSize => onQueryChange({ importPageSize, importPage: 1 })} />
    {loading && <p role="status">Kaynak kaydı yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    {detail && <section className="source-import-detail" aria-labelledby="source-import-title"><div className="section-heading"><div><h3 id="source-import-title" ref={heading} tabIndex={-1}>{detail.summary.awayTeam} – {detail.summary.homeTeam} · {date(detail.summary.gameDate)}</h3><p className="muted small">{providerLabel(detail.summary.provider)} · {season(detail.summary.seasonEndYear)} · Kaynak kayıt #{id} · v{detail.summary.version} · {sourceImportLabel(detail.summary.status)}</p></div>{detail.summary.gameId && <button className="secondary-button" onClick={() => onNavigate(paths.boxScores, { gameId: detail.summary.gameId })}>Box-score’u aç</button>}</div>
      <p className="muted small"><a href={detail.summary.sourceUrl} target="_blank" rel="noreferrer">Kaynak sayfa</a> · Çekilme zamanı (Türkiye saati): {turkeyTime(detail.summary.fetchedAt)}{detail.summary.note && ` · ${detail.summary.note}`}</p>
      {detail.hasApprovedReview && <p className="notice warning">Bu maçta onaylı manuel düzeltme var. NBA kaynak verileri bu onayı değiştiremez; kaynak farklarını yayımlama kapalıdır.</p>}
      {current.serverUpdate && <div className="notice warning" role="alert">Kaynak kaydı sunucuda v{current.serverUpdate.summary.version} sürümüne geçti. Yerel eşleştirmeler korunuyor. Güncel kaydı yükleyip kontrol edin.</div>}
      {current.dirty && <p className="notice small">Kaydedilmemiş eşleştirmeler bu uygulamada korunuyor. Sekmeyi kapatmak veya yenilemek bunları kaybettirebilir.</p>}
      <details className="source-detail"><summary>NBA kaynak değerleri · salt okunur</summary><NbaSourceData source={detail.source} /></details>
      {detail.differences.length > 0 && <section className="source-differences"><h4>Kaynak farkları · {detail.differences.length}</h4><p className="form-help">Mevcut kullanılan değer ile gelen NBA değeri karşılaştırılır. Eşleştirmeler kaydedilince fark listesi yeniden hesaplanır.</p><div className="table-scroll"><table className="stats-table" aria-label="Mevcut veri ve NBA kaynak farkları"><thead><tr><th>Takım / oyuncu</th><th>Dönem</th><th>Veri</th><th>Alan</th><th>Mevcut</th><th>NBA.com</th></tr></thead><tbody>{detail.differences.map((row, index) => <tr key={index}><th>{row.playerId ? detail.players.find(player => player.playerId === row.playerId || player.candidates.some(candidate => candidate.id === row.playerId))?.name || `Oyuncu #${row.playerId}` : detail.teams.find(team => team.teamSeasonId === row.teamSeasonId || team.candidates.some(candidate => candidate.id === row.teamSeasonId))?.name || `Takım #${row.teamSeasonId}`}</th><td>{scope(row.scopeNo)}</td><td>{row.dataset}</td><td>{row.field}</td><td>{row.existingValue ?? '—'}</td><td>{row.incomingValue ?? '—'}</td></tr>)}</tbody></table></div></section>}
      <form onSubmit={resolve}>
        <div className="section-heading"><h4>Kimlik eşleştirmeleri</h4><button type="button" className="secondary-button" disabled={!editable || terminal} onClick={() => storeSourceImportEditor(cache, id, applySourceSuggestions(current))}>Tek adaylı önerileri uygula</button></div>
        <p className="form-help">Her NBA kimliği için açık seçim gerekir. Yeni oyuncu seçeneği ayrı bir oyuncu oluşturur; franchise seçimi seçili sezonda takım kaydı oluşturur.</p>
        <fieldset disabled={!editable || terminal}><legend>Takımlar</legend><div className="source-mappings">{detail.teams.map(row => <label key={row.sourceTeamId}>{row.name} <small>NBA #{row.sourceTeamId}</small><select disabled={Boolean(row.teamSeasonId)} value={current.teams[row.sourceTeamId] || ''} onChange={event => change({ teams: { ...current.teams, [row.sourceTeamId]: event.target.value } })}><option value="">Takım / franchise seçin</option>{row.teamSeasonId && !row.candidates.some(candidate => candidate.id === row.teamSeasonId) && <option value={`team:${row.teamSeasonId}`}>Eşleşmiş takım/sezon #{row.teamSeasonId}</option>}{row.candidates.map(candidate => <option key={`team:${candidate.id}`} value={`team:${candidate.id}`}>{candidate.name}{candidate.code ? ` · ${candidate.code}` : ''} · takım/sezon #{candidate.id}</option>)}<optgroup label={`${season(detail.summary.seasonEndYear)} için takım oluştur`}>{detail.franchises.map(candidate => <option key={candidate.id} value={`franchise:${candidate.id}`}>{candidate.name}{candidate.code ? ` · ${candidate.code}` : ''} · franchise #{candidate.id}</option>)}</optgroup></select></label>)}</div></fieldset>
        <fieldset disabled={!editable}><legend>Oyuncular</legend><div className="source-mappings">{detail.players.map(row => <PlayerMapping key={row.sourcePlayerId} row={row} editor={current} change={change} terminal={terminal} />)}</div></fieldset>
        {terminal && <p className="form-help">Bu kayıt işlenmiş. Yalnız boş BRef kimliklerini açık seçim ve gerekçeyle ekleyebilirsiniz; maç istatistikleri yeniden yayımlanmaz.</p>}
        <label className="review-reason">Eşleştirme / kaynak seçimi gerekçesi<textarea value={current.reason} maxLength={2000} disabled={!editable} onChange={event => change({ reason: event.target.value })} /></label>
        {detail.differences.length > 0 && <label className="source-publish"><input type="checkbox" checked={current.publishConflicts && !detail.hasApprovedReview} disabled={!editable || detail.hasApprovedReview} onChange={event => change({ publishConflicts: event.target.checked })} />Farkları inceledim; gelen NBA değerlerini kullanılan veriye yayımla</label>}
        {current.error && <p className="notice danger" role="alert">{current.error}</p>}{current.message && <p className="notice" role="status">{current.message}</p>}
        <div className="review-actions"><button type="button" className="secondary-button" disabled={busy || !connected} onClick={() => current.dirty ? setReloadConfirm(true) : reload()}>Güncel kaydı yükle</button><button type="submit" className="primary-button" disabled={!editable || !current.reason.trim() || terminal && !hasAlias}>{busy ? 'Kaydediliyor…' : terminal ? 'BRef kimliklerini kaydet' : current.publishConflicts ? 'Eşleştirmeleri ve NBA değerlerini onayla' : 'Eşleştirmeleri kaydet ve kontrol et'}</button></div>
        {reloadConfirm && <div className="notice warning" role="region" aria-label="Kaynak eşleştirme taslağını bırakma onayı"><p>Kaydedilmemiş eşleştirme seçimleri ve gerekçe bırakılacak.</p><button type="button" className="secondary-button" onClick={() => setReloadConfirm(false)}>Vazgeç</button> <button type="button" className="primary-button" onClick={reload}>Yerel seçimleri bırak ve yükle</button></div>}
      </form>
    </section>}
  </section>;
}
