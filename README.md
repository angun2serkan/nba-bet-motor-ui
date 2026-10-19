# NBA Bet Motor UI

Sade React + Vite arayüzü. Sezon/tarih seçerek scrape başlatır; ilerlemeyi gösterir ve kaydedilmiş maçların takım/oyuncu istatistiklerini çeyrek ve uzatma bazında görüntüler.

## Çalıştırma

Önce backend'i `server` klasöründen başlat:

```sh
dotnet run --project src/NbaBetMotor.Api --launch-profile http
```

Ardından `ui` klasöründe:

```sh
npm install
npm run dev
```

Adres: `http://127.0.0.1:5173`. Geliştirme sunucusu API isteklerini `http://localhost:5080` adresine yönlendirir. İlk seçim 2025–26 sezonu / 21 Ekim 2025; böylece tek günlük küçük bir test yapılabilir.

- **Scrape’i başlat:** seçilen tarihlerdeki normal sezon maçlarını okur.
- **Kayıtlı verileri getir:** scrape başlatmadan mevcut kayıtları gösterir.
- **Durdur:** aktif çalışma için iptal isteği gönderir.
- **Göster** ve dönem düğmeleri: maç toplamı, Q1–Q4 ve uzatmalar arasında seçim yapar.

Çalışma 1,5 saniye arayla sorgulanır. Bu sorgular kendi backend'imize gider; Basketball Reference'ın 20 istek/dakika sınırını backend uygular. Yeni kayıtlar geldikçe ve iş tamamlanınca maç listesi yenilenir. Sayfa yenilendiğinde aktif çalışma tekrar bulunur. Kaynakta bulunmayan değerler `—` olarak gösterilir; önceki başarılı veriler korunmuşsa ayrıca işaretlenir. DNP/DND/inactive durumları sayısal sıfır satırlarına çevrilmez.

## Bağlantı ayarları

Farklı backend portu için `.env.example` dosyasını `.env` olarak kopyala ve `API_TARGET` değerini değiştir. Tarayıcının ayrı bir API adresine doğrudan bağlanması gerektiğinde `VITE_API_BASE_URL` kullanılabilir; bu değer tarayıcıya gönderilir ve sır içermemelidir. Üretim çıktısını sunarken `/api` ve `/health` için proxy ayarlanmalı veya bu değişken kullanılmalıdır.

Mevcut Git deposu `server` klasöründedir; bu kardeş `ui` klasörü o deponun kapsamında değildir.

## Kontroller

```sh
npm test
npm run build
```

`npm test`, API isteklerini ve eksik/sıfır istatistik ayrımını gerçek kaynak isteği göndermeden kontrol eder. `npm run build`, üretim çıktısını `dist` klasörüne yazar.

Canlı scrape kaynak erişimine bağlıdır. `403`/diğer erişim hataları çalışma durumunda görünür; UI kaynak erişimini değiştirmez.

İstenirse yalnızca UI kontrolü için `node tests/mock-api.mjs` ile temsilî test API'si çalıştırılabilir; başka terminalde `API_TARGET=http://127.0.0.1:5090 npm run dev` kullanılır. Bu seçenek gerçek scrape yapmaz ve veritabanına yazmaz. Normal çalışma varsayılan backend adresini kullanır.

## Kalıcı maç listesi

Çalışma geçmişinden bir scrape seçin. İki radio seçeneği `Kaydedilenler` ve `Kaydedilemeyenler` listesini açar; liste 50 maçlık sayfalara ayrılır. Kaydedilen bir maçın `Göster` düğmesi maç toplamı, çeyrek ve uzatma istatistiklerini açar. Hatalı/yarıda kalan maçlar tek tek veya topluca yeni bir çalışmada tekrar denenebilir. Aktif çalışma varken yeniden deneme kapalıdır.

Kayıtlı ve eksiksiz maçlar normal başlatmada yeniden indirilmez. Eski çalışmaların kapsamı saklanan takvimlerden çıkarıldıysa ekranda açıklaması görünür. Yeni API uçları için backend migration’ı ve güncel backend gerekir; backend’i yeniden başlatıp UI’ı yenileyin.

## İstatistik uyarıları

