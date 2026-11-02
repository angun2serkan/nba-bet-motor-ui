# NBA Bet Motor UI


## Sol menü ve Teams

Sol menü masaüstünde daraltılabilir; tercih tarayıcıda saklanır. Mobilde kapalı başlar, menü düğmesiyle ekran üzerine açılır; Escape, dış alan veya bağlantı seçimiyle kapanır. **Scrape → Box-score / Depth chart / Review** veri toplama ve inceleme akışlarını açar. **Teams** günümüz sezonundaki takımları franchise başına bir kez listeler; sezon varsayılanı backend'den gelir.

Takım sayfası `#/teams/detail?franchiseId=...&seasonEndYear=2027` adresindedir. Tek sezon seçici depth chart ile maçları birlikte değiştirir. `GET /api/teams/{franchiseId}/seasons/{year}?page=1&pageSize=5` ortak yanıtı iki bölümü birden besler; ilk açılış, sezon değişimi ve pagination ayrı depth chart isteği göndermez. Geç kalan istekler iptal edilir. Depth chart veya maçlardan yalnız biri mevcutsa diğer alan boş gösterilir.

Depth chart üstte kompakt tercih tablosudur; **Düzenle** mevcut sürükleme, klavye, Kopyala/Sil ve sürüm kontrollü kaydetmeyi açar. **Kaynak geçmişi** isteğe bağlı yüklenir. Takım/sezon taslağı sayfalama veya gezinme sırasında bellekte korunur; kalıcı kayıt için Kaydet gerekir. Maç tablosu yeniden eskiye, varsayılan **5**, isteğe bağlı **10 / 25** kayıt gösterir. **View details** ayrı `#/games/detail?gameId=...` sayfasını açar; takım/season/page/pageSize dönüş bağlamı URL'de korunur. Bütün Box-Scores ve depth chart arşivi Teams altındaki bağlantılardan, eski adreslerden ve mevcut Scrape sonuçlarından erişilebilir.

Depth chart ve box-score oyuncu adları ortak `PlayerName` bileşeninde kanonik `PlayerId` taşır; kart kopyası yeni kart kimliği kullanırken aynı oyuncu kimliğini korur. Gelecekte oyuncu profil bağlantıları bu bileşene eklenebilir; şu an oyuncu sayfası oluşturulmaz. Bu UI güncellemesi yeni npm bağımlılığı veya DB migration gerektirmez.

Sentetik tarayıcı kontrolünde `POST /__test` için `{ "scenario": "teams" }` kullanın: franchise 1 Lakers, franchise 2 Celtics, 2026–27'de 17 maç, geçmiş sezonda 7 maç ve boş depth chart. `teams-delayed` geçmiş sezon yanıtını 900 ms geciktirir. Fixture kaynak veya gerçek veritabanına erişmez.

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
- **List / Box-Scores’u aç:** seçilen tarihlerdeki kayıtları liste sayfasında açar.
- **Durdur:** aktif çalışma için iptal isteği gönderir.
- **Göster** ve dönem düğmeleri: maç toplamı, Q1–Q4 ve uzatmalar arasında seçim yapar.

Çalışma 1,5 saniye arayla sorgulanır. Bu sorgular kendi backend'imize gider; Basketball Reference'ın 20 istek/dakika sınırını backend uygular. Scrape sayfasında çalışma sonuçları güncellenir; **Göster** ilgili List detayını açar. Sayfa yenilendiğinde aktif çalışma tekrar bulunur. Kaynakta bulunmayan değerler `—` olarak gösterilir; önceki başarılı veriler korunmuşsa ayrıca işaretlenir. DNP/DND/inactive durumları sayısal sıfır satırlarına çevrilmez.

## Sayfalar ve listeleme

Üst navbarın **Scrape** ve **List** başlıkları altındaki bağlantılar beş bağımsız sayfayı açar:

| Menü | Sayfa | Bağlantı |
| --- | --- | --- |
| Scrape | Box-Scores | `#/scrape/box-scores` |
| Scrape | Depth Charts | `#/scrape/depth-charts` |
| List | Review | `#/list/reviews` |
| List | Box-Scores | `#/list/box-scores` |
| List | Depth Charts | `#/list/depth-charts` |

Üç liste de veritabanında filtrelenip sayfalanır. Sayfa boyutu 25, 50 veya 100 olabilir. Uygulanan filtreler, sayfa ve seçili kayıt URL'de saklanır; doğrudan bağlantı, yenileme ve geri/ileri gezinme desteklenir. Örnek: `#/list/box-scores?seasonEndYear=2026&team=OKC&page=2`.

Box-Scores'ta her satır bir normal sezon maçıdır. Sezon, takım adı/kodu, tarih aralığı, veri durumu ve inceleme durumu filtreleri bulunur. **Veri var** iki takımın kullanılan maç toplamı temel istatistiklerinin bulunduğunu, **Kısmi veri** tek takımın bulunduğunu belirtir. Skoru bulunan ama box-score'u olmayan takvim kayıtları **Veri yok** görünür. İnceleme bekleyen karantinadaki sayılar kullanılmaz; önceki onaylı verisi korunan maçın inceleme durumu ayrı görünür.

Yalnız açık sayfanın sorguları ve çalışma takibi aktiftir; ortak aktif iş kontrolü navbar altında devam eder. Review'de kaydedilmemiş hücreler, kontrol işaretleri ve açıklamalar sayfalar arasında bellekte korunur. Bunlar otomatik olarak backend'e kaydedilmez. Sekmeyi kapatma/yenilemede tarayıcı uyarısı gösterilir; kalıcı saklamak için **Taslağı kaydet** kullanılmalıdır. Sunucuda sürüm değişmişse yerel düzenleme sessizce değiştirilmez; güncel sürümü yüklemek için açık seçim gerekir.

Bu navbar/listeleme güncellemesi yeni migration gerektirmez; yeni API uçları için backend yeniden başlatılmalıdır.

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

**Scrape → Review** sayfası, line-score ile box-score uyuşmazlıklarını listeler. Sezon, takım adı/kodu, tarih aralığı ve durumla filtreleyin; **İncele** ile kaydı açın. Güvenilir maç/çeyrek skorları düzenlenmez. Maç toplamı, çeyrek ve uzatma düğmelerinden ilgili döneme geçip takım ve oyuncu temel istatistiklerini düzenleyin. Her alanın altında orijinal kaynak değeri bulunur; değişen alanlar mavi, tutarsız alanlar sarıdır. Sayı alanı ilk sütundadır.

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

