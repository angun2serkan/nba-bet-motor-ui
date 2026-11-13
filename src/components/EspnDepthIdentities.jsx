import { useEffect, useRef, useState } from 'react';
import { createEspnDepthBindings, espnDepthBindingRequest, espnDepthIdentityKey } from '../espnDepthIdentities.js';

export default function EspnDepthIdentities({ api, run, blocked, retrying, onRetry, enabled = true, showEmpty = false }) {
  const [teams, setTeams] = useState([]);
  const [selected, setSelected] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const activeRun = useRef(run.runId); activeRun.current = run.runId;
  useEffect(() => { setTeams([]); setSelected(null); setDrafts({}); setSaving(false); setMessage(''); }, [run.runId]);
  useEffect(() => {
    if (!enabled || run.provider !== 'espn' || run.status === 'running') return;
    const controller = new AbortController(); setLoading(true); setError('');
    api.depthIdentities(run.runId, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setTeams(data.teams); setSelected(previous => data.teams.some(team => team.teamSeasonId === previous) ? previous : data.teams.find(team => !team.report.isResolved)?.teamSeasonId || null);
    }).catch(cause => { if (cause.name !== 'AbortError') setError(cause.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, run.runId, run.provider, run.status, revision, enabled]);
  if (run.provider !== 'espn' || run.status === 'running' || !showEmpty && !teams.length && !loading && !error) return null;
  const team = teams.find(item => item.teamSeasonId === selected);
  const draft = team ? drafts[selected] || createEspnDepthBindings(team) : null;
  const stale = team && (draft.expectedSnapshotId !== team.sourceSnapshotId || draft.expectedIdentityKey !== espnDepthIdentityKey(team));
  function change(update) { setDrafts(previous => ({ ...previous, [selected]: { ...draft, ...update } })); setMessage(''); }
  async function save() {
    const runId = run.runId; const teamId = selected;
    let body;
    try { body = espnDepthBindingRequest(team, draft); } catch (cause) { setError(cause.message); return; }
    setSaving(true); setError(''); setMessage('');
    try {
      const updated = await api.bindDepthIdentities(runId, teamId, body);
      if (activeRun.current !== runId) return;
      setTeams(previous => previous.map(item => item.teamSeasonId === teamId ? updated : item));
      setDrafts(previous => { const next = { ...previous }; delete next[teamId]; return next; });
      setMessage('Kimlik eşleştirmeleri kaydedildi. Chart verisini işlemek için bu takımı yeniden deneyin.');
    } catch (cause) { if (activeRun.current === runId) setError(cause.message); }
    finally { if (activeRun.current === runId) setSaving(false); }
  }
  return <section className="panel" aria-labelledby="espn-depth-identity-title">
    <div className="section-heading"><div><h2 id="espn-depth-identity-title">ESPN kimlik eşleştirmeleri</h2><p className="muted small">Oyuncu kimlikleri doğrulanmadan kaynak chart yayımlanmaz. Bir oyuncunun farklı pozisyonları aynı kimliği kullanır.</p></div><button className="text-button" disabled={loading || saving} onClick={() => setRevision(value => value + 1)}>Eşleştirmeleri yenile</button></div>
    {loading && <p role="status">Eşleştirmeler yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}
    {showEmpty && !loading && !error && teams.length === 0 && <p className="empty">Eşleştirme gerektiren oyuncu kaydı yok.</p>}
    {teams.length > 0 && <label className="depth-source-choice">Eşleştirilecek takım<select disabled={saving} value={selected || ''} onChange={event => { setSelected(Number(event.target.value)); setMessage(''); setError(''); }}><option value="">Takım seçin</option>{teams.map(item => <option key={item.teamSeasonId} value={item.teamSeasonId}>{item.teamName} · {item.report.isResolved ? 'Kimlikler hazır' : 'Eşleştirme gerekiyor'}</option>)}</select></label>}
    {team && <>
      {stale && <p className="notice warning" role="alert">Kaynak değişti. Eski seçimleriniz korunuyor; kaydedilemez. <button className="small-button" onClick={() => setDrafts(previous => ({ ...previous, [selected]: createEspnDepthBindings(team) }))}>Güncel kimlikleri yükle</button></p>}
      {team.report.isResolved ? <p className="form-help">Bütün takım ve oyuncu kimlikleri doğrulandı.</p> : <>
        <label className="depth-source-choice">Takım/sezon<select value={draft.teamSeasonId} disabled={saving || team.report.teamIsBound} onChange={event => change({ teamSeasonId: event.target.value })}><option value="">Takım/sezon seçin</option>{team.report.teamIsBound ? <option value={team.report.teamSeasonId}>{team.teamName}</option> : team.report.teamCandidates.map(candidate => <option key={candidate.teamSeasonId} value={candidate.teamSeasonId}>{candidate.name} {candidate.brefCode}</option>)}</select></label>
        <div className="table-scroll"><table className="games-table"><thead><tr><th>ESPN oyuncusu</th><th>Mevcut oyuncu / yeni kayıt</th></tr></thead><tbody>{team.report.players.map(player => <tr key={player.espnAthleteId}><td>{player.fullName}<small className="muted">ESPN #{player.espnAthleteId}</small></td><td><select aria-label={`${player.fullName} ESPN oyuncu eşleştirmesi`} value={draft.players[player.espnAthleteId] ?? ''} disabled={saving || Boolean(player.playerId)} onChange={event => change({ players: { ...draft.players, [player.espnAthleteId]: event.target.value } })}><option value="">Oyuncu seçin</option>{player.playerId ? <option value={player.playerId}>Kayıtlı oyuncu #{player.playerId} · {player.fullName}</option> : <>{player.candidates.map(candidate => <option key={candidate.playerId} value={candidate.playerId}>#{candidate.playerId} · {candidate.fullName}{candidate.birthDate ? ` · ${candidate.birthDate}` : ''}</option>)}{!player.candidates.length && <option value="new">Yeni oyuncu oluştur</option>}</>}</select></td></tr>)}</tbody></table></div>
        <label className="depth-source-choice">Eşleştirme gerekçesi<input maxLength={2000} value={draft.reason} disabled={saving} onChange={event => change({ reason: event.target.value })} /></label>
        <button className="primary-button" disabled={saving || stale || blocked} onClick={save}>{saving ? 'Kaydediliyor…' : 'Kimlik eşleştirmelerini kaydet'}</button>
      </>}
      {team.report.isResolved && <button className="secondary-button" disabled={blocked || retrying || saving} onClick={() => onRetry({ teamSeasonId: team.teamSeasonId })}>{retrying ? 'Başlatılıyor…' : 'Bu takımın chart çekimini yeniden dene'}</button>}
    </>}
  </section>;
}