Backend hatalı bir kaynak sayısını `null` kaydederse maç detayındaki ilgili hücre `— ⚠` olarak görünür. Uyarının üstüne gelindiğinde alan, özgün kaynak değeri ve nedeni gösterilir. Aynı bilgi maç detayındaki uyarı listesinde de bulunur; uyarılar seçilen maç dönemine aittir.

Örneğin negatif AST% saklanan istatistiklerde `null` olabilirken oyuncunun geçerli temel asist sayısı korunur. Geçerli sıfırlar `0`, negatif BPM ve artı/eksi değerleri kendi değerleriyle görünür. Kaynak sonraki başarılı çekimde düzeldiğinde eski uyarı kaldırılır. Uyarılı maç yine kaydedilen maçlar arasında listelenir.

## Veri İnceleme

Üstteki **Veri İnceleme** sayfası, line-score ile box-score uyuşmazlıklarını listeler. Sezon bitiş yılı, takım adı, tarih aralığı ve durumla filtreleyin; **İncele** ile kaydı açın. Güvenilir maç/çeyrek skorları düzenlenmez. Maç toplamı, çeyrek ve uzatma düğmelerinden ilgili döneme geçip takım ve oyuncu temel istatistiklerini düzenleyin. Her alanın altında orijinal kaynak değeri bulunur; değişen alanlar mavi, tutarsız alanlar sarıdır. Sayı alanı ilk sütundadır.

- **Taslağı kaydet:** düzenlemeleri saklar, kullanılan istatistikleri değiştirmez.
- **Düzeltmeleri onayla:** kontroller geçince gerekçe ve onaylayan adıyla verileri yayınlar. Kesin doğrulama backend’de yapılır.
- **Kaydı yenile:** güncel kaydı yükler; kaydedilmemiş ekran düzenlemelerini bırakır. Başka bir işlem kaydı değiştirdiyse eski sürümle onay kabul edilmez.
- **Yeni düzeltme taslağı aç:** önceki onaylı verileri koruyarak tekrar düzenleme imkânı verir. Değişikliği geri almak da yeni bir onayla yapılır; geçmiş silinmez.

İlk sürümde inceleme bekleyen maçın box-score istatistiklerinin tamamı normal istatistik ekranlarından ve analiz view’larından ayrılır; line-score gösterilir. Önceden kaydedilmiş satırlar inceleme açılırken silinmez. Onaylı manuel düzeltme, aynı kaynak yeniden çekildiğinde korunur. Kaynak istatistikleri değişirse yeni inceleme açılır. Temel sayılar değiştiğinde eski gelişmiş istatistikler ve Game Score kullanılmaz; yeterli temel veriden hesaplanabilen yüzdeler view’larda güncellenir.

Çalışmanın **Kaydedilemeyenler** listesinde **İnceleme bekliyor** durumu görülebilir. Bu maç otomatik tekrar indirilmez; Veri İnceleme sayfasından düzeltilir. Onaydan sonra ilgili takip kaydı kaydedilenlere taşınır. Önceden eski parser ile başarısız olmuş maçlar, güncel backend yeniden başlatıldıktan sonra yeniden denenince inceleme listesine alınır.

Backend’de `AddDataReviews` migration’ı gerekir. Backend’i yeniden başlatın ve UI’ı yenileyin. Ek npm paketi gerekmez. Ayrıntılı plan ve ilk sürüm notları `future/veri-tutarsizliklari-ve-manuel-onay-plani.md` dosyasındadır.

### Kontrol ettim kutuları

İnceleme maddeleri düzeltildikten sonra da listede kalır ve **Giderildi** olarak görünür. Çözülen her madde için **Kontrol ettim** kutusunu işaretleyin. **Düzeltmeleri onayla**, tüm maddeler işaretlendiğinde, sayısal tutarsızlık kalmadığında, gerekçe ve onaylayan adı dolu olduğunda açılır. Çözülmemiş bir madde işaretlenemez.

Kutular taslakla birlikte saklanır. Kontrol ettiğiniz maddeyi etkileyen bir istatistiği değiştirirseniz o işaret kaldırılır ve yeniden kontrol gerekir; ilgisiz alanlar diğer işaretleri değiştirmez. Yeni düzeltme taslağında kontroller yeniden yapılır. Bu güncelleme için backend’de `AddReviewChecklist` migration’ı ve güncel API gereklidir.

### Oyuncu adı ve takım görünürlüğü

