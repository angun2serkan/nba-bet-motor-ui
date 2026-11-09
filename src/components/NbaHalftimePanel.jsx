import { useCallback, useState } from 'react';
import { integer, madeAttempted, minutes } from '../format.js';
import { nbaHalftimeSourceUrl, nbaHalftimeStatus, nbaTrackingTime } from '../halftimeOdds.js';
import useHalftimeRead from '../useHalftimeRead.js';

const countColumns = [
  ['Sayı', 'pts'], ['REB', 'reb'], ['ORB', 'orb'], ['DRB', 'drb'], ['AST', 'ast'],
  ['STL', 'stl'], ['BLK', 'blk'], ['TOV', 'tov'], ['PF', 'pf'], ['+/−', 'plusMinus'],
];
const statsColumns = [
  ['DK', stats => minutes(stats.secondsPlayed)],
  ['FG', stats => madeAttempted(stats.fgm, stats.fga)],
  ['3P', stats => madeAttempted(stats.fg3m, stats.fg3a)],
  ['FT', stats => madeAttempted(stats.ftm, stats.fta)],
  ...countColumns.map(([label, key]) => [label, stats => integer(stats[key])]),
];

const levelTones = { info: 'neutral', warning: 'warning', error: 'danger' };
const levelLabels = { info: 'Bilgi', warning: 'Uyarı', error: 'Hata' };

export function NbaHalftimeStatus({ status, hasObservation }) {
  const { label, tone } = nbaHalftimeStatus(status, hasObservation);
  return <span className={`badge ${tone}`}>{label}</span>;
}

function TrackingTime({ value }) {
  return value ? <time dateTime={value}>{nbaTrackingTime(value)} TSİ</time> : '—';
}

function StatsTable({ label, rows, players = false }) {
  return <div className="table-scroll"><table className="stats-table" aria-label={label}>
    <thead><tr><th scope="col">{players ? 'Oyuncu' : 'Takım'}</th>
      {statsColumns.map(([title]) => <th scope="col" key={title}>{title}</th>)}
    </tr></thead>
    <tbody>{rows.map(row => <tr key={row.id}>
      <th scope="row" className={players ? 'player-name' : undefined}>{row.name}
        {players && (row.position || row.starter) && <small>{[row.position, row.starter && 'İlk beş'].filter(Boolean).join(' · ')}</small>}
      </th>
      {players && row.played === false
        ? <td className="no-data" colSpan={statsColumns.length}>{row.comment || 'İlk yarıda oynamadı'}</td>
        : statsColumns.map(([title, value]) => <td key={title}>{row.stats ? value(row.stats) : '—'}</td>)}
    </tr>)}</tbody>
  </table></div>;
}

function BoxScore({ observation }) {
  const teams = [observation.statistics?.away, observation.statistics?.home].filter(Boolean);
  const sourceUrl = nbaHalftimeSourceUrl(observation.sourceUrl);
  const score = observation.awayScore == null || observation.homeScore == null
    ? '—' : `${observation.awayScore} – ${observation.homeScore}`;
  return <div className="halftime-box-score">
    <dl className="halftime-nba-meta">
      <div><dt>Devre skoru</dt><dd className="score">{score}</dd></div>
      <div><dt>Devre teyidi</dt><dd><TrackingTime value={observation.confirmedAtUtc} /></dd></div>
      <div><dt>Okuma zamanı</dt><dd><TrackingTime value={observation.observedAtUtc} /></dd></div>
      <div><dt>Kayıt zamanı</dt><dd><TrackingTime value={observation.recordedAtUtc} /></dd></div>
    </dl>
    {sourceUrl && <a className="source-link" href={sourceUrl} target="_blank" rel="noopener noreferrer">NBA.com kaynağını aç</a>}
    {teams.length === 0 ? <p className="muted small">Bu gözlemde takım ve oyuncu istatistikleri bulunmuyor.</p> : <>
      <h4>Takım istatistikleri</h4>
      <StatsTable label="NBA ilk yarı takım istatistikleri" rows={teams} />
      <h4>Oyuncu istatistikleri</h4>
      {teams.map(team => <div className="halftime-nba-team" key={team.id}>
        <p className="score">{team.name}</p>
        {team.players?.length ? <StatsTable label={`${team.name} ilk yarı oyuncu istatistikleri`} rows={team.players} players />
          : <p className="muted small">Oyuncu istatistikleri bulunmuyor.</p>}
      </div>)}
    </>}
  </div>;
}

function TrackingDiagnostics({ diagnostics }) {
  const ordered = [...diagnostics].sort((left, right) => Date.parse(left.occurredAtUtc) - Date.parse(right.occurredAtUtc));
  return <>
    <h4>NBA takip geçmişi</h4>
    {ordered.length === 0 ? <p className="muted small">Henüz bir kontrol kaydı yok.</p> : <div className="table-scroll halftime-diagnostics">
      <table aria-label="NBA takip geçmişi">
        <thead><tr><th scope="col">Zaman</th><th scope="col">Aşama</th><th scope="col">Seviye</th><th scope="col">Açıklama</th></tr></thead>
        <tbody>{ordered.map((entry, index) => <tr key={`${entry.occurredAtUtc}/${entry.stage}/${index}`}>
          <td><TrackingTime value={entry.occurredAtUtc} /></td>
          <td>{entry.stage || '—'}</td>
          <td><span className={`badge ${levelTones[entry.level] ?? 'neutral'}`}>{levelLabels[entry.level] ?? '—'}</span></td>
          <td>{entry.message || '—'}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </>;
}

export default function NbaHalftimePanel({ api, connected, game }) {
  const [expanded, setExpanded] = useState(false);
  const [revision, setRevision] = useState(0);
  const id = game.nbaGameId;
  const load = useCallback(signal => api.nbaHalftimeObservation(id, signal), [api, id]);
  const result = useHalftimeRead(load, connected && expanded, revision);
  const detail = result?.data;
  const status = expanded ? detail?.status ?? game.nbaTrackingStatus : game.nbaTrackingStatus ?? detail?.status;
  return <details className="halftime-nba-panel" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>NBA ilk yarı box-score <NbaHalftimeStatus status={status} hasObservation={game.hasNbaObservation || Boolean(detail?.observation)} /></summary>
    {expanded && <div className="halftime-nba-content" aria-busy={connected && !result}>
      <div className="section-heading">
        <h4>NBA takip durumu</h4>
        <button type="button" className="text-button" disabled={!connected} onClick={() => setRevision(current => current + 1)}>NBA verisini yenile</button>
      </div>
      <dl className="halftime-nba-meta">
        <div><dt>Son kontrol</dt><dd><TrackingTime value={detail?.lastCheckedAtUtc ?? game.nbaLastCheckedAtUtc} /></dd></div>
        <div><dt>Deneme sayısı</dt><dd>{integer(detail?.attemptCount)}</dd></div>
        <div><dt>Sonraki kontrol</dt><dd><TrackingTime value={detail?.nextCheckAtUtc} /></dd></div>
      </dl>
      {connected && !result && <p className="muted small" role="status">NBA gözlemi yükleniyor…</p>}
      {result?.error && <p className="notice danger" role="alert">{result.error}</p>}
      {detail?.observation ? <BoxScore observation={detail.observation} />
        : detail && <p className="muted small">Bu maç için ilk yarı gözlemi bulunmuyor.</p>}
      {detail && <TrackingDiagnostics diagnostics={detail.diagnostics ?? []} />}
    </div>}
  </details>;
}
