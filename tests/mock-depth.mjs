// Local synthetic API only. This fixture never fetches Basketball Reference or opens a database.
import { createDepthLayoutFixture } from './depth-layout-fixture.mjs';

export function createDepthFixture(respond) {
  let scenario = 'success';
  let current = null;
  let nextId = 100;
  let sourceVersionId = 2;
  let timers = [];
  const histories = new Map();
  const targets = new Map();
  const now = '2026-10-21T10:00:00Z';
  const source = (snapshotId = 10) => ({ snapshotId, url: 'https://www.basketball-reference.com/teams/LAL/2023_depth.html', fetchedAt: now, httpStatus: 200, errorText: null });
  const attempt = (status = 'succeeded', runId = 99) => ({ runId, status, attempts: 1, sourceSnapshotId: 10, resultVersionId: status === 'succeeded' ? 2 : null,
    errorCode: status === 'failed' ? 'source_blocked' : null, errorText: status === 'failed' ? 'Kaynak erişimi engellendi (HTTP 403).' : null, startedAt: now, finishedAt: now });
  const team = (year, index) => ({ teamSeasonId: (year - 2023) * 30 + index + 1, seasonEndYear: year,
    teamName: index === 0 ? 'Los Angeles Lakers' : index === 1 ? 'Boston Celtics' : `Örnek NBA Takımı ${index + 1}`,
    brefCode: index === 0 ? 'LAL' : index === 1 ? 'BOS' : `T${String(index + 1).padStart(2, '0')}`,
    hasChart: year === 2023 && index === 0, currentVersionId: year === 2023 && index === 0 ? sourceVersionId : null,
    playerCount: year === 2023 && index === 0 ? scenario === 'depth-empty' ? 0 : 3 : 0,
    lastSuccessfulFetchedAt: year === 2023 && index === 0 ? now : null,
    lastAttempt: year === 2023 && index === 0 ? attempt(scenario === 'depth-stale' ? 'failed' : 'succeeded') : null });
  const teams = () => Array.from({ length: 5 }, (_, offset) => Array.from({ length: offset === 4 && !current?.seasons.some(row => row.seasonEndYear === 2027 && row.discoveryStatus === 'succeeded') ? 6 : 30 }, (_, index) => team(2023 + offset, index))).flat();
  const version = id => ({ versionId: id, parserVersion: 'depth-chart-v1', contentSha256: String(id).repeat(64), chartKind: 'season_summary', createdAt: id === 1 ? '2026-10-20T10:00:00Z' : now, sourceSnapshotId: id === 1 ? 9 : 10 });
  const entry = (positionCode, sourceOrder, playerId, playerName, winShares = 1.2) => ({ positionCode, sourceOrder, playerId, playerBrefId: `demo${playerId}`, playerName,
    positionRaw: positionCode, minutesPlayed: playerId === 2 ? 0 : 2042, pointsPerGame: playerId === 3 ? null : 14.5, reboundsPerGame: 0, assistsPerGame: 3.2, winShares, sourceStatsRaw: 'Synthetic source statistics' });
  const layout = createDepthLayoutFixture({ getTeam: id => teams().find(row => row.teamSeasonId === id),
    getSourceCards: (id, versionId) => scenario === 'depth-empty' ? [] : [
      entry('PG', 1, 1, 'Deneme Oyuncusu A'), entry('SG', 1, 2, 'Deneme Oyuncusu B'),
      entry('C', 1, 3, versionId === 1 ? 'Önceki Oyuncu' : 'Deneme Oyuncusu C')
    ].map((row, index) => ({ cardId: `${id.toString(16).padStart(8, '0')}-${versionId.toString(16).padStart(4, '0')}-4000-8000-${(index + 1).toString(16).padStart(12, '0')}`,
      playerId: row.playerId, playerName: row.playerName, positionCode: row.positionCode, order: row.sourceOrder })) });
  function makeRun(years, failedDiscovery = false, running = false) {
    const runId = nextId++;
    const seasons = years.map(year => ({ seasonEndYear: year, discoveryStatus: running ? 'pending' : failedDiscovery && year === 2027 ? 'failed' : 'succeeded', discoverySnapshotId: running ? null : 11,
      validatedTeamCount: running || failedDiscovery && year === 2027 ? null : 30, catalogSourceRunId: null, errorCode: failedDiscovery && year === 2027 ? 'catalog_invalid' : null,
      errorText: failedDiscovery && year === 2027 ? 'Tam takım kataloğu doğrulanamadı.' : null, startedAt: now, finishedAt: running ? null : now }));
    const successfulSeasons = seasons.filter(row => row.discoveryStatus === 'succeeded').length;
    const run = { runId, jobType: 'depth_charts', status: running ? 'running' : failedDiscovery ? 'partial' : 'succeeded', parserVersion: 'depth-chart-v1', forceRefresh: false,
      parentRunId: null, startedAt: now, finishedAt: running ? null : now, errorText: null, seasons, sources: [source()],
      progress: { totalSeasons: years.length, discoveredSeasons: successfulSeasons, failedDiscoverySeasons: failedDiscovery ? 1 : 0, currentSeasonEndYear: running ? years[0] : null,
        knownTargets: running ? 0 : successfulSeasons * 30, totalTargets: running ? null : successfulSeasons * 30, savedTargets: running ? 0 : successfulSeasons * 30,
        unchangedTargets: 0, skippedTargets: 0, failedTargets: 0, currentTeamSeasonId: null, stage: running ? 'discovering_teams' : 'finished', canCancel: running, executionState: running ? 'running' : 'finished' } };
    histories.set(runId, run); targets.set(runId, []); current = run;
    if (!running) populateTargets(run);
    return run;
  }
  function populateTargets(run, failed = false) {
    const rows = run.seasons.filter(row => ['succeeded', 'reused'].includes(row.discoveryStatus)).flatMap(row => Array.from({ length: row.validatedTeamCount || 30 }, (_, index) => {
      const item = team(row.seasonEndYear, index);
      const status = failed && index === 1 ? 'failed' : 'succeeded';
      return { team: { ...item, hasChart: status === 'succeeded', currentVersionId: status === 'succeeded' ? 2 : item.currentVersionId }, attempt: attempt(status, run.runId), sourceUrl: `https://www.basketball-reference.com/teams/${item.brefCode}/${item.seasonEndYear}_depth.html` };
    }));
    targets.set(run.runId, rows);
  }
  function advance(phase) {
    if (!current || current.status !== 'running') return;
    if (phase === 'processing') {
      current.seasons.forEach(row => { row.discoveryStatus = 'succeeded'; row.validatedTeamCount = 30; row.finishedAt = now; });
      Object.assign(current.progress, { discoveredSeasons: current.seasons.length, totalTargets: current.seasons.length * 30, knownTargets: current.seasons.length * 30, stage: 'fetching_depth_chart', currentTeamSeasonId: 1 });
      populateTargets(current);
      targets.get(current.runId).forEach(row => { row.attempt.status = 'pending'; });
    } else if (phase === 'finalization_pending') {
      Object.assign(current.progress, { executionState: 'finalization_pending', stage: 'finalizing', canCancel: false });
    } else {
      current.seasons.forEach(row => { row.discoveryStatus = 'succeeded'; row.validatedTeamCount = 30; row.finishedAt = now; });
      const total = current.seasons.length * 30;
      Object.assign(current.progress, { discoveredSeasons: current.seasons.length, totalTargets: total, knownTargets: total, savedTargets: total, canCancel: false, stage: 'finished', executionState: 'finished', currentSeasonEndYear: null, currentTeamSeasonId: null });
      current.status = 'succeeded'; current.finishedAt = now; populateTargets(current);
    }
  }
  return {
    reset(control = {}) {
      if (control.scenario) {
        layout.reset();
        sourceVersionId = 2;
        scenario = control.scenario; timers.forEach(clearTimeout); timers = []; histories.clear(); targets.clear(); current = null; nextId = 100;
        if (scenario === 'depth-discovery') makeRun([2023, 2027], false, true);
        if (scenario === 'depth-partial') makeRun([2023, 2027], true, false);
      }
      if (control.depthPhase) advance(control.depthPhase);
      if (control.depthLayoutSourceVersion) { layout.advanceSource(1, Number(control.depthLayoutSourceVersion)); sourceVersionId = Number(control.depthLayoutSourceVersion); }
    },
    active() { return current?.status === 'running' ? { runId: current.runId, jobType: 'depth_charts', status: current.status, executionState: current.progress.executionState, canCancel: current.progress.canCancel } : null; },
    async handle(request, response, url, body, activeBoxRun) {
      const path = url.pathname;
      if (!path.startsWith('/api/depth-charts')) return false;
      const layoutResult = layout.handle(request.method, url, body ? JSON.parse(body) : null);
      if (layoutResult) { respond(response, layoutResult.status, layoutResult.body); return true; }
      const page = (items, defaultPageSize = 25) => { const pageNo = Number(url.searchParams.get('page')) || 1; const pageSize = Number(url.searchParams.get('pageSize')) || defaultPageSize; respond(response, 200, { items: items.slice((pageNo - 1) * pageSize, pageNo * pageSize), page: pageNo, pageSize, total: items.length }); };
      if (path === '/api/depth-charts/coverage') respond(response, 200, scenario === 'depth-no-seasons' ? [] : Array.from({ length: 5 }, (_, offset) => {
        const year = 2023 + offset; const discovered = year !== 2027 || current?.seasons.some(row => row.seasonEndYear === year && row.discoveryStatus === 'succeeded');
        return { seasonId: offset + 1, seasonEndYear: year, seasonLabel: `${year - 1}-${year}`, boxScoreTeamCount: offset === 4 ? 6 : 30, knownTeamCount: discovered ? 30 : 6,
          catalogStatus: discovered ? 'succeeded' : 'unknown', catalogSnapshotId: discovered ? 11 : null, catalogValidatedAt: discovered ? now : null, expectedTeamCount: discovered ? 30 : null,
          chartCount: offset === 0 ? 1 : 0, lastDiscovery: current?.seasons.find(row => row.seasonEndYear === year) || null };
      }));
      else if (path === '/api/depth-charts') {
        let rows = scenario === 'depth-no-seasons' ? [] : teams();
        const year = url.searchParams.get('seasonEndYear'), search = url.searchParams.get('team')?.toLowerCase(), state = url.searchParams.get('state');
        if (year) rows = rows.filter(row => row.seasonEndYear === Number(year));
        if (search) rows = rows.filter(row => `${row.teamName} ${row.brefCode}`.toLowerCase().includes(search));
        if (state === 'saved') rows = rows.filter(row => row.hasChart);
        if (state === 'missing') rows = rows.filter(row => !row.hasChart);
        if (state === 'failed') rows = rows.filter(row => row.lastAttempt?.status === 'failed');
        page(rows.sort((left, right) => right.seasonEndYear - left.seasonEndYear || left.teamName.localeCompare(right.teamName, 'en') || left.teamSeasonId - right.teamSeasonId));
      } else if (/^\/api\/depth-charts\/teams\/\d+\/versions$/.test(path)) respond(response, 200, Array.from({ length: sourceVersionId }, (_, index) => version(sourceVersionId - index)));
      else if (/^\/api\/depth-charts\/teams\/\d+(\/versions\/\d+)?$/.test(path)) {
        const teamId = Number(path.split('/')[4]); const item = teams().find(row => row.teamSeasonId === teamId);
        if (!item?.hasChart) respond(response, 404, { title: 'Depth chart not found' });
        else {
          const versionId = path.includes('/versions/') ? Number(path.split('/').at(-1)) : sourceVersionId;
          respond(response, 200, { team: item, version: version(versionId), source: { ...source(versionId === 1 ? 9 : 10), fetchedAt: versionId === 1 ? '2026-10-20T10:00:00Z' : now }, lastSuccessfulSource: source(),
            entries: scenario === 'depth-empty' ? [] : [entry('PG', 1, 1, 'Deneme Oyuncusu A'), entry('SG', 1, 2, 'Deneme Oyuncusu B', -0.3), entry('C', 1, 3, versionId === 1 ? 'Önceki Oyuncu' : 'Deneme Oyuncusu C')],
            warnings: scenario === 'depth-empty' ? [] : [{ positionCode: 'C', sourceOrder: 1, field: 'pointsPerGame', rawValue: 'invalid', reason: 'invalid_number' }] });
        }
      } else if (path === '/api/depth-charts/runs' && request.method === 'GET') respond(response, 200, [...histories.values()].reverse());
      else if (path === '/api/depth-charts/runs' && request.method === 'POST') {
        const active = this.active() || activeBoxRun;
        if (active) respond(response, 409, { title: 'Already active', runId: active.runId, jobType: active.jobType || 'box_scores' });
        else {
          const input = JSON.parse(body); const run = makeRun(input.seasonEndYears, false, true); run.forceRefresh = input.forceRefresh;
          if (scenario !== 'depth-hold') { timers.push(setTimeout(() => advance('processing'), 1800)); timers.push(setTimeout(() => advance('finished'), 4000)); }
          respond(response, 202, { runId: run.runId, status: run.status });
        }
      } else if (/\/runs\/\d+\/teams$/.test(path)) {
        let rows = targets.get(Number(path.split('/')[4])) || []; const group = url.searchParams.get('group');
        if (group === 'saved') rows = rows.filter(row => ['succeeded', 'unchanged', 'already_saved'].includes(row.attempt.status));
        if (group === 'unsaved') rows = rows.filter(row => !['succeeded', 'unchanged', 'already_saved'].includes(row.attempt.status));
        page(rows, 50);
      } else if (/\/runs\/\d+\/retry$/.test(path)) {
        const active = this.active() || activeBoxRun;
        if (active) respond(response, 409, { title: 'Already active', runId: active.runId, jobType: active.jobType || 'box_scores' });
        else { const parentId = Number(path.split('/')[4]); const parent = histories.get(parentId); const input = JSON.parse(body); const run = makeRun(input.seasonEndYear ? [input.seasonEndYear] : parent.seasons.map(row => row.seasonEndYear), false, true); run.parentRunId = parentId; respond(response, 202, { runId: run.runId, status: run.status }); }
      } else if (/\/runs\/\d+\/cancel$/.test(path)) {
        timers.forEach(clearTimeout); timers = [];
        current.status = 'failed'; current.errorText = 'Depth chart scrape cancelled.'; current.finishedAt = now;
        Object.assign(current.progress, { canCancel: false, executionState: 'finished', stage: 'finished' });
        current.seasons.forEach(row => { if (['pending', 'processing'].includes(row.discoveryStatus)) row.discoveryStatus = 'cancelled'; });
        respond(response, 202, current);
      } else if (/\/runs\/\d+$/.test(path)) { const run = histories.get(Number(path.split('/')[4])); respond(response, run ? 200 : 404, run || { title: 'Run not found' }); }
      else respond(response, 404, { title: 'Unknown depth fixture route' });
      return true;
    },
  };
}
