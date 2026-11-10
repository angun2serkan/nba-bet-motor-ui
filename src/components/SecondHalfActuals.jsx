import { useEffect, useState } from 'react';
import { integer, minutes } from '../format.js';

const statusLabels = {
  valid: 'Geçerli',
  missing: 'Eksik',
  review_excluded: 'İnceleme nedeniyle dışlandı',
  played: 'Oynadı',
  appeared_zero: 'Oynadı (0 sn kayıt)',
  did_not_play: 'Oynamadı',
};

const reasonLabels = {
  open_review: 'Açık inceleme',
  frozen_review_exclusion: 'Sabit veri setindeki inceleme dışlaması',
  missing_quarter_scope: 'Çeyrek kaydı bulunamadı',
  invalid_quarter_duration: 'Çeyrek uzunluğu 12 dakika olarak doğrulanamadı',
  player_coverage_missing: 'Çeyrek oyuncu box-score kapsamı eksik',
  invalid_player_rows: 'Çeyrek oyuncu kayıtları süre kontrolünden geçmedi',
  unsupported_h2_source: 'İkinci yarı için kaynak toleransı belirsiz',
  h2_seconds_outside_tolerance: 'Takım çeyrek süresi toleransı aşıyor',
  candidate_roster_unavailable: 'Aday kadro karşılaştırması yapılamadı',
  actuals_teams_missing: 'İki takımın süre kayıtları bulunamadı',
  missing_player_actuals: 'Bazı oyuncuların ikinci yarı süre kaydı eksik',
};

const statusLabel = status => statusLabels[status] ?? status ?? 'Eksik';
const teamLabel = (team, game) => team.teamName || (team.side === 'away' ? game.awayTeam : game.homeTeam) || team.teamCode || 'Takım';
const appeared = status => status === 'played' || status === 'appeared_zero';
const signedSeconds = seconds => seconds == null ? '—' : `${seconds > 0 ? '+' : ''}${integer(seconds)} sn`;

function ReasonList({ codes }) {
  return codes?.length > 0 && <ul className="minutes-actuals-reasons">
    {codes.map(code => <li key={code}>{reasonLabels[code] ?? <code>{code}</code>}</li>)}
  </ul>;
}

function QuarterChecks({ teams, game }) {
  return <div className="table-scroll" role="region" aria-label="İkinci yarı takım süre kontrolleri" tabIndex={0}>
    <table aria-label="Q3 ve Q4 takım süreleri">
      <thead><tr><th scope="col">Takım</th><th scope="col">Çeyrek</th><th scope="col">Toplam süre</th>
        <th scope="col">3.600 sn’den fark</th><th scope="col">Durum</th><th scope="col">Neden</th></tr></thead>
      <tbody>{teams.flatMap(team => team.quarters.map(quarter => <tr key={`${team.teamSeasonId}-${quarter.quarter}`}>
        <th scope="row">{teamLabel(team, game)}</th><td>Q{quarter.quarter}</td>
        <td>{minutes(quarter.secondsPlayed)}</td><td>{signedSeconds(quarter.deltaSeconds)}</td>
        <td>{statusLabel(quarter.status)}</td><td>{quarter.reasonCodes?.length ? <ReasonList codes={quarter.reasonCodes} /> : '—'}</td>
      </tr>))}</tbody>
    </table>
  </div>;
}

function ActualTime({ value }) {
  return <td><strong>{minutes(value?.secondsPlayed)}</strong>
    <small className="muted">{statusLabel(value?.status)}</small>
  </td>;
}

function PlayerActuals({ label, players }) {
  return <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
    <table aria-label={label}>
      <thead><tr><th scope="col">Oyuncu</th><th scope="col">Q3</th><th scope="col">Q4</th><th scope="col">Q3+Q4</th></tr></thead>
      <tbody>{players.map(player => <tr key={player.playerId}>
        <th scope="row">{player.playerName || `Oyuncu #${player.playerId}`} <small className="muted">#{player.playerId}</small></th>
        <ActualTime value={player.q3} /><ActualTime value={player.q4} /><ActualTime value={player} />
      </tr>)}</tbody>
    </table>
  </div>;
}

