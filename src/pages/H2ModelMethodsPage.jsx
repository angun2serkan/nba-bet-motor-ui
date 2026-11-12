import { useState } from 'react';
import './h2ModelMethods.css';

const models = [
  { id: 'ridge', name: 'Ridge', summary: 'Özellikleri öğrenilmiş ağırlıklarla toplar.' },
  { id: 'random_forest', name: 'Random Forest', summary: 'Birçok karar ağacının tahminini ortalar.' },
  { id: 'catboost', name: 'CatBoost', summary: 'Ağaçlarla önceki tahminin hatalarını adım adım düzeltir.' },
  { id: 'ebm', name: 'EBM', summary: 'Özellik eğrilerini ve seçilen ikili etkileşimleri toplar.' },
];

function Formula({ label, children }) {
  return <div className="h2-method-formula"><math display="block" aria-label={label}>{children}</math></div>;
}

function Sum({ index, end }) {
  return <munderover><mo>∑</mo><mrow><mi>{index}</mi><mo>=</mo><mn>1</mn></mrow><mi>{end}</mi></munderover>;
}

function Prediction() { return <mover><mi>y</mi><mo>^</mo></mover>; }

function ModelNotes({ advantage, limit, source, sourceLabel }) {
  return <>
    <div className="h2-method-notes">
      <div><h4>Avantajı</h4><p>{advantage}</p></div>
      <div><h4>Dikkat edilecek nokta</h4><p>{limit}</p></div>
    </div>
    <a className="h2-method-source" href={source} target="_blank" rel="noreferrer">{sourceLabel} <span aria-hidden="true">↗</span></a>
  </>;
}

function Ridge() {
  return <>
    <p className="h2-method-lead">Her bilgiye bir ağırlık verir. Oyuncunun geçmiş rolü, güncel H1 süresi ve diğer özelliklerin ağırlıklı toplamından ham süre tahmini üretir.</p>
    <h4>Tahmin denklemi</h4>
    <Formula label="Tahmini H2 saniyesi, beta sıfır artı j birden p'ye beta j çarpı standartlaştırılmış özellik z j toplamıdır.">
      <Prediction /><mo>=</mo><msub><mi>β</mi><mn>0</mn></msub><mo>+</mo><Sum index="j" end="p" /><msub><mi>β</mi><mi>j</mi></msub><msub><mi>z</mi><mi>j</mi></msub>
    </Formula>
    <Formula label="Standartlaştırılmış özellik z j, x j eksi eğitim ortalaması mü j, bölü eğitim standart sapması s j'dir.">
      <msub><mi>z</mi><mi>j</mi></msub><mo>=</mo><mfrac><mrow><msub><mi>x</mi><mi>j</mi></msub><mo>−</mo><msub><mi>μ</mi><mi>j</mi></msub></mrow><msub><mi>s</mi><mi>j</mi></msub></mfrac>
    </Formula>
    <p>β₀ başlangıç düzeyidir; βⱼ öğrenilen ağırlıktır. μⱼ ve sⱼ yalnız eğitim geçmişinden hesaplanır. Sabit özellikte bölme yapılmaz.</p>
    <h4>Nasıl öğrenir?</h4>
    <Formula label="Beta sıfır ve beta ağırlıkları için, ortalama kare tahmin hatası artı lambda çarpı j birden p'ye beta j kare toplamı en küçük yapılır.">
      <munder><mo>min</mo><mrow><msub><mi>β</mi><mn>0</mn></msub><mo>,</mo><mi>β</mi></mrow></munder>
      <mo>[</mo><mfrac><mn>1</mn><mi>n</mi></mfrac><Sum index="i" end="n" /><msup><mrow><mo>(</mo><msub><mi>y</mi><mi>i</mi></msub><mo>−</mo><mi>f</mi><mo>(</mo><msub><mi>x</mi><mi>i</mi></msub><mo>)</mo><mo>)</mo></mrow><mn>2</mn></msup>
      <mo>+</mo><mi>λ</mi><Sum index="j" end="p" /><msup><msub><mi>β</mi><mi>j</mi></msub><mn>2</mn></msup><mo>]</mo>
    </Formula>
    <p>İlk terim geçmiş tahmin hatasını azaltır; λ terimi aşırı büyük ağırlıkları sınırlar. Başlangıç terimi β₀ bu cezaya dahil değildir. Etkileşim istenirse, örneğin faul × rol ayrıca bir özellik olarak eklenir.</p>
    <div className="h2-method-example"><h4>Temsili hesap</h4><p>480 saniye başlangıç + 90 saniye H1 katkısı − 30 saniye başka bir özellik katkısı = <strong>540 saniye, yani 9:00</strong>.</p></div>
    <ModelNotes advantage="Ağırlıkları incelemek kolaydır; günlük eğitim için sade bir karşılaştırma sağlar." limit="Karmaşık koşulları kendiliğinden kurmaz. İlişkili özelliklerin ağırlıkları tek başına önem veya neden-sonuç ölçüsü değildir."
      source="https://scikit-learn.org/stable/modules/linear_model.html#ridge-regression-and-classification" sourceLabel="Ridge yöntem kaynağı" />
  </>;
}

