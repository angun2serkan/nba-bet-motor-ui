import { useCallback, useState } from 'react';
import { number } from '../format.js';
import { bilyonerHalftimePrice, bilyonerHalftimeSourceUrl, nbaTrackingTime, savedHandicapRow } from '../halftimeOdds.js';
import useHalftimeRead from '../useHalftimeRead.js';

const totalsTitle = 'Toplam Sayı Alt/Üst (Uzt. Dahil)';
const handicapsTitle = 'Handikaplı Maç Sonucu (Uzt. Dahil)';

function MarketTable({ title, columns, rows, renderRow }) {
  return <div>
    <h4>{title}</h4>
    {rows?.length ? <div className="table-scroll"><table aria-label={title}>
      <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{rows.map(renderRow)}</tbody>
    </table></div> : <p className="muted small">{rows == null
      ? 'Bu gözlemde market görünmedi.' : 'Bu gözlemde geçerli satır kaydedilmedi.'}</p>}
  </div>;
}

function CaptureTime({ value }) {
  return <time dateTime={value} title={value}>{nbaTrackingTime(value)} TSİ</time>;
}

function AutomaticObservation({ entry, game, latest }) {
  const source = bilyonerHalftimeSourceUrl(entry.sourceUrl, entry.eventId);
  return <details className="halftime-observation" open={latest || undefined}>
    <summary><CaptureTime value={entry.observedAtUtc} /> · Bilyoner · Otomatik</summary>
    <p className="muted small">Kayıt saati <CaptureTime value={entry.recordedAtUtc} /></p>
    {source && <a className="source-link" href={source} target="_blank" rel="noopener noreferrer">Bilyoner maç detayını aç</a>}
    <MarketTable title={totalsTitle} columns={['Sayı çizgisi', 'Alt', 'Üst']} rows={entry.markets?.totals}
      renderRow={row => <tr key={row.line}>
        <th scope="row">{number(row.line)}</th>
        <td>{bilyonerHalftimePrice(row.under)}</td><td>{bilyonerHalftimePrice(row.over)}</td>
      </tr>} />
    <MarketTable title={handicapsTitle} columns={['Handikap', 'Handikap tarafı', `Ev sahibi (${game.homeTeam})`, `Deplasman (${game.awayTeam})`]}
      rows={entry.markets?.handicaps} renderRow={row => {
        const mapped = savedHandicapRow({ line: row.line, side: row.side, hms1Odds: row.hms1, hms2Odds: row.hms2 }, entry.team1IsHome);
        const side = mapped.side === 'home' ? `Ev sahibi (${game.homeTeam})`
          : mapped.side === 'away' ? `Deplasman (${game.awayTeam})` : '—';
        return <tr key={`${row.line}/${row.side}`}>
          <th scope="row">{number(mapped.line)}</th><td>{side}</td>
          <td>{bilyonerHalftimePrice(mapped.homeOdds)}</td><td>{bilyonerHalftimePrice(mapped.awayOdds)}</td>
        </tr>;
      }} />
  </details>;
}

export default function BilyonerHalftimePanel({ api, connected, game }) {
  const [expanded, setExpanded] = useState(false);
  const [revision, setRevision] = useState(0);
  const id = game.nbaGameId;
  const load = useCallback(signal => api.bilyonerHalftimeObservations(id, signal), [api, id]);
  const result = useHalftimeRead(load, connected && expanded, revision);
  const observations = result?.data;
  const count = observations?.length ?? game.bilyonerBrowserCaptureCount ?? 0;
  return <details className="halftime-bilyoner-panel" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>Bilyoner · Otomatik <span className="badge neutral">{count} gözlem</span></summary>
    {expanded && <div className="halftime-bilyoner-content" aria-busy={connected && !result}>
      <div className="section-heading"><h4>Otomatik oran gözlemleri</h4>
        <button type="button" className="text-button" disabled={!connected} onClick={() => setRevision(current => current + 1)}>Otomatik oranları yenile</button>
      </div>
      {connected && !result && <p className="muted small" role="status">Otomatik oranlar yükleniyor…</p>}
      {result?.error && <p className="notice danger" role="alert">{result.error}</p>}
      {observations?.length === 0 && <p className="muted small">Bu maç için otomatik oran gözlemi bulunmuyor.</p>}
      {observations?.map((entry, index) => <AutomaticObservation key={`${entry.eventId}/${entry.observedAtUtc}`}
        entry={entry} game={game} latest={index === 0} />)}
    </div>}
  </details>;
}
