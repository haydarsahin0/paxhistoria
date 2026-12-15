# KÜRSÜ — Siyaset ve Ülke Yönetimi Simülasyonu

Gerçek partiler ve liderlerle oynanan, yapay zekâ destekli bir siyaset oyunu. Bir ülke ve parti seçersiniz. Sonra seçim kazanmaya, koalisyon kurmaya, kanun çıkarmaya ve ülkeyi yönetmeye çalışırsınız.

## Özellikler

- **Dünya haritası:** Tüm ülkeler haritada. Kendi ülkenizde il/eyalet düzeyine, oradan da **ilçe düzeyine** kadar yakınlaşabilirsiniz. Türkiye'de 973 ilçe, Almanya'da 400'den fazla Kreis, ABD'de 3.100'den fazla county var. Diğer ülkelerin ilçe sınırları oyun sırasında geoBoundaries'ten yüklenir.
- **Hazır senaryolar:** Türkiye, Almanya, Birleşik Krallık ve ABD gerçek partileri, liderleri ve seçim sistemleriyle geliyor:
  - Türkiye: %7 baraj, ittifaklar, d'Hondt, iki turlu cumhurbaşkanlığı seçimi
  - Almanya: Sainte-Laguë ve %5 baraj
  - Birleşik Krallık: dar bölge (FPTP)
  - ABD: seçiciler kurulu, Temsilciler Meclisi ve Senato
- **Başka herhangi bir ülke:** Yapay zekâ o ülkenin gerçek partilerini, liderlerini ve demografisini derler. Yapay zekâ kapalıysa jenerik partilerle oynanır.
- **Victoria 2 tarzı halk verisi:** Her bölge için şu veriler var:
  - meslek grupları (çiftçi, işçi, emekli, öğrenci…)
  - din ve etnik köken
  - yaş ve eğitim
  - kentleşme ve gelir
  
  Her grubun memnuniyeti politikalara ve ekonomiye göre değişir. Oy dağılımı bu demografiden hesaplanır.
- **Yönetim:** Hükümetteyken vergi, asgari ücret, sosyal yardım, sağlık, eğitim, savunma ve faiz kararlarını alırsınız. Kanun teklifleri Meclis'te oylanır.
- **Seçimler ve koalisyonlar:** Seçim gecesi sonuçları gelir. Ardından koalisyon pazarlıkları, ittifaklar ve erken seçim kararları gündeme gelir.
- **Görüşmeler ve diplomasi:** Parti liderleri ve yabancı liderlerle serbest metinle pazarlık yapabilirsiniz. Ticaret, vize ve savunma anlaşmaları imzalanabilir, yaptırım uygulanabilir. 180'den fazla ülkenin güncel lideri (Aralık 2026) ve bayrağı oyunda yer alır.
- **Gerçekçi zorluk:** Her istediğinizi yapamazsınız.
  - Her eylemin bir yetki kontrolü vardır. Muhalefetteyken valiyi görevden alamazsınız; yasa değişikliği Meclis oyuna gider; hukuk dışı eylemler soruşturma ve anayasal krizle geri teper.
  - Sonuç bir zarla belirlenir (d100 + parti birliği, inandırıcılık, teşkilat gücü gibi değiştiriciler, zorluğa karşı). Sonuçlar: büyük başarı, başarılı, kısmi, başarısız, ters tepti.
  - Ayda sınırlı eylem hakkınız vardır. Aynı şeyi tekrarlamanın etkisi azalır. Anket etkileri kısmen bir sonraki aya yayılır.
  - Zorluk seviyesi parti seçiminde belirlenir: Kolay, Gerçekçi, Zor.
- **Birbirine bağlı gündem:** Olaylar süreçlere dönüşür. Bir kur şoku hayat pahalılığını, o da grev dalgasını tetikleyebilir. Her sürecin bir ısısı vardır; ısınınca tırmanır, kendiliğinden ya da kararlarınızla söner. Hükümetteyken kritik anlarda ikilemlerle karşılaşırsınız.
- **Parti içi siyaset:** Parti birliği, inandırıcılık, piyasa güveni ve il il teşkilat gücü takip edilir. Seçim yenilgisi ve dağınıklık olağanüstü kurultaya kadar gidebilir; kaybederseniz oyun biter.
- **Dış politika ve savaş:** Sınırda tatbikat, ültimatom ve Meclis'ten savaş tezkeresi. Cephe hattı, işgal, kayıplar, savaş yorgunluğu, yaptırımlar ve NATO/KGAÖ ittifak devreye girmesi. Barış şartları: beyaz barış, tazminat, vesayet ya da ilhak. İlhak edilen topraklarda direniş başlayabilir.

