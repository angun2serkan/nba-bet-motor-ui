import { useCallback, useState } from 'react';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import H2ResearchCalibration from './H2ResearchCalibration.jsx';
import { ComparisonSelect, seasonLabels } from './H2ComparisonFilters.jsx';
import { deviationGroups } from '../h2Deviations.js';
import { h2ModelNames, h2SeasonLabel, h2Timestamp, h2Uuid } from '../h2TestDefinitions.js';
import { variantName } from '../h2Comparisons.js';
import { validResearchSlice } from '../h2Research.js';
import { date, integer, number } from '../format.js';
import { paths, routeHref } from '../routes.js';
import '../pages/h2Research.css';

function interval(low,high) {
  return Number.isFinite(low) && Number.isFinite(high) ? number(low)+' … '+number(high) : '—';
}

export function ResearchCandidates({ values, showQuestion = false }) {
  return <ul className="r10-candidates">{values.map(item => <li key={(item.questionId || '')+item.feature}>
    <strong>{showQuestion && <>{item.questionId} · </>}{item.feature}</strong>
    <span className="r10-decision">{item.status}</span><p>{item.reason}</p><p><b>R12’de test edilecek hipotez</b> · {item.hypothesis}</p>
    {showQuestion && h2Uuid(item.reportId) && <a href={routeHref(paths.reports,{reportId:item.reportId})}>Kaynak araştırmayı aç</a>}
  </li>)}</ul>;
}

function Relationships({ data }) {
  if (!data) return <p className="empty">Bu seçimde betimleyici ilişki ölçülememiş.</p>;
  const measures = [data,...(data.additional || [])];
  return <>
    <p>Oyuncu içi eğim, aynı oyuncunun aynı takım ve sezondaki değişimini ölçer. Gruplar arası eğimde her oyuncu–takım–sezon bir ortalamayla temsil edilir. Değerler, girdinin bir birim artışına karşılık gözlenen H2 saniyesidir.</p>
    <div className="table-scroll"><table className="games-table" aria-label="Oyuncu içi ve gruplar arası gözlenen ilişkiler"><thead><tr>
      <th>Girdi</th><th>Birimi</th><th>Oyuncu içi eğim</th><th>Gruplar arası eğim</th><th>Geçerli oyuncu-maç</th><th>Oyuncu</th><th>Oyuncu–takım–sezon</th><th>Grup içi değişimi olan birim</th>
    </tr></thead><tbody>{measures.map(r => <tr key={r.featureLabel}><th scope="row">{r.featureLabel}</th><td>{r.unit}</td>
      <td>{number(r.withinSlope)}</td><td>{number(r.betweenSlope)}</td><td>{integer(r.rows)}</td><td>{integer(r.players)}</td><td>{integer(r.units)}</td><td>{integer(r.withinUnits)}</td>
    </tr>)}</tbody></table></div>
    <p className="form-help">Her eğim tek girdinin geçerli gözlemlerindeki betimleyici ilişkidir. H1 süresi, rol ve diğer koşullar değişebilir. Örneğin daha uzun oynayan biri daha fazla faul fırsatı bulabilir. Tahmin hatasına katkı, eşlenmiş girdi sürümleri tablosunda ölçülür. Hesaplanamayan sonuç — işaretiyle gösterilir.</p>
  </>;
}

function VariantEffects({ step, rows }) {
  return <><p>Aynı model ve ortak oyuncu-maçlarda temel sürümün mutlak hatasından seçili sürümünki çıkarılır. Pozitif değer, hatanın saniye cinsinden azaldığını gösterir.</p>
    <div className="table-scroll"><table className="games-table" aria-label="Girdi sürümlerinin eşlenmiş kazanımı"><thead><tr>
      <th>Girdi sürümü</th><th>MAE (sn)</th><th>Temele göre kazanım (sn)</th><th>Kazanım %95 aralığı (sn)</th><th>Önceki sürüm</th><th>Öncekine göre kazanım (sn)</th><th>Öncekine göre %95 aralık (sn)</th>
    </tr></thead><tbody>{rows.map(v => <tr key={v.variant}><th scope="row">{variantName(step,v.variant)}</th><td>{number(v.maeSeconds)}</td>
      <td>{number(v.gainSeconds)}</td><td>{interval(v.low95Seconds,v.high95Seconds)}</td><td>{v.previousVariant ? variantName(step,v.previousVariant) : '—'}</td><td>{number(v.incrementalGainSeconds)}</td><td>{interval(v.incrementalLow95Seconds,v.incrementalHigh95Seconds)}</td>
    </tr>)}</tbody></table></div></>;
}