Veri İnceleme detayındaki **Oyuncu adı** alanı seçili dönemin oyuncu tablolarını yazdıkça filtreler; büyük/küçük harf ve Türkçe karakter farkları aramayı engellemez. Takım başlıkları açılıp kapatılabilir; kapalı takımın oyuncuları gizlenir. Arama ve takım görünürlüğü dönemler arasında ve taslak kaydedilirken korunur; ilk kez başka bir inceleme açıldığında sıfırlanır; önceki incelemeye dönüldüğünde o kaydın ekran durumu geri gelir. Filtrelenen/gizlenen oyuncuların düzenlemeleri ve kontrol işaretleri korunur; onay kontrolleri maçın tüm verilerini kapsar.

### Takım top kayıpları

Takımın maç TOV toplamı oyuncuya yazılmayan top kayıplarını da içerebilir; çeyrek tablolarıyla aynı kapsamda olmayabilir. Bu fark yanlış tutarsızlık veya kontrol kutusu üretmez. Kaynak takım TOV değeri korunur; oyuncunun kendi periyot toplamları kontrol edilmeye devam eder.

### Oyuncu düzeltmelerinde toplamların güncellenmesi

Veri İnceleme ekranında bilinen bir oyuncu sayısı değiştirildiğinde, değişiklik farkı aynı dönemin takım değerine uygulanır. Q1–Q4 veya uzatma düzenlemesi aynı oyuncunun ve takımın maç toplamına da uygulanır. Maç toplamı düzenlemesi çeyreklere dağıtılmaz. Takım toplamları oyunculardan yeniden hesaplanmaz; oyuncuya yazılmayan takım top kayıpları gibi mevcut farklar korunur. Yalnızca düzenlenen istatistik alanı etkilenir; şut değişikliği PTS gibi başka alanları tahminen değiştirmez. Takım hücresinin doğrudan düzenlenmesi yalnızca o hücreyi değiştirir.

Bilinmeyen önceki oyuncu değeri için fark hesaplanmaz. Eksik/bilinmeyen hedef toplamlar oluşturulmaz veya sıfır sayılmaz; ekranda manuel kontrol açıklaması gösterilir. Herhangi bir hesaplanan toplam negatif veya tam sayı sınırının dışında olursa düzenlemenin tamamı reddedilir. Sayı alanını geçici olarak temizlemek toplamları değiştirmez; boş bırakıp çıkıldığında son geçerli değer geri gelir.

Line-score, orijinal kaynak ve diğer oyuncular değişmez. Otomatik değişen hücreler de kaynak farklarıyla vurgulanır, taslak isteğinin `edits` listesine son değerleriyle katılır ve mevcut API üzerinden kaydedilip onay geçmişine girer. Backend bu son değerlere farkı tekrar uygulamaz. İlgili kontrol kutuları yeniden doğrulanır. Var olan tutarsızlıklar fark uygulamakla kendiliğinden giderilmiş sayılmaz; tüm kontroller ve insan onayı geçerlidir. Bu davranış için yeni migration gerekmez.

### İnceleme taslağını sıfırlama

Veri İnceleme ekranındaki **Taslağı sıfırla** düğmesi, ekrandaki onaydan sonra kaydedilmiş taslağı ve kaydedilmemiş düzenlemeleri orijinal kaynak değerlerine döndürür. Oyuncu/takım düzeltmeleri (otomatik toplam değişiklikleri dahil), kontrol işaretleri, gerekçe ve onaylayan adı temizlenir. İnceleme **İnceleme bekliyor** durumuna döner. İşlem veritabanında saklanır; sayfa yenilendiğinde eski taslak geri gelmez.

`POST /api/data-reviews/{id}/reset` isteği `{ "version": 4 }` alır. Application servisi işlemi maç kilidi ve transaction içinde yürütür, sürümü artırır. Güncel olmayan veya onaylanmış kayıtlar `409` ile reddedilir. Orijinal kaynak, sorun kayıtları, onay geçmişi ve maç istatistikleri değiştirilmez. Önceki onaydan sonra açılmış bir taslak sıfırlanırsa önceki onaylı veriler normal sorgularda kullanılmaya devam eder. Sıfırlama sonrası önceki onaylı verinin gelişmiş istatistik koruması `ProtectApprovedStatsOnReviewReset` migration’ıyla view’lara da uygulanır. Bu migration yalnızca sorgu tanımlarını günceller; tablo/sütun veya maç verisi değiştirmez.

## Depth Chart

Depth chart işlemleri iki ayrı sayfaya ayrılmıştır:

- **List → Depth Charts:** sezon, takım adı/kodu ve veri durumuyla filtrelenen takım listesi; takım detayı, kaynak bağlantısı, çekim zamanları ve saklanan sürümler. Başarılı veri henüz yoksa takım yine listelenir. Tam katalog doğrulanmadıysa eldeki takım listesi eksiksiz lig kapsamı gibi gösterilmez.
- **Scrape → Depth Charts:** varsayılan **ESPN · 2026–27** kaynağı günümüz sezonunu yeniler. Geçmiş sezonlar için **Basketball Reference** kaynağını seçip **Eksikleri çek** veya **Seçilen sezonları yeniden çek** ile başlatın. Backend her seçilen sezonun bütün NBA takımlarını keşfeder; takımın kendi box-score kaydının bulunması gerekmez. Normal çekim güncel parser ile kayıtlı chart’ları atlar; yeniden çekim kaynağı tekrar doğrular.

Başlatma isteği `POST /api/depth-charts/runs` adresine örneğin `{ "seasonEndYears": [2027], "forceRefresh": true, "provider": "espn" }` gönderir. UI sezon kapsamını API’den alır. ESPN yalnız 2026–27, BRef yalnız önceki sezonlar için kullanılabilir; backend aynı kısıtlamayı uygular. Takım keşfi sürerken kesin hedef sayısı bilinmeyebilir; boş sayı sıfır olarak gösterilmez. Keşif sonuçları ve chart hedefleri ayrı izlenir. Bir sezon keşfi başarısızken diğer hedeflerin bitmesi işin tamamen başarılı olduğu anlamına gelmez.

