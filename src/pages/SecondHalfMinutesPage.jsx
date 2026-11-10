import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Pagination from '../components/Pagination.jsx';
import SecondHalfActuals from '../components/SecondHalfActuals.jsx';
import SecondHalfGameCards from '../components/SecondHalfGameCards.jsx';
import SecondHalfHalftimeInput from '../components/SecondHalfHalftimeInput.jsx';
import SecondHalfReferenceReport from '../components/SecondHalfReferenceReport.jsx';
import SecondHalfRunPanel from '../components/SecondHalfRunPanel.jsx';
import { date, integer, season } from '../format.js';
import './secondHalfMinutes.css';

const scopes = {
  all: 'Normal sezonun tamamı',
  'opening-week': 'Açılış haftası · 24–30 Ekim 2023',
  'opening-game': 'İlk kontrol maçı · Lakers – Nuggets',
};

const reasonLabels = {
  open_review: 'Açık inceleme',
  frozen_review_exclusion: 'Veri setindeki inceleme dışlaması',
  missing_frozen_game: 'Sabit veri setinde maç yok',
  missing_player_basic_coverage: 'Çeyrek oyuncu box-score kapsamı eksik',
  invalid_raw_player_period: 'Çeyrek oyuncu kaydı süre kontrolünden geçmedi',
  unknown_h2_source_tolerance: 'İkinci yarı için kaynak toleransı belirsiz',
  h2_team_quarter_time_deviation: 'İkinci yarı takım süresi toleransı aşıyor',
  missing_card_day: 'Kart setinde hazır maç günü yok',
  card_publication_after_game_start: 'Kart seti maç başlangıcından sonra yayımlandı',
  card_inputs_historical_availability_unverified: 'Kart girdilerinin maç anında erişilebilirliği doğrulanmadı',
  missing_native_halftime_evidence: 'Devre anında kaydedilmiş box-score yok',
  missing_pregame_roster_evidence: 'Maç öncesinden zaman damgalı aktif kadro kaydı yok',
  missing_pregame_depth_chart_evidence: 'Maç öncesi depth chart zaman kanıtı eksik',
};

const evidenceLabels = {
  verified: 'Zamanı doğrulandı',
  unverified: 'Zamanı doğrulanmadı',
  unavailable: 'Kayıt yok',
  season_summary_only: 'Sezon özeti var',
  snapshot_requires_effective_time_check: 'Snapshot var, geçerlilik zamanı doğrulanmalı',
};
const coverageLabels = { available: 'Var', missing: 'Eksik', pending: 'Bekliyor', unavailable: 'Kullanılamıyor', failed: 'Başarısız' };
const reviewLabels = { pending: 'Bekliyor', draft: 'Taslak', approved: 'Onaylandı' };
const evidence = value => evidenceLabels[value] ?? value ?? '—';
const utcTime = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
});
const timestamp = value => value ? `${utcTime.format(new Date(value))} UTC` : '—';
const delta = value => value == null ? '—' : `${value > 0 ? '+' : ''}${integer(value)} sn`;

function scopeGames(games, scope) {
  if (scope === 'opening-game') return games.filter(game => game.gameId === 1231);
  if (scope === 'opening-week') return games.filter(game => game.gameDate >= '2023-10-24' && game.gameDate <= '2023-10-30');
  return games;
}

function summarize(games) {
  const totals = { reconstruction: 0, verified: 0, review: 0, card: 0, nativeH1: 0, roster: 0, depthSummary: 0, depthSnapshot: 0, reasons: {} };
  for (const game of games) {
    if (game.reconstructionPreflightReady) totals.reconstruction++;
    if (game.verifiedReplayReady) totals.verified++;
    if (game.reviewExcluded) totals.review++;
    if (game.cardDayReady) totals.card++;
    if (game.nativeH1ObservedAtUtc) totals.nativeH1++;
    if (game.pregameRosterEvidence === 'verified') totals.roster++;
    if (game.depthSeasonSummaryTeams > 0) totals.depthSummary++;
    if (game.depthPregameSnapshotTeams > 0) totals.depthSnapshot++;
    for (const reason of game.reasonCodes) totals.reasons[reason] = (totals.reasons[reason] ?? 0) + 1;
  }
  return totals;
}

function PeriodTable({ periods }) {
  return <div className="table-scroll"><table aria-label="Takım ve çeyrek kontrolleri">
    <thead><tr><th scope="col">Takım</th><th scope="col">Çeyrek</th><th scope="col">Oyuncu box-score</th>
      <th scope="col">Kaynak</th><th scope="col">Oyuncu satırı / oynayan</th><th scope="col">Kontrol edilen süre</th>
      <th scope="col">3.600 sn’den fark</th><th scope="col">Tolerans</th></tr></thead>
    <tbody>{periods.map(period => <tr key={`${period.side}-${period.quarter}`}>
      <th scope="row">{period.team || (period.side === 'away' ? 'Deplasman' : 'Ev sahibi')}</th>
      <td>Q{period.quarter}</td>
      <td>{coverageLabels[period.coverageState] ?? period.coverageState ?? '—'}</td>
      <td>{period.coverageProvider === 'basketball_reference' ? 'Basketball Reference' : period.coverageProvider ?? '—'}</td>
      <td>{integer(period.rawRows)} / {integer(period.playedRows)}</td>
      <td>{integer(period.validPlayedSeconds)}</td>
      <td>{delta(period.h2DeltaSeconds)}</td>
      <td>{period.h2ToleranceSeconds == null ? '—' : `±${integer(period.h2ToleranceSeconds)} sn`}</td>
    </tr>)}</tbody>
  </table></div>;
}

