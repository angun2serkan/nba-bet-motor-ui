import { useEffect, useState } from 'react';
import { date, integer, number, percent } from '../format.js';
import { paths, routeHref } from '../routes.js';
import { runReasonLabel } from './SecondHalfRunGameResult.jsx';

const baselineLabels = { B0: 'B0 · İlk yarı', B1: 'B1 · Geçmiş rotasyon', B2: 'B2 · Karışım' };
const baselineLabel = value => baselineLabels[value] ?? value ?? '—';
const minutes = seconds => seconds == null ? '—' : number(seconds / 60);
const range = (from, to) => from === to ? date(from) : `${date(from)} – ${date(to)}`;

function ReportTable({ label, headings, rows }) {
  if (!rows.length) return <p className="muted small">Bu bölüm için kayıt bulunamadı.</p>;
  return <div className="table-scroll minutes-reference-table" role="region" aria-label={label} tabIndex={0}>
    <table aria-label={label}>
      <thead><tr>{headings.map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
      <tbody>{rows.map(({ key, cells: [first, ...rest] }) => <tr key={key}>
        <th scope="row">{first}</th>{rest.map((cell, index) => <td key={headings[index + 1]}>{cell}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function ReportDetails({ title, children }) {
  return <details className="source-detail minutes-reference-details">
    <summary>{title}</summary>
    {children}
  </details>;
}

const groupLabels = {
  starter: 'İlk beş', bench: 'Yedek', starter_unknown: 'İlk beş bilgisi bilinmiyor',
  h1_zero: 'İlk yarı süresi sıfır', low_history: 'Beşten az geçmiş maç',
};
const groupLabel = id => groupLabels[id] ?? id;
const reportReasons = {
  game_skipped: 'Maç atlandı', game_failed: 'Maç işlenemedi', game_pending: 'Maç işlemi bekliyor',
  game_predicted: 'Tahmin kaydedildi, skor bekliyor', label_missing: 'Gerçekleşen süre eksik',
  label_review_excluded: 'Gerçekleşen süre inceleme nedeniyle dışlandı', score_provenance_missing: 'Skor kaynağı doğrulanamadı',
  candidate_roster_empty: 'Aday kadro boş', candidate_roster_conflict: 'Aday kadroda kimlik çelişkisi var',
  candidate_actual_missing: 'Aday oyuncunun gerçekleşen süresi eksik', prediction_missing: 'Referans tahmini eksik',
  missing_native_halftime_evidence: 'Devre anında kaydedilmiş box-score yok',
  missing_pregame_roster_evidence: 'Maç öncesi aktif kadro zaman kanıtı yok',
  missing_pregame_depth_chart_evidence: 'Maç öncesi depth chart zaman kanıtı eksik',
  card_inputs_historical_availability_unverified: 'Kart girdilerinin maç anında erişilebilirliği doğrulanmadı',
  card_publication_after_game_start: 'Kart seti maç başlangıcından sonra yayımlandı',
  missing_player_basic_coverage: 'Çeyrek oyuncu box-score kapsamı eksik',
  h2_team_quarter_time_deviation: 'İkinci yarı takım süresi toleransı aşıyor',
};
const fraction = (numerator, denominator) => numerator != null && denominator > 0 ? numerator / denominator : null;
const rosterCapture = window => window.outsideSeconds == null ? null
  : fraction(window.measuredActualSeconds - window.outsideSeconds, window.measuredActualSeconds);

const metricHeadings = ['Skorlanan maç', 'Oyuncu-maç', 'Oyuncu MAE (dk)', 'Maç MAE (dk)', '±2 dk içinde', 'Yanlılık (dk)', 'P90 hata (dk)'];
const metricCells = metric => [integer(metric?.scoredGames), integer(metric?.players), minutes(metric?.maeSeconds),
  minutes(metric?.gameMaeSeconds), percent(metric?.within120Rate), minutes(metric?.biasSeconds), minutes(metric?.p90Seconds)];

function MetricTable({ title, methods = [] }) {
  return <ReportTable label={title} headings={['Referans', ...metricHeadings]}
    rows={methods.map(method => ({ key: method.id, cells: [baselineLabel(method.id), ...metricCells(method)] }))} />;
}

function SliceTable({ slices, title, sliceHeading, label }) {
  return <ReportTable label={title} headings={[sliceHeading, 'Referans', 'Ortak maç', ...metricHeadings]}
    rows={(slices ?? []).flatMap(slice => slice.methods.map(method => ({ key: `${slice.id}-${method.id}`,
      cells: [label(slice.id), baselineLabel(method.id), integer(slice.commonGames), ...metricCells(method)] })))} />;
}

function ReasonCounts({ counts, title }) {
  const entries = Object.entries(counts ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return entries.length > 0 && <ReportDetails title={title}>
    <ul>{entries.map(([code, count]) => <li key={code}>{reportReasons[code] ?? runReasonLabel(code)} · {integer(count)} maç</li>)}</ul>
  </ReportDetails>;
}

function Coverage({ window }) {
  const outsideCommon = window.totalGames == null || window.commonGames == null ? null : window.totalGames - window.commonGames;
  return <>
    <ReportTable label="Maç ve aday kapsamı" headings={['Ölçü', 'Değer']} rows={[
      { key: 'total', cells: ['Kapsamdaki maç', integer(window.totalGames)] },
      { key: 'predicted', cells: ['Tahmini kaydedilen maç', integer(window.predictedGames)] },
      { key: 'skipped', cells: ['Atlanan maç', integer(window.skippedGames)] },
      { key: 'common', cells: ['Ortak skora giren maç', `${integer(window.commonGames)} · ${percent(fraction(window.commonGames, window.totalGames))}`] },
      { key: 'outside-common', cells: ['Ortak skor dışında kalan maç', integer(outsideCommon)] },
      { key: 'outside-measured', cells: ['Aday dışı katılımı ölçülebilen maç', integer(window.outsideMeasuredGames)] },
      { key: 'outside-players', cells: ['Aday dışı oyuncu-maç katılımı', integer(window.outsidePlayerAppearances)] },
      { key: 'outside-minutes', cells: ['Aday dışında kalan ikinci yarı süresi (dk)', minutes(window.outsideSeconds)] },
      { key: 'measured-minutes', cells: ['Aynı maçlarda ölçülen ikinci yarı süresi (dk)', minutes(window.measuredActualSeconds)] },
      { key: 'captured', cells: ['Aday kadronun kapsadığı süre payı', percent(rosterCapture(window))] },
    ]} />
    <ReasonCounts counts={window.exclusions} title="Atlanan veya ortak skora girmeyen maçların nedenleri" />
  </>;
}

function WindowReport({ window, title }) {
  return <div className="minutes-reference-window">
    <p className="muted small">{range(window.fromDate, window.toDate)} · {integer(window.commonGames)} / {integer(window.totalGames)} ortak maç</p>
    <MetricTable title={title} methods={window.methods} />
    <ReportDetails title="Maç kapsamı ve kaçırılan aday süreleri"><Coverage window={window} /></ReportDetails>
    <ReportDetails title="Haftalara göre sonuçlar">
      <SliceTable slices={window.weeks} title="Haftalara göre referans sonuçları" sliceHeading="Hafta başlangıcı" label={date} />
    </ReportDetails>
    <ReportDetails title="Oyuncu gruplarına göre sonuçlar">
      <SliceTable slices={window.groups} title="Oyuncu gruplarına göre referans sonuçları" sliceHeading="Oyuncu grubu" label={groupLabel} />
    </ReportDetails>
  </div>;
}

function ValidationSelection({ validation }) {
  const { selection, preflight } = validation;
  return <section className="minutes-reference-meta">
    <h3>B2 ağırlık seçimi</h3>
    <p className="muted small">{range(selection.fromDate, selection.toDate)} · {integer(selection.commonGames)} ortak maç. Bu blokta seçilen ağırlık sonraki blokta sabit tutuldu.</p>
    <p className="muted small minutes-reference-note">Seçim oyuncu MAE’sine göre yapıldı. Eşitlikte %50’ye yakın olan, yakınlık da eşitse daha düşük ağırlık seçildi.</p>
    <ReportTable label="B2 ağırlık denemeleri" headings={['İlk yarı ağırlığı', 'Seçim', ...metricHeadings]}
      rows={(selection.grid ?? []).map(({ weight, metric }) => ({ key: weight,
        cells: [percent(weight), weight === selection.selectedWeight ? <span className="badge success">Seçildi</span> : '—', ...metricCells(metric)] }))} />
    {preflight && <ReportDetails title="Doğrulama verisinin ön kontrolü">
      <p>{integer(preflight.reconstructionReady)} / {integer(preflight.totalGames)} maç arşiv ön kontrolünü geçti. {integer(preflight.reviewExcluded)} maç inceleme nedeniyle dışlandı.</p>
      <ReasonCounts counts={preflight.reasonCounts} title="Ön kontrol nedenleri" />
    </ReportDetails>}
  </section>;
}

function Acceptance({ acceptance }) {
  return <section className="minutes-reference-meta">
    <h3>Model kabul eşikleri</h3>
    <p className="muted small">Sonraki modelin kabulünde bu sürümde kaydedilen eşikler kullanılacak.</p>
    <ReportTable label="Kayıtlı model kabul eşikleri" headings={['Ölçü', 'Eşik']} rows={[
      { key: 'mae', cells: ['En güçlü referansa göre asgari MAE iyileşmesi', percent(acceptance.minimumMaeImprovementRate)] },
      { key: 'scored', cells: ['Skorlanan maç oranı alt sınırı', percent(acceptance.minimumScoredGameRate)] },
      { key: 'capture', cells: ['Aday kadronun kapsadığı süre payı alt sınırı', percent(acceptance.minimumCapturedSecondsRate)] },
      { key: 'critical-mae', cells: ['Kritik gruplarda izin verilen en büyük MAE artışı (dk)', minutes(acceptance.maximumCriticalGroupMaeIncreaseSeconds)] },
      { key: 'critical-n', cells: ['Kritik grup için asgari oyuncu-maç sayısı', integer(acceptance.minimumCriticalGroupPlayers)] },
      { key: 'ci', cells: ['Eşleştirilmiş maç günü blok güven düzeyi', percent(acceptance.pairedConfidenceLevel)] },
      { key: 'interval', cells: ['Tahmin aralığı hedef kapsaması', percent(acceptance.intervalTargetCoverage)] },
      { key: 'interval-tolerance', cells: ['Aralık kapsam toleransı', acceptance.intervalCoverageTolerance == null
        ? '—' : `±${number(acceptance.intervalCoverageTolerance * 100)} puan`] },
    ]} />
    {acceptance.criticalGroups?.length > 0 && <p className="muted small">Kritik gruplar · {acceptance.criticalGroups.map(groupLabel).join(', ')}</p>}
  </section>;
}

function RunLinks({ report, query, version }) {
  const runIds = report.runIds?.length ? report.runIds : report.runId ? [report.runId] : [];
  return runIds.length > 0 && <ul className="minutes-reference-run-links" aria-label="Kaynak koşuları">
    {runIds.map(runId => <li key={runId}>
      <a href={routeHref(paths.secondHalfMinutes, { ...query, runId, runGameId: null, runGamePage: 1, referenceReportVersion: version })}>
        Koşuyu aç · <code>{runId.slice(0, 8)}</code>
      </a>
    </li>)}
  </ul>;
}

function SavedReferenceReport({ data, query }) {
  const { validation, opening, pilot } = data;
  const { late } = validation;
  return <>
    <p className="muted small minutes-reference-meta">Kayıtlı sürüm <code>{data.version}</code> · Geliştirme ve doğrulama</p>
    <div className="metrics" aria-label="Referans raporu özeti">
      <div><span>En güçlü referans</span><strong>{baselineLabel(data.strongestReference)}</strong></div>
      <div><span>Seçilen B2 ilk yarı ağırlığı</span><strong>{percent(validation.selection.selectedWeight)}</strong></div>
      <div><span>Sonraki blokta ortak maç</span><strong>{integer(late.commonGames)} / {integer(late.totalGames)}</strong></div>
      <div><span>Sonraki blokta aday süre kapsamı</span><strong>{percent(rosterCapture(late))}</strong></div>
    </div>
    <ValidationSelection validation={validation} />
    <section>
      <h3>Sonraki blok karşılaştırması</h3>
      <p className="muted small minutes-reference-note">B0, B1 ve B2 aynı maçlar, adaylar ve gerçekleşen süre kayıtları üzerinden karşılaştırıldı.</p>
      <p className="muted small">Yanlılık, tahmin eksi gerçekleşen süredir. Pozitif değer fazla süre tahmini anlamına gelir.</p>
      <WindowReport window={late} title="Sonraki blokta B0, B1 ve B2" />
    </section>
    {pilot && <ReportDetails title="2023–24 pilot karşılaştırması">
      <RunLinks report={pilot} query={query} version={data.version} />
      <WindowReport window={pilot.window} title="Pilot B0, B1 ve B2 sonuçları" />
    </ReportDetails>}
    {opening && <ReportDetails title="Pilot açılış haftası">
      <RunLinks report={opening} query={query} version={data.version} />
      <WindowReport window={opening.window} title="Açılış haftası referans sonuçları" />
    </ReportDetails>}
    <Acceptance acceptance={data.acceptance} />
    <ReportDetails title="Doğrulama kaynağı ve sürümler">
      <dl className="minutes-run-result-meta">
        <div><dt>Doğrulama koşusu sayısı</dt><dd>{integer(validation.runIds?.length)}</dd></div>
        <div><dt>Kart veri seti</dt><dd>#{validation.datasetId}</dd></div>
        <div><dt>Kart seti manifesti</dt><dd><code className="minutes-preflight-hash">{validation.manifestHash}</code></dd></div>
        <div><dt>Ortak kapsam kimliği</dt><dd><code className="minutes-preflight-hash">{validation.cohortHash}</code></dd></div>
      </dl>
      {validation.runIds?.length > 0 && <ReportDetails title="Doğrulama koşusu kimlikleri">
        <ul>{validation.runIds.map(runId => <li key={runId}><code>{runId}</code></li>)}</ul>
      </ReportDetails>}
    </ReportDetails>
  </>;
}

function useReportRead(api, connected, version, runId) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState(null);
  const key = `${runId ?? version ?? 'latest'}:${revision}`;
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    const read = runId ? api.secondHalfMinutesRunReferenceReport(runId, controller.signal)
      : api.secondHalfMinutesReferenceReport(version, controller.signal);
    read.then(value => {
      if (controller.signal.aborted) return;
      if (runId ? value?.runId !== runId || ![2024, 2025].includes(value.seasonEndYear) || !value.window
        : !value?.version || version && value.version !== version || !value.validation?.selection || !value.validation.late || !value.acceptance) {
        throw new Error('Rapor seçilen sürüm veya koşuyla eşleşmedi.');
      }
      setState({ key, value });
    }).catch(error => { if (!controller.signal.aborted) setState({ key, error }); });
    return () => controller.abort();
  }, [api, connected, key, runId, version]);

  return { current: state?.key === key ? state : null, refresh: () => setRevision(value => value + 1) };
}

function ReportNotice({ error, connected, isRun }) {
  if (!connected) return <p className="muted small" role="status">Raporu okumak için backend bağlantısı gerekiyor.</p>;
  if (!error) return <p className="muted small" role="status">Referans raporu yükleniyor…</p>;
  if (!isRun && error.status === 404) return <p className="muted small" role="status">Bu sürüm için yayımlanmış referans raporu yok.</p>;
  if (isRun && error.status === 409) return <p className="muted small" role="status">Bu koşunun raporu henüz hazır değil. {error.message}</p>;
  return <p className="notice danger" role="alert">{error.message}</p>;
}

function SelectedRunReferenceReport({ api, connected, runId }) {
  const { current, refresh } = useReportRead(api, connected, null, runId);
  const data = connected ? current?.value : null;
  return <section className="minutes-reference-meta" aria-label="Seçili koşunun referans raporu">
    <div className="section-heading"><h3>Seçili koşunun raporu</h3>
      <button className="text-button" type="button" onClick={refresh} disabled={!connected || !current}>Koşu raporunu yenile</button>
    </div>
    {data ? <>
      <p className="muted small">Koşu <code>{runId.slice(0, 8)}</code> · Kart seti #{data.datasetId} · B2 ilk yarı ağırlığı {percent(data.b2Weight)}</p>
      <WindowReport window={data.window} title="Seçili koşunun B0, B1 ve B2 sonuçları" />
      <ReportDetails title="Koşu raporunun kapsam kimliği">
        <dl className="minutes-run-result-meta">
          <div><dt>Kart seti manifesti</dt><dd><code className="minutes-preflight-hash">{data.manifestHash}</code></dd></div>
          <div><dt>Ortak kapsam kimliği</dt><dd><code className="minutes-preflight-hash">{data.cohortHash}</code></dd></div>
        </dl>
      </ReportDetails>
    </> : <ReportNotice error={current?.error} connected={connected} isRun />}
  </section>;
}

export default function SecondHalfReferenceReport({ api, connected, query, headingRef }) {
  const { referenceReportVersion, runId } = query;
  const { current, refresh } = useReportRead(api, connected, referenceReportVersion, null);
  const data = connected ? current?.value : null;
  return <section className="panel minutes-reference-report" aria-labelledby="minutes-reference-title">
    <div className="section-heading"><div>
      <h2 id="minutes-reference-title" ref={headingRef} tabIndex={-1}>Referans raporu</h2>
      <p className="muted small">B2 ağırlık seçimi, karşılaştırma sonuçları ve model kabul eşikleri.</p>
    </div><div className="minutes-run-actions">
      {data && !referenceReportVersion && <a className="text-button" href={routeHref(paths.secondHalfMinutes, { ...query, referenceReportVersion: data.version })}>
        Bu sürümün bağlantısı
      </a>}
      {referenceReportVersion && <a className="text-button" href={routeHref(paths.secondHalfMinutes, { ...query, referenceReportVersion: null })}>Güncel raporu aç</a>}
      <button className="text-button" type="button" onClick={refresh} disabled={!connected || !current}>Raporu yenile</button>
    </div></div>
    {data ? <SavedReferenceReport data={data} query={query} /> : <ReportNotice error={current?.error} connected={connected} />}
    {runId && <SelectedRunReferenceReport key={runId} api={api} connected={connected} runId={runId} />}
  </section>;
}
