import test from 'node:test';
import assert from 'node:assert/strict';
import { createReviewEditorState, isReviewDraftDirty, reconcileReviewEditor } from '../src/reviewDraftCache.js';

const source = (version = 1) => ({ summary: { reviewId: 7, version, status: 'draft', isCurrent: true },
  sourceSnapshotId: 11, issues: [], draft: { gameScopes: [{ scopeNo: 0 }, { scopeNo: 1 }], teamBoxScores: [{ pts: 9 }] },
  reason: 'Saved reason', reviewer: 'Reviewer', checklist: [{ key: 'checked', checked: true, evidence: 'v1' }] });

test('saved drafts and presentation changes do not create an unsaved warning', () => {
  const editor = createReviewEditorState(source());
  assert.equal(isReviewDraftDirty(editor), false);
  assert.equal(isReviewDraftDirty({ ...editor, scopeNo: 1, playerName: 'Player', expandedTeams: { 1: false } }), false);
  assert.equal(isReviewDraftDirty({ ...editor, reason: 'Unsaved reason' }), true);
  assert.equal(isReviewDraftDirty({ ...editor, checks: [] }), true);
  assert.equal(isReviewDraftDirty({ ...editor, working: { ...editor.working, teamBoxScores: [{ pts: 10 }] } }), true);
});

test('restoring the same version retains unsaved cells and review presentation', () => {
  const editor = { ...createReviewEditorState(source()), reason: 'Unsaved', scopeNo: 1, playerName: 'Player', expandedTeams: { 1: false } };
  const restored = reconcileReviewEditor(editor, source());
  assert.equal(restored.editor, editor);
  assert.equal(restored.stale, null);
  assert.equal(restored.editor.scopeNo, 1);
});

test('a changed server version cannot silently replace an unsaved draft', () => {
  const cached = { ...createReviewEditorState(source()), reason: 'Unsaved' };
  const newer = source(2);
  const restored = reconcileReviewEditor(cached, newer);
  assert.equal(restored.editor, cached);
  assert.equal(restored.stale, newer);
  assert.equal(restored.editor.reason, 'Unsaved');
  assert.equal(reconcileReviewEditor(cached, { ...source(), sourceSnapshotId: 12 }).stale.sourceSnapshotId, 12);
});

test('clean caches refresh from the server and keep only valid presentation state', () => {
  const cached = { ...createReviewEditorState(source()), scopeNo: 1, playerName: 'Player' };
  const newer = { ...source(2), reason: 'Updated saved reason', draft: { gameScopes: [{ scopeNo: 0 }], teamBoxScores: [] } };
  const restored = reconcileReviewEditor(cached, newer);
  assert.equal(restored.stale, null);
  assert.equal(restored.editor.version, 2);
  assert.equal(restored.editor.scopeNo, 0);
  assert.equal(restored.editor.playerName, 'Player');
  assert.equal(isReviewDraftDirty(restored.editor), false);
});
