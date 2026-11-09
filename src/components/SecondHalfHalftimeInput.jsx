import { useEffect, useState } from 'react';
import { date, integer, season } from '../format.js';
import { dailyStatusLabel } from '../playerCards.js';

const rosterSourceLabels = {
  archived_game_roster: 'Arşiv maç kadrosu',
  first_half_appearance: 'İlk yarıda oynadı',
  inferred_recent_roster: 'Yakın kadrodan çıkarım',
};
const availabilityLabels = { observed: 'Aktifliği gözlendi', inactive: 'Aktif kadroda değil', unknown: 'Bilinmiyor' };
const coverageLabels = { available: 'Var', missing: 'Eksik', pending: 'Bekliyor', unavailable: 'Kullanılamıyor', failed: 'Başarısız' };
const warnings = {
  timed_roster_unavailable: 'Maç öncesinden zaman damgalı aktif kadro kaydı bulunamadı.',
  archive_roster_unverified: 'Arşiv kadrosu doğrulanamadı. Adaylar ilk yarı katılımı ve kullanılabilir önceki kadrolardan çıkarıldı.',
  recent_roster_unavailable: 'Önceki maçlardan kullanılabilir kadro kaydı bulunamadı.',
  ambiguous_inferred_team: 'Bazı oyuncuların takımı geçmiş kadrolardan tekil olarak belirlenemedi.',
  first_half_player_coverage_incomplete: 'İlk yarı oyuncu box-score kapsamı eksik.',
  first_half_score_incomplete: 'İlk yarı skoru için çeyrek kayıtları eksik.',
  first_five_unverified: 'İlk beş kaynakla doğrulanamadı.',
};

function PlayerCardLabel({ card }) {
  if (!card) return '—';
  if (card.status === 'missing') return 'Günlük kart yok';
  return <>{dailyStatusLabel(card.status)}{card.playerDayId && ` · #${card.playerDayId}`}
    {card.referenceStatus && <small className="minutes-halftime-secondary muted">
      {card.annualCardId ? `Önceki sezon kartı #${card.annualCardId}` : dailyStatusLabel(card.referenceStatus)}
    </small>}
  </>;
}