function GamePreflightDetails({ api, connected, game, report, onChooseGame }) {
  return <div id={`preflight-game-${game.gameId}`}>
    <p className="muted small">Maç #{game.gameId}{game.brefGameId && ` · ${game.brefGameId}`}
      {game.overtimeCount > 0 && ` · ${game.overtimeCount} uzatma`}</p>
    <dl className="minutes-preflight-evidence">
      <div><dt>İnceleme</dt><dd>{reviewLabels[game.reviewStatus] ?? game.reviewStatus ?? 'Kayıt yok'}{game.reviewId && ` · #${game.reviewId}`}</dd></div>
      <div><dt>Kart günü</dt><dd>{game.cardDayReady ? 'Hazır' : 'Eksik'}</dd></div>
      <div><dt>Kart seti yayını</dt><dd>{timestamp(game.cardPublishedAtUtc)}</dd></div>
      <div><dt>Devre box-score gözlemi</dt><dd>{timestamp(game.nativeH1ObservedAtUtc)}</dd></div>
      <div><dt>Aktif kadronun maç öncesi kaydı</dt><dd>{evidence(game.pregameRosterEvidence)}</dd></div>
      <div><dt>Maç öncesi depth chart</dt><dd>{evidence(game.pregameDepthEvidence)}</dd>
        <dd className="muted small">Sezon özeti {game.depthSeasonSummaryTeams}/2 takım · Maç öncesi snapshot {game.depthPregameSnapshotTeams}/2 takım</dd></div>
    </dl>
    <button className="secondary-button" type="button" onClick={() => onChooseGame(game)}>Bu maç için koşu hazırla</button>
    {game.reasonCodes.length > 0 && <details>
      <summary>Neden kodları · {game.reasonCodes.length}</summary>
      <ul className="minutes-preflight-reasons">{game.reasonCodes.map(reason => <li key={reason}>{reasonLabels[reason] ?? reason} <code>{reason}</code></li>)}</ul>
    </details>}
    <PeriodTable periods={game.periods} />
    <SecondHalfHalftimeInput api={api} connected={connected} game={game} report={report} />
    <SecondHalfGameCards api={api} connected={connected} game={game} report={report} />
    <SecondHalfActuals api={api} connected={connected} game={game} report={report} />
  </div>;
}

