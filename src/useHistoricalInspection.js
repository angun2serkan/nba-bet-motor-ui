import { useEffect, useRef, useState } from 'react';
import { historicalDatasetMatches, historicalDaysMatch, historicalDayMatches, historicalInspectionDatasetKey,
  historicalInspectionDate, historicalInspectionPage, historicalNumericReady, historicalPlayerDetailMatches,
  historicalPlayerRowMatches, historicalPlayersMatch } from './historicalInspection.js';

const id = value => Number.isSafeInteger(value) && value > 0;
const mismatch = label => `${label} seçilen veri seti, yayın veya kapsamla eşleşmiyor. İnceleme verilerini yenileyin.`;

// Every resource owns its abort/generation boundary. No polling, mutation or implicit latest-version read.
function useHistoricalRead({ resourceKey, enabled, load, validate, label, onLoaded }) {
  const [state, setState] = useState(null), generation = useRef(0), current = useRef(null);
  current.current = { resourceKey, enabled, load, validate, label, onLoaded };
  useEffect(() => {
    const version = ++generation.current;
    if (!enabled) return;
    const controller = new AbortController(), request = current.current;
    const active = () => !controller.signal.aborted && generation.current === version
      && current.current.enabled && current.current.resourceKey === resourceKey;
    setState({ key: resourceKey, value: null, loading: true, error: '' });
    Promise.resolve().then(() => request.load(controller.signal)).then(value => {
      if (!active()) return;
      if (!request.validate(value)) throw new Error(mismatch(request.label));
      setState({ key: resourceKey, value, loading: false, error: '' });
      request.onLoaded?.(value);
    }).catch(error => {
      if (!active() || error.name === 'AbortError') return;
      setState({ key: resourceKey, value: null, loading: false, error: error.message || 'Okuma tamamlanamadı.' });
    });
    return () => controller.abort();
  }, [resourceKey, enabled]);
  const visible = enabled && state?.key === resourceKey ? state : null;
  return { value: visible?.value ?? null, loading: Boolean(enabled && (!visible || visible.loading)), error: visible?.error || '' };
}

