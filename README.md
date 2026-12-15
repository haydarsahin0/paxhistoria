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
- **Görüşmeler ve diplomasi:** Parti liderleri ve yabancı liderlerle serbest metinle pazarlık yapabilirsiniz. Ticaret, vize ve savunma anlaşmaları imzalanabilir, yaptırım uygulanabilir.

## Yapay zekâ (isteğe bağlı)

Oyun yapay zekâ olmadan da çalışır (çevrimdışı motor). Daha canlı bir deneyim için oyundaki ⚙ **Ayarlar** bölümüne kendi Anthropic API anahtarınızı girin. Anahtarı console.anthropic.com adresindeki API Keys bölümünden alabilirsiniz.

Yapay zekâ açıkken şunları yapar:
- eylemlerinizi serbest metinle yorumlar
- diğer partilerin liderlerini ve dünya liderlerini canlandırır
- kanun tekliflerinizi değerlendirir
- yeni ülke senaryoları üretir

Anahtar **yalnızca sizin tarayıcınızda** (localStorage) saklanır ve doğrudan Anthropic API'sine gönderilir. Bu depoya veya başka bir sunucuya gitmez. Model ayarlardan seçilebilir. Kullanım ücretleri API hesabınıza yansır.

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
- **Bayraklar:** flagcdn.com.
- **Yazı tipleri:** Old Standard TT ve IBM Plex (SIL Open Font License). Lisans metinleri `assets/fonts/` klasöründe.
- **Demografi:** TÜİK, Destatis, ONS, ABD Nüfus Bürosu ve Pew Research verilerine dayanan yaklaşık tahminlerdir.

## Uyarı

Bu oyun kurgusal bir simülasyondur. Gerçek kişiler ve partiler yer alır, ancak oyunda yaşanan olaylar, açıklamalar ve sonuçlar gerçek değildir. Anketler, sandalye dağılımları ve lider bilgileri yaklaşık 2026 ortası verileridir ve güncelliğini yitirebilir. Hepsi `js/data/*.js` dosyalarından kolayca düzenlenebilir.
