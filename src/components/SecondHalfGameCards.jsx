import { useEffect, useId, useRef, useState } from 'react';
import { date, integer, number, season } from '../format.js';
import { dailyStatusLabel, dailyStatusTone } from '../playerCards.js';
import { paths, routeHref } from '../routes.js';
import { gameCardsMatch, maxCardLookupPlayers, parseCardLookupPlayerIds } from '../secondHalfGameCards.js';

const coverageLabels = {
  review_games_excluded: 'İnceleme bekleyen maçlar dışlandı',
  all_observed_games_excluded: 'Gözlenen maçların tamamı dışlandı',
};

function PlayerCardSupport({ player, referencePublicationId }) {
  const missing = player.status === 'missing';
  const referenceHref = player.annualCardId && player.referenceSeasonEndYear && referencePublicationId
    ? routeHref(paths.annualCards, {
      seasonEndYear: String(player.referenceSeasonEndYear), publicationId: referencePublicationId, cardId: player.annualCardId,
    }) : null;
  return <div className="minutes-player-card">
    <p><strong>Oyuncu #{player.playerId}</strong>{' '}
      <span className={`badge ${dailyStatusTone(player.status)}`}>{missing ? 'Günlük kart bulunamadı' : dailyStatusLabel(player.status)}</span></p>
    {missing ? <p className="muted small">Sabit veri setinde bu oyuncunun maç gününe ait kart kaydı yok.</p> : <>
      <p className="muted small">Önceki sezon kartı {referenceHref
        ? <a href={referenceHref} aria-label={`Önceki sezonun sabit kartını aç · #${player.annualCardId}`}>#{player.annualCardId}</a>
        : player.annualCardId ? `#${player.annualCardId}` : '—'} · {dailyStatusLabel(player.referenceStatus)}
        {player.referenceSeasonEndYear && ` · ${season(player.referenceSeasonEndYear)}`}</p>
      <p className="muted small">Oyuncu-gün kaydı #{player.playerDayId} · Bu sezondan dahil edilen {integer(player.includedPlayerGames)} maç
        {coverageLabels[player.coverageStatus] && ` · ${coverageLabels[player.coverageStatus]}`}</p>
    </>}
    {player.windows.length > 0 && <div className="table-scroll"><table aria-label={`Oyuncu ${player.playerId} için sezon içi kart desteği`}>
      <thead><tr><th scope="col">Pencere</th><th scope="col">Gözlem</th><th scope="col">Oynanan</th>
        <th scope="col">Son gözlem</th><th scope="col">Son oynanan</th>
        <th scope="col">H2 sn / kadro gözlemi</th><th scope="col">H2 sn / oynanan maç</th></tr></thead>
      <tbody>{player.windows.map(window => <tr key={window.windowSize}>
        <th scope="row">{window.windowSize === 0 ? 'Sezon başından' : `Son ${window.windowSize} maç`}</th>
        <td>{integer(window.gamesObserved)}</td><td>{integer(window.gamesPlayed)}</td>
        <td>{date(window.latestObservedDate)}</td><td>{date(window.latestPlayedDate)}</td>
        <td>{number(window.h2SecondsPerRosterGame)}</td><td>{number(window.h2SecondsPerPlayedGame)}</td>
      </tr>)}</tbody>
    </table></div>}
  </div>;
}

export default function SecondHalfGameCards({ api, connected, game, report }) {
  const [value, setValue] = useState('');
  const [lookup, setLookup] = useState(null);
  const request = useRef(null);
  const helpId = useId();
  useEffect(() => {
    if (!connected) setLookup(previous => previous?.loading ? null : previous);
    return () => request.current?.abort();
  }, [connected, game.gameId, report.manifestHash]);

  async function search(event) {
    event.preventDefault();
    if (!connected) return;
    request.current?.abort();
    const playerIds = parseCardLookupPlayerIds(value);
    if (!playerIds) {
      setLookup({ error: `En fazla ${maxCardLookupPlayers} pozitif sayısal oyuncu kimliği girin.` });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setLookup({ loading: true });
    try {
      const data = await api.secondHalfMinutesGameCards(game.gameId, playerIds, report.manifestHash, controller.signal);
      if (controller.signal.aborted) return;
      if (!gameCardsMatch(data, game, report, playerIds)) {
        throw new Error('Kart yanıtı seçilen maç, oyuncular veya sabit veri setiyle eşleşmedi.');
      }
      setLookup({ data });
    } catch (failure) {
      if (!controller.signal.aborted) setLookup({ error: failure.message });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  const result = lookup?.data;
  const loading = connected && Boolean(lookup?.loading);
  const excluded = game.reviewExcluded || game.reasonCodes.includes('frozen_review_exclusion');
  return <section className="minutes-card-lookup" aria-label="Maç öncesi oyuncu kartı" aria-busy={loading}>
    <h4>Maç öncesi oyuncu kartı</h4>
    <p className="muted small">Kart kesimi {date(game.gameDate)}. Bu sezondan yalnız bu tarihten önceki maçlar hesaba katılır.</p>
    {excluded ? <p className="muted small">İnceleme nedeniyle dışlanan maçta kart sorgusu kapalı.</p> : <><form className="minutes-card-lookup-form" onSubmit={search}>
      <label className="field">Kanonik oyuncu kimliği (PlayerId)
        <input type="text" autoComplete="off" spellCheck={false} maxLength={180} required
          value={value} placeholder="123, 456" aria-describedby={helpId} onChange={event => {
            request.current?.abort();
            setValue(event.target.value);
            setLookup(null);
          }} />
      </label>
      <button type="submit" className="secondary-button" disabled={!connected || loading}>Kartları getir</button>
    </form>
    <p id={helpId} className="muted small">Birden fazla kimliği virgül veya boşlukla ayırabilirsiniz. En fazla {maxCardLookupPlayers} oyuncu sorgulanabilir.</p>
    {loading && <p className="empty" role="status">Kartlar yükleniyor…</p>}
    {lookup?.error && <p className="notice danger" role="alert">{lookup.error}</p>}
    {result && <div className="minutes-card-results">
      <p className="muted small">Kart seti #{result.datasetId} · {season(result.seasonEndYear - 1)} sabit yayını #{result.referencePublicationId} · Hesap profili {result.profileVersion}</p>
      {result.players.map(player => <PlayerCardSupport key={player.playerId} player={player} referencePublicationId={result.referencePublicationId} />)}
    </div>}</>}
  </section>;
}