function RandomForest() {
  return <>
    <p className="h2-method-lead">Her ağaç, benzer özellikleri olan geçmiş oyuncu-maç kayıtlarını koşullara göre gruplar. Orman, ağaçların verdiği süreleri birlikte değerlendirir.</p>
    <h4>Tahmin denklemi</h4>
    <Formula label="Tahmini H2 saniyesi, T ağacın h t x tahminlerinin aritmetik ortalamasıdır.">
      <Prediction /><mo>=</mo><mfrac><mn>1</mn><mi>T</mi></mfrac><Sum index="t" end="T" /><msub><mi>h</mi><mi>t</mi></msub><mo>(</mo><mi>x</mi><mo>)</mo>
    </Formula>
    <p>T ağaç sayısıdır; hₜ(x), ilgili ağacın oyuncu için verdiği tahmindir. Kare hata kullanan bir ağacın yaprak değeri, o yapraktaki eğitim hedeflerinin ortalamasıdır.</p>
    <h4>Nasıl öğrenir?</h4>
    <p>Ağaçlar eğitim kayıtlarından tekrar seçime izin veren örneklerle oluşturulur. Her ayrımda değerlendirilen özellikler de rastgele bir alt kümeden seçilebilir. Böylece bütün ağaçların aynı kuralları ezberlemesi azaltılır.</p>
    <p>Örneğin faul bilgisinin farklı rol ve skor farkı koşullarında ayrı değerlendirilmesini öğrenebilir. Ayrım eşikleri yalnız o günün eğitim geçmişinden çıkarılır.</p>
    <div className="h2-method-example"><h4>Temsili hesap</h4><p>Üç ağacın tahmini 480, 600 ve 540 saniye ise: (480 + 600 + 540) / 3 = <strong>540 saniye, yani 9:00</strong>.</p></div>
    <ModelNotes advantage="Koşullara göre değişen ilişkileri ve özellik etkileşimlerini öğrenebilir; tek ağacın kararına bağlı kalmaz." limit="Ağaç derinliği ve yapraktaki örnek sayısı kontrol edilmelidir. Büyük ormanların eğitim maliyeti ve tek tahminin açıklama yükü artabilir."
      source="https://scikit-learn.org/stable/modules/ensemble.html#forests-of-randomized-trees" sourceLabel="Random Forest yöntem kaynağı" />
  </>;
}