function TeamPlayers({ team }) {
  const label = `${team.name} ilk yarı ve aday kadro`;
  const candidates = team.players.filter(player => player.isCandidate).length;
  return <section className="minutes-halftime-team" aria-label={label}>
    <h4>{team.name} <span className="muted normal-weight">· {integer(candidates)} aday</span></h4>
    {team.players.length ? <div className="table-scroll" role="region" aria-label={`${team.name} oyuncu tablosu`} tabIndex={0}>
      <table aria-label={label}>
        <thead><tr><th scope="col">Oyuncu</th><th scope="col">Adaylık ve kaynak</th><th scope="col">Aktiflik</th>
          <th scope="col">H1 katılımı</th><th scope="col">İlk beş</th><th scope="col">H1 saniye</th>
          <th scope="col">H1 sayı</th><th scope="col">H1 faul</th><th scope="col">Kart ve referans</th></tr></thead>
        <tbody>{team.players.map(player => <tr key={player.playerId}>
          <th scope="row">{player.name || `Oyuncu #${player.playerId}`} <small className="muted">#{player.playerId}</small></th>
          <td><span className={`badge ${player.isCandidate ? 'success' : 'neutral'}`}>{player.isCandidate ? 'Aday' : 'Aday dışı'}</span>
            <small className="minutes-halftime-secondary muted">{rosterSourceLabels[player.rosterSource] ?? player.rosterSource ?? '—'}</small></td>
          <td>{availabilityLabels[player.availability] ?? player.availability ?? 'Bilinmiyor'}</td>
          <td>{player.played === true ? 'Oynadı' : player.played === false ? 'Oynamadı' : 'Bilinmiyor'}</td>
          <td>{player.starter === true ? 'Evet' : player.starter === false ? 'Hayır' : 'Bilinmiyor'}</td>
          <td>{integer(player.seconds)}</td><td>{integer(player.points)}</td><td>{integer(player.fouls)}</td>
          <td><PlayerCardLabel card={player.card} /></td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="muted small">Bu takım için aday kadro veya ilk yarı oyuncu kaydı bulunamadı.</p>}
  </section>;
}

function HalftimeInputData({ data }) {
  const awayName = data.teams.find(team => team.side === 'away')?.name || 'Deplasman';
  const homeName = data.teams.find(team => team.side === 'home')?.name || 'Ev sahibi';
  return <div className="minutes-halftime-data">
    <p className="muted small">Arşivden kurulan devre · Kart kesimi {date(data.gameDate)} · Veri seti #{data.datasetId}
      {' · '}{season(data.seasonEndYear - 1)} sabit yayını #{data.referencePublicationId} · {data.profileVersion}</p>
    <dl className="minutes-preflight-evidence">
      <div><dt>{awayName} · Deplasman</dt><dd>{integer(data.awayScore)}</dd></div>
      <div><dt>{homeName} · Ev sahibi</dt><dd>{integer(data.homeScore)}</dd></div>
      <div><dt>Devre farkı (ev − deplasman)</dt><dd>{integer(data.scoreDifference)}</dd></div>
    </dl>
    {data.warnings.length > 0 && <ul className="notice warning minutes-halftime-warnings">
      {data.warnings.map(code => <li key={code}>{warnings[code] ?? code}</li>)}
    </ul>}
    <div className="table-scroll" role="region" aria-label="Q1 ve Q2 kapsamı" tabIndex={0}>
      <table aria-label="İlk yarı çeyrek kapsamı"><thead><tr><th scope="col">Takım</th><th scope="col">Çeyrek</th>
        <th scope="col">Sayı</th><th scope="col">Oyuncu box-score</th><th scope="col">Kayıt kontrolü</th></tr></thead>
        <tbody>{data.teams.flatMap(team => team.quarters.map(quarter => <tr key={`${team.teamSeasonId}-${quarter.quarter}`}>
          <th scope="row">{team.name}</th><td>Q{quarter.quarter}</td><td>{integer(quarter.points)}</td>
          <td>{coverageLabels[quarter.coverage] ?? quarter.coverage ?? '—'}</td><td>{quarter.complete ? 'Tam' : 'Eksik'}</td>
        </tr>))}</tbody>
      </table>
    </div>
    {data.teams.map(team => <TeamPlayers key={team.teamSeasonId} team={team} />)}
    <p className="muted small minutes-halftime-note">Tabloda — bilinmeyen değeri, 0 ilk yarıda süre, sayı veya faul olmadığını gösterir.</p>
  </div>;
}

function HalftimeInputRead({ api, connected, game, report }) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setResult(null);
    api.secondHalfMinutesHalftimeInput(game.gameId, report.manifestHash, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (data?.gameId !== game.gameId || data.gameDate !== game.gameDate || data.seasonEndYear !== report.seasonEndYear
        || data.datasetId !== report.datasetId || data.manifestHash !== report.manifestHash
        || !Array.isArray(data.warnings) || !Array.isArray(data.teams)
        || data.teams.some(team => !Array.isArray(team?.quarters) || !Array.isArray(team.players))) {
        throw new Error('Devre girdisi seçilen maç veya sabit kart veri setiyle eşleşmedi.');
      }
      setResult({ data });
    }).catch(failure => {
      if (!controller.signal.aborted) setResult({ error: failure.message });
    });
    return () => controller.abort();
  }, [api, connected, game.gameId, game.gameDate, report.seasonEndYear, report.datasetId, report.manifestHash, revision]);

  if (!connected) return <p className="muted small">Devre girdisini okumak için backend bağlantısı gerekiyor.</p>;
  if (!result) return <p className="empty" role="status">Devre girdisi yükleniyor…</p>;
  if (result.error) return <>
    <p className="notice danger" role="alert">{result.error}</p>
    <button className="secondary-button" type="button" onClick={() => setRevision(value => value + 1)}>Yeniden dene</button>
  </>;
  return <HalftimeInputData data={result.data} />;
}

export default function SecondHalfHalftimeInput({ api, connected, game, report }) {
  const [open, setOpen] = useState(false);
  const excluded = game.reviewExcluded || game.reasonCodes.includes('frozen_review_exclusion');
  return <details className="source-detail minutes-halftime-input" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Devre girdisi ve aday kadro</summary>
    {open && (excluded
      ? <p className="muted small">İnceleme nedeniyle dışlanan maçta devre girdisi sorgusu kapalı.</p>
      : <HalftimeInputRead api={api} connected={connected} game={game} report={report} />)}
  </details>;
}
