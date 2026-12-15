// Türkiye senaryosu. Sayılar yaklaşık değerlerdir (TÜİK/YSK verilerine dayalı tahminler); dilediğiniz gibi güncelleyin.
// Etnik ve dini dağılımlar resmî sayım verisi olmadığından araştırma tahminlerine dayanır.

// [plaka, ad, nüfus(milyon), milletvekili, bölge, kentleşme, Alevi/Caferi %, Kürt %, Arap %]
const P = [
  ['01', 'Adana', 2.27, 15, 'akd', .86, 12, 17, 3], ['02', 'Adıyaman', .64, 5, 'gd', .62, 15, 45, 0], ['03', 'Afyonkarahisar', .75, 6, 'ege', .55, 6, 1, 0],
  ['04', 'Ağrı', .51, 4, 'dog', .55, 2, 80, 0], ['05', 'Amasya', .34, 3, 'kar', .62, 20, 1, 0], ['06', 'Ankara', 5.80, 36, 'ank', .94, 15, 6, 0],
  ['07', 'Antalya', 2.72, 17, 'akd', .78, 10, 4, 0], ['08', 'Artvin', .17, 2, 'kar', .55, 2, 1, 0], ['09', 'Aydın', 1.17, 8, 'ege', .68, 8, 3, 0],
  ['10', 'Balıkesir', 1.28, 9, 'mar', .64, 12, 1, 0], ['11', 'Bilecik', .23, 2, 'mar', .65, 8, 1, 0], ['12', 'Bingöl', .28, 3, 'dog', .52, 15, 75, 0],
  ['13', 'Bitlis', .35, 3, 'dog', .55, 2, 75, 0], ['14', 'Bolu', .32, 3, 'kar', .62, 3, 1, 0], ['15', 'Burdur', .27, 3, 'akd', .58, 6, 1, 0],
  ['16', 'Bursa', 3.21, 20, 'mar', .88, 8, 4, 0], ['17', 'Çanakkale', .56, 4, 'mar', .58, 12, 1, 0], ['18', 'Çankırı', .20, 2, 'ic', .58, 4, 1, 0],
  ['19', 'Çorum', .52, 4, 'kar', .60, 20, 2, 0], ['20', 'Denizli', 1.06, 8, 'ege', .72, 8, 1, 0], ['21', 'Diyarbakır', 1.82, 12, 'gd', .75, 3, 82, 1],
  ['22', 'Edirne', .41, 4, 'mar', .63, 6, 1, 0], ['23', 'Elazığ', .59, 5, 'dog', .72, 12, 30, 0], ['24', 'Erzincan', .24, 2, 'dog', .62, 35, 8, 0],
  ['25', 'Erzurum', .75, 6, 'dog', .68, 4, 15, 0], ['26', 'Eskişehir', .91, 7, 'ic', .90, 15, 2, 0], ['27', 'Gaziantep', 2.16, 14, 'gd', .88, 4, 20, 4],
  ['28', 'Giresun', .45, 4, 'kar', .55, 4, 0, 0], ['29', 'Gümüşhane', .14, 2, 'kar', .50, 3, 0, 0], ['30', 'Hakkâri', .28, 3, 'dog', .60, 1, 92, 0],
  ['31', 'Hatay', 1.54, 11, 'akd', .66, 25, 5, 30], ['32', 'Isparta', .45, 4, 'akd', .70, 6, 1, 0], ['33', 'Mersin', 1.92, 13, 'akd', .80, 12, 18, 5],
  ['34', 'İstanbul', 15.66, 98, 'ist', .99, 13, 15, 2], ['35', 'İzmir', 4.48, 28, 'izm', .93, 15, 10, 1], ['36', 'Kars', .27, 3, 'dog', .52, 6, 35, 0],
  ['37', 'Kastamonu', .39, 3, 'kar', .48, 3, 0, 0], ['38', 'Kayseri', 1.44, 10, 'ic', .84, 6, 3, 0], ['39', 'Kırklareli', .37, 3, 'mar', .62, 6, 1, 0],
  ['40', 'Kırşehir', .24, 2, 'ic', .60, 20, 8, 0], ['41', 'Kocaeli', 2.10, 14, 'mar', .90, 10, 4, 0], ['42', 'Konya', 2.32, 15, 'ic', .78, 3, 6, 0],
  ['43', 'Kütahya', .58, 5, 'ege', .60, 8, 1, 0], ['44', 'Malatya', .74, 6, 'dog', .70, 25, 25, 0], ['45', 'Manisa', 1.47, 10, 'ege', .66, 12, 3, 0],
  ['46', 'Kahramanmaraş', 1.12, 8, 'akd', .68, 15, 10, 0], ['47', 'Mardin', .88, 6, 'gd', .60, 2, 65, 22], ['48', 'Muğla', 1.05, 7, 'ege', .64, 8, 2, 0],
  ['49', 'Muş', .40, 4, 'dog', .45, 8, 75, 0], ['50', 'Nevşehir', .31, 3, 'ic', .58, 6, 2, 0], ['51', 'Niğde', .37, 3, 'ic', .55, 4, 1, 0],
  ['52', 'Ordu', .76, 6, 'kar', .58, 4, 0, 0], ['53', 'Rize', .35, 3, 'kar', .60, 1, 0, 0], ['54', 'Sakarya', 1.10, 8, 'mar', .75, 5, 2, 0],
  ['55', 'Samsun', 1.38, 9, 'kar', .70, 6, 1, 0], ['56', 'Siirt', .33, 3, 'gd', .60, 2, 70, 15], ['57', 'Sinop', .22, 2, 'kar', .50, 3, 0, 0],
  ['58', 'Sivas', .64, 5, 'ic', .70, 30, 6, 0], ['59', 'Tekirdağ', 1.17, 8, 'mar', .80, 12, 3, 0], ['60', 'Tokat', .60, 5, 'kar', .58, 25, 1, 0],
  ['61', 'Trabzon', .82, 6, 'kar', .68, 1, 0, 0], ['62', 'Tunceli', .09, 1, 'dog', .65, 75, 70, 0], ['63', 'Şanlıurfa', 2.21, 14, 'gd', .60, 4, 45, 22],
  ['64', 'Uşak', .37, 3, 'ege', .65, 6, 1, 0], ['65', 'Van', 1.13, 8, 'dog', .60, 2, 82, 0], ['66', 'Yozgat', .42, 4, 'ic', .52, 15, 2, 0],
  ['67', 'Zonguldak', .59, 5, 'kar', .62, 3, 0, 0], ['68', 'Aksaray', .43, 4, 'ic', .60, 3, 8, 0], ['69', 'Bayburt', .08, 1, 'kar', .50, 1, 0, 0],
  ['70', 'Karaman', .26, 3, 'ic', .65, 3, 1, 0], ['71', 'Kırıkkale', .28, 3, 'ic', .80, 15, 2, 0], ['72', 'Batman', .64, 5, 'gd', .75, 2, 82, 3],
  ['73', 'Şırnak', .57, 4, 'gd', .65, 1, 90, 2], ['74', 'Bartın', .20, 2, 'kar', .50, 3, 0, 0], ['75', 'Ardahan', .09, 2, 'dog', .45, 5, 35, 0],
  ['76', 'Iğdır', .20, 2, 'dog', .55, 40, 40, 0], ['77', 'Yalova', .30, 3, 'mar', .80, 10, 3, 0], ['78', 'Karabük', .25, 3, 'kar', .70, 3, 0, 0],
  ['79', 'Kilis', .15, 1, 'gd', .70, 3, 20, 12], ['80', 'Osmaniye', .56, 4, 'akd', .65, 12, 8, 0], ['81', 'Düzce', .41, 3, 'kar', .62, 3, 1, 0],
];

