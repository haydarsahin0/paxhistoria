// Almanya senaryosu (yaklaşık değerler; Destatis / Bundeswahlleiter verilerine dayalı tahminler).
// [kod, ad, nüfus(milyon), doğu(0-1), Katolik, Protestan, Müslüman, dinsiz, Türk kökenli %, diğer göçmen kökenli %, kentleşme, üniversite]
const L = [
  ['BW', 'Baden-Württemberg', 11.3, 0, 32, 27, 8, 31, 5, 30, .80, .30], ['BY', 'Bayern', 13.4, 0, 47, 16, 5, 30, 3, 25, .70, .30],
  ['BE', 'Berlin', 3.9, .3, 7, 13, 9, 69, 5, 30, 1, .40], ['BB', 'Brandenburg', 2.6, 1, 3, 13, 1, 82, .5, 9, .55, .25],
  ['HB', 'Bremen', .69, 0, 9, 26, 10, 53, 6, 33, 1, .30], ['HH', 'Hamburg', 1.9, 0, 9, 21, 8, 60, 5, 33, 1, .38],
  ['HE', 'Hessen', 6.4, 0, 21, 31, 8, 38, 5, 33, .80, .31], ['MV', 'Mecklenburg-Vorpommern', 1.6, 1, 3, 13, 1, 82, .5, 7, .50, .24],
  ['NI', 'Niedersachsen', 8.1, 0, 15, 39, 5, 39, 3, 24, .65, .25], ['NW', 'Nordrhein-Westfalen', 18.1, 0, 34, 20, 8, 36, 5, 28, .85, .28],
  ['RP', 'Rheinland-Pfalz', 4.2, 0, 38, 24, 5, 31, 3, 25, .60, .25], ['SL', 'Saarland', 1.0, 0, 52, 16, 4, 26, 2, 23, .75, .23],
  ['SN', 'Sachsen', 4.1, 1, 3, 17, 1, 78, .5, 9, .65, .28], ['ST', 'Sachsen-Anhalt', 2.2, 1, 3, 11, 1, 84, .5, 8, .55, .22],
  ['SH', 'Schleswig-Holstein', 3.0, 0, 6, 40, 3, 49, 2, 20, .60, .25], ['TH', 'Thüringen', 2.1, 1, 7, 18, 1, 73, .5, 8, .55, .24],
];

