import { useState } from 'react';
import { integer, number, percent } from '../format.js';
import { deviationGroups, marginBands, marginSides } from '../h2Deviations.js';
import { foulBands, foulMethods, h1BandLabel } from '../h2Fouls.js';
import { roleTime } from '../h2Roles.js';
import { h2SeasonLabel } from '../h2TestDefinitions.js';
import { signed } from '../h2Trends.js';
import { paths, routeHref } from '../routes.js';
import './h2Role.css';

const share = (n, total) => total ? percent(n / total) : '—';
const interval = (low, high) => low == null || high == null ? '—' : signed(low) + ' ile ' + signed(high);
const addSource = reportId => routeHref(paths.reports, {reportId});

function Filter({ label, options, value, change }) {
  return <label className="h2-role-filter">{label}<select aria-label={label} value={value} onChange={e => change(e.target.value)}>
    {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </select></label>;
}

function Comparisons({ rows }) {
  const [reference,setReference] = useState('raw');
  const visible = rows.filter(row => row.reference === reference);
  return <><h4>Faul bilgisi tahmini iyileştiriyor mu?</h4>
    <p className="form-help">Kazanım, iki yöntemin aynı oyuncu-maçlardaki ortalama mutlak hata farkıdır. Pozitif değer aday yöntemin hatayı azalttığını gösterir.</p>
    <Filter label="Yöntem karşılaştırmasının referansı" options={Object.fromEntries(Object.entries(foulMethods).filter(([key]) => rows.some(row => row.reference === key)))} value={reference} change={setReference} />
    <div className="table-scroll"><table className="games-table" aria-label="Faul yöntemlerinin ortak oyuncu-maçlarda karşılaştırması">
      <thead><tr><th>Referans</th><th>Aday</th><th>Oyuncu-maç</th><th>Maç</th><th>Referans hatası (sn)</th><th>Aday hatası (sn)</th><th>Kazanım (sn)</th><th>%95 aralık (sn)</th></tr></thead>
      <tbody>{visible.map(c => <tr key={c.reference + '-' + c.candidate}><th scope="row">{foulMethods[c.reference]}</th>
        <td>{foulMethods[c.candidate]}</td><td>{integer(c.referenceMetrics.scored)}</td><td>{integer(c.referenceMetrics.games)}</td>
        <td>{number(c.referenceMetrics.maeSeconds)}</td><td>{number(c.candidateMetrics.maeSeconds)}</td><td>{signed(c.gainSeconds)}</td>
        <td>{interval(c.low95Seconds,c.high95Seconds)}</td></tr>)}</tbody>
    </table></div>
  </>;
}

function MarginTable({ data, group }) {
  const [side, setSide] = useState('all'), [reference, setReference] = useState('comparison');
  const cells = data.margins.filter(c => c.group === group && c.side === side);
  const rows = Object.keys(marginBands).map(band => cells.find(c => c.band === band)).filter(Boolean);
  return <><h4>Devre skor farkına göre hata ve yönü</h4>
    <div className="h2-role-fields">
      <Filter label="Takımın devre durumu" options={marginSides} value={side} change={setSide} />
      <Filter label="Karşılaştırma referansı" options={{comparison:foulMethods.raw,r05Comparison:foulMethods.r05}} value={reference} change={setReference} />
    </div>
    <p className="form-help">Aday, faul grubunu kullanan tahmindir. Ortalama imzalı hata tahminden gerçekleşen H2 çıkarılarak hesaplanır. Eksi değer düşük, artı değer yüksek tahmini gösterir.</p>
    {rows.some(r => r[reference].candidateMetrics.scored > 0) ? <div className="table-scroll"><table className="games-table" aria-label="Devre skor farkına göre faul bilgisinin katkısı">
      <thead><tr><th>Devre farkı</th><th>Ortak oyuncu-maç</th><th>Maç</th><th>Kazanım (sn)</th><th>%95 aralık (sn)</th>
        <th>Referans → aday mutlak hata (sn)</th><th>Referans → aday imzalı hata (sn)</th><th>Aday düşük / yüksek / eşit</th></tr></thead>
      <tbody>{rows.map(c => {
        const p = c[reference], a = p.referenceMetrics, b = p.candidateMetrics;
        return <tr key={c.band}><th scope="row">{marginBands[c.band]}</th><td>{integer(b.scored)}</td><td>{integer(b.games)}</td>
          <td>{signed(p.gainSeconds)}</td><td>{interval(p.low95Seconds,p.high95Seconds)}</td><td>{number(a.maeSeconds)} → {number(b.maeSeconds)}</td>
          <td>{signed(a.biasSeconds)} → {signed(b.biasSeconds)}</td><td>{share(b.under,b.scored)} / {share(b.over,b.scored)} / {share(b.tied,b.scored)}</td></tr>;
      })}</tbody></table></div> : <p className="empty">Bu devre durumu ve oyuncu grubunda karşılaştırılabilen tahmin yok.</p>}
  </>;
}

function Observed({ data, group, width }) {
  const [time, setTime] = useState('all'), [foul, setFoul] = useState('all');
  const h1Keys = ['all','zero', ...Array.from({length:Math.ceil(24 / width)}, (_, i) => String(i+1)), 'unknown'];
  const filtered = data.fouls.filter(c => c.group === group && c.h1Band === time && (foul === 'all' || c.foulBand === foul))
    .sort((a,b) => Object.keys(foulBands).indexOf(a.foulBand) - Object.keys(foulBands).indexOf(b.foulBand));
  return <details><summary>H1 süresine ve faul sayısına göre gerçekleşen H2</summary>
    <div className="h2-role-fields"><Filter label="İlk yarı süresi" value={time} change={setTime}
      options={Object.fromEntries(h1Keys.map(k => [k,h1BandLabel(k,width)]))} /><Filter label="İlk yarı faul grubu" value={foul}
        options={{ all:'Tüm faul grupları', ...foulBands }} change={setFoul} /></div>
    {filtered.some(c => c.eligible > 0) ? <div className="table-scroll"><table className="games-table" aria-label="Faul grubuna göre gerçekleşen süreler">
      <thead><tr><th>H1 faulü</th><th>Ölçülen / aday</th><th>Maç</th><th>Ort. Q1 faulü</th><th>Ort. Q2 faulü</th>
        <th>Ort. H1</th><th>Gerçekleşen ort. H2</th><th>H2 için %95 aralık (sn)</th></tr></thead>
      <tbody>{filtered.map(c => <tr key={c.foulBand}><th scope="row">{foulBands[c.foulBand]}</th><td>{integer(c.observed)} / {integer(c.eligible)}</td>
        <td>{integer(c.games)}</td><td>{number(c.meanQ1Pf)}</td><td>{number(c.meanQ2Pf)}</td>
        <td>{roleTime(c.meanH1Seconds)}</td><td>{roleTime(c.meanH2Seconds)}</td><td>{interval(c.low95Seconds,c.high95Seconds)}</td></tr>)}</tbody>
    </table></div> : <p className="empty">Bu H1 süresi ve faul grubunda oyuncu-maç kaydı yok.</p>}
  </details>;
}

function MatchedFouls({ data, group }) {
  const rows = [['Benzer roldeki oyuncular', data.matched],['Aynı oyuncu ve takım', data.playerMatched]]
    .map(([label, list]) => ({label, row:list.find(c => c.group === group)})).filter(v => v.row);
  return <><h4>Benzer koşullarda 1 ve 3 faulle oynanan maçlar</h4>
    <p className="form-help">Sezon, H1 süre aralığı, ilk beş durumu, depth chart rolü ve önündeki oyuncuların kadro durumu eşleştirilir. Süre farkı, bu koşullar altında 3 faullü ve 1 faullü maçlarda gerçekleşen ortalama H2 farkıdır.</p>
    <div className="table-scroll"><table className="games-table" aria-label="Bir ve üç faulde eşleştirilmiş H2 süreleri">
      <thead><tr><th>Karşılaştırma</th><th>1 / 3 faullü oyuncu-maç</th><th>Maç</th><th>Koşul grubu</th>
        <th>1 faulde H2</th><th>3 faulde H2</th><th>Fark (sn)</th><th>%95 aralık (sn)</th></tr></thead>
      <tbody>{rows.map(({label,row:r}) => <tr key={label}><th scope="row">{label}</th><td>{integer(r.oneCount)} / {integer(r.threeCount)}</td>
        <td>{integer(r.games)}</td><td>{integer(r.strata)}</td><td>{roleTime(r.oneMeanH2Seconds)}</td><td>{roleTime(r.threeMeanH2Seconds)}</td>
        <td>{signed(r.differenceSeconds)}</td><td>{interval(r.low95Seconds,r.high95Seconds)}</td></tr>)}</tbody>
    </table></div>{rows.every(({row}) => !row.strata) && <p className="empty">Bu grupta iki faul düzeyini karşılaştıracak kadar benzer maç yok.</p>}
  </>;
}

export default function H2FoulReport({ value }) {
  const [year,setYear] = useState('all'), [group,setGroup] = useState('all');
  const years = {all:'Dört sezon birlikte', ...Object.fromEntries(value.seasons.map(s=>[s.seasonEndYear,h2SeasonLabel(s.seasonEndYear)]))};
  const data = year === 'all' ? value.evaluation : value.seasons.find(s => String(s.seasonEndYear) === year).evaluation;
  const methods = data.groups.filter(c => c.group === group);
  return <section className="h2-snapshot-report h2-role-report h2-deviation-report" aria-label="R07 ilk yarı faul raporu">
    <p className="h2-study-purpose">{value.purpose}</p>
    <div className="h2-role-fields"><Filter label="Sonuç dönemi" options={years} value={year} change={setYear} />
      <Filter label="Oyuncu grubu" options={deviationGroups} value={group} change={setGroup} /></div>
    <p className="form-help">{integer(data.games)} maç · {integer(data.playerGames)} aday oyuncu-maç</p>
    <Comparisons rows={data.comparisons.filter(c => c.group === group)} />
    <MarginTable data={data} group={group} />
    <MatchedFouls data={data} group={group} />
    <Observed data={data} group={group} width={value.h1BandMinutes} />
    <details><summary>Yöntemlerin kapsamı ve hata yönü</summary><div className="table-scroll"><table className="games-table" aria-label="Faul yöntemlerinin kapsamı">
      <thead><tr><th>Yöntem</th><th>Ölçülen / aday</th><th>Maç</th><th>Ort. tahmin</th><th>Ort. gerçekleşen</th>
        <th>İmzalı hata (sn)</th><th>Düşük / yüksek / eşit tahmin</th></tr></thead><tbody>{methods.map(({method,metrics:m}) =>
        <tr key={method}><th scope="row">{foulMethods[method]}</th><td>{integer(m.scored)} / {integer(m.eligible)}</td><td>{integer(m.games)}</td>
          <td>{roleTime(m.meanForecastSeconds)}</td><td>{roleTime(m.meanActualSeconds)}</td><td>{signed(m.biasSeconds)}</td>
          <td>{share(m.under,m.scored)} / {share(m.over,m.scored)} / {share(m.tied,m.scored)}</td></tr>)}</tbody>
    </table></div></details>
    <details><summary>Hesaplama ve kaynak raporlar</summary>
      <p>Benzer H1 sürelerini karşılaştırma aralığı {value.h1BandMinutes} dakikadır. Sıfır süre kendi grubunda incelenir.</p>
      <dl className="h2-study-definition">
        <div><dt>Faulsüz temel</dt><dd>Güncel H1 süresi, H1’in sıfır olması, gerçek ilk beş durumu, depth chart rolü ve oyuncunun önündekilerin kadro durumu.</dd></div>
        <div><dt>Faul sayısı ve faul grubu</dt><dd>İlki kişisel faul toplamını doğrusal kullanır. İkincisi 0, 1, 2, 3 ve 4+ faul düzeylerini ayrı öğrenir. Çeyrekli sürüm buna Q2 faulü eksi Q1 faulünü ekler.</dd></div>
        <div><dt>Eşleştirilmiş süre farkı</dt><dd>Her koşul grubunda 1 ve 3 faul için en az ikişer farklı maç gerekir. Grup ortalamaları üç faullü oyuncu-maç sayısıyla ağırlıklandırılır.</dd></div>
        <div><dt>%95 aralık</dt><dd>Belirsizlik hesabında aynı maçtaki oyuncular birlikte ele alınır. Aralığı hesaplayacak kadar maç yoksa çizgi gösterilir.</dd></div>
      </dl>
      <ul>{value.notes.map(note => <li key={note}>{note}</li>)}</ul>
      <div className="h2-study-links"><a href={addSource(value.sourceRunId)}>Kaynak R06 raporu</a>
        <a href={addSource(value.baselineRunId)}>Kaynak R05 tahmin raporu</a><a href={addSource(value.snapshotRunId)}>Kaynak R03 devre kayıtları</a></div>
    </details>
  </section>;
}
