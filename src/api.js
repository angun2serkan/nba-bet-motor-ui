import { createReadCache } from './readCache.js';

export class ApiError extends Error {
  constructor(message, status = 0, details = null) {
    super(message); this.name = 'ApiError'; this.status = status;
    this.runId = details?.runId ?? null;
    this.jobType = details?.jobType ?? null;
  }
}

export function createApi(baseUrl = '') {
  const base = baseUrl.replace(/\/+$/, '');
  const depthCoverageCache = createReadCache({ ttlMs: 60000, maxEntries: 1 });
  const depthReviewsCache = createReadCache();
  const cardArchiveOptionsCache = createReadCache({ ttlMs: 30000, maxEntries: 1 });
  const invalidateDepthReviews = teamSeasonId => depthReviewsCache.invalidate(value => !teamSeasonId || value.items.some(row => row.team.teamSeasonId === Number(teamSeasonId)));
  async function depthMutation(path, options, teamSeasonId) {
    try { return await request(path, options); }
    finally { invalidateDepthReviews(teamSeasonId); }
  }
  const trendPath = '/api/models/h2-minutes/trend-analyses';
  const performancePath = '/api/models/h2-minutes/performance-analyses';
  const performanceRun = id => performancePath + '/' + encodeURIComponent(id);
  const foulPath = '/api/models/h2-minutes/foul-analyses';
  const foulRunPath = id => foulPath + '/' + encodeURIComponent(id);
  const deviationPath = '/api/models/h2-minutes/deviation-analyses';
  const deviationRunPath = id => deviationPath + '/' + encodeURIComponent(id);
  const trendRunPath = id => trendPath + '/' + encodeURIComponent(id);
  const trendGamePath = (id, gameId) => trendRunPath(id) + '/games/' + encodeURIComponent(gameId);
  const comparisonsPath = '/api/models/h2-minutes/comparisons';
  const comparisonPath = id => comparisonsPath + '/' + encodeURIComponent(id);
  const comparisonQuery = values => new URLSearchParams(Object.entries(values).filter(([,v]) => v != null && v !== '' && v !== 'all')).toString();
  const allocationsPath = '/api/models/h2-minutes/allocations';
  const ablationsPath = '/api/models/h2-minutes/ablations';
  const allocationPath = id => allocationsPath + '/' + encodeURIComponent(id);
  const rolePath = '/api/models/h2-minutes/role-analyses';
  const roleRunPath = id => rolePath + '/' + encodeURIComponent(id);
  const roleGamePath = (id, gameId) => roleRunPath(id) + '/games/' + encodeURIComponent(gameId);
  const snapshotsPath = '/api/models/h2-minutes/snapshots';
  const snapshotPath = id => `${snapshotsPath}/${encodeURIComponent(id)}`;
  const snapshotGamePath = (id, gameId) => `${snapshotPath(id)}/games/${encodeURIComponent(gameId)}`;
  const halftimeGamePath = nbaGameId => `/api/halftime/games/${encodeURIComponent(nbaGameId)}`;
  const halftimeObservationPath = (nbaGameId, submissionId, expectedRecordedAtUtc) =>
    `${halftimeGamePath(nbaGameId)}/odds/${encodeURIComponent(submissionId)}?${new URLSearchParams({ expectedRecordedAtUtc })}`;
  async function request(path, { signal, body, timeoutMs, ...options } = {}) {
    if (timeoutMs) signal = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
    let response;
    try {
      response = await fetch(`${base}${path}`, {
        ...options, signal,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      if (error.name === 'TimeoutError') throw new ApiError('Sunucunun yanıtı zamanında alınamadı. İsteğin kabulü aynı anahtarla kontrol edilecek.', 408);
      throw new ApiError('Backend’e bağlanılamadı. Backend’in çalıştığını kontrol edip yeniden deneyin.');
    }
    const text = await response.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!response.ok) {
      const messages = {
        400: 'Seçimleri kontrol edin.', 404: 'İstenen kayıt bulunamadı.',
        409: 'Bir işlem zaten çalışıyor veya durumu değişti. Durumu yenileyip tekrar deneyin.',
        503: 'Backend veya veritabanı henüz hazır değil. Biraz sonra tekrar deneyin.',
      };
      const validation = Object.values(data?.errors || {}).flat().join(' ');
      const reviewError = ['Review changed', 'Invalid correction', 'Depth chart layout changed', 'Invalid depth chart layout', 'Source import changed', 'Invalid source import', 'Invalid ESPN depth identities', 'ESPN depth identities changed'].includes(data?.title) || path.startsWith('/api/player-cards/') || path.startsWith('/api/halftime/') || path.startsWith('/api/models/h2-minutes/') || path.startsWith('/api/reports') ? data?.detail : '';
      throw new ApiError(validation || reviewError || messages[response.status] || data?.detail || 'İşlem tamamlanamadı.', response.status, data);
    }
    if (!data && text) throw new ApiError('Backend’den beklenmeyen bir yanıt geldi.');
    return data;
  }
  return {
    playerCardArchiveOptions: signal => cardArchiveOptionsCache.read('options', () => request('/api/player-cards/archive-options', { signal }), signal),
    invalidatePlayerCardArchive: () => cardArchiveOptionsCache.invalidate(),
    annualCardPublications: (filters = {}, signal) => request(`/api/player-cards/annual-publications?${new URLSearchParams(Object.entries({ seasonEndYear: filters.seasonEndYear, page: filters.page ?? 1, pageSize: filters.pageSize ?? 25 }).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    dailyCardPublications: (filters = {}, signal) => request(`/api/player-cards/daily-publications?${new URLSearchParams(Object.entries({ targetSeasonEndYear: filters.targetSeasonEndYear, asOfDateExclusive: filters.asOfDateExclusive, page: filters.page ?? 1, pageSize: filters.pageSize ?? 25 }).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    latestH2Role: signal => request(rolePath + '/latest', { signal }),
    h2Role: (id, signal) => request(roleRunPath(id), { signal }),
    createH2Role: ({ toleranceSeconds, minGames, idempotencyKey }, signal) => request(rolePath,
      { method: 'POST', body: { toleranceSeconds, minGames, idempotencyKey }, signal }),
    cancelH2Role: (id, signal) => request(roleRunPath(id) + '/cancel', { method: 'POST', signal }),
    h2RoleTeams: (id, year, signal) => request(roleRunPath(id) + '/teams?' + new URLSearchParams({ seasonEndYear: year }), { signal }),
    h2RoleGames: (id, { seasonEndYear, teamSeasonId, page, pageSize }, signal) => request(roleRunPath(id) + '/games?' + new URLSearchParams({
      seasonEndYear, ...(teamSeasonId ? { teamSeasonId } : {}), page, pageSize,
    }), { signal }),
    h2RoleGame: (id, gameId, signal) => request(roleGamePath(id, gameId), { signal }),
    h2RolePlayer: (id, gameId, playerId, signal) => request(roleGamePath(id, gameId) + '/players/' + encodeURIComponent(playerId), { signal }),
    latestH2Performance: signal => request(performancePath + '/latest', { signal }),
    h2Performance: (id, signal) => request(performanceRun(id), { signal }),
    createH2Performance: ({ idempotencyKey, cardWindow }, signal) => request(performancePath,
      { method: 'POST', body: { idempotencyKey, cardWindow }, signal }),
    cancelH2Performance: (id, signal) => request(performanceRun(id) + '/cancel', { method: 'POST', signal }),
    h2PerformancePlayers: (id, { seasonEndYear, page, pageSize, search }, signal) =>
      request(performanceRun(id) + '/players?' + new URLSearchParams({ seasonEndYear, page, pageSize, ...(search && { search }) }), { signal }),
    h2PerformancePlayer: (id, year, gameId, playerId, signal) => request(performanceRun(id) + '/seasons/' +
      encodeURIComponent(year) + '/games/' + encodeURIComponent(gameId) + '/players/' + encodeURIComponent(playerId), { signal }),
    latestH2Foul: signal => request(foulPath + '/latest', { signal }),
    h2Foul: (id, signal) => request(foulRunPath(id), { signal }),
    createH2Foul: ({ h1BandMinutes, idempotencyKey }, signal) => request(foulPath,
      { method: 'POST', body: { h1BandMinutes, idempotencyKey }, signal }),
    cancelH2Foul: (id, signal) => request(foulRunPath(id) + '/cancel', { method: 'POST', signal }),
    latestH2Deviation: signal => request(deviationPath + '/latest', { signal }),
    h2Deviation: (id, signal) => request(deviationRunPath(id), { signal }),
    createH2Deviation: ({ historyWindow, minGames, idempotencyKey }, signal) => request(deviationPath,
      { method: 'POST', body: { historyWindow, minGames, idempotencyKey }, signal }),
    cancelH2Deviation: (id, signal) => request(deviationRunPath(id) + '/cancel', { method: 'POST', signal }),
    latestH2Trend: signal => request(trendPath + '/latest', { signal }),
    h2Trend: (id, signal) => request(trendRunPath(id), { signal }),
    createH2Trend: ({ toleranceSeconds, minGames, peerWeight, idempotencyKey }, signal) => request(trendPath,
      { method: 'POST', body: { toleranceSeconds, minGames, peerWeight, idempotencyKey }, signal }),
    cancelH2Trend: (id, signal) => request(trendRunPath(id) + '/cancel', { method: 'POST', signal }),
    h2TrendTeams: (id, year, signal) => request(trendRunPath(id) + '/teams?' + new URLSearchParams({ seasonEndYear: year }), { signal }),
    h2TrendGames: (id, { seasonEndYear, teamSeasonId, page, pageSize }, signal) => request(trendRunPath(id) + '/games?' + new URLSearchParams({
      seasonEndYear, ...(teamSeasonId ? { teamSeasonId } : {}), page, pageSize,
    }), { signal }),
    h2TrendGame: (id, gameId, signal) => request(trendGamePath(id, gameId), { signal }),
    h2TrendPlayer: (id, gameId, playerId, signal) => request(trendGamePath(id, gameId) + '/players/' + encodeURIComponent(playerId), { signal }),
    latestH2Snapshot: signal => request(`${snapshotsPath}/latest`, { signal }),
    h2Snapshot: (id, signal) => request(snapshotPath(id), { signal }),
    createH2Snapshot: ({ scope, gameId, idempotencyKey }, signal) => request(snapshotsPath, { method: 'POST',
      body: { scope, ...(scope === 'single_game' ? { gameId } : {}), idempotencyKey }, signal }),
    cancelH2Snapshot: (id, signal) => request(`${snapshotPath(id)}/cancel`, { method: 'POST', signal }),
    h2SnapshotGames: (id, { seasonEndYear, page, pageSize }, signal) => request(`${snapshotPath(id)}/games?${new URLSearchParams({
      ...(seasonEndYear ? { seasonEndYear } : {}), page, pageSize,
    })}`, { signal }),
    h2SnapshotGame: (id, gameId, signal) => request(snapshotGamePath(id, gameId), { signal }),
    h2SnapshotPlayer: (id, gameId, playerId, signal) => request(`${snapshotGamePath(id, gameId)}/players/${encodeURIComponent(playerId)}`, { signal }),
    h2DataInventory: signal => request('/api/models/h2-minutes/data-inventory', { signal }),
    createH2DataInventory: (body, signal) => request('/api/models/h2-minutes/data-inventory', { method: 'POST', body: { idempotencyKey: body.idempotencyKey }, signal }),
    h2TestOptions: signal => request('/api/models/h2-minutes/options', { signal }),
    h2TestDefinitions: (filters = {}, signal) => request(`/api/models/h2-minutes/test-definitions?${new URLSearchParams({ page: filters.page ?? 1, pageSize: filters.pageSize ?? 25 })}`, { signal }),
    h2TestDefinition: (id, signal) => request(`/api/models/h2-minutes/test-definitions/${encodeURIComponent(id)}`, { signal }),
    createH2TestDefinition: (body, signal) => request('/api/models/h2-minutes/test-definitions', { method: 'POST', body: {
      idempotencyKey: body.idempotencyKey, title: body.title, purpose: body.purpose, model: body.model, cardWindow: body.cardWindow,
    }, signal }),
    h2Comparisons: (page, pageSize, signal, scope) => request(comparisonsPath + '?' + comparisonQuery({ page, pageSize, scope }), { signal }),
    h2Comparison: (id, signal) => request(comparisonPath(id), { signal }),
    startH2Comparison: body => request(comparisonsPath, { method: 'POST', body }),
    resumeH2Comparison: id => request(comparisonPath(id) + '/resume', { method: 'POST' }),
    h2ComparisonSummary: (id, filters, signal) => request(comparisonPath(id) + '/summary?' + comparisonQuery(filters), { signal }),
    h2ComparisonBreakdown: (id, filters, signal) => request(comparisonPath(id) + '/breakdown?' + comparisonQuery(filters), { signal }),
    h2ComparisonPlayers: (id, filters, signal) => request(comparisonPath(id) + '/players?' + comparisonQuery(filters), { signal }),
    h2Allocations: (page, pageSize, signal) => request(allocationsPath + '?' + new URLSearchParams({ page, pageSize }), { signal }),
    h2Ablations: (page, pageSize, signal) => request(ablationsPath + '?' + new URLSearchParams({ page, pageSize }), { signal }),
    h2AblationProgress: signal => request(ablationsPath + '/progress', { signal }),
    h2AblationSlice: (id, filters, signal) => request(ablationsPath + '/' + encodeURIComponent(id) + '/slice?' + new URLSearchParams(filters), { signal }),
    h2AllocationSlice: (id, filters, signal) => request(allocationPath(id) + '/slice?' + new URLSearchParams(filters), { signal }),
    h2AllocationPlayers: (id, filters, signal) => request(allocationPath(id) + '/players?' + comparisonQuery(filters), { signal }),
    h2AllocationCsvUrl: (id, filters) => base + allocationPath(id) + '/players.csv?' + comparisonQuery(filters),
    h2Research: (page, pageSize, signal) => request('/api/models/h2-minutes/research?' + new URLSearchParams({ page, pageSize }), { signal }),
    h2ResearchSlice: (id, filters, signal) => request('/api/models/h2-minutes/research/' + encodeURIComponent(id) + '/slice?' + new URLSearchParams(filters), { signal }),
    modelReports: (filters = {}, signal) => request(`/api/reports?${new URLSearchParams({ page: filters.page ?? 1, pageSize: filters.pageSize ?? 25 })}`, { signal }),
    modelReport: (id, signal) => request(`/api/reports/${encodeURIComponent(id)}`, { signal }),
    halftimeGames: (night, signal) => request(`/api/halftime/games?${new URLSearchParams({ night })}`, { signal }),
    nbaHalftimeObservation: (nbaGameId, signal) => request(`${halftimeGamePath(nbaGameId)}/nba-observation`, { signal }),
    bilyonerHalftimeObservations: (nbaGameId, signal) => request(`${halftimeGamePath(nbaGameId)}/bilyoner-observations`, { signal }),
    bilyonerHalftimeControl: (night, signal) => request(`/api/halftime/bilyoner/control${night ? `?${new URLSearchParams({ night })}` : ''}`, { signal }),
    updateBilyonerHalftimeControl: enabled => request('/api/halftime/bilyoner/control', { method: 'PUT', body: { enabled } }),
    registerHalftimeGame: (nbaGameId, body) => request(halftimeGamePath(nbaGameId), { method: 'PUT', body }),
    updateHalftimeGame: (nbaGameId, body) => request(halftimeGamePath(nbaGameId), { method: 'PATCH', body }),
    deleteHalftimeGame: (nbaGameId, expectedOddsObservationCount) => request(
      `${halftimeGamePath(nbaGameId)}?${new URLSearchParams({ expectedOddsObservationCount })}`, { method: 'DELETE' }),
    halftimeOdds: (nbaGameId, signal) => request(`${halftimeGamePath(nbaGameId)}/odds`, { signal }),
    saveHalftimeOdds: (nbaGameId, body) => request(`${halftimeGamePath(nbaGameId)}/odds`, { method: 'POST', body }),
    updateHalftimeOdds: (nbaGameId, submissionId, expectedRecordedAtUtc, body) => request(
      halftimeObservationPath(nbaGameId, submissionId, expectedRecordedAtUtc), { method: 'PUT', body }),
    deleteHalftimeOdds: (nbaGameId, submissionId, expectedRecordedAtUtc) => request(
      halftimeObservationPath(nbaGameId, submissionId, expectedRecordedAtUtc), { method: 'DELETE' }),
    historicalCardOptions: (filters = {}, signal) => {
      const params = new URLSearchParams(['seasonEndYear', 'page', 'pageSize']
        .filter(key => filters[key] !== '' && filters[key] != null).map(key => [key, filters[key]]));
      return request(`/api/player-cards/historical-options${params.size ? `?${params}` : ''}`, { signal });
    },
    previewHistoricalCards: (filters, signal) => request(`/api/player-cards/historical-jobs/preview?${new URLSearchParams(
      ['seasonEndYear', 'referencePublicationId', 'fromDate', 'toDate'].map(key => [key, filters[key]]))}`, { signal }),
    historicalCardJobs: (filters = {}, signal) => {
      const params = new URLSearchParams(['seasonEndYear', 'datasetId', 'status', 'page', 'pageSize']
        .filter(key => filters[key] !== '' && filters[key] != null).map(key => [key, filters[key]]));
      return request(`/api/player-cards/historical-jobs${params.size ? `?${params}` : ''}`, { signal });
    },
    historicalCardJob: (id, signal) => request(`/api/player-cards/historical-jobs/${encodeURIComponent(id)}`, { signal }),
    previewHistoricalCleanup: (id, signal) => request(`/api/player-cards/historical-jobs/${encodeURIComponent(id)}/cleanup-preview`, { signal }),
    cleanupHistoricalCards: (id, body) => request(`/api/player-cards/historical-jobs/${encodeURIComponent(id)}/cleanup`, { method: 'POST', timeoutMs: 30000, body: {
      idempotencyKey: body.idempotencyKey, expectedFingerprint: body.expectedFingerprint, confirmation: body.confirmation,
    } }),
    historicalCleanupJobs: (filters = {}, signal) => request(`/api/player-cards/historical-cleanups?${new URLSearchParams(
      ['seasonEndYear', 'datasetId', 'status', 'limit'].filter(key => filters[key] !== '' && filters[key] != null).map(key => [key, filters[key]]))}`, { signal, timeoutMs: 15000 }),
    historicalCleanupJob: (id, signal) => request(`/api/player-cards/historical-cleanups/${encodeURIComponent(id)}`, { signal, timeoutMs: 15000 }),
    historicalCleanupByRequestKey: (key, signal) => request(`/api/player-cards/historical-cleanups/by-request-key?${new URLSearchParams({ key })}`, { signal, timeoutMs: 15000 }),
    pauseHistoricalCleanup: id => request(`/api/player-cards/historical-cleanups/${encodeURIComponent(id)}/pause`, { method: 'POST', timeoutMs: 15000 }),
    resumeHistoricalCleanup: id => request(`/api/player-cards/historical-cleanups/${encodeURIComponent(id)}/resume`, { method: 'POST', timeoutMs: 15000 }),
    cancelHistoricalCleanup: id => request(`/api/player-cards/historical-cleanups/${encodeURIComponent(id)}/cancel`, { method: 'POST', timeoutMs: 15000 }),
    startHistoricalCards: body => request('/api/player-cards/historical-jobs', { method: 'POST', body: {
      seasonEndYear: body.seasonEndYear, sourceId: body.sourceId, referencePublicationId: body.referencePublicationId,
      fromDate: body.fromDate, toDate: body.toDate, idempotencyKey: body.idempotencyKey,
    } }),
    refreshHistoricalSource: body => request('/api/player-cards/historical-jobs/refresh-source', { method: 'POST', body: {
      seasonEndYear: body.seasonEndYear, referencePublicationId: body.referencePublicationId, fromDate: body.fromDate,
      toDate: body.toDate, expectedSourceHash: body.expectedSourceHash, idempotencyKey: body.idempotencyKey,
    } }),
    cancelHistoricalCards: id => request(`/api/player-cards/historical-jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    retryHistoricalCards: (id, idempotencyKey) => request(`/api/player-cards/historical-jobs/${encodeURIComponent(id)}/retry`, { method: 'POST', body: { idempotencyKey } }),
    historicalDatasets: (filters = {}, signal) => {
      const params = new URLSearchParams(['seasonEndYear', 'status', 'page', 'pageSize']
        .filter(key => filters[key] !== '' && filters[key] != null).map(key => [key, filters[key]]));
      return request(`/api/player-cards/historical-datasets${params.size ? `?${params}` : ''}`, { signal });
    },
    historicalDataset: (id, signal) => request(`/api/player-cards/historical-datasets/${encodeURIComponent(id)}`, { signal }),
    historicalDatasetDays: (id, filters = {}, signal) => request(`/api/player-cards/historical-datasets/${encodeURIComponent(id)}/days?${new URLSearchParams({
      page: filters.page ?? 1, pageSize: filters.pageSize ?? 25,
    })}`, { signal }),
    historicalDatasetDay: (id, day, signal) => request(`/api/player-cards/historical-datasets/${encodeURIComponent(id)}/days/${encodeURIComponent(day)}`, { signal }),
    historicalDayPlayers: (id, day, filters = {}, signal) => request(`/api/player-cards/historical-datasets/${encodeURIComponent(id)}/days/${encodeURIComponent(day)}/players?${new URLSearchParams({
      page: filters.page ?? 1, pageSize: filters.pageSize ?? 25, ...(filters.playerId ? { playerId: filters.playerId } : {}),
    })}`, { signal }),
    historicalPlayerDay: (id, day, playerId, filters = {}, signal) => {
      const params = new URLSearchParams(filters.expectedManifestHash ? { expectedManifestHash: filters.expectedManifestHash } : {});
      return request(`/api/player-cards/historical-datasets/${encodeURIComponent(id)}/days/${encodeURIComponent(day)}/players/${encodeURIComponent(playerId)}${params.size ? `?${params}` : ''}`, { signal });
    },
    annualCardOptions: signal => request('/api/player-cards/annual-options', { signal }),
    previewAnnualCards: (seasonEndYear, signal) => request(`/api/player-cards/annual-jobs/preview?${new URLSearchParams({ seasonEndYear })}`, { signal }),
    annualCardJobs: signal => request('/api/player-cards/annual-jobs?limit=25', { signal }),
    annualCardJob: (id, signal) => request(`/api/player-cards/annual-jobs/${encodeURIComponent(id)}`, { signal }),
    startAnnualCards: body => request('/api/player-cards/annual-jobs', { method: 'POST', body }),
    cancelAnnualCards: id => request(`/api/player-cards/annual-jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    retryAnnualCards: (id, idempotencyKey) => request(`/api/player-cards/annual-jobs/${encodeURIComponent(id)}/retry`, { method: 'POST', body: { idempotencyKey } }),
    annualCardBatches: (seasonEndYear, signal) => request(`/api/player-cards/annual-batches?${new URLSearchParams({ seasonEndYear, limit: 50 })}`, { signal }),
    annualCardBatchPlayers: (id, page, pageSize, signal) => request(`/api/player-cards/annual-batches/${encodeURIComponent(id)}/players?${new URLSearchParams({ page, pageSize })}`, { signal }),
    annualCard: (id, signal, publicationId) => request(`/api/player-cards/annual-cards/${encodeURIComponent(id)}${publicationId != null ? `?${new URLSearchParams({ publicationId })}` : ''}`, { signal }),
    dailyCardOptions: signal => request('/api/player-cards/daily-options', { signal }),
    previewDailyCards: (filters, signal) => request(`/api/player-cards/daily-jobs/preview?${new URLSearchParams(filters)}`, { signal }),
    dailyCardJobs: signal => request('/api/player-cards/daily-jobs?limit=25', { signal }),
    dailyCardJob: (id, signal) => request(`/api/player-cards/daily-jobs/${encodeURIComponent(id)}`, { signal }),
    startDailyCards: body => request('/api/player-cards/daily-jobs', { method: 'POST', body }),
    cancelDailyCards: id => request(`/api/player-cards/daily-jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    retryDailyCards: (id, idempotencyKey) => request(`/api/player-cards/daily-jobs/${encodeURIComponent(id)}/retry`, { method: 'POST', body: { idempotencyKey } }),
    dailyCardBatches: (filters, signal) => request(`/api/player-cards/daily-batches?${new URLSearchParams(Object.entries({ ...filters, limit: 50 }).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    dailyCardBatchPlayers: (id, page, pageSize, signal) => request(`/api/player-cards/daily-batches/${encodeURIComponent(id)}/players?${new URLSearchParams({ page, pageSize })}`, { signal }),
    dailyCardState: (id, signal, publicationId) => request(`/api/player-cards/daily-states/${encodeURIComponent(id)}${publicationId != null ? `?${new URLSearchParams({ publicationId })}` : ''}`, { signal }),
    players: (filters = {}, signal) => request(`/api/players?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    playerSeason: (playerId, seasonEndYear, filters = {}, signal) => request(`/api/players/${encodeURIComponent(playerId)}/seasons/${encodeURIComponent(seasonEndYear)}?${new URLSearchParams({ page: filters.page ?? 1, pageSize: filters.pageSize ?? 10, ...(filters.teamSeasonId ? { teamSeasonId: filters.teamSeasonId } : {}) })}`, { signal }),
    teams: signal => request('/api/teams', { signal }),
    teamSeason: (franchiseId, seasonEndYear, filters = {}, signal) => request(`/api/teams/${encodeURIComponent(franchiseId)}/seasons/${encodeURIComponent(seasonEndYear)}?${new URLSearchParams({ page: filters.page ?? 1, pageSize: filters.pageSize ?? 5 })}`, { signal }),
    teamSeasonSummary: (franchiseId, seasonEndYear, signal) => request(`/api/teams/${encodeURIComponent(franchiseId)}/seasons/${encodeURIComponent(seasonEndYear)}/summary`, { signal }),
    teamGames: (franchiseId, seasonEndYear, filters = {}, signal) => request(`/api/teams/${encodeURIComponent(franchiseId)}/seasons/${encodeURIComponent(seasonEndYear)}/games?${new URLSearchParams({ page: filters.page ?? 1, pageSize: filters.pageSize ?? 5 })}`, { signal }),
    boxScores: (filters, signal) => request(`/api/box-scores?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    boxScoreFilterOptions: (filters = {}, signal) => request(`/api/box-scores/filter-options?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    reviewFilterOptions: (filters = {}, signal) => request(`/api/data-reviews/filter-options?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    sourceImports: (filters, signal) => request(`/api/source-imports?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    sourceImport: (id, signal) => request(`/api/source-imports/${encodeURIComponent(id)}`, { signal }),
    resolveSourceImport: (id, body) => request(`/api/source-imports/${encodeURIComponent(id)}/resolve`, { method: 'POST', body }),
    gameSources: (id, signal) => request(`/api/games/${encodeURIComponent(id)}/sources`, { signal }),
    async health(signal) {
      try {
        const response = await fetch(`${base}/health/database`, { signal });
        return response.ok && (await response.text()) === 'Healthy';
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        return false;
      }
    },
    reviews: (filters, signal) => request(`/api/data-reviews?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    review: (id, signal) => request(`/api/data-reviews/${encodeURIComponent(id)}`, { signal }),
    saveReview: (id, body) => request(`/api/data-reviews/${encodeURIComponent(id)}/draft`, { method: 'PUT', body }),
    approveReview: (id, body) => request(`/api/data-reviews/${encodeURIComponent(id)}/approve`, { method: 'POST', body }),
    resetReview: (id, version) => request(`/api/data-reviews/${encodeURIComponent(id)}/reset`, { method: 'POST', body: { version } }),
    reopenReview: (id, version) => request(`/api/data-reviews/${encodeURIComponent(id)}/reopen`, { method: 'POST', body: { version } }),
    runs: signal => request('/api/scraping/runs?limit=10', { signal }),
    activeRun: signal => request('/api/scraping/active-run', { signal }),
    depthCoverage: signal => depthCoverageCache.read('coverage', () => request('/api/depth-charts/coverage', { signal }), signal),
    invalidateDepthCoverage: () => { depthCoverageCache.invalidate(); depthReviewsCache.invalidate(); },
    invalidateDepthReviews,
    depthReviews: (seasonEndYear, signal) => depthReviewsCache.read(String(seasonEndYear || ''), () => request(`/api/depth-charts/reviews${seasonEndYear ? `?seasonEndYear=${encodeURIComponent(seasonEndYear)}` : ''}`, { signal }), signal),
    depthReview: async (id, signal) => {
      const value = await request(`/api/depth-charts/teams/${encodeURIComponent(id)}/review`, { signal });
      depthReviewsCache.invalidate(data => data.items.some(row => row.team.teamSeasonId === Number(id)
        && ['reviewId', 'currentSourceVersionId', 'layoutRevisionId', 'status'].some(key => row.review[key] !== value[key])));
      return value;
    },
    saveDepthReview: (id, body, signal) => depthMutation(`/api/depth-charts/teams/${encodeURIComponent(id)}/review`, { method: 'PUT', body, signal }, id),
    depthCharts: (filters, signal) => request(`/api/depth-charts?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null))}`, { signal }),
    depthChart: (id, signal) => request(`/api/depth-charts/teams/${encodeURIComponent(id)}`, { signal }),
    depthVersions: (id, signal) => request(`/api/depth-charts/teams/${encodeURIComponent(id)}/versions`, { signal }),
    depthVersion: (id, versionId, signal) => request(`/api/depth-charts/teams/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}`, { signal }),
    depthLayout: (id, signal) => request(`/api/depth-charts/teams/${encodeURIComponent(id)}/layout`, { signal }),
    saveDepthLayout: (id, body) => depthMutation(`/api/depth-charts/teams/${encodeURIComponent(id)}/layout`, { method: 'PUT', body: {
      expectedRevisionId: body.expectedRevisionId, expectedSourceVersionId: body.expectedSourceVersionId,
      baseSourceVersionId: body.baseSourceVersionId,
      placements: body.placements.map(({ cardId, playerId, positionCode, order }) => ({ cardId, playerId, positionCode, order })),
    } }, id),
    resetDepthLayout: (id, body) => depthMutation(`/api/depth-charts/teams/${encodeURIComponent(id)}/layout/reset`, { method: 'POST', body: {
      expectedRevisionId: body.expectedRevisionId, expectedSourceVersionId: body.expectedSourceVersionId,
    } }, id),
    depthRunSummaries: (filters = {}, signal) => request(`/api/depth-charts/runs/summaries?${new URLSearchParams({ page: filters.page ?? 1, pageSize: filters.pageSize ?? 25 })}`, { signal }),
    depthRunStatus: (id, signal) => request(`/api/depth-charts/runs/${encodeURIComponent(id)}/status`, { signal }),
    depthRuns: signal => request('/api/depth-charts/runs?limit=25', { signal }),
    depthIdentities: (id, signal) => request(`/api/depth-charts/runs/${encodeURIComponent(id)}/identities`, { signal }),
    bindDepthIdentities: (id, teamId, body) => request(`/api/depth-charts/runs/${encodeURIComponent(id)}/teams/${encodeURIComponent(teamId)}/identities`, { method: 'POST', body }),
    depthRun: (id, signal) => request(`/api/depth-charts/runs/${encodeURIComponent(id)}`, { signal }),
    startDepth: body => request('/api/depth-charts/runs', { method: 'POST', body }),
    cancelDepth: id => request(`/api/depth-charts/runs/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    retryDepth: (id, body = {}) => request(`/api/depth-charts/runs/${encodeURIComponent(id)}/retry`, { method: 'POST', body }),
    depthRunTeams: (id, group, page, signal) => request(`/api/depth-charts/runs/${encodeURIComponent(id)}/teams?${new URLSearchParams({ group, page, pageSize: 50 })}`, { signal }),
    run: (id, signal) => request(`/api/scraping/runs/${encodeURIComponent(id)}`, { signal }),
    start: body => request('/api/scraping/runs', { method: 'POST', body }),
    cancel: id => request(`/api/scraping/runs/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    runGames: (id, group, page, signal) => request(`/api/scraping/runs/${encodeURIComponent(id)}/games?${new URLSearchParams({ group, page, pageSize: 50 })}`, { signal }),
    retry: (id, gameKey = null) => request(`/api/scraping/runs/${encodeURIComponent(id)}/retry`, { method: 'POST', body: { gameKey } }),
    games: (filters, signal) => request(`/api/games?${new URLSearchParams({
      seasonEndYear: filters.seasonEndYear,
      ...(filters.fromDate ? { fromDate: filters.fromDate } : {}),
      ...(filters.toDate ? { toDate: filters.toDate } : {}),
    })}`, { signal }),
    game: (id, scopeNo, signal) => request(`/api/games/${encodeURIComponent(id)}?scopeNo=${scopeNo}`, { signal }),
  };
}