Çalışma geçmişi ve takım sonuçları kalıcıdır. Başarısız sezon keşfi, tek chart hedefi veya uygun eksiklerin tamamı yeni bir çalışmada yeniden denenebilir. Sayfa yenilendiğinde aktif depth işi bulunur. Box-score ve depth chart çekimleri aynı aktif iş slotunu paylaşır; App `/api/scraping/active-run` ile türden bağımsız durumu izler. İptal veya sonucun veritabanına yazılmasını bekleme sırasında yeni iş açılmaz. Başka sekmede başlayan işlemle yarış olursa backend’in yapılandırılmış `409` yanıtı doğru çalışmaya yönlendirir.

BRef chart’ı bir **sezon özetidir**. ESPN chart’ı PG, SG, SF, PF ve C için **Starter / 2nd / 3rd / 4th / 5th** tercihlerini taşır. Bu sıralar ESPN’in pozisyon tercihleridir; maçın açıklanan aktif ilk beşi olarak yorumlanmaz. Boş ESPN tercihleri gösterilir ve sonraki tercihler yukarı kaydırılmaz. Bir pozisyonun boş olması ve kaynakta doğrulanan tüm chart’ın boş olması desteklenir. Detay ve geçmiş kaynak sürümleri oyuncu kartlarıyla gösterilir; MP/Pts/Reb/Ast/WS istatistikleri ekranda bulunmaz. BRef kaynak istatistikleri backend geçmişinde saklanır; ESPN için yalnız oyuncu, pozisyon ve tercih sırası kullanılır. Sakatlık işaretleri oyuncu adından ayrılır ve oyuncuyu chart’tan çıkarmaz.

Sürüm seçici sistemin sakladığı içerikleri açar. Çekim zamanı kadronun geçmişteki bir maç gününde geçerli olduğu tarih değildir. Son deneme başarısızsa önceki başarılı chart korunur ve son hata ayrıca görünür. Bu özellik için backend’de **AddDepthCharts** migration’ı ve güncel API gerekir; otomatik migration uygulanmaz. Backend README’deki migration adımlarını tamamladıktan sonra backend’i yeniden başlatın.

### Temsilî depth chart browser kontrolü

Gerçek kaynağa veya veritabanına erişmeden kontrol için `node tests/mock-api.mjs`, ayrı terminalde `API_TARGET=http://127.0.0.1:5090 npm run dev` çalıştırın. Node sürümü `package.json` içindeki gereksinimi karşılamalıdır. Test API’sindeki `POST /__test` yalnız bu yerel fixture’da bulunur; üretim API’sinin parçası değildir.

Örnek senaryo gövdesi `{ "scenario": "depth-partial" }`. Senaryoyu değiştirdikten sonra tarayıcıyı yenileyin:

| Senaryo | Kontrol |
| --- | --- |
| `listing` | 72 maç, üç sayfa, birleşik filtreler ve sürüm kontrollü Review taslağı |
| `success` | Beş sezon, 2026–27 için bilinmeyen tam katalog, kayıt/sürüm filtresi |
| `depth-hold` | Başlatılan iş keşif aşamasında bekler; diğer iş türü engellenir |
| `depth-discovery` | İlk yüklemede aktif keşif işi bulunur |
| `depth-partial` | Chart sayacı bitmişken başarısız sezon keşfi ve keşif retry |
| `depth-stale` | Önceki başarılı chart ve son 403 hatası birlikte görünür |
| `depth-empty` | Beş pozisyon grubu bulunan doğrulanmış boş chart |
| `depth-no-seasons` | Box-score bulunan sezon yok |
| `hold` | Aktif box-score işi depth başlatmayı engeller |

`depth-hold` sırasında aynı endpoint’e `{ "depthPhase": "processing" }`, `{ "depthPhase": "finalization_pending" }` veya `{ "depthPhase": "finished" }` göndererek aşamaları ilerletin. `GET /__test` kaydedilen API isteklerini gösterir. Kaynak uyarısı, boş SF grubu, sıfır MP/Reb, eksik Pts ve negatif WS normal temsilî takım detayında da bulunur.


## Depth chart düzenleme

**List → Depth Charts → Göster**, `#/list/depth-charts/detail?teamSeasonId=...` adresindeki bağımsız takım detayını açar. Tablo sayfasında detay gösterilmez; **Listeye dön** filtreleri ve sayfalamayı korur. Eski `teamSeasonId` içeren liste bağlantıları yeni detay sayfasına yönlendirilir. Scrape sonuçlarındaki **Göster** de aynı detaya gider.

PG/SG/SF/PF/C sütunlarındaki oyuncu kartlarını tutamaçlarından sürükleyerek pozisyon/sıra değiştirebilirsiniz. Klavye ve pozisyon/yukarı-aşağı kontrolleri de kullanılabilir. **Kopyala** ayrı UUID ile yeni kart oluşturur; aynı isim aynı pozisyonda da bulunabilir. **Sil** yalnız seçilen kartı taslaktan kaldırır. Bütün kartların silindiği boş bir düzen kaydedilebilir.

Hareketler, kopyalama ve silme önce taslağı değiştirir. **Kaydet** backend'e yazar; **Değişiklikleri geri al** son kaydı yükler. **Kaynak düzenini yükle** güncel kaynağı taslağa getirir ve Kaydet ile kalıcı olur. Takım/sezon düzeni yeniden açıldığında geri gelir. Menüyle gezinirken kaydedilmemiş taslak bellekte korunur; sekme kapatma/yenilemede uyarı gösterilir. Kalıcı saklama için Kaydet kullanılmalıdır.

2026–27’de ilk ESPN geçişi etkin düzeni ESPN’e geçirir; eski manuel düzen revizyonları ve BRef sürümleri geçmişte kalır. Sonraki ESPN çekimleri geçişten sonra kaydedilmiş manuel yerleşimi ezmez. Kaynak güncellenmişse açıklama görünür. Başka sekme veya kaynak güncellemesiyle sürüm çakışırsa taslak korunur; güncel kayıt yüklenip yerel değişiklikler kontrol edilmelidir. Geçmiş kaynak sürümleri salt okunur isim kartları olarak açılır.

