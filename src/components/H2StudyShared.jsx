import { useEffect, useRef } from 'react';
import { h2CardWindowLabel, h2ModelNames, h2SeasonLabel, h2Timestamp } from '../h2TestDefinitions.js';

export function H2StudyModal({ open, title, id, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    const modal = dialog.current;
    if (open && !modal.open) modal.showModal();
    if (!open && modal.open) modal.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open]);
  function backdrop(event) {
    if (event.target !== dialog.current) return;
    const box = dialog.current.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.current.close();
  }
  function keyboard(event) {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary')]
      .filter(control => !control.closest('[hidden]') && control.getClientRects().length > 0);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  return <dialog ref={dialog} id={id} className="h2-study-modal" aria-labelledby={`${id}-title`} onClose={() => { if (open) onClose(); }} onClick={backdrop} onKeyDown={keyboard}>
    <div className="h2-study-modal-shell"><header className="h2-study-modal-header"><h2 id={`${id}-title`}>{title}</h2>
      <button type="button" className="secondary-button" aria-label="Detayları kapat" onClick={() => dialog.current.close()}>Kapat <span aria-hidden="true">×</span></button>
    </header><div className="h2-study-modal-body">{children}</div></div>
  </dialog>;
}

export function H2ProtocolDetails({ protocol }) {
  const seasons = protocol?.seasonEndYears ?? [2023, 2024, 2025, 2026];
  return <dl className="h2-study-definition">
    <div><dt>Test başlangıcı</dt><dd>1 Ocak 2023. 2022–2023 sezonunun bu tarihten sonraki kısmı ve sonraki üç sezonun tüm uygun normal sezon maçları.</dd></div>
    <div><dt>Sezonlar</dt><dd>{seasons.map(h2SeasonLabel).join(' · ')}</dd></div>
    <div><dt>Eğitim geçmişi</dt><dd>Tahmin yapılan sezonun başlangıcından önceki maç gününün sonuna kadar olan uygun maçlar.</dd></div>
    <div><dt>Günlük yeniden eğitim</dt><dd>Maç günü tamamlandıktan sonra yeni sonuçlar geçmişe eklenir; model sonraki maç günü için yeniden eğitilir. Aynı günün maçları ortak geçmişi kullanır.</dd></div>
    <div><dt>Oyuncu kartları ve H1</dt><dd>Her maçın maç öncesi kartları ve yalnız o maçın ilk yarı verileri kullanılır. Önceki sezonun tam sezon kartı da girdi olabilir.</dd></div>
    <div><dt>Review dışlaması</dt><dd>Review gerektiren maçlar eğitimden, kart geçmişinden ve değerlendirmeden çıkarılır; sayıları raporda gösterilir.</dd></div>
    <div><dt>Sezonun ilk maç günü</dt><dd>O sezona ait eğitim maçı henüz yoksa referans tahmin kullanılır. Öğrenilmiş model ve referans tahmin sayıları sonuçlarda ayrı gösterilir.</dd></div>
    <div><dt>Tarih sınırı</dt><dd>Kaynağın maç günü esas alınır. Q3/Q4, final sonucu veya gelecek maçlar o maçın tahminine giremez; tahmin önce kaydedilir.</dd></div>
    <div><dt>Değerlendirme türü</dt><dd>Dört sezonda kronolojik geliştirme ve karşılaştırma.</dd></div>
  </dl>;
}

export function H2DefinitionDetails({ value }) {
  return <>
    <p className="h2-study-purpose">{value.purpose}</p>
    <dl className="h2-study-definition">
      <div><dt>Model</dt><dd>{h2ModelNames[value.model]}</dd></div>
      <div><dt>Kart penceresi</dt><dd>{h2CardWindowLabel(value.cardWindow)}</dd></div>
      <div><dt>Kayıt zamanı</dt><dd>{h2Timestamp(value.createdAt)}</dd></div>
      <div><dt>Durum</dt><dd>Test tanımı kaydedildi. Eğitim ve test çalıştırma sonraki geliştirme adımlarında eklenecek.</dd></div>
    </dl>
    <details><summary>Kaydedilen eğitim ve test kuralları</summary><H2ProtocolDetails protocol={value.protocol} /></details>
  </>;
}
