// Tüm ülkeler için ortak tanımlar: meslek grupları (pop tipleri), politikalar, kanun şablonları, olay havuzu.

// Victoria tarzı nüfus tipleri. infl/unemp/growth: ekonomiye duyarlılık.
export const OCCUPATIONS = [
  { id: 'farmer', name: 'Çiftçi', icon: '🌾', infl: 0.6, unemp: 0.3, growth: 0.3, income: 0.55 },
  { id: 'worker', name: 'Sanayi İşçisi', icon: '🏭', infl: 0.85, unemp: 0.9, growth: 0.4, income: 0.8 },
  { id: 'service', name: 'Hizmet Çalışanı', icon: '🛎️', infl: 0.85, unemp: 0.8, growth: 0.4, income: 0.75 },
  { id: 'whitecollar', name: 'Beyaz Yaka / Profesyonel', icon: '💼', infl: 0.5, unemp: 0.5, growth: 0.6, income: 1.6 },
  { id: 'civil', name: 'Kamu Görevlisi', icon: '🏛️', infl: 0.75, unemp: 0.1, growth: 0.2, income: 1.1 },
  { id: 'artisan', name: 'Esnaf & Zanaatkâr', icon: '🧰', infl: 0.7, unemp: 0.4, growth: 0.7, income: 0.95 },
  { id: 'capitalist', name: 'İşveren & Sermaye', icon: '🎩', infl: 0.3, unemp: 0.2, growth: 1.0, income: 4.5 },
  { id: 'retired', name: 'Emekli', icon: '👴', infl: 1.0, unemp: 0.1, growth: 0.1, income: 0.65 },
  { id: 'student', name: 'Öğrenci', icon: '🎓', infl: 0.5, unemp: 0.8, growth: 0.3, income: 0.2 },
  { id: 'unemployed', name: 'İşsiz', icon: '🪧', infl: 0.7, unemp: 1.2, growth: 0.4, income: 0.15 },
  { id: 'homemaker', name: 'Ev / İşgücü Dışı', icon: '🏠', infl: 0.75, unemp: 0.3, growth: 0.1, income: 0.3 },
];
export const OCC = Object.fromEntries(OCCUPATIONS.map(o => [o.id, o]));

export const AGE_GROUPS = [
  { id: 'a0', name: '0–14' }, { id: 'a15', name: '15–24' }, { id: 'a25', name: '25–44' }, { id: 'a45', name: '45–64' }, { id: 'a65', name: '65+' },
];
export const EDU_LEVELS = [
  { id: 'low', name: 'İlkokul ve altı' }, { id: 'mid', name: 'Ortaokul / Lise' }, { id: 'uni', name: 'Üniversite' },
];

