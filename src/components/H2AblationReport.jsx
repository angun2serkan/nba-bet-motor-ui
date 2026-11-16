import { useCallback, useRef, useState } from 'react';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import H2AblationBreakdown from './H2AblationBreakdown.jsx';
import { ComparisonSelect, seasonLabels } from './H2ComparisonFilters.jsx';
import { ablationModes, decisionLabels, gainInterval as interval, signedGain as signed, validAblationSlice } from '../h2Ablation.js';
import { deviationGroups } from '../h2Deviations.js';
import { h2ModelNames, h2Uuid } from '../h2TestDefinitions.js';
import { date, integer, number, percent } from '../format.js';
import { paths, routeHref } from '../routes.js';
import '../pages/h2Ablation.css';

const populations = { common:'Ortak model tahminleri', operational:'Tüm adaylar (gerektiğinde B2)' };
const breakdownKinds = { expected:'Beklenen H2 süresine göre', margin:'Devre farkına göre', condition:'Oyuncunun durumuna göre' };
const parameterLabels = { alpha:'Ceza katsayısı', n_estimators:'Ağaç sayısı', max_depth:'En fazla derinlik',
  min_samples_leaf:'Yaprakta en az gözlem', iterations:'İterasyon', depth:'Derinlik', learning_rate:'Öğrenme oranı',
  max_rounds:'En fazla tur', max_bins:'En fazla dilim', interactions:'Etkileşim sayısı' };

function additionContext(group) {
  if (group.addBefore === 'history') return 'Başlangıçta oyuncunun geçmiş süreleri ve rolü biliniyor. Güncel H1 süresini ekliyoruz.';
  if (group.addBefore === 'add_production') return 'Ham H1 istatistikleri her iki sürümde de var. Eklenen bilgi, oyuncunun kendi beklenen üretiminden sapması.';
  if (group.addBefore === 'add_margin') return 'Rol ve devre farkı her iki sürümde de var. Geçmiş Q4 kullanımının ayrıca kazandırdığı süreyi ölçüyoruz.';
  return 'Başlangıçta oyuncunun geçmiş süreleri, rolü ve güncel H1 süresi biliniyor. Seçilen bilgi grubu buna ekleniyor.';
}

function Overview({ data, value, model, population, groupId, selectGroup }) {
  const rows = data.rows.filter(row => row.model === model);
  const removals = rows.filter(r => r.mode === 'drop' && Number.isFinite(r[population].gain));
  const top = removals.reduce((best,r) => !best || r[population].gain > best[population].gain ? r : best,null);
  return <>{top && (top[population].gain > 0 ? <p>{h2ModelNames[model]} için bu seçimde çıkarılması hatayı en fazla artıran grup
    {' '}<strong>{value.groups.find(g => g.id === top.groupId).label}</strong> oldu. Oyuncu-maç başına artış {number(top[population].gain)} saniye
    {Number.isFinite(top[population].low95) && Number.isFinite(top[population].high95) && <> (%95 aralık {interval(top[population])} sn)</>}.</p>
    : <p>Bu seçimde {h2ModelNames[model]} için hiçbir grubun çıkarılması ortalama mutlak hatayı artırmadı.</p>)}
    <div className="table-scroll"><table className="games-table r12-overview" aria-label="Sekiz grubun ekleme ve çıkarma katkısı">
    <thead><tr><th>Bilgi grubu</th><th>Ekleyince hata azalması (sn)</th><th>Çıkarınca hata artışı (sn)</th>
      <th>Dört sezonun kararı</th><th>İncele</th></tr></thead>
    <tbody>{value.groups.map(group => {
      const find = mode => rows.find(row => row.groupId === group.id && row.mode === mode)[population];
      const add = find('add'), drop = find('drop');
      const decision = value.decisions.find(d => d.groupId === group.id);
      return <tr key={group.id} className={group.id === groupId ? 'r12-selected' : undefined}>
        <th scope="row">{group.label}</th>
        {[add,drop].map((m,i) => <td key={i}><strong>{signed(m.gain)}</strong><small>{interval(m)}</small></td>)}
        <td>{decisionLabels[decision.status]}</td><td><button type="button" className="text-button" aria-label={group.label+' ayrıntıları'}
          aria-pressed={group.id === groupId} onClick={() => selectGroup(group.id)}>İncele</button></td></tr>;
    })}</tbody></table></div>
    <p className="form-help">İki sütunda da pozitif değer, bilgi grubu kullanıldığında ortalama mutlak hatanın azaldığını gösterir.
      Alttaki değerler maç bazında hesaplanan yaklaşık %95 aralığıdır. Karar dört model ve sezon birlikte değerlendirilerek verilmiştir.</p></>;
}

