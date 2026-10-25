import { useEffect, useMemo, useRef, useState } from 'react';
import { date, scope, season as seasonLabel } from '../format.js';
import { buildEdits, confirmedReviewChecks, editKey, issueLabels, localIssues, reviewChecklist, reviewFields, reviewIssueKey, reviewLabels, planReviewRowUpdate } from '../reviews.js';
import { createReviewEditorState, isReviewDraftDirty, reconcileReviewEditor } from '../reviewDraftCache.js';
import Pagination from './Pagination.jsx';

const normalizePlayerName = value => String(value || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').trim().replace(/\s+/g, ' ');

// Clearing a number is a typing step, not a request to erase a known statistic.
function ReviewStatInput({ value, disabled, label, onChange }) {
  const [cleared, setCleared] = useState(false);
  useEffect(() => { setCleared(false); }, [value, disabled]);
  return <input type="number" min="0" max="2147483647" step="1" value={cleared ? '' : value ?? ''} disabled={disabled}
    aria-label={label} onBlur={() => setCleared(false)} onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur(); }}
    onChange={event => {
      if (event.target.value === '') { setCleared(true);return; }
      setCleared(false);onChange(event.target.value);
    }} />;
}

function IssueList({ issues, detail }) {
  return <ul className="review-issues">{issues.map((issue, i) => <li key={i}>
    {issue.teamSeasonId > 0 && <strong>{detail.teamNames[issue.teamSeasonId]}{issue.playerId ? ` · ${detail.playerNames[issue.playerId]}` : ''} · {scope(issue.scopeNo)} · </strong>}
    {issueLabels[issue.code] || issue.code}{issue.field && ` (${issue.field.toUpperCase()})`}
    {issue.expected != null && ` · Beklenen: ${issue.expected} · Mevcut: ${issue.actual ?? '—'}`}
  </li>)}</ul>;
}
export default function DataReviews({ api, connected, query, onQueryChange, onNavigate, draftCache, onChanged }) {
  const listQuery = useMemo(() => ({ seasonEndYear: query.seasonEndYear, team: query.team,
    fromDate: query.fromDate, toDate: query.toDate, status: query.status, page: query.page, pageSize: query.pageSize }),
  [query.seasonEndYear, query.team, query.fromDate, query.toDate, query.status, query.page, query.pageSize]);
  const [filters, setFilters] = useState(listQuery);
  const [page, setPage] = useState(null);
  const id = query.reviewId;
  const [detail, setDetail] = useState(null);
  const [working, setWorking] = useState(null);
  const [checks, setChecks] = useState([]);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [reloadConfirm, setReloadConfirm] = useState(false);
  const [serverUpdate, setServerUpdate] = useState(null);
  const [reason, setReason] = useState('');
  const [reviewer, setReviewer] = useState('');
  const [scopeNo, setScopeNo] = useState(0);
  const [playerName, setPlayerName] = useState('');
  const [expandedTeams, setExpandedTeams] = useState({});
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [listError, setListError] = useState('');
  const [options, setOptions] = useState({ seasons: [], teams: [] });
  const [optionsError, setOptionsError] = useState('');
  const localCache = useRef(new Map());
  const cache = draftCache || localCache.current;
  const snapshot = useRef(null);
  const detailHeading = useRef(null);
  const focusedReview = useRef(null);
  const activeId = useRef(id);
  const latestQuery = useRef(query);
  latestQuery.current = query;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  activeId.current = id;
  snapshot.current = detail && working ? { version: detail.summary.version, detail, working, checks, reason, reviewer,
    scopeNo, playerName, expandedTeams, serverUpdate } : null;
  function persist(editor) {
    if (editor?.detail) cache.set(editor.detail.summary.reviewId, { ...editor, dirty: isReviewDraftDirty(editor) });
  }
  // Cache belongs to App and remains available when this page is unmounted.
  useEffect(() => { persist(snapshot.current); }, [detail, working, checks, reason, reviewer, scopeNo, playerName, expandedTeams, serverUpdate, cache]);
  useEffect(() => {
    if (!id) { focusedReview.current = null; return; }
    if (detail?.summary.reviewId !== id || focusedReview.current === id) return;
    detailHeading.current?.focus({ preventScroll: true });
    detailHeading.current?.scrollIntoView({ block: 'start' });
    focusedReview.current = id;
  }, [id, detail]);
  useEffect(() => () => { persist(snapshot.current); }, [cache]);
  useEffect(() => { setFilters(listQuery); }, [listQuery]);
  useEffect(() => {
    if (!connected) { setListLoading(false); return; }
    const c = new AbortController();setListError('');setListLoading(true);
    api.reviews(listQuery, c.signal).then(value => {
      if (c.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (listQuery.page > last) { onQueryChange({ ...latestQuery.current, page: last }); return; }
      setPage(value);
    }).catch(e => { if (!c.signal.aborted) setListError(e.message); }).finally(() => { if (!c.signal.aborted) setListLoading(false); });
    return () => c.abort();
  }, [api, connected, listQuery, revision]);
  useEffect(() => {
    if (!connected) return;
    const c = new AbortController();setOptionsError('');
    api.reviewFilterOptions({ seasonEndYear: filters.seasonEndYear }, c.signal).then(value => { if (!c.signal.aborted) setOptions(value); })
      .catch(e => { if (!c.signal.aborted) setOptionsError(e.message); });
    return () => c.abort();
  }, [api, connected, filters.seasonEndYear, revision]);
  function restore(editor) {
    setResetConfirm(false);setReloadConfirm(false);setDetail(editor.detail);setWorking(editor.working);
    setChecks(editor.checks);setReason(editor.reason);setReviewer(editor.reviewer);setScopeNo(editor.scopeNo);
    setPlayerName(editor.playerName);setExpandedTeams(editor.expandedTeams);setServerUpdate(editor.serverUpdate || null);
  }
  useEffect(() => {
    persist(snapshot.current);
    setDetail(null);setWorking(null);setChecks([]);setResetConfirm(false);setReloadConfirm(false);setServerUpdate(null);
    setError('');setMessage('');setScopeNo(0);setPlayerName('');setExpandedTeams({});setLoading(false);
    if (!id) return;
    const saved = cache.get(id);
    if (saved) restore(saved);
    if (!connected) return;
    const c = new AbortController();setLoading(true);
    api.review(id, c.signal).then(value => {
      if (c.signal.aborted) return;
      const current = snapshot.current?.detail.summary.reviewId === id ? snapshot.current : cache.get(id);
      const resolved = reconcileReviewEditor(current, value);
      restore(resolved.editor);setServerUpdate(resolved.stale);
    }).catch(e => { if (!c.signal.aborted) setError(e.message); })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [api, connected, id, cache]);
  const periodPlayers = useMemo(() => working?.playerBoxScores.filter(row => row.scopeNo === scopeNo) || [], [working, scopeNo]);
  const filteredPlayers = useMemo(() => {
    const name = normalizePlayerName(playerName);
    return periodPlayers.filter(row => normalizePlayerName(detail?.playerNames[row.playerId]).includes(name));
  }, [periodPlayers, detail, playerName]);
  const issues = useMemo(() => working ? localIssues(working) : [], [working]);
  const edits = useMemo(() => working && detail ? buildEdits(detail.source, working) : [], [working, detail]);
  const checklist = useMemo(() => working && detail ? reviewChecklist(detail.checklist || [], working, checks) : [], [working, detail, checks]);
  const checklistKeys = new Set(checklist.map(item => item.key));
  const extraIssues = issues.filter(issue => !checklistKeys.has(reviewIssueKey(issue)));
  const checkedCount = checklist.filter(item => item.checked).length;
  const changedKeys = new Set(edits.map(editKey));
  const editable = connected && !serverUpdate && !loading && detail?.summary.isCurrent && ['pending', 'draft'].includes(detail.summary.status);
  const canReset = editable && (detail.summary.status === 'draft' || edits.length > 0 || checks.length > 0 || reason.trim() || reviewer.trim());
  const dirty = isReviewDraftDirty(snapshot.current);
  async function action(kind) {
    const requestedId = id;
    setBusy(true);setError('');setMessage('');
    try {
      const request = { version: detail.summary.version, edits, reason, reviewer, checks: confirmedReviewChecks(checklist) };
      const result = kind === 'draft' ? await api.saveReview(id, request) : kind === 'approve' ? await api.approveReview(id, request)
        : kind === 'reset' ? await api.resetReview(id, detail.summary.version)
        : kind === 'reload' ? await api.review(id) : await api.reopenReview(id, detail.summary.version);
      const editor = createReviewEditorState(result, snapshot.current?.detail.summary.reviewId === requestedId ? snapshot.current : cache.get(requestedId));
      cache.set(result.summary.reviewId, { ...editor, dirty: false });
      if (!mounted.current || activeId.current !== requestedId) return;
      restore(editor);if (result.summary.reviewId !== id) onQueryChange({ ...query, reviewId: result.summary.reviewId });
      setRevision(x => x + 1);onChanged?.();
      setMessage(kind === 'approve' ? 'Düzeltmeler onaylandı ve istatistiklere aktarıldı.' : kind === 'draft' ? 'Taslak kaydedildi. İstatistikler değişmedi.' : kind === 'reset' ? 'Taslak sıfırlandı. Orijinal kaynak değerlerine dönüldü; kontrol işaretleri ve açıklamalar temizlendi.' : 'Güncel kayıt açıldı.');
    } catch (e) {
      if (!mounted.current || activeId.current !== requestedId) return;
      setError(e.message);
      if (e.status === 409) {
        try { const latest = await api.review(requestedId); if (mounted.current && activeId.current === requestedId) setServerUpdate(latest); }
        catch { /* Keep the editable snapshot and original conflict message. */ }
      }
    } finally { if (mounted.current) setBusy(false); }
  }
  function changeCell(row, field, text) {
    try {
      const { batch: next, notices } = planReviewRowUpdate(working, row, field, Number(text));
      setWorking(next);
      setChecks(confirmedReviewChecks(reviewChecklist(detail.checklist || [], next, checks)));
      setError('');setMessage(notices.join(' '));
    }
    catch (e) { setError(e.message); }
  }
  function renderRows(rows, key, first) {
    return <div className="table-scroll"><table className="stats-table review-table" aria-label={first}>
      <thead><tr><th>{first}</th>{reviewFields.map(f => <th key={f}>{f.toUpperCase()}</th>)}</tr></thead><tbody>
        {rows.map(row => {
          const original = detail.source[key].find(x => x.teamSeasonId === row.teamSeasonId && x.playerId === row.playerId && x.scopeNo === row.scopeNo);
          const name = row.playerId ? detail.playerNames[row.playerId] : detail.teamNames[row.teamSeasonId];
          return <tr key={`${row.teamSeasonId}:${row.playerId ?? 'team'}:${row.scopeNo}`}><th>{name}</th>{reviewFields.map(field => {
            const edited = changedKeys.has(editKey({ ...row, field }));
            const flagged = issues.some(x => x.teamSeasonId === row.teamSeasonId && (x.playerId ?? null) === (row.playerId ?? null) && x.scopeNo === row.scopeNo && x.field === field);
            return <td key={field} className={edited ? 'review-edited' : flagged ? 'invalid-stat' : ''}>
              <ReviewStatInput value={row[field]} disabled={!editable || busy}
                label={`${name} ${scope(scopeNo)} ${field.toUpperCase()}`} onChange={text => changeCell(row, field, text)} />
              <small title="Orijinal kaynak değeri">Kaynak: {original[field] ?? '—'}</small>
            </td>;
          })}</tr>;
        })}
      </tbody></table></div>;
  }
  return <section className="panel" aria-labelledby="reviews-title">
    <div className="section-heading"><div><h2 id="reviews-title">Review · Veri İnceleme</h2><p className="muted small">Line-score esas alınır. Düzeltmeler onaylanana kadar taslakta kalır.</p></div>
      <button className="text-button" disabled={busy || !connected} onClick={() => setRevision(x => x + 1)}>Listeyi yenile</button></div>
    <form className="review-filters" onSubmit={e => { e.preventDefault();setPage(null);onQueryChange({ ...query, ...filters, page: 1, pageSize: query.pageSize, reviewId: null }); }}>
      <label>Sezon<select value={filters.seasonEndYear} onChange={e => setFilters({ ...filters, seasonEndYear: e.target.value })}><option value="">Tümü</option>
        {filters.seasonEndYear && !options.seasons.some(item => item.seasonEndYear === Number(filters.seasonEndYear)) && <option value={filters.seasonEndYear}>{seasonLabel(filters.seasonEndYear)}</option>}
        {options.seasons.map(item => <option key={item.seasonEndYear} value={item.seasonEndYear}>{item.label}</option>)}</select></label>
      <label>Takım<input value={filters.team} maxLength="100" list="review-team-options" placeholder="Takım adı veya kodu" onChange={e => setFilters({ ...filters, team: e.target.value })} /></label>
      <datalist id="review-team-options">{[...new Map(options.teams.map(team => [team.brefCode, team])).values()].map(team => <option key={team.brefCode} value={team.brefCode}>{team.name}</option>)}</datalist>
      <label>Başlangıç · NBA maç günü<input type="date" value={filters.fromDate} onChange={e => setFilters({ ...filters, fromDate: e.target.value })} /></label>
      <label>Bitiş · NBA maç günü<input type="date" value={filters.toDate} onChange={e => setFilters({ ...filters, toDate: e.target.value })} /></label>
      <label>Durum<select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })}><option value="">Tümü</option>{['pending', 'draft', 'approved'].map(s => <option key={s} value={s}>{reviewLabels[s]}</option>)}</select></label>
      <button className="secondary-button" disabled={busy || !connected}>Filtrele</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => {
        setPage(null);onQueryChange({ seasonEndYear: '', team: '', fromDate: '', toDate: '', status: '', page: 1, pageSize: query.pageSize, reviewId: null });
      }}>Filtreleri temizle</button>
    </form>
    {optionsError && <p className="notice warning" role="alert">Filtre seçenekleri yüklenemedi: {optionsError}</p>}
    {listError && <p className="notice danger" role="alert">{listError}</p>}
    {listLoading && <p role="status">İnceleme listesi yükleniyor…</p>}
    {page && <><div className="table-scroll"><table className="games-table"><thead><tr><th>Tarih</th><th>Maç</th><th>Skor</th><th>Durum</th><th></th></tr></thead><tbody>
      {page.items.map(item => <tr key={item.reviewId} className={id === item.reviewId ? 'selected-row' : ''}><td>{date(item.gameDate)}</td><td>{item.awayTeam} – {item.homeTeam}</td><td>{item.awayScore} – {item.homeScore}</td><td>{reviewLabels[item.status]}</td>
        <td><button className="small-button" disabled={busy} onClick={() => onQueryChange({ ...query, reviewId: item.reviewId })}>İncele</button></td></tr>)}
    </tbody></table></div>{page.items.length === 0 && <p className="empty">Bu filtrelerde inceleme kaydı yok. Önceki hatalı maçlar yeniden çekildiğinde burada listelenir.</p>}
      <Pagination data={page} loading={busy || listLoading || !connected}
        onPage={value => onQueryChange({ ...query, page: value })}
        onPageSize={value => onQueryChange({ ...query, page: 1, pageSize: value })} /></>}
    {loading && <p role="status">İnceleme yükleniyor…</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
    {message && <p className="notice" role="status">{message}</p>}
    {serverUpdate && <div className="notice warning" role="alert"><strong>Sunucudaki inceleme değişti.</strong>
      <p>Ekrandaki kaydedilmemiş düzenlemeler v{detail?.summary.version} sürümüne ait; sunucuda v{serverUpdate.summary.version} · {reviewLabels[serverUpdate.summary.status] || serverUpdate.summary.status} var. Yerel düzenlemeler korunuyor. Güncel sürüm yüklenene kadar kaydetme ve onay kapalıdır.</p>
      <button className="secondary-button" disabled={busy || !connected} onClick={() => setReloadConfirm(true)}>Sunucudaki sürümü yükle</button></div>}
    {dirty && <p className="notice small" role="status">Kaydedilmemiş düzenlemeler bu açık uygulamada korunuyor. Sekmeyi kapatmak veya sayfayı yeniden yüklemek bunları kaybettirebilir.</p>}
    {detail && working && <div className="review-detail">
      <div className="section-heading"><h3 ref={detailHeading} tabIndex={-1}>{detail.summary.awayTeam} – {detail.summary.homeTeam} · {date(detail.summary.gameDate)}</h3><span className="badge neutral">{reviewLabels[detail.summary.status]} · v{detail.summary.version}</span>
        {onNavigate && <button className="text-button" onClick={() => onNavigate('/list/box-scores', { gameId: detail.summary.gameId })}>Box-score’u aç</button>}</div>
      <p className="muted small">Kaynak snapshot #{detail.sourceSnapshotId} · <a href={detail.source.game.sourceUrl} target="_blank" rel="noreferrer">Kaynak sayfa</a></p>
      <details><summary>İlk tespit edilen sorunlar · {detail.issues.length}</summary><IssueList issues={detail.issues} detail={detail} /></details>
      <h4>Güvenilir çeyrek skorları</h4><div className="table-scroll"><table className="line-table"><thead><tr><th>Takım</th>{working.gameScopes.filter(x => x.scopeNo > 0).map(x => <th key={x.scopeNo}>{scope(x.scopeNo)}</th>)}<th>Maç</th></tr></thead><tbody>
        {working.gameTeams.map(team => <tr key={team.teamSeasonId}><th>{detail.teamNames[team.teamSeasonId]}</th>{working.gameScopes.filter(x => x.scopeNo > 0).map(x => <td key={x.scopeNo}>{working.lineScores.find(l => l.teamSeasonId === team.teamSeasonId && l.scopeNo === x.scopeNo)?.pts ?? '—'}</td>)}<td>{team.reportedScore}</td></tr>)}
      </tbody></table></div>
      <div className="scope-buttons">{working.gameScopes.map(x => <button key={x.scopeNo} className={`scope-button ${scopeNo === x.scopeNo ? 'active' : ''}`} aria-pressed={scopeNo === x.scopeNo} onClick={() => setScopeNo(x.scopeNo)}>{scope(x.scopeNo)}</button>)}</div>
      <p className="muted small">Oyuncu değeri değişince aynı alanın takım toplamı fark kadar güncellenir. Periyot düzenlemesi oyuncunun ve takımın maç toplamına da yansır. Maç toplamındaki düzenleme çeyreklere dağıtılmaz. Line-score sabittir. Şut ve sayı gibi diğer alanlar ayrıca kontrol edilir; mevcut tutarsızlıklar korunabilir.</p>
      <p className="muted small">Bilinen sayıyı silip yenisini yazabilirsiniz; boş bırakırsanız son geçerli değer korunur. Takım satırını doğrudan düzenlemek yalnızca o hücreyi değiştirir.</p>
      <h4>Takım toplamları · {scope(scopeNo)}</h4>{renderRows(working.teamBoxScores.filter(x => x.scopeNo === scopeNo), 'teamBoxScores', 'Takım')}
      <p className="muted small">Takım top kayıpları oyuncuya yazılmayan kayıpları da içerebilir. Takımın maç TOV değeri ile oyuncu veya çeyrek toplamının farklı olması tek başına hata sayılmaz.</p>
      <div className="review-player-filter">
        <label htmlFor="review-player-name">Oyuncu adı
          <input id="review-player-name" type="search" value={playerName} placeholder="Örn. Alperen Şengün"
            onChange={event => setPlayerName(event.target.value)} aria-describedby="review-player-filter-summary" />
        </label>
        <button type="button" className="text-button" disabled={!playerName} onClick={() => setPlayerName('')}>Oyuncu filtresini temizle</button>
        <p id="review-player-filter-summary" className="muted small" role="status">{filteredPlayers.length} / {periodPlayers.length} oyuncu eşleşiyor · {scope(scopeNo)}</p>
      </div>
      {working.gameTeams.map(team => {
        const open = expandedTeams[team.teamSeasonId] !== false;
        const rows = filteredPlayers.filter(row => row.teamSeasonId === team.teamSeasonId);
        const hasPeriodPlayers = periodPlayers.some(row => row.teamSeasonId === team.teamSeasonId);
        const headingId = `review-team-heading-${team.teamSeasonId}`;
        const contentId = `review-team-players-${team.teamSeasonId}`;
        return <section className="review-player-team" key={team.teamSeasonId} aria-labelledby={headingId}>
          <h4><button id={headingId} type="button" className="review-team-toggle" aria-expanded={open} aria-controls={contentId}
            onClick={() => setExpandedTeams(current => ({ ...current, [team.teamSeasonId]: !(current[team.teamSeasonId] ?? true) }))}>
            <span><span aria-hidden="true">{open ? '▾' : '▸'}</span> {detail.teamNames[team.teamSeasonId]} · Oyuncular</span>
            <span className="muted small">{rows.length} oyuncu · {open ? 'Gizle' : 'Göster'}</span>
          </button></h4>
          <div id={contentId} hidden={!open}>
            {rows.length ? renderRows(rows, 'playerBoxScores', `${detail.teamNames[team.teamSeasonId]} oyuncuları`)
              : <p className="empty">{hasPeriodPlayers ? 'Bu takımda aramayla eşleşen oyuncu yok.' : 'Bu dönem için oyuncu istatistiği yok.'}</p>}
          </div>
        </section>;
      })}
      <aside className={`notice ${issues.length ? 'warning' : ''}`} aria-label="Düzeltme kontrolleri">
        <strong>{issues.length ? `${issues.length} tutarsızlık kaldı` : 'İstatistik kontrolleri tutarlı'}</strong>
        <p>{checkedCount} / {checklist.length} madde kontrol edildi. Giderilen maddeler listede kalır.</p>
        <ul className="review-checklist">{checklist.map(item => {
          const subject = item.issue.teamSeasonId > 0 ? `${detail.teamNames[item.issue.teamSeasonId]}${item.issue.playerId ? ` · ${detail.playerNames[item.issue.playerId]}` : ''} · ${scope(item.issue.scopeNo)} · ` : '';
          const description = `${subject}${issueLabels[item.issue.code] || item.issue.code}${item.issue.field ? ` (${item.issue.field.toUpperCase()})` : ''}${item.issue.rule ? ` · ${item.issue.rule}` : ''}`;
          return <li key={item.key} className={item.resolved ? 'review-check-resolved' : ''}>
            <div><span className={`badge ${item.resolved ? 'success' : 'warning'}`}>{item.resolved ? 'Giderildi' : 'Düzeltilmeli'}</span><span>{description}</span>
              {item.issue.expected != null && <small>İlk tespit: beklenen {item.issue.expected}, kaynak {item.issue.actual ?? '—'}</small>}</div>
            <label><input type="checkbox" checked={item.checked} disabled={!editable || busy || !item.resolved}
              aria-label={`Kontrol ettim: ${description}`} onChange={event => setChecks(current => event.target.checked
                ? [...current.filter(check => check.key !== item.key), { key: item.key, evidence: item.evidence }]
                : current.filter(check => check.key !== item.key))} />Kontrol ettim</label>
          </li>;
        })}</ul>
        {extraIssues.length > 0 && <><strong>Düzenleme sırasında oluşan diğer tutarsızlıklar</strong><IssueList issues={extraIssues} detail={detail} /></>}
        <p className="small">Önce sorunu giderin, ardından Kontrol ettim kutusunu işaretleyin. İlgili değer değişirse işaret kaldırılır. Onay için tüm maddeler işaretli, istatistikler tutarlı, gerekçe ve onaylayan adı dolu olmalıdır. Kesin doğrulama backend'de yapılır.</p>
      </aside>
      <p className="muted small">{edits.length} alan değişikliği. Temel veriler değişirse eski gelişmiş istatistikler ve Game Score kullanılmayacak; yeterli veriyle hesaplanan yüzdeler view'larda güncellenir.</p>
      <label className="review-reason">Düzeltme gerekçesi<textarea maxLength="2000" value={reason} disabled={!editable || busy} onChange={e => setReason(e.target.value)} /></label>
      <label className="review-author">Onaylayan adı<input maxLength="200" value={reviewer} disabled={!editable || busy} onChange={e => setReviewer(e.target.value)} /></label>
      <div className="review-actions"><button className="secondary-button" disabled={busy || !connected} onClick={() => dirty ? setReloadConfirm(true) : action('reload')}>Kaydı yenile</button>
        {editable && <><button className="secondary-button" disabled={busy} onClick={() => action('draft')}>Taslağı kaydet</button><button className="secondary-button" disabled={busy || !canReset} onClick={() => setResetConfirm(true)}>Taslağı sıfırla</button><button className="primary-button" disabled={busy || issues.length > 0 || checkedCount !== checklist.length || !reason.trim() || !reviewer.trim()} onClick={() => action('approve')}>{busy ? 'Kaydediliyor…' : 'Düzeltmeleri onayla'}</button></>}
        {detail.summary.isCurrent && detail.summary.status === 'approved' && <button className="secondary-button" disabled={busy || !connected || !!serverUpdate || loading} onClick={() => action('reopen')}>Yeni düzeltme taslağı aç</button>}
      </div>
      {reloadConfirm && <div className="notice warning" role="region" aria-label="Yerel taslağı bırakma onayı"><p>Kaydedilmemiş yerel düzenlemeler bırakılacak ve sunucuda saklanan sürüm yüklenecek.</p>
        <div className="review-actions"><button className="secondary-button" disabled={busy} onClick={() => setReloadConfirm(false)}>Vazgeç</button>
          <button className="primary-button" disabled={busy || !connected} onClick={() => action('reload')}>Yerel değişiklikleri bırak ve yükle</button></div></div>}
      {resetConfirm && editable && <div className="notice warning" role="region" aria-label="Taslağı sıfırlama onayı">
        <p>Kaydedilmiş taslak ve ekrandaki kaydedilmemiş düzenlemeler sıfırlanacak. Oyuncu ve takım değerleri orijinal kaynağa dönecek; kontrol işaretleri, gerekçe ve onaylayan adı temizlenecek. Önceki onaylı veriler ve onay geçmişi korunacak.</p>
        <div className="review-actions"><button className="secondary-button" disabled={busy} onClick={() => setResetConfirm(false)}>Vazgeç</button>
          <button className="primary-button" disabled={busy} onClick={() => action('reset')}>{busy ? 'Sıfırlanıyor…' : 'Evet, taslağı sıfırla'}</button></div>
      </div>}
      <details className="source-detail"><summary>Onay geçmişi · {detail.history.length}</summary>{detail.history.map(h => <div key={h.changeId}><p><strong>{h.reviewer}</strong> · {JSON.parse(h.confirmedChecksJson || '[]').length} madde kontrol edildi · {new Date(h.approvedAt).toLocaleString('tr-TR')} · {h.reason}</p>
        <div className="table-scroll"><table><thead><tr><th>Kişi / takım</th><th>Dönem</th><th>Alan</th><th>Önce</th><th>Sonra</th></tr></thead><tbody>{JSON.parse(h.changesJson).map((c, i) => <tr key={i}><td>{c.playerId ? detail.playerNames[c.playerId] : detail.teamNames[c.teamSeasonId]}</td><td>{scope(c.scopeNo)}</td><td>{c.field.toUpperCase()}</td><td>{c.before ?? '—'}</td><td>{c.after ?? '—'}</td></tr>)}</tbody></table></div></div>)}</details>
    </div>}
  </section>;
}
