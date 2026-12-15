// Dünya verisi: ülkelerin yürütmedeki fiili lideri (Aralık 2026 itibarıyla; seçimler ve hükümet değişiklikleriyle güncelliğini yitirebilir).
// Parlamenter sistemlerde başbakan, başkanlık/yarı başkanlık sistemlerinde devlet başkanı esas alınmıştır.
export const LEADERS = {
  // Kuzey Amerika ve Karayipler
  USA: 'Donald Trump', CAN: 'Mark Carney', MEX: 'Claudia Sheinbaum', GTM: 'Bernardo Arévalo', BLZ: 'Johnny Briceño', HND: 'Nasry Asfura',
  SLV: 'Nayib Bukele', NIC: 'Daniel Ortega ve Rosario Murillo', CRI: 'Laura Fernández', PAN: 'José Raúl Mulino', CUB: 'Miguel Díaz-Canel',
  DOM: 'Luis Abinader', HTI: 'Alix Didier Fils-Aimé', JAM: 'Andrew Holness', TTO: 'Kamla Persad-Bissessar', BHS: 'Philip Davis', BRB: 'Mia Mottley',
  GRL: 'Jens-Frederik Nielsen', PRI: 'Jenniffer González', SOL: 'Abdirahman İrro',
  // Güney Amerika
  BRA: 'Luiz Inácio Lula da Silva', ARG: 'Javier Milei', CHL: 'José Antonio Kast', COL: 'Abelardo de la Espriella', PER: 'Keiko Fujimori',
  VEN: 'Delcy Rodríguez', ECU: 'Daniel Noboa', BOL: 'Rodrigo Paz', PRY: 'Pedro Alliana', URY: 'Yamandú Orsi', GUY: 'Irfaan Ali', SUR: 'Jennifer Geerlings-Simons',
  // Avrupa
  GBR: 'Andy Burnham', DEU: 'Friedrich Merz', FRA: 'Emmanuel Macron', ITA: 'Giorgia Meloni', ESP: 'Pedro Sánchez', PRT: 'Luís Montenegro',
  NLD: 'Rob Jetten', BEL: 'Bart De Wever', LUX: 'Luc Frieden', IRL: 'Micheál Martin', ISL: 'Kristrún Frostadóttir', CHE: 'İsviçre Federal Konseyi',
  AUT: 'Christian Stocker', DNK: 'Mette Frederiksen', NOR: 'Jonas Gahr Støre', SWE: 'Ulf Kristersson', FIN: 'Petteri Orpo',
  EST: 'Kristen Michal', LVA: 'Edgars Rinkēvičs', LTU: 'Gitanas Nausėda', POL: 'Donald Tusk', CZE: 'Andrej Babiš', SVK: 'Robert Fico',
  HUN: 'Péter Magyar', SVN: 'Janez Janša', HRV: 'Andrej Plenković', BIH: 'Bosna-Hersek Üçlü Başkanlık Konseyi', SRB: 'Aleksandar Ćupić (vekâleten)',
  MNE: 'Milojko Spajić', ALB: 'Edi Rama', MKD: 'Hristiyan Mitskoski', KOS: 'Albin Kurti', BGR: 'Rumen Radev', ROU: 'Nicușor Dan', MDA: 'Maia Sandu',
  GRC: 'Kiryakos Miçotakis', CYP: 'Nikos Hristodulidis', MLT: 'Robert Abela', UKR: 'Volodimir Zelenski', BLR: 'Aleksandr Lukaşenko', RUS: 'Vladimir Putin',
  // Kafkasya ve Orta Asya
  TUR: 'Recep Tayyip Erdoğan', GEO: 'İrakli Kobahidze', ARM: 'Nikol Paşinyan', AZE: 'İlham Aliyev', KAZ: 'Kasım Cömert Tokayev',
  UZB: 'Şevket Mirziyoyev', KGZ: 'Sadır Caparov', TJK: 'İmamali Rahman', TKM: 'Serdar Berdimuhamedov', AFG: 'Taliban yönetimi (Hibetullah Ahundzade)',
  // Orta Doğu ve Kuzey Afrika
  IRN: 'Mesud Pezeşkiyan', IRQ: 'Ali ez-Zeydi', SYR: 'Ahmed eş-Şara', LBN: 'Joseph Aoun', JOR: 'Kral II. Abdullah', ISR: 'Gadi Eisenkot',
  PSX: 'Mahmud Abbas', SAU: 'Muhammed bin Selman', ARE: 'Muhammed bin Zayed', QAT: 'Temim bin Hamed Al Sani', KWT: 'Emir Meşal el-Ahmed',
  BHR: 'Kral Hamed bin İsa', OMN: 'Sultan Heysem bin Tarık', YEM: 'Reşad el-Alimi', EGY: 'Abdülfettah es-Sisi', LBY: 'Abdülhamid Dbeybe',
  TUN: 'Kays Said', DZA: 'Abdülmecid Tebbun', MAR: 'Kral VI. Muhammed', SAH: 'Fas yönetimi / Polisario',
  // Sahra altı Afrika
  SDN: 'Abdülfettah el-Burhan', SDS: 'Salva Kiir', ETH: 'Abiy Ahmed', ERI: 'İsaias Afewerki', DJI: 'İsmail Ömer Gelle', SOM: 'Hasan Şeyh Mahmud',
  KEN: 'William Ruto', UGA: 'Yoweri Museveni', TZA: 'Samia Suluhu Hassan', RWA: 'Paul Kagame', BDI: 'Évariste Ndayishimiye',
  COD: 'Félix Tshisekedi', COG: 'Denis Sassou-Nguesso', GAB: 'Brice Oligui Nguema', CMR: 'Paul Biya', CAF: 'Faustin-Archange Touadéra',
  TCD: 'Mahamat Déby', NGA: 'Bola Tinubu', NER: 'Abdurrahmane Tiani', MLI: 'Assimi Goïta', BFA: 'İbrahim Traoré', SEN: 'Bassirou Diomaye Faye',
  MRT: 'Muhammed Veled Gazvani', GMB: 'Adama Barrow', GNB: 'Horta N\'Tam (geçiş yönetimi)', GIN: 'Mamadi Doumbouya', SLE: 'Julius Maada Bio',
  LBR: 'Joseph Boakai', CIV: 'Alassane Ouattara', GHA: 'John Mahama', TGO: 'Faure Gnassingbé', BEN: 'Romuald Wadagni', GNQ: 'Teodoro Obiang',
  AGO: 'João Lourenço', ZMB: 'Hakainde Hichilema', MWI: 'Peter Mutharika', MOZ: 'Daniel Chapo', ZWE: 'Emmerson Mnangagwa',
  NAM: 'Netumbo Nandi-Ndaitwah', BWA: 'Duma Boko', ZAF: 'Cyril Ramaphosa', LSO: 'Sam Matekane', SWZ: 'Kral III. Mswati',
  MDG: 'Michael Randrianirina', MUS: 'Navin Ramgoolam', COM: 'Azali Assoumani', CPV: 'Ulisses Correia e Silva', STP: 'Carlos Vila Nova', SYC: 'Patrick Herminie',
  // Güney ve Doğu Asya
  IND: 'Narendra Modi', PAK: 'Şahbaz Şerif', BGD: 'Tarık Rahman', LKA: 'Anura Kumara Dissanayake', NPL: 'Balen Şah', BTN: 'Tshering Tobgay',
  MDV: 'Muhammed Muizzu', CHN: 'Xi Jinping', TWN: 'Lai Ching-te', JPN: 'Sanae Takaichi', KOR: 'Lee Jae-myung', PRK: 'Kim Jong-un',
  MNG: 'Nyam-Osor Uchral', HKG: 'John Lee', MAC: 'Sam Hou Fai',
  // Güneydoğu Asya ve Okyanusya
  IDN: 'Prabowo Subianto', MYS: 'Enver İbrahim', SGP: 'Lawrence Wong', THA: 'Anutin Charnvirakul', VNM: 'Tô Lâm', LAO: 'Thongloun Sisoulith',
  KHM: 'Hun Manet', MMR: 'Min Aung Hlaing', PHL: 'Ferdinand Marcos Jr.', BRN: 'Sultan Hassanal Bolkiah', TLS: 'Xanana Gusmão',
  AUS: 'Anthony Albanese', NZL: 'Christopher Luxon', PNG: 'James Marape', FJI: 'Sitiveni Rabuka', SLB: 'Jeremiah Manele', VUT: 'Jotham Napat',
  WSM: 'La\'auli Leuatea Schmidt', TON: 'Fatafehi Fakafanua',
};
// Bazı ülkelerde gücün asıl sahibi (yapay zekâ bağlamı için)
export const POWER_NOTES = {
  IRN: 'Dini Lider Mücteba Hamaney (Mart 2026\'dan beri); cumhurbaşkanı Mesud Pezeşkiyan',
  SRB: 'Vučić Eylül 2026\'da istifa etti, Ekim seçimini öğrenci listesi kazandı; meclis başkanı vekâleten cumhurbaşkanı',
  PRY: 'Santiago Peña Kasım 2026\'da banka krizinde istifa etti; yardımcısı Pedro Alliana görevde',
  BEL: 'De Wever hükümeti Aralık 2026\'da istifa etti, geçici olarak görevde',
  NZL: 'Kasım 2026 seçimi sonrası hükümet kurma görüşmeleri sürüyor',
  BRA: 'Lula Ekim 2026\'da dördüncü kez seçildi',
  ISR: 'Eisenkot Aralık 2026\'da azınlık hükümetiyle Netanyahu\'nun yerine geçti',
  GBR: 'Andy Burnham Temmuz 2026\'da Starmer\'ın yerine başbakan oldu',
  HUN: 'Orbán Nisan 2026 seçimini kaybetti',
};

export const BLOCS = {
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
