export const reviewFields = ['pts', 'fgm', 'fga', 'fg3m', 'fg3a', 'ftm', 'fta', 'orb', 'drb', 'trb', 'ast', 'stl', 'blk', 'tov', 'pf'];
export const reviewLabels = { pending: 'İnceleme bekliyor', draft: 'Taslak', approved: 'Onaylandı', superseded: 'Yeni kaynakla değişti' };
export const issueLabels = { line_score: 'Box-score ve line-score farklı', player_points: 'Oyuncu sayı toplamı farklı', period_total: 'Periyot toplamı maç toplamından farklı', shooting: 'Şut sayıları tutarsız', scoring_formula: 'Şutlardan hesaplanan sayı farklı', source_changed: 'Kaynak istatistikleri değişti' };
export const editKey = row => `${row.teamSeasonId}:${row.playerId ?? 'team'}:${row.scopeNo}:${row.field}`;
export function buildEdits(source, working) {
  const edits = [];
  for (const key of ['teamBoxScores', 'playerBoxScores']) for (const row of working[key]) {
    const original = source[key].find(x => x.teamSeasonId === row.teamSeasonId && x.playerId === row.playerId && x.scopeNo === row.scopeNo);
    for (const field of reviewFields) if (original[field] !== row[field]) edits.push({ teamSeasonId: row.teamSeasonId, playerId: row.playerId ?? null, scopeNo: row.scopeNo, field, value: row[field] });
  }
  return edits;
}
// Persist final cell values, including propagated totals, through the existing draft API.
// Never sum all players: official team totals can include unattributed statistics.
export function planReviewRowUpdate(batch, row, field, value) {
  const valid = number => number === null || (Number.isSafeInteger(number) && number >= 0 && number <= 2147483647);
  if (!reviewFields.includes(field) || !valid(value)) throw new Error('Sıfır veya pozitif tam sayı girin.');
  const key = row.playerId == null ? 'teamBoxScores' : 'playerBoxScores';
  const current = batch[key].find(x => x.teamSeasonId === row.teamSeasonId && (x.playerId ?? null) === (row.playerId ?? null) && x.scopeNo === row.scopeNo);
  if (!current) throw new Error('Düzenlenecek istatistik satırı bulunamadı.');
  if ((current[field] ?? null) === value) return { batch, notices: [] };
  const changes = new Map([[current, value]]);
  const notices = [];
  if (current.playerId != null) {
    if (current[field] == null || value == null) {
      notices.push('Önceki veya yeni oyuncu değeri bilinmediği için toplamlar otomatik değişmedi; ilgili toplamları kontrol edin.');
    } else {
      const delta = value - current[field];
      const targets = [[batch.teamBoxScores.find(x => x.teamSeasonId === current.teamSeasonId && x.scopeNo === current.scopeNo), 'İlgili dönem takım toplamı']];
      if (current.scopeNo > 0) targets.push(
        [batch.playerBoxScores.find(x => x.teamSeasonId === current.teamSeasonId && x.playerId === current.playerId && x.scopeNo === 0), 'Oyuncunun maç toplamı'],
        [batch.teamBoxScores.find(x => x.teamSeasonId === current.teamSeasonId && x.scopeNo === 0), 'Takımın maç toplamı']);
      for (const [target, label] of targets) {
        if (!target || target[field] == null) {
          notices.push(`${label} eksik veya bilinmiyor; bu toplam korunarak manuel kontrole bırakıldı.`);
          continue;
        }
        const next = target[field] + delta;
        if (!valid(next)) throw new Error(`${label} için ${field.toUpperCase()} değeri geçersiz olurdu. Hiçbir değişiklik uygulanmadı; ilgili toplamı kontrol edin.`);
        changes.set(target, next);
      }
    }
  }
  const apply = rows => rows.map(x => changes.has(x) ? { ...x, [field]: changes.get(x) } : x);
  return { batch: { ...batch, teamBoxScores: apply(batch.teamBoxScores), playerBoxScores: apply(batch.playerBoxScores) }, notices };
}
export const updateReviewRow = (batch, row, field, value) => planReviewRowUpdate(batch, row, field, value).batch;
export function localIssues(batch) {
  const issues = [];
  for (const row of batch.teamBoxScores) {
    const expected = row.scopeNo === 0 ? batch.gameTeams.find(x => x.teamSeasonId === row.teamSeasonId)?.reportedScore
      : batch.lineScores.find(x => x.teamSeasonId === row.teamSeasonId && x.scopeNo === row.scopeNo)?.pts;
    if (row.pts !== expected) issues.push({ code: 'line_score', teamSeasonId: row.teamSeasonId, scopeNo: row.scopeNo, field: 'pts', expected, actual: row.pts });
  }
  for (const row of [...batch.teamBoxScores, ...batch.playerBoxScores]) {
    const known = fields => fields.every(f => row[f] != null);
    if (known(['fgm', 'fg3m', 'ftm', 'pts']) && 2 * row.fgm + row.fg3m + row.ftm !== row.pts)
      issues.push({ code: 'scoring_formula', ...subject(row), field: 'pts', expected: 2 * row.fgm + row.fg3m + row.ftm, actual: row.pts });
    for (const [m, a] of [['fgm', 'fga'], ['fg3m', 'fg3a'], ['ftm', 'fta'], ['fg3m', 'fgm'], ['fg3a', 'fga']]) if (known([m, a]) && row[m] > row[a])
      issues.push({ code: 'shooting', ...subject(row), field: m, expected: row[a], actual: row[m], rule: `${m}:${a}` });
  }
  for (const row of [...batch.teamBoxScores, ...batch.playerBoxScores])
    if (['fgm', 'fga', 'fg3m', 'fg3a'].every(f => row[f] != null) && row.fgm - row.fg3m > row.fga - row.fg3a)
      issues.push({ code: 'shooting', ...subject(row), field: 'fgm', expected: row.fga - row.fg3a, actual: row.fgm - row.fg3m, rule: 'fg2' });
  for (const key of ['teamBoxScores', 'playerBoxScores']) for (const full of batch[key].filter(x => x.scopeNo === 0)) {
    const periods = batch[key].filter(x => x.scopeNo > 0 && x.teamSeasonId === full.teamSeasonId && x.playerId === full.playerId);
    if (periods.length !== batch.gameScopes.length - 1) continue;
    if (key === 'playerBoxScores' && (full.secondsPlayed == null || periods.some(x => x.secondsPlayed == null)
      || Math.abs(periods.reduce((sum, x) => sum + x.secondsPlayed, 0) - full.secondsPlayed) > periods.length)) continue;
    // Game-level team TOV includes unattributed turnovers that period tables can omit.
    for (const field of reviewFields) if (!(key === 'teamBoxScores' && field === 'tov') && full[field] != null && periods.every(x => x[field] != null)) {
      const sum = periods.reduce((total, x) => total + x[field], 0);
      if (sum !== full[field]) issues.push({ code: 'period_total', ...subject(full), field, expected: full[field], actual: sum });
    }
  }
  for (const row of batch.teamBoxScores) {
    const players = batch.playerBoxScores.filter(x => x.teamSeasonId === row.teamSeasonId && x.scopeNo === row.scopeNo);
    if (!players.length || !(row.secondsPlayed > 0) || players.some(x => x.secondsPlayed == null || x.pts == null)) continue;
    if (Math.abs(players.reduce((sum, x) => sum + x.secondsPlayed, 0) - row.secondsPlayed) > players.length) continue;
    const expected = row.scopeNo === 0 ? batch.gameTeams.find(x => x.teamSeasonId === row.teamSeasonId)?.reportedScore
      : batch.lineScores.find(x => x.teamSeasonId === row.teamSeasonId && x.scopeNo === row.scopeNo)?.pts;
    const sum = players.reduce((total, x) => total + x.pts, 0);
    if (sum !== expected) issues.push({ code: 'player_points', ...subject(row), field: 'pts', expected, actual: sum });
  }
  return issues;
}
const subject = row => ({ teamSeasonId: row.teamSeasonId, playerId: row.playerId ?? null, scopeNo: row.scopeNo });

