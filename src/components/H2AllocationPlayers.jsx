import { useCallback, useState } from 'react';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import Pagination from './Pagination.jsx';
import { ComparisonSelect } from './H2ComparisonFilters.jsx';
import { allocationStatus, referenceSource, teamSeconds } from '../h2Allocation.js';
import { deviationGroups } from '../h2Deviations.js';
import { validH2Page } from '../h2TestDefinitions.js';
import { date, integer, minutes } from '../format.js';

const clock = value => Number.isFinite(value) ? minutes(Math.round(value)) : '—';

function TeamTotals({ rows, total, method }) {
  if (!rows.length || rows.length !== total) return null;
  const actual = rows.every(r => Number.isFinite(r.actualSeconds)) ? rows.reduce((sum,r) => sum + r.actualSeconds,0) : null;
  return <dl className="h2-report-metrics">
    <div><dt>Kadroda</dt><dd>{integer(total)} oyuncu</dd></div>
    <div><dt>Takım · ham H2</dt><dd>{clock(teamSeconds(rows,'raw',method))}</dd></div>
    <div><dt>Takım · dağıtılmış H2</dt><dd>{clock(teamSeconds(rows,'allocated',method))}</dd></div>
    <div><dt>Takım · gerçekleşen H2</dt><dd>{clock(actual)}</dd></div>
  </dl>;
}

export default function H2AllocationPlayers({ api, id, filters, methods }) {
  const [page,setPage] = useState(1), [size,setSize] = useState(25);
  const [input,setInput] = useState(''), [search,setSearch] = useState('');
  const [team,setTeam] = useState(null), [method,setMethod] = useState('b2');
  const active = team ? {season:team.season,group:'all',gameId:team.gameId,teamId:team.teamId} : {...filters,search};
  const activePage = team ? 1 : page, activeSize = team ? 100 : size;
  const load = useCallback(async signal => {
    const q = team ? {season:team.season,group:'all',gameId:team.gameId,teamId:team.teamId} : {...filters,search};
    const data = await api.h2AllocationPlayers(id,{...q,page:activePage,pageSize:activeSize},signal);
    if (data?.reportId !== id || !validH2Page(data,activePage,activeSize,row => Number.isSafeInteger(row.playerId)
      && row.forecast?.raw && row.forecast?.allocated && (!team || (row.teamId === team.teamId && row.gameId === team.gameId))))
      throw new Error('Oyuncu kayıtları seçilen raporla eşleşmiyor.');
    return data;
  },[api,id,filters.season,filters.group,search,team,activePage,activeSize]);
  return <>
    {team ? <div className="r11-team"><strong>{team.teamName} · {date(team.gameDate)} · Maç #{team.gameId}</strong>
      <p>Tüm kadro · Takım toplamları dakika:saniye olarak gösterilir.</p>
      <button type="button" className="secondary-button" onClick={() => setTeam(null)}>Oyuncu listesine dön</button></div>
      : <form className="compare-controls" onSubmit={e => {e.preventDefault();setSearch(input.trim());setPage(1);}}>
        <label>Oyuncu adı veya kimliği<input type="search" value={input} maxLength={100} onChange={e => setInput(e.target.value)} /></label>
        <button className="secondary-button">Ara</button>
        {search && <button className="text-button" type="button" onClick={() => {setInput('');setSearch('');setPage(1);}}>Aramayı temizle</button>}
      </form>}
    <div className="compare-controls"><ComparisonSelect label="Oyuncu tablosunda yöntem" options={methods} value={method} onChange={setMethod} />
      <a href={api.h2AllocationCsvUrl(id,active)} download>Seçili oyuncu kayıtlarını CSV indir</a></div>
    <p className="form-help">Ham ve dağıtılmış süreler dakika:saniye olarak gösterilir. Ham tahminler ekranda en yakın saniyeye yuvarlanır.</p>
    <H2ArchiveRead load={load}>{data => data.items.length ? <>
      {team && <TeamTotals rows={data.items} total={data.total} method={method} />}
      <div className="table-scroll"><table className="games-table" aria-label="Oyuncuların ham ve dağıtılmış H2 tahminleri"><thead><tr>
        <th>Oyuncu</th>{!team && <th>Maç ve takım</th>}<th>Rol</th><th>H1</th><th>Ham H2</th><th>Dağıtılmış H2</th>
        <th>Gerçekleşen H2</th><th>Kaynak ve kapsam</th></tr></thead><tbody>{data.items.map(row => {
          const f=row.forecast, source=f.sources?.[method];
          return <tr key={row.gameId+'/'+row.teamId+'/'+row.playerId}><th scope="row">{row.playerName || '#'+row.playerId}</th>
            {!team && <td><button type="button" className="text-button" onClick={() => setTeam(row)}
              aria-label={row.teamName+' '+date(row.gameDate)+' takım kadrosunu incele'}>{row.teamName}</button>
              <small>{date(row.gameDate)} · #{row.gameId}</small></td>}
            <td>{deviationGroups[row.group] ?? row.group}</td><td>{clock(row.h1Seconds)}</td><td>{clock(f.raw[method])}</td>
            <td>{clock(f.allocated[method])}</td><td>{clock(row.actualSeconds)}</td><td>{source && <span>{referenceSource[source] ?? source}</span>}
              {['b1','b2'].includes(method) && <small>{integer(f.historyGames)} geçmiş maç</small>}
              <small>{allocationStatus[f.teamStatus] ?? f.teamStatus}</small></td></tr>;
        })}</tbody></table></div>
      {!team && <Pagination data={data} onPage={setPage} onPageSize={n => {setPage(1);setSize(n);}} />}
    </> : <p className="empty">Bu seçimle eşleşen oyuncu-maç yok.</p>}</H2ArchiveRead>
  </>;
}