export default function buildDE() {
  const regions = {};
  for (const [code, name, pop, east, kath, ev, mus, none, turk, mig, urban, uni] of L) {
    const city = ['BE', 'HB', 'HH'].includes(code);
    regions['DE-' + code] = {
      name, pop, grp: east >= 1 ? 'ost' : city ? 'stadt' : 'west', urban, uni,
      rel: { kath, ev, muslim: mus, none, other: Math.max(0, 100 - kath - ev - mus - none) },
      eth: { native: 100 - turk - mig, turkish: turk, othermig: mig },
      occMod: east >= 1 ? { unemployed: 1.35, retired: 1.15, whitecollar: .85, capitalist: .7, farmer: 1.2 } : city ? { farmer: .05, whitecollar: 1.4, student: 1.5, capitalist: 1.2, worker: .8 } : {},
      income: east >= 1 ? .82 : code === 'HH' ? 1.25 : code === 'BY' || code === 'BW' ? 1.12 : 1.0,
      fert: 1, attr: { east },
    };
  }
  return {
    id: 'DEU', name: 'Almanya', adj: 'Alman', wikiLang: 'de', currency: '€', flag: '🇩🇪',
    regionLabel: 'Eyalet', districtLabel: 'İlçe (Kreis)',
    system: { type: 'parliamentary', legislature: 'Bundestag', seats: 630, threshold: 5, method: 'saintelague', allocation: 'national', termMonths: 48, headTitle: 'Şansölye', govTitle: 'Federal Hükümet', seatsMajority: 316 },
    nextElection: { y: 2029, m: 3 },
    economy: { gdp: 4900, growth: 0.9, inflation: 2.1, unemployment: 6.4, interest: 2.0, deficit: -3.0, debt: 64, gini: 31, potential: 0.8, natU: 5.8, inflAnchor: 2.0, vol: 0.15, monetaryControl: false, inflTolerance: 2.5, lifeExp: 81, literacy: 99 },
    policy: { tax: 62, minWage: 55, social: 62, health: 60, education: 52, defense: 62, infrastructure: 60, agriculture: 50, civilPay: 52, monetary: 50, labor: 62, migration: 60, freedom: 80, religion: 45, minority: 60, environment: 62, privatization: 50 },
    ageBase: { a0: 13.9, a15: 10.0, a25: 25.6, a45: 27.8, a65: 22.7 },
    eduBase: { low: 15, mid: 55, uni: 30 },
    occBase: { farmer: 1.2, worker: 13, service: 16, whitecollar: 14, civil: 7, artisan: 4, capitalist: 2.3, retired: 25, student: 5.5, unemployed: 3.5, homemaker: 8.5 },
    sat: { farmer: 40, worker: 45, service: 45, whitecollar: 50, civil: 52, artisan: 42, capitalist: 45, retired: 48, student: 45, unemployed: 32, homemaker: 47 },
    religions: [
      { id: 'kath', name: 'Katolik', color: '#d4a017', tags: { religious: .7 } },
      { id: 'ev', name: 'Protestan (EKD)', color: '#6b8e23', tags: { religious: .5 } },
      { id: 'muslim', name: 'Müslüman', color: '#2e8b57', tags: { religious: .8, minorityReligion: 1 } },
      { id: 'none', name: 'Dinsiz', color: '#7f8c8d', tags: { secular: 1 } },
      { id: 'other', name: 'Diğer', color: '#8e44ad', tags: { minorityReligion: .5 } },
    ],
    ethnics: [
      { id: 'native', name: 'Göçmen kökenli olmayan', color: '#5a7bb5', tags: { nationalist: .4 } },
      { id: 'turkish', name: 'Türk kökenli', color: '#d35454', tags: { minority: 1 } },
      { id: 'othermig', name: 'Diğer göçmen kökenli', color: '#e2b33c', tags: { minority: .8 } },
    ],
    regionGroups: { ost: 'Doğu Almanya', west: 'Batı Almanya', stadt: 'Şehir eyaletleri' },
    regions,
    parties: [
      { id: 'union', name: 'CDU/CSU (Birlik Partileri)', short: 'CDU/CSU', leader: 'Friedrich Merz', wiki: 'Christlich Demokratische Union Deutschlands', leaderWiki: 'Friedrich Merz', color: '#3d3d3d', econ: .45, social: .4, poll: 25, seats: 208,
        aff: { occ: { retired: .45, capitalist: .5, farmer: .6, artisan: .3, student: -.5, unemployed: -.4 }, rel: { kath: .9, ev: .3, none: -.5, muslim: -.6 }, eth: { turkish: -.4 }, urban: -.4, uni: -.1, young: -.6, attr: { east: -.35 } }, refuses: ['afd', 'linke'] },
      { id: 'afd', name: 'Alternative für Deutschland', short: 'AfD', leader: 'Alice Weidel & Tino Chrupalla', wiki: 'Alternative für Deutschland', leaderWiki: 'Alice Weidel', color: '#009ee0', econ: .4, social: .9, poll: 26, seats: 152,
        aff: { occ: { worker: .5, unemployed: .4, artisan: .3, student: -.6, civil: -.3 }, rel: { none: .15, kath: -.2, muslim: -1.5 }, eth: { turkish: -1.5, othermig: -.6 }, urban: -.5, uni: -1.0, young: .1, attr: { east: .5 } } },
      { id: 'spd', name: 'Sozialdemokratische Partei Deutschlands', short: 'SPD', leader: 'Lars Klingbeil & Bärbel Bas', wiki: 'Sozialdemokratische Partei Deutschlands', leaderWiki: 'Lars Klingbeil', color: '#e3000f', econ: -.35, social: -.2, poll: 14, seats: 120,
        aff: { occ: { worker: .4, retired: .45, civil: .2, capitalist: -.5 }, rel: { ev: .25 }, eth: { turkish: .6 }, urban: .1, young: -.4, attr: { east: -.45 } }, refuses: ['afd'] },
      { id: 'gruene', name: 'Bündnis 90/Die Grünen', short: 'Grüne', leader: 'Felix Banaszak & Franziska Brantner', wiki: 'Bündnis 90/Die Grünen', leaderWiki: 'Felix Banaszak', color: '#46962b', econ: -.4, social: -.75, poll: 11.5, seats: 85,
        aff: { occ: { whitecollar: .6, student: .9, farmer: -1, worker: -.4, retired: -.3 }, rel: { none: .1 }, urban: 1.0, uni: 1.3, young: .6, attr: { east: -.7 } }, refuses: ['afd'] },
      { id: 'linke', name: 'Die Linke', short: 'Linke', leader: 'Ines Schwerdtner & Jan van Aken', wiki: 'Die Linke', leaderWiki: 'Ines Schwerdtner', color: '#be3075', econ: -.85, social: -.7, poll: 10, seats: 64,
        aff: { occ: { student: .9, unemployed: .5, worker: .2, capitalist: -1 }, rel: { none: .4, muslim: .3 }, urban: .9, uni: .4, young: 1.0, attr: { east: .25 } }, refuses: ['afd', 'union'] },
      { id: 'bsw', name: 'Bündnis Sahra Wagenknecht', short: 'BSW', leader: 'Amira Mohamed Ali & Fabio De Masi', wiki: 'Bündnis Sahra Wagenknecht', leaderWiki: 'Amira Mohamed Ali', color: '#7d254f', econ: -.5, social: .35, poll: 3.5, seats: 0,
        aff: { occ: { retired: .4, worker: .3 }, uni: -.3, attr: { east: .7 } }, refuses: ['afd'] },
      { id: 'fdp', name: 'Freie Demokratische Partei', short: 'FDP', leader: 'Christian Dürr', wiki: 'Freie Demokratische Partei', leaderWiki: 'Christian Dürr', color: '#e6c300', econ: .8, social: -.3, poll: 3.5, seats: 0,
        aff: { occ: { capitalist: 1, whitecollar: .5, artisan: .4, unemployed: -.5 }, urban: .2, uni: .4, attr: { east: -.4 } }, refuses: ['afd', 'linke', 'bsw'] },
    ],
    othersPoll: 6.5, othersSeats: 1,
    government: { head: 'union', parties: ['union', 'spd'] },
    alliances: [],
    relations: { FRA: 75, POL: 50, NLD: 75, AUT: 80, CHE: 70, ITA: 60, ESP: 60, USA: 45, GBR: 55, UKR: 70, RUS: -70, CHN: 5, TUR: 30, ISR: 50, JPN: 55, CAN: 60, BEL: 70, DNK: 70, CZE: 60, HUN: 10, SWE: 65, NOR: 65, IRN: -40, BLR: -60 },
    trade: { USA: .1, CHN: .09, FRA: .08, NLD: .08, POL: .06, ITA: .05, AUT: .05, CHE: .05, GBR: .04, CZE: .04, BEL: .04, ESP: .03, TUR: .02 },
  };
}