// Politikalar: 0..100, 50 = nötr. law:true ise değişiklik Meclis'ten kanunla geçmeli.
// spend: bütçeye etkisi (harcama), occ: meslek gruplarının memnuniyetine etkisi (değer +50 sapma başına),
// tags: din/etnik etiketlerine etkisi.
export const POLICIES = [
  { key: 'tax', name: 'Vergi Yükü', lo: 'Düşük', hi: 'Yüksek', revenue: 1, occ: { capitalist: -14, artisan: -8, whitecollar: -6, worker: -3, service: -3, unemployed: 2 }, growth: -0.5 },
  { key: 'minWage', name: 'Asgari Ücret', lo: 'Dondur', hi: 'Cömert artış', occ: { worker: 12, service: 12, unemployed: 3, artisan: -7, capitalist: -12, homemaker: 3 }, infl: 2.0, unemp: 0.4 },
  { key: 'social', name: 'Sosyal Yardım & Emeklilik', lo: 'Kısıtlı', hi: 'Kapsamlı', spend: 1.2, occ: { retired: 16, unemployed: 12, homemaker: 8, capitalist: -5 } },
  { key: 'health', name: 'Sağlık Harcamaları', lo: 'Az', hi: 'Çok', spend: 0.8, occ: { retired: 8, homemaker: 5, worker: 4, service: 4, civil: 3 } },
  { key: 'education', name: 'Eğitim Harcamaları', lo: 'Az', hi: 'Çok', spend: 0.7, occ: { student: 16, whitecollar: 5, civil: 4 }, growthLong: 0.25 },
  { key: 'defense', name: 'Savunma Harcamaları', lo: 'Az', hi: 'Çok', spend: 0.8, occ: { civil: 3 }, tags: { nationalist: 8 } },
  { key: 'infrastructure', name: 'Altyapı Yatırımları', lo: 'Az', hi: 'Çok', spend: 0.9, occ: { worker: 6, capitalist: 5, artisan: 3 }, growth: 0.5 },
  { key: 'agriculture', name: 'Tarım Destekleri', lo: 'Kaldır', hi: 'Güçlü', spend: 0.4, occ: { farmer: 22 } },
  { key: 'civilPay', name: 'Kamu Maaşları', lo: 'Kısıtlı', hi: 'Yüksek', spend: 0.6, occ: { civil: 20, retired: 4 } },
  { key: 'monetary', name: 'Para Politikası (faiz)', lo: 'Gevşek', hi: 'Sıkı', needsControl: true, occ: { capitalist: -6, artisan: -8, retired: 3, whitecollar: 2 } },
  { key: 'labor', name: 'İşçi Hakları & Sendika', lo: 'Esnek piyasa', hi: 'Güçlü sendikalar', law: true, occ: { worker: 14, service: 10, civil: 4, capitalist: -14, artisan: -5 }, growth: -0.2 },
  { key: 'migration', name: 'Göç Politikası', lo: 'Açık kapı', hi: 'Sıkı', law: true, occ: { worker: 4, capitalist: -6 }, tags: { nationalist: 12, minority: -6 }, growth: -0.2 },
  { key: 'freedom', name: 'Basın & İfade Özgürlüğü', lo: 'Kısıtlı', hi: 'Geniş', law: true, occ: { whitecollar: 8, student: 10 }, tags: { minority: 10, secular: 6 }, growth: 0.25, stability: -0.04 },
  { key: 'religion', name: 'Din & Devlet', lo: 'Katı laiklik', hi: 'Dinî değerler', law: true, tags: { religious: 14, secular: -16, minorityReligion: -10 } },
  { key: 'minority', name: 'Azınlık & Kültürel Haklar', lo: 'Tek kültür', hi: 'Geniş haklar', law: true, tags: { minority: 18, nationalist: -14 }, stability: 0.03 },
  { key: 'environment', name: 'Çevre & İklim', lo: 'Gevşek', hi: 'Sıkı', law: true, occ: { student: 6, whitecollar: 4, farmer: -4, worker: -3, capitalist: -6 }, growth: -0.25 },
  { key: 'privatization', name: 'Özelleştirme', lo: 'Devletçilik', hi: 'Serbest piyasa', law: true, occ: { capitalist: 12, whitecollar: 3, civil: -10, worker: -5 }, growth: 0.3, revenueOnce: 1 },
];
export const POLICY = Object.fromEntries(POLICIES.map(p => [p.key, p]));

