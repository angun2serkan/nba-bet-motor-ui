import { useEffect, useState } from 'react';
import { providerLabel, sourceImportLabel, turkeyTime } from '../sourceImports.js';
import { paths } from '../routes.js';
import NbaSourceData from './NbaSourceData.jsx';

export default function GameSources({ api, connected, gameId, sourceImportId, onSourceChange, onNavigate }) {
  const [sources, setSources] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sourceError, setSourceError] = useState('');
  useEffect(() => {
    setSources([]); setSourceError('');
    if (!connected || !gameId) return;
    const controller = new AbortController();
    api.gameSources(gameId, controller.signal).then(rows => { if (!controller.signal.aborted) setSources(rows); })
      .catch(cause => { if (!controller.signal.aborted) setSourceError(cause.message); });
    return () => controller.abort();
  }, [api, connected, gameId]);
  useEffect(() => {
    setDetail(null); setError(''); setLoading(false);
    if (!connected || !sourceImportId || !gameId) return;
    const controller = new AbortController(); setLoading(true);
    api.sourceImport(sourceImportId, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.summary.gameId !== gameId) { setError('Seçilen kaynak kaydı bu maça ait değil.'); return; }
      setDetail(value);
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, gameId, sourceImportId]);
  return <section className="panel game-sources" aria-labelledby="game-sources-title"><h3 id="game-sources-title">Maçın kaynak kayıtları</h3><p className="muted small">Yukarıdaki maç detayı kullanılan veridir. NBA kaynak kaydını ayrıca salt okunur açabilir, eşleştirmeleri ve farkları Review’de inceleyebilirsiniz.</p>
    {sourceError && <p className="notice warning" role="alert">Kaynak listesi yüklenemedi. {sourceError}</p>}
    {sources.length > 0 ? <label>Kaynak kaydı<select value={sourceImportId || ''} onChange={event => onSourceChange(event.target.value ? Number(event.target.value) : null)}><option value="">Kaynak kaydı seçin</option>{sourceImportId && !sources.some(row => row.importId === sourceImportId) && <option value={sourceImportId}>Kaynak #{sourceImportId}</option>}{sources.map(row => <option key={row.importId} value={row.importId}>{providerLabel(row.provider)} · #{row.importId} · {sourceImportLabel(row.status)} · Türkiye saati {turkeyTime(row.fetchedAt)}</option>)}</select></label> : !sourceError && <p className="muted small">Bu maça bağlanmış NBA kaynak kaydı yok.</p>}
    {loading && <p role="status">Kaynak değerleri yükleniyor…</p>}{error && <p className="notice danger" role="alert">{error}</p>}
    {detail && <><div className="section-heading"><h4>{providerLabel(detail.summary.provider)} · {sourceImportLabel(detail.summary.status)}</h4><button className="secondary-button" onClick={() => onNavigate(paths.reviews, { tab: 'source-imports', importId: detail.summary.importId })}>Review’de kaynağı incele</button></div><a href={detail.summary.sourceUrl} target="_blank" rel="noreferrer">Kaynak sayfa</a><NbaSourceData source={detail.source} /></>}
  </section>;
}
