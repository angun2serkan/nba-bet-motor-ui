import { useCallback, useState } from 'react';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import H2AllocationPlayers from './H2AllocationPlayers.jsx';
import { ComparisonSelect, seasonLabels } from './H2ComparisonFilters.jsx';
import { deviationGroups } from '../h2Deviations.js';
import { allocationStatus, referenceSource, validAllocationSlice } from '../h2Allocation.js';
import { h2Uuid } from '../h2TestDefinitions.js';
import { date, integer, number } from '../format.js';
import { paths, routeHref } from '../routes.js';
import '../pages/h2Allocation.css';

const interval = (low,high) => Number.isFinite(low) && Number.isFinite(high) ? number(low)+' … '+number(high) : '—';

function ErrorTable({ rows, labels, name }) {
  return <div className="table-scroll"><table className="games-table" aria-label={name}><thead><tr>
    <th>Yöntem</th><th>Ham MAE (sn)</th><th>Dağıtım sonrası MAE (sn)</th><th>Dağıtım kazanımı (sn)</th><th>Dağıtım sonrası B2’ye göre kazanım (sn)</th>
  </tr></thead><tbody>{rows.map(m => <tr key={m.id}><th scope="row">{labels[m.id]}</th>
    <td>{number(m.rawMaeSeconds)}</td><td>{number(m.allocatedMaeSeconds)}</td>
    <td>{number(m.allocationGainSeconds)}</td><td>{number(m.gainVsB2Seconds)}</td></tr>)}</tbody></table></div>;
}

function Diagnostics({ data, labels }) {
  const learned = data.methods.filter(m => ['ridge','random_forest','catboost','ebm'].includes(m.id)
    && Number.isFinite(m.allocatedMaeSeconds) && Number.isFinite(m.gainVsB2Seconds));
  const best = learned.reduce((lowest, m) => !lowest || m.allocatedMaeSeconds < lowest.allocatedMaeSeconds ? m : lowest, null);
  return <>
    <dl className="h2-report-metrics"><div><dt>Ortak oyuncu-maç</dt><dd>{integer(data.common)}</dd></div>
      <div><dt>Ortak takım-maç</dt><dd>{integer(data.teamGames)}</dd></div><div><dt>Ortak maç</dt><dd>{integer(data.games)}</dd></div>
      <div><dt>Uygun oyuncu-maç</dt><dd>{integer(data.eligible)}</dd></div></dl>
    {data.common === 0 && <p className="empty">Bu seçimde yedi yöntemi karşılaştırmak için ortak oyuncu-maç bulunmuyor.</p>}
    <ErrorTable rows={data.methods} labels={labels} name="Ortak oyuncu-maçlarda yedi yöntemin hatası" />
    {best && <p>Bu seçimde dört model arasında en düşük dağıtım sonrası hata {labels[best.id]} ile ölçüldü.
      {' '}{best.gainVsB2Seconds === 0 ? 'B2 ile ortalama hata eşit.' :
        `B2’ye göre oyuncu başına ortalama hata ${number(Math.abs(best.gainVsB2Seconds))} saniye daha ${best.gainVsB2Seconds > 0 ? 'düşük' : 'yüksek'}.`}
      {Number.isFinite(best.low95VsB2Seconds) && Number.isFinite(best.high95VsB2Seconds)
        && best.low95VsB2Seconds <= 0 && best.high95VsB2Seconds >= 0
        && ' Farkın %95 belirsizlik aralığı sıfırı kapsıyor. Bu maçlarda hangi yöntemin daha iyi olduğu kesinleşmedi.'}</p>}
    <p className="form-help">MAE, oyuncu-maç başına ortalama mutlak hatadır. Pozitif dağıtım kazanımı, ham tahmine göre hatanın azaldığını gösterir. Son sütunda pozitif değer, yöntemin dağıtılmış B2’den daha düşük hata verdiğini gösterir.</p>
    <details><summary>Hata yönü ve kazanım belirsizliği</summary>
      <p>İmzalı hata, tahminden gerçekleşen süre çıkarılarak hesaplanır. Pozitif değer fazla, negatif değer eksik tahmini gösterir. Yaklaşık %95 aralıklar aynı maçtaki oyuncuları bir arada tutar.</p>
      <div className="table-scroll"><table className="games-table" aria-label="Dağıtımın imzalı hatası ve kazanım aralıkları"><thead><tr>
        <th>Yöntem</th><th>Ham imzalı hata (sn)</th><th>Dağıtılmış imzalı hata (sn)</th><th>Dağıtım kazanımı %95 aralık (sn)</th>
        <th>Ham B2’ye göre kazanım (sn)</th><th>Dağıtım sonrası B2’ye göre kazanım %95 aralık (sn)</th>
      </tr></thead><tbody>{data.methods.map(m => <tr key={m.id}><th scope="row">{labels[m.id]}</th><td>{number(m.rawBiasSeconds)}</td>
        <td>{number(m.allocatedBiasSeconds)}</td><td>{interval(m.allocationLow95Seconds,m.allocationHigh95Seconds)}</td>
        <td>{number(m.rawGainVsB2Seconds)}</td><td>{interval(m.low95VsB2Seconds,m.high95VsB2Seconds)}</td></tr>)}</tbody></table></div>
    </details>
    <details><summary>Takım bütçesi kontrolü</summary><p>Seçili rolden en az bir oyuncu içeren ortak takımların tüm kadrosu sayılır. Hedef takım başına 7.200 saniyedir.</p>
      <div className="table-scroll"><table className="games-table" aria-label="Takımların 120 dakika bütçesinden sapması"><thead><tr>
        <th>Yöntem</th><th>Takım-maç</th><th>Ham toplam en az – en çok (dk)</th><th>Ham ort. mutlak bütçe sapması (sn)</th><th>Dağıtım sonrası ort. mutlak sapma (sn)</th>
      </tr></thead><tbody>{data.teamTotals.map(m=><tr key={m.id}><th scope="row">{labels[m.id]}</th><td>{integer(m.teamGames)}</td>
        <td>{Number.isFinite(m.rawMinSeconds) && Number.isFinite(m.rawMaxSeconds) ? number(m.rawMinSeconds/60)+' – '+number(m.rawMaxSeconds/60) : '—'}</td>
        <td>{number(m.rawBudgetMaeSeconds)}</td><td>{number(m.allocatedBudgetMaeSeconds)}</td></tr>)}</tbody></table></div>
    </details>
    <details><summary>Referans üretilebilen tüm takım-maçlar</summary>
      <p>Üç referansın birlikte ölçülebildiği {integer(data.referenceCount)} oyuncu-maç. Dört modelin tahmininin eksik olduğu takım-maçlar da bu kapsama girebilir.</p>
      <ErrorTable rows={data.referenceOnly} labels={labels} name="Referansların tam kapsamındaki sonuçlar" />
    </details>
  </>;
}

