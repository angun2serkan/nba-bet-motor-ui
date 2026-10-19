# Veri tutarsızlıklarını inceleme ve manuel onay planı

Tarih: 15 Ekim 2026

Durum: İlk sürüm uygulandı (15 Ekim 2026).

İlk sürüm notları:

- Kontrol kutuları eklendi: çözülen maddeler listede kalır; her madde için açık kullanıcı kontrolü gerekir. İşaretler taslak ve onay geçmişinde saklanır; ilgili değer değişirse geçersizleşir.

- UI içinde Veri İnceleme sayfası; filtreler, dönem seçimi, kaynak karşılaştırması, taslak, onay ve onay geçmişi eklendi.
- `AddDataReviews` EF migration’ı inceleme tablolarını ve view güncellemelerini içerir.
- Güvenli sınır olarak, inceleme bekleyen maçın box-score istatistiklerinin tamamı onaya kadar sorgulardan ayrılır. Önceden saklanan satırlar silinmez; güvenilir line-score gösterilir.
- Kimlikler, süre ve line-score düzenlenmez; temel tam sayı istatistikleri düzenlenir. Hesaplanamayan gelişmiş metrikler tahmin edilmez.
- Önceki onayı koruyarak yeni düzeltme taslağı açılabilir; geçmiş silinmez. Onaylayan adı yerel kullanıcı girişidir, kimlik doğrulama değildir.
- Önceden başarısız kalmış maçların inceleme listesine girmesi için güncel backend üzerinden yeniden denenmesi gerekir.

Aşağıdaki maddeler tasarım kararlarının kaydıdır.

## Amaç

Scrape sırasında kaynak içindeki istatistikler birbiriyle çeliştiğinde bu durumları ayrı bir ekranda göstermek; verileri manuel düzeltip onaylayabilmek ve yapılan değişikliklerin geçmişini korumak.

Kapsamımız normal sezon maçlarıdır. İnceleme maçın tamamı, bir çeyrek veya bir uzatma için yapılabilmelidir.

## 1. Skor ve istatistiklerin güvenilirliği

- Maçın ve periyotların skorlarında line-score esas alınacak.
- Line-score içindeki periyot toplamının maç skoruyla tutarlı olduğu da doğrulanacak. Line-score kendi içinde çelişiyorsa otomatik onay verilmeyecek.
- Takım toplamı, oyuncu istatistikleri veya periyot toplamları line-score ile çelişirse inceleme kaydı açılacak.
- Hatalı sayının hangi oyuncuya ait olduğu tahmin edilerek otomatik düzeltme yapılmayacak.
- Eksik veya geçersiz değerler sıfır kabul edilmeyecek. Daha önce kararlaştırılan geçersiz değerleri null ve uyarıyla saklama davranışı korunacak.

## 2. Scrape sırasında izlenecek akış

1. Kaynak HTML ve kaynak bilgileri korunacak.
2. Veriler ayrıştırılıp tutarlılık kontrollerinden geçirilecek.
3. Tanımlanmış bir istatistik tutarsızlığında inceleme kaydı oluşturulacak.
4. Güvenilir skorlar ve tutarlı veri bölümleri kaydedilebilecek. Şüpheli bölüm inceleme için saklanacak ve onaylanana kadar analizlere dahil edilmeyecek.
5. Aynı kaynak verisindeki aynı sorun tekrar çekildiğinde mükerrer inceleme kaydı açılmayacak.
6. İnceleme bekleyen maçlar normal başarısız çekimlerden ayırt edilecek. Bilinen tutarsızlık yüzünden aynı maç otomatik olarak sürekli yeniden çekilmeyecek.

HTML'nin okunamaması veya maç/oyuncu kimliklerinin çözülememesi gibi teknik hatalar, manuel istatistik incelemesinden ayrı ele alınacak.

## 3. UI: Veri İnceleme sayfası

- Sezon, takım, tarih aralığı ve inceleme durumu filtreleri bulunacak.
- Liste, maç bilgisini, sorunlu takım/periyodu, sorunun açıklamasını ve durumunu gösterecek.
- Detay ekranında line-score, takım toplamları ve oyuncu istatistikleri birlikte gösterilecek.
- Çelişen alanlar belirginleştirilecek; kaynak değeri ile önerilen düzeltme karşılaştırılabilecek.
- Kullanıcı ilgili alanları düzenleyebilecek ve değişiklik gerekçesini yazacak.
- Düzenleme sırasında toplamlar yeniden hesaplanıp kalan tutarsızlıklar gösterilecek.
- “Taslağı kaydet” ve “Düzeltmeleri onayla” ayrı işlemler olacak. Taslak, kullanılan istatistikleri değiştirmeyecek.
- Çözülemeyen bölüm incelemede bırakılabilecek; eksik bilgiler tahminle doldurulmayacak.

