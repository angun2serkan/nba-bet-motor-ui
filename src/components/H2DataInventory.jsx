import { useEffect, useId, useRef, useState } from 'react';
import { h2Metric, h2SeasonLabel, h2Timestamp, validH2DataInventory } from '../h2TestDefinitions.js';
import { paths, routeHref } from '../routes.js';
import './h2DataInventory.css';

const pendingKey = 'nba-bet-motor.h2-pending-data-inventory-v1';
const statusNames = { ready: 'Hazır', derivable: 'Türetilecek', attention: 'Kontrol gerekli', unavailable: 'Mevcut değil' };
const questionNames = {
  H01: 'Oyuncunun normal H1/H2 süreleri', H02: 'Süre trendi, rol ve kadro', H03: 'Bu maçın H1 süresindeki sapma',
  H04: 'H1 faulleri', H05: 'H1 performansının bütünü', H06: 'Devre skor farkı ve oyuncu rolü',
};

function InventoryToggle({ title, children, initialOpen = false }) {
  const [open, setOpen] = useState(initialOpen), id = useId();
  return <section className="h2-inventory-group">
    <div className="h2-inventory-group-header"><h4>{title}</h4><button type="button" className="secondary-button" aria-expanded={open} aria-controls={id}
      aria-label={`${title}: ${open ? 'kapat' : 'aç'}`} onClick={() => setOpen(value => !value)}>{open ? 'Kapat' : 'Aç'} <span aria-hidden="true">{open ? '−' : '+'}</span></button></div>
    <div id={id} hidden={!open} className="h2-inventory-group-body">{children}</div>
  </section>;
}

function InventoryCheck({ value }) {
  return <li className="h2-inventory-check">
    <div className="h2-inventory-check-title"><strong>{value.title}</strong><span className={`h2-inventory-status is-${value.status}`}>{statusNames[value.status]}</span></div>
    <p>{value.detail}</p>
    {(value.observedCount != null || value.expectedCount != null) && <p className="h2-inventory-count">Gözlenen: {h2Metric(value.observedCount, 0)}{value.expectedCount != null && <> · Beklenen: {h2Metric(value.expectedCount, 0)}</>}</p>}
    <p className="h2-inventory-source"><span>Kaynak:</span> {value.source}</p>
  </li>;
}

function InventoryScopeTable({ seasons }) {
  const [all, setAll] = useState(false), id = useId(), metrics = seasons[0].metrics;
  function rows(items) {
    return items.map(metric => <tr key={metric.key}><th scope="row">{metric.label}<span>{metric.unit}</span></th>{seasons.map(season => {
      const row = season.metrics.find(item => item.key === metric.key);
      return <td key={season.seasonEndYear}><strong>{h2Metric(row.value, 0)}</strong></td>;
    })}</tr>);
  }
  return <>
    <div className="table-scroll"><table className="games-table h2-inventory-table"><thead><tr><th>Ölçüm</th>{seasons.map(season => <th key={season.seasonEndYear}>{h2SeasonLabel(season.seasonEndYear)}</th>)}</tr></thead>
      <tbody>{rows(metrics.slice(0, 8))}</tbody><tbody id={id} hidden={!all}>{rows(metrics.slice(8))}</tbody>
    </table></div>
    {metrics.length > 8 && <button type="button" className="secondary-button h2-inventory-more" aria-expanded={all} aria-controls={id} onClick={() => setAll(value => !value)}>{all ? 'Ek ölçümleri gizle' : `Diğer ${metrics.length - 8} ölçümü göster`}</button>}
    <InventoryToggle title="Sayıların kapsam açıklamaları">
      <dl className="h2-inventory-metric-notes">{metrics.map(metric => {
        const notes = seasons.map(season => ({ season: season.seasonEndYear, note: season.metrics.find(row => row.key === metric.key).note }));
        const sameNote = new Set(notes.map(row => row.note)).size === 1;
        return <div key={metric.key}><dt>{metric.label}</dt><dd>{sameNote ? notes[0].note || 'Ek açıklama yok.' : notes.map(row => <p key={row.season}><strong>{h2SeasonLabel(row.season)}:</strong> {row.note || 'Ek açıklama yok.'}</p>)}</dd></div>;
      })}</dl>
    </InventoryToggle>
  </>;
}