Bu özellik için backend'de **AddDepthChartLayouts** migration'ı ve güncel API gerekir. Ek npm bağımlılığı yoktur. Yerel mock API'de `{ "depthLayoutSourceVersion": 3 }` kontrolü, manuel düzen korunurken yeni kaynak senaryosunu üretir.

## İkinci box-score kaynağı: NBA.com

**Scrape → Box-Scores → Kaynak** alanında Basketball Reference varsayılandır. BRef tek gün ve tarih aralığı davranışı korunur. **NBA.com · Tek maç** seçildiğinde sezon ve tamamlanmış normal sezon maçının box-score URL’si girilir. NBA için bu sürüm yalnız tek maç URL’sini destekler; günlük takvim ve tarih aralığı keşfi bulunmaz.

Örnek istek: `POST /api/scraping/runs` için `{ "provider": "nba", "sourceGameUrl": "https://www.nba.com/game/cle-vs-phi-0022600006/box-score", "seasonEndYear": 2027, "mode": "manual" }`. Çalışma geçmişinde kaynak görünür; yeniden deneme orijinal çalışmanın kaynağını kullanır. BRef, NBA ve depth işleri aynı global iş slotunu paylaşır. Kaynak HTTP 403 döndürürse UI bunu açık hata olarak gösterir; sahte başarı veya boş istatistik kaydı üretilmez. NBA sayfasına başka bir tarayıcıda erişilebilmesi backend erişiminin de başarılı olacağını garanti etmez.

Tarih filtreleri **NBA maç günü** içindir; Türkiye’de maçın gece yarısından sonraya denk gelmesi bu tarihi değiştirmez. NBA kaynak detayında varsa başlangıç zamanı ayrıca `Europe/Istanbul` saat diliminde gösterilir.

**List → Box-Scores** aynı kanonik maçı tek satırda gösterir. Kaynak rozetleri ve **Kaynak kaydı** filtresi o kaynaktan kayıt bulunmasını belirtir; kullanılan istatistiklerin kaynağını değiştirmez. Maç detayının altındaki **Maçın kaynak kayıtları** NBA’nin saklanan değerlerini salt okunur açar ve Review kaydına bağlar. NBA v1 kaynak görünümünde maç toplamı temel istatistikleri ile dönem skorları vardır; dönem box-score ve gelişmiş istatistikler varmış gibi doldurulmaz. Eksik/geçersiz alan `—`, gerçek sıfır `0` gösterilir. Doğrulanmamış takım TOV toplamı da boş değer ve kaynak uyarısıyla korunur.

**Scrape → Review → NBA kaynak kayıtları** kimlik eşleştirmelerini ve kaynak farklarını yönetir:

- `pending_identity`: takım/sezon veya franchise ve her NBA oyuncusu için açık seçim gerekir. **Yeni oyuncu oluştur** ayrı kanonik oyuncu oluşturur. **Tek adaylı önerileri uygula** yalnız insan tarafından basıldığında seçimleri doldurur; otomatik göndermez.
- `conflict`: mevcut kullanılan değer ile gelen NBA değeri yan yana gösterilir. Eşleştirmeler ve gerekçe kaydedildikten sonra farklar yeniden kontrol edilir. NBA değerlerini yayımlama ayrı, başlangıçta kapalı onay kutusudur. Onaylı manuel düzeltme varsa bu seçenek kapalıdır; mevcut onaylı istatistikler korunur.
- `published` / `matched`: kaynak yayımlanmış veya mevcut veriyle eşleşmiştir. Kimlikler değiştirilmez. Boş BRef oyuncu kimliği isteğe bağlı açık giriş ve gerekçeyle eklenebilir; terminal kayıtta bu işlem maç istatistiklerini yeniden yayımlamaz. İsimden BRef kimliği tahmin edilmez; başka oyuncuya ait kimliği backend reddeder.

Kaydedilmemiş eşleştirmeler, gerekçe ve mevcut Review taslakları sekmeler/sayfalar arasında bellekte korunur; sekme kapanışında uyarı verilir. Sürüm çakışmasında yerel seçimler korunur; güncel kaydı yüklemek açık seçim gerektirir. Kalıcı kayıt için formdaki kaydetme/onay düğmesini kullanın. Kaynak kayıtları API uçları: `GET /api/source-imports`, `GET /api/source-imports/{id}`, `POST /api/source-imports/{id}/resolve`, `GET /api/games/{id}/sources`.

Kaynak veya DB kullanmadan tarayıcı doğrulaması için mock API’yi yeniden başlatıp `POST /__test` gövdesi `{ "scenario": "nba" }` gönderin. Sentetik #101 eşleştirme, #102 kaynak farkı, #103 onaylı manuel veri koruması senaryolarıdır. Mock maç URL’si `https://www.nba.com/game/hou-vs-okc-0022500001/box-score`, sezon 2025–26’dır. `{ "sourceImportChange": 101 }` sürüm çakışmasını; `{ "scenario": "nba-blocked" }` sonrasında NBA çekimi başlatılması HTTP 403 ve kaynak kaydı oluşturmama davranışını doğrular.

`nba-blocked` yeniden denendiğinde 403 sürer ve maç takip satırı oluşturulmaz. Kaynak erişiminin düzeldiğini taklit etmek için geçmişi silmeden `{ "nbaAccessRecovered": true }` gönderin; bundan sonraki açık yeniden deneme yeni kaynak yanıtını ve kimlik eşleştirmesi bekleyen kaydı oluşturur. Eski çalışmanın 403 yanıtı kendi geçmişinde kalır.

## ESPN depth chart kimlikleri

ESPN takım ve oyuncu kimlikleri BRef/NBA kimliklerinden bağımsız eşlenir. Kaynak kimliği belirsizse chart yayımlanmaz; Scrape → Depth Charts içindeki **ESPN kimlik eşleştirmeleri** bölümünde takım ve oyuncu seçimleri açıkça yapılır. Adaylar otomatik seçilmez. Eşleşme yoksa **Yeni oyuncu oluştur** seçilebilir; kaydetmek için gerekçe gerekir. Kayıtlı haricî kimlikler yeniden atanamaz. Kimlikler kaydedildikten sonra **Bu takımın chart çekimini yeniden dene** ile kaynak işlenir.