function ActualsData({ data, game }) {
  const excluded = data.status === 'review_excluded';
  return <div className="minutes-actuals-data">
    <p><span className={`badge ${data.status === 'valid' ? 'success' : 'warning'}`}>{statusLabel(data.status)}</span></p>
    <ReasonList codes={data.reasonCodes} />
    {!excluded && <>
      <p className="muted small minutes-actuals-note">Süreler dakika:saniye olarak gösterilir. Toplam yalnız Q3+Q4’ü içerir. — eksik kaydı gösterir.</p>
      {data.teams.length ? <>
        <QuarterChecks teams={data.teams} game={game} />
        {data.teams.map(team => {
          const name = teamLabel(team, game);
          const candidates = team.players.filter(player => player.isCandidate === true);
          const unclassified = team.players.filter(player => player.isCandidate == null);
          return <section key={team.teamSeasonId}>
            <h4>{name} · Aday oyuncular</h4>
            {candidates.length ? <PlayerActuals label={`${name} adaylarının gerçekleşen süreleri`} players={candidates} />
              : <p className="muted small">Bu takım için aday oyuncu kaydı yok.</p>}
            {unclassified.length > 0 && <>
              <h4>{name} · Adaylığı bilinmeyen oyuncular</h4>
              <PlayerActuals label={`${name} adaylığı bilinmeyen oyuncuların süreleri`} players={unclassified} />
            </>}
          </section>;
        })}
        <section aria-label="Aday kadro dışındaki gerçekleşen süreler">
          <h4>Aday kadro dışında oynayanlar</h4>
          <dl className="minutes-preflight-evidence">
            {data.teams.map(team => <div key={team.teamSeasonId}><dt>{teamLabel(team, game)}</dt>
              <dd>{team.outsideCandidatePlayerCount == null && team.outsideCandidateSeconds == null
                ? 'Tam ikinci yarı toplamı bilinmiyor'
                : `${integer(team.outsideCandidatePlayerCount)} oyuncu · ${minutes(team.outsideCandidateSeconds)} toplam süre`}</dd></div>)}
          </dl>
          {data.teams.map(team => {
            const outside = team.players.filter(player => player.isCandidate === false
              && [player.status, player.q3?.status, player.q4?.status].some(appeared));
            return outside.length > 0 && <PlayerActuals key={team.teamSeasonId}
              label={`${teamLabel(team, game)} aday kadro dışındaki gerçekleşen süreler`} players={outside} />;
          })}
        </section>
      </> : <p className="muted small">Bu maç için takım süre kaydı bulunamadı.</p>}
    </>}
  </div>;
}

function ActualsRead({ api, connected, game, report }) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setResult(null);
    api.secondHalfMinutesActuals(game.gameId, report.manifestHash, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (data?.gameId !== game.gameId || data.gameDate !== game.gameDate
        || data.datasetId !== report.datasetId || data.manifestHash !== report.manifestHash
        || !['valid', 'missing', 'review_excluded'].includes(data.status)
        || !Array.isArray(data.reasonCodes) || !Array.isArray(data.teams)
        || data.teams.some(team => !Array.isArray(team?.quarters) || !Array.isArray(team.players))) {
        throw new Error('Gerçekleşen süreler seçilen maç veya sabit veri setiyle eşleşmedi.');
      }
      setResult({ data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ error: error.message });
    });
    return () => controller.abort();
  }, [api, connected, game.gameId, game.gameDate, report.datasetId, report.manifestHash, revision]);

  if (!connected) return <p className="muted small">Gerçekleşen süreleri okumak için backend bağlantısı gerekiyor.</p>;
  if (!result) return <p className="empty" role="status">Gerçekleşen süreler yükleniyor…</p>;
  if (result.error) return <>
    <p className="notice danger" role="alert">{result.error}</p>
    <button className="secondary-button" type="button" onClick={() => setRevision(value => value + 1)}>Yeniden dene</button>
  </>;
  return <ActualsData data={result.data} game={game} />;
}

export default function SecondHalfActuals({ api, connected, game, report }) {
  const [open, setOpen] = useState(false);
  return <details className="source-detail minutes-actuals" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Gerçekleşen ikinci yarı süreleri</summary>
    {open && <ActualsRead api={api} connected={connected} game={game} report={report} />}
  </details>;
}
