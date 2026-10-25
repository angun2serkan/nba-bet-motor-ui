import { useEffect, useState } from 'react';
import { canRetryScrapeGame, date, integer, scrapeGameLabels } from '../format.js';
import { canRetryNbaRun } from '../sourceImports.js';

export default function RunGames({ api, run, active, retrying, onRetry, onSelectGame, selectedGameId, onOpenReviews }) {
  const [group, setGroup] = useState('saved');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const progress = run.progress;
  const version = `${progress?.importedGames}:${progress?.skippedGames}:${progress?.failedGames}:${progress?.currentGameId}:${run.status}`;

  useEffect(() => { setGroup('saved'); setPage(1); setData(null); }, [run.runId]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setData(null);
    api.runGames(run.runId, group, page, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (page > last) { setPage(last); return; }
      setData(value);
    }).catch(err => { if (err.name !== 'AbortError') setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, run.runId, group, page, version, refresh]);

  const summary = data?.summary;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const retryable = summary && summary.failed + summary.interrupted + summary.pending > 0;
  const untrackedNbaFailure = canRetryNbaRun(run) && summary?.total === 0;
  function changeGroup(value) { setGroup(value); setPage(1); onSelectGame(null); }
  return (
    <section className="panel" aria-labelledby="run-games-title">
      <div className="section-heading"><div><h2 id="run-games-title">Çalışmanın maçları</h2>
        <p className="muted small">#{run.runId} · Maç durumları veritabanında saklanır.</p></div>
        <button className="text-button" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Listeyi yenile</button>
      </div>
      {run.historyInferred && <p className="notice warning">Eski çalışmanın tarih aralığı kaydedilmemişti. Bu liste saklanan takvimlerden oluşturuldu; bazı eski hata nedenleri bulunamıyor.</p>}
      <div className="run-game-controls">
        <fieldset className="radio-options"><legend>Maç listesi</legend>
          <label><input type="radio" name="run-game-group" checked={group === 'saved'} onChange={() => changeGroup('saved')} />
            Kaydedilenler{summary ? ` (${integer(summary.savedTotal)})` : ''}</label>
          <label><input type="radio" name="run-game-group" checked={group === 'unsaved'} onChange={() => changeGroup('unsaved')} />
            Kaydedilemeyenler{summary ? ` (${integer(summary.unsavedTotal)})` : ''}</label>
        </fieldset>
        {group === 'unsaved' && retryable && <button className="secondary-button" onClick={() => onRetry()} disabled={active || retrying}>
          {retrying ? 'Başlatılıyor…' : 'Eksik maçları yeniden dene'}</button>}
      </div>
      {group === 'unsaved' && <p className="muted small">Hatalı, yarıda kalan ve inceleme bekleyen maçlar burada görünür. İnceleme bekleyenler Veri İnceleme sayfasından düzeltilir; otomatik yeniden çekilmez.</p>}
      {summary?.needsReview > 0 && <p className="notice warning">{integer(summary.needsReview)} maç veri incelemesi bekliyor. <button className="small-button" onClick={onOpenReviews}>Veri İnceleme sayfasını aç</button></p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      {data?.items.length ? <>
        <div className="table-scroll"><table className="games-table"><thead><tr><th>Tarih</th><th>Deplasman</th><th>Ev sahibi</th><th>Durum</th><th>Hata / açıklama</th><th></th></tr></thead><tbody>
          {data.items.map(game => <tr key={game.gameKey} className={game.gameId != null && game.gameId === selectedGameId ? 'selected-row' : ''}>
            <td>{date(game.gameDate)}</td><td>{game.awayTeam}</td><td>{game.homeTeam}</td>
            <td><span className={`badge ${game.status === 'failed' ? 'danger' : ['succeeded', 'already_saved'].includes(game.status) ? 'success' : 'neutral'}`}>{scrapeGameLabels[game.status] || game.status}</span></td>
            <td className="game-error">{game.errorText || '—'}{game.sourceUrl && <a href={game.sourceUrl} target="_blank" rel="noreferrer" className="source-link">Kaynak sayfa</a>}</td>
            <td>{group === 'saved' && game.gameId ? <button className="small-button" onClick={() => onSelectGame(game)} aria-label={`${game.awayTeam} ve ${game.homeTeam} maçını göster`}>Göster</button>
              : canRetryScrapeGame(game) && <button className="small-button" onClick={() => onRetry(game.gameKey)} disabled={active || retrying} aria-label={`${game.awayTeam} ve ${game.homeTeam} maçını yeniden dene`}>Yeniden dene</button>}</td>
          </tr>)}
        </tbody></table></div>
        <div className="pagination"><button className="secondary-button" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Önceki</button>
          <span className="muted small">{page} / {totalPages} · {integer(data.total)} maç</span>
          <button className="secondary-button" disabled={loading || page >= totalPages} onClick={() => setPage(value => value + 1)}>Sonraki</button></div>
      </> : <p className="empty" role="status">{loading ? 'Maçlar yükleniyor…' : untrackedNbaFailure ? 'NBA sayfası okunamadığı için maç takip satırı oluşturulamadı. Çalışma hatasını kontrol edip NBA sayfasını yeniden deneyebilirsiniz.' : group === 'saved' ? 'Bu çalışmada henüz kaydedilen maç yok.' : 'Kaydedilemeyen maç yok.'}</p>}
    </section>
  );
}