Eşleştirmeler `GET /api/depth-charts/runs/{runId}/identities` ve `POST /api/depth-charts/runs/{runId}/teams/{teamSeasonId}/identities` kullanır. Yalnız tamamlanmış ESPN çalışması ve saklanmış kaynak yanıtı üzerinden işlem yapılır; snapshot kimliği değişirse eski seçimler kaydedilemez.

Liste, detay, çalışma geçmişi ve kaynak sürümlerinde gerçek sağlayıcı bilgisi gösterilir. Detayın kaynak bağlantısı ve çekim zamanı API’den gelir; ESPN için BRef URL’si üretilmez. Kaynak sürümü veya etkin düzen değişince açık eski taslak korunur fakat açıkça güncel kayıt yüklenmeden kaydedilemez. Sürükleme, pozisyon/sıra, Kopyala, Sil ve Kaydet aynı davranışı korur. Manuel düzen tercihleri kesintisiz yeniden sıralanır; özgün kaynak sıraları geçmiş kaynak sürümünde değişmeden kalır.

Temsilî UI kontrolü için `{ "scenario": "depth-espn" }` senaryosu, 2026–27 Lakers chart’ını ve PG pozisyonunda boş 2nd tercihi üretir. Bu veri sentetiktir.

## Players

Sol menüdeki **Players**, seçili sezonda maç veya kaynak depth chart ilişkisi bulunan oyuncuları tek kanonik `PlayerId` ile listeler. Ad araması, ortak sezon ve tam takım/sezon kimliği filtresi, sunucuda uygulanan 25/50/100 oyunculuk pagination vardır. Maç oynamamış depth chart oyuncuları da profilden açılır. Takım ve pozisyonlar kaynak ilişkilerini gösterir; elle düzenlenmiş kartlar profil bilgisi sayılmaz.

`#/players/detail?playerId=...&seasonEndYear=2027` ayrı oyuncu profilidir. Sezon ve **Bütün takımlar / takım** seçimi, sezon özeti, son 5/10 ve maç listesini tek `GET /api/players/{playerId}/seasons/{year}?teamSeasonId=...&page=1&pageSize=10` yanıtından birlikte günceller. İlk açılış sezonu backend’den alınır. Sezon değişimi takım filtresini, sezon/takım değişimi maç sayfasını sıfırlar. İptal edilen veya farklı seçime ait yanıtlar ekrana uygulanmaz. Maç tablosu 10/25/50 satırlık pagination ve ek istatistik görünümü sunar. Sezon geçmişi her sezonu bütün takımları kapsayan tek satırda gösterir; sezon satırı bütün profilin seçimini değiştirir.

Ortalamalar tamamlanmış normal sezon maçlarının toplam istatistiklerinden gelir. DNP/inactive maç listesinde görünür fakat ortalamaya ve son 5/10 hesabına girmez. Eksik alan `—`, gerçek sıfır `0`, deneme yokken şut yüzdesi `—` gösterilir. Veri kapsamı ayrıca belirtilir; yüzde, maç yüzdelerinin ortalaması yerine toplam isabet/denemeden gelir. Yeni maç veya onaylanmış düzeltme sonraki profil okumasına yansır; **Profili yenile** açık sayfayı günceller. Kalıcı sezon ortalaması tablosu veya otomatik arka plan scrape görevi eklenmez.

Depth chart ve kullanılan box-score tablolarındaki kanonik oyuncu isimleri profile bağlanır. Kaynak oyuncu kimliği henüz eşlenmemişse isim bağlantıya dönüşmez. Kaynak verilerindeki NBA/ESPN oyuncu ID’leri kanonik ID yerine kullanılmaz. Sürükleme yalnız mevcut kart tutamacından devam eder; isim bağlantıları kopyalama, silme ve bellekteki taslakları değiştirmez. Profil → **View details** → **Oyuncu profiline dön** akışı sezon, takım ve sayfalama seçimini korur. Takım veya maçtan açılan profil de geldiği ekrana döner. URL’deki `returnTo` yalnız normalize edilmiş yerel sayfa adreslerini kabul eder; haricî adresler ve sınırsız iç içe dönüş zincirleri kabul edilmez.

API: `GET /api/players?search=...&seasonEndYear=2027&teamSeasonId=...&page=1&pageSize=25` ve ortak profil endpoint’i. Mevcut DB yapısı kullanılır; bu UI için ayrıca migration gerekmez.

Temsilî tarayıcı kontrolü: yerel mock API’ye `POST /__test` gövdesi `{ "scenario": "players" }` gönderin. `#/players` 35 tekil oyuncuyu iki sayfada gösterir; #1 sezon içinde iki takımda görünür, DNP/inactive ve eksik istatistiği vardır; #2 yalnız depth chart oyuncusudur; #3 gerçek sıfır dakika/istatistik ile sıfır şut denemesini gösterir. #1 profilinin son 5/10 özeti sayfa değişiminde sabit kalır. `{ "scenario": "players-delayed" }` 2025–26 yanıtını geciktirir; hızlıca 2026–27’ye dönüldüğünde eski yanıt yeni seçimi değiştiremez. Fixture verileri sentetiktir ve gerçek DB’ye yazılmaz.

## Oyuncu kartları: üç ayrı görünüm

Sol menüde **Oyuncu kartları**, ilk girişte **1. Sabit sezon kartları** (`#/player-cards/annual`) akışını açar. `#/player-cards` aynı ekrana yönlenir. İkinci bağlantı **2. Günlük sezon içi veriler** (`#/player-cards/daily`), üçüncü bağlantı **3. Tarihsel veri setleri** (`#/player-cards/historical`) görünümüdür. Mevcut annual/daily deep link'leri korunur; her sayfa kendi sezon, referans ve sayfalama seçimini ayrı tutar. Tarihsel görünüm seçim/önizleme, açık üretim başlatma ve çalışma/ilerleme takibinin yanında eski veri seti ve oyuncu-gün sonuçlarını salt okunur inceleme sunar.

### Sabit sezon kartlarını hazırlama

