export const depthReviewLabels = { pending: 'Kontrol edilmedi', needs_changes: 'Düzenleme gerekiyor', reviewed: 'Kontrol edildi' };
export const depthReviewTone = status => status === 'reviewed' ? 'success' : status === 'needs_changes' ? 'warning' : 'neutral';
export function filterDepthReviews(items, query) {
  const search = (query.team || '').toLocaleLowerCase('tr');
  return items.filter(({ team, review }) => (!search || `${team.teamName} ${team.brefCode || ''}`.toLocaleLowerCase('tr').includes(search))
    && (!query.depthReviewState || review.status === query.depthReviewState)
    && (query.state !== 'saved' || team.hasChart) && (query.state !== 'missing' || !team.hasChart)
    && (query.state !== 'failed' || team.lastAttempt && !['succeeded', 'unchanged', 'already_saved', 'pending', 'processing'].includes(team.lastAttempt.status)));
}
export function nextDepthReview(items, teamSeasonId) {
  const index = items.findIndex(row => row.team.teamSeasonId === teamSeasonId);
  const ordered = [...items.slice(index + 1), ...items.slice(0, Math.max(0, index))];
  return ordered.find(row => row.team.hasChart && row.review.status !== 'reviewed')?.team || null;
}
export function depthReviewRequest(editor, review, status, notes) {
  if (!editor?.baseline || !review || review.teamSeasonId !== editor.baseline.team.teamSeasonId
    || review.currentSourceVersionId !== editor.baseline.currentSourceVersionId || review.layoutRevisionId !== editor.baseline.layoutRevisionId)
    throw new Error('Düzen ve kontrol bilgisi eşleşmiyor. Güncel durumu yenileyin.');
  return { expectedSourceVersionId: editor.baseline.currentSourceVersionId, expectedRevisionId: editor.baseline.layoutRevisionId,
    expectedReviewId: review.reviewId, status, notes: notes.trim() || null };
}