function AcrossModels({ data, group, mode, population, value }) {
  return <div className="table-scroll"><table className="games-table" aria-label="Seçili grubun dört modelde karşılaştırması">
    <thead><tr><th>Model</th><th>Grup yokken MAE (sn)</th><th>Grup varken MAE (sn)</th><th>Grubun kazanımı (sn)</th>
      <th>%95 aralık (sn)</th><th>B2’ye göre kazanım (sn)</th></tr></thead>
    <tbody>{value.models.map(model => {
      const m = data.rows.find(row => row.groupId === group.id && row.model === model.id && row.mode === mode)[population];
      return <tr key={model.id}><th scope="row">{model.label}</th><td>{number(m.allocatedBeforeMae)}</td>
        <td>{number(m.allocatedAfterMae)}</td><td>{signed(m.gain)}</td><td>{interval(m)}</td><td>{signed(m.gainVsB2)}</td></tr>;
    })}</tbody></table></div>;
}

function Diagnostics({ row, population, model, group, components }) {
  const m = row[population];
  const [componentId,setComponentId] = useState('');
  const conditionalComponents = components.filter(c => c.breakdowns.length > 0);
  const component = conditionalComponents.find(c => c.componentId === componentId) || conditionalComponents[0];
  const measures = [
    ['Ham ortalama mutlak hata (MAE)',m.rawBeforeMae,m.rawAfterMae,m.rawGain],
    ['Dağıtım sonrası ortalama mutlak hata (MAE)',m.allocatedBeforeMae,m.allocatedAfterMae,m.gain],
    ['Dağıtım sonrası karekök ortalama kare hata (RMSE)',m.beforeRmse,m.afterRmse,m.rmseGain],
    ['Dağıtım sonrası ortalama imzalı hata',m.beforeBias,m.afterBias,null],
  ];
  return <><details><summary>{model} için hata ölçüleri ve kapsam</summary>
    <p>Bu karşılaştırma {integer(m.games)} maç, {integer(m.teams)} takım-maç ve {integer(m.players)} oyuncu-maç içeriyor.
      Aynı oyuncu-maçlarda dağıtılmış B2’nin ortalama mutlak hatası {number(m.b2Mae)} sn.</p>
    <div className="table-scroll"><table className="games-table" aria-label="Ham ve dağıtılmış hata ölçüleri"><thead><tr>
      <th>Ölçü</th><th>Grup yokken (sn)</th><th>Grup varken (sn)</th><th>Hata azalması (sn)</th></tr></thead>
      <tbody>{measures.map(([label,before,after,gain]) => <tr key={label}><th scope="row">{label}</th><td>{number(before)}</td>
        <td>{number(after)}</td><td>{signed(gain)}</td></tr>)}</tbody></table></div>
    <p>İmzalı hata tahminden gerçekleşen sürenin çıkarılmasıyla bulunur. Negatif değer eksik tahmini gösterir. RMSE büyük hatalara daha fazla ağırlık verir.</p>
    {population === 'operational' && <p>Ham model tahmini bulunmadığı için grup yokken {integer(m.beforeFallbackPlayers)}
      {' '}oyuncu-maçta ({percent(m.players ? m.beforeFallbackPlayers/m.players : null)}), grup varken {integer(m.afterFallbackPlayers)}
      {' '}oyuncu-maçta ({percent(m.players ? m.afterFallbackPlayers/m.players : null)}) B2 kullanıldı.</p>}
  </details>
  {components.length > 0 && <details><summary>{group.label} içindeki tek tek girdiler</summary>
    <p>{model} tam modelinden yalnız ilgili bileşen çıkarıldığında ölçülen farklar.</p>
    <div className="table-scroll"><table className="games-table" aria-label="Bileşenlerin tam modele katkısı"><thead><tr>
      <th>Bileşen</th><th>Oyuncu-maç</th><th>Kazanım (sn)</th><th>%95 aralık (sn)</th></tr></thead>
      <tbody>{components.map(c => <tr key={c.componentId}><th scope="row">{c.label}</th><td>{integer(c[population].players)}</td>
        <td>{signed(c[population].gain)}</td><td>{interval(c[population])}</td></tr>)}</tbody></table></div>
    {component && <details><summary>Bileşenin farklı koşullardaki katkısı</summary>
      <ComparisonSelect label="İncelenen bileşen" value={component.componentId} onChange={setComponentId}
        options={Object.fromEntries(conditionalComponents.map(c => [c.componentId,c.label]))} />
      <p>{model} · {populations[population]}.</p>
      <H2AblationBreakdown buckets={component.breakdowns} population={population} kind="condition" title="Bileşenin koşullara göre katkısı" />
    </details>}
  </details>}
  {Object.entries(breakdownKinds).map(([kind,title]) => {
    const rows = row.breakdowns.filter(b => b.kind === kind);
    if (!rows.length) return null;
    return <details key={kind}><summary>{title}</summary>
      <p>{model} · {populations[population]}. {kind === 'expected' && 'Süre dilimleri maçın devresinde hesaplanan dağıtılmış B2 tahminine göre sabitlenir.'}</p>
      <H2AblationBreakdown buckets={rows} population={population} kind={kind} title={title} />
    </details>;
  })}</>;
}