// Kanun teklifi şablonları. policy: politikalara uygulanacak değişiklik. econ/social: ideolojik konum (-1 sol/özgürlükçü .. +1 sağ/muhafazakâr).
export const BILL_TEMPLATES = [
  { id: 'minwage', title: 'Asgari Ücrete Ara Zam Kanunu', desc: 'Asgari ücrete enflasyonun üzerinde ara zam yapılması.', econ: -0.6, social: 0, popularity: 7, policy: { minWage: 15 } },
  { id: 'taxcut', title: 'Gelir Vergisi İndirimi', desc: 'Orta ve düşük gelir dilimlerinde vergi oranlarının düşürülmesi.', econ: 0.4, social: 0, popularity: 6, policy: { tax: -12 } },
  { id: 'wealthtax', title: 'Servet Vergisi Kanunu', desc: 'Belirli bir eşiğin üzerindeki varlıklara yıllık vergi.', econ: -0.8, social: 0, popularity: 3, policy: { tax: 8 }, occ: { capitalist: -10 } },
  { id: 'pension', title: 'Emekli Refah Paketi', desc: 'En düşük emekli aylığının artırılması ve bayram ikramiyesi.', econ: -0.4, social: 0.1, popularity: 8, policy: { social: 14 } },
  { id: 'schoolmeal', title: 'Ücretsiz Okul Yemeği Kanunu', desc: 'Tüm devlet okullarında ücretsiz öğle yemeği.', econ: -0.5, social: -0.1, popularity: 6, policy: { education: 10, social: 4 } },
  { id: 'health', title: 'Sağlıkta Erişim Reformu', desc: 'Katkı paylarının kaldırılması, yeni hastane ve hekim kadroları.', econ: -0.4, social: 0, popularity: 6, policy: { health: 14 } },
  { id: 'defense', title: 'Milli Savunma Seferberliği', desc: 'Savunma sanayii ve ordu bütçesinin artırılması.', econ: 0.1, social: 0.6, popularity: 2, policy: { defense: 15 } },
  { id: 'migration', title: 'Düzensiz Göçle Mücadele Kanunu', desc: 'Sınır güvenliği, hızlı geri gönderme ve sıkı ikamet kuralları.', econ: 0.2, social: 0.8, popularity: 5, policy: { migration: 20 } },
  { id: 'opengates', title: 'Göçmen Uyum ve Çalışma İzni Kanunu', desc: 'Kayıtlı göçmenlere çalışma izni ve uyum programları.', econ: -0.1, social: -0.7, popularity: -3, policy: { migration: -18 } },
  { id: 'freedom', title: 'İfade ve Basın Özgürlüğü Paketi', desc: 'Gazetecilere yönelik davaların sınırlandırılması, sosyal medya düzenlemelerinin gevşetilmesi.', econ: 0, social: -0.8, popularity: 3, policy: { freedom: 20 } },
  { id: 'security', title: 'Kamu Düzeni ve Güvenlik Kanunu', desc: 'Polise ek yetki, gösteri ve sosyal medya denetimi.', econ: 0.1, social: 0.8, popularity: 0, policy: { freedom: -18 } },
  { id: 'climate', title: 'İklim Kanunu', desc: 'Karbon fiyatlaması ve 2050 net sıfır hedefi.', econ: -0.3, social: -0.5, popularity: 1, policy: { environment: 22 } },
  { id: 'infra', title: 'Büyük Altyapı Seferberliği', desc: 'Demiryolu, enerji ve kentsel dönüşüm yatırımları.', econ: 0.1, social: 0.1, popularity: 4, policy: { infrastructure: 18 } },
  { id: 'farm', title: 'Çiftçiye Can Suyu Kanunu', desc: 'Mazot, gübre ve tohum desteklerinin artırılması.', econ: -0.2, social: 0.3, popularity: 5, policy: { agriculture: 18 } },
  { id: 'union', title: 'Sendikal Haklar Kanunu', desc: 'Toplu sözleşme ve grev hakkının genişletilmesi.', econ: -0.7, social: -0.2, popularity: 2, policy: { labor: 18 } },
  { id: 'flex', title: 'Esnek Çalışma Kanunu', desc: 'İşe alım ve işten çıkarma kurallarının esnetilmesi.', econ: 0.7, social: 0.1, popularity: -4, policy: { labor: -16 } },
  { id: 'privat', title: 'Kamu İşletmelerini Özelleştirme Kanunu', desc: 'Zarar eden KİT\'lerin satışı.', econ: 0.8, social: 0, popularity: -3, policy: { privatization: 20 } },
  { id: 'nationalize', title: 'Stratejik Sektörlerde Kamulaştırma', desc: 'Enerji ve altyapı şirketlerinde devlet payının artırılması.', econ: -0.9, social: 0, popularity: 0, policy: { privatization: -20 } },
  { id: 'secular', title: 'Laik Eğitim Kanunu', desc: 'Zorunlu din derslerinin seçmeliye dönüştürülmesi.', econ: 0, social: -0.8, popularity: -1, policy: { religion: -18 } },
  { id: 'faith', title: 'Manevi Değerler Kanunu', desc: 'Din eğitimi ve dini vakıflara destek.', econ: 0, social: 0.9, popularity: 0, policy: { religion: 18 } },
  { id: 'minority', title: 'Anadilde Eğitim ve Kültürel Haklar Kanunu', desc: 'Anadilde eğitim ve yerel yönetimlerin güçlendirilmesi.', econ: -0.2, social: -0.8, popularity: -2, policy: { minority: 22 } },
  { id: 'civilpay', title: 'Kamu Çalışanlarına Refah Payı', desc: 'Memur maaşlarına refah payı eklenmesi.', econ: -0.3, social: 0, popularity: 4, policy: { civilPay: 15 } },
  { id: 'cbindep', title: 'Merkez Bankası Bağımsızlığı Kanunu', desc: 'Para politikasının siyasetten tamamen ayrılması.', econ: 0.4, social: -0.2, popularity: 1, needsControl: true, special: 'cbIndependence' },
  { id: 'threshold', title: 'Seçim Barajını Düşürme Kanunu', desc: 'Seçim barajının %3\'e indirilmesi.', econ: 0, social: -0.4, popularity: 2, special: 'lowerThreshold' },
  { id: 'early', title: 'Erken Seçim Kararı', desc: 'Meclis\'in yenilenmesi: seçimler 3 ay sonra yapılır.', econ: 0, social: 0, popularity: 3, special: 'earlyElection', supermajority: 0.6 },
];

