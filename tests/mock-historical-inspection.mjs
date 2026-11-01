// Stored historical UI examples only. No calculation, production or database is involved.
export function createHistoricalInspectionFixture() {
  let scenario = '';
  const ok = body => ({ status: 200, body: structuredClone(body) });
  const error = (status, detail) => ({ status, body: { title: 'Historical inspection failed', detail } });
  const hash = value => value.toString(16).padStart(64, '0');
  const dateAt = index => new Date(Date.UTC(2025, 9, 22 + index)).toISOString().slice(0, 10);
  const previousDate = date => new Date(Date.parse(`${date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const isInspection = () => scenario.startsWith('historical-inspection-');
  const incomplete = () => ['historical-inspection-building', 'historical-inspection-pending'].includes(scenario);
  const fullExclusion = id => scenario === 'historical-inspection-full-exclusion' && id !== 801;
  const playerCount = id => fullExclusion(id) ? 30 : 31;
  const page = (rows, url) => {
    const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 25);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) return null;
    return { page, pageSize, total: rows.length, items: rows.slice((page - 1) * pageSize, page * pageSize) };
  };
  function dataset(id) {
    if (!isInspection() || id < 801 || id > 831) return null;
    const published = !incomplete() || id !== 831;
    const reference = id === 801 ? 2601 : 2631;
    return { datasetId: id, seasonEndYear: 2026, fromDate: dateAt(0), toDate: dateAt(35),
      sourceId: id - 100, snapshotId: id - 200, sourceHash: hash(id + 10000),
      referencePublicationId: reference, referenceManifestHash: hash(reference), profileId: 501,
      profileHash: hash(501), profileVersion: 'daily-state-v2', calculatorVersion: 'player-cards-calculator-v1',
      numericContractVersion: 'decimal-mathpow-v1', contractVersion: fullExclusion(id) ? 'historical-player-day-v2' : 'historical-player-day-v1',
      datasetHash: hash(id), status: published ? 'published' : 'building', expectedDayCount: 36,
      expectedPlayerDayCount: playerCount(id) * 36, readyDayCount: published ? 36 : 1, readyPlayerDayCount: published ? playerCount(id) * 36 : playerCount(id),
      createdAt: '2026-10-30T12:00:00Z', publishedAt: published ? '2026-10-31T12:00:00Z' : null,
      manifestHash: published ? hash(id + 20000) : null, publicationJobId: published ? id + 30000 : null };
  }
  function days(value) {
    return Array.from({ length: 36 }, (_, index) => {
      const ready = value.status === 'published' || index === 0;
      const failed = !ready && index === 1;
      return { datasetId: value.datasetId, asOfDateExclusive: dateAt(index), gameCount: 1 + index % 3,
        excludedGameCount: index === 1 ? 1 : 0, status: ready ? 'ready' : failed ? 'failed' : 'pending',
        expectedPlayerCount: ready ? playerCount(value.datasetId) : null, storedPlayerCount: ready ? playerCount(value.datasetId) : 0,
        readyAt: ready ? '2026-10-31T11:00:00Z' : null, errorCode: failed ? 'historical_day_failed' : null,
        message: failed ? 'Gün tamamlanamadı; bekleyen kapsam korunuyor.' : null };
    });
  }
  function players(value, day) {
    if (day.status !== 'ready') return [];
    return Array.from({ length: 31 }, (_, index) => {
      const playerId = 5001 + index, missing = index === 28 || index === 30, empty = index >= 29;
      const v2 = fullExclusion(value.datasetId), excludedPrefix = v2 && day.asOfDateExclusive > dateAt(1);
      return { playerDayId: value.datasetId * 100000 + Number(day.asOfDateExclusive.replaceAll('-', '')) * 100 + index,
        playerId, playerName: `Örnek Oyuncu ${String(index + 1).padStart(2, '0')}`,
        annualCardId: missing ? null : 6001 + index, status: index === 30 ? 'no_usable_history' : index === 29 ? 'empty_current_season' : 'ready',
        coverageStatus: v2 ? excludedPrefix ? 'review_games_excluded' : 'complete' : index === 28 || index === 30 ? 'partial_coverage' : 'ready',
        includedPlayerGames: empty ? 0 : 24, excludedPlayerGames: v2 ? excludedPrefix ? null : 0 : missing ? 1 : 0,
        daysSinceLastObservation: empty ? null : 1, daysSinceLastParticipation: empty ? null : 2,
        inputHash: hash(playerId + value.datasetId), resultHash: hash(playerId + value.datasetId + 10000),
        calculatedAt: '2026-10-31T11:00:00Z' };
    }).filter(player => !fullExclusion(value.datasetId) || player.playerId !== 5031);
  }
  function ratio(numerator, denominator, validGames, weightedScale = 0.7) {
    return { value: denominator > 0 && numerator != null ? numerator / denominator : null,
      weightedValue: denominator > 0 && numerator != null ? numerator / denominator : null,
      numerator, denominator, weightedNumerator: numerator == null ? null : numerator * weightedScale,
      weightedDenominator: denominator == null ? null : denominator * weightedScale, validGames, missingGames: 0 };
  }
  function window(value, day, player, size) {
    const empty = player.includedPlayerGames === 0, played = empty ? 0 : size === 0 ? 24 : size === 5 ? 5 : size === 10 ? 8 : 16;
    const observed = empty ? 0 : size || 28, known = empty ? 0 : observed - 1, latest = empty ? null : previousDate(day.asOfDateExclusive);
    const metricKeys = ['minutesPlayed', 'pts', 'fgm', 'fga', 'fg2m', 'fg2a', 'fg3m', 'fg3a', 'ftm', 'fta', 'orb', 'drb', 'trb', 'ast', 'stl', 'blk', 'tov', 'pf', 'rosterMinutesPlayed'];
    const halves = Object.fromEntries(['H1', 'H2'].map((half, halfIndex) => {
      const values = { minutesPlayed: 18 - halfIndex, pts: 20 + (value.datasetId - 801) / 10 + halfIndex * 5,
        fgm: 7, fga: 14, fg2m: 5, fg2a: 9, fg3m: 2, fg3a: 5, ftm: 0, fta: 0, orb: 1, drb: 3,
        trb: 4, ast: 3, stl: 1, blk: 0, tov: 2, pf: null, rosterMinutesPlayed: 16 };
      const metrics = Object.fromEntries(metricKeys.map(key => {
        const number = empty ? null : values[key], valid = number == null ? 0 : played, weights = valid * 0.7;
        return [key, { total: number == null ? null : number * valid, perGame: number,
          validGames: valid, missingGames: number == null ? played : 0, weightedTotal: number == null ? null : number * weights * 0.9,
          weightedPerGame: number == null ? null : number * 0.9, weightSum: weights, effectiveGames: valid ? valid * 0.6 : null }];
      }));
      const shooting = Object.fromEntries([['ft', 0, 0, 0.8], ['fg2', 5 * played, 9 * played, 0.55], ['fg3', 2 * played, 5 * played, 0.36]].map(([key, made, attempted, prior]) => {
        const raw = ratio(empty ? null : made, empty ? null : attempted, played);
        const annual = player.annualCardId ? prior : null, weightedAttempts = raw.weightedDenominator ?? 0;
        return [key, { raw, smoothedValue: annual == null ? null : ((raw.weightedNumerator ?? 0) + 20 * annual) / (weightedAttempts + 20),
          annualReference: annual, annualOnly: annual != null && weightedAttempts === 0,
          missingReason: annual == null ? 'annual_reference_unavailable' : null, priorAttempts: 20 }];
      }));
      const ratios = Object.fromEntries(['courtTimeShare', 'teamFgaShare', 'teamFtaShare', 'teamFg3aShare', 'fg2AttemptShare', 'fg3AttemptShare', 'ftAttemptRatio', 'efg', 'astTov'].map(key => [key, ratio(empty ? null : key === 'astTov' ? 3 : 2, empty ? null : key === 'astTov' ? 2 : 5, played)]));
      return [half, { scope: halfIndex, metrics, shooting, ratios,
        issues: empty ? [] : [{ code: 'missing_period', metricKey: 'pf', gameId: 9001, scopeNo: halfIndex + 1 }] }];
    }));
    return { windowSize: size, halfLife: size || null, gamesObserved: observed, gamesPlayed: played, gamesParticipationKnown: known,
      firstObservedDate: empty ? null : '2025-10-01', latestObservedDate: latest, latestPlayedDate: latest,
      playedGameIds: size === 0 ? null : Array.from({ length: played }, (_, index) => 9001 + index),
      rosterGameIds: size === 0 ? null : Array.from({ length: observed }, (_, index) => 9001 + index),
      participation: ratio(empty ? null : played, empty ? null : observed, known),
      starterFrequency: ratio(empty ? null : Math.max(0, played - 2), empty ? null : played, played),
      h2TimeShare: ratio(empty ? null : 17, empty ? null : 35, played), halves };
  }
  function detail(value, day, player) {
    const { createdAt, status, readyDayCount, readyPlayerDayCount, ...modelDataset } = value;
    const response = { readContractVersion: 'historical-model-read-v1', dataset: modelDataset,
      value: { playerDayId: player.playerDayId, datasetId: value.datasetId, playerId: player.playerId,
        asOfDateExclusive: day.asOfDateExclusive, annualCardId: player.annualCardId,
        referenceStatus: player.annualCardId ? 'available' : 'annual_reference_missing', referenceSeasonEndYear: player.annualCardId ? 2025 : null,
        status: player.status, includedPlayerGames: player.includedPlayerGames, excludedPlayerGames: player.excludedPlayerGames,
        coverageStatus: player.coverageStatus, daysSinceLastObservation: player.daysSinceLastObservation,
        daysSinceLastParticipation: player.daysSinceLastParticipation, inputHash: player.inputHash, resultHash: player.resultHash,
        calculatedAt: player.calculatedAt, windows: Object.fromEntries([0, 5, 10, 20].map(size => [size, window(value, day, player, size)])),
        teamStints: player.includedPlayerGames === 0 ? [] : [
          { sequence: 1, franchiseId: 11, teamSeasonIds: [111], firstObservedDate: '2025-10-01', lastObservedDate: '2025-10-11', gamesObserved: 10, gamesPlayed: 8 },
          { sequence: 2, franchiseId: 22, teamSeasonIds: [222], firstObservedDate: '2025-10-12', lastObservedDate: previousDate(day.asOfDateExclusive), gamesObserved: 18, gamesPlayed: 16 }],
        issues: fullExclusion(value.datasetId) ? [...(player.annualCardId ? [] : [{ code: 'annual_reference_missing' }]), ...(player.excludedPlayerGames === null ? [{ code: 'full_review_games_excluded', detail: '1' }] : [])]
          : player.annualCardId ? [{ code: 'pending_review_game_excluded', gameId: 9005 }] : [{ code: 'annual_reference_missing' }, { code: 'pending_review_game_excluded', gameId: 9005 }] } };
    if (scenario === 'historical-inspection-mismatched-detail') response.dataset.profileHash = hash(99999);
    return response;
  }
  return {
    reset(control = {}) { if (control.scenario) scenario = control.scenario; },
    snapshot: () => ({ sources: 0, datasets: 0, jobs: 0, playerDays: 0 }),
    handle(method, url) {
      if (!url.pathname.startsWith('/api/player-cards/historical-datasets')) return null;
      if (method !== 'GET') return error(405, 'İnceleme fixture yalnız salt okunur GET işlemlerini destekler.');
      if (scenario === 'historical-inspection-error') return error(503, 'Tarihsel inceleme servisi geçici olarak kullanılamıyor.');
      if (url.pathname === '/api/player-cards/historical-datasets') {
        let values = isInspection() ? Array.from({ length: 31 }, (_, index) => dataset(831 - index)) : [];
        const year = url.searchParams.get('seasonEndYear'), status = url.searchParams.get('status');
        values = values.filter(value => (!year || value.seasonEndYear === Number(year)) && (!status || value.status === status));
        const result = page(values, url); return result ? ok(result) : error(400, 'Geçerli veri seti sayfası seçin.');
      }
      const match = url.pathname.match(/^\/api\/player-cards\/historical-datasets\/(\d+)(?:\/days(?:\/([0-9-]+)(?:\/players(?:\/(\d+))?)?)?)?$/);
      if (!match) return error(404, 'Tarihsel inceleme kaydı bulunamadı.');
      const id = Number(match[1]), date = match[2], playerId = match[3] ? Number(match[3]) : null;
      const selected = dataset(id);
      if (!selected) return error(404, 'Veri seti bulunamadı.');
      let result;
      if (!url.pathname.includes('/days')) result = ok(scenario === 'historical-inspection-mismatched-dataset' ? { ...selected, datasetId: id + 1 } : selected);
      else if (!date) {
        const values = page(days(selected), url);
        result = values ? ok({ datasetId: id, datasetHash: selected.datasetHash, manifestHash: selected.manifestHash, days: values }) : error(400, 'Geçerli gün sayfası seçin.');
      } else {
        const day = days(selected).find(day => day.asOfDateExclusive === date);
        if (!day) return error(404, 'Seçilen gün veri setinin maç takviminde yok.');
        if (!url.pathname.includes('/players')) result = ok(day);
        else if (!playerId) {
          const filter = Number(url.searchParams.get('playerId') || 0);
          const rows = players(selected, day).filter(player => !filter || player.playerId === filter), values = page(rows, url);
          result = values ? ok({ datasetId: id, datasetHash: selected.datasetHash, manifestHash: selected.manifestHash, day, players: values }) : error(400, 'Geçerli oyuncu sayfası seçin.');
        } else {
          if (selected.status !== 'published') return error(409, 'Sayısal ayrıntı için yayımlanmış bir veri seti seçin.');
          const expected = url.searchParams.get('expectedManifestHash');
          if (expected && expected !== selected.manifestHash) return error(409, 'Seçilen veri seti beklenen yayın manifest’iyle eşleşmiyor.');
          const player = players(selected, day).find(row => row.playerId === playerId);
          if (!player) return error(404, 'Oyuncunun seçili gündeki kaydı bulunamadı.');
          result = ok(detail(selected, day, player));
        }
      }
      if (scenario === 'historical-inspection-delayed' && (id === 801 || date === dateAt(0) || playerId === 5001)) result.delayMs = 1100;
      return result;
    },
  };
}
