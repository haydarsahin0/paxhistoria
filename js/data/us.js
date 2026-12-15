// ABD senaryosu (yaklaşık değerler; Nüfus Bürosu, Pew ve 2024 seçim sonuçlarına dayalı tahminler).
// Kongre dağılımı bilinen son seçime (2024) göredir.
// [kod, ad, nüfus, seçici oyu, 2024 Cumhuriyetçi iki parti payı, Hispanik, Siyah, Asyalı, Evanjelik, Katolik, dinsiz, kentleşme, üniversite, bölge]
const S = [
  ['AL', 'Alabama', 5.1, 9, .65, 5, 26, 1.5, 49, 7, 18, .58, .27, 'S'], ['AK', 'Alaska', .73, 3, .57, 8, 3, 7, 22, 14, 30, .64, .31, 'W'],
  ['AZ', 'Arizona', 7.4, 11, .53, 32, 5, 4, 26, 21, 27, .89, .32, 'W'], ['AR', 'Arkansas', 3.1, 6, .65, 9, 15, 2, 46, 7, 18, .56, .25, 'S'],
  ['CA', 'Kaliforniya', 39, 54, .39, 40, 6, 16, 18, 28, 27, .94, .36, 'W'], ['CO', 'Colorado', 5.9, 10, .44, 22, 4, 4, 23, 17, 29, .86, .44, 'W'],
  ['CT', 'Connecticut', 3.6, 7, .42, 18, 11, 5, 12, 33, 28, .86, .41, 'NE'], ['DE', 'Delaware', 1.0, 3, .43, 11, 22, 4, 17, 21, 23, .83, .34, 'S'],
  ['DC', 'Washington D.C.', .68, 3, .07, 11, 43, 4, 10, 18, 30, 1, .63, 'S'], ['FL', 'Florida', 22.6, 30, .57, 27, 15, 3, 25, 21, 26, .91, .33, 'S'],
  ['GA', 'Georgia', 11.0, 16, .51, 11, 32, 4, 38, 9, 22, .74, .34, 'S'], ['HI', 'Hawaii', 1.43, 4, .38, 11, 2, 37, 25, 20, 28, .86, .34, 'W'],
  ['ID', 'Idaho', 2.0, 4, .68, 13, 1, 1.5, 21, 13, 25, .69, .30, 'W'], ['IL', 'Illinois', 12.5, 19, .44, 19, 14, 6, 16, 28, 26, .88, .37, 'MW'],
  ['IN', 'Indiana', 6.9, 11, .60, 8, 10, 3, 31, 16, 24, .72, .28, 'MW'], ['IA', 'Iowa', 3.2, 6, .57, 7, 4, 3, 28, 18, 25, .64, .30, 'MW'],
  ['KS', 'Kansas', 2.9, 6, .58, 13, 6, 3, 30, 18, 25, .74, .35, 'MW'], ['KY', 'Kentucky', 4.5, 8, .65, 5, 8, 1.6, 49, 10, 17, .58, .27, 'S'],
  ['LA', 'Louisiana', 4.6, 8, .61, 6, 32, 2, 27, 26, 18, .72, .26, 'S'], ['ME', 'Maine', 1.4, 4, .47, 2, 2, 1, 16, 21, 34, .39, .34, 'NE'],
  ['MD', 'Maryland', 6.2, 10, .35, 12, 30, 7, 19, 15, 26, .87, .42, 'S'], ['MA', 'Massachusetts', 7.0, 11, .37, 13, 8, 8, 9, 34, 33, .92, .46, 'NE'],
  ['MI', 'Michigan', 10.0, 15, .507, 6, 14, 4, 25, 18, 27, .74, .31, 'MW'], ['MN', 'Minnesota', 5.7, 10, .48, 6, 7, 6, 19, 22, 30, .73, .38, 'MW'],
  ['MS', 'Mississippi', 2.9, 6, .62, 4, 38, 1, 41, 4, 16, .46, .24, 'S'], ['MO', 'Missouri', 6.2, 10, .59, 5, 11, 2.2, 36, 16, 22, .70, .31, 'MW'],
  ['MT', 'Montana', 1.1, 4, .60, 4, .5, 1, 28, 13, 31, .53, .34, 'W'], ['NE', 'Nebraska', 2.0, 5, .60, 12, 5, 3, 22, 26, 22, .73, .33, 'MW'],
  ['NV', 'Nevada', 3.2, 6, .515, 30, 10, 9, 20, 25, 29, .94, .27, 'W'], ['NH', 'New Hampshire', 1.4, 4, .48, 5, 2, 3, 13, 26, 36, .58, .39, 'NE'],
  ['NJ', 'New Jersey', 9.3, 14, .47, 22, 13, 10, 14, 34, 25, .94, .42, 'NE'], ['NM', 'New Mexico', 2.1, 5, .47, 50, 2, 2, 23, 34, 21, .77, .29, 'W'],
  ['NY', 'New York', 19.6, 28, .44, 20, 15, 9, 11, 31, 27, .88, .39, 'NE'], ['NC', 'Kuzey Carolina', 10.8, 16, .515, 11, 21, 3, 35, 9, 22, .67, .34, 'S'],
  ['ND', 'Kuzey Dakota', .78, 3, .69, 5, 3, 1.5, 22, 27, 23, .60, .31, 'MW'], ['OH', 'Ohio', 11.8, 17, .56, 5, 13, 3, 29, 18, 25, .78, .30, 'MW'],
  ['OK', 'Oklahoma', 4.0, 7, .67, 12, 7, 2.5, 47, 8, 20, .66, .27, 'S'], ['OR', 'Oregon', 4.2, 8, .42, 14, 2, 5, 26, 12, 36, .81, .35, 'W'],
  ['PA', 'Pensilvanya', 13.0, 19, .51, 9, 11, 4, 19, 24, 25, .79, .34, 'NE'], ['RI', 'Rhode Island', 1.1, 4, .43, 18, 6, 4, 10, 42, 25, .91, .36, 'NE'],
  ['SC', 'Güney Carolina', 5.4, 9, .59, 7, 25, 2, 35, 10, 21, .66, .31, 'S'], ['SD', 'Güney Dakota', .92, 3, .65, 5, 2, 1.5, 25, 22, 23, .57, .30, 'MW'],
  ['TN', 'Tennessee', 7.1, 11, .65, 7, 16, 2, 52, 6, 17, .66, .30, 'S'], ['TX', 'Teksas', 30.5, 40, .57, 40, 12, 6, 31, 23, 22, .85, .32, 'S'],
  ['UT', 'Utah', 3.4, 6, .61, 15, 1.5, 3, 9, 7, 24, .90, .35, 'W'], ['VT', 'Vermont', .65, 3, .33, 2, 1.5, 2, 11, 22, 38, .35, .40, 'NE'],
  ['VA', 'Virginia', 8.7, 13, .47, 11, 19, 8, 25, 14, 24, .76, .41, 'S'], ['WA', 'Washington', 7.8, 12, .40, 14, 4, 10, 21, 15, 34, .84, .37, 'W'],
  ['WV', 'Batı Virginia', 1.77, 4, .71, 2, 3.5, 1, 39, 6, 19, .45, .24, 'S'], ['WI', 'Wisconsin', 5.9, 10, .504, 8, 6, 3, 20, 25, 26, .70, .32, 'MW'],
  ['WY', 'Wyoming', .58, 3, .73, 10, 1, 1, 22, 15, 28, .65, .29, 'W'],
];