function MethodDetails({ data }) {
  const s=data.scope, cfg=data.settings;
  return <details><summary>Formüller, geçmiş kullanımı ve kapsam</summary>
    <p>B2’nin %75 H1 ağırlığı önceki çalışmada 2024–2025 sezonunun erken maçlarından seçildi. R11 bu ağırlığı sabit kullanır. Dört sezonluk sonuçlar, ağırlığın seçildiği maçları da içerir.</p>
    <dl className="r11-formulas">{data.methods.map(m => <div key={m.id}><dt>{m.label}</dt><dd>{m.formula}</dd></div>)}</dl>
    <p>Oyuncu için dağıtılmış saniye = min(1.440, max(0, ham saniye − λ)). Takım toplamı 7.200 saniye olana kadar ortak düzeltme λ belirlenir.
      Böylece ham tahminlerdeki toplam karesel değişiklik en küçük olur. Kalan tam saniyeler en büyük kesirli paylara verilir. Kesirler eşitse oyuncu kimliği sırası kullanılır.</p>
    <p>Her maçta geçmiş pencere NBA maç gününden önce kapanır. Kaynakta bulunan mevcut ve bir önceki sezon kullanılır.</p>
    <p>R03 arşivinde ilk yarıda oyuna girmemiş ve Q3 + Q4 süresi sıfır olan yedeklerin maç boyunca sahaya girip girmediği her zaman ayırt edilemiyor. 16 Kasım 2026 yayını için tam maç katılım kaydıyla yapılan kontrolde bu ayrım 110.942 oyuncu-maçın ikisinde ham B1 ve B2 tahminini değiştirdi.</p>
    <dl className="h2-study-definition"><div><dt>İlk skorlanan gün</dt><dd>{date(s.firstScoredDate)}</dd></div>
      <div><dt>Geçmiş için hazırlık maçı</dt><dd>{integer(s.warmupGames)}</dd></div>
      <div><dt>Geçmiş penceresi / yeterli geçmiş</dt><dd>{integer(cfg.historyWindow)} / {integer(cfg.minHistoryGames)} maç</dd></div>
      <div><dt>B0 yedek başlangıç süresi</dt><dd>{number(cfg.benchPriorSeconds)} sn</dd></div>
      <div><dt>B2 güncel H1 ağırlığı</dt><dd>%{number(100 * cfg.alpha)}</dd></div>
      <div><dt>Uygun maç / takım-maç / oyuncu-maç</dt><dd>{integer(s.eligibleGames)} / {integer(s.eligibleTeamGames)} / {integer(s.eligiblePlayerGames)}</dd></div>
      <div><dt>Referansların kapsadığı maç / takım-maç / oyuncu-maç</dt><dd>{integer(s.referenceGames)} / {integer(s.referenceTeamGames)} / {integer(s.referencePlayerGames)}</dd></div>
      <div><dt>Ortak maç / takım-maç / oyuncu-maç</dt><dd>{integer(s.commonGames)} / {integer(s.commonTeamGames)} / {integer(s.commonPlayerGames)}</dd></div></dl>
    {data.teamStatusCounts && <div className="table-scroll"><table className="games-table" aria-label="Takım-maç kapsam nedenleri"><thead><tr><th>Takım-maç durumu</th><th>Takım-maç</th></tr></thead>
      <tbody>{Object.entries(data.teamStatusCounts).map(([key,n])=><tr key={key}><th scope="row">{allocationStatus[key] ?? key}</th><td>{integer(n)}</td></tr>)}</tbody></table></div>}
    <h4>Dört sezonda referans kaynakları</h4>
    <div className="table-scroll"><table className="games-table" aria-label="B0 B1 B2 kaynakları"><thead><tr><th>Referans</th><th>Kullanılan kaynak</th><th>Oyuncu-maç</th></tr></thead>
      <tbody>{Object.entries(data.sourceCounts ?? {}).flatMap(([id,counts]) => Object.entries(counts).map(([key,n]) =>
        <tr key={id+key}><th scope="row">{id.toUpperCase()}</th><td>{referenceSource[key] ?? key}</td><td>{integer(n)}</td></tr>))}</tbody></table></div>
    {data.sources?.legacyCommit && <p>Referans kurallarının sürümü <code>{data.sources.legacyCommit}</code></p>}
    {h2Uuid(data.sources?.snapshotRunId) && <p><a href={routeHref(paths.reports,{reportId:data.sources.snapshotRunId})}>Devre kadrosunun kaynak raporunu aç</a></p>}
    {h2Uuid(data.sources?.comparisonRunId) && <p><a href={routeHref(paths.h2Comparisons,{runId:data.sources.comparisonRunId,step:'R09',variant:'q4'})}>Kaynak R09 model karşılaştırmasını aç</a></p>}
  </details>;
}

