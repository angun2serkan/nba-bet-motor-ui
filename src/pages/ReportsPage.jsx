import { useEffect, useState } from 'react';
import Pagination from '../components/Pagination.jsx';
import { H2ProtocolDetails, H2StudyModal } from '../components/H2StudyShared.jsx';
import H2AllocationReport from '../components/H2AllocationReport.jsx';
import H2AblationReport from '../components/H2AblationReport.jsx';
import { ablationType } from '../h2Ablation.js';
import { allocationType } from '../h2Allocation.js';
import H2ResearchReport from '../components/H2ResearchReport.jsx';
import { researchType } from '../h2Research.js';
import H2ComparisonArchive from '../components/H2ComparisonArchive.jsx';
import H2PerformanceReport from '../components/H2PerformanceReport.jsx';
import { performanceType } from '../h2Performance.js';
import H2FoulReport from '../components/H2FoulReport.jsx';
import { foulType } from '../h2Fouls.js';
import H2DeviationReport from '../components/H2DeviationReport.jsx';
import { deviationType, marginType } from '../h2Deviations.js';
import H2TrendReport from '../components/H2TrendReport.jsx';
import H2RoleReport from '../components/H2RoleReport.jsx';
import H2SnapshotReport from '../components/H2SnapshotReport.jsx';
import { H2DataInventoryDetails } from '../components/H2DataInventory.jsx';
import { h2CardWindowLabel, h2Metric, h2ModelNames, h2SeasonLabel, h2Timestamp, h2Uuid, validH2Page, validH2Report } from '../h2TestDefinitions.js';
import './h2MinutesModel.css';

const statusNames = { completed: 'Tamamlandı', partial: 'Kısmen tamamlandı', failed: 'Başarısız', cancelled: 'İptal edildi' };

function ReportMetrics({ metrics }) {
  if (!metrics) return <p className="empty">Bu rapor için sayısal sonuç henüz bulunmuyor.</p>;
  const rows = [
    ['Değerlendirilen maç', h2Metric(metrics.games, 0)], ['Oyuncu-maç', h2Metric(metrics.playerGames, 0)],
    ['Dışlanan maç', h2Metric(metrics.excludedGames, 0)], ['MAE (sn)', h2Metric(metrics.maeSeconds)],
    ['RMSE (sn)', h2Metric(metrics.rmseSeconds)], ['Ortalama imzalı hata (sn)', h2Metric(metrics.biasSeconds)],
    ['Referans MAE (sn)', h2Metric(metrics.referenceMaeSeconds)], ['Referansa göre iyileşme', Number.isFinite(metrics.improvementPercent) ? `%${h2Metric(metrics.improvementPercent)}` : '—'],
    ['±120 sn içindeki tahminler', Number.isFinite(metrics.within120SecondsRate) ? `%${h2Metric(metrics.within120SecondsRate * 100)}` : '—'],
    ['Öğrenilmiş model tahmini', h2Metric(metrics.modelPredictions, 0)], ['Referans tahmini', h2Metric(metrics.referencePredictions, 0)],
    ['Toplam eğitim süresi (sn)', Number.isFinite(metrics.trainingMilliseconds) ? h2Metric(metrics.trainingMilliseconds / 1000) : '—'],
  ];
  return <><dl className="h2-report-metrics">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    <p className="form-help">MAE ortalama mutlak hatadır. RMSE büyük hataları daha fazla öne çıkarır. İmzalı hata tahmin − gerçekleşen olarak hesaplanır; pozitif değer fazla süre tahminidir. — henüz bulunmayan ölçümdür.</p></>;
}

function ReportDetail({ value, api }) {
  if (value.reportType === ablationType) return <H2AblationReport key={value.id} value={value} api={api} />;
  if (value.reportType === allocationType) return <H2AllocationReport key={value.id} value={value} api={api} />;
  if (value.reportType === researchType) return <H2ResearchReport key={value.id} value={value} api={api} />;
  if (['h2_model_comparison','h2_model_experiment'].includes(value.reportType)) return <H2ComparisonArchive key={value.id} value={value} api={api} />;
  if (value.reportType === performanceType) return <H2PerformanceReport key={value.id} value={value} api={api} />;
  if (value.reportType === foulType) return <H2FoulReport key={value.id} value={value} />;
  if ([deviationType, marginType].includes(value.reportType)) return <H2DeviationReport key={value.id} value={value} />;
  if (value.reportType === 'trend_analysis') return <H2TrendReport value={value} api={api} />;
  if (value.reportType === 'role_analysis') return <H2RoleReport value={value} api={api} />;
  if (value.reportType === 'halftime_snapshot') return <H2SnapshotReport value={value} api={api} />;
  if (value.reportType === 'data_inventory') return <H2DataInventoryDetails key={value.id} value={value} />;
  return <>
    <h3>Ne test edildi?</h3><p className="h2-study-purpose">{value.purpose}</p>
    <dl className="h2-study-definition">
      <div><dt>Model</dt><dd>{h2ModelNames[value.testDefinition.model]}</dd></div>
      <div><dt>Kart penceresi</dt><dd>{h2CardWindowLabel(value.testDefinition.cardWindow)}</dd></div>
      <div><dt>Rapor zamanı</dt><dd>{h2Timestamp(value.createdAt)}</dd></div>
      <div><dt>Durum</dt><dd>{statusNames[value.status] ?? value.status}</dd></div>
    </dl>
    <h3>Toplam sonuçlar</h3><ReportMetrics metrics={value.metrics} />
    <h3>Sezon bazında sonuçlar</h3>
    {value.seasonResults.length === 0 ? <p className="empty">Sezon sonuçları henüz bulunmuyor.</p>
      : <div className="table-scroll"><table className="games-table h2-report-season-table"><thead><tr><th>Sezon</th><th>Maç</th><th>Oyuncu-maç</th><th>Dışlanan</th><th>MAE (sn)</th><th>RMSE (sn)</th><th>İmzalı hata (sn)</th><th>Referans MAE (sn)</th><th>İyileşme (%)</th></tr></thead><tbody>{value.seasonResults.map(row => <tr key={row.seasonEndYear}>
        <th>{h2SeasonLabel(row.seasonEndYear)}</th><td>{h2Metric(row.metrics?.games, 0)}</td><td>{h2Metric(row.metrics?.playerGames, 0)}</td><td>{h2Metric(row.metrics?.excludedGames, 0)}</td><td>{h2Metric(row.metrics?.maeSeconds)}</td><td>{h2Metric(row.metrics?.rmseSeconds)}</td><td>{h2Metric(row.metrics?.biasSeconds)}</td><td>{h2Metric(row.metrics?.referenceMaeSeconds)}</td><td>{h2Metric(row.metrics?.improvementPercent)}</td>
      </tr>)}</tbody></table></div>}
    {value.notes.length > 0 && <><h3>Sonuç açıklamaları</h3><ul className="h2-report-notes">{value.notes.map((note, index) => <li key={index}>{note}</li>)}</ul></>}
    <details className="h2-report-protocol"><summary>Kullanılan eğitim ve test kuralları</summary><H2ProtocolDetails protocol={value.protocol} /></details>
  </>;
}

