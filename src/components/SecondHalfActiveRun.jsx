import { useEffect, useRef, useState } from 'react';
import { date, integer } from '../format.js';
import Pagination from './Pagination.jsx';
import SecondHalfRunGameResult, { runGameStatusLabel, runLabelStatusLabel, runReasonLabel } from './SecondHalfRunGameResult.jsx';

const states = {
  queued: ['Sırada', 'neutral'], running: ['Çalışıyor', 'warning'], completed: ['Tamamlandı', 'success'],
  cancelled: ['İptal edildi', 'neutral'], failed: ['Başarısız', 'danger'],
};
const isActive = status => status === 'queued' || status === 'running';
const pct = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumFractionDigits: 2 });
const gameTitle = (names, gameId) => names.get(gameId) ?? `Maç #${gameId}`;

export function RunStatus({ value }) {
  const [label, tone] = states[value] ?? [value, 'neutral'];
  return <span className={`badge ${tone}`}>{label}</span>;
}

function SelectedGameResult({ api, connected, runId, gameId, title, updatedAt, latestScoreRevision, headingRef }) {
  const [scoreRevision, setScoreRevision] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const requestedUpdate = scoreRevision === null ? updatedAt : null;
  const requestedLatest = scoreRevision === null ? latestScoreRevision : null;

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api.secondHalfMinutesRunGame(runId, gameId, { scoreRevision }, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value?.runId !== runId || value.game?.gameId !== gameId || (scoreRevision !== null && value.score?.revision !== scoreRevision))
        throw new Error('Maç sonucu seçilen koşuyla eşleşmedi.');
      setDetail(value);
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, connected, runId, gameId, scoreRevision, revision, requestedUpdate, requestedLatest]);

  return <section className="minutes-run-result" aria-labelledby="minutes-run-result-title" aria-busy={loading}>
    <h4 id="minutes-run-result-title" tabIndex={-1} ref={headingRef}>{title} · Maç sonucu</h4>
    {loading && !detail && <p className="muted small" role="status">Maç sonucu yükleniyor…</p>}
    {error && <div className="notice danger" role="alert">{error} <button className="small-button" type="button"
      onClick={() => setRevision(value => value + 1)}>Sonucu yeniden yükle</button></div>}
    {detail && <SecondHalfRunGameResult detail={detail} requestedScoreRevision={scoreRevision} onScoreRevisionChange={setScoreRevision} />}
  </section>;
}

function RunGames({ api, connected, run, query, names, onQueryChange }) {
  const { runId, updatedAt } = run;
  const { runGamePage: page, runGamePageSize: pageSize, runGameId } = query;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const heading = useRef(null);
  const shouldFocus = useRef(false);
  const current = data?.page === page && data.pageSize === pageSize ? data : null;

  useEffect(() => {
    if (shouldFocus.current) heading.current?.focus();
    shouldFocus.current = false;
  }, [runGameId]);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setError('');
    api.secondHalfMinutesRunGames(runId, { page, pageSize }, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value?.runId !== runId || !Array.isArray(value.items)) throw new Error('Koşunun maç listesi okunamadı.');
      setData(value);
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [api, connected, runId, page, pageSize, updatedAt, revision]);

  const selected = current?.items.find(game => game.gameId === runGameId);
  return <>
    {error && <div className="notice danger" role="alert">{error} <button className="small-button" type="button"
      onClick={() => setRevision(value => value + 1)}>Maç listesini yeniden yükle</button></div>}
    {!current && !error && connected && <p className="muted small" role="status">Koşunun maçları yükleniyor…</p>}
    {current && <>
      <div className="table-scroll"><table className="minutes-run-table" aria-label="Koşunun maçları">
        <thead><tr><th scope="col">NBA maç günü</th><th scope="col">Maç</th><th scope="col">Maç işlemi</th>
          <th scope="col">Gerçekleşen veri</th><th scope="col">Neden</th><th scope="col">Ayrıntı</th></tr></thead>
        <tbody>{current.items.map(game => <tr key={game.gameId}>
          <td>{date(game.gameDate)}</td><th scope="row">{gameTitle(names, game.gameId)}</th>
          <td>{runGameStatusLabel(game.status)}</td><td>{runLabelStatusLabel(game.labelStatus)}</td>
          <td>{game.errorCode ? runReasonLabel(game.errorCode) : '—'}</td>
          <td><button className="small-button" type="button" aria-label={`${gameTitle(names, game.gameId)} sonucunu ${runGameId === game.gameId ? 'kapat' : 'göster'}`}
            aria-expanded={runGameId === game.gameId}
            onClick={() => {
              shouldFocus.current = runGameId !== game.gameId;
              onQueryChange({ runGameId: shouldFocus.current ? game.gameId : null });
            }}>
            {runGameId === game.gameId ? 'Sonucu kapat' : 'Sonucu göster'}</button></td>
        </tr>)}</tbody>
      </table></div>
      {current.items.length === 0 && <p className="muted small">Bu sayfada maç yok.</p>}
      <Pagination data={current} loading={!connected} onPage={next => onQueryChange({ runGamePage: next })}
        onPageSize={size => onQueryChange({ runGamePageSize: size, runGamePage: 1 })} />
    </>}
    {runGameId && <SelectedGameResult key={runGameId} api={api} connected={connected} runId={runId} gameId={runGameId}
      title={gameTitle(names, runGameId)} updatedAt={selected?.updatedAt ?? updatedAt} latestScoreRevision={selected?.latestScoreRevision}
      headingRef={heading} />}
  </>;
}