function Diagnostics({ api, value }) {
  const [filters,setFilters] = useState({model:'ridge',season:0,group:'all'});
  function update(key,item) { setFilters(prev => ({...prev,[key]:item})); }
  const load = useCallback(async signal => {
    const result = await api.h2ResearchSlice(value.id,filters,signal);
    if (!validResearchSlice(result,value.id,filters)) throw new Error('Sonuçlar seçilen rapor veya filtrelerle eşleşmiyor.');
    return result.metrics;
  },[api,value.id,filters]);
  return <section aria-label="Filtrelenebilir araştırma sonuçları">
    <h3>Seçilen koşullarda tahmin hatası</h3>
    <p>İncelenen girdi sürümü <strong>{variantName(value.step,value.primaryVariant)}</strong>. Ortak oyuncu-maçlar dört model ve karşılaştırılan sürümlerde tahmini bulunan kayıtlardır.</p>
    <div className="compare-controls">
      <ComparisonSelect label="Model" value={filters.model} onChange={v => update('model',v)} options={h2ModelNames} />
      <ComparisonSelect label="Sezon" value={filters.season} onChange={v => update('season',Number(v))} options={{0:'Dört sezon birlikte',...seasonLabels}} />
      <ComparisonSelect label="Oyuncu rolü" value={filters.group} onChange={v => update('group',v)} options={deviationGroups} />
    </div>
    <H2ArchiveRead load={load}>{m => m ? <>
      <dl className="h2-report-metrics r10-metrics">
        <div><dt>Ortak oyuncu-maç</dt><dd>{integer(m.common)}</dd></div><div><dt>Ortak maç</dt><dd>{integer(m.games)}</dd></div>
        <div><dt>Ortalama mutlak hata (MAE)</dt><dd>{number(m.maeSeconds)} sn</dd></div>
        <div><dt>Ortalama imzalı hata</dt><dd>{number(m.biasSeconds)} sn</dd></div>
        <div><dt>Temele göre kazanım</dt><dd>{number(m.gainSeconds)} sn</dd><small>%95 aralık {interval(m.low95Seconds,m.high95Seconds)} sn</small></div>
      </dl>
      <p className="form-help">İmzalı hata = tahmin − gerçekleşen. Negatif değer eksik, pozitif değer fazla süre tahminini gösterir. MAE her hatayı mutlak değeriyle sayar.</p>
      {m.common === 0 && <p className="empty">Bu seçimde karşılaştırılabilir oyuncu-maç bulunmadığı için hata ölçülemedi.</p>}
      <H2ResearchCalibration rows={m.calibration} />
      <details><summary>Oyuncunun kendi değişimi ve oyuncular arası fark</summary><Relationships data={m.relationship} /></details>
      <details><summary>Girdiyi eklemek tahmini ne kadar iyileştirdi?</summary><VariantEffects step={value.step} rows={m.variantEffects} /></details>
    </> : <p className="empty">Bu seçimde arşivlenmiş ölçüm yok.</p>}</H2ArchiveRead>
  </section>;
}

export default function H2ResearchReport({ value, api }) {
  return <div className="r10-report">
    <section className="r10-finding"><h3>{value.question}</h3><p>{value.summary}</p></section>
    <p className="form-help">{value.scope.seasons.map(h2SeasonLabel).join(' · ')} · {integer(value.scope.common)} ortak oyuncu-maç · {integer(value.scope.games)} ortak maç</p>
    <Diagnostics key={value.id} api={api} value={value} />
    <details><summary>Araştırmanın bulguları ve R12 adayları</summary>
      {value.findings?.length > 0 && <ul>{value.findings.map(line => <li key={line}>{line}</li>)}</ul>}
      <ResearchCandidates values={value.candidates} />
    </details>
    <details><summary>Yöntem, veri kapsamı ve kaynak raporlar</summary>
      <p>{value.method}</p>
      <p>{value.trainedThrough} {value.uncertaintyMethod}</p>
      <p>Bu inceleme geçmiş maçlarda gözlenen süre ilişkilerini ve tahmin hatalarını ölçer. Dakika hatasının skora etkisi, sonraki skor modeliyle ayrıca sınanacak.</p>
      <dl className="h2-study-definition">
        <div><dt>Değerlendirme dönemi</dt><dd>{date(value.scope.firstScoredDate)} – {date(value.scope.lastScoredDate)}</dd></div>
        <div><dt>Eğitim geçmişindeki hazırlık maçı</dt><dd>{integer(value.scope.warmupGames)}</dd></div>
        <div><dt>Uygun maç / ortak maç</dt><dd>{integer(value.scope.eligibleGames)} / {integer(value.scope.games)}</dd></div>
        <div><dt>Uygun oyuncu-maç / ortak oyuncu-maç</dt><dd>{integer(value.scope.eligible)} / {integer(value.scope.common)}</dd></div>
        <div><dt>Ortak ölçüm dışında kalan oyuncu-maç</dt><dd>{integer(value.scope.excludedFromCommon)}</dd></div>
        <div><dt>Temel girdi sürümü</dt><dd>{variantName(value.step,value.baseVariant)}</dd></div>
        <div><dt>Rapor zamanı</dt><dd>{h2Timestamp(value.createdAt)}</dd></div>
      </dl>
      {value.sources?.featureVersion && <p className="r10-version">Özellik ve eğitim kodu sürümü <code>{value.sources.featureVersion}</code></p>}
      {value.sources?.researchVersion && <p className="r10-version">R10 ölçüm sürümü <code>{value.sources.researchVersion}</code></p>}
      {h2Uuid(value.sources?.comparisonRunId) && <p><a href={routeHref(paths.h2Comparisons,{runId:value.sources.comparisonRunId,step:value.step,variant:value.primaryVariant})}>Bu araştırmanın girdi sürümünü Model Karşılaştırma’da aç</a></p>}
      {h2Uuid(value.sources?.comparisonReportId) && <p><a href={routeHref(paths.reports,{reportId:value.sources.comparisonReportId})}>Kaynak model karşılaştırmasını aç</a></p>}
      {h2Uuid(value.sources?.sourceRunId) && <p><a href={routeHref(paths.reports,{reportId:value.sources.sourceRunId})}>Kaynak veri raporunu aç</a></p>}
    </details>
  </div>;
}