function CatBoost() {
  return <>
    <p className="h2-method-lead">Bir başlangıç tahminiyle başlar. Sonraki ağaçlar, önceki tahminin kayıp bilgisine göre düzeltmeler öğrenir; düzeltmeler küçük adımlarla birikir.</p>
    <h4>Tahminin adım adım oluşumu</h4>
    <Formula label="M'inci adımın tahmini F M x, önceki tahmin F M eksi bir x artı öğrenme hızı eta çarpı yeni ağaç h M x'tir.">
      <msub><mi>F</mi><mi>m</mi></msub><mo>(</mo><mi>x</mi><mo>)</mo><mo>=</mo><msub><mi>F</mi><mrow><mi>m</mi><mo>−</mo><mn>1</mn></mrow></msub><mo>(</mo><mi>x</mi><mo>)</mo><mo>+</mo><mi>η</mi><msub><mi>h</mi><mi>m</mi></msub><mo>(</mo><mi>x</mi><mo>)</mo>
    </Formula>
    <p>η öğrenme hızıdır; hₘ yeni ağacın düzeltmesidir. M adım tamamlandığında ham tahmin F<sub>M</sub>(x) olur.</p>
    <h4>Nasıl öğrenir?</h4>
    <Formula label="Genel eğitim amacı, ortalama kayıp ile model karmaşıklığı cezasının toplamını küçültmektir.">
      <mi>L</mi><mo>=</mo><mfrac><mn>1</mn><mi>n</mi></mfrac><Sum index="i" end="n" /><mi>ℓ</mi><mo>(</mo><msub><mi>y</mi><mi>i</mi></msub><mo>,</mo><msub><mi>F</mi><mi>M</mi></msub><mo>(</mo><msub><mi>x</mi><mi>i</mi></msub><mo>)</mo><mo>)</mo><mo>+</mo><mi>Ω</mi><mo>(</mo><msub><mi>F</mi><mi>M</mi></msub><mo>)</mo>
    </Formula>
    <p>Bu genel gösterimde ℓ tahmin kaybı, Ω karmaşıklık cezasıdır. CatBoost ayrıca rol veya pozisyon gibi kategorik girdilerden yararlanabilir. Kategori dönüşümleri de yalnız geçmiş eğitim verisine dayanmalıdır; “ordered boosting” tek başına kronolojik test garantisi sağlamaz.</p>
    <div className="h2-method-example"><h4>Temsili hesap</h4><p>Başlangıç 480 saniye, η = 0,1 ve iki ağaç düzeltmesi 400 ile 200 ise: 480 + 0,1 × 400 + 0,1 × 200 = <strong>540 saniye, yani 9:00</strong>.</p></div>
    <ModelNotes advantage="Birlikte değişen koşulları ve kategorik özellikleri değerlendiren öncelikli ağaç adayımızdır." limit="Ağaç sayısı, derinlik ve öğrenme hızı sınırlandırılmalıdır. Başarısı sonuçlarla ölçülür; aday olarak seçilmesi en iyi model olduğu anlamına gelmez."
      source="https://arxiv.org/abs/1706.09516" sourceLabel="CatBoost araştırma makalesi" />
  </>;
}

function Ebm() {
  return <>
    <p className="h2-method-lead">Her özellik için öğrenilmiş bir eğri veya katkı tablosu kullanır. Bunlara seçilen ikili etkileşimlerin katkılarını ekleyerek tahmin üretir.</p>
    <h4>Tahmin denklemi</h4>
    <Formula label="Kimlik bağlantılı regresyonda tahmin, başlangıç değeri artı özellik fonksiyonları toplamı artı seçilmiş özellik çiftlerinin etkileşim fonksiyonları toplamıdır.">
      <Prediction /><mo>=</mo><msub><mi>β</mi><mn>0</mn></msub><mo>+</mo><Sum index="j" end="p" /><msub><mi>f</mi><mi>j</mi></msub><mo>(</mo><msub><mi>x</mi><mi>j</mi></msub><mo>)</mo>
      <mo>+</mo><munder><mo>∑</mo><mrow><mo>(</mo><mi>j</mi><mo>,</mo><mi>k</mi><mo>)</mo><mo>∈</mo><mi>S</mi></mrow></munder><msub><mi>f</mi><mrow><mi>j</mi><mo>,</mo><mi>k</mi></mrow></msub><mo>(</mo><msub><mi>x</mi><mi>j</mi></msub><mo>,</mo><msub><mi>x</mi><mi>k</mi></msub><mo>)</mo>
    </Formula>
    <p>Bu denklem, saniye hedefi için kimlik bağlantılı regresyonu gösterir. fⱼ, tek özelliğin katkısıdır. S, izin verilen özellik çiftleridir; örneğin skor farkı × rol. Katkı düz bir çizgi olmak zorunda değildir.</p>
    <h4>Nasıl öğrenir?</h4>
    <p>Küçük ağaçlarla özellik katkıları sırayla iyileştirilir; seçilmiş etkileşimler ayrıca öğrenilir. Bir faul düzeyinin veya H1 süresinin modeldeki karşılığı grafik üzerinden incelenebilir.</p>
    <div className="h2-method-example"><h4>Temsili hesap</h4><p>480 saniye başlangıç + 120 saniye H1 eğrisi katkısı − 60 saniye faul eğrisi katkısı + 0 saniye etkileşim katkısı = <strong>540 saniye, yani 9:00</strong>.</p></div>
    <ModelNotes advantage="Doğrusal olmayan ilişkileri, her özelliğin tahmine katkısını okuyabileceğimiz bir yapıyla temsil eder." limit="Seçilmeyen karmaşık etkileşimleri kaçırabilir. Katkı grafikleri, koçun gerçek karar nedenini veya bir istatistiğin nedensel etkisini kanıtlamaz."
      source="https://interpret.ml/docs/ebm.html" sourceLabel="EBM yöntem kaynağı" />
  </>;
}

