import { useEffect, useRef, useState } from 'react';
import Pagination from './Pagination.jsx';
import { H2DefinitionDetails, H2StudyModal } from './H2StudyShared.jsx';
import { h2CardWindowLabel, h2DefinitionErrors, h2DefinitionRequest, h2ModelNames, h2Timestamp, validH2Definition, validH2Options, validH2Page } from '../h2TestDefinitions.js';

const pendingKey = 'nba-bet-motor.h2-pending-test-definition-v1';
const initialDraft = { title: '', purpose: '', model: 'catboost', cardWindow: 10 };
const newKey = () => globalThis.crypto?.randomUUID?.() ?? `h2-${Date.now()}-${Math.random().toString(36).slice(2)}`;
function readPending() {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(pendingKey));
    return value && typeof value.fingerprint === 'string' && typeof value.body?.idempotencyKey === 'string' ? value : null;
  } catch { return null; }
}

function DefinitionModal({ api, connected, id, onClose }) {
  const [value, setValue] = useState(null), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  useEffect(() => {
    setValue(null); setError('');
    if (!id || !connected) return;
    const controller = new AbortController();
    api.h2TestDefinition(id, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        if (!validH2Definition(result) || result.id !== id) throw new Error('Test tanımı istenen kayıtla eşleşmiyor.');
        setValue(result);
      }
    }).catch(reason => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [api, connected, id, revision]);
  return <H2StudyModal open={Boolean(id)} title={value?.id === id ? value.title : 'Test tanımı'} id="h2-definition-dialog" onClose={onClose}>
    {!connected ? <p className="notice warning">Test tanımını görüntülemek için backend bağlantısı gerekli.</p> : error ? <div className="notice danger" role="alert">{error} <button className="text-button" onClick={() => setRevision(value => value + 1)}>Yeniden dene</button></div>
      : value?.id === id ? <H2DefinitionDetails value={value} /> : <p className="empty" role="status">Test tanımı yükleniyor…</p>}
  </H2StudyModal>;
}