// Diplomatik eylemler (yalnızca hükümetteyken tam güç; muhalefette sınırlı)
export const DIPLO_ACTIONS = [
  { id: 'visit', name: 'Resmi ziyaret', pc: 4, icon: '✈️', desc: 'İlişkileri ısıtır.', rel: 6, oppositionOk: true },
  { id: 'trade', name: 'Ticaret anlaşması öner', pc: 12, icon: '📦', desc: 'Kabul edilirse büyümeye katkı.', rel: 10, minRel: 0 },
  { id: 'visa', name: 'Vize serbestisi öner', pc: 8, icon: '🛂', desc: 'Öğrenci ve beyaz yakalar memnun olur.', rel: 8, minRel: 20 },
  { id: 'defense', name: 'Savunma işbirliği', pc: 14, icon: '🛡️', desc: 'Güçlü ilişki gerekir.', rel: 12, minRel: 40 },
  { id: 'aid', name: 'İnsani yardım gönder', pc: 5, icon: '🤝', desc: 'Bütçeye küçük yük, iyi niyet.', rel: 12 },
  { id: 'recall', name: 'Büyükelçiyi geri çağır', pc: 3, icon: '📯', desc: 'Sert diplomatik tepki.', rel: -20 },
  { id: 'sanction', name: 'Yaptırım uygula', pc: 10, icon: '⛔', desc: 'Ticaret zarar görür, milliyetçiler memnun.', rel: -40 },
];

