# Kalıcı tarihsel temizleme UI doğrulaması

Tarih: 4 Kasım 2026

Doğrulamalar gerçek DB'ye bağlanmayan sentetik API (`127.0.0.1:5096`) ve ona yönlendirilmiş Vite UI (`127.0.0.1:5176`) ile yapıldı. Gerçek veri temizliği başlatılmadı.

- Node 24.11.1 ile 182 UI testi başarılı. Yeni testler kalıcı iş kabulünü, üretim komut alanının serbest bırakılmasını, kayıp kabul yanıtını aynı anahtarla salt okunur bulmayı, kapsam eşleşmesini, ilerleme korumasını, duraklat/devam et ve silme öncesi iptali kapsıyor.
- Node 24.11.1 ile Vite üretim derlemesi başarılı; `git diff --check` temiz. Sistemin varsayılan Node 20.11.1 sürümü projenin Vite motor şartını karşılamadığı için derleme desteklenen kurulu Node sürümüyle çalıştırıldı.
- Tarayıcıda tam onay metniyle tek istek gönderildi; iş `Sırada`, `0 / 83` olarak göründü ve veri seti/üretim işi seçimleri kabul anında korunmuştu.
- Sentetik worker bir parti ilerledikten sonra sayfa yenilendi: `48 / 83`, `%57,8` ilerleme korundu. Duraklatma ve devam etme aynı işte, aynı sayımlarla çalıştı. Silme başladıktan sonra iptal düğmesi gösterilmedi.
- `deleting` durumundaki veri seti seçilince gün/oyuncu ayrıntıları kapandı; bu seçim nedeniyle gün veya oyuncu okuma isteği gönderilmedi.
- Sentetik iş tamamlanınca `83 / 83`, `%100` ve `Tamamlandı` göründü. Temizlenen `jobId=1002` ve `datasetId=801` URL'den kaldırıldı; yayımlanmış `#802` veri seti ile `#1003` üretim işi listede kaldı. Temizleme geçmişi erişilebilir kaldı.
- Ayrı senaryoda kabul yanıtı bilerek `502` yapıldı. UI aynı işi salt okunur sorguyla buldu ve sayfa yenilenince de gösterdi. İstek kaydı tam **bir temizleme POST'u** ve **bir aynı anahtarla GET sorgusu** içeriyordu; ikinci temizleme POST'u gönderilmedi. Kaynak/veri seti/iş/oyuncu-gün sentetik sayıları `1 / 2 / 3 / 15` olarak korundu.
- Normal kabul, duraklatma, devam etme ve tamamlanma senaryosunda tarayıcı hata konsolu boştu. Kayıp yanıt senaryosundaki kasıtlı `502` beklenen test sonucudur.

![Kalıcı işin yeniden yükleme sonrasında duraklatılmış hali](historical-cleanup-job-paused.jpg)

![Kalıcı işin tamamlanma hali](historical-cleanup-job-completed.jpg)