Bu akış yalnız seçtiğiniz tamamlanmış sezonun verilerini kullanır; **önceki sezonun sabit kartını istemez**. Örneğin arşivin ilk sezonu 2022–23 ise kendi maçlarıyla 2022–23 kartlarını oluşturabilir, ardından 2023–24 günlük durumlarında bunları referans seçebilirsiniz.

1. **Kartların sezonu** alanından sezonu seçin. Mevcut yayımlanmış kart sayısı ve son yayın gösterilir. **Mevcut yayını incele**, yeni üretim başlatmadan eski kartları açar. Devam eden sezon listelenir fakat kapsam kontrolü ve sabit üretim kapalıdır.
2. **Kapsamı kontrol et** salt okunur sezon kapanışı/kaynak doğrulamasıdır. Kaynak eksikse açıklama gösterilir; hazır kapsam aynı seçime ait olmadan Başlat açılmaz.
3. **Sabit kart üretimini başlat** yalnız açık kullanıcı tıklamasıyla `{ seasonEndYear, idempotencyKey }` gönderir. Önceki sezon yayını veya günlük kayıt gönderilmez. Çalışma geçmişinde kaynak hazırlığı (`capturing` dahil etkin iş takibi), oyuncu hedef/başarı/hata sayıları ve yayın sonucu izlenir; durdurma ve hazır frozen girdilerle yeniden deneme desteklenir.
4. Yayından **Oyuncuları göster** ile 25/50/100 oyunculuk listeyi, **Sabit kartı incele** ile H1/H2 toplam/maç başı değerleri, geçerli/eksik gözlem sayıları, ham FT/2P/3P isabetleri, rol ve kapsam açıklamalarını açın. Sabit kartta günlük isabet dengelemesi uygulanmaz; kartın yüzdesi sonraki sezonun günlük dengelemesine referans olur.
5. Tamamlanan çalışmadaki bağlantı sonraki sezonun günlük ekranına, ilgili sabit yayın seçili olarak geçer. Kaynak düzeltmesi yeni sürüm olarak üretilebilir; eski yayın/kartlar silinmez.

API tabanı `/api/player-cards`: `GET annual-options`, `GET annual-jobs/preview?seasonEndYear=...`, `POST annual-jobs`, `GET annual-jobs`, `GET annual-jobs/{id}`, `POST annual-jobs/{id}/cancel`, `POST annual-jobs/{id}/retry`, `GET annual-batches?seasonEndYear=...`, `GET annual-batches/{publicationId}/players`, `GET annual-cards/{cardId}`.

Backend'de **20261029140337_AddAnnualCardManagement** migration'ı gerekir; `ml` şeması 14 tabloya çıkar. Canonical `nba` kayıtları değişmez. Annual ve daily işleri aynı backend kabul/liderlik kuralını kullanır; aynı anda iki akış üretim yapmaz. Ekran diğer akışta bilinen aktif işi gösterir, backend olası yarışları 409 ile reddeder. Sayfa açılması, sekme geçişi, GET, mevcut yayın inceleme ve önizleme üretim başlatmaz.

### Günlük oyuncu kartlarını yönetme

**2. Günlük sezon içi veriler** → `#/player-cards/daily` ekranını açın. Sezonu, kesim başlangıç/bitiş günlerini ve **önceki sezonun yayımlanmış sabit kartlarını** seçin. Tek gün için iki tarih aynı olmalıdır; geçmiş sezonların kronolojik üretimi aynı aralık formundan yönetilir. Kesim günü NBA maç günüdür: 15 Ocak kaydı yalnız 15 Ocak'tan önce tamamlanmış maçları içerir. İnceleme bekleyen maçlar kapsam ve paydalardan dışlanır.

1. **Kapsamı kontrol et** yalnız okur; sezon/referans/tarih kapsamını doğrular. Sayaçlar seçilen aralığın son kesim gününe aittir. Kaynak eksikse açıklama gösterilir ve Başlat açılmaz. Önceki sezon yayını olmayan sezon seçilebilir, fakat üretim kapalı kalır. **Sabit kartları hazırla** bağlantısı gereken önceki sezon seçili şekilde ilk akışa götürür.
2. **Üretimi başlat** açık kullanıcı işlemiyle kalıcı bir iş oluşturur. Sayfanın açılması, yenilenmesi, tarih seçimi ve GET istekleri üretim başlatmaz; otomatik cron eklenmez.
3. Çalışma geçmişinden işi seçin. Gün başına veri kesiti, oyuncu başarı/hata sayıları, açıklama ve yayımlanmış sonuç görünür. **Durdur** tamamlanmış kayıtları silmez. **Tamamlanamayan günleri yeniden dene** ayrı bir iş açar; başarılı günler korunur. Backend yeniden başlatma/bağlantı sorunlarının durumu yenileyerek izlenebilir; belirsiz gönderim hatasında aynı istek anahtarı kullanılır.
4. **Kaydedilmiş günlük sonuçlar** bölümünde en son 50 yayını veya belirli bir kesim gününü seçin. Oyuncu listesi 25/50/100 satır sayfalanır. **Kartı incele**, o kayıtla sabit referansını birlikte açar: H1/H2, sezon içi + son 5/10/20, toplam/maç başı/ağırlıklı maç başı, FT/2P/3P ham ve 20 denemeyle dengelenmiş yüzdeler, rol ve kapsam açıklamaları. `—` bilinmeyen değerdir; sıfır değiştirilmez. Mevcut Players profili ham güncel özet olarak ayrı kalır.

Kart üretimleri scrape çalışmasının UI slotunu paylaşmaz; kart işlerinin çakışması kendi backend kurallarıyla engellenir. Aktif iş okunması yalnız sayfa görünürken sürer; tamamlanan işler sürekli sorgulanmaz. Sezon, tarihler, sabit yayın, iş, günlük yayın, oyuncu kaydı ve sayfalama URL'de taşınır. Önizleme yalnız tam aynı seçime aitse Başlat açılır; geciken/iptal edilmiş farklı seçime ait yanıtlar ekrana uygulanmaz.

