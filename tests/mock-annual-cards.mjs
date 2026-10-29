// Synthetic UI fixture. No source HTTP requests, database connections or production jobs.
import { cardMetricLabels, dailyJobActive } from '../src/playerCards.js';

export function createAnnualCardsFixture({ otherActive = () => null } = {}) {
  let scenario = 'annual', nextJob = 1, nextPublication = 101;
  const jobs = new Map(), batches = new Map(), cards = new Map(), keys = new Map();
  const ok = body => ({ status: 200, body: structuredClone(body) });
  const error = (status, detail) => ({ status, body: { title: 'Annual player card operation failed', detail } });
  function summary(playerId) {
    const observed = playerId === 3 ? 0 : playerId === 2 ? 1 : 65;
    const base = { minutesPlayed: 15, pts: 11, fgm: 4, fga: 8, fg2m: 3, fg2a: 5, fg3m: 1, fg3a: 3, ftm: 2, fta: 3, orb: 1, drb: 2, trb: 3, ast: 4, stl: 1, blk: 0, tov: 1, pf: 1, rosterMinutesPlayed: 15 };
    const ratio = value => ({ value, weightedValue: value, numerator: value == null ? null : value * observed, denominator: observed || null, validGames: observed, missingGames: 0 });
    const halves = Object.fromEntries(['H1', 'H2'].map((scope, index) => {
      const stats = Object.fromEntries(Object.keys(cardMetricLabels).map(key => [key, !observed ? null : playerId === 2 ? 0 : key === 'minutesPlayed' || key === 'rosterMinutesPlayed' ? base[key] + index : base[key]]));
      const metrics = Object.fromEntries(Object.entries(stats).map(([key, value]) => [key, { total: value == null ? null : value * observed, perGame: value, validGames: observed, missingGames: 0, weightedTotal: value == null ? null : value * observed, weightedPerGame: value, weightSum: observed, effectiveGames: observed || null }]));
      const shot = (made, attempted) => ({ raw: { ...ratio(stats[attempted] ? stats[made] / stats[attempted] : null), numerator: stats[made] == null ? null : stats[made] * observed, denominator: stats[attempted] == null ? null : stats[attempted] * observed }, smoothedValue: null, annualReference: null, annualOnly: false, missingReason: null, priorAttempts: 0 });
      return [scope, { scope: index, metrics, shooting: { ft: shot('ftm', 'fta'), fg2: shot('fg2m', 'fg2a'), fg3: shot('fg3m', 'fg3a') }, ratios: { courtTimeShare: ratio(stats.minutesPlayed == null ? null : stats.minutesPlayed / 24), fg2AttemptShare: ratio(stats.fga ? stats.fg2a / stats.fga : null), fg3AttemptShare: ratio(stats.fga ? stats.fg3a / stats.fga : null), astTov: ratio(stats.tov ? stats.ast / stats.tov : null) }, issues: [] }];
    }));
    return { windowSize: null, halfLife: null, gamesObserved: observed, gamesPlayed: observed, gamesParticipationKnown: observed, participation: ratio(observed ? 1 : null), starterFrequency: ratio(observed ? .6 : null), h2TimeShare: ratio(observed ? .5 : null), halves };
  }
  function publish(year, publicationId) {
    const batch = { publicationId, seasonEndYear: year, playerCount: 31, excludedGameCount: 2, profileVersion: 'season-card-v3', publishedAt: new Date().toISOString(), isExactHead: true };
    for (const prior of batches.values()) if (prior.seasonEndYear === year) prior.isExactHead = false;
    batch.items = Array.from({ length: 31 }, (_, index) => {
      const playerId = index + 1, cardId = publicationId * 1000 + playerId, observed = summary(playerId);
      const issues = playerId === 3 ? [{ code: 'pending_review_game_excluded', gameId: 9 }] : [];
      const value = { playerId, seasonEndYear: year, profileVersion: 'season-card-v3', calculatorVersion: 'player-cards-calculator-v1', isSeasonClosed: true, status: playerId === 3 ? 'no_usable_history' : 'ready', summary: observed, teamStints: [], issues, coverage: { reviewPolicy: 'exclude_pending_reviews_v1', seasonGameCount: 1230, includedSeasonGameCount: 1228, excludedSeasonGameCount: 2, includedPlayerGames: observed.gamesObserved, excludedPlayerGames: playerId === 3 ? 2 : 0, excludedPlayerGameIds: playerId === 3 ? [9, 10] : [], status: 'ready' } };
      cards.set(cardId, { cardId, snapshotId: publicationId + 500, calculatedAt: batch.publishedAt, playerName: `Sezon Oyuncusu ${playerId}`, value });
      return { playerId, name: `Sezon Oyuncusu ${playerId}`, annualCardId: cardId, status: value.status, gamesObserved: observed.gamesObserved, gamesPlayed: observed.gamesPlayed, issueCount: issues.length };
    });
    batches.set(publicationId, batch); return batch;
  }
  function resetState() { jobs.clear(); batches.clear(); cards.clear(); keys.clear(); nextJob = 1; nextPublication = 101; publish(2026, 4); }
  resetState();
  function options() {
    return { currentSeasonEndYear: 2027, seasons: [2027, 2026, 2025, 2024, 2023].map(year => {
      const latest = [...batches.values()].filter(row => row.seasonEndYear === year && row.isExactHead)[0];
      return { seasonEndYear: year, label: `${year - 1}–${String(year).slice(-2)}`, isPastSeason: year < 2027, latestPublicationId: latest?.publicationId || null, publishedCardCount: latest?.playerCount || 0 };
    }) };
  }
  function update(job) {
    if (job.status !== 'running' || scenario === 'annual-hold' || Date.now() - job._started < 2000) return;
    job.completedAt = new Date().toISOString(); job.canCancel = false;
    if (scenario === 'annual-partial' && !job.parentJobId) {
      Object.assign(job, { status: 'partial', succeededPlayers: 30, failedPlayers: 1, canRetry: true, errorCode: 'synthetic_player_failure', message: 'Bir oyuncunun hesabı tamamlanamadı. Önceki yayın korundu; hazır girdilerle yeniden deneyebilirsiniz.' });
    } else {
      const batch = publish(job.seasonEndYear, nextPublication++);
      Object.assign(job, { status: 'succeeded', publicationId: batch.publicationId, succeededPlayers: 31, failedPlayers: 0, canRetry: false, message: 'Sabit kartlar tam oyuncu kümesiyle yayımlandı.' });
    }
  }
  function create(body, parent = null) {
    const key = `${parent?.jobId || 'start'}:${body.idempotencyKey}`;
    if (keys.has(key)) return { status: 202, body: structuredClone(jobs.get(keys.get(key))) };
    const selected = options().seasons.find(row => row.seasonEndYear === Number(body.seasonEndYear));
    if (!selected?.isPastSeason) return error(400, 'Sabit kartlar yalnız tamamlanmış geçmiş sezonlar için hazırlanabilir.');
    if ([...jobs.values()].some(dailyJobActive) || otherActive()) return error(409, 'Başka bir oyuncu kartı üretimi sürüyor. Önce o işi tamamlayın veya durdurun.');
    const job = { jobId: nextJob++, seasonEndYear: Number(body.seasonEndYear), parentJobId: parent?.jobId ?? null, status: scenario === 'annual-capturing' ? 'capturing' : 'running', readinessStatus: 'ready', snapshotId: parent?.snapshotId || nextJob + 500, runId: nextJob + 100, publicationId: null, gameCount: 1230, playerCount: 31, excludedGameCount: 2, succeededPlayers: parent?.succeededPlayers || 0, failedPlayers: 0, createdAt: new Date().toISOString(), startedAt: new Date().toISOString(), completedAt: null, errorCode: null, message: 'Oyuncu hesapları işleniyor.', canCancel: true, canRetry: false, _started: Date.now() };
    jobs.set(job.jobId, job); keys.set(key, job.jobId); return { status: 202, body: structuredClone(job) };
  }
  return {
    references: () => [...batches.values()].reverse().map(row => ({ publicationId: row.publicationId, seasonEndYear: row.seasonEndYear, playerCount: row.playerCount, profileVersion: row.profileVersion, publishedAt: row.publishedAt })),
    active: () => [...jobs.values()].find(dailyJobActive) || null,
    reset(control = {}) { if (!control.scenario || !/^(annual|cards)/.test(control.scenario)) return; scenario = control.scenario; resetState(); },
    handle(method, url, body = null) {
      if (!url.pathname.startsWith('/api/player-cards/annual-')) return null;
      if (url.pathname.endsWith('/annual-options')) return ok(options());
      if (url.pathname.endsWith('/annual-jobs/preview')) {
        const year = Number(url.searchParams.get('seasonEndYear')), selected = options().seasons.find(row => row.seasonEndYear === year);
        const canStart = !!selected?.isPastSeason && scenario !== 'annual-source-missing';
        return ok({ seasonEndYear: year, status: canStart ? 'ready' : 'waiting_source', canStart, gameCount: canStart ? 1230 : null, playerCount: canStart ? 31 : null, excludedGameCount: canStart ? 2 : null, postseasonStartsOn: canStart ? `${year}-04-14` : null, existingPublicationId: selected?.latestPublicationId || null, message: canStart ? 'Sezon kapanışı ve kaynak kapsamı doğrulandı.' : 'Sezon kapanışı veya kaynak takvimi hazır değil.', warnings: canStart ? ['İnceleme bekleyen 2 maç hesaplamaya alınmayacak.'] : [] });
      }
      if (url.pathname.endsWith('/annual-jobs')) {
        if (method === 'POST') return create(body);
        for (const job of jobs.values()) update(job);
        return ok([...jobs.values()].reverse());
      }
      const jobMatch = url.pathname.match(/\/annual-jobs\/(\d+)(?:\/(cancel|retry))?$/);
      if (jobMatch) {
        const job = jobs.get(Number(jobMatch[1])); if (!job) return error(404, 'Sabit kart çalışması bulunamadı.'); update(job);
        if (method === 'POST' && jobMatch[2] === 'cancel') Object.assign(job, { status: 'cancelled', canCancel: false, canRetry: true, completedAt: new Date().toISOString(), message: 'Üretim kullanıcı tarafından durduruldu; önceki yayın korundu.' });
        if (method === 'POST' && jobMatch[2] === 'retry') return create({ seasonEndYear: job.seasonEndYear, idempotencyKey: body.idempotencyKey }, job);
        return ok(job);
      }
      if (url.pathname.endsWith('/annual-batches')) return ok([...batches.values()].filter(row => row.seasonEndYear === Number(url.searchParams.get('seasonEndYear'))).reverse().map(({ items, ...batch }) => batch));
      const playersMatch = url.pathname.match(/\/annual-batches\/(\d+)\/players$/);
      if (playersMatch) {
        const batch = batches.get(Number(playersMatch[1])); if (!batch) return error(404, 'Sabit kart yayını bulunamadı.');
        const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 25);
        return ok({ publicationId: batch.publicationId, seasonEndYear: batch.seasonEndYear, page, pageSize, total: batch.items.length, items: batch.items.slice((page - 1) * pageSize, page * pageSize) });
      }
      const cardMatch = url.pathname.match(/\/annual-cards\/(\d+)$/);
      if (cardMatch) return cards.has(Number(cardMatch[1])) ? ok(cards.get(Number(cardMatch[1]))) : error(404, 'Yayımlanmış sabit kart bulunamadı.');
      return error(404, 'Bilinmeyen sabit kart endpoint’i.');
    },
  };
}