export default function ReportsPage({ api, connected, query, onQueryChange }) {
  const [list, setList] = useState(null), [listError, setListError] = useState(''), [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null), [detailError, setDetailError] = useState('');
  const [revision, setRevision] = useState(0), [detailRevision, setDetailRevision] = useState(0);
  const currentList = list?.page === query.page && list?.pageSize === query.pageSize ? list : null;
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); setLoading(true); setListError('');
    api.modelReports({ page: query.page, pageSize: query.pageSize }, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (!validH2Page(value, query.page, query.pageSize, row => h2Uuid(row.id) && typeof row.title === 'string')) throw new Error('Rapor listesi istenen sayfayla eşleşmiyor.');
      const lastPage = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (query.page > lastPage) { onQueryChange({ page: lastPage }, { replace: true }); return; }
      setList(value);
    }).catch(error => { if (!controller.signal.aborted) setListError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, query.page, query.pageSize, revision, onQueryChange]);
  useEffect(() => {
    setDetail(null); setDetailError('');
    if (!connected || !query.reportId) return;
    const controller = new AbortController();
    api.modelReport(query.reportId, controller.signal).then(value => {
      if (!controller.signal.aborted) {
        if (!validH2Report(value, query.reportId)) throw new Error('Rapor ayrıntısı seçilen kayıtla eşleşmiyor.');
        setDetail(value);
      }
    }).catch(error => { if (!controller.signal.aborted) setDetailError(error.message); });
    return () => controller.abort();
  }, [api, connected, query.reportId, detailRevision]);

  return <section className="panel h2-reports-page" aria-labelledby="h2-reports-title">
    <div className="section-heading"><div><p className="eyebrow">ARAŞTIRMA VE MODEL ÇALIŞMALARI</p><h2 id="h2-reports-title">Reports</h2><p className="muted small">Veri envanterlerini, devre kayıtlarını, oyuncu süre analizlerini ve test sonuçlarını incele.</p></div><button className="secondary-button" disabled={!connected || loading} onClick={() => setRevision(value => value + 1)}>Listeyi yenile</button></div>
    {!connected && <p className="notice warning">Raporları görüntülemek için backend bağlantısı gerekli.</p>}
    {listError && <p className="notice danger" role="alert">{listError}</p>}
    {loading && <p className="muted small" role="status">Raporlar yükleniyor…</p>}
    {connected && !listError && currentList?.items.length === 0 && <p className="empty">Henüz yayımlanmış araştırma raporu yok.</p>}
    {connected && !listError && currentList?.items.length > 0 && <>
      <ul className="h2-reports-list" aria-label="Araştırma raporları">{currentList.items.map(value => <li key={value.id}><span>{value.title}</span><button className="secondary-button" aria-haspopup="dialog" aria-label={`Detayları göster: ${value.title}`} onClick={() => onQueryChange({ reportId: value.id })}>Detayları göster</button></li>)}</ul>
      <Pagination data={currentList} loading={loading} onPage={page => onQueryChange({ page })} onPageSize={pageSize => onQueryChange({ pageSize, page: 1 })} />
    </>}
    <H2StudyModal open={Boolean(query.reportId)} title={detail?.id === query.reportId ? detail.title : 'Rapor detayları'} id="h2-report-dialog" onClose={() => onQueryChange({ reportId: null })}>
      {!connected ? <p className="notice warning">Rapor detayları için backend bağlantısı gerekli.</p> : detailError ? <p className="notice danger" role="alert">{detailError} <button className="text-button" onClick={() => setDetailRevision(value => value + 1)}>Yeniden dene</button></p>
        : detail?.id === query.reportId ? <ReportDetail value={detail} api={api} /> : <p className="empty" role="status">Rapor detayları yükleniyor…</p>}
    </H2StudyModal>
  </section>;
}
