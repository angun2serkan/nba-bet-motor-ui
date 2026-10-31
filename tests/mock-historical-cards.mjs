// Synthetic, GET-only UI fixture: no database, source requests or generated player states.
export function createHistoricalCardsFixture() {
  let scenario = 'historical-ready';
  const state = Object.freeze({ sources: 0, datasets: 0, jobs: 0, playerDays: 0 });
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
        readySourceCount: scenario === 'historical-existing-source' && year === 2026 ? 1 : 0, datasetCount: 0 })),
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
      existingSourceId: scenario === 'historical-existing-source' ? 701 : null, existingSnapshotId: 601,
      inputHash: String(year % 10).repeat(64), errorCode: null,
      message: 'Sezon kapsamı doğrulandı. Ortak ham kaynak açık bir üretim isteğiyle dondurulabilir.',
      warnings: ['Oyuncu-gün kapsamı seçili önceki yayın ve o günden önceki kadro gözlemlerinden kurulur.',
        'İnceleme bekleyen maçlar sayımlardan dışlanır; maç günü ve oyuncu kimlikleri katalogda korunur.'],
    });
    if (scenario === 'historical-delayed-preview') result.delayMs = reference === 2601 ? 1100 : 20;
    return result;
  }
  return {
    reset(control = {}) { if (control.scenario?.startsWith('historical-')) scenario = control.scenario; },
    snapshot: () => ({ ...state }),
    handle(method, url) {
      if (!url.pathname.startsWith('/api/player-cards/historical-')) return null;
      if (method !== 'GET') return error(405, 'Bu fixture yalnız salt okunur tarihsel seçim ve önizlemeyi destekler.');
      if (scenario === 'historical-error') return error(503, 'Tarihsel kapsam servisi geçici olarak kullanılamıyor. Yeniden deneyin.');
      if (url.pathname === '/api/player-cards/historical-options') return options(url);
      if (url.pathname === '/api/player-cards/historical-jobs/preview') return preview(url);
      return error(404, 'İstenen tarihsel okuma bulunamadı.');
    },
  };
}