Veri İnceleme detayındaki **Oyuncu adı** alanı seçili dönemin oyuncu tablolarını yazdıkça filtreler; büyük/küçük harf ve Türkçe karakter farkları aramayı engellemez. Takım başlıkları açılıp kapatılabilir; kapalı takımın oyuncuları gizlenir. Arama ve takım görünürlüğü dönemler arasında ve taslak kaydedilirken korunur; başka bir inceleme açıldığında sıfırlanır. Filtrelenen/gizlenen oyuncuların düzenlemeleri ve kontrol işaretleri korunur; onay kontrolleri maçın tüm verilerini kapsar.

### Takım top kayıpları

Takımın maç TOV toplamı oyuncuya yazılmayan top kayıplarını da içerebilir; çeyrek tablolarıyla aynı kapsamda olmayabilir. Bu fark yanlış tutarsızlık veya kontrol kutusu üretmez. Kaynak takım TOV değeri korunur; oyuncunun kendi periyot toplamları kontrol edilmeye devam eder.

### Oyuncu düzeltmelerinde toplamların güncellenmesi

Veri İnceleme ekranında bilinen bir oyuncu sayısı değiştirildiğinde, değişiklik farkı aynı dönemin takım değerine uygulanır. Q1–Q4 veya uzatma düzenlemesi aynı oyuncunun ve takımın maç toplamına da uygulanır. Maç toplamı düzenlemesi çeyreklere dağıtılmaz. Takım toplamları oyunculardan yeniden hesaplanmaz; oyuncuya yazılmayan takım top kayıpları gibi mevcut farklar korunur. Yalnızca düzenlenen istatistik alanı etkilenir; şut değişikliği PTS gibi başka alanları tahminen değiştirmez. Takım hücresinin doğrudan düzenlenmesi yalnızca o hücreyi değiştirir.

Bilinmeyen önceki oyuncu değeri için fark hesaplanmaz. Eksik/bilinmeyen hedef toplamlar oluşturulmaz veya sıfır sayılmaz; ekranda manuel kontrol açıklaması gösterilir. Herhangi bir hesaplanan toplam negatif veya tam sayı sınırının dışında olursa düzenlemenin tamamı reddedilir. Sayı alanını geçici olarak temizlemek toplamları değiştirmez; boş bırakıp çıkıldığında son geçerli değer geri gelir.

Line-score, orijinal kaynak ve diğer oyuncular değişmez. Otomatik değişen hücreler de kaynak farklarıyla vurgulanır, taslak isteğinin `edits` listesine son değerleriyle katılır ve mevcut API üzerinden kaydedilip onay geçmişine girer. Backend bu son değerlere farkı tekrar uygulamaz. İlgili kontrol kutuları yeniden doğrulanır. Var olan tutarsızlıklar fark uygulamakla kendiliğinden giderilmiş sayılmaz; tüm kontroller ve insan onayı geçerlidir. Bu davranış için yeni migration gerekmez.

### İnceleme taslağını sıfırlama

Veri İnceleme ekranındaki **Taslağı sıfırla** düğmesi, ekrandaki onaydan sonra kaydedilmiş taslağı ve kaydedilmemiş düzenlemeleri orijinal kaynak değerlerine döndürür. Oyuncu/takım düzeltmeleri (otomatik toplam değişiklikleri dahil), kontrol işaretleri, gerekçe ve onaylayan adı temizlenir. İnceleme **İnceleme bekliyor** durumuna döner. İşlem veritabanında saklanır; sayfa yenilendiğinde eski taslak geri gelmez.

`POST /api/data-reviews/{id}/reset` isteği `{ "version": 4 }` alır. Application servisi işlemi maç kilidi ve transaction içinde yürütür, sürümü artırır. Güncel olmayan veya onaylanmış kayıtlar `409` ile reddedilir. Orijinal kaynak, sorun kayıtları, onay geçmişi ve maç istatistikleri değiştirilmez. Önceki onaydan sonra açılmış bir taslak sıfırlanırsa önceki onaylı veriler normal sorgularda kullanılmaya devam eder. Sıfırlama sonrası önceki onaylı verinin gelişmiş istatistik koruması `ProtectApprovedStatsOnReviewReset` migration’ıyla view’lara da uygulanır. Bu migration yalnızca sorgu tanımlarını günceller; tablo/sütun veya maç verisi değiştirmez.
