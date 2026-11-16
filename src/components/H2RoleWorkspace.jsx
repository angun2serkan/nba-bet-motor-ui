import { useEffect, useRef, useState } from 'react';
import H2RoleReport from './H2RoleReport.jsx';
import { activeRoleJob, roleBand, validRoleJob, validRoleReport } from '../h2Roles.js';
import { h2Timestamp } from '../h2TestDefinitions.js';
import { snapshotStatus } from '../h2Snapshots.js';
import { paths, routeHref } from '../routes.js';
import './h2Role.css';

import H2TrendReport from './H2TrendReport.jsx';
import H2PerformanceReport from './H2PerformanceReport.jsx';
import { performanceSettings, performanceWindows, validPerformanceJob, validPerformanceReport } from '../h2Performance.js';
import H2FoulReport from './H2FoulReport.jsx';
import { foulSettings, validFoulJob, validFoulReport } from '../h2Fouls.js';
import H2DeviationReport from './H2DeviationReport.jsx';
import { deviationType, marginType, deviationSettings, validDeviationJob, validDeviationReport } from '../h2Deviations.js';
import { analysisSettings, validTrendReport } from '../h2Trends.js';

const studies = {
  R04: {
    title: 'İlk yarı süresine göre ikinci yarı beklentisi', apiName: 'Role', job: validRoleJob, report: validRoleReport, Report: H2RoleReport,
    purpose: 'Oyuncunun bugünkü ilk yarı süresine yakın geçmiş maçlarında ikinci yarıda kaç dakika oynadığını incele. Analiz son yayımlanan dört sezonluk R03 kaydını kullanır.',
  },
  R05: {
    title: 'Süre trendi, rol değişimi ve kadro eksikleri', apiName: 'Trend', job: validRoleJob, report: validTrendReport, Report: H2TrendReport,
    purpose: 'Son maçlardaki süre değişimini, pozisyonundaki eksikleri ve transfer sonrası rolü incele. Farklı yaklaşımların H2 tahmin hatasını aynı maçlarda karşılaştır.',
  },
  R06: {
    title: 'H1 sapması, çeyrek süreleri ve hata yönü', apiName: 'Deviation', job: validDeviationJob,
    purpose: 'Her koşu iki rapor üretir. İlkinde oyuncu gruplarındaki R05 hatalarını, H1 sapmasını ve Q1/Q2 kullanımını incele. İkincisinde R05’in süreyi hangi devre skor farklarında fazla veya az tahmin ettiğini gör.',
  },
  R08: {
    title: 'İlk yarı performansı ve ikinci yarı süresi', apiName: 'Performance', job: validPerformanceJob, report: validPerformanceReport, Report: H2PerformanceReport,
    purpose: 'Oyuncunun ilk yarı istatistiklerini oynadığı süreye göre beklenen değerlerle karşılaştır. Hangi istatistiklerin ikinci yarı süre tahminini iyileştirdiğini incele.',
  },
  R07: {
    title: 'İlk yarı faulleri ve ikinci yarı süresi', apiName: 'Foul', job: validFoulJob, report: validFoulReport, Report: H2FoulReport,
    purpose: 'Benzer ilk yarı süresi ve rolü olan oyuncularda 1 ve 3 faulle devreye girenlerin ikinci yarı sürelerini karşılaştır. Faul bilgisini ekleyince tahmin hatasının hangi devre farklarında değiştiğini incele.',
  },
};
function settings(step, values) {
  if (step === 'R08') return performanceSettings(values.cardWindow);
  if (step === 'R07') return foulSettings(values.h1BandMinutes);
  if (step === 'R06') return deviationSettings(values.historyWindow, values.minGames);
  return analysisSettings(values.toleranceSeconds / 60, values.minGames, step === 'R05', values.peerWeight);
}
function pendingRequest(key, step) {
  try {
    const request = JSON.parse(sessionStorage.getItem(key));
    return request?.idempotencyKey && settings(step, request) ? request : null;
  } catch { return null; }
}
function remember(pendingKey, request) {
  try {
    if (request) sessionStorage.setItem(pendingKey, JSON.stringify(request));
    else sessionStorage.removeItem(pendingKey);
  } catch { /* In-memory retry remains available. */ }
}
function validateJob(validator, value, id) {
  if (!validator(value, id)) throw new Error('Analiz kaydı seçilen çalışmayla eşleşmiyor.');
  return value;
}

