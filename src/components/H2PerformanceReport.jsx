import { useState } from 'react';
import { integer, number, percent } from '../format.js';
import { deviationGroups, marginBands, marginSides } from '../h2Deviations.js';
import { performanceMethods, performanceWindows, statGroups, statLabels, windowName } from '../h2Performance.js';
import { roleTime } from '../h2Roles.js';
import { h2SeasonLabel } from '../h2TestDefinitions.js';
import { signed } from '../h2Trends.js';
import { paths, routeHref } from '../routes.js';
import H2PerformancePlayers from './H2PerformancePlayers.jsx';
import './h2Role.css';

const gainFormat = new Intl.NumberFormat('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:3,signDisplay:'exceptZero'});
const gain = seconds => Number.isFinite(seconds) ? gainFormat.format(seconds) : '—';
const gainRange = p => p.low95Seconds == null || p.high95Seconds == null ? '—' : gain(p.low95Seconds) + ' ile ' + gain(p.high95Seconds);
const rate = (count,total) => total > 0 ? percent(count / total) : '—';
const sourceHref = reportId => routeHref(paths.reports,{reportId});

function Filter({ label, value, change, options }) {
  return <label className="h2-role-filter">{label}<select aria-label={label} value={value} onChange={e => change(e.target.value)}>
    {Object.entries(options).map(([k,v]) => <option value={k} key={k}>{v}</option>)}</select></label>;
}

function PairTable({ label, rows }) {
  return <div className="table-scroll"><table className="games-table" aria-label={label}><thead><tr>
    <th>Eklenen bilgi / aday</th><th>Ortak oyuncu-maç</th><th>Ölçüm dışı</th><th>Maç</th><th>Referans MAE (sn)</th><th>Aday MAE (sn)</th><th>Kazanım (sn)</th><th>%95 aralık (sn)</th>
  </tr></thead><tbody>{rows.map(p => <tr key={p.candidate}><th scope="row">{performanceMethods[p.candidate]}</th>
    <td>{integer(p.candidateMetrics.scored)}</td><td>{integer(p.candidateMetrics.eligible - p.candidateMetrics.scored)}</td><td>{integer(p.candidateMetrics.games)}</td><td>{number(p.referenceMetrics.maeSeconds)}</td>
    <td>{number(p.candidateMetrics.maeSeconds)}</td><td>{gain(p.gainSeconds)}</td><td>{gainRange(p)}</td></tr>)}</tbody></table></div>;
}

function Comparisons({ data, group }) {
  const [reference,setReference] = useState('base');
  const pairs = data.comparisons.filter(p => p.group === group);
  return <>
    <h4>Performans bilgisini ekleyince hata ne kadar değişiyor?</h4>
    <Filter label="Karşılaştırılacak referans" options={Object.fromEntries(['base','r05','raw','deviation'].map(k => [k,performanceMethods[k]]))} value={reference} change={setReference} />
    <p className="form-help">MAE, tahminle gerçekleşen H2 arasındaki mutlak farkın ortalamasıdır. Kazanım = referans MAE − aday MAE. Pozitif değer, ortak oyuncu-maçlarda daha az hata anlamına gelir.</p>
    <PairTable label="H1 performans yöntemlerinin karşılaştırması" rows={pairs.filter(p => p.reference === reference && !Object.hasOwn(statGroups,p.candidate))} />
    <details><summary>Hangi istatistik grubu ne kadar katkı sağladı?</summary>
      <p className="form-help">Her satırda temel tahmine yalnız o grubun ham değerleri ve kişisel sapmaları eklenir. Her grubun katkısı ayrı ölçülür.</p>
      <PairTable label="İstatistik gruplarının temel tahmine katkısı" rows={pairs.filter(p => p.reference === 'base' && Object.hasOwn(statGroups,p.candidate))} />
    </details>
  </>;
}

function MarginResults({ data,group }) {
  const [side,setSide] = useState('all'), [variant,setVariant] = useState('combined');
  const cells = data.margins.filter(m => m.group === group && m.side === side);
  const rows = Object.keys(marginBands).flatMap(band => {
    const cell = cells.find(c => c.band === band);
    if (!cell) return [];
    const pair = variant === 'combined' ? cell.comparison : variant === 'r05' ? cell.r05Comparison : cell.contributions.find(p => p.candidate === variant);
    return pair ? [{band,pair}] : [];
  });
  return <details><summary>Devre farkına göre hata ve düşük tahmin oranı</summary>
    <p className="form-help">Yakın maçlarda ilk beşin süresinin düşük tahmin edilmesini incelemek için oyuncu grubunu “Maça ilk beşte başlayanlar” olarak seç. Eksi imzalı hata eksik, artı imzalı hata fazla süre tahminidir.</p>
    <div className="h2-role-fields">
      <Filter label="Takımın devre durumu" value={side} change={setSide} options={marginSides} />
      <Filter label="Devre farkında karşılaştırılacak yöntemler" value={variant} change={setVariant}
        options={{combined:'Temel → ham + sapma',r05:'R05 → ham + sapma',...Object.fromEntries(Object.entries(statGroups).map(([k,v])=>[k,'Temel → ' + v]))}} />
    </div>
    {rows.some(({pair}) => pair.candidateMetrics.scored > 0) ? <div className="table-scroll"><table className="games-table" aria-label="Devre farkına göre R08 hata yönü">
      <thead><tr><th>Devre farkı</th><th>Ortak oyuncu-maç</th><th>Maç</th><th>MAE (sn)<small>Referans → aday</small></th>
        <th>İmzalı hata (sn)<small>Referans → aday</small></th><th>Düşük tahmin<small>Referans → aday</small></th><th>Aday yüksek / eşit</th>
        <th>Kazanım (sn)</th><th>%95 aralık (sn)</th></tr></thead>
      <tbody>{rows.map(({band,pair}) => {
        const a = pair.referenceMetrics, b = pair.candidateMetrics;
        return <tr key={band}><th scope="row">{marginBands[band]}</th><td>{integer(b.scored)}</td><td>{integer(b.games)}</td>
          <td>{number(a.maeSeconds)} → {number(b.maeSeconds)}</td><td>{signed(a.biasSeconds)} → {signed(b.biasSeconds)}</td>
          <td>{rate(a.under,a.scored)} → {rate(b.under,b.scored)}</td><td>{rate(b.over,b.scored)} / {rate(b.tied,b.scored)}</td>
          <td>{gain(pair.gainSeconds)}</td><td>{gainRange(pair)}</td></tr>;
      })}</tbody></table></div> : <p className="empty">Bu oyuncu grubu ve devre durumunda ölçülen tahmin yok.</p>}
  </details>;
}

const bandLabels = {below:'Beklentinin altında (≤ −1)',usual:'Beklentiye yakın (−1 ile +1 arası)',above:'Beklentinin üstünde (≥ +1)'};
function Signals({ data,group,cardWindow }) {
  const [stat,setStat] = useState('pts');
  const primary = {all:0,season:0,last5:5,last10:10,last20:20}[cardWindow];
  const [size,setSize] = useState(String(primary));
  const rows = data.signals.filter(s => s.group === group && s.metric === stat && s.window === Number(size));
  const matched = data.conditional.find(c => c.metric === stat);
  return <details><summary>Oyuncu normalini aştığında gerçekleşen H2 nasıl değişti?</summary>
    <div className="h2-role-fields"><Filter label="İncelenecek H1 istatistiği" value={stat} change={setStat} options={statLabels} />
      <Filter label="Sapmanın hesaplandığı dönem" value={size} change={setSize} options={Object.fromEntries([0,5,10,20].map(s=>[s,windowName(s)]))} /></div>
    <p className="form-help">{windowName(Number(size))} beklentisine göre {statLabels[stat].toLocaleLowerCase('tr')} sapması. Sapma, gerçekleşen H1 eksi beklenen H1 değeridir.</p>
    {rows.length ? <div className="table-scroll"><table className="games-table" aria-label="Kişisel performans sapmasına göre gerçekleşen H2"><thead>
      <tr><th>Sapma grubu</th><th>Oyuncu-maç</th><th>Maç</th><th>Ortalama H1</th><th>Gerçekleşen ortalama H2</th></tr></thead>
      <tbody>{Object.entries(bandLabels).map(([key,label]) => {
        const s = rows.find(r => r.band === key);
        return <tr key={key}><th scope="row">{label}</th><td>{integer(s?.observed ?? 0)}</td><td>{integer(s?.games ?? 0)}</td>
          <td>{roleTime(s?.meanH1Seconds)}</td><td>{roleTime(s?.meanActualSeconds)}</td></tr>;
      })}</tbody></table></div> : <p className="empty">Bu grupta kişisel sapması ölçülmüş oyuncu-maç yok.</p>}
    <h4>Benzer süre ve rolde beklenenin üstüne çıkanlar</h4>
    <p className="form-help">Bu eşleştirmede {windowName(primary).toLocaleLowerCase('tr')} beklentisi kullanılır. H1 süresi pozitif ve ilk beş durumu bilinen oyuncular, kendi sezonu, iki dakikalık H1 aralığı, ilk beş durumu, depth chart rolü ve kadro koşulu içinde eşleştirilir. Her iki düzeyde en az iki farklı maç gerekir. H2 farkı, beklentiyi aşan oyuncu-maç sayılarına göre ağırlıklandırılır.</p>
    {matched?.strata ? <div className="table-scroll"><table className="games-table" aria-label="Benzer süre ve rolde H2 farkı"><thead><tr>
      <th>Eşleşen koşul</th><th>Üstünde / yakın oyuncu-maç</th><th>Üstünde H2</th><th>Yakın H2</th><th>Fark (sn)</th>
    </tr></thead><tbody><tr><td>{integer(matched.strata)}</td><td>{integer(matched.aboveCount)} / {integer(matched.usualCount)}</td>
      <td>{roleTime(matched.aboveMeanSeconds)}</td><td>{roleTime(matched.usualMeanSeconds)}</td><td>{signed(matched.differenceSeconds)}</td></tr></tbody></table></div> :
      <p className="empty">Bu istatistikte yeterli eşleşme yok.</p>}
  </details>;
}

export default function H2PerformanceReport({ value, api }) {
  const [year,setYear] = useState('all'), [group,setGroup] = useState('all');
  const years = {all:'Dört sezon birlikte',...Object.fromEntries(value.seasons.map(s=>[s.seasonEndYear,h2SeasonLabel(s.seasonEndYear)]))};
  const data = year === 'all' ? value.evaluation : value.seasons.find(s => String(s.seasonEndYear) === year).evaluation;
  const methods = data.groups.filter(c => c.group === group);
  return <section className="h2-snapshot-report h2-role-report h2-deviation-report" aria-label="R08 ilk yarı performans raporu">
    <p className="h2-study-purpose">{value.purpose}</p>
    <p className="form-help">Kullanılan performans geçmişi · {performanceWindows[value.cardWindow]}</p>
    <div className="h2-role-fields"><Filter label="Sonuç dönemi" options={years} value={year} change={setYear} />
      <Filter label="Oyuncu grubu" options={deviationGroups} value={group} change={setGroup} /></div>
    <p className="form-help">Seçilen dönemde {integer(data.games)} maç ve {integer(data.playerGames)} aday oyuncu-maç var.</p>
    <Comparisons data={data} group={group} />
    <MarginResults data={data} group={group} />
    <Signals data={data} group={group} cardWindow={value.cardWindow} />
    <H2PerformancePlayers api={api} report={value} reportYear={year} />
    <details><summary>Yöntemlerin kapsamı ve hata yönü</summary>
      <div className="table-scroll"><table className="games-table" aria-label="Performans yöntemlerinin kapsamı"><thead><tr>
        <th>Yöntem</th><th>Ölçülen / aday</th><th>Ölçüm dışı</th><th>Maç</th><th>MAE (sn)</th><th>İmzalı hata (sn)</th><th>Düşük / yüksek / eşit tahmin</th>
      </tr></thead><tbody>{methods.map(({method,metrics:m}) => <tr key={method}><th scope="row">{performanceMethods[method]}</th>
        <td>{integer(m.scored)} / {integer(m.eligible)}</td><td>{integer(m.eligible-m.scored)}</td><td>{integer(m.games)}</td>
        <td>{number(m.maeSeconds)}</td><td>{signed(m.biasSeconds)}</td><td>{rate(m.under,m.scored)} / {rate(m.over,m.scored)} / {rate(m.tied,m.scored)}</td></tr>)}</tbody></table></div>
    </details>
    <details><summary>Hesaplama ve kaynak raporlar</summary>
      <dl className="h2-study-definition">
        <div><dt>Temel tahmin</dt><dd>Güncel H1 süresi, ilk beş durumu, depth chart rolü, önündeki oyuncuların kadro durumu ve kişisel faul düzeyi tüm R08 sürümlerinde bulunur.</dd></div>
        <div><dt>Kişisel sapma</dt><dd>Beklenen H1 = güncel H1 dakikası × geçmiş H1 dakika başına üretim. Oyuncu takım değiştirdiğinde yeni takımındaki geçmiş kullanılır. Sıfır H1 süresinde beklenen üretim sıfırdır.</dd></div>
        <div><dt>Şut ve sayı</dt><dd>Model ikilik, üçlük ve serbest atışların isabet ve deneme adetlerini kullanır. Böylece şut hacmini ve isabeti birlikte ölçer. Sayı bu isabetlerden hesaplanır.</dd></div>
        <div><dt>Günlük eğitim</dt><dd>Ridge katsayıları her maç günü için o sezonun önceki günlerinden öğrenilir. Devre skor farkı bu raporda sonuçları gruplandırır.</dd></div>
        <div><dt>%95 aralık</dt><dd>Kazanımın belirsizliği hesaplanırken aynı maçtaki oyuncular birlikte ele alınır. Hesaplama için yeterli maç yoksa çizgi görünür.</dd></div>
      </dl>
      <ul>{value.notes.map(note=><li key={note}>{note}</li>)}</ul>
      <div className="h2-study-links"><a href={sourceHref(value.sourceRunId)}>Kaynak R07 faul raporu</a>
        <a href={sourceHref(value.baselineRunId)}>Kaynak R05 tahmin raporu</a><a href={sourceHref(value.snapshotRunId)}>Kaynak R03 devre kayıtları</a></div>
    </details>
  </section>;
}
