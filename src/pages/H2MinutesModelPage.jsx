import { useEffect, useRef, useState } from 'react';
import { h2ChecklistSteps, h2ChecklistStorageKey } from '../h2MinutesChecklist.js';
import H2TestDefinitions from '../components/H2TestDefinitions.jsx';
import H2DataInventory from '../components/H2DataInventory.jsx';
import H2RoleWorkspace from '../components/H2RoleWorkspace.jsx';
import H2AllocationWorkspace from '../components/H2AllocationWorkspace.jsx';
import H2AblationWorkspace from '../components/H2AblationWorkspace.jsx';
import H2ResearchWorkspace from '../components/H2ResearchWorkspace.jsx';
import H2MarginWorkspace from '../components/H2MarginWorkspace.jsx';
import H2SnapshotWorkspace from '../components/H2SnapshotWorkspace.jsx';
import { H2ProtocolDetails } from '../components/H2StudyShared.jsx';
import { paths, routeHref } from '../routes.js';
import './h2MinutesModel.css';

const storageError = 'İlerleme kaydedilemedi. Bu tarayıcıda depolamaya izin verildiğini kontrol edin; yenilemede son değişiklikler kaybolabilir.';

function readProgress() {
  try {
    const raw = window.localStorage.getItem(h2ChecklistStorageKey);
    if (!raw) return { completed: [], error: '' };
    const value = JSON.parse(raw);
    const completed = value?.version === 2 && Array.isArray(value.completed)
      ? h2ChecklistSteps.filter(step => value.completed.includes(step.id)).map(step => step.id) : [];
    return { completed, error: '' };
  } catch { return { completed: [], error: storageError }; }
}