const GROUPS = {
  ist: { name: 'İstanbul', nonrel: 10, occ: { farmer: .03, worker: 1.25, service: 1.2, whitecollar: 1.6, civil: .8, artisan: 1.1, capitalist: 1.5, retired: .85, unemployed: 1.1, homemaker: .9 }, income: 1.45, fert: .95 },
  ank: { name: 'Ankara', nonrel: 9, occ: { farmer: .15, worker: .8, whitecollar: 1.5, civil: 2.0, retired: 1.1, student: 1.3 }, income: 1.3, fert: .95 },
  izm: { name: 'İzmir', nonrel: 14, occ: { farmer: .5, worker: 1.1, whitecollar: 1.3, retired: 1.3 }, income: 1.2, fert: .85 },
  mar: { name: 'Marmara', nonrel: 6, occ: { farmer: .6, worker: 1.4, whitecollar: 1.05 }, income: 1.1, fert: .9 },
  ege: { name: 'Ege', nonrel: 7, occ: { farmer: 1.6, retired: 1.25, worker: .9, whitecollar: .8 }, income: .95, fert: .85 },
  akd: { name: 'Akdeniz', nonrel: 5, occ: { farmer: 1.4, service: 1.2, unemployed: 1.2 }, income: .9, fert: 1.05 },
  ic: { name: 'İç Anadolu', nonrel: 3, occ: { farmer: 1.4, civil: 1.1, whitecollar: .8 }, income: .85, fert: 1.0 },
  kar: { name: 'Karadeniz', nonrel: 3, occ: { farmer: 2.0, retired: 1.35, worker: .7, whitecollar: .7, unemployed: .8 }, income: .8, fert: .85 },
  dog: { name: 'Doğu Anadolu', nonrel: 2, occ: { farmer: 2.1, worker: .5, whitecollar: .55, civil: 1.3, retired: .6, unemployed: 1.6, student: 1.3, homemaker: 1.35 }, income: .55, fert: 1.45 },
  gd: { name: 'Güneydoğu Anadolu', nonrel: 2, occ: { farmer: 1.8, worker: .8, whitecollar: .55, retired: .55, unemployed: 1.8, student: 1.2, homemaker: 1.45 }, income: .55, fert: 1.6 },
};