export default function SecondHalfActiveRun({ api, connected, query, names, onQueryChange, onChanged, headingRef }) {
  const { runId } = query;
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [revision, setRevision] = useState(0);
  const [acting, setActing] = useState(false);
  const actionRequest = useRef(null);
  const seenStatus = useRef(null);
  useEffect(() => () => actionRequest.current?.abort(), []);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    let timer;
    const read = async () => {
      try {
        const value = await api.secondHalfMinutesRun(runId, controller.signal);
        if (controller.signal.aborted) return;
        if (value?.runId !== runId) throw new Error('Seçilen koşu okunamadı.');
        if (seenStatus.current && seenStatus.current !== value.status) onChanged();
        seenStatus.current = value.status;
        setRun(value);
        setError('');
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      }
      if (!controller.signal.aborted && isActive(seenStatus.current)) timer = setTimeout(read, 2000);
    };
    void read();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, connected, runId, revision, onChanged]);

  async function act(action) {
    if (actionRequest.current) return;
    const controller = new AbortController();
    actionRequest.current = controller;
    setActing(true);
    setActionError('');
    try {
      const value = await action(runId, controller.signal);
      if (controller.signal.aborted) return;
      if (value?.runId !== runId) throw new Error('İşlem sonucu seçilen koşuyla eşleşmedi.');
      seenStatus.current = value.status;
      setRun(value);
      setRevision(previous => previous + 1);
      onChanged();
    } catch (failure) {
      if (!controller.signal.aborted) setActionError(failure.message);
    } finally {
      actionRequest.current = null;
      if (!controller.signal.aborted) setActing(false);
    }
  }

  return <section className="minutes-active-run" aria-labelledby="minutes-active-run-title">
    <div className="section-heading">
      <div><h3 id="minutes-active-run-title" ref={headingRef} tabIndex={-1}>Seçili koşu</h3><p className="muted small minutes-preflight-hash">{runId}</p></div>
      <div className="minutes-run-actions">
        <button type="button" className="text-button" disabled={!connected || acting}
          onClick={() => setRevision(value => value + 1)}>Durumu yenile</button>
        {isActive(run?.status) && <button type="button" className="secondary-button" disabled={!connected || acting}
          onClick={() => act(api.cancelSecondHalfMinutesRun)}>Koşuyu iptal et</button>}
        {['cancelled', 'failed'].includes(run?.status) && <button type="button" className="secondary-button" disabled={!connected || acting}
          onClick={() => act(api.retrySecondHalfMinutesRun)}>Yeniden dene</button>}
      </div>
    </div>
    {error && <p className="notice danger" role="alert">{error}</p>}
    {actionError && <p className="notice danger" role="alert">{actionError}</p>}
    {!run && !error && connected && <p className="muted small" role="status">Koşu yükleniyor…</p>}
    {run && <>
      <p className="minutes-run-progress" role="status"><RunStatus value={run.status} />
        <span><strong>{integer(run.processedGames)} / {integer(run.totalGames)}</strong> maç işlendi · {integer(run.skippedGames)} atlandı</span>
      </p>
      <div className="progress-track" role="progressbar" aria-label="Koşu ilerlemesi" aria-valuemin={0}
        aria-valuemax={run.totalGames} aria-valuenow={run.processedGames}>
        <div style={{ width: `${run.totalGames ? run.processedGames * 100 / run.totalGames : 0}%` }} />
      </div>
      <p className="muted small">{date(run.fromDate)}{run.fromDate !== run.toDate && ` – ${date(run.toDate)}`} · Kart seti #{run.definition.datasetId}
        {' · Arşivden yeniden kur · B2 H1 ağırlığı '}{pct.format(run.definition.baselineSettings.b2FirstHalfWeight)}</p>
      {run.errorCode && <p className="notice warning">{runReasonLabel(run.errorCode)}</p>}
      <RunGames api={api} connected={connected} run={run} query={query} names={names} onQueryChange={onQueryChange} />
    </>}
  </section>;
}