export default function SecondHalfMinutesPage({ api, connected, query, onQueryChange }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [selectedGameId, setSelectedGameId] = useState(null);
  const [runGame, setRunGame] = useState(null);
  const runHeading = useRef(null);
  const referenceHeading = useRef(null);
  const preflightHeading = useRef(null);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    api.secondHalfMinutesPreflight(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (data?.seasonEndYear !== 2024 || !Array.isArray(data.games)) throw new Error('2023–24 pilotunun ön kontrol yanıtı okunamadı.');
      setError('');
      setReport(data);
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [api, connected, revision]);

  const games = useMemo(() => report ? scopeGames(report.games, query.preflightScope) : [], [report, query.preflightScope]);
  const totals = useMemo(() => summarize(games), [games]);
  const pageSize = query.pageSize;
  const page = Math.min(query.page, Math.max(1, Math.ceil(games.length / pageSize)));
  const visibleGames = games.slice((page - 1) * pageSize, page * pageSize);
  const loading = connected && !report && !error;
  const changeSelection = patch => {
    setSelectedGameId(null);
    onQueryChange(patch);
  };
  const refresh = () => {
    setError('');
    setReport(null);
    setSelectedGameId(null);
    setRevision(value => value + 1);
  };

  const prepareGame = game => {
    setRunGame(current => ({ game, revision: (current?.revision ?? 0) + 1 }));
    runHeading.current?.focus();
  };

  return <>
    <SecondHalfRunPanel api={api} connected={connected} query={query} onQueryChange={onQueryChange}
      report={report} gameSelection={runGame} headingRef={runHeading} onPreflight={() => preflightHeading.current?.focus()}
      onReferenceReport={() => referenceHeading.current?.focus()} />
    <SecondHalfReferenceReport api={api} connected={connected} query={query} headingRef={referenceHeading} />
    <section className="panel minutes-preflight" aria-labelledby="minutes-preflight-title" aria-busy={loading}>
    <div className="section-heading"><div>
      <h2 id="minutes-preflight-title" ref={preflightHeading} tabIndex={-1}>İkinci yarı süreleri · Veri ön kontrolü</h2>
      <p className="muted small">2023–24 normal sezon pilotunda çeyrek kayıtlarını ve maç anına ait kaynak kanıtını inceleyin.</p>
    </div><button className="text-button" type="button" onClick={refresh} disabled={!connected || loading}>Ön kontrolü yenile</button></div>
    {loading && <p className="empty" role="status">Ön kontrol yükleniyor…</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
    {report && <>
      <div className="review-filters minutes-preflight-filters">
        <label>Maç kapsamı<select value={query.preflightScope} onChange={event => changeSelection({ preflightScope: event.target.value, page: 1 })}>
          {Object.entries(scopes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <div className="muted small">{season(report.seasonEndYear)} · Kart veri seti #{report.datasetId}
          <details><summary>Yayın manifesti</summary><code className="minutes-preflight-hash">{report.manifestHash}</code></details>
        </div>
      </div>
      <div className="metrics" aria-label="Seçili kapsam özeti">
        <div><span>Maç</span><strong>{integer(games.length)}</strong></div>
        <div><span>Rekonstrüksiyon ön kontrolü geçti</span><strong>{integer(totals.reconstruction)}</strong></div>
        <div><span>Zamanı doğrulanmış replay’e uygun</span><strong>{integer(totals.verified)}</strong></div>
        <div><span>Açık inceleme nedeniyle dışlanan</span><strong>{integer(totals.review)}</strong></div>
      </div>
      <p className="muted small">Hazır kart günü bulunan {integer(totals.card)} maç · Devrede kaydedilmiş box-score bulunan {integer(totals.nativeH1)} maç</p>
      <p className="muted small">Maç öncesi kadrosu zamanlı kanıtla doğrulanan {integer(totals.roster)} maç · Depth chart sezon özeti bulunan {integer(totals.depthSummary)} maç · Maç öncesi depth chart snapshot’ı bulunan {integer(totals.depthSnapshot)} maç</p>
      <p className="muted small">Arşiv box-score’undaki maç kadrosu ve çeyrek katılımı arşivden devreyi kurmak için kullanılabilir. Zamanı doğrulanmış replay, bilgilerin devrede erişilebilir olduğunu gösteren kaynak kaydı da gerektirir.</p>
      <p className="muted small">Basketball Reference Q3 ve Q4 takım süreleri için pilot ön kontrol eşiği ±{integer(report.roundingToleranceSeconds)} saniye.</p>
      {Object.keys(totals.reasons).length > 0 && <details className="source-detail">
        <summary>Seçili kapsamdaki nedenler</summary>
        <ul>{Object.entries(totals.reasons).map(([reason, count]) => <li key={reason}>{reasonLabels[reason] ?? reason} · {integer(count)} maç</li>)}</ul>
      </details>}
      {visibleGames.length > 0 && <div className="table-scroll"><table className="games-table minutes-preflight-games" aria-label="Maç ön kontrol sonuçları">
        <thead><tr><th scope="col">NBA maç günü</th><th scope="col">Maç</th><th scope="col">Çeyrek kapsamı</th>
          <th scope="col">Rekonstrüksiyon</th><th scope="col">Doğrulanmış replay</th><th scope="col">Ayrıntı</th></tr></thead>
        <tbody>{visibleGames.map(game => {
          const expanded = selectedGameId === game.gameId;
          return <Fragment key={game.gameId}><tr>
            <td>{date(game.gameDate)}</td><th scope="row">{game.awayTeam || '—'} – {game.homeTeam || '—'}</th>
            <td>{game.coverageAvailableSlots}/8 var <span className="muted">· {game.validRawSlots}/8 geçerli</span></td>
            <td><span className={`badge ${game.reconstructionPreflightReady ? 'success' : 'warning'}`}>{game.reconstructionPreflightReady ? 'Ön kontrol geçti' : 'Ön kontrol engelli'}</span></td>
            <td><span className={`badge ${game.verifiedReplayReady ? 'success' : 'neutral'}`}>{game.verifiedReplayReady ? 'Uygun' : 'Kapsam dışında'}</span></td>
            <td><button className="small-button" type="button" aria-expanded={expanded} aria-controls={expanded ? `preflight-game-${game.gameId}` : undefined}
              aria-label={`${game.awayTeam || 'Deplasman'} – ${game.homeTeam || 'Ev sahibi'} maç ayrıntıları`}
              onClick={() => setSelectedGameId(expanded ? null : game.gameId)}>{expanded ? 'Kapat' : 'Göster'}</button></td>
          </tr>{expanded && <tr><td colSpan={6}><GamePreflightDetails api={api} connected={connected} game={game} report={report} onChooseGame={prepareGame} /></td></tr>}</Fragment>;
        })}</tbody>
      </table></div>}
      {!visibleGames.length && <p className="empty">Seçili kapsamda maç kaydı yok.</p>}
      <Pagination data={{ total: games.length, page, pageSize }} loading={loading}
        onPage={next => changeSelection({ page: next })} onPageSize={size => changeSelection({ pageSize: size, page: 1 })} />
    </>}
    </section>
  </>;
}
