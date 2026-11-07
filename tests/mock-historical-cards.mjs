// Synthetic UI fixture: no database, source requests or real generated player states.
export function createHistoricalCardsFixture({ now = Date.now } = {}) {
  let scenario = 'historical-ready';
  let production = new Map(), requests = new Map(), nextId = 1001;
  let cleanupData = new Map(), cleanupReceipts = new Map(), cleanupJobs = new Map();
  let loseCleanupResponseOnce = false;
  const cleanupScenario = () => ['historical-production-cleanup', 'historical-production-durable-cleanup'].includes(scenario);
  const ok = body => ({ status: 200, body: structuredClone(body) });
  const error = (status, detail) => ({ status, body: { title: 'Historical read failed', detail } });
  const knownYears = [2027, 2026, 2025, 2024];
  function references(year) {
    if (scenario === 'historical-no-references') return [];
    return Array.from({ length: 31 }, (_, index) => ({
      publicationId: (year - 2000) * 100 + 31 - index, seasonEndYear: year - 1, playerCount: 580 + index,
      manifestHash: String(index % 10).repeat(64), profileVersion: 'season-card-v3',
      publishedAt: `2026-10-${String(30 - index % 20).padStart(2, '0')}T12:00:00Z`,
    }));
  }
  function options(url) {
    const yearText = url.searchParams.get('seasonEndYear');
    const selected = yearText ? Number(yearText) : null;
    const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 25);
    if (selected != null && !knownYears.includes(selected) || !Number.isInteger(page) || page < 1 || page > 1000000
        || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
      return error(400, 'Geçerli sezon ve sayfa seçin.');
    const rows = selected == null ? [] : references(selected);
    const result = ok({
      currentSeasonEndYear: 2027, selectedSeasonEndYear: selected,
      seasons: knownYears.map(year => ({ seasonEndYear: year, label: `${year - 1}–${String(year).slice(-2)}`,
        isPastSeason: year < 2027, referencePublicationCount: references(year).length,
        readySourceCount: ['historical-existing-source', 'historical-production-frozen'].includes(scenario) && year === 2026 ? 1 : 0, datasetCount: 0 })),
      references: selected == null ? null : { page, pageSize, total: rows.length,
        items: rows.slice((page - 1) * pageSize, page * pageSize) },
    });
    if (scenario === 'historical-delayed-references' && (page === 2 || selected === 2025)
        || scenario === 'historical-delayed-options' && selected === 2026) result.delayMs = 1000;
    return result;
  }
  function preview(url) {
    const year = Number(url.searchParams.get('seasonEndYear'));
    const reference = Number(url.searchParams.get('referencePublicationId'));
    const fromDate = url.searchParams.get('fromDate') || `${year - 1}-10-01`;
    const toDate = url.searchParams.get('toDate') || `${year}-09-30`;
    const scope = { seasonEndYear: year, referencePublicationId: reference, fromDate, toDate };
    if (!knownYears.includes(year) || year >= 2027 || fromDate > toDate)
      return error(400, 'Tamamlanmış bir sezon ve geçerli tarih aralığı seçin.');
    if (!references(year).some(row => row.publicationId === reference))
      return ok({ scope, status: 'waiting_source', canCapture: false, coverage: null, existingSourceId: null,
        existingSnapshotId: null, inputHash: null, errorCode: 'historical_reference_missing',
        message: 'Hemen önceki sezonun tam ve yayımlanmış sabit kart referansı bulunamadı.', warnings: [] });
    if (['historical-waiting-source', 'historical-blocked-quality'].includes(scenario)) {
      const blocked = scenario === 'historical-blocked-quality';
      return ok({ scope, status: blocked ? 'blocked_quality' : 'waiting_source', canCapture: false, coverage: null,
        existingSourceId: null, existingSnapshotId: null, inputHash: null,
        errorCode: blocked ? 'historical_quality_blocked' : 'annual_source_catalogue_missing',
        message: blocked ? 'Kaynak veri kalitesi kabul edilmedi.' : 'Sezonun saklanmış takvim kaynakları eksik.',
        warnings: ['Önizleme hiçbir kaynak, profil, iş veya oyuncu-gün kaydı oluşturmaz.'] });
    }
    const days = Array.from({ length: 36 }, (_, index) => ({
      asOfDateExclusive: new Date(Date.UTC(year - 1, 9, 22 + index)).toISOString().slice(0, 10),
      gameCount: 1 + index % 3, excludedGameCount: index === 1 ? 1 : 0, playerCount: 580 + index,
    })).filter(day => day.asOfDateExclusive >= fromDate && day.asOfDateExclusive <= toDate);
    if (!days.length)
      return ok({ scope, status: 'waiting_source', canCapture: false, coverage: null, existingSourceId: null,
        existingSnapshotId: null, inputHash: null, errorCode: 'historical_no_match_days',
        message: 'Seçilen tarih aralığında normal sezon maç günü bulunmuyor.', warnings: [] });
    const result = ok({
      scope: scenario === 'historical-mismatched-preview' ? { ...scope, referencePublicationId: reference + 1 } : scope,
      status: 'ready', canCapture: true,
      coverage: { seasonGameCount: 1230, includedSeasonGameCount: 1227, excludedSeasonGameCount: 3,
        observationCount: 29800, seasonRosterPlayerCount: 690, matchDayCount: days.length,
        expectedPlayerDayCount: days.reduce((sum, day) => sum + day.playerCount, 0), days },
      existingSourceId: ['historical-existing-source', 'historical-production-frozen'].includes(scenario) ? 701 : null, existingSnapshotId: 601,
      inputHash: String(year % 10).repeat(64), errorCode: null,
      message: 'Sezon kapsamı doğrulandı. Ortak ham kaynak açık bir üretim isteğiyle dondurulabilir.',
      warnings: ['Oyuncu-gün kapsamı seçili önceki yayın ve o günden önceki kadro gözlemlerinden kurulur.',
        'İnceleme bekleyen maçlar sayımlardan dışlanır; maç günü ve oyuncu kimlikleri katalogda korunur.'],
    });
    if (scenario === 'historical-delayed-preview') result.delayMs = reference === 2601 ? 1100 : 20;
    return result;
  }
  const active = status => ['queued', 'capturing', 'running', 'cancel_requested'].includes(status);
  const terminal = status => ['failed', 'partial', 'interrupted', 'cancelled'].includes(status);
  const isoTime = time => new Date(time).toISOString();
  function makeJob(body, mode, parent = null) {
    const total = preview(new URL('http://fixture/api/player-cards/historical-jobs/preview?' + new URLSearchParams(body))).body.coverage;
    const created = now();
    return { jobId: nextId++, seasonEndYear: body.seasonEndYear, datasetId: mode === 'frozen' ? 801 : null,
      sourceId: mode === 'frozen' ? body.sourceId : null, referencePublicationId: body.referencePublicationId,
      profileId: 501, fromDate: body.fromDate, toDate: body.toDate, idempotencyKey: body.idempotencyKey,
      status: 'queued', parentJobId: parent?.jobId ?? null, createdAt: isoTime(created), startedAt: null,
      completedAt: null, lastCompletedDate: parent?.lastCompletedDate ?? null, errorCode: null, message: 'Üretim kuyruğa alındı.',
      datasetStatus: mode === 'frozen' ? 'building' : null, datasetHash: mode === 'frozen' ? '8'.repeat(64) : null,
      manifestHash: null, expectedDayCount: mode === 'frozen' ? total?.matchDayCount ?? 3 : null,
      expectedPlayerDayCount: mode === 'frozen' ? total?.expectedPlayerDayCount ?? 1743 : null,
      readyDayCount: mode === 'frozen' ? parent?.readyDayCount ?? 0 : null,
      readyPlayerDayCount: mode === 'frozen' ? parent?.readyPlayerDayCount ?? 0 : null,
      sourceSelectionMode: mode, expectedSourceHash: mode === 'capture_expected' ? body.expectedSourceHash : null,
      _created: created, _expectedDays: total?.matchDayCount ?? 3, _expectedPlayers: total?.expectedPlayerDayCount ?? 1743,
      _baseReadyDays: parent?.readyDayCount ?? 0, _baseReadyPlayers: parent?.readyPlayerDayCount ?? 0,
      _fixed: false, _cancelAt: null };
  }
  function materialize(stored) {
    const row = { ...stored }, elapsed = now() - stored._created;
    if (stored._cancelAt != null) {
      row.status = elapsed >= 0 && now() - stored._cancelAt >= 500 ? 'cancelled' : 'cancel_requested';
      row.message = row.status === 'cancelled' ? 'Üretim iptal edildi. Hazır günler korundu.' : 'İptal talebi alındı; worker sonucu bekleniyor.';
      row.completedAt = row.status === 'cancelled' ? isoTime(stored._cancelAt + 500) : null;
    } else if (!stored._fixed) {
      const phase = scenario === 'historical-production-long-running' ? Math.min(elapsed, 4000) : elapsed;
      row.status = phase < 1200 ? 'queued' : phase < 2600 && row.sourceSelectionMode === 'capture_expected' ? 'capturing'
        : phase < 5500 ? 'running' : phase < 7000 ? 'prepared' : 'succeeded';
      if (phase >= 1200) row.startedAt = isoTime(stored._created + 1200);
      if (phase >= 2600 || row.sourceSelectionMode === 'frozen') {
        row.sourceId ??= 701; row.datasetId ??= 801; row.datasetHash ??= '8'.repeat(64);
        row.expectedDayCount = stored._expectedDays; row.expectedPlayerDayCount = stored._expectedPlayers;
        row.readyDayCount = Math.min(stored._expectedDays, Math.max(stored._baseReadyDays, phase >= 5500 ? stored._expectedDays : phase >= 2600 ? 1 : 0));
        row.readyPlayerDayCount = Math.min(stored._expectedPlayers, Math.max(stored._baseReadyPlayers, phase >= 5500 ? stored._expectedPlayers : phase >= 2600 ? 580 : 0));
        row.datasetStatus = phase >= 7000 ? 'published' : phase >= 5500 ? 'prepared' : 'building';
        row.lastCompletedDate = row.readyDayCount > 0 ? row.fromDate : null;
      }
      row.message = ({ queued: 'Üretim kuyruğa alındı.', capturing: 'Seçilen kaynak sürümü donduruluyor.',
        running: 'Oyuncu-gün hesaplaması sürüyor.', prepared: 'Hesaplar hazır; atomik yayın bekleniyor.', succeeded: 'Veri seti yayımlandı.' })[row.status];
      if (row.status === 'succeeded') { row.manifestHash = '9'.repeat(64); row.completedAt = isoTime(stored._created + 7000); }
    }
    return Object.fromEntries(Object.entries(row).filter(([key]) => !key.startsWith('_')));
  }
  function seed() {
    production = new Map(); requests = new Map(); nextId = 1001;
    cleanupData = new Map(); cleanupReceipts = new Map(); cleanupJobs = new Map(); loseCleanupResponseOnce = false;
    if (cleanupScenario()) {
      const body = { seasonEndYear: 2026, referencePublicationId: 2631, fromDate: '2025-10-22', toDate: '2025-10-24', sourceId: 701 };
      const first = makeJob({ ...body, idempotencyKey: 'cleanup-old' }, 'frozen');
      Object.assign(first, { _fixed: true, status: 'failed', readyDayCount: 2, readyPlayerDayCount: 6, completedAt: isoTime(now()), lastCompletedDate: '2025-10-23' });
      const retry = makeJob({ ...body, idempotencyKey: 'cleanup-retry' }, 'frozen', first);
      Object.assign(retry, { _fixed: true, status: 'failed', readyDayCount: 2, readyPlayerDayCount: 6, completedAt: isoTime(now()), lastCompletedDate: first.lastCompletedDate });
      const published = makeJob({ ...body, idempotencyKey: 'cleanup-protected' }, 'frozen');
      Object.assign(published, { _fixed: true, datasetId: 802, status: 'succeeded', datasetStatus: 'published', manifestHash: 'a'.repeat(64) });
      for (const row of [first, retry, published]) production.set(row.jobId, row);
      cleanupData.set(801, { days: 2, playerDays: 6, windows: 24, halves: 48 });
      cleanupData.set(802, { days: 3, playerDays: 9, windows: 36, halves: 72 });
      return;
    }
    if (!['historical-production-retry', 'historical-production-capturing', 'historical-production-prepared', 'historical-production-history', 'historical-production-delayed'].includes(scenario)) return;
    const body = { seasonEndYear: 2026, referencePublicationId: 2631, fromDate: '2025-10-22', toDate: '2025-10-24', sourceId: 701, idempotencyKey: 'seed-1001' };
    const count = ['historical-production-history', 'historical-production-delayed'].includes(scenario) ? 31 : 1;
    for (let index = 0; index < count; index++) {
      const row = makeJob(body, scenario === 'historical-production-capturing' ? 'capture_expected' : 'frozen');
      Object.assign(row, { _fixed: true, status: scenario === 'historical-production-capturing' ? 'capturing'
        : index === 0 ? 'interrupted' : ['failed', 'cancelled', 'succeeded'][index % 3], startedAt: isoTime(now() - 9000),
        lastCompletedDate: index === 0 ? body.fromDate : null, readyDayCount: index === 0 ? 1 : 0,
        readyPlayerDayCount: index === 0 ? 580 : 0, errorCode: index === 0 ? 'historical_worker_interrupted' : null,
        message: index === 0 ? 'Worker kesintisi; hazır günler ve sabit bağımlılıklar korundu.' : 'Önceki çalışma.' });
      if (row.status === 'capturing') Object.assign(row, { datasetId: null, sourceId: null, expectedDayCount: null,
        expectedPlayerDayCount: null, readyDayCount: null, readyPlayerDayCount: null, expectedSourceHash: '6'.repeat(64) });
      else row.completedAt = isoTime(now() - 1000);
      if (scenario === 'historical-production-prepared') Object.assign(row, { status: 'prepared', datasetStatus: 'prepared',
        readyDayCount: 3, readyPlayerDayCount: 1743, lastCompletedDate: body.toDate, completedAt: null, errorCode: null,
        message: 'Hesaplar hazır; atomik yayın bekleniyor.', manifestHash: null });
      if (row.status === 'succeeded') Object.assign(row, { datasetStatus: 'published', manifestHash: '9'.repeat(64), readyDayCount: 3, readyPlayerDayCount: 1743 });
      production.set(row.jobId, row);
    }
  }
  function cleanupPreview(jobId) {
    const selected = production.get(jobId);
    if (!selected) return error(404, 'Tarihsel çalışma bulunamadı.');
    const jobs = [...production.values()].filter(row => selected.datasetId == null ? row.jobId === jobId : row.datasetId === selected.datasetId)
      .map(materialize).sort((a, b) => a.jobId - b.jobId);
    const blockers = [];
    if (scenario !== 'historical-production-durable-cleanup' && [...production.values()].some(row => active(materialize(row).status) || materialize(row).status === 'prepared')) blockers.push('Devam eden üretim tamamlandıktan sonra temizleyebilirsiniz.');
    if ([...cleanupJobs.values()].some(({ job }) => !['succeeded', 'cancelled'].includes(job.status)
      && (job.jobIds.includes(jobId) || (job.datasetId != null && job.datasetId === selected.datasetId)))) blockers.push('Bu kapsam için temizleme işi zaten var.');
    if (jobs.some(row => !terminal(row.status) || row.datasetStatus === 'published')) blockers.push('Yalnız durmuş ve yayımlanmamış kayıtlar silinebilir.');
    const counts = { jobs: jobs.length, datasets: selected.datasetId == null ? 0 : 1,
      ...(cleanupData.get(selected.datasetId) || { days: selected.readyDayCount || 0, playerDays: selected.readyPlayerDayCount || 0,
        windows: (selected.readyPlayerDayCount || 0) * 4, halves: (selected.readyPlayerDayCount || 0) * 8 }) };
    const encoded = JSON.stringify({ jobs, counts, blockers });
    const fingerprint = (Array.from(encoded).reduce((value, char) => Math.imul(value, 31) + char.charCodeAt(0) | 0, 0) >>> 0).toString(16).padStart(8, '0').repeat(8);
    return ok({ jobId, seasonEndYear: selected.seasonEndYear, datasetId: selected.datasetId, jobIds: jobs.map(row => row.jobId), counts,
      canDelete: blockers.length === 0, blockers, scopeFingerprint: fingerprint,
      confirmationText: selected.datasetId == null ? `ÇALIŞMA #${jobId} SİL` : `VERİ SETİ #${selected.datasetId} SİL` });
  }
  function cleanup(jobId, body) {
    const identity = JSON.stringify({ jobId, body }), old = cleanupReceipts.get(body.idempotencyKey);
    if (old) return old.identity === identity ? ok({ ...old.receipt, reused: true }) : error(409, 'İstek anahtarı başka silme kapsamına ait.');
    const existing = [...cleanupJobs.values()].find(({ job }) => job.idempotencyKey === body.idempotencyKey);
    if (existing) return existing.identity === identity ? { status: 202, body: structuredClone(existing.job) } : error(409, 'İstek anahtarı başka silme kapsamına ait.');
    if (typeof body.idempotencyKey !== 'string' || !body.idempotencyKey.trim()) return error(400, 'İstek anahtarı gerekli.');
    const preview = cleanupPreview(jobId); if (preview.status !== 200) return preview;
    const value = preview.body;
    if (!value.canDelete || value.scopeFingerprint !== body.expectedFingerprint) return error(409, 'Silme kapsamı değişti; yeniden kontrol edin.');
    if (body.confirmation !== value.confirmationText) return error(400, 'Onay metnini aynen yazın.');
    if (scenario === 'historical-production-durable-cleanup') {
      const job = { cleanupId: '01010101-0101-4101-8101-010101010101', jobId, datasetId: value.datasetId,
        seasonEndYear: value.seasonEndYear, jobIds: value.jobIds, idempotencyKey: body.idempotencyKey,
        scopeFingerprint: value.scopeFingerprint, expectedCounts: value.counts,
        deletedCounts: { jobs: 0, datasets: 0, days: 0, playerDays: 0, windows: 0, halves: 0 },
        status: 'queued', phase: 'validating', createdAt: isoTime(now()), startedAt: null, completedAt: null,
        heartbeatAt: null, destructiveStartedAt: null, errorCode: null, message: null,
        canPause: true, canResume: false, canCancel: true, receipt: null };
      cleanupJobs.set(job.cleanupId, { identity, job });
      for (const id of value.jobIds) Object.assign(production.get(id), { datasetStatus: 'deleting', cleanupJobId: job.cleanupId });
      if (loseCleanupResponseOnce) { loseCleanupResponseOnce = false; return error(502, 'Temizleme kaydedildi ancak kabul yanıtı kayboldu.'); }
      return { status: 202, body: structuredClone(job) };
    }
    const receipt = { cleanupId: '01010101-0101-4101-8101-010101010101', jobId, deletedDatasetId: value.datasetId,
      deletedJobIds: value.jobIds, counts: value.counts, deletedAt: isoTime(now()), reused: false };
    for (const id of value.jobIds) production.delete(id);
    cleanupData.delete(value.datasetId); cleanupReceipts.set(body.idempotencyKey, { identity, receipt });
    return ok(receipt);
  }
  function productionRead(url) {
    if (url.pathname === '/api/player-cards/historical-cleanups') {
      const year = url.searchParams.get('seasonEndYear'), status = url.searchParams.get('status'), dataset = url.searchParams.get('datasetId');
      return ok([...cleanupJobs.values()].map(value => value.job).filter(job => (!year || job.seasonEndYear === Number(year))
        && (!status || job.status === status) && (!dataset || job.datasetId === Number(dataset))));
    }
    if (url.pathname === '/api/player-cards/historical-cleanups/by-request-key') {
      const key = url.searchParams.get('key'), entry = [...cleanupJobs.values()].find(({ job }) => job.idempotencyKey === key);
      return entry ? ok(entry.job) : cleanupReceipts.has(key) ? ok(cleanupReceipts.get(key).receipt) : error(404, 'Temizleme işi bulunamadı.');
    }
    const cleanupJob = url.pathname.match(/^\/api\/player-cards\/historical-cleanups\/([a-f0-9-]+)$/);
    if (cleanupJob) return cleanupJobs.has(cleanupJob[1]) ? ok(cleanupJobs.get(cleanupJob[1]).job) : error(404, 'Temizleme işi bulunamadı.');
    if (cleanupScenario() && url.pathname.startsWith('/api/player-cards/historical-datasets')) {
      const dataset = id => {
        const counts = cleanupData.get(id); if (!counts) return null;
        const published = id === 802;
        const owner = [...cleanupJobs.values()].find(({ job }) => job.datasetId === id && !['succeeded', 'cancelled'].includes(job.status))?.job;
        return { datasetId: id, seasonEndYear: 2026, fromDate: '2025-10-22', toDate: '2025-10-24', sourceId: 701, snapshotId: 601,
          sourceHash: '7'.repeat(64), referencePublicationId: 2631, referenceManifestHash: 'b'.repeat(64), profileId: 501,
          profileHash: '5'.repeat(64), profileVersion: published ? 'daily-state-v3' : 'daily-state-v2', calculatorVersion: 'player-cards-calculator-v1',
          numericContractVersion: 'decimal-mathpow-v1', contractVersion: 'historical-player-day-v2', datasetHash: String(id % 10).repeat(64),
          status: published ? 'published' : owner ? 'deleting' : 'building', cleanupJobId: owner?.cleanupId ?? null,
          expectedDayCount: 3, expectedPlayerDayCount: 9, readyDayCount: owner ? 0 : counts.days,
          readyPlayerDayCount: owner ? 0 : counts.playerDays, createdAt: '2026-11-01T12:00:00Z', publishedAt: published ? '2026-11-02T10:00:00Z' : null,
          manifestHash: published ? 'a'.repeat(64) : null, publicationJobId: published ? 1003 : null };
      };
      const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 25);
      if (url.pathname === '/api/player-cards/historical-datasets') {
        const rows = [...cleanupData.keys()].sort((a, b) => b - a).map(dataset).filter(row => !url.searchParams.get('status') || row.status === url.searchParams.get('status'));
        return ok({ page, pageSize, total: rows.length, items: rows.slice((page - 1) * pageSize, page * pageSize) });
      }
      const match = url.pathname.match(/^\/api\/player-cards\/historical-datasets\/(\d+)(\/days)?$/);
      const value = match && dataset(Number(match[1]));
      if (!value) return error(404, 'Tarihsel veri seti bulunamadı.');
      if (!match[2]) return ok(value);
      const rows = Array.from({ length: 3 }, (_, index) => ({ datasetId: value.datasetId, asOfDateExclusive: `2025-10-${22 + index}`,
        gameCount: 1, excludedGameCount: 0, status: index < value.readyDayCount ? 'ready' : 'pending', expectedPlayerCount: 3,
        storedPlayerCount: index < value.readyDayCount ? 3 : 0, readyAt: index < value.readyDayCount ? '2026-11-01T12:00:00Z' : null,
        errorCode: null, message: null }));
      return ok({ datasetId: value.datasetId, datasetHash: value.datasetHash, manifestHash: value.manifestHash,
        days: { page, pageSize, total: rows.length, items: rows.slice((page - 1) * pageSize, page * pageSize) } });
    }
    const cleanup = url.pathname.match(/^\/api\/player-cards\/historical-jobs\/(\d+)\/cleanup-preview$/);
    if (cleanup) return cleanupPreview(Number(cleanup[1]));
    if (url.pathname === '/api/player-cards/historical-jobs') {
      const year = url.searchParams.get('seasonEndYear'), status = url.searchParams.get('status'), datasetId = url.searchParams.get('datasetId');
      const page = Number(url.searchParams.get('page') || 1), pageSize = Number(url.searchParams.get('pageSize') || 25);
      if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
        return error(400, 'Geçerli çalışma sayfası seçin.');
      const rows = [...production.values()].map(materialize).filter(row => (!year || row.seasonEndYear === Number(year))
        && (!status || row.status === status) && (!datasetId || row.datasetId === Number(datasetId))).sort((a, b) => b.jobId - a.jobId);
      const result = ok({ page, pageSize, total: rows.length, items: rows.slice((page - 1) * pageSize, page * pageSize) });
      if (scenario === 'historical-production-delayed' && (Number(year) === 2025 || page === 2)) result.delayMs = 1100;
      return result;
    }
    const match = url.pathname.match(/^\/api\/player-cards\/historical-jobs\/(\d+)$/);
    if (!match) return null;
    const row = production.get(Number(match[1]));
    if (!row) return error(404, 'Tarihsel çalışma bulunamadı.');
    const result = ok(materialize(row));
    if (scenario === 'historical-production-delayed' && row.jobId === 1001) result.delayMs = 1100;
    return result;
  }
  function mutate(method, url, body = {}) {
    if (!scenario.startsWith('historical-production-')) return error(405, 'Bu fixture yalnız salt okunur tarihsel seçim ve önizlemeyi destekler.');
    if (method !== 'POST') return error(405, 'Bu işlem POST gerektirir.');
    const control = url.pathname.match(/^\/api\/player-cards\/historical-cleanups\/([a-f0-9-]+)\/(pause|resume|cancel)$/);
    if (control) {
      const entry = cleanupJobs.get(control[1]); if (!entry) return error(404, 'Temizleme işi bulunamadı.');
      const { job } = entry, kind = control[2];
      if (!job[{ pause: 'canPause', resume: 'canResume', cancel: 'canCancel' }[kind]]) return error(409, 'İş bu işlem için uygun değil.');
      Object.assign(job, kind === 'pause' ? { status: 'paused', canPause: false, canResume: true }
        : kind === 'resume' ? { status: 'queued', canPause: true, canResume: false }
          : { status: 'cancelled', canPause: false, canResume: false, canCancel: false, completedAt: isoTime(now()) });
      if (kind === 'cancel') for (const id of job.jobIds) Object.assign(production.get(id), { datasetStatus: 'building', cleanupJobId: null });
      return ok(job);
    }
    const cleanupMatch = url.pathname.match(/^\/api\/player-cards\/historical-jobs\/(\d+)\/cleanup$/);
    if (cleanupMatch) return cleanup(Number(cleanupMatch[1]), body);
    if (scenario === 'historical-production-unavailable') return error(503, 'Üretim worker hazır değil.');
    if (scenario === 'historical-production-conflict') return error(409, 'Ortak sırada başka bir üretim çalışıyor.');
    const cancel = url.pathname.match(/^\/api\/player-cards\/historical-jobs\/(\d+)\/cancel$/);
    if (cancel) {
      const stored = production.get(Number(cancel[1]));
      if (!stored) return error(404, 'Tarihsel çalışma bulunamadı.');
      const job = materialize(stored);
      if (!active(job.status)) return error(409, 'Yalnız etkin çalışma iptal edilebilir.');
      Object.assign(stored, job, { _fixed: true, _cancelAt: now() });
      if (job.status === 'queued') { stored._cancelAt -= 500; stored.status = 'cancelled'; }
      return ok(materialize(stored));
    }
    const retry = url.pathname.match(/^\/api\/player-cards\/historical-jobs\/(\d+)\/retry$/);
    const isRefresh = url.pathname === '/api/player-cards/historical-jobs/refresh-source';
    if (!retry && !isRefresh && url.pathname !== '/api/player-cards/historical-jobs') return error(404, 'Tarihsel işlem bulunamadı.');
    if (typeof body.idempotencyKey !== 'string' || !body.idempotencyKey || body.idempotencyKey.length > 200)
      return error(400, 'İstek anahtarı zorunludur.');
    const identity = JSON.stringify({ path: url.pathname, body });
    const previous = requests.get(body.idempotencyKey);
    if (previous) return previous.identity === identity ? { status: 202, body: materialize(production.get(previous.id)) }
      : error(409, 'Aynı istek anahtarı farklı seçimle kullanılamaz.');
    if ([...production.values()].some(row => active(materialize(row).status))) return error(409, 'Ortak sırada başka bir üretim çalışıyor.');
    let row;
    if (retry) {
      const parent = production.get(Number(retry[1]));
      if (!parent) return error(404, 'Tarihsel çalışma bulunamadı.');
      if (!terminal(materialize(parent).status) || [...production.values()].some(job => job.parentJobId === parent.jobId))
        return error(409, 'Yeniden deneme için son durmuş çalışmayı seçin.');
      const values = materialize(parent);
      if (values.datasetStatus === 'deleting') return error(409, 'Veri seti temizleme için ayrıldı.');
      row = makeJob({ ...values, idempotencyKey: body.idempotencyKey }, values.sourceSelectionMode, values);
      for (const field of ['sourceId', 'datasetId', 'profileId', 'sourceSelectionMode', 'expectedSourceHash', 'datasetHash', 'expectedDayCount', 'expectedPlayerDayCount', 'readyDayCount', 'readyPlayerDayCount']) row[field] = values[field];
    } else {
      if (!knownYears.includes(body.seasonEndYear) || body.seasonEndYear >= 2027 || !references(body.seasonEndYear).some(ref => ref.publicationId === body.referencePublicationId)
        || typeof body.fromDate !== 'string' || typeof body.toDate !== 'string' || body.fromDate > body.toDate)
        return error(400, 'Geçerli geçmiş sezon, referans ve tarih seçin.');
      if (isRefresh && body.expectedSourceHash !== String(body.seasonEndYear % 10).repeat(64)) return error(409, 'Seçilen kaynak sürümü değişti; kapsamı yeniden kontrol edin.');
      if (!isRefresh && body.sourceId !== 701) return error(404, 'Dondurulmuş kaynak bulunamadı.');
      row = makeJob(body, isRefresh ? 'capture_expected' : 'frozen');
    }
    production.set(row.jobId, row); requests.set(body.idempotencyKey, { identity, id: row.jobId });
    if (scenario === 'historical-production-ambiguous') return error(502, 'Yanıt kayboldu; aynı istek anahtarıyla sonucu kontrol edin.');
    return { status: 202, body: materialize(row) };
  }
  return {
    reset(control = {}) {
      if (control.scenario?.startsWith('historical-')) { scenario = control.scenario; seed(); }
      if (typeof control.loseCleanupResponseOnce === 'boolean') loseCleanupResponseOnce = control.loseCleanupResponseOnce;
      if (control.advanceCleanup) this.stepCleanup(control.advanceCleanup);
    },
    stepCleanup(cleanupId) {
      const entry = cleanupJobs.get(cleanupId); if (!entry || !['queued', 'running'].includes(entry.job.status)) return;
      const { job } = entry;
      job.status = 'running'; job.startedAt ??= isoTime(now()); job.heartbeatAt = isoTime(now());
      const phase = ['halves', 'windows', 'playerDays', 'days', 'jobs', 'datasets'].find(key => job.deletedCounts[key] < job.expectedCounts[key]);
      if (phase) {
        job.phase = phase; job.deletedCounts[phase] = job.expectedCounts[phase]; job.destructiveStartedAt ??= isoTime(now()); job.canCancel = false;
        if (cleanupData.has(job.datasetId) && phase in cleanupData.get(job.datasetId)) cleanupData.get(job.datasetId)[phase] = 0;
      }
      if (Object.keys(job.expectedCounts).every(key => job.deletedCounts[key] === job.expectedCounts[key])) {
        for (const id of job.jobIds) production.delete(id);
        cleanupData.delete(job.datasetId);
        job.status = 'succeeded'; job.phase = 'completed'; job.canPause = false; job.completedAt = isoTime(now());
        job.receipt = { cleanupId, jobId: job.jobId, deletedDatasetId: job.datasetId, deletedJobIds: job.jobIds,
          counts: job.expectedCounts, deletedAt: isoTime(now()), reused: false };
        cleanupReceipts.set(job.idempotencyKey, { identity: entry.identity, receipt: job.receipt });
      }
    },
    snapshot: () => ({ sources: cleanupScenario() ? 1 : 0, datasets: cleanupData.size, jobs: production.size,
      playerDays: [...cleanupData.values()].reduce((sum, value) => sum + value.playerDays, 0) }),
    handle(method, url, body) {
      if (!url.pathname.startsWith('/api/player-cards/historical-')) return null;
      if (method !== 'GET') return mutate(method, url, body);
      if (scenario === 'historical-error') return error(503, 'Tarihsel kapsam servisi geçici olarak kullanılamıyor. Yeniden deneyin.');
      if (url.pathname === '/api/player-cards/historical-options') return options(url);
      if (url.pathname === '/api/player-cards/historical-jobs/preview') return preview(url);
      const result = productionRead(url);
      if (result) return result;
      return error(404, 'İstenen tarihsel okuma bulunamadı.');
    },
  };
}