## Yapay zekâ (isteğe bağlı)

Oyun yapay zekâ olmadan da çalışır (çevrimdışı motor). Daha canlı bir deneyim için oyundaki ⚙ **Ayarlar** bölümüne kendi **DeepSeek** API anahtarınızı girin. Anahtarı platform.deepseek.com adresindeki API Keys bölümünden alabilirsiniz.

Ayarlardan modeli (DeepSeek V4 Pro veya DeepSeek Flash) ve düşünme düzeyini seçebilirsiniz. Tarayıcı DeepSeek'e doğrudan bağlanamazsa (CORS), "API adresi" alanına OpenAI uyumlu kendi proxy adresinizi yazabilirsiniz.

Yapay zekâ açıkken şunları yapar:
- eylemlerinizi serbest metinle yorumlar
- diğer partilerin liderlerini ve dünya liderlerini canlandırır
- kanun tekliflerinizi değerlendirir
- yeni ülke senaryoları üretir

Yapay zekâ oyunun kurallarını aşamaz: eylemin yetki ve zorluğunu yorumlar, ama sonucu zar belirler.

Anahtar **yalnızca sizin tarayıcınızda** (localStorage) saklanır ve doğrudan DeepSeek API'sine (veya yazdığınız proxy adresine) gönderilir. Bu depoya veya başka bir sunucuya gitmez. Kullanım ücretleri API hesabınıza yansır.

## GitHub Pages'e yayınlama

1. Bu klasörün içeriğini depoya kopyalayın (`index.html` deponun kök dizininde olmalı) ve `main` dalına gönderin.
2. GitHub'da **Settings → Pages → Build and deployment → Source** alanını **GitHub Actions** olarak seçin.
3. `.github/workflows/pages.yml` iş akışı her gönderimde siteyi otomatik yayınlar. Adres şuna benzer olur: `https://KULLANICI.github.io/DEPO/`

Derleme adımı yoktur; saf HTML, CSS ve JavaScript (ES modülleri) kullanılır. Yerelde denemek için klasörde bir statik sunucu çalıştırın. Dosyayı çift tıklayarak açmak çalışmaz, çünkü `fetch` yerel dosyalarda engellenir:

```bash
python3 -m http.server 8000
```

Ardından tarayıcıda `http://localhost:8000` adresini açın.

## Veri kaynakları ve lisanslar

- **Ülke ve il/eyalet sınırları:** [Natural Earth](https://www.naturalearthdata.com/) — kamu malı.
- **İlçe sınırları:** [geoBoundaries](https://www.geoboundaries.org/) (wmgeolab/geoBoundaries) — CC BY 4.0. Runfola ve diğ. (2020), *geoBoundaries: A global database of political administrative boundaries*, PLoS ONE 15(4).
- **Parti logoları ve lider fotoğrafları:** Oyun sırasında Wikipedia / Wikimedia Commons'tan canlı olarak çekilir; her görselin lisansı kendi sayfasında yer alır. Depoda görsel barındırılmaz.
- **Bayraklar:** flagcdn.com (`js/data/flags.js` içinde gömülü, tek dosya).
- **Yazı tipleri:** Old Standard TT ve IBM Plex (SIL Open Font License). Lisans metinleri `assets/fonts/` klasöründe.
- **Demografi:** TÜİK, Destatis, ONS, ABD Nüfus Bürosu ve Pew Research verilerine dayanan yaklaşık tahminlerdir.

## Uyarı

Bu oyun kurgusal bir simülasyondur. Gerçek kişiler ve partiler yer alır, ancak oyunda yaşanan olaylar, açıklamalar ve sonuçlar gerçek değildir. Anketler ve sandalye dağılımları yaklaşık 2026 ortası, yabancı lider listesi Aralık 2026 verileridir ve güncelliğini yitirebilir. Hepsi `js/data/*.js` dosyalarından kolayca düzenlenebilir.
