import { useCallback, useState } from 'react';
import { date, integer, ratio } from '../format.js';
import { comparisonSteps, signedGain, variantName } from '../h2Comparisons.js';
import { deviationGroups, marginBands } from '../h2Deviations.js';
import { roleTime } from '../h2Roles.js';
import { paths, routeHref } from '../routes.js';
import { h2ModelNames, h2SeasonLabel } from '../h2TestDefinitions.js';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import Pagination from './Pagination.jsx';

const modelIds = Object.keys(h2ModelNames);

function ResultMatrix({ title, data, labels }) {
  const keys = [...new Set(data.map(row => String(row.key)))];
  return <div className="table-scroll"><table className="games-table" aria-label={title}><caption>{title}</caption><thead><tr><th scope="col">Karşılaştırma</th>
    {modelIds.map(id => <th scope="col" key={id}>{h2ModelNames[id]}</th>)}
  </tr></thead><tbody>{keys.map(key => <tr key={key}><th scope="row">{labels(key)}</th>
    {modelIds.map(id => {
      const row = data.find(r => String(r.key) === key && r.model === id);
      return <td key={id}>{ratio(row?.maeSeconds)} <small>{integer(row?.common)} oyuncu-maç</small></td>;
    })}
  </tr>)}</tbody></table></div>;
}

function RoleErrors({ rows, showMae }) {
  const [model,setModel] = useState('ridge');
  const selected = rows.filter(r => r.model === model);
  const groups = Object.keys(deviationGroups).filter(k => k !== 'all' && selected.some(r => r.key === k));
  const bands = Object.keys(marginBands).filter(k => selected.some(r => r.band === k));
  return <>
    <label className="h2-role-filter">Hata yönü için model<select value={model} onChange={e => setModel(e.target.value)}>{modelIds.map(id => <option key={id} value={id}>{h2ModelNames[id]}</option>)}</select></label>
    <p className="form-help">Ortalama imzalı hata, saniye cinsinden. Eksi süre eksik tahmini, artı süre fazla tahmini gösterir.{showMae && ' MAE, hatanın yönünden bağımsız ortalama büyüklüğüdür.'}</p>
    {!groups.length || !bands.length ? <p className="empty">Seçilen koşulda rol ve skor farkı ölçümü yok.</p> :
    <div className="table-scroll"><table className="games-table compare-heat" aria-label="Rol ve devre farkına göre hata yönü"><thead><tr><th>Oyuncu grubu / devre farkı</th>{bands.map(b=><th key={b}>{marginBands[b]}</th>)}</tr></thead>
      <tbody>{groups.map(g=><tr key={g}><th scope="row">{deviationGroups[g]}</th>{bands.map(b=>{
        const r = selected.find(x=>x.key===g && x.band===b);
        const bias=r?.biasSeconds;
        const fill=Number.isFinite(bias) ? (bias<0?'24 103 137':'174 75 36') : null;
        return <td key={b} style={fill ? {backgroundColor:'rgb('+fill+' / '+(0.05 + Math.min(Math.abs(bias)/240,1)*0.3)+')'} : undefined}>{signedGain(bias)}{showMae && <small>MAE {ratio(r?.maeSeconds)} sn</small>}<small>{integer(r?.common)} oyuncu-maç</small></td>;
      })}</tr>)}</tbody></table></div>}
  </>;
}

function Breakdown({ api, runId, filters }) {
  const load = useCallback(signal => api.h2ComparisonBreakdown(runId,filters,signal),[api,runId,filters]);
  return <H2ArchiveRead load={load}>{data => <>
    <p className="form-help">Her adımın MAE değeri o adım için ortak oyuncu-maçlardan hesaplanır. Satırlardaki kapsam ve başlangıç girdileri değişebilir.</p>
    <ResultMatrix title="Araştırma adımlarına göre MAE (sn)" data={data.steps} labels={step => {
      const variant = data.steps.find(row => row.key === step)?.variant;
      return step+' · '+(variant ? variantName(step,variant) : comparisonSteps[step]);
    }} />
    <ResultMatrix title="Sezonlara göre MAE (sn)" data={data.seasons} labels={year => h2SeasonLabel(Number(year))} />
    <RoleErrors rows={data.roles} showMae={filters.step === 'R09'} />
  </>}</H2ArchiveRead>;
}

function PlayerTable({ api, runId, filters }) {
  const [page,setPage] = useState(1), [size,setSize] = useState(25);
  const [draft,setDraft] = useState(''), [search,setSearch] = useState('');
  const [underModel,setUnderModel] = useState('');
  const load = useCallback(signal => api.h2ComparisonPlayers(runId,{...filters,page,pageSize:size,search,underModel},signal),[api,runId,filters,page,size,search,underModel]);
  return <>
    {filters.step === 'R09' && <div className="compare-controls"><label>İncelenecek tahminler<select value={underModel} onChange={e=>{setUnderModel(e.target.value);setPage(1);}}>
      <option value="">Tüm oyuncu-maçlar</option>{modelIds.map(id=><option value={id} key={id}>{h2ModelNames[id]} · H2 ≥ 18 dk, en az 3 dk eksik</option>)}
    </select></label></div>}
    <form className="compare-search" onSubmit={e=>{e.preventDefault(); setSearch(draft.trim()); setPage(1);}}>
      <label>Oyuncu adı veya kimliği<input type="search" maxLength={100} value={draft} onChange={e=>setDraft(e.target.value)} /></label>
      <button className="secondary-button">Ara</button>
    </form>
    <H2ArchiveRead load={load}>{data => data.items.length ? <>
      <div className="table-scroll"><table className="games-table" aria-label="Oyuncu-maç tahminleri"><thead><tr>
        <th>Maç günü</th><th>Oyuncu</th><th>Grup</th><th>Devre farkı</th><th>H1</th>{modelIds.map(id => <th key={id}>{h2ModelNames[id]} H2</th>)}<th>Gerçekleşen H2</th>
      </tr></thead><tbody>{data.items.map(r => <tr key={r.gameId+'-'+r.playerId}><td><a href={routeHref(paths.gameDetail,{gameId:r.gameId})} aria-label={date(r.day)+' tarihli '+r.gameId+' numaralı maçı aç'}>{date(r.day)}</a></td><th scope="row">{r.playerName || '#'+r.playerId}</th>
        <td>{deviationGroups[r.group] || 'Bilinmiyor'}</td><td>{signedGain(r.margin)}</td><td>{roleTime(r.h1Seconds)}</td>
        {modelIds.map(id => <td key={id}>{roleTime(r.predictions[id])}</td>)}<td>{roleTime(r.actualSeconds)}</td></tr>)}</tbody></table></div>
      <Pagination data={data} onPage={setPage} onPageSize={n=>{setSize(n);setPage(1);}} />
    </> : <p className="empty">Bu seçimde oyuncu-maç bulunamadı.</p>}</H2ArchiveRead>
  </>;
}

function Panel({ title, children }) {
  const [open,setOpen] = useState(false);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>{title}</summary>{open && children}</details>;
}
export default function H2ComparisonDetails(props) {
  const selectionKey=JSON.stringify(props.filters);
  return <>
    <Panel title="Araştırma, sezon ve oyuncu gruplarını incele"><Breakdown {...props} /></Panel>
    <Panel title="Oyuncu-maç tahminlerini incele"><PlayerTable key={selectionKey} {...props} /></Panel>
  </>;
}
