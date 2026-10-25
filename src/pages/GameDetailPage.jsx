import { useEffect, useState } from 'react';
import { detailReturnRoute, paths, routeHref } from '../routes.js';
import { gameSummary } from '../teams.js';
import GameDetails from '../components/GameDetails.jsx';
import GameSources from '../components/GameSources.jsx';

export default function GameDetailPage({ api, connected, query, onQueryChange, onNavigate }) {
  const { gameId, scopeNo, sourceImportId } = query;
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setError('');
    if (!connected || !gameId) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    api.game(gameId, scopeNo, controller.signal).then(value => { if (!controller.signal.aborted) setSnapshot({ gameId, scopeNo, value }); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.status === 404 ? 'Bu maç veya seçilen dönem için box-score bulunamadı.' : cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, gameId, scopeNo, revision]);
  const current = snapshot?.gameId === gameId ? snapshot.value : null;
  const detail = snapshot?.scopeNo === scopeNo ? current : null;
  const back = detailReturnRoute(query);
  const backLabel = back.path === paths.playerDetail ? 'Oyuncu profiline dön' : back.path === paths.teamDetail ? 'Takım sayfasına dön' : 'Box-Scores’a dön';
  return <>
    <div className="game-page-actions"><a className="secondary-button detail-link" href={routeHref(back.path, back.query)} onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); onNavigate(back.path, back.query); }}>{backLabel}</a><button className="text-button" disabled={!connected || loading} onClick={() => setRevision(value => value + 1)}>Detayı yenile</button></div>
    {!gameId ? <p className="panel empty">Görüntülenecek maç seçilmedi.</p> : <>
      <GameDetails game={gameSummary(current, gameId)} detail={detail} scopes={current?.scopes || []} scopeNo={scopeNo} onScope={value => onQueryChange({ scopeNo: value })} loading={loading} error={error} onOpenReview={reviewId => onNavigate(paths.reviews, { reviewId })} />
      <GameSources api={api} connected={connected} gameId={gameId} sourceImportId={sourceImportId} onSourceChange={id => onQueryChange({ sourceImportId: id })} onNavigate={onNavigate} />
    </>}
  </>;
}