const explanations = { ridge: Ridge, random_forest: RandomForest, catboost: CatBoost, ebm: Ebm };

export default function H2ModelMethodsPage() {
  const [selected, setSelected] = useState('ridge');
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  return <section className="panel h2-methods-page" aria-labelledby="h2-methods-title">
    <p className="eyebrow">H2 SÜRE MODELİ</p>
    <h2 id="h2-methods-title">Model açıklamaları</h2>
    <p className="h2-methods-intro">Dört yöntem aynı girdilerden her oyuncunun ikinci yarıda alacağı süreyi tahmin edecek. Bir model seçerek mantığını, denklemlerini ve örnek hesabını incele.</p>
    <div className="h2-methods-target">
      <div><strong>Ortak hedef</strong><span>Normal sürede Q3 + Q4</span></div>
      <Formula label="Gerçekleşen hedef y, Q3 saniyesi artı Q4 saniyesidir."><mi>y</mi><mo>=</mo><msub><mi>s</mi><mtext>Q3</mtext></msub><mo>+</mo><msub><mi>s</mi><mtext>Q4</mtext></msub></Formula>
    </div>
    <p className="h2-methods-context">x, maç öncesi oyuncu kartları ve ilgili maçın H1 verileridir. Eğitim, o sezonun önceki maç günlerine dayanır ve her maç gününden sonra yenilenir. Önceki sezon kartı girdi olabilir; eğitim maçlarının kapsamı ilgili sezondur.</p>
    <div className="h2-methods-symbols">
      <div className="h2-methods-symbols-header"><h3>Ortak semboller ve çıktı</h3><button type="button" className="secondary-button" aria-expanded={symbolsOpen} aria-controls="h2-method-symbols-content" onClick={() => setSymbolsOpen(value => !value)}>{symbolsOpen ? 'Kapat' : 'Aç'}</button></div>
      <div id="h2-method-symbols-content" hidden={!symbolsOpen}>
        <dl>
          <div><dt>y / ŷ</dt><dd>Gerçekleşen / tahmin edilen H2 süresi, saniye.</dd></div>
          <div><dt>x / p</dt><dd>Bir oyuncu-maçın özellik vektörü / özellik sayısı.</dd></div>
          <div><dt>n</dt><dd>Yalnız o günün öncesindeki uygun eğitim oyuncu-maç kayıtlarının sayısı.</dd></div>
          <div><dt>f(x)</dt><dd>Öğrenilmiş modelin verdiği ham oyuncu tahmini.</dd></div>
        </dl>
        <p>Kare hata eğitimi koşullu beklenen süreyi hedefler; medyan ve P10/P90 aralıkları ayrı çıktılardır. Ana çıktı her oyuncunun H2 süresidir.</p>
        <p>Saniye / 60 ile dakika elde edilir. Ham tahminler takım dağıtımından önceki değerlerdir. R11'de oyuncu başına 0–1.440 saniye ve takım başına 7.200 saniye sınırına birlikte uyarlanacaktır.</p>
      </div>
    </div>
    <nav className="h2-method-selector" aria-label="Açıklanacak modeli seç">
      {models.map(model => <button key={model.id} type="button" aria-pressed={selected === model.id} onClick={() => setSelected(model.id)}><strong>{model.name}</strong><span>{model.summary}</span></button>)}
    </nav>
    <p className="h2-methods-example-note">Sayısal örnekler yalnız denklemleri açıklamak için varsayımsaldır; eğitilmiş model katsayıları veya test sonuçları değildir.</p>
    {models.map(model => {
      const Explanation = explanations[model.id];
      return <section key={model.id} className="h2-method-detail" aria-labelledby={`h2-method-${model.id}-title`} hidden={selected !== model.id}>
        <h3 id={`h2-method-${model.id}-title`}>{model.name}</h3><Explanation />
      </section>;
    })}
  </section>;
}
