import { confirmedReviewChecks, isApplicableReviewIssue } from './reviews.js';

export function createReviewEditorState(value, previous = {}) {
  const detail = { ...value, issues: value.issues.filter(isApplicableReviewIssue) };
  return {
    version: detail.summary.version, detail, working: value.draft,
    checks: confirmedReviewChecks(value.checklist || []), reason: value.reason, reviewer: value.reviewer,
    scopeNo: value.draft.gameScopes.some(item => item.scopeNo === previous.scopeNo) ? previous.scopeNo : 0,
    playerName: previous.playerName || '', expandedTeams: previous.expandedTeams || {},
  };
}

const checksKey = checks => JSON.stringify(checks.map(({ key, evidence }) => [key, evidence]).sort(([left], [right]) => left.localeCompare(right)));
export function isReviewDraftDirty(editor) {
  if (!editor?.detail || !editor.working) return false;
  return JSON.stringify(editor.working) !== JSON.stringify(editor.detail.draft)
    || checksKey(editor.checks) !== checksKey(confirmedReviewChecks(editor.detail.checklist || []))
    || editor.reason !== editor.detail.reason || editor.reviewer !== editor.detail.reviewer;
}

export function reconcileReviewEditor(cached, server) {
  const changed = cached && (cached.detail.summary.version !== server.summary.version
    || cached.detail.summary.status !== server.summary.status || cached.detail.summary.isCurrent !== server.summary.isCurrent
    || cached.detail.sourceSnapshotId !== server.sourceSnapshotId);
  if (cached && isReviewDraftDirty(cached)) return { editor: cached, stale: changed ? server : null };
  return { editor: createReviewEditorState(server, cached), stale: null };
}
