import { comparisonVariants } from './h2Comparisons.js';

export const paths = {
  scrapeBoxScores: '/scrape/box-scores', scrapeDepthCharts: '/scrape/depth-charts',
  reviews: '/list/reviews', boxScores: '/list/box-scores', depthCharts: '/list/depth-charts',
  depthChartDetail: '/list/depth-charts/detail',
  teams: '/teams', teamDetail: '/teams/detail', gameDetail: '/games/detail',
  players: '/players', playerDetail: '/players/detail',
  dailyCards: '/player-cards/daily',
  annualCards: '/player-cards/annual',
  historicalCards: '/player-cards/historical',
  annualCardArchive: '/player-cards/archive/annual',
  dailyCardArchive: '/player-cards/archive/daily',
  historicalCardArchive: '/player-cards/archive/historical',
  halftimeOdds: '/halftime',
  h2MinutesModel: '/models/h2-minutes',
  h2Comparisons: '/models/h2-minutes/comparisons',
  h2ModelMethods: '/models/h2-minutes/methods',
  reports: '/reports',
};
const common = { seasonEndYear: '', team: '', page: 1, pageSize: 25 };
const definitions = {
  [paths.teams]: {},
  [paths.halftimeOdds]: { night: '', nbaGameId: null },
  [paths.h2MinutesModel]: { page: 1, pageSize: 25, testDefinitionId: null },
  [paths.h2ModelMethods]: {},
  [paths.h2Comparisons]: { runId: null, step: 'R04', variant: '', seasonEndYear: '', group: 'all', side: 'all', band: 'all' },
  [paths.reports]: { page: 1, pageSize: 25, reportId: null },
  [paths.players]: { seasonEndYear: '', search: '', teamSeasonId: null, page: 1, pageSize: 25 },
  [paths.dailyCards]: { seasonEndYear: '', fromDate: '', toDate: '', asOfDateExclusive: '', annualPublicationId: null, jobId: null, publicationId: null, stateId: null, page: 1, pageSize: 25 },
  [paths.annualCards]: { seasonEndYear: '', jobId: null, publicationId: null, cardId: null, page: 1, pageSize: 25 },
  [paths.annualCardArchive]: { seasonEndYear: '', publicationId: null, cardId: null, publicationPage: 1, publicationPageSize: 25, page: 1, pageSize: 25 },
  [paths.dailyCardArchive]: { seasonEndYear: '', asOfDateExclusive: '', publicationId: null, stateId: null, publicationPage: 1, publicationPageSize: 25, page: 1, pageSize: 25 },
  [paths.historicalCardArchive]: { seasonEndYear: '', datasetId: null, datasetStatus: 'published', datasetPage: 1, datasetPageSize: 25, expectedManifestHash: '',
    asOfDateExclusive: '', dayPage: 1, dayPageSize: 25, playerId: null, playerFilterId: null, playerPage: 1, playerPageSize: 25, cardHalf: 'H1', cardMode: 'perGame' },
  [paths.historicalCards]: { seasonEndYear: '', referencePublicationId: null, fromDate: '', toDate: '', referencePage: 1, page: 1, pageSize: 25,
    jobId: null, jobPage: 1, jobPageSize: 25, jobStatus: '',
    datasetId: null, datasetStatus: '', datasetPage: 1, datasetPageSize: 25, expectedManifestHash: '',
    asOfDateExclusive: '', dayPage: 1, dayPageSize: 25, playerId: null, playerFilterId: null,
    playerPage: 1, playerPageSize: 25, cardHalf: 'H1', cardMode: 'perGame' },
  [paths.playerDetail]: { playerId: null, seasonEndYear: '', teamSeasonId: null, page: 1, pageSize: 10, returnTo: '' },
  [paths.teamDetail]: { franchiseId: null, seasonEndYear: '', page: 1, pageSize: 5, versionId: null },
  [paths.gameDetail]: { gameId: null, scopeNo: 0, sourceImportId: null, franchiseId: null, seasonEndYear: '', page: 1, pageSize: 5, versionId: null, returnTo: '' },
  [paths.scrapeBoxScores]: { runId: null },
  [paths.scrapeDepthCharts]: { runId: null },
  [paths.reviews]: { ...common, fromDate: '', toDate: '', status: '', reviewId: null, tab: '', importId: null, importStatus: '', importPage: 1, importPageSize: 25 },
  [paths.boxScores]: { ...common, fromDate: '', toDate: '', dataStatus: '', reviewStatus: '', provider: '', gameId: null, scopeNo: 0, sourceImportId: null },
  [paths.depthCharts]: { ...common, state: '', depthReviewState: '' },
  [paths.depthChartDetail]: { ...common, state: '', depthReviewState: '', teamSeasonId: null, versionId: null },
};
const statuses = { status: ['pending', 'draft', 'approved'], dataStatus: ['available', 'partial', 'missing'], reviewStatus: ['none', 'pending', 'draft', 'approved'], state: ['saved', 'missing', 'failed'], provider: ['basketball_reference', 'nba'], tab: ['source-imports'], importStatus: ['pending_identity', 'conflict', 'published', 'matched'],
  jobStatus: ['queued', 'capturing', 'running', 'cancel_requested', 'prepared', 'succeeded', 'failed', 'partial', 'interrupted', 'cancelled'],
  datasetStatus: ['building', 'published', 'failed', 'deleting'], depthReviewState: ['pending', 'needs_changes', 'reviewed'], cardHalf: ['H1', 'H2'], cardMode: ['total', 'perGame', 'weightedPerGame'] };
