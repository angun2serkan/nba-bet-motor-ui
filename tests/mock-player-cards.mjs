// Synthetic only. This fixture never connects to the database or a source provider.
import { cardMetricLabels } from '../src/playerCards.js';

export function createPlayerCardsFixture({ otherActive = () => null, getAnnualReferences = () => null } = {}) {
  let scenario = 'cards', nextJob = 1, nextPublication = 101;
  const jobs = new Map(), batches = new Map(), states = new Map(), commandKeys = new Map();
  const ok = body => ({ status: 200, body: structuredClone(body) });
  const error = (status, detail) => ({ status, body: { title: 'Player card operation failed', detail } });
  const reference = { publicationId: 4, seasonEndYear: 2026, playerCount: 602, profileVersion: 'season-card-v3', publishedAt: '2026-10-28T10:00:00Z' };
  const options = { today: '2026-10-28', maxDays: 366, seasons: [
    { seasonEndYear: 2027, label: '2026–27', minDate: '2026-10-01', maxDate: '2026-10-28', defaultFromDate: '2026-10-28', referencePublications: [reference] },
    { seasonEndYear: 2026, label: '2025–26', minDate: '2025-10-01', maxDate: '2026-09-30', defaultFromDate: '2025-10-01', referencePublications: [{ ...reference, publicationId: 3, seasonEndYear: 2025, playerCount: 589 }] },
    ...[2025, 2024].map(year => ({ seasonEndYear: year, label: `${year - 1}–${String(year).slice(-2)}`, minDate: `${year - 1}-10-01`, maxDate: `${year}-09-30`, defaultFromDate: `${year - 1}-10-01`, referencePublications: [] })),
    { seasonEndYear: 2023, label: '2022–23', minDate: '2022-10-01', maxDate: '2023-09-30', defaultFromDate: '2022-10-01', referencePublications: [] },
  ] };
  function window(size, player = 1) {
    const metric = value => ({ total: value == null ? null : value * size, perGame: value, validGames: value == null ? 0 : size, missingGames: value == null ? size : 0, weightedTotal: value == null ? null : value * size / 2, weightedPerGame: value, weightSum: size / 2, effectiveGames: size - 1 });
    const ratio = value => ({ value, weightedValue: value, numerator: value == null ? null : 4, denominator: value == null ? null : 10, validGames: size, missingGames: 0 });
    const shot = (value, smoothed) => ({ raw: ratio(value), smoothedValue: smoothed, annualReference: .4, annualOnly: false, missingReason: null, priorAttempts: 20 });
    return { windowSize: size, halfLife: size, gamesObserved: size, gamesPlayed: size - 1, gamesParticipationKnown: size, participation: ratio(.8), starterFrequency: ratio(.6), h2TimeShare: ratio(.48),
      halves: Object.fromEntries(['H1', 'H2'].map((scope, index) => [scope, { scope: index, metrics: Object.fromEntries(Object.keys(cardMetricLabels).map((key, field) => [key, metric(player === 2 ? field === 0 ? 0 : null : key === 'minutesPlayed' ? 14 + index : field + index)])), shooting: { ft: shot(.8, .79), fg2: shot(.5, .49), fg3: shot(.4, .38) }, ratios: {}, issues: [] }])) };
  }
  function publish(job, day) {
    const publicationId = nextPublication++;
    const batch = { publicationId, targetSeasonEndYear: job.targetSeasonEndYear, asOfDateExclusive: day.asOfDateExclusive, annualPublicationId: job.annualPublicationId, playerCount: 31, excludedGameCount: 2, publishedAt: new Date().toISOString(), profileVersion: 'daily-state-v2', isExactHead: true };
    batches.set(publicationId, batch);
    const items = Array.from({ length: 31 }, (_, index) => {
      const playerId = index + 1, stateId = publicationId * 100 + playerId;
      const value = { playerId, targetSeasonEndYear: job.targetSeasonEndYear, asOfDateExclusive: day.asOfDateExclusive, profileVersion: 'daily-state-v2', calculatorVersion: 'player-cards-calculator-v1', status: playerId === 2 ? 'no_played_games' : 'ready', referenceStatus: playerId === 3 ? 'missing' : 'available', referenceSeasonEndYear: job.targetSeasonEndYear - 1, seasonToDate: window(10, playerId), windows: Object.fromEntries([5, 10, 20].map(size => [size, window(size, playerId)])), differences: [{ shortWindow: 5, longWindow: 20, scope: 1, metricKey: 'minutesPlayed', valueKind: 'perGame', shortValue: 17, longValue: 14, difference: 3, relativeDifference: 3 / 14, status: 'available' }], teamStints: [], issues: playerId === 2 ? [{ code: 'incomplete_period_coverage', metricKey: 'pts', gameId: 1 }] : [], daysSinceLastObservation: 1, daysSinceLastParticipation: playerId === 2 ? null : 1 };
      states.set(stateId, { stateId, annualCardId: playerId === 3 ? null : job.annualPublicationId * 1000 + playerId, snapshotId: publicationId + 500, calculatedAt: batch.publishedAt, playerName: `Deneme Oyuncusu ${playerId}`, value, annualReference: playerId === 3 ? null : { summary: window(65, playerId) } });
      return { playerId, name: `Deneme Oyuncusu ${playerId}`, dailyStateId: stateId, annualCardId: playerId === 3 ? null : job.annualPublicationId * 1000 + playerId, status: value.status, referenceStatus: value.referenceStatus, gamesObserved: value.seasonToDate.gamesObserved, gamesPlayed: value.seasonToDate.gamesPlayed, issueCount: value.issues.length };
    });
    batch.items = items;
    Object.assign(day, { status: 'succeeded', publicationId, snapshotId: publicationId + 500, runId: job.jobId * 100, playerCount: 31, gameCount: 50, excludedGameCount: 2, succeededPlayers: 31, failedPlayers: 0 });
  }
  function update(job) {
    if (job.status !== 'running' || scenario === 'cards-hold' || Date.now() - job._started < 2000) return;
    job.days.forEach((day, index) => {
      if (day.status === 'succeeded') return;
      if (scenario === 'cards-partial' && !job.parentJobId && index === job.days.length - 1) Object.assign(day, { status: 'failed', failedPlayers: 1, errorCode: 'same_date_recency', message: 'Bir oyuncunun aynı gün birden fazla maç kaydı var; sıra belirsiz. Gün yayımlanmadı.' });
      else publish(job, day);
    });
    job.failedDays = job.days.filter(day => day.status === 'failed').length;
    job.succeededDays = job.days.filter(day => day.status === 'succeeded').length;
    job.status = job.failedDays ? 'partial' : 'succeeded'; job.canCancel = false; job.canRetry = !!job.failedDays; job.completedAt = new Date().toISOString();
  }
  function create(body, parent = null) {
    const key = `${parent?.jobId || 'start'}:${body.idempotencyKey}`;
    if (commandKeys.has(key)) return { status: 202, body: structuredClone(jobs.get(commandKeys.get(key))) };
    const active = [...jobs.values()].find(job => job.status === 'running');
    if (active || otherActive()) return error(409, 'Başka bir oyuncu kartı üretimi sürüyor. Önce o işi tamamlayın veya durdurun.');
    let days = [];
    if (parent) days = parent.days.map(day => day.status === 'succeeded' ? { ...day } : { asOfDateExclusive: day.asOfDateExclusive, status: 'pending', succeededPlayers: 0, failedPlayers: 0 });
    else for (let next = body.fromDate; next <= body.toDate && days.length < 366;) {
      days.push({ asOfDateExclusive: next, status: 'pending', succeededPlayers: 0, failedPlayers: 0 });
      const nextDate = new Date(`${next}T12:00:00Z`); nextDate.setUTCDate(nextDate.getUTCDate() + 1); next = nextDate.toISOString().slice(0, 10);
    }
    const job = { ...body, jobId: nextJob++, parentJobId: parent?.jobId ?? null, status: 'running', createdAt: new Date().toISOString(), startedAt: new Date().toISOString(), completedAt: null, totalDays: days.length, succeededDays: days.filter(day => day.status === 'succeeded').length, failedDays: 0, canCancel: true, canRetry: false, days, _started: Date.now() };
    jobs.set(job.jobId, job); commandKeys.set(key, job.jobId); return { status: 202, body: structuredClone(job) };
  }
  return {
    active: () => [...jobs.values()].find(job => ['queued', 'running', 'cancel_requested'].includes(job.status)) || null,
    reset(control = {}) { if (!control.scenario || !/^(cards|annual)/.test(control.scenario)) return; scenario = control.scenario; jobs.clear(); batches.clear(); states.clear(); commandKeys.clear(); nextJob = 1; nextPublication = 101; },
    handle(method, url, body = null) {
      if (!url.pathname.startsWith('/api/player-cards/')) return null;
      if (url.pathname.endsWith('/daily-options')) { const references = getAnnualReferences(); return ok(references == null ? options : { ...options, seasons: options.seasons.map(row => ({ ...row, referencePublications: references.filter(reference => reference.seasonEndYear === row.seasonEndYear - 1) })) }); }
      if (url.pathname.endsWith('/daily-jobs/preview')) {
        const query = Object.fromEntries(url.searchParams), canStart = scenario !== 'cards-source-missing';
        return ok({ ...query, targetSeasonEndYear: Number(query.targetSeasonEndYear), annualPublicationId: Number(query.annualPublicationId), dayCount: Math.round((Date.parse(query.toDate) - Date.parse(query.fromDate)) / 86400000) + 1, status: canStart ? 'ready' : 'waiting_source', canStart, gameCount: 50, playerCount: 31, excludedGameCount: 2, message: canStart ? 'Kaynak kapsamı doğrulandı; üretim başlatılabilir.' : 'Seçilen gün için kaynak takvimi eksik.', warnings: ['Önizleme sayaçları aralıktaki son kesim gününe aittir.'] });
      }
      if (url.pathname.endsWith('/daily-jobs')) {
        if (method === 'POST') return create(body);
        for (const job of jobs.values()) update(job);
        return ok([...jobs.values()].reverse());
      }
      const jobMatch = url.pathname.match(/\/daily-jobs\/(\d+)(?:\/(cancel|retry))?$/);
      if (jobMatch) {
        const job = jobs.get(Number(jobMatch[1])); if (!job) return error(404, 'Çalışma bulunamadı.');
        update(job);
        if (method === 'POST' && jobMatch[2] === 'cancel') {
          job.status = 'cancelled'; job.canCancel = false; job.canRetry = true; job.completedAt = new Date().toISOString();
          job.days.forEach(day => { if (day.status === 'pending') day.status = 'cancelled'; }); job.failedDays = job.days.filter(day => day.status !== 'succeeded').length;
        }
        if (method === 'POST' && jobMatch[2] === 'retry') return create({ ...job, idempotencyKey: body.idempotencyKey }, job);
        return ok(job);
      }
      if (url.pathname.endsWith('/daily-batches')) return ok([...batches.values()].filter(row => row.targetSeasonEndYear === Number(url.searchParams.get('targetSeasonEndYear')) && (!url.searchParams.get('asOfDateExclusive') || row.asOfDateExclusive === url.searchParams.get('asOfDateExclusive'))).reverse().map(({ items, ...row }) => row));
      const playersMatch = url.pathname.match(/\/daily-batches\/(\d+)\/players$/);
      if (playersMatch) {
        const batch = batches.get(Number(playersMatch[1])); if (!batch) return error(404, 'Günlük yayın bulunamadı.');
        const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 25);
        return ok({ ...batch, page, pageSize, total: batch.items.length, items: batch.items.slice((page - 1) * pageSize, page * pageSize) });
      }
      const stateMatch = url.pathname.match(/\/daily-states\/(\d+)$/);
      if (stateMatch) return states.has(Number(stateMatch[1])) ? ok(states.get(Number(stateMatch[1]))) : error(404, 'Günlük oyuncu kaydı bulunamadı.');
      return error(404, 'Bilinmeyen kart endpoint’i.');
    },
  };
}
