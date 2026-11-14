import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validH2Report } from '../src/h2TestDefinitions.js';
import { validSnapshotGame, validSnapshotReport } from '../src/h2Snapshots.js';

const id = '84c6f762-b4c4-46cb-9e99-c5c8521c56f4', hash = '0'.repeat(64);
const season = { seasonEndYear: 2023, games: 1, excludedGames: 1, playerGames: 28, zeroH1: 4, validTargets: 27, missingTargets: 1,
  historyOnlyGames: 3, historyOnlyPlayerGames: 88, inputHash: hash, targetHash: hash };
const report = { id, title: 'R03', purpose: 'Maçların kapsamı', version: 'h2-snapshot-v1', reportType: 'halftime_snapshot', createdAt: '2026-11-14T12:00:00Z',
  status: 'completed', scope: 'four_seasons', notes: [], inputHash: hash, targetHash: hash, seasons: [2023, 2024, 2025, 2026].map(seasonEndYear => ({ ...season, seasonEndYear })) };

test('Reports accepts only the selected R03 version and consistent, complete season coverage', () => {
  assert.ok(validH2Report(report, id));
  assert.equal(validH2Report(report, 'different-report'), false);
  assert.equal(validSnapshotReport({ ...report, seasons: report.seasons.slice(1) }), false);
  assert.equal(validSnapshotReport({ ...report, targetHash: 'invalid' }), false);
  assert.equal(validSnapshotReport({ ...report, seasons: report.seasons.map(row => ({ ...row, missingTargets: 0 })) }), false);
  const onlyHistory = { ...season, games: 0, playerGames: 0, zeroH1: 0, validTargets: 0, missingTargets: 0 };
  assert.ok(validSnapshotReport({ ...report, scope: 'single_game', seasons: [onlyHistory] }));
});

test('Match browser accepts an excluded match with zero counts and distinguishes a warm-up game', () => {
  const row = { gameId: 4073, seasonEndYear: 2026, status: 'excluded', playerCount: 0, zeroH1Count: 0, validTargetCount: 0 };
  assert.ok(validSnapshotGame(row));
  assert.ok(validSnapshotGame({ ...row, gameId: 1, seasonEndYear: 2023, status: 'history_only' }));
  assert.equal(validSnapshotGame({ ...row, playerCount: null }), false);
  assert.equal(validSnapshotGame({ ...row, seasonEndYear: 2027 }), false);
});