function positive(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(value);
  return /^\d+$/.test(String(value)) && Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= max ? parsed : fallback;
}
export function normalizeQuery(path, values = {}, depth = 0) {
  const defaults = definitions[path] || definitions[paths.scrapeBoxScores];
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
    const value = values[key];
    if (value == null || value === '') return [key, fallback];
    if (['page', 'importPage', 'referencePage', 'jobPage', 'datasetPage', 'dayPage', 'playerPage', 'publicationPage'].includes(key)) return [key, positive(value, 1, 100000)];
    if (['pageSize', 'importPageSize', 'jobPageSize', 'datasetPageSize', 'dayPageSize', 'playerPageSize', 'publicationPageSize'].includes(key)) {
      const sizes = path === paths.playerDetail ? [10, 25, 50] : [paths.teamDetail, paths.gameDetail].includes(path) ? [5, 10, 25] : [25, 50, 100];
      return [key, sizes.includes(Number(value)) ? Number(value) : fallback];
    }
    if (path === paths.h2Comparisons && key === 'seasonEndYear') return [key, [2023,2024,2025,2026].includes(Number(value)) ? String(Number(value)) : fallback];
    if (key === 'seasonEndYear') return [key, positive(value, '', [paths.historicalCards, paths.historicalCardArchive].includes(path) ? 9998 : 9999) >= 1947 ? String(Number(value)) : ''];
    if (path === paths.h2Comparisons) {
      if (key === 'step') return [key, Object.hasOwn(comparisonVariants,value) ? value : fallback];
      if (key === 'variant') {
        const step = Object.hasOwn(comparisonVariants,values.step) ? values.step : 'R04';
        return [key, comparisonVariants[step].includes(value) ? value : fallback];
      }
      if (key === 'group') return [key, ['all','starter','bench_played','bench_zero','unknown'].includes(value) ? value : fallback];
      if (key === 'side') return [key, ['all','leading','trailing','tied','unknown'].includes(value) ? value : fallback];
      if (key === 'band') return [key, ['all','0','1-5','6-10','11-15','16-20','21+','unknown'].includes(value) ? value : fallback];
    }
    if (key === 'scopeNo') return [key, Number(value) === 0 ? 0 : positive(value, 0, 99)];
    if (key === 'expectedManifestHash') return [key, /^[a-f0-9]{64}$/.test(value) ? value : ''];
    if (key === 'nbaGameId') return [key, typeof value === 'string' && /^\d{10}$/.test(value) ? value : null];
    if (path === paths.h2MinutesModel && key === 'testDefinitionId' || path === paths.reports && key === 'reportId' || path === paths.h2Comparisons && key === 'runId')
      return [key, typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) ? value.toLowerCase() : null];
    if (key.endsWith('Id')) return [key, positive(value, null)];
    if (key === 'returnTo') return [key, depth < 3 ? normalizeReturnTo(value, depth + 1) : ''];
    if (key === 'search') return [key, String(value).trim().slice(0, 100)];
    if (key === 'team') return [key, String(value).trim().slice(0, 100)];
    if (key.endsWith('Date') || key === 'asOfDateExclusive' || key === 'night') {
      const parsed = new Date(`${value}T12:00:00Z`);
      return [key, /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : ''];
    }
    return [key, statuses[key]?.includes(value) ? value : fallback];
  }));
}
export function parseRoute(hash = '') {
  const [requested, search = ''] = hash.replace(/^#/, '').split('?');
  let path = requested === '/player-cards' ? paths.annualCards : Object.hasOwn(definitions, requested) ? requested : paths.scrapeBoxScores;
  const values = Object.fromEntries(new URLSearchParams(search));
  // Preserve old bookmarked detail links and their complete list return context.
  if (path === paths.depthCharts && positive(values.teamSeasonId, null) != null) path = paths.depthChartDetail;
  return { path, query: normalizeQuery(path, values) };
}
export function routeHref(path, values = {}, depth = 0) {
  const validPath = Object.hasOwn(definitions, path) ? path : paths.scrapeBoxScores;
  const query = normalizeQuery(validPath, values, depth);
  const search = new URLSearchParams(Object.entries(query).filter(([key, value]) => value !== definitions[validPath][key]));
  return `#${validPath}${search.size ? `?${search}` : ''}`;
}

// Return links are canonical local routes. Nested context is bounded to prevent cycles.
export function normalizeReturnTo(value, depth = 0) {
  if (typeof value !== 'string' || value.length > 6000 || !value.startsWith('#/')) return '';
  const [path, search = ''] = value.slice(1).split('?');
  if (![paths.players, paths.playerDetail, paths.teams, paths.teamDetail, paths.gameDetail, paths.boxScores, paths.depthChartDetail].includes(path)) return '';
  return routeHref(path, Object.fromEntries(new URLSearchParams(search)), depth);
}

export function detailReturnRoute(query) {
  if (query.returnTo) return parseRoute(query.returnTo);
  return { path: query.franchiseId ? paths.teamDetail : paths.boxScores, query };
}
