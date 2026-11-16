import { useCallback, useEffect, useState } from 'react';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import { H2StudyModal } from './H2StudyShared.jsx';
import Pagination from './Pagination.jsx';
import H2AblationReport from './H2AblationReport.jsx';
import { validAblationReport } from '../h2Ablation.js';
import { h2Timestamp, h2Uuid, validH2Page } from '../h2TestDefinitions.js';
import { integer } from '../format.js';
import { paths, routeHref } from '../routes.js';

function CurrentRun({ api, onPublished }) {
  const [result,setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let lastRun = null;
    async function read() {
      try {
        const { run } = await api.h2AblationProgress(controller.signal);
        if (controller.signal.aborted) return;
        setResult({ run });
        if (!run || run.status === 'completed') {
          if (lastRun) onPublished();
          return;
        }
        lastRun = run;
        if (!['failed','cancelled'].includes(run.status)) timer = setTimeout(read,30000);
      } catch (error) {
        if (!controller.signal.aborted) setResult({ error: error.status !== 404 });
      }
    }
    read();
    return () => { controller.abort();clearTimeout(timer); };
  },[api,onPublished]);
  if (result?.error) return <p className="form-help">Koşunun güncel durumuna erişilemedi.</p>;
  const run = result?.run;
  if (!run || run.status === 'completed') return null;
  const forecastsComplete = run.totalUnits > 0 && run.completedUnits === run.totalUnits;
  const state = { queued:'Koşu sırada', failed:'Koşu hata ile durdu', cancelled:'Koşu iptal edildi',
    running:forecastsComplete ? 'Günlük tahminler tamamlandı. Rapor bekleniyor.' : 'Eğitim sürüyor',
    publishing:'Rapor hazırlanıyor' }[run.status] || 'Koşu sürüyor';
  return <div className="r12-progress" role="status"><strong>{state}</strong>
    {Number.isInteger(run.totalUnits) && run.totalUnits > 0 && Number.isInteger(run.completedUnits) && <>
      <span>{integer(run.completedUnits)} / {integer(run.totalUnits)} {run.unitLabel}</span>
      <progress value={run.completedUnits} max={run.totalUnits} aria-label="R12 koşusunun ilerlemesi" /></>}
    <small>Bir birim, bir modelin tek bir girdi sürümüyle bir maç günü için ürettiği oyuncu tahminlerini kapsar.</small>
    {run.updatedAt && <small>Son güncelleme {h2Timestamp(run.updatedAt)}</small>}</div>;
}

export default function H2AblationWorkspace({ api, connected }) {
  const [open,setOpen] = useState(false), [selected,setSelected] = useState(null);
  const [page,setPage] = useState(1), [size,setSize] = useState(6), [revision,setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1),[]);
  const list = useCallback(async signal => {
    const result = await api.h2Ablations(page,size,signal);
    if (!validH2Page(result,page,size,item => h2Uuid(item.id) && typeof item.title === 'string'))
      throw new Error('R12 rapor listesi doğrulanamadı.');
    return result;
  },[api,page,size,revision]);
  const detail = useCallback(async signal => {
    const result = await api.modelReport(selected.id,signal);
    if (!validAblationReport(result,selected.id)) throw new Error('R12 raporunun içeriği doğrulanamadı.');
    return result;
  },[api,selected]);
  return <section className="h2-r00-section" aria-labelledby="h2-r12-heading">
    <div className="h2-r00-header">
      <h3 id="h2-r12-heading">R12 — Sekiz bilgi grubunun tahmine katkısı</h3>
      <button type="button" className="secondary-button h2-r00-toggle" aria-expanded={open}
        aria-controls="h2-r12-content" aria-label={open ? 'R12 bölümünü kapat' : 'R12 bölümünü aç'}
        onClick={() => setOpen(previous => !previous)}>{open ? 'Kapat −' : 'Aç +'}</button>
    </div>
    <div id="h2-r12-content" className="h2-r00-content" hidden={!open}>{open && (connected ? <>
      <CurrentRun api={api} onPublished={refresh} />
      <H2ArchiveRead load={list}>{data => data.total ? <>
        <ul className="h2-reports-list" aria-label="R12 raporları">{data.items.map(row => <li key={row.id}>
          <span>{row.title}</span><button type="button" className="secondary-button" aria-haspopup="dialog"
            aria-label={row.title+' raporunu aç'} onClick={() => setSelected(row)}>Raporu aç</button>
        </li>)}</ul>
        {data.total > 6 && <Pagination data={data} pageSizes={[6,25]} onPage={setPage}
          onPageSize={n => { setPage(1); setSize(n); }} />}
      </> : <p className="empty">Henüz yayımlanmış R12 raporu yok.</p>}</H2ArchiveRead>
      <button type="button" className="text-button" onClick={refresh}>Rapor listesini yenile</button>
    </> : <p className="notice warning">R12 sonuçları için backend bağlantısı gerekli.</p>)}</div>
    <H2StudyModal open={Boolean(selected)} title={selected?.title || 'R12 araştırması'} id="h2-r12-dialog" onClose={() => setSelected(null)}>
      {selected && <H2ArchiveRead load={detail}>{value => <><H2AblationReport api={api} value={value} />
        <p><a href={routeHref(paths.reports,{reportId:value.id})}>Bu raporu Reports’ta aç</a></p></>}</H2ArchiveRead>}
    </H2StudyModal>
  </section>;
}