export default function H2AblationReport({ api, value }) {
  const [filters,setFilters] = useState({ season:0, group:'all' });
  const [model,setModel] = useState('ridge'), [mode,setMode] = useState('drop');
  const [population,setPopulation] = useState('common'), [groupId,setGroupId] = useState(value.groups[0].id);
  const group = value.groups.find(item => item.id === groupId);
  const decision = value.decisions.find(item => item.groupId === groupId);
  const scope = value.scope;
  const groupHeading = useRef(null);
  function inspectGroup(id) {
    setGroupId(id);
    groupHeading.current?.focus();
  }
  const load = useCallback(async signal => {
    const response = await api.h2AblationSlice(value.id,filters,signal);
    if (!validAblationSlice(response,value,filters)) throw new Error('R12 ölçümleri seçilen rapor veya filtrelerle eşleşmiyor.');
    return response.metrics;
  },[api,value,filters]);
  return <div className="r12-report">
    <p className="r12-finding">{value.summary}</p>
    <h3>Her bilgi grubu oyuncu başına kaç saniye kazandırdı?</h3>
    <p>Her karşılaştırmada hedef gerçekleşen Q3 + Q4 süresidir. Oyuncu tahminleri takım başına 120 dakikaya dağıtılır.</p>
    <div className="compare-controls">
      <ComparisonSelect label="Model" value={model} onChange={setModel} options={h2ModelNames} />
      <ComparisonSelect label="Sezon" value={filters.season} options={{0:'Dört sezon birlikte',...seasonLabels}}
        onChange={v => setFilters(f => ({ ...f, season:Number(v) }))} />
      <ComparisonSelect label="Oyuncu rolü" value={filters.group} options={deviationGroups}
        onChange={v => setFilters(f => ({ ...f, group:v }))} />
      <ComparisonSelect label="Değerlendirme kapsamı" value={population} onChange={setPopulation} options={populations} />
    </div>
    <H2ArchiveRead load={load}>{data => {
      if (!data || !(population === 'common' ? data.commonPlayerGames : data.eligiblePlayerGames))
        return <p className="empty">Bu seçimde değerlendirilebilir oyuncu-maç yok.</p>;
      const selected = data.rows.find(r => r.groupId === groupId && r.model === model && r.mode === mode);
      const parts = (data.components || []).filter(c => c.groupId === groupId && c.model === model);
      return <><p><strong>{integer(selected[population].players)} oyuncu-maç</strong> · {integer(selected[population].games)} maç.
        {' '}{population === 'common' ? 'Bütün modeller ve sürümler aynı kadrolarda karşılaştırılır.'
          : 'Eksik ham tahminler B2 ile tamamlandıktan sonra takım dakikaları dağıtılır.'}</p>
        <Overview data={data} value={value} model={model} groupId={groupId} selectGroup={inspectGroup} population={population} />
        <section className="r12-focus" aria-label="Bilgi grubunun ayrıntıları">
          <h3 tabIndex="-1" ref={groupHeading}>{group.label}</h3><p>{group.description}</p>
          {group.id === 'h1' && population === 'operational' && <p className="form-help">B2 güncel H1 süresini kullanır.
            Bu kapsamda H1 grubu çıkarıldığında B2’ye dönen oyuncuların tahmini hâlâ H1 bilgisi içerir.</p>}
          <p><strong>R13 kararı · {decisionLabels[decision.status]}</strong> — {decision.reason}</p>
          {decision.models?.length > 0 && <details><summary>Dört modelde karar ve sezon tutarlılığı</summary>
            <div className="table-scroll"><table className="games-table" aria-label="Grup kararının model ve sezon desteği">
              <thead><tr><th>Model</th><th>Karar</th><th>Kazanım görülen sezon</th><th>Kayıp görülen sezon</th></tr></thead>
              <tbody>{decision.models.map(d => <tr key={d.model}><th scope="row">{h2ModelNames[d.model]}</th>
                <td>{decisionLabels[d.status]}</td><td>{integer(d.positiveSeasons)}</td><td>{integer(d.negativeSeasons)}</td></tr>)}</tbody>
            </table></div>
            {value.settings?.decisionRule && <p>{value.settings.decisionRule}</p>}
          </details>}
          <ComparisonSelect label="Ayrıntılı karşılaştırma" value={mode} onChange={setMode} options={ablationModes} />
          <p>{mode === 'drop' ? 'Tam model ile yalnız bu grubun çıkarıldığı sürüm aynı oyuncu-maçlarda karşılaştırılır.'
            : additionContext(group)}</p>
          <AcrossModels data={data} group={group} value={value} mode={mode} population={population} />
          <p className="form-help">Son sütun, grup varken modelin aynı oyuncu-maçlardaki dağıtılmış B2 tahminine göre kaç saniye kazandığını gösterir.</p>
          <Diagnostics row={selected} population={population} model={h2ModelNames[model]} group={group} components={parts} />
        </section>
      </>;
    }}</H2ArchiveRead>
    <details><summary>Karşılaştırma yöntemi ve veri kaynakları</summary>
      <p>Arşivde birden fazla maç günü paralel işlenebilir. Her model yalnız aynı sezonun tahmin gününden önceki maç günleriyle eğitilir.
        Günlük tahmin kaydı maç öncesi bilgiler ve güncel H1 ile üretilen süreleri içerir. Gerçekleşen Q3 + Q4 süreleri bu kayıtlara ölçüm sırasında eşlenir.
        Her grubun katkısı, grup yokken ölçülen hatadan grup varken ölçülen hatanın çıkarılmasıyla hesaplanır.</p>
      {Number.isInteger(value.settings?.minimumTrainingRows) && <p>Aynı günün bütün girdi sürümleri aynı geçmiş eğitim kayıtlarını kullanır.
        Model eğitimi için en az {integer(value.settings.minimumTrainingRows)} geçmiş oyuncu-maç gerekir.</p>}
      <p>Değerlendirme dönemi {date(scope.firstScoredDate)} – {date(scope.lastScoredDate)}.
        {' '}{integer(scope.eligiblePlayerGames)} uygun oyuncu-maç, {integer(scope.commonPlayerGames)} ortak oyuncu-maç.</p>
      <p>Seçili grubun kayıtlı ekleme sürümleri <code>{group.addBefore}</code> → <code>{group.addAfter}</code>.
        {' '}Çıkarma karşılaştırmasında grup yokken <code>{group.dropBefore}</code>, varken <code>{group.dropAfter}</code> kullanıldı.</p>
      {h2Uuid(value.sources?.allocationReportId) && <p><a href={routeHref(paths.reports,{reportId:value.sources.allocationReportId})}>
        R11 takım dağıtımı ve B2 raporunu aç</a></p>}
      {value.settings?.parameters?.[model] && <details><summary>{h2ModelNames[model]} eğitim ayarları</summary>
        <p>Seçilen modelde bu ayarlar bütün girdi sürümleri için sabittir.</p>
        <dl className="h2-study-definition">{Object.entries({...value.settings.parameters[model],...value.settings.fixedParameters?.[model]}).map(([key,v]) =>
          <div key={key}><dt>{parameterLabels[key] || key}</dt><dd>{typeof v === 'number' ? number(v) : String(v)}</dd></div>)}</dl>
      </details>}
    </details>
  </div>;
}
