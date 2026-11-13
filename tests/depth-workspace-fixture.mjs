// In-memory browser fixture for chart curation. No database or external source requests.
import { createDepthLayoutFixture } from './depth-layout-fixture.mjs';
export function createDepthWorkspaceFixture() {
  const seasons = [2024, 2023].map(seasonEndYear => ({ seasonEndYear, label: `${seasonEndYear - 1}–${seasonEndYear}` }));
  const names = ['Boston Celtics', 'Chicago Bulls', 'Los Angeles Lakers'];
  const teams = seasons.flatMap(({ seasonEndYear }) => names.map((teamName, index) => ({ teamSeasonId: seasonEndYear * 10 + index + 1, seasonEndYear, teamName, brefCode: ['BOS', 'CHI', 'LAL'][index], provider: 'basketball_reference', hasChart: true, currentVersionId: 2, playerCount: 2, lastSuccessfulFetchedAt: '2026-11-12T12:00:00Z', lastAttempt: null, sourceUrl: `https://example.invalid/${seasonEndYear}/${index}` })));
  const getTeam = id => teams.find(team => team.teamSeasonId === id);
  const cards = id => ['A', 'B'].map((letter, index) => ({ cardId: `${id.toString(16).padStart(8, '0')}-0002-4000-8000-${(index + 1).toString(16).padStart(12, '0')}`, playerId: id * 10 + index, playerName: `Oyuncu ${id} ${letter}`, positionCode: 'PG', order: index + 1 }));
  const layouts = createDepthLayoutFixture({ getTeam, getSourceCards: cards });
  const layout = id => layouts.handle('GET', new URL(`http://fixture.invalid/api/depth-charts/teams/${id}/layout`))?.body;
  const reviews = new Map(), reviewWrites = [], layoutWrites = []; let reviewId = 10;
  const getReview = id => {
    const current = layout(id), last = reviews.get(id), isStale = Boolean(last && (last.currentSourceVersionId !== current.currentSourceVersionId || last.layoutRevisionId !== current.layoutRevisionId));
    return { teamSeasonId: id, currentSourceVersionId: current.currentSourceVersionId, layoutRevisionId: current.layoutRevisionId, reviewId: last?.reviewId || null, status: isStale ? 'pending' : last?.status || 'pending', lastStatus: last?.status || null, isStale, reviewedAt: last?.reviewedAt || null, notes: last?.notes || null, updatedAt: last?.updatedAt || null };
  };
  const recordReview = (id, status, notes = null) => { const value = { ...getReview(id), reviewId: reviewId++, status, lastStatus: status, isStale: false, notes, reviewedAt: status === 'reviewed' ? '2026-11-12T13:00:00Z' : null, updatedAt: '2026-11-12T13:00:00Z' }; reviews.set(id, value); return value; };
  for (const { seasonEndYear } of seasons) { recordReview(seasonEndYear * 10 + 2, 'reviewed'); recordReview(seasonEndYear * 10 + 3, 'needs_changes'); }
  const ok = body => ({ status: 200, body });
  return {
    reviewWrites, layoutWrites, layout, getReview,
    changeReviewElsewhere: id => recordReview(id, 'needs_changes', 'Başka oturumdan kontrol notu'),
    advanceSource: id => layouts.advanceSource(id, layout(id).currentSourceVersionId + 1),
    handle(method, url, body) {
      if (url.pathname === '/api/depth-charts/reviews') {
        const year = Number(url.searchParams.get('seasonEndYear') || 2024);
        const items = teams.filter(team => team.seasonEndYear === year).map(team => ({ team, review: getReview(team.teamSeasonId) }));
        return ok({ seasonEndYear: year, seasons, summary: { total: items.length, withChart: items.length, reviewed: items.filter(item => item.review.status === 'reviewed').length, pending: items.filter(item => item.review.status === 'pending').length, needsChanges: items.filter(item => item.review.status === 'needs_changes').length }, items });
      }
      const reviewMatch = url.pathname.match(/^\/api\/depth-charts\/teams\/(\d+)\/review$/);
      if (reviewMatch) {
        const id = Number(reviewMatch[1]), current = getReview(id);
        if (method === 'GET') return ok(current);
        reviewWrites.push({ id, body });
        if (body.expectedSourceVersionId !== current.currentSourceVersionId || body.expectedRevisionId !== current.layoutRevisionId || body.expectedReviewId !== current.reviewId) return { status: 409, body: { title: 'Depth chart review changed', detail: 'Kontrol kaydı başka oturumda değişti.' } };
        return ok(recordReview(id, body.status, body.notes));
      }
      const layoutResult = layouts.handle(method, url, body);
      if (layoutResult) { if (method !== 'GET') layoutWrites.push({ path: url.pathname, body }); return layoutResult; }
      const versionsMatch = url.pathname.match(/^\/api\/depth-charts\/teams\/(\d+)\/versions$/);
      if (versionsMatch) return ok([{ versionId: 2, provider: 'basketball_reference', createdAt: '2026-11-12T12:00:00Z', fetchedAt: '2026-11-12T12:00:00Z' }]);
      const teamMatch = url.pathname.match(/^\/api\/teams\/(\d+)\/seasons\/(\d+)\/(summary|games)$/);
      if (teamMatch) {
        const id = Number(teamMatch[1]), year = Number(teamMatch[2]), team = getTeam(year * 10 + id);
        if (teamMatch[3] === 'summary') return ok({ team: { ...team, franchiseId: id, name: team.teamName }, selectedSeasonEndYear: year, defaultSeasonEndYear: 2024, availableSeasons: seasons.map(item => ({ ...item, teamSeasonId: item.seasonEndYear * 10 + id, hasDepthChart: true, hasGames: true })) });
        const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 5);
        const games = Array.from({ length: 12 }, (_, index) => ({ gameId: 30000 + index, gameDate: `2023-11-${String(20 - index).padStart(2, '0')}`, opponentName: 'Chicago Bulls', side: 'home', teamScore: 110, opponentScore: 103, result: 'W', overtimeCount: 0 }));
        return ok({ items: games.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: games.length });
      }
      return null;
    },
  };
}
