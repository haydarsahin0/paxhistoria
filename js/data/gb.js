// Birleşik Krallık senaryosu (yaklaşık değerler; 2021 nüfus sayımı ve 2024 seçimine dayalı tahminler).
// Seçim bölgeleri 12 büyük bölge üzerinden simüle edilir (FPTP yaklaşımı); harita yerel yönetim birimlerini gösterir.
// [kod, ad, sandalye, nüfus, Katolik, Protestan/diğer Hristiyan, dinsiz, Müslüman, Hindu/Sih, Beyaz Britanyalı/İrlandalı, Asyalı, Siyah, kentleşme, üniversite]
const R = [
  ['scotland', 'İskoçya', 57, 5.45, 13, 26, 51, 2.2, .3, 87, 4, 1.2, .82, .34], ['wales', 'Galler', 32, 3.1, 5, 39, 47, 2.2, .4, 90, 3, 1, .67, .30],
  ['ni', 'Kuzey İrlanda', 18, 1.9, 42, 37, 17, .5, .1, 96, 1.5, .6, .65, .28], ['northeast', 'Kuzeydoğu İngiltere', 27, 2.65, 7, 43, 39, 2.6, .4, 90, 4, 1, .80, .26],
  ['northwest', 'Kuzeybatı İngiltere', 73, 7.4, 9, 37, 34, 6.7, 1, 80, 9, 2.5, .85, .30], ['yorkshire', 'Yorkshire ve Humber', 54, 5.5, 7, 36, 41, 7.5, .5, 81, 10, 2, .82, .28],
  ['eastmidlands', 'Doğu Midlands', 47, 4.9, 6, 37, 40, 3.4, 2.5, 81, 8.5, 2.5, .72, .28], ['westmidlands', 'Batı Midlands', 57, 6.0, 7, 37, 33, 9.6, 3, 74, 14, 4.5, .82, .28],
  ['east', 'Doğu İngiltere', 61, 6.4, 7, 38, 41, 3.1, 1.5, 80, 6, 3.6, .72, .31], ['london', 'Londra', 75, 8.8, 9, 32, 27, 15, 6, 37, 21, 13.5, 1, .48],
  ['southeast', 'Güneydoğu İngiltere', 91, 9.3, 7, 39, 41, 3, 1.6, 81, 7, 2.4, .75, .36], ['southwest', 'Güneybatı İngiltere', 58, 5.7, 6, 38, 44, 1.3, .4, 89, 2.6, 1.1, .66, .33],
];

// Natural Earth bölge alanını seçim bölgesine eşler
export function gbDistrictOf(f) {
  const g = f.grp || '', u = f.unit || '';
  if (u === 'Scotland') return 'scotland';
  if (u === 'Wales') return 'wales';
  if (u === 'Northern Ireland') return 'ni';
  return ({ 'North East': 'northeast', 'North West': 'northwest', 'Yorkshire and the Humber': 'yorkshire', 'East Midlands': 'eastmidlands', 'West Midlands': 'westmidlands', 'East': 'east', 'Greater London': 'london', 'South East': 'southeast', 'South West': 'southwest' })[g] || 'southeast';
}

