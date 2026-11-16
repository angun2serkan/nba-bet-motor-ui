import { useCallback, useState } from 'react';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import H2AllocationReport from './H2AllocationReport.jsx';
import { H2StudyModal } from './H2StudyShared.jsx';
import Pagination from './Pagination.jsx';
import { h2Uuid, validH2Page } from '../h2TestDefinitions.js';
import { validAllocationReport } from '../h2Allocation.js';
import { paths, routeHref } from '../routes.js';

export default function H2AllocationWorkspace({ api, connected }) {
  const [open,setOpen] = useState(false), [selected,setSelected] = useState(null);
  const [page,setPage] = useState(1), [size,setSize] = useState(6);
  const list = useCallback(async signal => {
    const value = await api.h2Allocations(page,size,signal);
    if (!validH2Page(value,page,size,row => h2Uuid(row.id) && typeof row.title === 'string'))
      throw new Error('R11 rapor listesi doğrulanamadı.');
    return value;
  },[api,page,size]);
  const detail = useCallback(async signal => {
    const value = await api.modelReport(selected.id,signal);
    if (!validAllocationReport(value,selected.id)) throw new Error('R11 rapor kimliği veya içeriği doğrulanamadı.');
    return value;
  },[api,selected]);
  return <section className="h2-r00-section" aria-labelledby="h2-r11-heading">
    <div className="h2-r00-header"><h3 id="h2-r11-heading">R11 — Referanslar ve takım dakika dağıtımı</h3>
      <button type="button" className="secondary-button h2-r00-toggle" aria-expanded={open} aria-controls="h2-r11-content"
        aria-label={open ? 'R11 bölümünü kapat' : 'R11 bölümünü aç'} onClick={() => setOpen(v => !v)}>
        {open ? 'Kapat' : 'Aç'} <span aria-hidden="true">{open ? '−' : '+'}</span></button></div>
    <div id="h2-r11-content" className="h2-r00-content" hidden={!open}>{open && (connected ?
      <H2ArchiveRead load={list}>{data => data.total ? <>
        <ul className="h2-reports-list" aria-label="R11 raporları">{data.items.map(row => <li key={row.id}>
          <span>{row.title}</span><button className="secondary-button" aria-haspopup="dialog" onClick={() => setSelected(row)}
            aria-label={row.title+' raporunu aç'}>Raporu aç</button></li>)}</ul>
        {data.total > 6 && <Pagination data={data} pageSizes={[6,25]} onPage={setPage} onPageSize={n => {setPage(1);setSize(n);}} />}
      </> : <p className="empty">Henüz yayımlanmış R11 raporu yok.</p>}</H2ArchiveRead>
      : <p className="notice warning">R11 sonuçları için backend bağlantısı gerekli.</p>)}</div>
    <H2StudyModal open={Boolean(selected)} title={selected?.title || 'R11 araştırması'} id="h2-r11-dialog" onClose={() => setSelected(null)}>
      {selected && <H2ArchiveRead load={detail}>{value => <><H2AllocationReport value={value} api={api} />
        <p><a href={routeHref(paths.reports,{reportId:value.id})}>Bu raporu Reports’ta aç</a></p></>}</H2ArchiveRead>}
    </H2StudyModal>
  </section>;
}
