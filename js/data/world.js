// Dünya verisi: önemli ülkelerin devlet/hükümet başkanları (2026 ortası itibarıyla, değişmiş olabilir) ve bloklar.
export const LEADERS = {
  USA: 'Donald Trump', RUS: 'Vladimir Putin', CHN: 'Xi Jinping', DEU: 'Friedrich Merz', FRA: 'Emmanuel Macron', GBR: 'Keir Starmer',
  TUR: 'Recep Tayyip Erdoğan', ITA: 'Giorgia Meloni', JPN: 'Sanae Takaichi', IND: 'Narendra Modi', BRA: 'Luiz Inácio Lula da Silva',
  IRN: 'Mesud Pezeşkiyan', ISR: 'Binyamin Netanyahu', GRC: 'Kiryakos Miçotakis', AZE: 'İlham Aliyev', UKR: 'Volodimir Zelenski',
  SAU: 'Muhammed bin Selman', EGY: 'Abdülfettah es-Sisi', PAK: 'Şahbaz Şerif', CAN: 'Mark Carney', ESP: 'Pedro Sánchez', POL: 'Donald Tusk',
  KOR: 'Lee Jae-myung', MEX: 'Claudia Sheinbaum', ARG: 'Javier Milei', SYR: 'Ahmed eş-Şara', ARM: 'Nikol Paşinyan', QAT: 'Temim bin Hamed Al Sani',
  ARE: 'Muhammed bin Zayed', AUS: 'Anthony Albanese', IDN: 'Prabowo Subianto', ZAF: 'Cyril Ramaphosa', NGA: 'Bola Tinubu', KAZ: 'Kasım Cömert Tokayev',
  UZB: 'Şevket Mirziyoyev', CYP: 'Nikos Hristodulidis', IRL: 'Micheál Martin', AUT: 'Christian Stocker', CHE: 'İsviçre Federal Konseyi', SWE: 'Ulf Kristersson',
  NOR: 'Jonas Gahr Støre', DNK: 'Mette Frederiksen', FIN: 'Petteri Orpo', BEL: 'Bart De Wever', PRK: 'Kim Jong-un', VEN: 'Delcy Rodríguez', CUB: 'Miguel Díaz-Canel',
  BLR: 'Aleksandr Lukaşenko', GEO: 'İrakli Kobahidze', TKM: 'Serdar Berdimuhamedov', KGZ: 'Sadır Caparov', AFG: 'Taliban yönetimi',
};

const BLOCS = {
  EU: ['AUT', 'BEL', 'BGR', 'HRV', 'CYP', 'CZE', 'DNK', 'EST', 'FIN', 'FRA', 'DEU', 'GRC', 'HUN', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'POL', 'PRT', 'ROU', 'SVK', 'SVN', 'ESP', 'SWE'],
  NATO: ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'ESP', 'PRT', 'NLD', 'BEL', 'LUX', 'DNK', 'NOR', 'ISL', 'TUR', 'GRC', 'POL', 'CZE', 'HUN', 'SVK', 'SVN', 'HRV', 'ALB', 'MNE', 'MKD', 'BGR', 'ROU', 'EST', 'LVA', 'LTU', 'FIN', 'SWE'],
  WEST: ['USA', 'CAN', 'GBR', 'AUS', 'NZL', 'JPN', 'KOR', 'ISR', 'TWN', 'CHE', 'NOR', 'ISL'],
  AXIS: ['RUS', 'CHN', 'IRN', 'PRK', 'BLR', 'VEN', 'CUB', 'NIC', 'SYR', 'MMR'],
  ARAB: ['SAU', 'ARE', 'QAT', 'KWT', 'BHR', 'OMN', 'EGY', 'JOR', 'IRQ', 'LBN', 'LBY', 'TUN', 'DZA', 'MAR', 'SDN', 'YEM', 'MRT', 'PSX', 'SYR'],
  TURKIC: ['TUR', 'AZE', 'KAZ', 'UZB', 'KGZ', 'TKM'],
};
const inB = (b, id) => BLOCS[b].includes(id);

// Bir ülkenin başka bir ülkeye varsayılan ilişkisi (senaryoda tanımlı değilse)
export function defaultRelation(me, other, otherCont, myCont) {
  if (me === other) return 100;
  let r = 5;
  for (const b of ['EU', 'NATO', 'ARAB', 'TURKIC']) if (inB(b, me) && inB(b, other)) r += 25;
  const meW = inB('WEST', me) || inB('NATO', me), oW = inB('WEST', other) || inB('NATO', other);
  const meA = inB('AXIS', me), oA = inB('AXIS', other);
  if ((meW && oA) || (meA && oW)) r -= 45;
  if (meA && oA) r += 30;
  if (meW && oW) r += 25;
  if (otherCont && myCont && otherCont === myCont) r += 8;
  return Math.max(-90, Math.min(90, r));
}