## 4. Onay kontrolleri

- Değerlerin izin verilen aralıklarda olduğu kontrol edilecek.
- İsabet sayısının deneme sayısını aşmaması gibi şut kontrolleri uygulanacak.
- Sayıların line-score ile, periyot toplamlarının maç toplamıyla uyumu kontrol edilecek.
- Oyuncu sayı toplamı gibi kontroller yalnızca ilgili oyuncu verileri eksiksizse uygulanacak. Takım istatistiklerinin tamamının oyuncu toplamına eşit olduğu varsayılmayacak.
- Değişiklikten etkilenen yüzdeler ve hesaplanabilen toplamlar güncellenecek. Yeniden hesaplamak için yeterli veri bulunmayan gelişmiş istatistikler doğruymuş gibi kullanılmayacak.
- Onaylama tek bir veritabanı işlemi içinde yapılacak: düzeltmeler, inceleme durumu ve değişiklik geçmişi birlikte kaydedilecek.
- Eski bir taslağın daha yeni bir düzeltmenin üzerine yazması engellenecek.

## 5. Veritabanı kayıtları

Önerilen iki temel tablo:

### data_review_cases

- İlgili maç, takım, oyuncu varsa oyuncu ve periyot bilgileri.
- Sorun türü, açıklaması ve tespit edilen çelişkiler.
- Kaynak snapshot referansı ve incelenecek kaynak verileri.
- Taslak düzeltmeler ve inceleme durumu: bekliyor, taslak, onaylandı.
- Oluşturulma, güncellenme ve onay bilgileri.
- Aynı sorunu tekrar açmayı engelleyecek kaynak veri sürümü ve sorun kimliği.

### data_review_changes

- İlgili inceleme kaydı.
- Değiştirilen alan ve ilgili veri satırı.
- Önceki değer, yeni değer ve değişiklik gerekçesi.
- Değişikliği onaylayan kişi ve onay zamanı.
- Değişiklikleri birlikte izlemek için onay/sürüm bilgisi.

Alanların kesin SQL ve EF Core tasarımı geliştirme aşamasında netleştirilecek. Gerekli migration hazırlanıp uygulanacak.

Orijinal HTML değiştirilmeyecek. Onay geçmişi silinmeyecek; geri alma işlemi de yeni bir düzeltme olarak kaydedilecek.

## 6. Sonraki scrape işlemleri

- Onaylanmış manuel düzeltmeler yeni scrape ile sessizce ezilmeyecek.
- Kaynaktaki ilgili istatistikler değişirse yeni bir inceleme açılacak ve mevcut düzeltmeyle karşılaştırılacak.
- Kaynak değişikliği yalnızca HTML dosyasının hash değerine göre belirlenmeyecek. İlgili istatistikler karşılaştırılacak; sayfadaki ilgisiz değişiklikler yeni inceleme sebebi olmayacak.
- İnceleme ve onay bilgileri maç detayında görülebilecek.

## 7. İlk örnek: Houston Rockets – Milwaukee Bucks, 22 Ekim 2022

Kaynak: https://www.basketball-reference.com/boxscores/202210220MIL.html

- Line-score maç sonucu: Houston 105, Milwaukee 125.
- Milwaukee ilk çeyrek line-score: 41; ilk çeyrek basic takım toplamı: 44.
- Milwaukee basic çeyrek sayılarının toplamı: 128; maç toplamı: 125.
- Jrue Holiday basic çeyrek sayılarının toplamı: 22; maç toplamı: 19.

Bu örnek, sadece takımın sayı alanını değiştirmenin yeterli olmayabileceğini gösteriyor. Oyuncu ve şut istatistikleri birlikte incelenmeli. Hangi değerin nasıl düzeltileceğine otomatik karar verilmeyecek.

## 8. Geliştirme sırası

1. Tutarsızlık türlerini ve incelemeye alınacak veri bölümünün sınırlarını tanımla.
2. İnceleme ve değişiklik geçmişi modellerini, tablolarını ve migration'ı hazırla.
3. Parser ve import akışına inceleme kaydı oluşturmayı ekle.
4. Şüpheli verilerin sorgu ve analizlerde kullanılmasını engelle; scrape durumlarını buna göre güncelle.
5. Listeleme, detay, taslak kaydetme ve onaylama servislerini ve API uçlarını ekle.
6. UI içinde Veri İnceleme sayfasını ve manuel düzenleme ekranını oluştur.
7. Onaylı düzeltmeleri sonraki scrape işlemlerinde koru.
8. Houston–Milwaukee örneğiyle uçtan uca doğrula; tekrar çekim, taslak, onay, işlem geri alma ve kaynak değişikliği senaryolarını test et.