API tabanı `/api/player-cards`: `GET daily-options`, `GET daily-jobs/preview`, `POST daily-jobs`, `GET daily-jobs`, `GET daily-jobs/{id}`, `POST daily-jobs/{id}/cancel`, `POST daily-jobs/{id}/retry`, `GET daily-batches`, `GET daily-batches/{publicationId}/players`, `GET daily-states/{stateId}`. Backend oyuncu kartı migration'ları ve çalışan API/işçi gerekir; yeni npm paketi yoktur. Vite 8 için package.json'daki Node sürüm aralığını kullanın (Node 20.19+ veya 22.12+).

Sentetik tarayıcı testi için mock API'yi ayrı portta başlatıp Vite `API_TARGET` değerini bu adrese yönlendirin. `POST /__test` ile `cards` (başarı), `cards-partial` (son gün hata, yalnız o gün yeniden deneme), `cards-hold` (iptal), `cards-source-missing` (önizlemede kaynak engeli) senaryoları seçilir. Başarı senaryosu 31 sentetik oyuncuyla iki sayfa ve H1/H2 detaylarını sunar. GET/önizleme iş veya yayın oluşturmaz; bu fixture gerçek DB'ye veya kaynak sitelere erişmez.


Sabit akışın sentetik fixture'ı `tests/mock-annual-cards.mjs` dosyasındadır. Mock API `POST /__test` için `annual` (başarı ve mevcut yayını üretimsiz inceleme), `annual-partial` (önceki yayını koruyup frozen retry), `annual-hold` (iptal), `annual-source-missing` (önizleme engeli) senaryolarını destekler. Annual/daily fixture'ları ortak aktif iş kuralını ve yeni annual yayının günlük referans seçeneklerinde görünmesini birlikte taklit eder. Fixture'lar hiçbir gerçek DB veya kaynak isteği yapmaz.

29 Ekim 2026 UI doğrulaması: **116 Node testi ve production build geçti**. Yedi yeni annual kontrolü ilk arşiv sezonunda önceki kart gerekmemesi, devam eden sezon sınırı, route/API sözleşmeleri, salt okunur açılış/önizleme, yayınların korunması, partial/retry/cancel annual → daily referans geçişini ve kaynak hazırlığında polling/aktif iş engelinin sürmesini doğrular. Gerçek backend'de üretim başlatılmadı.

### Tarihsel veri seti kapsamını inceleme

**3. Tarihsel veri setleri** → `#/player-cards/historical` ekranında tamamlanmış hedef sezonu, hemen önceki sezonun tam sabit yayınını ve tarih aralığını seçin. Referans yayını otomatik latest seçilmez. Önceki yayınlar 25'er kayıt gösterilir; seçili kimlik başka sayfada olsa da korunur. URL'deki `seasonEndYear`, `referencePublicationId`, `fromDate`, `toDate`, `referencePage`, `page` ve `pageSize` seçimleri geri/ileri ve yenilemede taşır.

**Kapsamı kontrol et** yalnız kaynak hazırlığını okur. Sonuçta seçilen aralığın maç günü, maç, inceleme nedeniyle dışlanan maç ve beklenen oyuncu-gün sayıları; 25/50/100 satırlık maç günü tablosu ve kaynak açıklamaları bulunur. **Sezon kaynağının tamamı** ayrı açılır: bu sayıların tüm kaynak sezonuna ait olduğu, seçili bir hafta veya ayın sayısı olmadığı belirtilir. Gün başında bilinen oyuncu sayısı yalnız o gün maç yapan takımların kadrosu değildir; önceki annual oyuncuları ve daha önce gözlenmiş oyuncuları kapsar.

Kaynak kapsamının doğrulanması, oyuncu-günlerin hesaplanıp yayımlandığı anlamına gelmez. Kaynak eksikliği, kalite engeli ve API hatası açıklamaları ayrı gösterilir; `—` bilinmeyen, `0` gerçek sıfırdır. Uygun önceki yayın yoksa ilgili sabit sezon kartı sayfasına gidilebilir; bu bağlantı üretim başlatmaz. Seçim değişimi, bağlantı kaybı ve seçenek yenileme eski önizlemeyi geçersizleştirir. Geç gelen başka sezon/sayfa veya başka kapsama ait yanıt yeni seçime uygulanmaz.

Seçim ve önizleme `GET /api/player-cards/historical-options` ve `GET /api/player-cards/historical-jobs/preview` kullanır. Sayfa açılışı, seçim ve yenileme POST göndermez. Veri seti/oyuncu-gün ayrıntıları aşağıdaki salt okunur inceleme bölümündedir. Yeni npm paketi veya DB migration gerekmez.

Sentetik fixture `tests/mock-historical-cards.mjs` içindedir. Mock API'de `POST /__test` için `historical-ready`, `historical-no-references`, `historical-waiting-source`, `historical-blocked-quality`, `historical-existing-source`, `historical-delayed-references`, `historical-delayed-options`, `historical-delayed-preview`, `historical-mismatched-preview` ve `historical-error` senaryoları vardır. Bu seçim/önizleme senaryoları kaynak, dataset, iş ve oyuncu-gün sayaçlarını 0 tutar; tarihsel üretim POST'u kabul etmez ve gerçek DB veya kaynak isteği yapmaz. UI test/derleme ve tarayıcı doğrulama sonuçları [teknik belgede](../server/docs/architecture/tarihsel-oyuncu-veri-seti-ui-secim-ve-onizleme.md) tutulur.

### Tarihsel üretimi yönetme

Başarılı kapsam kontrolünden sonra **Üretimi başlat**, seçili hazır kaynağı kullanır; ilk üretimde önizlemenin kaynak hash'iyle hazırlama isteği oluşturur. **Kaynağı yenileyerek üret**, son önizlemedeki sürümü seçerek kaynak hazırlığı ve veri seti üretimini başlatır. İçerik değişmişse ayrı sürüm oluşur; önceki yayımlar korunur. Ekranı açmak veya bağlantıyı yenilemek üretim başlatmaz.

**Tarihsel üretim çalışmaları** bölümü sezon/durum filtresi ve 25/50/100 satırlık sayfalarla geçmişi okur. `jobId`, `jobPage`, `jobPageSize`, `jobStatus` URL'de korunur. Çalışma seçildiğinde kendi sezonu, sabit referansı, tarih aralığı, hazır gün/oyuncu-gün sayıları, checkpoint ve hata açıklaması görünür. Kaynak bağlanmadan önce bilinmeyen hedefler `—` kalır. Hesaplamanın `prepared` olması henüz yayın değildir; `succeeded` ve yayımlanmış veri seti ayrı doğrulanır. İlerleme sayfa görünürken izlenir.