function InventoryAttention({ findings }) {
  const [all, setAll] = useState(false), id = useId();
  if (!findings.length) return null;
  return <div className="h2-inventory-attention">
    <h3>Önce incelenecek bulgular</h3>
    <p className="h2-inventory-attention-summary">{h2Metric(findings.length, 0)} bulgu kullanım öncesi kontrol gerektiriyor.{findings.length > 2 && ' İlk iki bulgu aşağıda gösteriliyor.'}</p>
    <ul>{findings.slice(0, 2).map(row => <InventoryCheck key={row.id} value={row} />)}</ul>
    {findings.length > 2 && <>
      <ul id={id} hidden={!all}>{findings.slice(2).map(row => <InventoryCheck key={row.id} value={row} />)}</ul>
      <button type="button" className="secondary-button h2-inventory-more" aria-expanded={all} aria-controls={id} onClick={() => setAll(value => !value)}>{all ? 'Ek bulguları gizle' : `Diğer ${findings.length - 2} bulguyu göster`}</button>
    </>}
  </div>;
}

export function H2DataInventoryDetails({ value, reportLink = false }) {
  const seasons = [...value.seasons].sort((a, b) => a.seasonEndYear - b.seasonEndYear);
  const questions = [...new Set(value.fields.map(row => row.question))];
  const issues = value.findings.filter(row => ['attention', 'unavailable'].includes(row.status));
  return <div className="h2-data-inventory-detail">
    <p className="eyebrow">VERİ ENVANTERİ · R02</p>
    <p className="h2-study-purpose">{value.purpose}</p>
    <p className="h2-inventory-timestamp">Envanter tarihi: <strong>{h2Timestamp(value.createdAt)}</strong></p>
    <p className="h2-study-stage-note">Bu kayıt, envanter tarihindeki verilerin arşiv raporudur. Model eğitimi veya tahmin testi değildir. Yeni oyuncu kartı üretilmez; MAE gibi tahmin başarı ölçümleri bu raporda yer almaz.</p>
    {reportLink && <p className="h2-study-links"><a href={routeHref(paths.reports, { reportId: value.id })}>Bu envanter raporunu Reports’ta aç</a></p>}
    <div className="h2-inventory-legend" aria-label="Envanter durumları">
      <span><span className="h2-inventory-status is-ready">Hazır</span> Kaynakta var</span>
      <span><span className="h2-inventory-status is-derivable">Türetilecek</span> Mevcut verilerden hesaplanabilir</span>
      <span><span className="h2-inventory-status is-attention">Kontrol gerekli</span> Kullanımdan önce çözülmeli</span>
      <span><span className="h2-inventory-status is-unavailable">Mevcut değil</span> İlgili kayıt bulunamadı</span>
    </div>
    <InventoryAttention findings={issues} />
    <InventoryToggle title="Sezon bazında sayısal kapsam" initialOpen>
      <p className="form-help">2022–2023 test kapsamı 1 Ocak 2023’te başlar. Arşivde bulunma ile maç öncesinde kullanılabilme ayrı kontrollerdir. Her sayının kapsamı kendi açıklamasında belirtilir.</p>
      <InventoryScopeTable seasons={seasons} />
    </InventoryToggle>
    <InventoryToggle title="Sezonların kaynak ve tarih kontrolleri">
      <p className="form-help">Bir depth chart’ın veya kartın bugün mevcut olması, her geçmiş maç için o gün kullanılabileceğini göstermez. Bu bölüm tarih sınırını ve veri kapsamını birlikte gösterir.</p>
      {seasons.map(season => <InventoryToggle key={season.seasonEndYear} title={h2SeasonLabel(season.seasonEndYear)}><ul className="h2-inventory-checks">{season.checks.map(row => <InventoryCheck key={row.id} value={row} />)}</ul></InventoryToggle>)}
    </InventoryToggle>
    <InventoryToggle title="Altı araştırma sorusunun alan ve kaynak envanteri">
      <p className="form-help">Burada hangi sorunun hangi verilerle inceleneceği gösterilir. İlişkiler, korelasyonlar ve modeldeki ağırlıklar sonraki araştırma adımlarında ölçülecek.</p>
      {questions.map(question => <InventoryToggle key={question} title={`${question} · ${questionNames[question] ?? question}`}><ul className="h2-inventory-checks">{value.fields.filter(row => row.question === question).map(row => <InventoryCheck key={row.id} value={row} />)}</ul></InventoryToggle>)}
    </InventoryToggle>
    <InventoryToggle title="Bütün bulgular ve rapor notları">
      <ul className="h2-inventory-checks">{value.findings.map(row => <InventoryCheck key={row.id} value={row} />)}</ul>
      {value.notes.length > 0 && <ul className="h2-report-notes">{value.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>}
    </InventoryToggle>
  </div>;
}

function pendingInventoryKey() {
  try {
    const key = window.sessionStorage.getItem(pendingKey);
    return typeof key === 'string' && key.length > 0 && key.length <= 160 ? key : null;
  } catch { return null; }
}

export default function H2DataInventory({ api, connected }) {
  const [expanded, setExpanded] = useState(false), [value, setValue] = useState(null);
  const [loading, setLoading] = useState(false), [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(''), [saveError, setSaveError] = useState('');
  const [revision, setRevision] = useState(0), [saved, setSaved] = useState(false);
  const pending = useRef(pendingInventoryKey()), mutation = useRef(false), request = useRef(null);
  const [needsRetry, setNeedsRetry] = useState(Boolean(pending.current));
  const error = saveError || loadError;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!expanded || !connected || mutation.current) return;
    const controller = new AbortController(); setLoading(true); setLoadError('');
    api.h2DataInventory(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (!validH2DataInventory(result)) throw new Error('Veri envanteri beklenen R02 raporuyla eşleşmiyor.');
      setValue(result);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      if (reason.status === 404) setValue(null);
      else setLoadError(reason.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, expanded, revision]);

  async function createInventory() {
    if (mutation.current || !connected || loading) return;
    if (!pending.current) pending.current = globalThis.crypto?.randomUUID?.() ?? `h2-inventory-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try { window.sessionStorage.setItem(pendingKey, pending.current); } catch { /* The in-memory key is stable for retries. */ }
    mutation.current = true; setSaving(true); setSaveError(''); setLoadError(''); setSaved(false); setNeedsRetry(true);
    const controller = new AbortController(); request.current = controller;
    try {
      const result = await api.createH2DataInventory({ idempotencyKey: pending.current }, controller.signal);
      if (controller.signal.aborted) return;
      if (!validH2DataInventory(result)) throw new Error('Envanter yanıtı beklenen R02 raporuyla eşleşmiyor. Aynı isteği yeniden deneyin.');
      setValue(result); setSaved(true); setNeedsRetry(false); pending.current = null;
      try { window.sessionStorage.removeItem(pendingKey); } catch { /* Optional recovery storage. */ }
    } catch (reason) { if (!controller.signal.aborted) setSaveError(reason.message); }
    finally { mutation.current = false; if (!controller.signal.aborted) setSaving(false); }
  }

  return <section className="h2-r00-section" aria-labelledby="h2-r02-title">
    <div className="h2-r00-header"><h3 id="h2-r02-title">R02 — Veri envanteri</h3>
      <button type="button" className="secondary-button h2-r00-toggle" aria-expanded={expanded} aria-controls="h2-r02-content" aria-label={expanded ? 'R02 bölümünü kapat' : 'R02 bölümünü aç'} onClick={() => setExpanded(current => !current)}>{expanded ? 'Kapat' : 'Aç'} <span aria-hidden="true">{expanded ? '−' : '+'}</span></button>
    </div>
    <div id="h2-r02-content" className="h2-r00-content h2-inventory-content" hidden={!expanded}>
      <p className="h2-study-purpose">Maçları, çeyrek verilerini, maç öncesi oyuncu kartlarını, kadroları ve depth chart kaynaklarını dört sezon için incele. Sonuçlar ayrı bir envanter raporu olarak Reports’ta saklanır.</p>
      {!connected && <p className="notice warning">Veri envanterini görmek ve oluşturmak için backend bağlantısı gerekli.</p>}
      <div className="h2-inventory-actions">
        <button type="button" className="primary-button" disabled={!connected || loading || saving} onClick={createInventory}>{saving ? 'Envanter çıkarılıyor…' : needsRetry ? 'Aynı envanter isteğini yeniden dene' : value ? 'Yeni envanter raporu oluştur' : 'Envanteri oluştur'}</button>
        <button type="button" className="secondary-button" disabled={!connected || loading || saving} onClick={() => { setSaved(false); setRevision(current => current + 1); }}>Son kayıtlı envanteri getir</button>
      </div>
      <p className="form-help">Envanter oluşturmak kaynak verilerini değiştirmez. Her yeni istek, o andaki kapsamı yeni bir Reports kaydı olarak saklar.</p>
      {needsRetry && !saving && <p className="notice warning">Önceki isteğin sonucu henüz doğrulanmadı. Yeniden deneme aynı istek anahtarını kullanır; aynı rapor iki kez oluşturulmaz.</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      {loading && <p className="muted small" role="status">Son kayıtlı envanter yükleniyor…</p>}
      {saving && <p className="muted small" role="status">Kaynaklar inceleniyor ve rapor kaydediliyor… Bu işlem bir süre sürebilir.</p>}
      {saved && <p className="notice h2-success" role="status">Veri envanteri Reports’a kaydedildi.</p>}
      {connected && !loading && !value && !error && <p className="empty">Henüz kayıtlı veri envanteri yok. İlk raporu yukarıdaki butonla oluşturabilirsin.</p>}
      {connected && value && <H2DataInventoryDetails key={value.id} value={value} reportLink />}
    </div>
  </section>;
}