export default function H2MinutesModelPage({ api, connected, query, onQueryChange }) {
  const [progress, setProgress] = useState(readProgress);
  const [open, setOpen] = useState(false);
  const [r00Expanded, setR00Expanded] = useState(false);
  const [r01Expanded, setR01Expanded] = useState(false);
  const dialog = useRef(null);
  const completedCount = progress.completed.length;
  const total = h2ChecklistSteps.length;
  const nextStep = h2ChecklistSteps.find(step => !progress.completed.includes(step.id));
  const progressText = `${completedCount} / ${total} adım tamamlandı`;

  useEffect(() => {
    if (!open) return;
    const modal = dialog.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.showModal();
    return () => {
      if (modal.open) modal.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function toggleStep(id, checked) {
    const completed = h2ChecklistSteps.filter(step => step.id === id ? checked : progress.completed.includes(step.id)).map(step => step.id);
    let error = '';
    try { window.localStorage.setItem(h2ChecklistStorageKey, JSON.stringify({ version: 2, completed })); }
    catch { error = storageError; }
    setProgress({ completed, error });
  }

  function closeOnBackdrop(event) {
    if (event.target !== dialog.current) return;
    const bounds = dialog.current.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)
      dialog.current.close();
  }

  function keepFocusInDialog(event) {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled)')];
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first?.focus();
    }
  }

  return <section className="panel h2-model-page" aria-labelledby="h2-model-title">
    <p className="eyebrow">GELİŞTİRME PLANI</p>
    <h2 id="h2-model-title">H2 süre modeli</h2>
    <p className="muted h2-model-intro">İlk yarı verilerinden ikinci yarı oyuncu sürelerini tahmin edecek modelin geliştirme adımlarını takip et.</p>
    <div className="h2-study-links"><a href={routeHref(paths.h2Comparisons)}>Model Karşılaştırma</a><a href={routeHref(paths.h2ModelMethods)}>Modellerin mantığı ve formülleri</a><a href={routeHref(paths.reports)}>Reports’a git</a></div>

    <button type="button" className="h2-checklist-button" aria-haspopup="dialog" aria-controls="h2-checklist-dialog" onClick={() => setOpen(true)}>
      <span className="h2-checklist-icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="3" width="22" height="26" rx="3" /><path d="m10 11 2 2 3-4m3 3h4m-12 8 2 2 3-4m3 3h4" /></svg></span>
      <span className="h2-checklist-button-copy"><strong>Checklist</strong><span>Geliştirme adımlarını aç</span></span>
      <span className="h2-checklist-arrow" aria-hidden="true">↗</span>
    </button>

    <div className="h2-model-progress">
      <p role="status">{progressText}</p>
      <progress value={completedCount} max={total} aria-label="Geliştirme ilerlemesi" />
      <p className="muted small">{nextStep ? `Sıradaki adım: ${nextStep.id} · ${nextStep.title}` : 'Tüm geliştirme adımları tamamlandı.'}</p>
    </div>
    <p className="form-help">İlerleme bu tarayıcıda kaydedilir. Tamamladığın maddeleri işaretleyebilir, gerektiğinde tiklerini kaldırabilirsin.</p>
    {progress.error && !open && <p className="notice warning" role="alert">{progress.error}</p>}

    <section className="h2-r00-section" aria-labelledby="h2-r00-title">
      <div className="h2-r00-header">
        <h3 id="h2-r00-title">R00 — Hedef ve kapsam</h3>
        <button type="button" className="secondary-button h2-r00-toggle" aria-expanded={r00Expanded} aria-controls="h2-r00-content"
          aria-label={r00Expanded ? 'R00 bölümünü kapat' : 'R00 bölümünü aç'} onClick={() => setR00Expanded(value => !value)}>
          {r00Expanded ? 'Kapat' : 'Aç'} <span aria-hidden="true">{r00Expanded ? '−' : '+'}</span>
        </button>
      </div>
      <div id="h2-r00-content" className="h2-r00-content" hidden={!r00Expanded}>
        <dl className="h2-r00-decisions">
          <div><dt>Tahmin hedefi</dt><dd><p className="h2-r00-formula">H2 saniye = Q3 saniye + Q4 saniye</p><p>Her oyuncunun normal sürede üçüncü ve dördüncü çeyrekte aldığı toplam süre.</p></dd></div>
          <div><dt>Tahmin yapılacak oyuncular</dt><dd>İlk yarı bittiğinde maç kadrosunda bulunan ve ikinci yarıda oynama ihtimali olan oyuncular. Kaynak maç kadrosu esas alınır.</dd></div>
          <div><dt>İlk yarıda 0:00 süre</dt><dd>İlk yarıda 0:00 süre alan bir oyuncu ikinci yarıda oynayabilir. Maç kadrosunda olup oynama ihtimali bulunan bu oyuncular da tahmin listesine dahil edilir.</dd></div>
          <div><dt>Kullanılabilecek bilgiler</dt><dd>Geçmiş maçlardan oluşturulan oyuncu kartları ve tahmin yapılan maçın ilk yarısından elde edilen veriler.</dd></div>
          <div><dt>Ana çıktı</dt><dd>Her oyuncu için ikinci yarıda maçta alacağı tahmini süre.</dd></div>
        </dl>
      </div>
    </section>

    <section className="h2-r00-section" aria-labelledby="h2-r01-title">
      <div className="h2-r00-header">
        <h3 id="h2-r01-title">R01 — Test ve eğitim düzeni</h3>
        <button type="button" className="secondary-button h2-r00-toggle" aria-expanded={r01Expanded} aria-controls="h2-r01-content"
          aria-label={r01Expanded ? 'R01 bölümünü kapat' : 'R01 bölümünü aç'} onClick={() => setR01Expanded(value => !value)}>
          {r01Expanded ? 'Kapat' : 'Aç'} <span aria-hidden="true">{r01Expanded ? '−' : '+'}</span>
        </button>
      </div>
      <div id="h2-r01-content" className="h2-r00-content" hidden={!r01Expanded}><H2ProtocolDetails /></div>
    </section>

    <H2DataInventory api={api} connected={connected} />
    <H2SnapshotWorkspace api={api} connected={connected} />
    <H2RoleWorkspace api={api} connected={connected} />
    <H2RoleWorkspace api={api} connected={connected} step="R05" />
    <H2RoleWorkspace api={api} connected={connected} step="R06" />
    <H2RoleWorkspace api={api} connected={connected} step="R07" />
    <H2RoleWorkspace api={api} connected={connected} step="R08" />
    <H2MarginWorkspace api={api} connected={connected} />
    <H2ResearchWorkspace api={api} connected={connected} />
    <H2AllocationWorkspace api={api} connected={connected} />
    <H2AblationWorkspace api={api} connected={connected} />
    <H2TestDefinitions api={api} connected={connected} query={query} onQueryChange={onQueryChange} />

    <dialog id="h2-checklist-dialog" className="h2-checklist-dialog" ref={dialog} aria-labelledby="h2-checklist-title" aria-describedby="h2-checklist-description" onClose={() => setOpen(false)} onClick={closeOnBackdrop} onKeyDown={keepFocusInDialog}>
      <div className="h2-checklist-shell">
        <header className="h2-checklist-header">
          <div><p className="eyebrow">H2 SÜRE MODELİ</p><h2 id="h2-checklist-title">Geliştirme checklist’i</h2></div>
          <button type="button" className="secondary-button h2-checklist-close" aria-label="Checklist’i kapat" onClick={() => dialog.current.close()}>Kapat <span aria-hidden="true">×</span></button>
        </header>
        <div className="h2-checklist-summary">
          <p id="h2-checklist-description">Her adımı tamamlayıp kabul kontrollerini doğruladığında işaretle. Değişiklikler anında kaydedilir.</p>
          <p className="h2-checklist-count" role="status">{progressText}</p>
          <progress value={completedCount} max={total} aria-label="Checklist ilerlemesi" />
          {progress.error && <p className="notice warning" role="alert">{progress.error}</p>}
        </div>
        <ol className="h2-checklist-list" aria-label="Geliştirme adımları">
          {h2ChecklistSteps.map(step => {
            const checked = progress.completed.includes(step.id);
            return <li key={step.id} className={checked ? 'is-complete' : ''}>
              <label>
                <input type="checkbox" checked={checked} onChange={event => toggleStep(step.id, event.target.checked)} aria-labelledby={`h2-${step.id}-code h2-${step.id}-title`} aria-describedby={`h2-${step.id}-description`} />
                <span className="h2-checklist-step-code" id={`h2-${step.id}-code`}>{step.id}</span>
                <span className="h2-checklist-step-copy"><strong id={`h2-${step.id}-title`}>{step.title}</strong><span id={`h2-${step.id}-description`}>{step.description}</span></span>
              </label>
            </li>;
          })}
        </ol>
        <footer className="h2-checklist-footer">Araştırma planı v2 · 19 adım · İlerleme bu tarayıcıda saklanır.</footer>
      </div>
    </dialog>
  </section>;
}
