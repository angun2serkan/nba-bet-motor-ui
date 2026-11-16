// R00–R18 follow the second-half research v2 plan in server/docs/plans.
export const h2ChecklistStorageKey = 'nba-bet-motor.h2-minutes-checklist-v2';

export const h2ChecklistSteps = [
  { id: 'R00', title: 'Tahmin hedefini ve kapsamını sabitle', description: 'Hedef: Q3+Q4 süresi. Maç kadrosunda oynama ihtimali bulunan oyuncular için geçmiş kartları ve güncel H1 verilerini kullan; H1’de 0:00 alanları koru.' },
  { id: 'R01', title: 'Günlük test protokolünü ve raporlama altyapısını hazırla', description: '1 Ocak 2023’ten itibaren dört sezon kapsamını, sezon içi günlük eğitim kurallarını, kalıcı test tanımlarını ve Reports altyapısını oluştur.' },
  { id: 'R02', title: 'Veri kaynaklarını ve kapsamlarını incele', description: 'Dört sezonun sayısal kapsamını, altı araştırma sorusunun alanlarını ve tarih kontrollerini R02 bölümünde incele; veri envanterini Reports’a kaydet.' },
  { id: 'R03', title: 'Ortak oyuncu-maç veri setini oluştur', description: 'Maç öncesi kartı, depth chart sürümünü ve devre girdisini incele. H1’de sıfır süre alan adayları, dışlama gerekçelerini ve gerçekleşen Q3+Q4 süresini doğrula.' },
  { id: 'R04', title: 'İlk yarı süresi ile ikinci yarı süresi arasındaki ilişkiyi incele', description: 'İlk ve ikinci tercihleri, benzer H1 maçlarını ve takımın gerçekleşen H2 dakika dağılımını R04 bölümünde ve Reports’ta incele.' },
  { id: 'R05', title: 'Süre trendini, rol değişimini ve kadro eksikliklerini incele', description: 'Aynı takımdaki H1/H2 trendini, kadro eksiklerini ve transfer sonrası rolü incele. Tahmin hatasını ve kapsanan maç sayısını R05 raporunda karşılaştır.' },
  { id: 'R06', title: 'H1 sapmasını ve Q1/Q2 sürelerini test et', description: 'R05 hatalarını oyuncu gruplarında incele. H1 sapması ve çeyrek düzeninin katkısını ortak maçlarda karşılaştır. Devre skor farkına göre hata yönünü ayrı raporda incele.' },
  { id: 'R07', title: 'H1 faullerinin etkisini araştır', description: 'Benzer ilk yarı süresi ve roldeki 1 ve 3 faullü oyuncuları karşılaştır. R07 raporunda faul bilgisinin tahmine katkısını ve devre farkına göre hatayı incele.' },
  { id: 'R08', title: 'Bütün H1 performansını değerlendir', description: 'İlk yarı istatistiklerini oyuncunun geçmişine ve süresine göre beklenen değerlerle karşılaştır. R08 raporunda ham değerlerin ve kişisel sapmaların H2 tahminine katkısını incele.' },
  { id: 'R09', title: 'Devre farkını, oyuncu rolünü ve geçmiş Q4 kullanımını karşılaştır', description: 'Dört modelde her yeni girdinin hatayı kaç saniye değiştirdiğini incele. H2’de en az 18 dakika oynayanlarda en az 3 dakika eksik tahminlerin sayısını ve oranını R09 raporunda kontrol et.' },
  { id: 'R10', title: 'Altı araştırma raporunu ve inceleme ekranlarını hazırla', description: 'Altı sonuç raporunda ilişkiyi ve ek tahmin katkısını incele. Beklenen süreye ve role göre hatanın yönünü, büyüklüğünü, belirsizliğini ve R12 için aday girdileri kontrol et.' },
  { id: 'R11', title: 'B0/B1/B2 referanslarını ve takım dakika dağıtımını kur', description: 'Tarihsel B0/B1/B2 ve dört R09 modelinde takım başına 120 dakikanın dağıtımından önceki ve sonraki hatayı aynı oyuncu-maçlarda incele.' },
  { id: 'R12', title: 'Sekiz bilgi grubunun tahmine katkısını ölç', description: 'Dört modelde her grubu ekleyip çıkarınca aynı oyuncu-maçlarda hata kaç saniye değişiyor? 120 dakika dağıtıldıktan sonraki kazanımları, belirsizliği ve R13 kararlarını R12 raporunda incele.' },
  { id: 'R13', title: 'Model ayarlarını ve nihai adayları karşılaştır', description: 'Ridge, Random Forest, CatBoost ve EBM için seçilmiş girdilerle model ayarlarını geçmiş günlerde doğrula. Dört adayın aynı maçlardaki sonuçlarını ve nihai model seçiminin gerekçesini Reports’ta yayımla.' },
  { id: 'R14', title: 'Oynama olasılığını ve süre belirsizliğini üret', description: 'Beklenen süreyi, H2’de oynama olasılığını ve P10/P50/P90 aralıklarını üret. Ortak senaryoları takım bütçesine uyarla.' },
  { id: 'R15', title: 'Deney yönetimini ve ayarları UI’a ekle', description: 'Deney başlatma, kopyalama, iptal, tekrar, karşılaştırma ve raporlama akışını tamamla; ayarları ve sonuçları kalıcı kaydet.' },
  { id: 'R16', title: 'Tam sezon değerlendirmesini ve model seçimini tamamla', description: 'Hata, kapsama, kritik gruplar, model/yedek kullanım oranı ve çalışma performansını ölç; kabul gerekçesini raporla.' },
  { id: 'R17', title: 'Dört sezonun karşılaştırma raporunu tamamla', description: '1 Ocak 2023’ten itibaren dört sezonun toplam ve sezon bazındaki sonuçlarını aynı kapsamda karşılaştır; geliştirme kararını arşivle.' },
  { id: 'R18', title: 'Dakika tahminlerini sonraki skor modeline hazırla', description: 'Geçmiş maçlara yalnız o maçlardan önceki bilgilerle üretilmiş süre tahminlerini aktar; skor modelinin eğitim girdisini hazırla.' },
];
