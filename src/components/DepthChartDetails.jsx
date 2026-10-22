import { useEffect, useRef, useState } from 'react';
import { season } from '../format.js';
import { depthLabels, depthNumber, depthPositions, timestamp } from '../depthCharts.js';

export default function DepthChartDetails({ api, team, revision }) {
  const heading = useRef(null);
  const lastScrolledTeamId = useRef(null);
  const [versionId, setVersionId] = useState('');
  const [versions, setVersions] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (lastScrolledTeamId.current === team.teamSeasonId || (team.hasChart && !detail)) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
    lastScrolledTeamId.current = team.teamSeasonId;
  }, [detail, team.teamSeasonId, team.hasChart]);
  useEffect(() => {
    if (!team.hasChart) return;
    const controller = new AbortController();
    setLoading(true); setError(''); setDetail(null);
    Promise.all([versionId ? api.depthVersion(team.teamSeasonId, versionId, controller.signal) : api.depthChart(team.teamSeasonId, controller.signal), api.depthVersions(team.teamSeasonId, controller.signal)])
      .then(([chart, history]) => { if (!controller.signal.aborted) { setDetail(chart); setVersions(history); } })
      .catch(err => { if (err.name !== 'AbortError') setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, team.teamSeasonId, team.hasChart, versionId, revision]);
  return <section className="panel" aria-labelledby="depth-detail-title">
    <div className="section-heading"><div><h2 id="depth-detail-title" ref={heading} tabIndex={-1}>{team.teamName} · {season(team.seasonEndYear)}</h2><p className="muted small">Sezon özeti · kaynak sırası ilk beş veya günlük aktif kadro anlamına gelmez.</p></div></div>
    {versions.length > 0 && <label className="depth-version">Saklanan sürüm<select value={versionId} onChange={event => setVersionId(event.target.value)}><option value="">Güncel sürüm</option>{versions.map(value => <option key={value.versionId} value={value.versionId}>#{value.versionId} · {timestamp(value.createdAt)}</option>)}</select></label>}
    {loading && <p className="empty" role="status">Chart yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    {!team.hasChart && <p className="empty">Bu takım için başarılı chart kaydı yok.</p>}
    {detail && <>
      {detail.team.lastAttempt && !['succeeded', 'unchanged', 'already_saved'].includes(detail.team.lastAttempt.status) && <p className="notice warning">Önceki başarılı kayıt gösteriliyor. Son deneme: {depthLabels[detail.team.lastAttempt.status] || detail.team.lastAttempt.status}. {detail.team.lastAttempt.errorText}</p>}
      <dl className="depth-metadata"><div><dt>Kaynak</dt><dd><a href={detail.source.url} target="_blank" rel="noreferrer">Kaynak sayfayı aç</a></dd></div><div><dt>Sürümü oluşturan çekim</dt><dd>{timestamp(detail.source.fetchedAt)}</dd></div><div><dt>Son başarılı doğrulama</dt><dd>{timestamp(detail.lastSuccessfulSource.fetchedAt)}</dd></div><div><dt>Sürüm / parser</dt><dd>#{detail.version.versionId} · {detail.version.parserVersion}</dd></div></dl>
      <p className="form-help">Çekim zamanları sistemin gözlem zamanlarıdır; geçmiş maç günlerinin kadrosunu göstermez.</p>
      {detail.entries.length === 0 && <p className="notice warning">Kaynakta doğrulanmış boş chart bulunuyor; oyuncu veya sıralama tahmin edilmedi.</p>}
      <div className="depth-position-grid">{depthPositions.map(position => {
        const entries = detail.entries.filter(row => row.positionCode === position).sort((a, b) => a.sourceOrder - b.sourceOrder);
        return <section key={position} className="depth-position" aria-labelledby={`depth-position-${position}`}><h3 id={`depth-position-${position}`}>{position} <span className="count">{entries.length}</span></h3><div className="table-scroll"><table className="depth-table"><thead><tr><th>Sıra</th><th>Oyuncu</th><th>MP</th><th>Pts</th><th>Reb</th><th>Ast</th><th>WS</th></tr></thead><tbody>{entries.length ? entries.map(entry => <tr key={`${position}:${entry.sourceOrder}`}><td>{entry.sourceOrder}</td><th scope="row">{entry.playerName}</th>{['minutesPlayed', 'pointsPerGame', 'reboundsPerGame', 'assistsPerGame', 'winShares'].map(field => <td key={field}>{depthNumber(entry[field])}</td>)}</tr>) : <tr><td colSpan="7" className="no-data">Kaynakta bu pozisyon için oyuncu yok.</td></tr>}</tbody></table></div></section>;
      })}</div>
      {detail.warnings.length > 0 && <details className="source-detail"><summary>Kaynak uyarıları · {detail.warnings.length}</summary><ul>{detail.warnings.map((warning, index) => <li key={index}>{warning.positionCode} {warning.sourceOrder ? `· sıra ${warning.sourceOrder}` : ''} · {warning.field || warning.statistic} · Kaynak: {warning.rawValue ?? '—'} · {warning.reason || warning.code}</li>)}</ul></details>}
    </>}
  </section>;
}