// İl bazlı siyasi eğilim düzeltmeleri (kl: laik/Kemalist gelenek, ml: milliyetçi gelenek)
const ATTR = {
  '22': { kl: .9 }, '39': { kl: 1.0 }, '59': { kl: .6 }, '17': { kl: .6 }, '48': { kl: .8 }, '09': { kl: .5 }, '35': { kl: .5 }, '26': { kl: .4 },
  '07': { kl: .3 }, '33': { kl: .3 }, '10': { kl: .3 }, '45': { kl: .3 }, '20': { kl: .2 }, '08': { kl: .4 }, '77': { kl: .2 }, '62': { kl: .5 },
  '80': { ml: 1.0 }, '76': { ml: .8 }, '71': { ml: .7 }, '68': { ml: .4 }, '38': { ml: .3 }, '18': { ml: .4 }, '66': { ml: .4 }, '15': { ml: .4 }, '32': { ml: .4 }, '24': { ml: .2 },
  '53': { kl: -.8 }, '42': { kl: -.4 }, '29': { kl: -.3 }, '69': { kl: -.5 }, '61': { kl: -.3 }, '37': { kl: -.3 },
};

const OCC_BASE = { farmer: 7.5, worker: 14, service: 15, whitecollar: 7, civil: 6.5, artisan: 4.5, capitalist: 2, retired: 20, student: 6, unemployed: 5, homemaker: 12.5 };

