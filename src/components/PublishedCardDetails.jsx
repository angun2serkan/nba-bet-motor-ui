import { useState } from 'react';
import { date, integer, number, percent, season } from '../format.js';
import { cardHalf, cardIssueText, cardMetricLabels, dailyStatusLabel, dailyStatusTone, metricLabel } from '../playerCards.js';
const timestamp = value => value ? new Date(value).toLocaleString('tr-TR') : '—';
function Status({ value }) { return <span className={`badge ${dailyStatusTone(value)}`}>{dailyStatusLabel(value)}</span>; }

export function AnnualCardDetail({ card }) {
  const [scope, setScope] = useState('H1');
  const value = card.value, summary = value.summary, half = cardHalf(summary, scope);
  return <section className="panel daily-card-state annual-card-detail" aria-labelledby="annual-card-title">
    <div className="section-heading"><div><h2 id="annual-card-title">{card.playerName}</h2><p className="muted small">{season(value.seasonEndYear)} · sabit sezon kartı · <Status value={value.status} /></p></div></div>
    <p className="muted small">Yalnız bu tamamlanmış sezonun normal sezon verilerini içerir. Önceki sezon kartı veya günlük veri gerekmez. Yeni sezondaki form ve rol değişiklikleri günlük akışta ayrı hesaplanır.</p>
    {value.coverage && <p className={`notice ${value.coverage.excludedSeasonGameCount ? 'warning' : 'daily-preview-ready'}`}>Sezon kapsamı: {integer(value.coverage.seasonGameCount)} maç · {integer(value.coverage.includedSeasonGameCount)} dahil · {integer(value.coverage.excludedSeasonGameCount)} inceleme nedeniyle dışlanan. Oyuncunun {integer(value.coverage.includedPlayerGames)} dahil, {integer(value.coverage.excludedPlayerGames)} dışlanan kadro gözlemi var.</p>}
    <div className="scope-buttons" aria-label="Sabit kart yarı seçimi">{[['H1', 'İlk yarı'], ['H2', 'İkinci yarı']].map(([key, label]) => <button key={key} className={`scope-button ${scope === key ? 'active' : ''}`} aria-pressed={scope === key} onClick={() => setScope(key)}>{label}</button>)}</div>
    <p className="muted small">{integer(summary.gamesPlayed)} oynanan maç / {integer(summary.gamesObserved)} kadro gözlemi. Geçerli ve eksik maç sayıları her istatistik için ayrıdır. — eksik veya hesaplanamayan değer, 0 gerçek sıfırdır.</p>
    <div className="table-scroll"><table className="stats-table" aria-label="Sabit sezon kartı istatistikleri"><thead><tr><th>İstatistik</th><th>Toplam</th><th>Maç başı</th><th>Geçerli / eksik maç</th></tr></thead><tbody>{Object.entries(cardMetricLabels).map(([key, label]) => <tr key={key}><th>{label}</th><td>{number(half?.metrics?.[key]?.total)}</td><td>{number(half?.metrics?.[key]?.perGame)}</td><td>{integer(half?.metrics?.[key]?.validGames)} / {integer(half?.metrics?.[key]?.missingGames)}</td></tr>)}</tbody></table></div>
    <h3>Atış yüzdeleri</h3><p className="muted small">Sezonun toplam isabet / toplam deneme oranıdır. Sabit kart yüzdesi sonraki sezonun günlük isabet dengelemesine referans olur.</p>
    <div className="table-scroll"><table className="stats-table" aria-label="Sabit sezon atış yüzdeleri"><thead><tr><th>Atış</th><th>İsabet / deneme</th><th>Yüzde</th><th>Geçerli / eksik maç</th></tr></thead><tbody>{[['ft', 'FT'], ['fg2', '2P'], ['fg3', '3P']].map(([key, label]) => { const raw = half?.shooting?.[key]?.raw; return <tr key={key}><th>{label}</th><td>{number(raw?.numerator)} / {number(raw?.denominator)}</td><td>{percent(raw?.value)}</td><td>{integer(raw?.validGames)} / {integer(raw?.missingGames)}</td></tr>; })}</tbody></table></div>
    <h3>Rol ve atış dağılımı</h3><div className="table-scroll"><table className="stats-table" aria-label="Sabit sezon rol ve atış oranları"><thead><tr><th>Gösterge</th><th>Değer</th></tr></thead><tbody>
      {['participation', 'starterFrequency', 'h2TimeShare'].map(key => <tr key={key}><th>{metricLabel(key)}</th><td>{percent(summary[key]?.value)}</td></tr>)}
      {Object.entries(half?.ratios || {}).map(([key, ratio]) => <tr key={key}><th>{metricLabel(key)}</th><td>{key === 'astTov' ? number(ratio.value) : percent(ratio.value)}</td></tr>)}
    </tbody></table></div>
    {value.teamStints?.length > 0 && <details><summary>Takım dönemleri · {value.teamStints.length}</summary><ul>{value.teamStints.map(row => <li key={row.sequence}>Takım #{row.franchiseId} · {date(row.firstObservedDate)} – {date(row.lastObservedDate)} · {integer(row.gamesPlayed)} oynanan / {integer(row.gamesObserved)} kadro gözlemi</li>)}</ul></details>}
    {value.issues?.length > 0 && <details><summary>Veri kapsamı ve hesaplama açıklamaları · {value.issues.length}</summary><ul>{value.issues.map((issue, index) => <li key={index}>{cardIssueText(issue)}{issue.metricKey && ` · ${metricLabel(issue.metricKey)}`}{issue.gameId && ` · Maç #${issue.gameId}`}</li>)}</ul></details>}
    <details><summary>Kayıt bilgileri</summary><p className="muted small">Sabit kart #{card.cardId} · veri kesiti #{card.snapshotId} · {value.profileVersion} · hesaplama: {timestamp(card.calculatedAt)} · sezon kapanışı: {value.isSeasonClosed ? 'doğrulandı' : 'doğrulanmadı'}. Eski kart sürümü değişmez; yeniden üretim yeni kaynak varsa yeni bir sürüm oluşturabilir.</p></details>
  </section>;
}

export function DailyStateDetail({ state }) {
  const [scope, setScope] = useState('H1'), [mode, setMode] = useState('perGame');
  const value = state.value;
  const columns = [[`Sabit ${value.referenceSeasonEndYear ? season(value.referenceSeasonEndYear) : 'referans'}`, state.annualReference?.summary], ['Sezon içi', value.seasonToDate], ...[5, 10, 20].map(size => [`Son ${size}`, value.windows?.[size]])];
  const metricValue = (window, key, index) => {
    const metric = cardHalf(window, scope)?.metrics?.[key];
    return number(metric?.[mode === 'weightedPerGame' && index === 0 ? 'perGame' : mode]);
  };
  return <section className="panel daily-card-state" aria-labelledby="daily-state-title">
    <div className="section-heading"><div><h2 id="daily-state-title">{state.playerName}</h2><p className="muted small">{season(value.targetSeasonEndYear)} · {date(value.asOfDateExclusive)} öncesi · <Status value={value.status} /></p></div></div>
    <p className="muted small">Bu kayıt seçilen günün maçlarını içermez. Sabit referans ile sezon içi hesaplamalar ayrı gösterilir. — eksik veya hesaplanamayan değer, 0 gerçek sıfırdır.</p>
    {value.coverage && <p className="notice warning">Sezonun bu kesiminde {integer(value.coverage.seasonGameCount)} maçın {integer(value.coverage.includedSeasonGameCount)} tanesi hesaplamaya uygun; {integer(value.coverage.excludedSeasonGameCount)} maç inceleme nedeniyle dışlandı. Oyuncunun kapsama giren {integer(value.coverage.includedPlayerGames)}, dışlanan {integer(value.coverage.excludedPlayerGames)} kadro kaydı var.</p>}
    <div className="daily-card-view-controls"><div className="scope-buttons" aria-label="Yarı seçimi">{[['H1', 'İlk yarı'], ['H2', 'İkinci yarı']].map(([key, label]) => <button key={key} className={`scope-button ${scope === key ? 'active' : ''}`} aria-pressed={scope === key} onClick={() => setScope(key)}>{label}</button>)}</div><label>İstatistik gösterimi<select value={mode} onChange={event => setMode(event.target.value)}><option value="perGame">Maç başı</option><option value="total">Toplam</option><option value="weightedPerGame">Yakın maç ağırlıklı maç başı</option></select></label></div>
    {mode === 'weightedPerGame' && <p className="form-help">Son 5/10/20 pencereleri sırasıyla 5/10/20 maç yarı ömrü kullanır. Sabit kart sütununda maç başı değer gösterilir.</p>}
    <div className="table-scroll"><table className="stats-table" aria-label="Oyuncu kartı istatistikleri"><thead><tr><th>İstatistik</th>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>
      <tr><th>Oynanan / kadro gözlemi</th>{columns.map(([label, window]) => <td key={label}>{integer(window?.gamesPlayed)} / {integer(window?.gamesObserved)}</td>)}</tr>
      {Object.entries(cardMetricLabels).map(([key, label]) => <tr key={key}><th>{label}</th>{columns.map(([name, window], index) => <td key={name} title={window ? `${integer(cardHalf(window, scope)?.metrics?.[key]?.validGames)} geçerli, ${integer(cardHalf(window, scope)?.metrics?.[key]?.missingGames)} eksik maç` : ''}>{metricValue(window, key, index)}</td>)}</tr>)}
    </tbody></table></div>
    <h3>Atış yüzdeleri</h3><p className="muted small">Dengelenmiş yüzde, aynı yarı ve atış türündeki önceki sezon yüzdesinden 20 denemelik destek alır. Ham değerler de korunur.</p>
    <div className="table-scroll"><table className="stats-table" aria-label="Ham ve dengelenmiş atış yüzdeleri"><thead><tr><th>Atış / değer</th>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{[['ft', 'FT'], ['fg2', '2P'], ['fg3', '3P']].flatMap(([key, label]) => [
      <tr key={`${key}-raw`}><th>{label} · ham</th>{columns.map(([name, window]) => <td key={name}>{percent(cardHalf(window, scope)?.shooting?.[key]?.raw?.value)}</td>)}</tr>,
      <tr key={`${key}-weighted`}><th>{label} · yakın maç ağırlıklı</th>{columns.map(([name, window]) => <td key={name}>{percent(cardHalf(window, scope)?.shooting?.[key]?.raw?.weightedValue)}</td>)}</tr>,
      <tr key={`${key}-smoothed`}><th>{label} · dengelenmiş</th>{columns.map(([name, window], index) => <td key={name}>{index === 0 ? '—' : percent(cardHalf(window, scope)?.shooting?.[key]?.smoothedValue)}</td>)}</tr>,
    ])}</tbody></table></div>
    <h3>Rol ve süre göstergeleri</h3><div className="table-scroll"><table className="stats-table" aria-label="Oyuncunun rol göstergeleri"><thead><tr><th>Gösterge</th>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{[['participation', 'Katılım oranı'], ['starterFrequency', 'İlk beş sıklığı'], ['h2TimeShare', 'İkinci yarı süre payı']].map(([key, label]) => <tr key={key}><th>{label}</th>{columns.map(([name, window]) => <td key={name}>{percent(window?.[key]?.value)}</td>)}</tr>)}</tbody></table></div>
    <p className="form-help">Son kadro gözleminden bu yana {integer(value.daysSinceLastObservation)} gün · son katılımdan bu yana {integer(value.daysSinceLastParticipation)} gün. Katılım ve ilk beş oranları kadro gözlemleri üzerinden değerlendirilir.</p>
    {value.differences?.length > 0 && <details><summary>Form ve rol pencerelerinin karşılaştırması</summary><div className="table-scroll daily-comparisons"><table className="games-table"><thead><tr><th>Karşılaştırma</th><th>Yarı</th><th>Gösterge</th><th>Kısa pencere</th><th>Uzun pencere</th><th>Fark</th><th>Veri desteği</th></tr></thead><tbody>{value.differences.filter(row => row.metricKey !== 'secondsPlayed' && (row.scope == null || row.scope === scope || row.scope === (scope === 'H1' ? 0 : 1))).map((row, index) => <tr key={index}><td>{row.shortWindow} / {row.longWindow}</td><td>{row.scope == null ? 'Genel' : row.scope === 0 || row.scope === 'H1' ? 'İlk yarı' : 'İkinci yarı'}</td><td>{metricLabel(`${row.metricKey}/${row.valueKind}`)}</td><td>{number(row.shortValue)}</td><td>{number(row.longValue)}</td><td>{number(row.difference)}</td><td>{dailyStatusLabel(row.status)}</td></tr>)}</tbody></table></div></details>}
    {value.teamStints?.length > 0 && <details><summary>Takım dönemleri · {value.teamStints.length}</summary><ul>{value.teamStints.map(row => <li key={row.sequence}>Takım #{row.franchiseId} · {date(row.firstObservedDate)} – {date(row.lastObservedDate)} · {row.gamesPlayed} oynanan / {row.gamesObserved} kadro gözlemi</li>)}</ul></details>}
    {value.issues?.length > 0 && <details><summary>Veri kapsamı ve hesaplama açıklamaları · {value.issues.length}</summary><ul>{value.issues.map((issue, index) => <li key={index}>{cardIssueText(issue)}{issue.metricKey && ` · ${metricLabel(issue.metricKey)}`}{issue.gameId && ` · Maç #${issue.gameId}`}</li>)}</ul></details>}
    <details><summary>Kayıt bilgileri</summary><p className="muted small">Günlük kayıt #{state.stateId} · veri kesiti #{state.snapshotId} · sabit kart #{state.annualCardId ?? 'yok'} · {value.profileVersion} · hesaplama: {timestamp(state.calculatedAt)} · referans: {dailyStatusLabel(value.referenceStatus)}</p></details>
  </section>;
}

