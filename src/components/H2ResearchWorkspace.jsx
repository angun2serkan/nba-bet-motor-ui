import { useCallback, useState } from 'react';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import H2ResearchReport, { ResearchCandidates } from './H2ResearchReport.jsx';
import { H2StudyModal } from './H2StudyShared.jsx';
import Pagination from './Pagination.jsx';
import { h2Uuid, validH2Page } from '../h2TestDefinitions.js';
import { validResearchReport } from '../h2Research.js';
import { paths, routeHref } from '../routes.js';

export default function H2ResearchWorkspace({ api, connected }) {
  const [open,setOpen] = useState(false), [selected,setSelected] = useState(null);
  const [page,setPage] = useState(1), [size,setSize] = useState(6);
  const list = useCallback(async signal => {
    const data = await api.h2Research(page,size,signal);
    if (!validH2Page(data,page,size,row => h2Uuid(row.id) && typeof row.title === 'string') || !Array.isArray(data.candidates))
      throw new Error('R10 araştırma listesi doğrulanamadı.');
    return data;
  },[api,page,size]);
  const detail = useCallback(async signal => {
    const value = await api.modelReport(selected.id,signal);
    if (!validResearchReport(value,selected.id)) throw new Error('R10 raporunun kimliği veya içeriği doğrulanamadı.');
    return value;
  },[api,selected]);
  return <section className="h2-r00-section" aria-labelledby="h2-r10-heading">
    <div className="h2-r00-header"><h3 id="h2-r10-heading">R10 — Araştırma sonuçları ve R12 adayları</h3>
      <button type="button" className="secondary-button h2-r00-toggle" aria-expanded={open} aria-controls="h2-r10-content"
        aria-label={open ? 'R10 bölümünü kapat' : 'R10 bölümünü aç'} onClick={() => setOpen(v => !v)}>
        {open ? 'Kapat' : 'Aç'} <span aria-hidden="true">{open ? '−' : '+'}</span></button></div>
    <div id="h2-r10-content" className="h2-r00-content" hidden={!open}>{open && (connected
      ? <H2ArchiveRead load={list}>{data => data.total ? <>
        <ul className="h2-reports-list" aria-label="Altı araştırmanın sonuç raporları">{data.items.map(row => <li key={row.id}>
          <span>{row.title}</span><button type="button" className="secondary-button" aria-haspopup="dialog"
            aria-label={row.title+' raporunu aç'} onClick={() => setSelected(row)}>Raporu aç</button></li>)}</ul>
        <Pagination data={data} pageSizes={[3,6]} onPage={setPage} onPageSize={n => {setPage(1);setSize(n);}} />
        <details className="h2-r10-details"><summary>R12 için aday girdiler</summary>
          <ResearchCandidates values={data.candidates} showQuestion /></details>
      </> : <p className="empty">Henüz yayımlanmış R10 araştırması yok.</p>}</H2ArchiveRead>
      : <p className="notice warning">R10 araştırmalarını açmak için backend bağlantısı gerekli.</p>)}</div>
    <H2StudyModal open={Boolean(selected)} title={selected?.title || 'R10 araştırması'} id="h2-r10-dialog" onClose={() => setSelected(null)}>
      {selected && <H2ArchiveRead load={detail}>{value => <><H2ResearchReport value={value} api={api} />
        <p><a href={routeHref(paths.reports,{reportId:value.id})}>Bu raporu Reports’ta aç</a></p></>}</H2ArchiveRead>}
    </H2StudyModal>
  </section>;
}
