import { useState } from 'react';
import { date, integer, number, percent } from '../format.js';
import { deviationBands, deviationGroups, deviationMethods, marginBands, marginSides, marginType } from '../h2Deviations.js';
import { roleTime } from '../h2Roles.js';
import { h2SeasonLabel } from '../h2TestDefinitions.js';
import { signed } from '../h2Trends.js';
import { paths, routeHref } from '../routes.js';
import './h2Role.css';

function Select({ label, value, options, change }) {
  return <label className="h2-role-filter">{label}<select value={value} onChange={e => change(e.target.value)}>
    {Object.entries(options).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
  </select></label>;
}

const share = (n, total) => total ? percent(n / total) : '—';
function DirectionTable({ title, firstHeading, rows, bars = false }) {
  const scale = Math.max(1, ...rows.map(r => Math.abs(r.metrics.biasSeconds ?? 0)));
  return <div className="table-scroll"><table className="games-table" aria-label={title}>
    <thead><tr><th>{firstHeading}</th><th>Ölçülen / aday oyuncu-maç</th><th>Maç</th><th>Ort. imzalı hata (sn)</th>
      <th>Ortanca hata (sn)</th><th>Mutlak hata (sn)</th><th>Düşük tahmin</th><th>Yüksek tahmin</th><th>Eşit</th></tr></thead>
    <tbody>{rows.map(({ key, label, metrics: m }) => <tr key={key}><th scope="row">{label}</th>
      <td>{integer(m.scored)} / {integer(m.eligible)}</td><td>{integer(m.games)}</td>
      <td>{signed(m.biasSeconds)}{bars && m.biasSeconds != null && <span aria-hidden="true" className="h2-bias-bar"><i
        className={m.biasSeconds < 0 ? 'negative' : 'positive'} style={{ width: Math.abs(m.biasSeconds) / scale * 50 + '%' }} /></span>}</td>
      <td>{signed(m.medianErrorSeconds)}</td><td>{number(m.maeSeconds)}</td><td>{share(m.under,m.scored)}</td>
      <td>{share(m.over,m.scored)}</td><td>{share(m.tied,m.scored)}</td></tr>)}</tbody>
  </table></div>;
}
function MarginResults({ data, group }) {
  const [side, setSide] = useState('all');
  const selected = data.margins.filter(c => c.side === side && c.group === group);
  const rows = Object.keys(marginBands).map(band => selected.find(c => c.band === band)).filter(Boolean)
    .map(c => ({ key: c.band, label: marginBands[c.band], metrics: c.metrics }));
  const scope = group === 'all' ? ['starter','bench_played','bench_zero'] : [group];
  const contrast = scope.map(key => {
    const cells = data.margins.filter(c => c.side === side && c.group === key);
    return {key, close:cells.find(c => c.band === '1-5')?.metrics, large:cells.find(c => c.band === '21+')?.metrics};
  }).filter(c => c.close?.scored && c.large?.scored);
  return <>
    <Select label="Takımın devre durumu" options={marginSides} value={side} change={setSide} />
    {contrast.length > 0 && <>
      <h4>Yakın ve açık farkta ortalama hata</h4>
      <div className="table-scroll"><table className="games-table" aria-label="Yakın ve açık farkta oyuncu grupları"><thead>
        <tr><th>Oyuncu grubu</th><th>1–5 sayı (sn)</th><th>21+ sayı (sn)</th></tr>
      </thead><tbody>{contrast.map(c => <tr key={c.key}><th scope="row">{deviationGroups[c.key]}</th>
        <td>{signed(c.close.biasSeconds)}<small>{integer(c.close.scored)} oyuncu-maç</small></td>
        <td>{signed(c.large.biasSeconds)}<small>{integer(c.large.scored)} oyuncu-maç</small></td></tr>)}</tbody></table></div>
    </>}
    <h4>Skor farkına göre R05 hatası</h4>
    <p className="form-help">Her satır devredeki sayı farkını gösterir. “Takım önde” ve “Takım geride” seçimleri farkı oyuncunun takımı açısından inceler.</p>
    {rows.some(r => r.metrics.eligible > 0) ? <DirectionTable title="Devre skor farkına göre R05 hatası" firstHeading="Fark (sayı)" rows={rows} bars />
      : <p className="empty">Seçilen koşullara uyan oyuncu-maç bulunmuyor.</p>}
  </>;
}
function MatchedResults({ data, group }) {
  const rows = data.comparisons.filter(c => c.group === group);
  return <>
    <h4>Aynı oyuncu-maçlarda tahmin karşılaştırması</h4>
    <p className="form-help">Hata azalması, referansın ortalama mutlak hatasından adayın hatasını çıkarır. Pozitif değer iyileşmedir.</p>
    <div className="table-scroll"><table className="games-table" aria-label="R06 ortak oyuncu-maç karşılaştırmaları"><thead><tr>
      <th>Referans</th><th>Aday</th><th>Ortak oyuncu-maç</th><th>Referans hatası (sn)</th><th>Aday hatası (sn)</th><th>Hata azalması (sn)</th>
    </tr></thead><tbody>{rows.map(c => <tr key={c.reference + '-' + c.candidate}>
      <th scope="row">{deviationMethods[c.reference]}</th><td>{deviationMethods[c.candidate]}</td><td>{integer(c.candidateMetrics.scored)}</td>
      <td>{number(c.referenceMetrics.maeSeconds)}</td><td>{number(c.candidateMetrics.maeSeconds)}</td><td>{signed(c.gainSeconds)}</td>
    </tr>)}</tbody></table></div>
  </>;
}
function DeviationResults({ data, group }) {
  const rows = data.deviations.filter(c => c.group === group);
  const examples = (data.examples ?? []).filter(c => group === 'all' || c.group === group);
  const r05Rows = data.groups.filter(c => c.method === 'r05' && (group === 'all' || c.group === group));
  const directions = r05Rows.map(c => ({ key: c.group, label: deviationGroups[c.group], metrics: c.metrics }));
  const methods = data.groups.filter(c => c.group === group).map(c => ({ key: c.method, label: deviationMethods[c.method], metrics: c.metrics }));
  return <>
    <h4>R05 hangi oyuncularda yüksek veya düşük kaldı?</h4>
    <DirectionTable title="Oyuncu gruplarına göre R05 hatası" firstHeading="Oyuncu grubu" rows={directions} />
    <MatchedResults data={data} group={group} />
    <details><summary>Alışılmış H1 süresi, çeyrekler ve gerçekleşen H2</summary>
      <p className="form-help">H1 sapması, bugünkü ilk yarı süresi ile oyuncunun aynı takım dönemindeki geçmiş H1 ortalaması arasındaki farktır. H2 dağılımı gerçekleşen sürelerden hesaplanır.</p>
      <div className="table-scroll"><table className="games-table" aria-label="H1 sapmasına göre gerçekleşen H2"><thead><tr>
        <th>H1 sapma grubu</th><th>H2 kaydı / aday</th><th>Alışılmış H1</th><th>Güncel H1</th><th>Ort. sapma (sn)</th>
        <th>Ort. Q1</th><th>Ort. Q2</th><th>Ort. H2</th><th>Ortanca H2</th><th>H2 orta %50</th>
      </tr></thead><tbody>{rows.map(r => <tr key={r.band}><th scope="row">{deviationBands[r.band]}</th>
        <td>{integer(r.withTarget)} / {integer(r.eligible)}</td><td>{roleTime(r.meanExpectedH1Seconds)}</td><td>{roleTime(r.meanH1Seconds)}</td>
        <td>{signed(r.meanDeltaSeconds)}</td><td>{roleTime(r.meanQ1Seconds)}</td><td>{roleTime(r.meanQ2Seconds)}</td>
        <td>{roleTime(r.meanH2Seconds)}</td><td>{roleTime(r.medianH2Seconds)}</td><td>{roleTime(r.p25H2Seconds)} – {roleTime(r.p75H2Seconds)}</td>
      </tr>)}</tbody></table></div>
    </details>
    <details><summary>Her yöntemin hata yönü ve kapsamı</summary><DirectionTable firstHeading="Yöntem" title="R06 yöntemlerinin hata yönü" rows={methods} /></details>
    {examples.length > 0 && <details><summary>Örnek oyuncu-maçları incele</summary>
      <div className="table-scroll"><table className="games-table" aria-label="R06 örnek oyuncu-maçlar"><thead><tr>
        <th>Oyuncu</th><th>Maç günü</th><th>Oyuncu grubu</th><th>Geçmiş maç</th><th>Alışılmış H1</th><th>Güncel H1</th>
        <th>Q1</th><th>Q2</th><th>H1 sapması (sn)</th><th>R05 tahmini</th><th>Çeyrekli tahmin</th><th>Gerçekleşen H2</th>
      </tr></thead><tbody>{examples.map(r => <tr key={r.gameId + '-' + r.playerId}><th scope="row">{r.playerName || 'Oyuncu #' + r.playerId}</th>
        <td>{date(r.gameDate)}</td><td>{deviationGroups[r.group]}</td><td>{integer(r.historyGames)}</td><td>{roleTime(r.expectedH1Seconds)}</td>
        <td>{roleTime(r.h1Seconds)}</td><td>{roleTime(r.q1Seconds)}</td><td>{roleTime(r.q2Seconds)}</td><td>{signed(r.deltaSeconds)}</td>
        <td>{roleTime(r.r05Seconds)}</td><td>{roleTime(r.quartersSeconds)}</td><td>{roleTime(r.actualH2Seconds)}</td></tr>)}</tbody></table></div>
    </details>}
  </>;
}
export default function H2DeviationReport({ value }) {
  const [year, setYear] = useState('all'), [group, setGroup] = useState('all');
  const margin = value.reportType === marginType;
  const years = { all: 'Dört sezon birlikte', ...Object.fromEntries(value.seasons.map(s => [s.seasonEndYear, h2SeasonLabel(s.seasonEndYear)])) };
  const data = year === 'all' ? value.evaluation : value.seasons.find(s => String(s.seasonEndYear) === year).evaluation;
  return <section className="h2-snapshot-report h2-role-report h2-deviation-report" aria-label={margin ? 'Devre skor farkı raporu' : 'R06 H1 sapması raporu'}>
    <p className="h2-study-purpose">{value.purpose}</p>
    <div className="h2-role-fields">
      <Select label="Sonuç dönemi" value={year} options={years} change={setYear} />
      <Select label="Oyuncu grubu" value={group} options={deviationGroups} change={setGroup} />
    </div>
    <p className="form-help">{integer(data.games)} maç · {integer(data.playerGames)} aday oyuncu-maç · {integer(data.measured)} ölçülen R05 tahmini</p>
    <p className="form-help">İmzalı hata = tahmin − gerçekleşen H2. Eksi değer süreyi düşük, artı değer yüksek tahmin ettiğimizi gösterir. Mutlak hata yönü dikkate almadan farkın büyüklüğünü ölçer. Yüzdeler ölçülen tahminler üzerinden hesaplanır.</p>
    {margin ? <MarginResults data={data} group={group} /> : <DeviationResults data={data} group={group} />}
    <details><summary>Hesaplama ve kaynak raporlar</summary>
      {!margin && <>
        <p>Alışılmış H1, bu takım dönemindeki son {value.historyWindow} maçın geçerli H1 sürelerinin ortalamasıdır. En az {value.minGames} geçerli maç gerekir.</p>
        <dl className="h2-study-definition">
          <div><dt>H1 sapması (Δ)</dt><dd>Bugünkü H1 − alışılmış H1.</dd></div>
          <div><dt>Çeyrek farkı (D)</dt><dd>Q2 − Q1. Aynı ilk yarı toplamında sürenin hangi çeyrekte yoğunlaştığını gösterir.</dd></div>
          <div><dt>Çeyrekli Ridge tahmini</dt><dd>Temel terimler + β × Δ / 720 + γ × D / 720. Süreler saniyedir. Temel terimler güncel H1’i, sıfır süreyi, ilk beş durumunu ve depth chart rolünü içerir. β ve γ günlük eğitimde öğrenilen katsayılardır.</dd></div>
        </dl>
        <p>Üç Ridge modeli aynı geçmiş oyuncu-maçlarda ayrı ayrı eğitilir. Eğitim için aynı sezonun önceki günlerinden en az 30 tam kayıt gerekir. H2 tahmini 0–24 dakika aralığında tutulur.</p>
      </>}
      {value.notes.length > 0 && <ul>{value.notes.map(note => <li key={note}>{note}</li>)}</ul>}
      <div className="h2-study-links">
        <a href={routeHref(paths.reports, {reportId:value.sourceRunId})}>Kaynak R05 tahmin raporu</a>
        <a href={routeHref(paths.reports, {reportId:value.snapshotRunId})}>Kaynak R03 devre kayıtları</a>
      </div>
    </details>
  </section>;
}