**İptal iste**, işi güvenli durdurmaya yönlendirir; `cancel_requested` sırasında takip sürer. **Kaldığı yerden yeniden dene**, durmuş denemenin aynı frozen girdilerini kullanan child işi başlatır ve hazır günleri korur. Formun güncel seçimi eski işin girdilerini değiştirmez.

Sonucu belirsiz kalan POST'un exact kapsamı ve anahtarı sekmenin oturum deposunda saklanır. Sayfa yenilendiğinde de **Aynı isteği yeniden gönder**, aynı payload/anahtarı kullanır; otomatik POST tekrarı yapılmaz. Gerçek üretimi kullanıcı UI'dan başlatır. Geliştirme mantığı, fixture senaryoları ve doğrulama sonuçları [UI üretim takibi belgesinde](../server/docs/architecture/tarihsel-oyuncu-veri-seti-ui-uretim-takibi.md) tutulur.

### Eski tarihsel hesap verilerini kalıcı temizleme

Durmuş çalışmayı seçip **Verileri kalıcı sil** açın. Önizleme aynı yarım veri setini kullanan tüm denemeleri ve silinecek gün/oyuncu/pencere/yarı kayıtlarını gösterir. Gösterilen `VERİ SETİ #… SİL` metni aynen yazıldığında **Onaylanan kayıtları kalıcı sil** etkinleşir. Bu işlem gerçek hesap kayıtlarını siler; ortak ham kaynak, sabit sezon yayınları ve diğer veri setleri korunur. Yayımlanmış veya aktif üretimler temizlenemez.

Silme sonucu ağ hatası nedeniyle belirsizse istek oturumda korunur; **Aynı isteği yeniden gönder** aynı silme makbuzunu getirir. Eski üretim istek anahtarlarının tekrar gönderilmesi silinen veriyi yeniden oluşturmaz. Backend'de `20261102200123_AddHistoricalDatasetCleanup` migration'ı ve güncel API gerekir. Sentetik `historical-production-cleanup` fixture'ı gerçek veritabanına erişmeden önizleme/onay/silme akışını sunar. [Teknik akış ve testler](../server/docs/architecture/tarihsel-veri-kalici-temizleme.md).

### Veri seti, maç günü ve oyuncu-gün inceleme

Sayfanın üstündeki **Veri setlerini incele** düğmesi, üretim formunun altındaki salt okunur inceleme bölümüne geçer. Sezon ve veri seti durumu filtresiyle 25/50/100 satırlık listeden belirli bir seti seçin. Yayımlanmış çalışmadaki **Yayımlanan veri setini incele** de exact veri seti ve manifest'i açar. Liste filtresi veya üretim formu değişince açık set başka bir sürümle değiştirilmez.

1. **Veri setini incele** kendi kaynak/ref/profil bağı, tarih kapsamı ve gün/oyuncu-gün sayımlarını gösterir. Eski yayımlar ayrı açılabilir. Manifest uyuşmazlığında sayısal ayrıntı engellenir; latest sürüm otomatik seçilmez.
2. **Günü incele**, dondurulmuş maç takvimindeki belirli kesim gününü açar. Henüz hesaplanmamış günün beklenen oyuncu sayısı `—` olabilir; kayıt bulunmaması sıfır istatistik anlamına gelmez. Building setlerin gün/oyuncu metadata'sı görülebilir; sayısal ayrıntı yalnız yayımlanmış sette açılır.
3. Günün oyuncuları 25/50/100 satır sayfalanır; **Oyuncu kimliği** filtresi exact canonical ID ile arar. **Oyuncu-günü incele**, seçili oyuncunun kayıtlı H1/H2 × sezon/5/10/20 sonuçlarını açar. Seçili oyuncu başka sayfada olsa da korunur.
4. **Tarihsel istatistik gösterimi** toplam, maç başı veya yakın maç ağırlıklı maç başını seçer. Geçerli/eksik/etkin destek, ham/ağırlıklı/20 denemeyle dengelenmiş FT/2P/3P, rol/oranlar, recency ve kalite açıklamaları gösterilir. H1/H2 ve gösterim değişimi yeni API okuması veya hesaplama yapmaz. `—` bilinmeyen, `0` gerçek sıfırdır.
5. Sabit referansın durumu, sezonu ve kart/yayın kimliği ayrı görünür. Önceki sezon kartının sayıları bu yanıtta yoktur; **Önceki sezonun sabit kartını aç** exact annual yayın/karta gider. Kaynak, profil, sürüm ve hash alanları açılır ayrıntılardadır.

Kayıt `asOfDateExclusive` gününden önceki maçlardan oluşur; hedef günün maçları, devre arası gözlemi ve tahmin hedefleri bu sonuçta bulunmaz. Güncel oyuncu adı yalnız gösterim etiketidir; kimlik ve sürüm ID/hash alanlarıyla korunur. `datasetId`, `expectedManifestHash`, `asOfDateExclusive`, `playerId`, liste filtre/sayfaları ve `cardHalf`/`cardMode` URL'de taşınır. İnceleme endpoint'leri mevcut `historical-datasets` altındaki set, gün, oyuncu listesi ve yayın kapılı oyuncu ayrıntısı GET'leridir. POST, polling, yeniden hesaplama veya üretim yapılmaz.

`tests/mock-historical-inspection.mjs` sentetik fixture'ı 31 veri seti, 36 gün ve 31 oyunculuk kapsam; eski yayın, pending/failed gün, eksik kişisel annual, gerçek sıfır/null, geciken yanıt ve manifest uyuşmazlığı senaryolarını içerir. Bu fixture gerçek DB'ye veya kaynak sitelere bağlanmaz. Geliştirme mantığı ve kesin doğrulama sonuçları [UI inceleme belgesindedir](../server/docs/architecture/tarihsel-oyuncu-veri-seti-ui-inceleme.md). Sıradaki 18. görev bir haftalık izole pilottur; gerçek veri üretimi ve ölçek ölçümü bu UI teslimine dahil değildir.