export default function H2AllocationReport({ value, api }) {
  const [filters,setFilters] = useState({season:0,group:'all'});
  const [showPlayers,setShowPlayers] = useState(false);
  const labels=Object.fromEntries(value.methods.map(m=>[m.id,m.label]));
  const load=useCallback(async signal=>{
    const response=await api.h2AllocationSlice(value.id,filters,signal);
    if (!validAllocationSlice(response,value.id,filters)) throw new Error('Dağıtım sonuçları seçilen kapsamla eşleşmiyor.');
    return response.metrics;
  },[api,value.id,filters]);
  function setFilter(key,value) { setFilters(current=>({...current,[key]:value})); }
  return <div className="r11-report">
    <p className="r11-finding"><strong>Dört sezonun sonucu</strong>{value.summary}</p>
    <h3>120 dakikaya dağıtınca tahmin hatası nasıl değişti?</h3>
    <p>Gerçekleşen H2 süresi Q3 ve Q4 toplamıdır. Her satır aynı oyuncu-maçları kullanır. Takımdaki uygun oyuncuların tamamı için yedi yöntem de tahmin verebildiğinde takım ortak karşılaştırmaya girer.</p>
    <div className="compare-controls"><ComparisonSelect label="Sezon" value={filters.season} options={{0:'Dört sezon birlikte',...seasonLabels}} onChange={v=>setFilter('season',Number(v))} />
      <ComparisonSelect label="Oyuncu rolü" value={filters.group} options={deviationGroups} onChange={v=>setFilter('group',v)} /></div>
    <H2ArchiveRead load={load}>{data => data ? <Diagnostics data={data} labels={labels} /> : <p className="empty">Bu seçimde arşivlenmiş ölçüm yok.</p>}</H2ArchiveRead>
    <details onToggle={e=>setShowPlayers(e.currentTarget.open)}><summary>Oyuncu tahminleri ve takım kadrosu</summary>
      {showPlayers && <H2AllocationPlayers api={api} id={value.id} filters={filters} methods={labels} key={filters.season+'/'+filters.group} />}
    </details>
    <MethodDetails data={value} />
  </div>;
}