function PublishedDeviations({ job }) {
  const [open, setOpen] = useState(null);
  return <>{[
    [job.reportId, job.report, deviationType, 'H1 sapması ve oyuncu grupları', 'H1 sapması raporunu Reports’ta aç'],
    [job.marginReportId, job.marginReport, marginType, 'Devre skor farkına göre hata', 'Devre skor farkı raporunu Reports’ta aç'],
  ].map(([id, report, type, label, link]) => <div key={type} className="h2-deviation-publication">
    <button type="button" className="secondary-button" aria-expanded={open === type} aria-controls={'h2-result-' + type}
      onClick={() => setOpen(open === type ? null : type)}>{label}</button>
    <div id={'h2-result-' + type} hidden={open !== type}>{open === type && (id && report?.reportType === type && validDeviationReport(report, id)
      ? <H2DeviationReport key={id} value={report} /> : <p className="empty">Sonuçları Reports’ta inceleyebilirsin.</p>)}</div>{id && <a href={routeHref(paths.reports, { reportId: id })}>{link}</a>}
  </div>)}</>;
}

function AnalysisControls({ api, step }) {
  const { apiName, job: validator, report: validReport, Report, purpose } = studies[step];
  const trend = step === 'R05', deviation = step === 'R06', foul = step === 'R07', performance = step === 'R08';
  const pendingKey = 'nba.h2.' + step.toLowerCase() + '.pending';
  const latest = api['latestH2' + apiName], get = api['h2' + apiName];
  const create = api['createH2' + apiName], cancelRun = api['cancelH2' + apiName];
  const [pending, setPending] = useState(() => pendingRequest(pendingKey, step));
  const [cardWindow, setCardWindow] = useState(pending?.cardWindow ?? 'all');
  const [foulBand, setFoulBand] = useState(String(pending?.h1BandMinutes ?? 2));
  const [historyWindow, setHistoryWindow] = useState(String(pending?.historyWindow ?? 10));
  const [band, setBand] = useState(String((pending?.toleranceSeconds ?? 60) / 60));
  const [min, setMin] = useState(String(pending?.minGames ?? 5));
  const [job, setJob] = useState(null), [initializing, setInitializing] = useState(true);
  const [refresh, setRefresh] = useState(0), [error, setError] = useState(''), [posting, setPosting] = useState(false);
  const write = useRef(null);
  const [weight, setWeight] = useState(String(pending?.peerWeight ?? 5));
  const config = settings(step, { cardWindow, h1BandMinutes: foulBand, historyWindow, minGames: min, toleranceSeconds: band.trim() ? Number(band) * 60 : NaN, peerWeight: weight });
  useEffect(() => () => write.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    setInitializing(true); setError('');
    latest(controller.signal).then(data => {
      if (!controller.signal.aborted) setJob(validateJob(validator, data));
    }).catch(err => {
      if (controller.signal.aborted) return;
      if (err.status === 404) setJob(null);
      else setError(err.message);
    }).finally(() => { if (!controller.signal.aborted) setInitializing(false); });
    return () => controller.abort();
  }, [api, refresh]);
  useEffect(() => {
    if (!activeRoleJob(job) || posting || initializing) return;
    const controller = new AbortController(), id = job.id;
    let timer;
    async function poll() {
      try {
        const next = validateJob(validator, await get(id, controller.signal), id);
        if (controller.signal.aborted) return;
        setJob(next); setError('');
        if (activeRoleJob(next)) timer = setTimeout(poll, 1600);
      } catch (err) { if (!controller.signal.aborted) setError(err.message); }
    }
    timer = setTimeout(poll, 750);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [api, job?.id, job?.status, posting, initializing]);

  async function submit(cancel = false) {
    if (write.current || (!cancel && !pending && !config)) return;
    const controller = new AbortController();
    write.current = controller; setPosting(true); setError('');
    try {
      if (cancel) {
        const next = validateJob(validator, await cancelRun(job.id, controller.signal), job.id);
        if (!controller.signal.aborted) setJob(next);
      } else {
        const request = pending || { ...config, idempotencyKey: crypto.randomUUID() };
        remember(pendingKey, request); setPending(request);
        const next = validateJob(validator, await create(request, controller.signal));
        if (controller.signal.aborted) return;
        if (Object.keys(request).some(key => key !== 'idempotencyKey' && next[key] !== request[key]))
          throw new Error('Kaydedilen analiz ayarları istekle eşleşmiyor.');
        setJob(next); setPending(null); remember(pendingKey, null);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.message);
        if (!cancel && [400,404,409].includes(err.status)) { setPending(null); remember(pendingKey, null); }
      }
    } finally { write.current = null; if (!controller.signal.aborted) setPosting(false); }
  }
  const occupied = initializing || posting || activeRoleJob(job);
  return <>
    <p className="h2-study-purpose">{purpose}</p>
    <form onSubmit={e => { e.preventDefault(); submit(); }}><fieldset className="h2-snapshot-form" disabled={occupied || !!pending}>
      <legend>Yeni analiz ayarları</legend><div className="h2-role-fields">
        {performance ? <label>Kişisel performans geçmişi<select value={cardWindow} aria-label="Kişisel performans geçmişi" onChange={e => setCardWindow(e.target.value)}>
          {Object.entries(performanceWindows).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select></label> : foul ? <label>Benzer H1 süre aralığının genişliği (dk)<input type="number" min="1" max="6" step="1" value={foulBand} onChange={e => setFoulBand(e.target.value)} required /></label> : <>
        <label>{deviation ? 'Oyuncu geçmişi (son maç sayısı)' : 'H1 yakınlığı (± dakika)'}{deviation ? <input type="number" min="2" max="82" step="1" value={historyWindow} onChange={e => setHistoryWindow(e.target.value)} required /> : <input type="number" min="0" max="24" step="any" value={band} onChange={e => setBand(e.target.value)} required />}</label>
        <label>{deviation ? 'H1 sapması için en az geçmiş maç' : 'En az benzer maç'}<input type="number" min={deviation ? 2 : 1} max={deviation ? historyWindow : 82} step="1" value={min} onChange={e => setMin(e.target.value)} required /></label>
        </>}
        {trend && <label>Benzer roldeki oyuncuların ağırlığı (maç)<input type="number" min="1" max="82" step="1" value={weight} onChange={e => setWeight(e.target.value)} required /></label>}
      </div>{trend && <p className="form-help">Ağırlık 5 ise oyuncunun yeni takımda 5 benzer maçı olduğunda kendi ortalaması ve benzer roldeki oyuncuların ortalaması eşit ağırlık alır.</p>}
      <p className="form-help">{performance ? 'Dört dönem birlikte seçilirse model sezon içi ve son 5, 10, 20 maçtaki üretimi tek tahminde kullanır. Tek bir dönemle yeni analiz de başlatabilirsin.' : foul ? 'Bu ayar, 1 ve 3 faullü oyuncuları karşılaştırırken yakın ilk yarı sürelerini aynı grupta toplar. Örneğin 2 dakika seçimi 10:01–12:00 oynayanları bir araya getirir. Tahmin yöntemleri her genişlikte aynı kalır.' : deviation ? 'Geçmiş ortalama, oyuncunun bu takımdaki önceki maçlarından hesaplanır. Skor farkı raporu aynı R05 tahminlerini kullanır.' : 'H1’i 0:00 olan oyuncu yalnız H1’i 0:00 olan geçmiş maçlarla eşleşir.'}</p>
      {!config && <p className="notice warning">{foul ? 'Süre aralığı için 1–6 arasında tam dakika gir.' : deviation ? 'Geçmiş pencere 2–82 maç olmalı. Asgari maç sayısı en az 2 olmalı ve pencereyi aşmamalı.' : 'H1 yakınlığını 0–24 dakika arasında tam saniyeye karşılık gelecek şekilde, maç cinsinden değerleri 1–82 arasında gir.'}</p>}
    </fieldset><div className="h2-inventory-actions">
      <button className="primary-button" type="submit" disabled={posting || initializing || (!pending && (!config || activeRoleJob(job)))}>{posting ? 'İstek gönderiliyor…' : pending ? 'Aynı isteği yeniden dene' : 'Dört sezonu analiz et'}</button>
      <button type="button" className="secondary-button" disabled={posting || initializing} onClick={() => setRefresh(v => v + 1)}>Son çalışmayı yenile</button>
    </div></form>
    {error && <p className="notice danger" role="alert">{error}</p>}
    {initializing && <p role="status" className="muted small">Son analiz okunuyor…</p>}
    {!initializing && !error && !job && <p className="empty">Henüz kaydedilmiş {step} analizi yok.</p>}
    {job && <section className="h2-snapshot-job" aria-label={'Son ' + step + ' analizi'}><div className="section-heading"><div><h4>Son analiz</h4><p className="form-help">{h2Timestamp(job.createdAt)} · {performance ? performanceWindows[job.cardWindow] : foul ? 'Benzer H1 aralığı ' + job.h1BandMinutes + ' dk' : (deviation ? 'Son ' + job.historyWindow + ' maç' : roleBand(job.toleranceSeconds)) + ' · en az ' + job.minGames + ' maç'}</p></div>
      <strong role="status">{snapshotStatus[job.status]}</strong></div>
      {activeRoleJob(job) && <><p role="status">{job.processedSeasons} / {job.totalSeasons} sezon tamamlandı</p><progress aria-label="Analiz edilen sezonlar" value={job.processedSeasons} max={job.totalSeasons} /><button className="secondary-button" disabled={posting} onClick={() => submit(true)}>Analizi iptal et</button></>}
      {job.error && <p className="notice danger" role="alert">{job.error}</p>}
      {job.status === 'completed' && deviation && <PublishedDeviations job={job} />}
      {job.status === 'completed' && !deviation && <><p><a href={routeHref(paths.reports, { reportId: job.reportId || job.id })}>{step} raporunu Reports’ta aç</a></p>
        {validReport(job.report, job.id) ? <Report key={job.id} value={job.report} api={api} /> : <p className="notice warning">Sonuçları kayıtlı raporda inceleyebilirsin.</p>}</>}
    </section>}
  </>;
}

export default function H2RoleWorkspace({ api, connected, step = 'R04' }) {
  const headingId = 'h2-' + step.toLowerCase() + '-heading';
  const contentId = 'h2-' + step.toLowerCase() + '-content';
  const [open, setOpen] = useState(false);
  return <section className="h2-r00-section" aria-labelledby={headingId}><div className="h2-r00-header">
    <h3 id={headingId}>{step} — {studies[step].title}</h3>
    <button type="button" className="secondary-button h2-r00-toggle" aria-label={step + (open ? ' bölümünü kapat' : ' bölümünü aç')} aria-expanded={open} aria-controls={contentId} onClick={() => setOpen(v => !v)}>{open ? 'Kapat' : 'Aç'} <span aria-hidden="true">{open ? '−' : '+'}</span></button>
  </div><div hidden={!open} id={contentId} className="h2-r00-content">{open && (connected ? <><div className="h2-study-links"><a href={routeHref(paths.h2Comparisons, { step })}>{step} için dört modeli karşılaştır</a></div><AnalysisControls api={api} step={step} /></> : <p className="notice warning">Analiz için backend bağlantısı gerekli.</p>)}</div></section>;
}
