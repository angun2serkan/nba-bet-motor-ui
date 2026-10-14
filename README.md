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