export default function useHistoricalInspection({ api, connected, query, onQueryChange, refreshKey = 0, publishedOnly = false, progressive = false }) {
  const [refreshToken, setRefreshToken] = useState(0);
  const latest = useRef(null), connection = useRef({ connected, epoch: 0 }), rejectedPlayer = useRef(null);
  if (connection.current.connected !== connected) connection.current = { connected, epoch: connection.current.epoch + 1 };
  const epoch = `${connection.current.epoch}:${refreshToken}:${refreshKey}`;
  latest.current = { query, onQueryChange };
  const datasetStatus = publishedOnly ? 'published' : query.datasetStatus;
  const listKey = JSON.stringify([epoch, query.seasonEndYear, datasetStatus, query.datasetPage, query.datasetPageSize]);
  const datasetsRead = useHistoricalRead({
    resourceKey: listKey, enabled: connected && (!progressive || !id(query.datasetId)),
    load: signal => api.historicalDatasets({ ...(query.seasonEndYear ? { seasonEndYear: Number(query.seasonEndYear) } : {}),
      ...(datasetStatus ? { status: datasetStatus } : {}), page: query.datasetPage, pageSize: query.datasetPageSize }, signal),
    validate: value => historicalInspectionPage(value) && value.page === query.datasetPage && value.pageSize === query.datasetPageSize
      && value.items.every(row => historicalDatasetMatches(row, row?.datasetId)
        && (!query.seasonEndYear || row.seasonEndYear === Number(query.seasonEndYear)) && (!datasetStatus || row.status === datasetStatus)),
    label: 'Veri seti listesi',
    onLoaded: value => {
      const lastPage = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (value.page > lastPage) latest.current.onQueryChange({ datasetPage: lastPage }, { replace: true });
    },
  });
  const datasetKey = JSON.stringify([epoch, query.datasetId]);
  const datasetRead = useHistoricalRead({
    resourceKey: datasetKey, enabled: connected && id(query.datasetId),
    load: signal => api.historicalDataset(query.datasetId, signal),
    validate: value => historicalDatasetMatches(value, query.datasetId), label: 'Veri seti yanıtı',
  });
  const pinMismatch = datasetRead.value && !historicalDatasetMatches(datasetRead.value, query.datasetId, query.expectedManifestHash);
  const seasonMismatch = publishedOnly && datasetRead.value && query.seasonEndYear
    && datasetRead.value.seasonEndYear !== Number(query.seasonEndYear);
  const dataset = pinMismatch || seasonMismatch ? null : datasetRead.value;
  const inspectable = dataset && dataset.status !== 'deleting' && (!publishedOnly || dataset.status === 'published');
  const versionKey = historicalInspectionDatasetKey(dataset);
  const selectedDay = query.asOfDateExclusive;
  const dateValid = inspectable && historicalInspectionDate(selectedDay) && selectedDay >= dataset.fromDate && selectedDay <= dataset.toDate;
  const daysKey = JSON.stringify([epoch, versionKey, query.dayPage, query.dayPageSize]);

  useEffect(() => {
    if (connected && historicalNumericReady(dataset) && !query.expectedManifestHash
      && latest.current.query.datasetId === dataset.datasetId && !latest.current.query.expectedManifestHash)
      latest.current.onQueryChange({ expectedManifestHash: dataset.manifestHash }, { replace: true });
  }, [connected, dataset, query.expectedManifestHash]);

  const daysRead = useHistoricalRead({
    resourceKey: daysKey, enabled: connected && Boolean(inspectable) && (!progressive || !selectedDay),
    load: signal => api.historicalDatasetDays(dataset.datasetId, { page: query.dayPage, pageSize: query.dayPageSize }, signal),
    validate: value => historicalDaysMatch(value, dataset) && value.days.page === query.dayPage && value.days.pageSize === query.dayPageSize,
    label: 'Maç günü listesi',
    onLoaded: value => {
      const lastPage = Math.max(1, Math.ceil(value.days.total / value.days.pageSize));
      if (value.days.page > lastPage) latest.current.onQueryChange({ dayPage: lastPage }, { replace: true });
    },
  });
  const dayKey = JSON.stringify([epoch, versionKey, selectedDay]);
  const dayRead = useHistoricalRead({
    resourceKey: dayKey, enabled: connected && Boolean(dateValid),
    load: signal => api.historicalDatasetDay(dataset.datasetId, selectedDay, signal),
    validate: value => historicalDayMatches(value, dataset, selectedDay), label: 'Maç günü yanıtı',
  });
  const day = dayRead.value;
  const playersKey = JSON.stringify([dayKey, query.playerFilterId, query.playerPage, query.playerPageSize]);
  const playersRead = useHistoricalRead({
    resourceKey: playersKey, enabled: connected && Boolean(dataset && day),
    load: signal => api.historicalDayPlayers(dataset.datasetId, selectedDay, { page: query.playerPage, pageSize: query.playerPageSize,
      ...(query.playerFilterId ? { playerId: query.playerFilterId } : {}) }, signal),
    validate: value => historicalPlayersMatch(value, dataset, selectedDay)
      && value.players.page === query.playerPage && value.players.pageSize === query.playerPageSize
      && (!query.playerFilterId || value.players.items.every(row => row.playerId === query.playerFilterId)),
    label: 'Oyuncu-gün listesi',
    onLoaded: value => {
      const lastPage = Math.max(1, Math.ceil(value.players.total / value.players.pageSize));
      if (value.players.page > lastPage) latest.current.onQueryChange({ playerPage: lastPage }, { replace: true });
    },
  });
  const playerKey = JSON.stringify([dayKey, query.expectedManifestHash, query.playerId]);
  const numericReady = historicalNumericReady(dataset, query.expectedManifestHash) && Boolean(query.expectedManifestHash);
  const playerRead = useHistoricalRead({
    resourceKey: playerKey, enabled: connected && numericReady && day?.status === 'ready' && id(query.playerId),
    load: signal => api.historicalPlayerDay(dataset.datasetId, selectedDay, query.playerId,
      { expectedManifestHash: query.expectedManifestHash }, signal),
    validate: value => historicalPlayerDetailMatches(value, dataset, selectedDay, query.playerId), label: 'Oyuncu-gün ayrıntısı',
  });
  const selectedRow = playersRead.value?.players.items.find(row => row.playerId === query.playerId);
  const rowMismatch = playerRead.value && selectedRow && (playerRead.value.value.playerDayId !== selectedRow.playerDayId
    || playerRead.value.value.inputHash !== selectedRow.inputHash || playerRead.value.value.resultHash !== selectedRow.resultHash
    || (playerRead.value.value.annualCardId ?? null) !== (selectedRow.annualCardId ?? null)
    || playerRead.value.value.coverageStatus !== selectedRow.coverageStatus
    || playerRead.value.value.includedPlayerGames !== selectedRow.includedPlayerGames
    || playerRead.value.value.excludedPlayerGames !== selectedRow.excludedPlayerGames);
  if (rowMismatch) rejectedPlayer.current = { key: playerKey, value: playerRead.value };
  const playerRejected = rejectedPlayer.current?.key === playerKey && rejectedPlayer.current.value === playerRead.value;

  function selectDataset(row) {
    if (!historicalDatasetMatches(row, row?.datasetId)) return;
    onQueryChange({ datasetId: row.datasetId, expectedManifestHash: row.status === 'published' ? row.manifestHash : '',
      asOfDateExclusive: '', dayPage: 1, playerId: null, playerFilterId: null, playerPage: 1 });
  }
  function selectDay(row) {
    if (!historicalDayMatches(row, dataset)) return;
    onQueryChange({ asOfDateExclusive: row.asOfDateExclusive, playerId: null, playerFilterId: null, playerPage: 1 });
  }
  function selectPlayer(row) {
    if (!day || !historicalPlayerRowMatches(row, dataset)) return;
    onQueryChange({ playerId: row.playerId });
  }
  return {
    datasets: datasetsRead.value, dataset, days: daysRead.value, day, players: playersRead.value, playerDetail: playerRejected ? null : playerRead.value,
    datasetsLoading: datasetsRead.loading, datasetLoading: datasetRead.loading, daysLoading: daysRead.loading,
    dayLoading: dayRead.loading, playersLoading: playersRead.loading, playerLoading: playerRead.loading,
    datasetsError: datasetsRead.error, datasetError: pinMismatch ? 'Seçili veri setinin manifesti bağlantıdaki sabit yayın sürümüyle eşleşmiyor. Başka bir sürüm otomatik seçilmedi.'
      : seasonMismatch ? 'Seçili veri seti arşivde seçilen sezona ait değil. Sezonu veya veri setini değiştirin.' : datasetRead.error,
    daysError: daysRead.error, dayError: selectedDay && inspectable && !dateValid ? 'Seçilen gün veri setinin tarih aralığında olmalıdır.' : dayRead.error,
    playersError: playersRead.error, playerError: playerRejected ? mismatch('Oyuncu-gün satırı') : playerRead.error,
    refresh: () => setRefreshToken(value => value + 1), selectDataset, selectDay, selectPlayer,
  };
}
