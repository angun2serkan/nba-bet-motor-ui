import { useState } from 'react';
import { date, integer, minutes, number } from '../format.js';
import { cardSources, snapshotReason } from '../h2Snapshots.js';
import { paths, routeHref } from '../routes.js';

const stats = [['secondsPlayed', 'Süre'], ['pts', 'Sayı'], ['pf', 'Faul'], ['orb', 'Hücum ribaundu'], ['drb', 'Savunma ribaundu'],
  ['trb', 'Toplam ribaund'], ['ast', 'Asist'], ['stl', 'Top çalma'], ['blk', 'Blok'], ['tov', 'Top kaybı'], ['fgm', 'Saha içi isabet'],
  ['fga', 'Saha içi deneme'], ['fg2m', 'İki sayı isabet'], ['fg2a', 'İki sayı deneme'], ['fg3m', 'Üç sayı isabet'], ['fg3a', 'Üç sayı deneme'],
  ['ftm', 'Serbest atış isabet'], ['fta', 'Serbest atış deneme']];
const averageTime = value => value == null ? '—' : minutes(Math.round(value));
const idLabel = id => id == null ? '—' : `#${id}`;
const qualityLabels = values => values?.length ? values.map(snapshotReason).join(' · ') : null;

function HalftimeBox({ half }) {
  return <details><summary>Çeyreklere göre ilk yarı box-score</summary><div className="table-scroll"><table className="games-table" aria-label="Dondurulmuş ilk yarı istatistikleri"><thead><tr><th>İstatistik</th><th>Q1</th><th>Q2</th><th>H1</th></tr></thead>
    <tbody>{stats.map(([key, label]) => { const format = key === 'secondsPlayed' ? minutes : integer;
      return <tr key={key}><th scope="row">{label}</th><td>{format(half.q1?.stats?.[key])}</td><td>{format(half.q2?.stats?.[key])}</td><td>{format(half.h1?.[key])}</td></tr>;
    })}<tr><th scope="row">+/−</th><td>{integer(half.q1?.plusMinus)}</td><td>{integer(half.q2?.plusMinus)}</td><td>{integer(half.h1PlusMinus)}</td></tr></tbody></table></div></details>;
}
function CardHistory({ card }) {
  const [half, setHalf] = useState('h1');
  if (!card) return <p className="empty">Maç öncesi kart kaydı bulunmuyor.</p>;
  const windows = [...(card.annual ? [{ label: 'Önceki sezon', window: card.annual }] : []),
    ...(card.windows || []).map(window => ({ label: window.size === 0 ? 'Sezon içi' : `Son ${window.size}`, window }))];
  return <><p className="form-help">{cardSources[card.source] ?? card.source} · {date(card.asOfDateExclusive)} öncesi</p>
    {windows.length > 0 && <><div className="table-scroll"><table className="games-table" aria-label="Maç öncesi kart süreleri"><thead><tr><th>Dönem</th><th>Gözlenen / oynanan maç</th><th>Ort. H1</th><th>Ort. H2</th><th>Son gözlem</th></tr></thead>
      <tbody>{windows.map(({ label, window }) => <tr key={label}><th scope="row">{label}</th><td>{integer(window.gamesObserved)} / {integer(window.gamesPlayed)}</td><td>{averageTime(window.h1?.secondsPerGame)}</td><td>{averageTime(window.h2?.secondsPerGame)}</td><td>{date(window.latestObservedDate)}</td></tr>)}</tbody></table></div>
      <details><summary>Kart istatistikleri ve örnek sayıları</summary><div className="scope-buttons" role="group" aria-label="Geçmiş kartın yarısı">{[['h1', 'Geçmiş H1'], ['h2', 'Geçmiş H2']].map(([key, label]) => <button key={key} type="button" className={`scope-button ${half === key ? 'active' : ''}`} aria-pressed={half === key} onClick={() => setHalf(key)}>{label}</button>)}</div>
        <div className="table-scroll"><table className="games-table" aria-label="Geçmiş kartın maç başına istatistikleri"><thead><tr><th>Maç başına</th>{windows.map(({ label }) => <th key={label}>{label}</th>)}</tr></thead><tbody>
          {stats.map(([key, name]) => <tr key={key}><th scope="row">{name}</th>{windows.map(({ label, window }) => {
            const summary = window[half], metric = key === 'secondsPlayed' ? summary : summary?.stats?.[key];
            return <td key={label}>{key === 'secondsPlayed' ? averageTime(metric?.secondsPerGame) : number(metric?.perGame)}<small className="h2-snapshot-support">{integer(metric?.validGames)} geçerli / {integer(metric?.missingGames)} eksik</small></td>;
          })}</tr>)}
        </tbody></table></div></details></>}
  </>;
}
export default function H2SnapshotPlayer({ value, game, depth }) {
  const { input, target } = value;
  const { halftime, card, teamScore, depthPositions } = input;
  const historical = card?.datasetId && card?.playerDayId && card?.manifestHash;
  return <div className="h2-snapshot-player">
    <section aria-label="Devredeki girdiler"><h4>Devredeki girdiler</h4>
      <dl className="h2-report-metrics"><div><dt>H1 süresi</dt><dd>{minutes(value.h1Seconds)}</dd></div><div><dt>H1 faul</dt><dd>{integer(halftime?.h1?.pf)}</dd></div><div><dt>Takımın devre farkı</dt><dd>{integer(teamScore?.scoreDifference)}</dd></div></dl>
      {qualityLabels(halftime?.quality) && <p className="notice warning">{qualityLabels(halftime.quality)}</p>}
      {halftime && <HalftimeBox half={halftime} />}
      <h4>Depth chart</h4><p>{depthPositions?.length ? depthPositions.map(item => `${item.positionCode} · ${item.rank}. tercih`).join(' / ') : 'Bu oyuncunun eşleşen pozisyon sırası yok.'}</p>
      {depth && <p className="form-help">{depth.teamName} · kaynak {idLabel(depth.sourceVersionId)} · düzen {idLabel(depth.revisionId)}</p>}
      <h4>Maç öncesi oyuncu kartı</h4><CardHistory card={card} />
    </section>
    <section className="h2-snapshot-target" aria-label="Gerçekleşen ikinci yarı"><h4>Gerçekleşen ikinci yarı</h4>
      <dl className="h2-report-metrics"><div><dt>Q3</dt><dd>{minutes(target.q3Seconds)}</dd></div><div><dt>Q4</dt><dd>{minutes(target.q4Seconds)}</dd></div><div><dt>Hedef · Q3 + Q4</dt><dd>{minutes(target.h2Seconds)}</dd></div></dl>
      {qualityLabels(target.quality) && <p className="notice warning">{qualityLabels(target.quality)}</p>}
    </section>
    <details><summary>Kullanılan kayıtlar ve sürümler</summary><dl className="h2-study-definition">
      <div><dt>Q1 / Q2 kaynak kaydı</dt><dd>{idLabel(halftime?.q1?.sourceSnapshotId)} / {idLabel(halftime?.q2?.sourceSnapshotId)}</dd></div>
      <div><dt>Q3 / Q4 hedef kaydı</dt><dd>{idLabel(target.q3SourceSnapshotId)} / {idLabel(target.q4SourceSnapshotId)}</dd></div>
      <div><dt>Kart profili</dt><dd>{card?.profileVersion || '—'}</dd></div>
      {card?.sourceSnapshotId != null && <div><dt>Kart kaynak kaydı</dt><dd>{idLabel(card.sourceSnapshotId)}</dd></div>}
      {historical && <div><dt>Tarihsel veri seti</dt><dd><a href={routeHref(paths.historicalCardArchive, { seasonEndYear: game.seasonEndYear, datasetId: card.datasetId, expectedManifestHash: card.manifestHash, asOfDateExclusive: card.asOfDateExclusive, playerId: value.playerId })}>Veri seti #{card.datasetId} · oyuncu-gün #{card.playerDayId}</a></dd></div>}
      {card?.annual && card.annualCardId == null && <div><dt>Önceki sezon referansı</dt><dd>Yayın {idLabel(card.annualPublicationId)} · dışlanan maçlar çıkarılarak hesaplandı.</dd></div>}
      {card?.annualResultHash && <div><dt>Önceki sezon kart hash’i</dt><dd><code>{card.annualResultHash}</code></dd></div>}
      {card?.annualCardId != null && <div><dt>Önceki sabit kart</dt><dd><a href={routeHref(paths.annualCardArchive, { seasonEndYear: game.seasonEndYear - 1, publicationId: card.annualPublicationId, cardId: card.annualCardId })}>Yayın #{card.annualPublicationId} · kart #{card.annualCardId}</a></dd></div>}
      {card?.resultHash && <div><dt>Kart sonuç hash’i</dt><dd><code>{card.resultHash}</code></dd></div>}
      <div><dt>Oyuncu girdisinin hash’i</dt><dd><code>{value.inputHash}</code></dd></div>
    </dl></details>
  </div>;
}