export default function buildUS() {
  const regions = {};
  for (const [code, name, pop, ev, r, hisp, black, asian, evang, cath, none, urban, uni, reg] of S) {
    const other = code === 'UT' ? 52 : 6;
    regions['US-' + code] = {
      name, pop, ev, seats: code === 'DC' ? 0 : ev - 2, grp: reg, urban, uni,
      rel: { evangelical: evang, mainline: Math.max(4, 100 - evang - cath - none - other), catholic: cath, none, other },
      eth: { white: Math.max(0, 100 - hisp - black - asian - 3), hispanic: hisp, black, asian, other: 3 },
      occMod: reg === 'MW' ? { farmer: 1.8, worker: 1.3 } : reg === 'S' ? { farmer: 1.2, worker: 1.1 } : reg === 'NE' ? { whitecollar: 1.2, farmer: .5 } : { whitecollar: 1.1 },
      income: code === 'DC' ? 1.6 : (['MA', 'NJ', 'MD', 'CT', 'CA', 'WA', 'NY'].includes(code) ? 1.25 : ['MS', 'WV', 'AR', 'AL', 'NM', 'LA', 'KY'].includes(code) ? .78 : 1),
      fert: 1, attr: { lean: r - .5 },
    };
  }
  return {
    id: 'USA', name: 'Amerika Birleşik Devletleri', adj: 'Amerikan', wikiLang: 'en', currency: '$', flag: '🇺🇸',
    regionLabel: 'Eyalet', districtLabel: 'İlçe (County)',
    system: { type: 'us', legislature: 'Kongre', seats: 435, senate: 100, threshold: 0, method: 'fptp', allocation: 'district', fptpK: 3.2, termMonths: 48, houseTermMonths: 24, headTitle: 'Başkan', govTitle: 'Yönetim', seatsMajority: 218 },
    nextElection: { y: 2028, m: 11 },
    economy: { gdp: 31000, growth: 1.8, inflation: 2.9, unemployment: 4.4, interest: 3.5, deficit: -6.3, debt: 122, gini: 41, potential: 2.0, natU: 4.2, inflAnchor: 2.4, vol: 0.2, monetaryControl: false, inflTolerance: 3, lifeExp: 79, literacy: 99 },
    policy: { tax: 40, minWage: 35, social: 42, health: 45, education: 45, defense: 80, infrastructure: 50, agriculture: 55, civilPay: 45, monetary: 50, labor: 35, migration: 80, freedom: 70, religion: 55, minority: 45, environment: 30, privatization: 70 },
    ageBase: { a0: 17.8, a15: 13.0, a25: 26.6, a45: 24.6, a65: 18.0 },
    eduBase: { low: 9, mid: 56, uni: 35 },
    occBase: { farmer: 1, worker: 10, service: 19, whitecollar: 17, civil: 7, artisan: 5, capitalist: 3, retired: 20, student: 6, unemployed: 3.4, homemaker: 8.6 },
    sat: { farmer: 50, worker: 42, service: 40, whitecollar: 42, civil: 38, artisan: 45, capitalist: 52, retired: 45, student: 35, unemployed: 32, homemaker: 45 },
    religions: [
      { id: 'evangelical', name: 'Evanjelik Protestan', color: '#c0392b', tags: { religious: 1 } },
      { id: 'mainline', name: 'Ana akım Protestan', color: '#6b8e23', tags: { religious: .5 } },
      { id: 'catholic', name: 'Katolik', color: '#d4a017', tags: { religious: .7 } },
      { id: 'none', name: 'Dinsiz', color: '#7f8c8d', tags: { secular: 1 } },
      { id: 'other', name: 'Diğer (Yahudi, Mormon, Müslüman…)', color: '#8e44ad', tags: { minorityReligion: .6 } },
    ],
    ethnics: [
      { id: 'white', name: 'Beyaz', color: '#5a7bb5', tags: { nationalist: .4 } },
      { id: 'hispanic', name: 'Hispanik / Latin', color: '#e2b33c', tags: { minority: .8 } },
      { id: 'black', name: 'Siyah', color: '#8b5a2b', tags: { minority: 1 } },
      { id: 'asian', name: 'Asyalı', color: '#3c8d5a', tags: { minority: .8 } },
      { id: 'other', name: 'Diğer', color: '#999999', tags: {} },
    ],
    regionGroups: { S: 'Güney', MW: 'Orta Batı', NE: 'Kuzeydoğu', W: 'Batı' },
    regions,
    parties: [
      { id: 'gop', name: 'Cumhuriyetçi Parti', short: 'GOP', leader: 'Donald Trump', wiki: 'Republican Party (United States)', leaderWiki: 'Donald Trump', color: '#e81b23', econ: .6, social: .7, poll: 46, seats: 220, senate: 53,
        aff: { occ: { farmer: .7, worker: .3, capitalist: .4, student: -.7 }, rel: { evangelical: .6, none: -.4 }, eth: { black: -1.3, asian: -.3, hispanic: -.15 }, urban: -.4, uni: -.4, attr: { lean: 2.4 } } },
      { id: 'dem', name: 'Demokrat Parti', short: 'Demokrat', leader: 'Hakeem Jeffries', wiki: 'Democratic Party (United States)', leaderWiki: 'Hakeem Jeffries', color: '#1a5fb4', econ: -.35, social: -.55, poll: 47, seats: 215, senate: 47,
        aff: { occ: { student: .6, whitecollar: .3, civil: .3, farmer: -.6 }, rel: { none: .4, evangelical: -.4 }, eth: { black: 1.1, asian: .3, hispanic: .1 }, urban: .4, uni: .4, attr: { lean: -2.4 } } },
      { id: 'lib', name: 'Libertaryen Parti', short: 'Libertarian', leader: 'Chase Oliver', wiki: 'Libertarian Party (United States)', leaderWiki: 'Chase Oliver', color: '#fed105', econ: .9, social: -.5, poll: 2, seats: 0, senate: 0,
        aff: { occ: { whitecollar: .3, student: .3 }, grp: { W: .3 } } },
      { id: 'green', name: 'Yeşil Parti', short: 'Green', leader: 'Jill Stein', wiki: 'Green Party of the United States', leaderWiki: 'Jill Stein', color: '#17aa5c', econ: -.85, social: -.8, poll: 1.2, seats: 0, senate: 0,
        aff: { occ: { student: .8 }, urban: .5, uni: .5, young: .8 } },
    ],
    othersPoll: 3, othersSeats: 0,
    government: { head: 'gop', parties: ['gop'], president: 'gop' },
    alliances: [],
    relations: { GBR: 70, CAN: 45, MEX: 30, ISR: 85, JPN: 70, KOR: 65, DEU: 45, FRA: 40, ITA: 55, POL: 65, UKR: 30, RUS: -20, CHN: -40, IRN: -85, PRK: -80, VEN: -70, CUB: -60, SAU: 65, ARE: 60, IND: 40, TUR: 15, AUS: 75, ARG: 70, HUN: 50, TWN: 55 },
    trade: { MEX: .16, CAN: .15, CHN: .1, DEU: .05, JPN: .05, KOR: .04, GBR: .03, TWN: .03, IND: .03, VNM: .03, IRL: .03, FRA: .02, ITA: .02 },
  };
}