export const reviewIssueKey = issue => `${issue.code}:${issue.teamSeasonId}:${issue.playerId ?? 'team'}:${issue.scopeNo}:${issue.field}:${issue.rule ?? ''}`;

// Keep the same canonical value arrays as the backend; only affected checks become stale.
export function reviewEvidence(issue, batch) {
  const rows = [];
  const fields = ['line_score', 'period_total'].includes(issue.code) ? [issue.field]
    : issue.code === 'scoring_formula' ? ['pts', 'fgm', 'fg3m', 'ftm']
    : issue.code === 'shooting' ? (issue.rule === 'fg2' ? ['fgm', 'fga', 'fg3m', 'fg3a'] : (issue.rule || 'fgm:fga').split(':'))
    : issue.code === 'player_points' ? ['pts', 'secondsPlayed'] : reviewFields;
  const matches = row => issue.code === 'source_changed' || (row.teamSeasonId === issue.teamSeasonId
    && (issue.code === 'player_points' || (row.playerId ?? null) === (issue.playerId ?? null))
    && (issue.code === 'period_total' || row.scopeNo === issue.scopeNo));
  for (const [key, kind] of [['teamBoxScores', 'team'], ['playerBoxScores', 'player']])
    for (const row of batch[key]) if (matches(row)) for (const field of fields)
      rows.push([kind, row.teamSeasonId, row.playerId ?? null, row.scopeNo, field, row[field] ?? null]);
  if (['line_score', 'player_points'].includes(issue.code)) {
    const expected = issue.scopeNo === 0 ? batch.gameTeams.find(x => x.teamSeasonId === issue.teamSeasonId)?.reportedScore
      : batch.lineScores.find(x => x.teamSeasonId === issue.teamSeasonId && x.scopeNo === issue.scopeNo)?.pts;
    rows.push(['line', issue.teamSeasonId, null, issue.scopeNo, 'pts', expected ?? null]);
  }
  return `[${rows.map(row => JSON.stringify(row)).sort().join(',')}]`;
}
export const isApplicableReviewIssue = issue => !(issue.code === 'period_total' && issue.playerId == null && issue.field === 'tov');
export function reviewChecklist(items, batch, checks) {
  const remaining = new Set(localIssues(batch).map(reviewIssueKey));
  const confirmed = new Map(checks.map(check => [check.key, check.evidence]));
  return items.filter(item => isApplicableReviewIssue(item.issue)).map(item => {
    const evidence = reviewEvidence(item.issue, batch);
    const resolved = !remaining.has(item.key);
    return { ...item, evidence, resolved, checked: resolved && confirmed.get(item.key) === evidence };
  });
}
export const confirmedReviewChecks = items => items.filter(item => item.checked).map(({ key, evidence }) => ({ key, evidence }));