export default function buildTR() {
  const regions = {};
  for (const [code, name, pop, seats, grp, urban, alevi, kurd, arab] of P) {
    const g = GROUPS[grp];
    const nonrel = Math.round(g.nonrel * (0.6 + urban * 0.5));
    const christian = code === '34' ? 0.6 : (code === '31' || code === '47') ? 1.1 : 0.1;
    const other = 3;
    regions['TR-' + code] = {
      name, pop, seats, grp,
      urban,
      rel: { sunni: Math.max(0, 100 - alevi - nonrel - christian), alevi, nonrel, christian },
      eth: { turk: Math.max(0, 100 - kurd - arab - other), kurd, arab, other },
      occMod: g.occ, income: g.income, fert: g.fert,
      uni: Math.min(0.42, 0.08 + urban * 0.16 + (grp === 'ank' ? .1 : grp === 'ist' ? .05 : grp === 'izm' ? .06 : (grp === 'dog' || grp === 'gd') ? -.04 : 0) + (code === '26' ? .06 : 0)),
      attr: ATTR[code] || {},
    };
  }
  return {
    id: 'TUR', name: 'Türkiye', adj: 'Türk', wikiLang: 'tr', currency: '₺', flag: '🇹🇷',
    regionLabel: 'İl', districtLabel: 'İlçe',
    system: {
      type: 'presidential', legislature: 'TBMM', seats: 600, threshold: 7, method: 'dhondt', allocation: 'district',
      allianceThreshold: true, presidentTwoRound: true, termMonths: 60, headTitle: 'Cumhurbaşkanı', govTitle: 'Hükümet', seatsMajority: 301,
    },
    nextElection: { y: 2028, m: 5 },
    economy: { gdp: 1400, growth: 3.4, inflation: 30, unemployment: 8.5, interest: 36, deficit: -3.2, debt: 27, gini: 43, potential: 4, natU: 9, inflAnchor: 24, vol: 1, monetaryControl: true, inflTolerance: 20, lifeExp: 77.5, literacy: 97 },
    policy: { tax: 50, minWage: 50, social: 45, health: 50, education: 50, defense: 65, infrastructure: 60, agriculture: 45, civilPay: 45, monetary: 70, labor: 35, migration: 55, freedom: 30, religion: 65, minority: 35, environment: 35, privatization: 55 },
    ageBase: { a0: 21.4, a15: 15.6, a25: 30.6, a45: 22.2, a65: 10.2 },
    eduBase: { low: 38, mid: 40, uni: 22 },
    occBase: OCC_BASE,
    sat: { farmer: 38, worker: 38, service: 40, whitecollar: 38, civil: 45, artisan: 40, capitalist: 50, retired: 30, student: 35, unemployed: 28, homemaker: 45 },
    religions: [
      { id: 'sunni', name: 'Sünni Müslüman', color: '#2e8b57', tags: { religious: 1 } },
      { id: 'alevi', name: 'Alevi / Caferi', color: '#c0392b', tags: { secular: .6, minorityReligion: 1 } },
      { id: 'nonrel', name: 'İnançsız / Deist', color: '#7f8c8d', tags: { secular: 1 } },
      { id: 'christian', name: 'Hristiyan', color: '#8e44ad', tags: { minorityReligion: 1 } },
    ],
    ethnics: [
      { id: 'turk', name: 'Türk', color: '#d35454', tags: { nationalist: .5 } },
      { id: 'kurd', name: 'Kürt / Zaza', color: '#e2b33c', tags: { minority: 1 } },
      { id: 'arab', name: 'Arap', color: '#3c8d5a', tags: { minority: .5 } },
      { id: 'other', name: 'Diğer (Laz, Çerkez, Balkan…)', color: '#5a7bb5', tags: {} },
    ],
    regionGroups: Object.fromEntries(Object.entries(GROUPS).map(([k, v]) => [k, v.name])),
    regions,
    parties: [
      { id: 'akp', name: 'Adalet ve Kalkınma Partisi', short: 'AK Parti', leader: 'Recep Tayyip Erdoğan', wiki: 'Adalet ve Kalkınma Partisi', leaderWiki: 'Recep Tayyip Erdoğan', color: '#f5a623', econ: .35, social: .7, poll: 31, seats: 272,
        aff: { occ: { farmer: .5, worker: .1, whitecollar: -.6, artisan: .3, capitalist: .2, retired: -.1, student: -.6, unemployed: -.2, homemaker: .6 }, rel: { sunni: .4, alevi: -1.6, nonrel: -1.7, christian: -1.2 }, eth: { arab: .6, kurd: -.1 }, urban: -.2, uni: -.6, young: -.5, attr: { kl: -.5, ml: -.1 }, grp: { kar: .3, ic: .12, ege: -.1, izm: -.1 } } },
      { id: 'chp', name: 'Cumhuriyet Halk Partisi', short: 'CHP', leader: 'Özgür Özel', wiki: 'Cumhuriyet Halk Partisi', leaderWiki: 'Özgür Özel', color: '#e3242b', econ: -.3, social: -.5, poll: 31, seats: 138,
        aff: { occ: { farmer: -.4, worker: .1, whitecollar: .5, civil: .1, retired: .45, student: .3, homemaker: -.3 }, rel: { sunni: -.15, alevi: 1.4, nonrel: 1.0, christian: .8 }, eth: { turk: .2, kurd: -.9, arab: -.5 }, urban: .3, uni: .5, young: .1, attr: { kl: .7, ml: -.2 }, grp: { ege: .25, izm: .15, mar: .1, kar: -.2, ic: -.12 } } },
      { id: 'mhp', name: 'Milliyetçi Hareket Partisi', short: 'MHP', leader: 'Devlet Bahçeli', wiki: 'Milliyetçi Hareket Partisi', leaderWiki: 'Devlet Bahçeli', color: '#8b1e3f', econ: .2, social: .85, poll: 9, seats: 50,
        aff: { occ: { farmer: .4, civil: .2, artisan: .3, whitecollar: -.3 }, rel: { sunni: .4, alevi: -.6, nonrel: -1.5 }, eth: { turk: .5, kurd: -3.2, arab: -.8 }, urban: -.4, uni: -.3, young: .1, attr: { ml: 1.2 }, grp: { akd: .3, ic: .3 } }, refuses: ['dem', 'tip'] },
      { id: 'dem', name: 'Halkların Eşitlik ve Demokrasi Partisi', short: 'DEM Parti', leader: 'Tülay Hatimoğulları & Tuncer Bakırhan', wiki: 'Halkların Eşitlik ve Demokrasi Partisi', leaderWiki: 'Tuncer Bakırhan', color: '#7b3fa0', econ: -.7, social: -.6, poll: 9, seats: 57,
        aff: { occ: { farmer: .2, worker: .2, unemployed: .4, student: .3, retired: -.6, capitalist: -.4 }, rel: { alevi: .4, nonrel: .5, christian: .5 }, eth: { turk: -2.2, kurd: 2.6, arab: -.3 }, young: .5 }, refuses: ['mhp', 'zafer'] },
      { id: 'iyi', name: 'İyi Parti', short: 'İYİ', leader: 'Müsavat Dervişoğlu', wiki: 'İyi Parti', leaderWiki: 'Müsavat Dervişoğlu', color: '#1ea1e0', econ: .3, social: .3, poll: 5, seats: 30,
        aff: { occ: { whitecollar: .3, retired: .2, civil: .2 }, rel: { sunni: .2, alevi: -.1, nonrel: -.2 }, eth: { turk: .5, kurd: -3 }, urban: .1, uni: .3, attr: { kl: .3, ml: .5 }, grp: { akd: .2, ege: .2 } }, refuses: ['dem'] },
      { id: 'yrp', name: 'Yeniden Refah Partisi', short: 'YRP', leader: 'Fatih Erbakan', wiki: 'Yeniden Refah Partisi', leaderWiki: 'Fatih Erbakan', color: '#2f9e44', econ: -.1, social: .9, poll: 4, seats: 6,
        aff: { occ: { farmer: .4, artisan: .4, homemaker: .4, whitecollar: -.5, student: -.3 }, rel: { sunni: .9, alevi: -3, nonrel: -3 }, eth: { kurd: .3, arab: .2 }, urban: -.3, uni: -.6, young: -.2, grp: { dog: .4, gd: .2, ic: .2 } } },
      { id: 'zafer', name: 'Zafer Partisi', short: 'Zafer', leader: 'Ümit Özdağ', wiki: 'Zafer Partisi (Türkiye)', leaderWiki: 'Ümit Özdağ', color: '#0d2f6e', econ: .3, social: .7, poll: 3, seats: 0,
        aff: { occ: { student: .4, whitecollar: .2, worker: .1 }, rel: { nonrel: .6, alevi: .1 }, eth: { turk: .6, kurd: -3, arab: -1.5 }, urban: .5, uni: .3, young: .8, attr: { kl: .3 } }, refuses: ['dem'] },
      { id: 'tip', name: 'Türkiye İşçi Partisi', short: 'TİP', leader: 'Erkan Baş', wiki: 'Türkiye İşçi Partisi', leaderWiki: 'Erkan Baş', color: '#e8562a', econ: -.95, social: -.6, poll: 1.5, seats: 4,
        aff: { occ: { worker: .5, student: 1.0, whitecollar: .5, capitalist: -1.5, farmer: -.8 }, rel: { alevi: 1.5, nonrel: 2.0, sunni: -.6 }, eth: { kurd: .3 }, urban: .7, uni: 1.0, young: 1.0, attr: { kl: .5 } } },
      { id: 'deva', name: 'Demokrasi ve Atılım Partisi', short: 'DEVA', leader: 'Ali Babacan', wiki: 'Demokrasi ve Atılım Partisi', leaderWiki: 'Ali Babacan', color: '#14a3b5', econ: .3, social: -.1, poll: 1.3, seats: 15,
        aff: { occ: { whitecollar: .6, capitalist: .5, student: .2 }, rel: { sunni: .2, nonrel: -.5 }, urban: .5, uni: .9 } },
      { id: 'gelecek', name: 'Gelecek Partisi', short: 'Gelecek', leader: 'Ahmet Davutoğlu', wiki: 'Gelecek Partisi', leaderWiki: 'Ahmet Davutoğlu', color: '#2a6f97', econ: .2, social: .45, poll: 1, seats: 10,
        aff: { occ: { artisan: .2, civil: .2 }, rel: { sunni: .5, nonrel: -1.5, alevi: -1 }, grp: { ic: .3 } } },
      { id: 'saadet', name: 'Saadet Partisi', short: 'Saadet', leader: 'Mahmut Arıkan', wiki: 'Saadet Partisi', leaderWiki: 'Mahmut Arıkan', color: '#9c3d22', econ: -.15, social: .85, poll: 1, seats: 18,
        aff: { occ: { artisan: .3, homemaker: .3 }, rel: { sunni: 1, alevi: -3, nonrel: -3 }, eth: { kurd: .3 } } },
    ],
    othersPoll: 2.7, othersSeats: 0,
    government: { head: 'akp', parties: ['akp', 'mhp'], president: 'akp' },
    alliances: [{ id: 'cumhur', name: 'Cumhur İttifakı', members: ['akp', 'mhp'] }],
    relations: { AZE: 90, PAK: 60, QAT: 70, KAZ: 60, UZB: 60, TKM: 50, KGZ: 55, USA: 15, RUS: 25, CHN: 15, DEU: 30, FRA: 5, GBR: 35, ITA: 30, ESP: 30, NLD: 10, GRC: -10, CYP: -40, ARM: -45, ISR: -70, IRN: 5, SYR: 35, IRQ: 20, SAU: 35, ARE: 30, EGY: 20, UKR: 40, HUN: 40, JPN: 35, KOR: 35, IND: -5, LBY: 40, SOM: 70, SWE: 0, BGR: 20, GEO: 45, ALB: 50, BIH: 55, MKD: 45, KOS: 55, SRB: 20, ROU: 30, POL: 25 },
    trade: { DEU: .09, RUS: .1, CHN: .08, USA: .06, GBR: .05, ITA: .05, IRQ: .04, FRA: .04, ESP: .04, NLD: .03, ARE: .03, IRN: .02, POL: .02, ISR: .01, KOR: .02 },
  };
}