export default function H2TestDefinitions({ api, connected, query, onQueryChange }) {
  const pending = useRef(readPending());
  const [draft, setDraft] = useState(() => pending.current ? { ...initialDraft, ...pending.current.body } : initialDraft);
  const [options, setOptions] = useState(null), [optionsError, setOptionsError] = useState('');
  const [list, setList] = useState(null), [listError, setListError] = useState(''), [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false), [saveError, setSaveError] = useState(''), [saved, setSaved] = useState('');
  const [errors, setErrors] = useState({}), [revision, setRevision] = useState(0), [optionsRevision, setOptionsRevision] = useState(0);
  const request = useRef(null), mutation = useRef(false);
  const currentList = list?.page === query.page && list?.pageSize === query.pageSize ? list : null;
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    setOptions(null); setOptionsError('');
    if (!connected) return;
    const controller = new AbortController();
    api.h2TestOptions(controller.signal).then(value => {
      if (!controller.signal.aborted) {
        if (!validH2Options(value)) throw new Error('Test seçeneklerinin sürümü beklenen R01 kurallarıyla eşleşmiyor.');
        setOptions(value);
      }
    }).catch(error => { if (!controller.signal.aborted) setOptionsError(error.message); });
    return () => controller.abort();
  }, [api, connected, optionsRevision]);

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController(); setLoading(true); setListError('');
    api.h2TestDefinitions({ page: query.page, pageSize: query.pageSize }, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (!validH2Page(value, query.page, query.pageSize, validH2Definition)) throw new Error('Kayıtlı test tanımları beklenen sayfayla eşleşmiyor.');
      const lastPage = Math.max(1, Math.ceil(value.total / value.pageSize));
      if (query.page > lastPage) { onQueryChange({ page: lastPage }, { replace: true }); return; }
      setList(value);
    }).catch(error => { if (!controller.signal.aborted) setListError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, connected, query.page, query.pageSize, revision, onQueryChange]);

  function edit(key, value) {
    setDraft(current => ({ ...current, [key]: value })); setSaved(''); setSaveError('');
    setErrors(current => ({ ...current, [key]: '' }));
  }

  async function save(event) {
    event.preventDefault();
    if (mutation.current || !options || !connected) return;
    const invalid = h2DefinitionErrors(draft); setErrors(invalid); setSaved(''); setSaveError('');
    if (Object.keys(invalid).length) return;
    const settings = h2DefinitionRequest(draft), fingerprint = JSON.stringify(settings);
    if (pending.current?.fingerprint !== fingerprint) pending.current = { fingerprint, body: { ...settings, idempotencyKey: newKey() } };
    try { window.sessionStorage.setItem(pendingKey, JSON.stringify(pending.current)); } catch { /* The backend key remains stable for retries in this page. */ }
    mutation.current = true; setSaving(true);
    const controller = new AbortController(); request.current = controller;
    try {
      const value = await api.createH2TestDefinition(pending.current.body, controller.signal);
      if (controller.signal.aborted) return;
      if (!validH2Definition(value) || value.title !== settings.title || value.purpose !== settings.purpose || value.model !== settings.model || value.cardWindow !== settings.cardWindow)
        throw new Error('Kayıt yanıtı beklenen test tanımıyla eşleşmiyor. Aynı isteği yeniden deneyin.');
      try { window.sessionStorage.removeItem(pendingKey); } catch { /* Optional request recovery storage. */ }
      pending.current = null; setSaved(`“${value.title}” test tanımı kaydedildi.`); setDraft({ ...initialDraft, model: value.model, cardWindow: value.cardWindow });
      setRevision(value => value + 1); onQueryChange({ page: 1, testDefinitionId: value.id });
    } catch (error) { if (!controller.signal.aborted) setSaveError(error.message); }
    finally { mutation.current = false; if (!controller.signal.aborted) setSaving(false); }
  }

  return <>
    <section className="h2-test-create" aria-labelledby="h2-test-create-title">
      <div className="section-heading"><div><h3 id="h2-test-create-title">Yeni test tanımı</h3><p className="muted small">Neyi karşılaştıracağını ve kullanılacak ayarları kaydet.</p></div></div>
      <p className="h2-study-stage-note">Bu aşamada test tanımı saklanır. Eğitim ve test çalıştırma sonraki geliştirme adımlarında eklenecek; sonuç raporları testler çalıştırıldığında oluşacak.</p>
      {!connected && <p className="notice warning">Test tanımı kaydetmek ve kayıtları görmek için backend bağlantısı gerekli.</p>}
      {optionsError && <p className="notice danger" role="alert">Test seçenekleri okunamadı. {optionsError} <button className="text-button" onClick={() => setOptionsRevision(value => value + 1)}>Yeniden dene</button></p>}
      {connected && !options && !optionsError && <p className="muted small" role="status">Test seçenekleri yükleniyor…</p>}
      <form onSubmit={save} noValidate>
        <fieldset disabled={!connected || !options || saving} className="h2-test-fields">
          <label className="h2-test-title-field">Test başlığı<input value={draft.title} maxLength={160} onChange={event => edit('title', event.target.value)} placeholder="Örn. CatBoost — Son 10 maç" aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? 'h2-test-title-error' : undefined} />{errors.title && <span className="h2-field-error" id="h2-test-title-error">{errors.title}</span>}</label>
          <label><span id="h2-test-model-label">Model</span><select aria-labelledby="h2-test-model-label" value={draft.model} onChange={event => edit('model', event.target.value)}>{Object.entries(h2ModelNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>{errors.model && <span className="h2-field-error">{errors.model}</span>}</label>
          <label><span id="h2-test-window-label">Kart penceresi</span><select aria-labelledby="h2-test-window-label" value={draft.cardWindow} onChange={event => edit('cardWindow', Number(event.target.value))}>{[5, 10, 20, 0].map(value => <option key={value} value={value}>{h2CardWindowLabel(value)}</option>)}</select>{errors.cardWindow && <span className="h2-field-error">{errors.cardWindow}</span>}</label>
          <label className="h2-test-purpose-field">Testin amacı<textarea value={draft.purpose} maxLength={4000} rows={3} onChange={event => edit('purpose', event.target.value)} placeholder="Bu testte neyi araştırıyor veya karşılaştırıyorsun?" aria-invalid={Boolean(errors.purpose)} aria-describedby={errors.purpose ? 'h2-test-purpose-error' : undefined} />{errors.purpose && <span className="h2-field-error" id="h2-test-purpose-error">{errors.purpose}</span>}</label>
        </fieldset>
        <p className="form-help">Sabit kapsam: 1 Ocak 2023’ten itibaren 4 sezon · sezon içi geçmiş · günlük eğitim · review maçları hariç.</p>
        {saveError && <p className="notice danger" role="alert">{saveError}</p>}
        {saved && <p className="notice h2-success" role="status">{saved}</p>}
        <div className="form-actions"><button className="primary-button" type="submit" disabled={!connected || !options || saving}>{saving ? 'Kaydediliyor…' : 'Test tanımını kaydet'}</button></div>
      </form>
    </section>

    <section className="h2-test-history" aria-labelledby="h2-test-history-title">
      <div className="section-heading"><div><h3 id="h2-test-history-title">Kayıtlı test tanımları</h3><p className="muted small">Her kayıt kendi modeli, amacı ve sabit kurallarıyla saklanır.</p></div><button className="secondary-button" disabled={!connected || loading} onClick={() => setRevision(value => value + 1)}>Listeyi yenile</button></div>
      {listError && <p className="notice danger" role="alert">{listError}</p>}
      {loading && <p className="muted small" role="status">Test tanımları yükleniyor…</p>}
      {connected && !listError && currentList?.items.length === 0 && <p className="empty">Henüz test tanımı yok. İlk tanımı yukarıdaki formdan kaydedebilirsin.</p>}
      {connected && !listError && currentList?.items.length > 0 && <><div className="table-scroll"><table className="games-table h2-test-table"><thead><tr><th>Başlık</th><th>Model</th><th>Kart penceresi</th><th>Kayıt zamanı</th><th><span className="sr-only">İşlem</span></th></tr></thead><tbody>{currentList.items.map(value => <tr key={value.id}><td>{value.title}</td><td>{h2ModelNames[value.model]}</td><td>{h2CardWindowLabel(value.cardWindow)}</td><td>{h2Timestamp(value.createdAt)}</td><td><button className="small-button" aria-haspopup="dialog" onClick={() => onQueryChange({ testDefinitionId: value.id })}>İncele</button></td></tr>)}</tbody></table></div>
        <Pagination data={currentList} loading={loading} onPage={page => onQueryChange({ page })} onPageSize={pageSize => onQueryChange({ pageSize, page: 1 })} />
      </>}
    </section>
    <DefinitionModal api={api} connected={connected} id={query.testDefinitionId} onClose={() => onQueryChange({ testDefinitionId: null })} />
  </>;
}