export default function buildGB() {
  const regions = {};
  for (const [id, name, seats, pop, cath, prot, none, mus, hin, wb, asian, black, urban, uni] of R) {
    regions[id] = {
      name, pop, seats, grp: id, urban, uni,
      rel: { catholic: cath, protestant: prot, none, muslim: mus, hindu: hin, other: Math.max(0, 100 - cath - prot - none - mus - hin) },
      eth: { white: wb, asian, black, other: Math.max(0, 100 - wb - asian - black) },
      occMod: id === 'london' ? { farmer: .05, whitecollar: 1.7, capitalist: 1.6, student: 1.3, retired: .7 } : (id === 'southwest' || id === 'wales') ? { retired: 1.2, farmer: 1.6 } : (id === 'northeast' ? { unemployed: 1.4, worker: 1.2 } : {}),
      income: id === 'london' ? 1.45 : id === 'southeast' ? 1.15 : (id === 'northeast' || id === 'wales' || id === 'ni') ? .82 : .92,
      fert: 1, attr: {},
    };
  }
  const gb = ['scotland', 'wales', 'northeast', 'northwest', 'yorkshire', 'eastmidlands', 'westmidlands', 'east', 'london', 'southeast', 'southwest'];
  return {
    id: 'GBR', name: 'Birleşik Krallık', adj: 'Britanya', wikiLang: 'en', currency: '£', flag: '🇬🇧',
    regionLabel: 'Bölge', districtLabel: 'Yerel yönetim', districtOf: 'gb',
    system: { type: 'parliamentary', legislature: 'Avam Kamarası', seats: 650, threshold: 0, method: 'fptp', allocation: 'district', fptpK: 2.8, termMonths: 60, headTitle: 'Başbakan', govTitle: 'Majestelerinin Hükümeti', seatsMajority: 326 },
    nextElection: { y: 2029, m: 5 },
    economy: { gdp: 3700, growth: 1.1, inflation: 3.2, unemployment: 5.1, interest: 3.75, deficit: -4.5, debt: 96, gini: 34, potential: 1.3, natU: 4.5, inflAnchor: 2.2, vol: 0.15, monetaryControl: false, inflTolerance: 3, lifeExp: 81, literacy: 99 },
    policy: { tax: 58, minWage: 60, social: 52, health: 58, education: 50, defense: 58, infrastructure: 50, agriculture: 45, civilPay: 48, monetary: 50, labor: 52, migration: 62, freedom: 78, religion: 40, minority: 62, environment: 62, privatization: 60 },
    ageBase: { a0: 17.4, a15: 11.6, a25: 26.3, a45: 25.5, a65: 19.2 },
    eduBase: { low: 20, mid: 46, uni: 34 },
    occBase: { farmer: .8, worker: 9, service: 19, whitecollar: 17, civil: 8, artisan: 5, capitalist: 2.4, retired: 22, student: 6, unemployed: 3.8, homemaker: 6.8 },
    sat: { farmer: 38, worker: 40, service: 40, whitecollar: 44, civil: 40, artisan: 38, capitalist: 42, retired: 42, student: 40, unemployed: 30, homemaker: 42 },
    religions: [
      { id: 'protestant', name: 'Protestan / Anglikan', color: '#6b8e23', tags: { religious: .5 } },
      { id: 'catholic', name: 'Katolik', color: '#d4a017', tags: { religious: .7 } },
      { id: 'none', name: 'Dinsiz', color: '#7f8c8d', tags: { secular: 1 } },
      { id: 'muslim', name: 'Müslüman', color: '#2e8b57', tags: { religious: .8, minorityReligion: 1 } },
      { id: 'hindu', name: 'Hindu / Sih', color: '#e67e22', tags: { minorityReligion: 1 } },
      { id: 'other', name: 'Diğer', color: '#8e44ad', tags: { minorityReligion: .5 } },
    ],
    ethnics: [
      { id: 'white', name: 'Beyaz (Britanyalı/İrlandalı)', color: '#5a7bb5', tags: { nationalist: .4 } },
      { id: 'asian', name: 'Asya kökenli', color: '#e2b33c', tags: { minority: 1 } },
      { id: 'black', name: 'Siyah', color: '#8b5a2b', tags: { minority: 1 } },
      { id: 'other', name: 'Diğer / Karma', color: '#3c8d5a', tags: { minority: .6 } },
    ],
    regionGroups: Object.fromEntries(R.map(r => [r[0], r[1]])),
    regions,
    parties: [
      { id: 'lab', name: 'İşçi Partisi (Labour)', short: 'Labour', leader: 'Keir Starmer', wiki: 'Labour Party (UK)', leaderWiki: 'Keir Starmer', color: '#e4003b', econ: -.3, social: -.3, poll: 18, seats: 400, only: gb,
        aff: { occ: { worker: .3, student: .4, civil: .3, retired: -.4, capitalist: -.4 }, rel: { muslim: .7, catholic: .2 }, eth: { black: 1.2, asian: .4 }, urban: .6, uni: .2, grp: { london: .4, northeast: .35, northwest: .35, wales: .3, yorkshire: .2, southeast: -.35, southwest: -.3, east: -.25 } } },
      { id: 'con', name: 'Muhafazakâr Parti', short: 'Conservative', leader: 'Kemi Badenoch', wiki: 'Conservative Party (UK)', leaderWiki: 'Kemi Badenoch', color: '#0087dc', econ: .55, social: .45, poll: 17, seats: 119, only: gb,
        aff: { occ: { retired: .8, capitalist: .6, farmer: .6, student: -1 }, rel: { protestant: .4, muslim: -1, none: -.2 }, eth: { black: -1.2, asian: -.3 }, urban: -.6, uni: -.2, grp: { london: -.3, scotland: -.3, wales: -.25, southeast: .35, southwest: .2, east: .25, northeast: -.3 } } },
      { id: 'reform', name: 'Reform UK', short: 'Reform', leader: 'Nigel Farage', wiki: 'Reform UK', leaderWiki: 'Nigel Farage', color: '#12b6cf', econ: .5, social: .85, poll: 28, seats: 8, only: gb,
        aff: { occ: { retired: .6, worker: .5, artisan: .4, student: -1 }, rel: { muslim: -1.5, hindu: -.6 }, eth: { white: .9 }, urban: -.5, uni: -1.2, grp: { london: -.6, scotland: -.45, northeast: .3, east: .3, eastmidlands: .3, yorkshire: .25, wales: .1 } } },
      { id: 'ld', name: 'Liberal Demokratlar', short: 'Lib Dem', leader: 'Ed Davey', wiki: 'Liberal Democrats (UK)', leaderWiki: 'Ed Davey', color: '#faa61a', econ: .0, social: -.5, poll: 13, seats: 72, only: gb,
        aff: { occ: { whitecollar: .5, retired: .3 }, urban: -.2, uni: .9, grp: { southwest: .55, southeast: .45, scotland: .1, northeast: -.5, northwest: -.3, yorkshire: -.3, wales: -.2 } } },
      { id: 'green', name: 'Yeşiller (İngiltere ve Galler)', short: 'Green', leader: 'Zack Polanski', wiki: 'Green Party of England and Wales', leaderWiki: 'Zack Polanski', color: '#02a95b', econ: -.75, social: -.8, poll: 14, seats: 5, only: gb,
        aff: { occ: { student: 1.2, whitecollar: .3, retired: -.6 }, rel: { none: .5 }, urban: .7, uni: .8, young: 1.2, grp: { london: .3, scotland: -.3 } } },
      { id: 'snp', name: 'İskoç Ulusal Partisi', short: 'SNP', leader: 'John Swinney', wiki: 'Scottish National Party', leaderWiki: 'John Swinney', color: '#e8d548', econ: -.35, social: -.4, poll: 2.8, seats: 9, only: ['scotland'], aff: { young: .4 } },
      { id: 'plaid', name: 'Plaid Cymru', short: 'Plaid', leader: 'Rhun ap Iorwerth', wiki: 'Plaid Cymru', leaderWiki: 'Rhun ap Iorwerth', color: '#005b54', econ: -.4, social: -.3, poll: 0.8, seats: 4, only: ['wales'], aff: {} },
      { id: 'sf', name: 'Sinn Féin', short: 'Sinn Féin', leader: 'Mary Lou McDonald', wiki: 'Sinn Féin', leaderWiki: 'Mary Lou McDonald', color: '#326760', econ: -.6, social: -.2, poll: 0.7, seats: 7, only: ['ni'], aff: { rel: { catholic: 1.6, protestant: -2.5 } } },
      { id: 'dup', name: 'Demokratik Birlikçi Parti', short: 'DUP', leader: 'Gavin Robinson', wiki: 'Democratic Unionist Party', leaderWiki: 'Gavin Robinson', color: '#d46a4c', econ: .3, social: .8, poll: 0.6, seats: 5, only: ['ni'], aff: { rel: { protestant: 1.6, catholic: -2.5 } } },
      { id: 'alliance', name: 'Alliance Party', short: 'Alliance', leader: 'Naomi Long', wiki: 'Alliance Party of Northern Ireland', leaderWiki: 'Naomi Long', color: '#f6cb2f', econ: 0, social: -.4, poll: 0.4, seats: 1, only: ['ni'], aff: { rel: { none: .8 } } },
      { id: 'sdlp', name: 'SDLP', short: 'SDLP', leader: 'Claire Hanna', wiki: 'Social Democratic and Labour Party', leaderWiki: 'Claire Hanna', color: '#2aa82c', econ: -.3, social: -.2, poll: 0.3, seats: 2, only: ['ni'], aff: { rel: { catholic: 1.2, protestant: -2 } } },
      { id: 'uup', name: 'Ulster Birlikçi Partisi', short: 'UUP', leader: 'Mike Nesbitt', wiki: 'Ulster Unionist Party', leaderWiki: 'Mike Nesbitt', color: '#48a5ee', econ: .3, social: .3, poll: 0.3, seats: 1, only: ['ni'], aff: { rel: { protestant: 1.2, catholic: -2 } } },
    ],
    othersPoll: 3.1, othersSeats: 17,
    government: { head: 'lab', parties: ['lab'] },
    alliances: [],
    relations: { USA: 70, IRL: 60, FRA: 55, DEU: 55, NLD: 65, CAN: 80, AUS: 85, NZL: 85, UKR: 75, RUS: -75, CHN: -10, IND: 45, JPN: 60, ISR: 35, TUR: 35, POL: 60, NOR: 70, IRN: -50, SAU: 35, ARG: -20 },
    trade: { USA: .15, DEU: .09, NLD: .07, CHN: .07, FRA: .06, IRL: .06, BEL: .03, ESP: .03, ITA: .03, CHE: .03, NOR: .02, IND: .02, JPN: .02 },
  };
}
