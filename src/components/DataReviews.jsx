import { useEffect, useMemo, useState } from 'react';
import { date, scope } from '../format.js';
import { buildEdits, confirmedReviewChecks, editKey, issueLabels, isApplicableReviewIssue, localIssues, reviewChecklist, reviewFields, reviewIssueKey, reviewLabels, planReviewRowUpdate } from '../reviews.js';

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
export default function DataReviews({ api, initialId, onChanged }) {
  const [filters, setFilters] = useState({ seasonEndYear: '', team: '', fromDate: '', toDate: '', status: '', page: 1 });
  const [query, setQuery] = useState(filters);
  const [page, setPage] = useState(null);
  const [id, setId] = useState(initialId || null);
  const [detail, setDetail] = useState(null);
  const [working, setWorking] = useState(null);
  const [checks, setChecks] = useState([]);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [reason, setReason] = useState('');
  const [reviewer, setReviewer] = useState('');
  const [scopeNo, setScopeNo] = useState(0);
  const [playerName, setPlayerName] = useState('');
  const [expandedTeams, setExpandedTeams] = useState({});
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [listError, setListError] = useState('');
  useEffect(() => { setId(initialId || null); }, [initialId]);
  useEffect(() => {
    const c = new AbortController();setListError('');
    api.reviews(query, c.signal).then(setPage).catch(e => { if (e.name !== 'AbortError') setListError(e.message); });
    return () => c.abort();
  }, [api, query, revision]);
  function accept(value) { setResetConfirm(false);setDetail({ ...value, issues: value.issues.filter(isApplicableReviewIssue) });setWorking(value.draft);setReason(value.reason);setReviewer(value.reviewer);setChecks(confirmedReviewChecks(value.checklist || [])); }
  useEffect(() => {
    setDetail(null);setWorking(null);setChecks([]);setResetConfirm(false);setError('');setMessage('');setScopeNo(0);setPlayerName('');setExpandedTeams({});
    if (!id) return;
    const c = new AbortController();setLoading(true);
    api.review(id, c.signal).then(accept).catch(e => { if (e.name !== 'AbortError') setError(e.message); })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [api, id]);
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
  const editable = detail?.summary.isCurrent && ['pending', 'draft'].includes(detail.summary.status);
  const canReset = editable && (detail.summary.status === 'draft' || edits.length > 0 || checks.length > 0 || reason.trim() || reviewer.trim());
  async function action(kind) {
    setBusy(true);setError('');setMessage('');
    try {
      const request = { version: detail.summary.version, edits, reason, reviewer, checks: confirmedReviewChecks(checklist) };
      const result = kind === 'draft' ? await api.saveReview(id, request) : kind === 'approve' ? await api.approveReview(id, request)
        : kind === 'reset' ? await api.resetReview(id, detail.summary.version)
        : kind === 'reload' ? await api.review(id) : await api.reopenReview(id, detail.summary.version);
      accept(result);if (result.summary.reviewId !== id) setId(result.summary.reviewId);
      setRevision(x => x + 1);onChanged();
      setMessage(kind === 'approve' ? 'Düzeltmeler onaylandı ve istatistiklere aktarıldı.' : kind === 'draft' ? 'Taslak kaydedildi. İstatistikler değişmedi.' : kind === 'reset' ? 'Taslak sıfırlandı. Orijinal kaynak değerlerine dönüldü; kontrol işaretleri ve açıklamalar temizlendi.' : 'Güncel kayıt açıldı.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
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
    <div className="section-heading"><div><h2 id="reviews-title">Veri İnceleme</h2><p className="muted small">Line-score esas alınır. Düzeltmeler onaylanana kadar taslakta kalır.</p></div>
      <button className="text-button" disabled={busy} onClick={() => setRevision(x => x + 1)}>Listeyi yenile</button></div>
    <form className="review-filters" onSubmit={e => { e.preventDefault();setQuery({ ...filters, page: 1 }); }}>
      <label>Sezon bitiş yılı<input type="number" min="1947" max="9999" placeholder="Tümü" value={filters.seasonEndYear} onChange={e => setFilters({ ...filters, seasonEndYear: e.target.value })} /></label>
      <label>Takım<input value={filters.team} placeholder="Takım adı" onChange={e => setFilters({ ...filters, team: e.target.value })} /></label>
      <label>Başlangıç<input type="date" value={filters.fromDate} onChange={e => setFilters({ ...filters, fromDate: e.target.value })} /></label>
      <label>Bitiş<input type="date" value={filters.toDate} onChange={e => setFilters({ ...filters, toDate: e.target.value })} /></label>
      <label>Durum<select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })}><option value="">Tümü</option>{['pending', 'draft', 'approved'].map(s => <option key={s} value={s}>{reviewLabels[s]}</option>)}</select></label>
      <button className="secondary-button" disabled={busy}>Filtrele</button>
    </form>
    {listError && <p className="notice danger" role="alert">{listError}</p>}
    {page && <><div className="table-scroll"><table className="games-table"><thead><tr><th>Tarih</th><th>Maç</th><th>Skor</th><th>Durum</th><th></th></tr></thead><tbody>
      {page.items.map(item => <tr key={item.reviewId} className={id === item.reviewId ? 'selected-row' : ''}><td>{date(item.gameDate)}</td><td>{item.awayTeam} – {item.homeTeam}</td><td>{item.awayScore} – {item.homeScore}</td><td>{reviewLabels[item.status]}</td>
        <td><button className="small-button" disabled={busy} onClick={() => setId(item.reviewId)}>İncele</button></td></tr>)}
    </tbody></table></div>{page.items.length === 0 && <p className="empty">Bu filtrelerde inceleme kaydı yok. Önceki hatalı maçlar yeniden çekildiğinde burada listelenir.</p>}
      <div className="pagination"><button disabled={busy || query.page <= 1} className="secondary-button" onClick={() => setQuery({ ...query, page: query.page - 1 })}>Önceki</button><span>{page.total} kayıt · Sayfa {query.page}</span>
        <button disabled={busy || query.page * page.pageSize >= page.total} className="secondary-button" onClick={() => setQuery({ ...query, page: query.page + 1 })}>Sonraki</button></div></>}
    {loading && <p role="status">İnceleme yükleniyor…</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
    {message && <p className="notice" role="status">{message}</p>}
    {detail && working && <div className="review-detail">
      <div className="section-heading"><h3>{detail.summary.awayTeam} – {detail.summary.homeTeam} · {date(detail.summary.gameDate)}</h3><span className="badge neutral">{reviewLabels[detail.summary.status]} · v{detail.summary.version}</span></div>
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
      <div className="review-actions"><button className="secondary-button" disabled={busy} onClick={() => action('reload')}>Kaydı yenile</button>
        {editable && <><button className="secondary-button" disabled={busy} onClick={() => action('draft')}>Taslağı kaydet</button><button className="secondary-button" disabled={busy || !canReset} onClick={() => setResetConfirm(true)}>Taslağı sıfırla</button><button className="primary-button" disabled={busy || issues.length > 0 || checkedCount !== checklist.length || !reason.trim() || !reviewer.trim()} onClick={() => action('approve')}>{busy ? 'Kaydediliyor…' : 'Düzeltmeleri onayla'}</button></>}
        {detail.summary.isCurrent && detail.summary.status === 'approved' && <button className="secondary-button" disabled={busy} onClick={() => action('reopen')}>Yeni düzeltme taslağı aç</button>}
      </div>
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