// Çevrimdışı olay havuzu (yapay zekâ kapalıyken). {X} = rastgele ülke, {P} = rastgele parti, {L} = lider
export const OFFLINE_EVENTS = [
  { title: 'Küresel petrol fiyatları yükseldi', body: 'Orta Doğu\'daki gerilim nedeniyle petrol fiyatları %12 arttı.', econ: { inflation: 0.8, growth: -0.2 }, tag: 'dünya', thread: { kind: 'hayat', heat: 20 } },
  { title: 'İhracatta rekor', body: 'Aylık ihracat tüm zamanların en yüksek seviyesine ulaştı.', econ: { growth: 0.3 }, approval: 1, tag: 'ekonomi' },
  { title: 'Büyük grev dalgası', body: 'Metal ve tekstil sektöründe on binlerce işçi greve çıktı.', occ: { worker: -4 }, stability: -3, tag: 'toplum', thread: { kind: 'grev', heat: 40 } },
  { title: 'Üniversitelerde protesto', body: 'Öğrenciler barınma ve burs sorunları için yürüyüş yaptı.', occ: { student: -5 }, stability: -2, tag: 'toplum', thread: { kind: 'genclik', heat: 35 } },
  { title: 'Kuraklık alarmı', body: 'Yağışların ortalamanın altında kalması tarımsal üretimi tehdit ediyor.', occ: { farmer: -6 }, econ: { inflation: 0.4 }, tag: 'toplum', thread: { kind: 'ozel', title: 'Kuraklık ve gıda fiyatları', heat: 40, drift: -6, fx: { inflation: 0.15, approval: -0.4 } } },
  { title: 'Turizmde güçlü sezon', body: 'Yabancı ziyaretçi sayısı beklentileri aştı.', occ: { service: 3, artisan: 2 }, econ: { growth: 0.2 }, tag: 'ekonomi' },
  { title: 'Kredi notu görünümü iyileşti', body: 'Uluslararası bir kredi derecelendirme kuruluşu görünümü "pozitif"e çevirdi.', econ: { growth: 0.2, inflation: -0.2 }, tag: 'ekonomi' },
  { title: 'Kur dalgalanması', body: 'Yerel para birimi bir haftada sert değer kaybetti.', econ: { inflation: 1.2, growth: -0.3 }, approval: -2, tag: 'ekonomi', thread: { kind: 'kur', heat: 40 } },
  { title: '{X} ile diplomatik gerilim', body: '{X} dışişleri bakanlığının açıklaması tepki çekti.', rel: -10, tag: 'dünya', thread: { kind: 'diplo', heat: 35 } },
  { title: '{X} ile yakınlaşma', body: '{X} ile yürütülen temaslar olumlu sonuçlandı.', rel: 8, tag: 'dünya' },
  { title: 'Büyük deprem', body: 'Şiddetli bir deprem can ve mal kaybına yol açtı; kurtarma çalışmaları sürüyor.', stability: -4, econ: { growth: -0.4 }, approval: -1, tag: 'toplum', rare: true, thread: { kind: 'deprem', heat: 90 } },
  { title: '{P} yeni ekonomi programını açıkladı', body: '{L} "Herkese adil gelir" başlıklı programı tanıttı.', party: 'random', poll: 0.4, tag: 'siyaset' },
  { title: '{P} içinde istifa krizi', body: 'Partinin bazı il başkanları istifa etti.', party: 'random', poll: -0.5, tag: 'siyaset' },
  { title: '{L} büyük bir miting düzenledi', body: '{P} lideri on binlerce kişiye seslendi.', party: 'random', poll: 0.3, tag: 'kampanya' },
  { title: 'Yolsuzluk iddiaları gündemde', body: 'Bir kamu ihalesiyle ilgili iddialar yeni bir soruşturma başlattı.', approval: -2, stability: -1, tag: 'siyaset', thread: { kind: 'yolsuzluk', heat: 40 } },
  { title: 'Göçmen teknesi faciası', body: 'Kıyıda batan teknede onlarca kişi hayatını kaybetti; göç tartışması alevlendi.', tag: 'toplum', thread: { kind: 'goc', heat: 35 } },
  { title: 'Siber saldırı', body: 'Kamu kurumlarına yönelik büyük bir siber saldırı e-devlet hizmetlerini aksattı.', stability: -2, tag: 'toplum', thread: { kind: 'ozel', title: 'Siber güvenlik krizi', heat: 35, drift: -8, fx: { stability: -1, approval: -0.4 } } },
  { title: 'Teknoloji yatırımı', body: 'Küresel bir teknoloji şirketi ülkede bölgesel merkez kuracağını açıkladı.', occ: { whitecollar: 3 }, econ: { growth: 0.15 }, tag: 'ekonomi' },
];

// Çevrimdışı ikilemler (oyuncu hükümetteyken)
export const OFFLINE_DILEMMAS = [
  {
    title: 'Büyük banka iflasın eşiğinde', description: 'Ülkenin en büyük bankalarından biri likidite krizinde.',
    options: [
      { label: 'Devlet kurtarsın', effects: { deficit: -0.6, occ: { capitalist: 6, worker: -3 }, growth: 0.2, market: 4 } },
      { label: 'Batmasına izin ver', effects: { growth: -0.8, unemployment: 0.4, occ: { capitalist: -8 }, market: -8 } },
    ],
  },
  {
    title: 'Ünlü gazeteci tutuklandı', description: 'Hükümeti eleştiren bir gazeteci "dezenformasyon" suçlamasıyla gözaltına alındı.',
    options: [
      { label: 'Yargıya müdahale etme', effects: { tags: { secular: -2 }, occ: { whitecollar: -3 } } },
      { label: 'Serbest bırakılması çağrısı yap', effects: { occ: { whitecollar: 4, student: 4 }, pc: -4 } },
    ],
  },
];
