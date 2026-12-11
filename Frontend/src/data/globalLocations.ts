/**
 * Comprehensive Global Geography Dataset & Employment Filter Constants
 * Covers all 7 Global Regions (Asia, Middle East, Europe, North America, South America, Africa, Oceania),
 * Global / Anywhere (Remote), and ~196 UN-recognized countries with ISO codes, flags,
 * jobspy `country_indeed` mappings, official States/Provinces/Divisions, and major employment hub cities.
 */

export interface CountryGeoEntry {
  name: string;
  code: string;
  flag: string;
  region: GlobalRegionName;
  countryIndeed: string;
  states: Record<string, string[]>;
}

export type GlobalRegionName =
  | 'Asia'
  | 'Middle East'
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Africa'
  | 'Oceania';

export const ALL_REGIONS_OPTION = 'All Regions';
export const GLOBAL_REMOTE_REGION = 'Global / Anywhere (Remote)';
export const GLOBAL_REMOTE_COUNTRY = 'Worldwide (Remote)';
export const ALL_STATES_OPTION = 'All States / Divisions';
export const ALL_CITIES_OPTION = 'All Cities';

export const GLOBAL_REGIONS: string[] = [
  ALL_REGIONS_OPTION,
  'Asia',
  'Middle East',
  'Europe',
  'North America',
  'South America',
  'Africa',
  'Oceania',
  GLOBAL_REMOTE_REGION
];

export const CONTINENT_REGIONS: GlobalRegionName[] = [
  'Asia',
  'Middle East',
  'Europe',
  'North America',
  'South America',
  'Africa',
  'Oceania'
];

export const GLOBAL_COUNTRY_CATALOG: CountryGeoEntry[] = [
  // =========================================================================
  // ASIA
  // =========================================================================
  {
    name: 'Bangladesh',
    code: 'BD',
    flag: '🇧🇩',
    region: 'Asia',
    countryIndeed: 'Bangladesh',
    states: {
      'Dhaka Division': [
        'Dhaka', 'Gazipur', 'Narayanganj', 'Tangail', 'Narsingdi', 'Munshiganj',
        'Manikganj', 'Kishoreganj', 'Faridpur', 'Gopalganj', 'Madaripur', 'Rajbari', 'Shariatpur'
      ],
      'Chattogram Division': [
        'Chattogram', "Cox's Bazar", 'Cumilla', 'Feni', 'Brahmanbaria', 'Chandpur',
        'Noakhali', 'Lakshmipur', 'Rangamati', 'Bandarban', 'Khagrachhari'
      ],
      'Sylhet Division': ['Sylhet', 'Moulvibazar', 'Habiganj', 'Sunamganj'],
      'Rajshahi Division': [
        'Rajshahi', 'Bogura', 'Pabna', 'Sirajganj', 'Natore', 'Naogaon',
        'Chapainawabganj', 'Joypurhat'
      ],
      'Khulna Division': [
        'Khulna', 'Jashore', 'Kushtia', 'Satkhira', 'Bagerhat', 'Jhenaidah',
        'Magura', 'Narail', 'Chuadanga', 'Meherpur'
      ],
      'Rangpur Division': [
        'Rangpur', 'Dinajpur', 'Kurigram', 'Gaibandha', 'Nilphamari',
        'Lalmonirhat', 'Thakurgaon', 'Panchagarh'
      ],
      'Barishal Division': ['Barishal', 'Patuakhali', 'Bhola', 'Pirojpur', 'Jhalokati', 'Barguna'],
      'Mymensingh Division': ['Mymensingh', 'Jamalpur', 'Sherpur', 'Netrokona']
    }
  },
  {
    name: 'India',
    code: 'IN',
    flag: '🇮🇳',
    region: 'Asia',
    countryIndeed: 'India',
    states: {
      Karnataka: ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi'],
      Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane', 'Navi Mumbai'],
      'Delhi NCR': ['New Delhi', 'Gurugram', 'Noida', 'Faridabad', 'Ghaziabad'],
      Telangana: ['Hyderabad', 'Warangal'],
      'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli'],
      'West Bengal': ['Kolkata', 'Siliguri', 'Durgapur'],
      Gujarat: ['Ahmedabad', 'Surat', 'Vadodara', 'Gandhinagar', 'Rajkot'],
      'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Noida', 'Greater Noida', 'Agra', 'Varanasi'],
      Rajasthan: ['Jaipur', 'Udaipur', 'Jodhpur', 'Kota'],
      Kerala: ['Kochi', 'Thiruvananthapuram', 'Kozhikode'],
      Punjab: ['Chandigarh', 'Ludhiana', 'Amritsar', 'Mohali'],
      Haryana: ['Gurugram', 'Faridabad', 'Panipat'],
      'Madhya Pradesh': ['Indore', 'Bhopal', 'Gwalior'],
      'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Tirupati'],
      Odisha: ['Bhubaneswar', 'Cuttack'],
      Bihar: ['Patna', 'Gaya'],
      Assam: ['Guwahati'],
      Goa: ['Panaji', 'Margao']
    }
  },
  {
    name: 'Pakistan',
    code: 'PK',
    flag: '🇵🇰',
    region: 'Asia',
    countryIndeed: 'Pakistan',
    states: {
      Punjab: ['Lahore', 'Rawalpindi', 'Faisalabad', 'Multan', 'Sialkot', 'Gujranwala'],
      Sindh: ['Karachi', 'Hyderabad', 'Sukkur'],
      'Islamabad Capital Territory': ['Islamabad'],
      'Khyber Pakhtunkhwa': ['Peshawar', 'Abbottabad', 'Mardan'],
      Balochistan: ['Quetta', 'Gwadar']
    }
  },
  {
    name: 'Singapore',
    code: 'SG',
    flag: '🇸🇬',
    region: 'Asia',
    countryIndeed: 'Singapore',
    states: {
      'Central Region': ['Singapore', 'Marina Bay', 'Orchard', 'One-North'],
      'East Region': ['Changi', 'Tampines'],
      'West Region': ['Jurong East', 'Tuas'],
      'North Region': ['Woodlands', 'Yishun']
    }
  },
  {
    name: 'Japan',
    code: 'JP',
    flag: '🇯🇵',
    region: 'Asia',
    countryIndeed: 'Japan',
    states: {
      Kanto: ['Tokyo', 'Yokohama', 'Kawasaki', 'Chiba', 'Saitama'],
      Kansai: ['Osaka', 'Kyoto', 'Kobe'],
      Chubu: ['Nagoya', 'Shizuoka'],
      Kyushu: ['Fukuoka', 'Kumamoto'],
      Hokkaido: ['Sapporo']
    }
  },
  {
    name: 'South Korea',
    code: 'KR',
    flag: '🇰🇷',
    region: 'Asia',
    countryIndeed: 'South Korea',
    states: {
      Seoul: ['Seoul', 'Gangnam', 'Yeouido'],
      Gyeonggi: ['Pangyo', 'Seongnam', 'Suwon', 'Incheon'],
      Busan: ['Busan'],
      Daejeon: ['Daejeon'],
      Daegu: ['Daegu']
    }
  },
  {
    name: 'China',
    code: 'CN',
    flag: '🇨🇳',
    region: 'Asia',
    countryIndeed: 'China',
    states: {
      Beijing: ['Beijing'],
      Shanghai: ['Shanghai'],
      Guangdong: ['Shenzhen', 'Guangzhou', 'Dongguan', 'Zhuhai'],
      Zhejiang: ['Hangzhou', 'Ningbo'],
      Jiangsu: ['Nanjing', 'Suzhou'],
      Sichuan: ['Chengdu'],
      Hubei: ['Wuhan']
    }
  },
  {
    name: 'Taiwan',
    code: 'TW',
    flag: '🇹🇼',
    region: 'Asia',
    countryIndeed: 'Taiwan',
    states: {
      Taipei: ['Taipei', 'New Taipei'],
      Hsinchu: ['Hsinchu'],
      Taichung: ['Taichung'],
      Kaohsiung: ['Kaohsiung'],
      Tainan: ['Tainan']
    }
  },
  {
    name: 'Malaysia',
    code: 'MY',
    flag: '🇲🇾',
    region: 'Asia',
    countryIndeed: 'Malaysia',
    states: {
      'Kuala Lumpur': ['Kuala Lumpur'],
      Selangor: ['Petaling Jaya', 'Shah Alam', 'Cyberjaya', 'Subang Jaya'],
      Penang: ['George Town', 'Bayan Lepas'],
      Johor: ['Johor Bahru', 'Iskandar Puteri'],
      Sarawak: ['Kuching'],
      Sabah: ['Kota Kinabalu']
    }
  },
  {
    name: 'Indonesia',
    code: 'ID',
    flag: '🇮🇩',
    region: 'Asia',
    countryIndeed: 'Indonesia',
    states: {
      'Jakarta Capital Region': ['Jakarta', 'South Jakarta'],
      'West Java': ['Bandung', 'Bekasi', 'Bogor'],
      'East Java': ['Surabaya', 'Malang'],
      Bali: ['Denpasar', 'Ubud', 'Canggu'],
      'Central Java': ['Semarang', 'Yogyakarta']
    }
  },
  {
    name: 'Thailand',
    code: 'TH',
    flag: '🇹🇭',
    region: 'Asia',
    countryIndeed: 'Thailand',
    states: {
      Bangkok: ['Bangkok'],
      'Chiang Mai': ['Chiang Mai'],
      Chonburi: ['Pattaya', 'Si Racha'],
      Phuket: ['Phuket']
    }
  },
  {
    name: 'Vietnam',
    code: 'VN',
    flag: '🇻🇳',
    region: 'Asia',
    countryIndeed: 'Vietnam',
    states: {
      'Ho Chi Minh City': ['Ho Chi Minh City'],
      Hanoi: ['Hanoi'],
      'Da Nang': ['Da Nang'],
      'Hai Phong': ['Hai Phong']
    }
  },
  {
    name: 'Philippines',
    code: 'PH',
    flag: '🇵🇭',
    region: 'Asia',
    countryIndeed: 'Philippines',
    states: {
      'Metro Manila': ['Manila', 'Makati', 'Bonifacio Global City', 'Quezon City', 'Pasig'],
      'Central Visayas': ['Cebu City'],
      'Davao Region': ['Davao City'],
      Calabarzon: ['Santa Rosa', 'Calamba']
    }
  },
  {
    name: 'Sri Lanka',
    code: 'LK',
    flag: '🇱🇰',
    region: 'Asia',
    countryIndeed: 'Sri Lanka',
    states: {
      'Western Province': ['Colombo', 'Negombo'],
      'Central Province': ['Kandy'],
      'Southern Province': ['Galle']
    }
  },
  {
    name: 'Nepal',
    code: 'NP',
    flag: '🇳🇵',
    region: 'Asia',
    countryIndeed: 'Nepal',
    states: {
      Bagmati: ['Kathmandu', 'Lalitpur', 'Bhaktapur'],
      Gandaki: ['Pokhara'],
      Koshi: ['Biratnagar']
    }
  },
  {
    name: 'Bhutan',
    code: 'BT',
    flag: '🇧🇹',
    region: 'Asia',
    countryIndeed: 'Bhutan',
    states: {
      Thimphu: ['Thimphu'],
      Paro: ['Paro'],
      Chukha: ['Phuntsholing']
    }
  },
  {
    name: 'Maldives',
    code: 'MV',
    flag: '🇲🇻',
    region: 'Asia',
    countryIndeed: 'Maldives',
    states: {
      'Malé Atoll': ['Malé', 'Hulhumalé'],
      'Addu City': ['Addu City']
    }
  },
  {
    name: 'Afghanistan',
    code: 'AF',
    flag: '🇦🇫',
    region: 'Asia',
    countryIndeed: 'Afghanistan',
    states: {
      Kabul: ['Kabul'],
      Herat: ['Herat'],
      Balkh: ['Mazar-i-Sharif']
    }
  },
  {
    name: 'Myanmar',
    code: 'MM',
    flag: '🇲🇲',
    region: 'Asia',
    countryIndeed: 'Myanmar',
    states: {
      Yangon: ['Yangon'],
      Mandalay: ['Mandalay'],
      Naypyidaw: ['Naypyidaw']
    }
  },
  {
    name: 'Cambodia',
    code: 'KH',
    flag: '🇰🇭',
    region: 'Asia',
    countryIndeed: 'Cambodia',
    states: {
      'Phnom Penh': ['Phnom Penh'],
      'Siem Reap': ['Siem Reap'],
      PreahSihanouk: ['Sihanoukville']
    }
  },
  {
    name: 'Laos',
    code: 'LA',
    flag: '🇱🇦',
    region: 'Asia',
    countryIndeed: 'Laos',
    states: {
      Vientiane: ['Vientiane'],
      'Luang Prabang': ['Luang Prabang']
    }
  },
  {
    name: 'Brunei',
    code: 'BN',
    flag: '🇧🇳',
    region: 'Asia',
    countryIndeed: 'Brunei',
    states: {
      'Brunei-Muara': ['Bandar Seri Begawan'],
      Belait: ['Kuala Belait']
    }
  },
  {
    name: 'Timor-Leste',
    code: 'TL',
    flag: '🇹🇱',
    region: 'Asia',
    countryIndeed: 'Timor-Leste',
    states: {
      Dili: ['Dili']
    }
  },
  {
    name: 'Mongolia',
    code: 'MN',
    flag: '🇲🇳',
    region: 'Asia',
    countryIndeed: 'Mongolia',
    states: {
      Ulaanbaatar: ['Ulaanbaatar'],
      Orkhon: ['Erdenet']
    }
  },
  {
    name: 'North Korea',
    code: 'KP',
    flag: '🇰🇵',
    region: 'Asia',
    countryIndeed: 'North Korea',
    states: {
      Pyongyang: ['Pyongyang']
    }
  },
  {
    name: 'Kazakhstan',
    code: 'KZ',
    flag: '🇰🇿',
    region: 'Asia',
    countryIndeed: 'Kazakhstan',
    states: {
      Almaty: ['Almaty'],
      Astana: ['Astana'],
      Shymkent: ['Shymkent']
    }
  },
  {
    name: 'Uzbekistan',
    code: 'UZ',
    flag: '🇺🇿',
    region: 'Asia',
    countryIndeed: 'Uzbekistan',
    states: {
      Tashkent: ['Tashkent'],
      Samarkand: ['Samarkand']
    }
  },
  {
    name: 'Turkmenistan',
    code: 'TM',
    flag: '🇹🇲',
    region: 'Asia',
    countryIndeed: 'Turkmenistan',
    states: {
      Ashgabat: ['Ashgabat']
    }
  },
  {
    name: 'Kyrgyzstan',
    code: 'KG',
    flag: '🇰🇬',
    region: 'Asia',
    countryIndeed: 'Kyrgyzstan',
    states: {
      Bishkek: ['Bishkek'],
      Osh: ['Osh']
    }
  },
  {
    name: 'Tajikistan',
    code: 'TJ',
    flag: '🇹🇯',
    region: 'Asia',
    countryIndeed: 'Tajikistan',
    states: {
      Dushanbe: ['Dushanbe']
    }
  },
  {
    name: 'Armenia',
    code: 'AM',
    flag: '🇦🇲',
    region: 'Asia',
    countryIndeed: 'Armenia',
    states: {
      Yerevan: ['Yerevan'],
      Shirak: ['Gyumri']
    }
  },
  {
    name: 'Azerbaijan',
    code: 'AZ',
    flag: '🇦🇿',
    region: 'Asia',
    countryIndeed: 'Azerbaijan',
    states: {
      Baku: ['Baku'],
      Ganja: ['Ganja']
    }
  },
  {
    name: 'Georgia',
    code: 'GE',
    flag: '🇬🇪',
    region: 'Asia',
    countryIndeed: 'Georgia',
    states: {
      Tbilisi: ['Tbilisi'],
      Adjara: ['Batumi']
    }
  },

  // =========================================================================
  // MIDDLE EAST
  // =========================================================================
  {
    name: 'UAE',
    code: 'AE',
    flag: '🇦🇪',
    region: 'Middle East',
    countryIndeed: 'United Arab Emirates',
    states: {
      Dubai: ['Dubai', 'Dubai Internet City', 'DIFC'],
      'Abu Dhabi': ['Abu Dhabi', 'Al Ain'],
      Sharjah: ['Sharjah'],
      Ajman: ['Ajman'],
      'Ras Al Khaimah': ['Ras Al Khaimah']
    }
  },
  {
    name: 'Saudi Arabia',
    code: 'SA',
    flag: '🇸🇦',
    region: 'Middle East',
    countryIndeed: 'Saudi Arabia',
    states: {
      Riyadh: ['Riyadh', 'Al Kharj'],
      Makkah: ['Jeddah', 'Makkah', 'Taif'],
      'Eastern Province': ['Dammam', 'Khobar', 'Dhahran', 'Jubail'],
      Tabuk: ['NEOM', 'Tabuk'],
      Madinah: ['Madinah']
    }
  },
  {
    name: 'Qatar',
    code: 'QA',
    flag: '🇶🇦',
    region: 'Middle East',
    countryIndeed: 'Qatar',
    states: {
      Doha: ['Doha', 'Lusail', 'West Bay'],
      'Al Rayyan': ['Al Rayyan', 'Education City'],
      'Al Wakrah': ['Al Wakrah']
    }
  },
  {
    name: 'Kuwait',
    code: 'KW',
    flag: '🇰🇼',
    region: 'Middle East',
    countryIndeed: 'Kuwait',
    states: {
      'Al Asimah': ['Kuwait City'],
      Hawalli: ['Salmiya', 'Hawalli'],
      'Al Ahmadi': ['Ahmadi']
    }
  },
  {
    name: 'Bahrain',
    code: 'BH',
    flag: '🇧🇭',
    region: 'Middle East',
    countryIndeed: 'Bahrain',
    states: {
      'Capital Governorate': ['Manama'],
      Muharraq: ['Muharraq']
    }
  },
  {
    name: 'Oman',
    code: 'OM',
    flag: '🇴🇲',
    region: 'Middle East',
    countryIndeed: 'Oman',
    states: {
      Muscat: ['Muscat'],
      Dhofar: ['Salalah'],
      'Al Batinah North': ['Sohar']
    }
  },
  {
    name: 'Jordan',
    code: 'JO',
    flag: '🇯🇴',
    region: 'Middle East',
    countryIndeed: 'Jordan',
    states: {
      Amman: ['Amman'],
      Irbid: ['Irbid'],
      Aqaba: ['Aqaba']
    }
  },
  {
    name: 'Turkey',
    code: 'TR',
    flag: '🇹🇷',
    region: 'Middle East',
    countryIndeed: 'Turkey',
    states: {
      Istanbul: ['Istanbul'],
      Ankara: ['Ankara'],
      Izmir: ['Izmir'],
      Antalya: ['Antalya']
    }
  },
  {
    name: 'Israel',
    code: 'IL',
    flag: '🇮🇱',
    region: 'Middle East',
    countryIndeed: 'Israel',
    states: {
      'Tel Aviv': ['Tel Aviv', 'Herzliya', 'Ramat Gan'],
      Jerusalem: ['Jerusalem'],
      Haifa: ['Haifa'],
      'Central District': ['Petah Tikva', 'Ra’anana']
    }
  },
  {
    name: 'Palestine',
    code: 'PS',
    flag: '🇵🇸',
    region: 'Middle East',
    countryIndeed: 'Palestine',
    states: {
      'West Bank': ['Ramallah', 'Nablus', 'Bethlehem'],
      Gaza: ['Gaza City']
    }
  },
  {
    name: 'Lebanon',
    code: 'LB',
    flag: '🇱🇧',
    region: 'Middle East',
    countryIndeed: 'Lebanon',
    states: {
      Beirut: ['Beirut'],
      'Mount Lebanon': ['Jounieh', 'Byblos']
    }
  },
  {
    name: 'Iraq',
    code: 'IQ',
    flag: '🇮🇶',
    region: 'Middle East',
    countryIndeed: 'Iraq',
    states: {
      Baghdad: ['Baghdad'],
      Erbil: ['Erbil'],
      Basra: ['Basra']
    }
  },
  {
    name: 'Iran',
    code: 'IR',
    flag: '🇮🇷',
    region: 'Middle East',
    countryIndeed: 'Iran',
    states: {
      Tehran: ['Tehran'],
      Isfahan: ['Isfahan'],
      Fars: ['Shiraz']
    }
  },
  {
    name: 'Syria',
    code: 'SY',
    flag: '🇸🇾',
    region: 'Middle East',
    countryIndeed: 'Syria',
    states: {
      Damascus: ['Damascus'],
      Aleppo: ['Aleppo']
    }
  },
  {
    name: 'Yemen',
    code: 'YE',
    flag: '🇾🇪',
    region: 'Middle East',
    countryIndeed: 'Yemen',
    states: {
      Sanaa: ["Sana'a"],
      Aden: ['Aden']
    }
  },

  // =========================================================================
  // EUROPE
  // =========================================================================
  {
    name: 'UK',
    code: 'GB',
    flag: '🇬🇧',
    region: 'Europe',
    countryIndeed: 'UK',
    states: {
      England: ['London', 'Manchester', 'Birmingham', 'Cambridge', 'Oxford', 'Bristol', 'Leeds', 'Liverpool'],
      Scotland: ['Edinburgh', 'Glasgow', 'Aberdeen'],
      Wales: ['Cardiff', 'Swansea'],
      'Northern Ireland': ['Belfast', 'Derry']
    }
  },
  {
    name: 'Germany',
    code: 'DE',
    flag: '🇩🇪',
    region: 'Europe',
    countryIndeed: 'Germany',
    states: {
      Berlin: ['Berlin'],
      Bavaria: ['Munich', 'Nuremberg', 'Augsburg'],
      Hesse: ['Frankfurt', 'Darmstadt', 'Wiesbaden'],
      'North Rhine-Westphalia': ['Cologne', 'Düsseldorf', 'Dortmund', 'Bonn'],
      'Baden-Württemberg': ['Stuttgart', 'Karlsruhe', 'Heidelberg'],
      Hamburg: ['Hamburg'],
      Saxony: ['Dresden', 'Leipzig']
    }
  },
  {
    name: 'France',
    code: 'FR',
    flag: '🇫🇷',
    region: 'Europe',
    countryIndeed: 'France',
    states: {
      'Île-de-France': ['Paris', 'La Défense', 'Versailles'],
      'Auvergne-Rhône-Alpes': ['Lyon', 'Grenoble'],
      Occitanie: ['Toulouse', 'Montpellier'],
      "Provence-Alpes-Côte d'Azur": ['Marseille', 'Nice', 'Sophia Antipolis'],
      'Nouvelle-Aquitaine': ['Bordeaux'],
      'Pays de la Loire': ['Nantes']
    }
  },
  {
    name: 'Netherlands',
    code: 'NL',
    flag: '🇳🇱',
    region: 'Europe',
    countryIndeed: 'Netherlands',
    states: {
      'North Holland': ['Amsterdam', 'Haarlem'],
      'South Holland': ['Rotterdam', 'The Hague', 'Delft', 'Leiden'],
      'North Brabant': ['Eindhoven', 'Tilburg'],
      Utrecht: ['Utrecht']
    }
  },
  {
    name: 'Switzerland',
    code: 'CH',
    flag: '🇨🇭',
    region: 'Europe',
    countryIndeed: 'Switzerland',
    states: {
      Zurich: ['Zurich', 'Winterthur'],
      Geneva: ['Geneva'],
      Basel: ['Basel'],
      Vaud: ['Lausanne'],
      Bern: ['Bern'],
      Zug: ['Zug']
    }
  },
  {
    name: 'Ireland',
    code: 'IE',
    flag: '🇮🇪',
    region: 'Europe',
    countryIndeed: 'Ireland',
    states: {
      Leinster: ['Dublin'],
      Munster: ['Cork', 'Limerick'],
      Connacht: ['Galway']
    }
  },
  {
    name: 'Sweden',
    code: 'SE',
    flag: '🇸🇪',
    region: 'Europe',
    countryIndeed: 'Sweden',
    states: {
      Stockholm: ['Stockholm'],
      'Västra Götaland': ['Gothenburg'],
      Skåne: ['Malmö', 'Lund']
    }
  },
  {
    name: 'Norway',
    code: 'NO',
    flag: '🇳🇴',
    region: 'Europe',
    countryIndeed: 'Norway',
    states: {
      Oslo: ['Oslo'],
      Vestland: ['Bergen'],
      Trøndelag: ['Trondheim'],
      Rogaland: ['Stavanger']
    }
  },
  {
    name: 'Denmark',
    code: 'DK',
    flag: '🇩🇰',
    region: 'Europe',
    countryIndeed: 'Denmark',
    states: {
      'Capital Region': ['Copenhagen'],
      'Central Denmark': ['Aarhus'],
      'Southern Denmark': ['Odense']
    }
  },
  {
    name: 'Finland',
    code: 'FI',
    flag: '🇫🇮',
    region: 'Europe',
    countryIndeed: 'Finland',
    states: {
      Uusimaa: ['Helsinki', 'Espoo'],
      Pirkanmaa: ['Tampere'],
      'North Ostrobothnia': ['Oulu']
    }
  },
  {
    name: 'Spain',
    code: 'ES',
    flag: '🇪🇸',
    region: 'Europe',
    countryIndeed: 'Spain',
    states: {
      Madrid: ['Madrid'],
      Catalonia: ['Barcelona'],
      Valencia: ['Valencia'],
      Andalusia: ['Málaga', 'Seville'],
      'Basque Country': ['Bilbao']
    }
  },
  {
    name: 'Italy',
    code: 'IT',
    flag: '🇮🇹',
    region: 'Europe',
    countryIndeed: 'Italy',
    states: {
      Lombardy: ['Milan', 'Bergamo'],
      Lazio: ['Rome'],
      Piedmont: ['Turin'],
      'Emilia-Romagna': ['Bologna'],
      Tuscany: ['Florence'],
      Veneto: ['Venice', 'Padua']
    }
  },
  {
    name: 'Portugal',
    code: 'PT',
    flag: '🇵🇹',
    region: 'Europe',
    countryIndeed: 'Portugal',
    states: {
      Lisbon: ['Lisbon', 'Cascais'],
      Porto: ['Porto'],
      Braga: ['Braga']
    }
  },
  {
    name: 'Poland',
    code: 'PL',
    flag: '🇵🇱',
    region: 'Europe',
    countryIndeed: 'Poland',
    states: {
      Masovia: ['Warsaw'],
      'Lesser Poland': ['Kraków'],
      'Lower Silesia': ['Wrocław'],
      Pomerania: ['Gdańsk'],
      'Greater Poland': ['Poznań']
    }
  },
  {
    name: 'Austria',
    code: 'AT',
    flag: '🇦🇹',
    region: 'Europe',
    countryIndeed: 'Austria',
    states: {
      Vienna: ['Vienna'],
      Styria: ['Graz'],
      'Upper Austria': ['Linz'],
      Salzburg: ['Salzburg']
    }
  },
  {
    name: 'Belgium',
    code: 'BE',
    flag: '🇧🇪',
    region: 'Europe',
    countryIndeed: 'Belgium',
    states: {
      Brussels: ['Brussels'],
      Flanders: ['Antwerp', 'Ghent', 'Leuven'],
      Wallonia: ['Liège']
    }
  },
  {
    name: 'Czech Republic',
    code: 'CZ',
    flag: '🇨🇿',
    region: 'Europe',
    countryIndeed: 'Czech Republic',
    states: {
      Prague: ['Prague'],
      'South Moravia': ['Brno']
    }
  },
  {
    name: 'Greece',
    code: 'GR',
    flag: '🇬🇷',
    region: 'Europe',
    countryIndeed: 'Greece',
    states: {
      Attica: ['Athens'],
      'Central Macedonia': ['Thessaloniki']
    }
  },
  {
    name: 'Hungary',
    code: 'HU',
    flag: '🇭🇺',
    region: 'Europe',
    countryIndeed: 'Hungary',
    states: {
      Budapest: ['Budapest'],
      'Hajdú-Bihar': ['Debrecen']
    }
  },
  {
    name: 'Romania',
    code: 'RO',
    flag: '🇷🇴',
    region: 'Europe',
    countryIndeed: 'Romania',
    states: {
      Bucharest: ['Bucharest'],
      Cluj: ['Cluj-Napoca'],
      Timiș: ['Timișoara'],
      Iași: ['Iași']
    }
  },
  {
    name: 'Bulgaria',
    code: 'BG',
    flag: '🇧🇬',
    region: 'Europe',
    countryIndeed: 'Bulgaria',
    states: {
      Sofia: ['Sofia'],
      Plovdiv: ['Plovdiv'],
      Varna: ['Varna']
    }
  },
  {
    name: 'Croatia',
    code: 'HR',
    flag: '🇭🇷',
    region: 'Europe',
    countryIndeed: 'Croatia',
    states: {
      Zagreb: ['Zagreb'],
      'Split-Dalmatia': ['Split']
    }
  },
  {
    name: 'Slovakia',
    code: 'SK',
    flag: '🇸🇰',
    region: 'Europe',
    countryIndeed: 'Slovakia',
    states: {
      Bratislava: ['Bratislava'],
      Košice: ['Košice']
    }
  },
  {
    name: 'Slovenia',
    code: 'SI',
    flag: '🇸🇮',
    region: 'Europe',
    countryIndeed: 'Slovenia',
    states: {
      'Central Slovenia': ['Ljubljana'],
      Drava: ['Maribor']
    }
  },
  {
    name: 'Estonia',
    code: 'EE',
    flag: '🇪🇪',
    region: 'Europe',
    countryIndeed: 'Estonia',
    states: {
      Harju: ['Tallinn'],
      Tartu: ['Tartu']
    }
  },
  {
    name: 'Latvia',
    code: 'LV',
    flag: '🇱🇻',
    region: 'Europe',
    countryIndeed: 'Latvia',
    states: {
      Riga: ['Riga']
    }
  },
  {
    name: 'Lithuania',
    code: 'LT',
    flag: '🇱🇹',
    region: 'Europe',
    countryIndeed: 'Lithuania',
    states: {
      Vilnius: ['Vilnius'],
      Kaunas: ['Kaunas']
    }
  },
  {
    name: 'Luxembourg',
    code: 'LU',
    flag: '🇱🇺',
    region: 'Europe',
    countryIndeed: 'Luxembourg',
    states: {
      Luxembourg: ['Luxembourg City']
    }
  },
  {
    name: 'Malta',
    code: 'MT',
    flag: '🇲🇹',
    region: 'Europe',
    countryIndeed: 'Malta',
    states: {
      Malta: ['Valletta', 'Sliema', "St. Julian's"]
    }
  },
  {
    name: 'Cyprus',
    code: 'CY',
    flag: '🇨🇾',
    region: 'Europe',
    countryIndeed: 'Cyprus',
    states: {
      Nicosia: ['Nicosia'],
      Limassol: ['Limassol']
    }
  },
  {
    name: 'Iceland',
    code: 'IS',
    flag: '🇮🇸',
    region: 'Europe',
    countryIndeed: 'Iceland',
    states: {
      'Capital Region': ['Reykjavik']
    }
  },
  {
    name: 'Ukraine',
    code: 'UA',
    flag: '🇺🇦',
    region: 'Europe',
    countryIndeed: 'Ukraine',
    states: {
      Kyiv: ['Kyiv'],
      Lviv: ['Lviv'],
      Kharkiv: ['Kharkiv'],
      Odesa: ['Odesa']
    }
  },
  {
    name: 'Belarus',
    code: 'BY',
    flag: '🇧🇾',
    region: 'Europe',
    countryIndeed: 'Belarus',
    states: {
      Minsk: ['Minsk']
    }
  },
  {
    name: 'Moldova',
    code: 'MD',
    flag: '🇲🇩',
    region: 'Europe',
    countryIndeed: 'Moldova',
    states: {
      Chișinău: ['Chișinău']
    }
  },
  {
    name: 'Serbia',
    code: 'RS',
    flag: '🇷🇸',
    region: 'Europe',
    countryIndeed: 'Serbia',
    states: {
      Belgrade: ['Belgrade'],
      Vojvodina: ['Novi Sad']
    }
  },
  {
    name: 'Bosnia and Herzegovina',
    code: 'BA',
    flag: '🇧🇦',
    region: 'Europe',
    countryIndeed: 'Bosnia and Herzegovina',
    states: {
      Sarajevo: ['Sarajevo'],
      'Banja Luka': ['Banja Luka']
    }
  },
  {
    name: 'Albania',
    code: 'AL',
    flag: '🇦🇱',
    region: 'Europe',
    countryIndeed: 'Albania',
    states: {
      Tirana: ['Tirana']
    }
  },
  {
    name: 'North Macedonia',
    code: 'MK',
    flag: '🇲🇰',
    region: 'Europe',
    countryIndeed: 'North Macedonia',
    states: {
      Skopje: ['Skopje']
    }
  },
  {
    name: 'Montenegro',
    code: 'ME',
    flag: '🇲🇪',
    region: 'Europe',
    countryIndeed: 'Montenegro',
    states: {
      Podgorica: ['Podgorica']
    }
  },
  {
    name: 'Russia',
    code: 'RU',
    flag: '🇷🇺',
    region: 'Europe',
    countryIndeed: 'Russia',
    states: {
      Moscow: ['Moscow'],
      'Saint Petersburg': ['Saint Petersburg'],
      Novosibirsk: ['Novosibirsk']
    }
  },
  {
    name: 'Andorra',
    code: 'AD',
    flag: '🇦🇩',
    region: 'Europe',
    countryIndeed: 'Andorra',
    states: {
      'Andorra la Vella': ['Andorra la Vella']
    }
  },
  {
    name: 'Monaco',
    code: 'MC',
    flag: '🇲🇨',
    region: 'Europe',
    countryIndeed: 'Monaco',
    states: {
      Monaco: ['Monaco']
    }
  },
  {
    name: 'Liechtenstein',
    code: 'LI',
    flag: '🇱🇮',
    region: 'Europe',
    countryIndeed: 'Liechtenstein',
    states: {
      Vaduz: ['Vaduz']
    }
  },
  {
    name: 'San Marino',
    code: 'SM',
    flag: '🇸🇲',
    region: 'Europe',
    countryIndeed: 'San Marino',
    states: {
      'San Marino': ['San Marino']
    }
  },
  {
    name: 'Vatican City',
    code: 'VA',
    flag: '🇻🇦',
    region: 'Europe',
    countryIndeed: 'Vatican City',
    states: {
      'Vatican City': ['Vatican City']
    }
  },

  // =========================================================================
  // NORTH AMERICA
  // =========================================================================
  {
    name: 'USA',
    code: 'US',
    flag: '🇺🇸',
    region: 'North America',
    countryIndeed: 'USA',
    states: {
      California: ['San Francisco', 'San Jose', 'Los Angeles', 'San Diego', 'Palo Alto', 'Mountain View', 'Sacramento'],
      'New York': ['New York City', 'Brooklyn', 'Buffalo', 'Rochester', 'Albany'],
      Texas: ['Austin', 'Dallas', 'Houston', 'San Antonio', 'Plano'],
      Washington: ['Seattle', 'Bellevue', 'Redmond'],
      Massachusetts: ['Boston', 'Cambridge'],
      Illinois: ['Chicago', 'Naperville'],
      Georgia: ['Atlanta'],
      Florida: ['Miami', 'Tampa', 'Orlando', 'Jacksonville'],
      Colorado: ['Denver', 'Boulder'],
      'North Carolina': ['Raleigh', 'Charlotte', 'Durham'],
      Virginia: ['Arlington', 'Reston', 'Richmond'],
      'District of Columbia': ['Washington, D.C.'],
      Pennsylvania: ['Philadelphia', 'Pittsburgh'],
      'New Jersey': ['Jersey City', 'Newark', 'Princeton'],
      Arizona: ['Phoenix', 'Tempe', 'Scottsdale'],
      Michigan: ['Detroit', 'Ann Arbor'],
      Minnesota: ['Minneapolis', 'Saint Paul'],
      Ohio: ['Columbus', 'Cleveland', 'Cincinnati'],
      Oregon: ['Portland'],
      Utah: ['Salt Lake City', 'Lehi'],
      Tennessee: ['Nashville', 'Memphis'],
      Maryland: ['Baltimore', 'Bethesda'],
      Indiana: ['Indianapolis'],
      Wisconsin: ['Madison', 'Milwaukee'],
      Missouri: ['St. Louis', 'Kansas City'],
      Connecticut: ['Stamford', 'Hartford'],
      Nevada: ['Las Vegas', 'Reno'],
      Alabama: ['Huntsville', 'Birmingham'],
      Alaska: ['Anchorage'],
      Arkansas: ['Bentonville', 'Little Rock'],
      Delaware: ['Wilmington'],
      Hawaii: ['Honolulu'],
      Idaho: ['Boise'],
      Iowa: ['Des Moines'],
      Kansas: ['Wichita', 'Overland Park'],
      Kentucky: ['Louisville', 'Lexington'],
      Louisiana: ['New Orleans', 'Baton Rouge'],
      Maine: ['Portland'],
      Mississippi: ['Jackson'],
      Montana: ['Bozeman'],
      Nebraska: ['Omaha'],
      'New Hampshire': ['Manchester'],
      'New Mexico': ['Albuquerque'],
      'North Dakota': ['Fargo'],
      Oklahoma: ['Oklahoma City', 'Tulsa'],
      'Rhode Island': ['Providence'],
      'South Carolina': ['Charleston', 'Greenville'],
      'South Dakota': ['Sioux Falls'],
      Vermont: ['Burlington'],
      'West Virginia': ['Charleston'],
      Wyoming: ['Cheyenne']
    }
  },
  {
    name: 'Canada',
    code: 'CA',
    flag: '🇨🇦',
    region: 'North America',
    countryIndeed: 'Canada',
    states: {
      Ontario: ['Toronto', 'Ottawa', 'Waterloo', 'Mississauga', 'Hamilton'],
      'British Columbia': ['Vancouver', 'Victoria', 'Burnaby'],
      Quebec: ['Montreal', 'Quebec City', 'Laval'],
      Alberta: ['Calgary', 'Edmonton'],
      Manitoba: ['Winnipeg'],
      Saskatchewan: ['Saskatoon', 'Regina'],
      'Nova Scotia': ['Halifax'],
      'New Brunswick': ['Moncton', 'Fredericton'],
      'Newfoundland and Labrador': ["St. John's"],
      'Prince Edward Island': ['Charlottetown'],
      Yukon: ['Whitehorse'],
      'Northwest Territories': ['Yellowknife'],
      Nunavut: ['Iqaluit']
    }
  },
  {
    name: 'Mexico',
    code: 'MX',
    flag: '🇲🇽',
    region: 'North America',
    countryIndeed: 'Mexico',
    states: {
      CDMX: ['Mexico City'],
      'Nuevo León': ['Monterrey'],
      Jalisco: ['Guadalajara', 'Zapopan'],
      Querétaro: ['Santiago de Querétaro'],
      Puebla: ['Puebla']
    }
  },
  {
    name: 'Costa Rica',
    code: 'CR',
    flag: '🇨🇷',
    region: 'North America',
    countryIndeed: 'Costa Rica',
    states: {
      'San José': ['San José'],
      Heredia: ['Heredia'],
      Alajuela: ['Alajuela']
    }
  },
  {
    name: 'Panama',
    code: 'PA',
    flag: '🇵🇦',
    region: 'North America',
    countryIndeed: 'Panama',
    states: {
      Panamá: ['Panama City']
    }
  },
  {
    name: 'Guatemala',
    code: 'GT',
    flag: '🇬🇹',
    region: 'North America',
    countryIndeed: 'Guatemala',
    states: {
      Guatemala: ['Guatemala City']
    }
  },
  {
    name: 'Honduras',
    code: 'HN',
    flag: '🇭🇳',
    region: 'North America',
    countryIndeed: 'Honduras',
    states: {
      'Francisco Morazán': ['Tegucigalpa'],
      Cortés: ['San Pedro Sula']
    }
  },
  {
    name: 'El Salvador',
    code: 'SV',
    flag: '🇸🇻',
    region: 'North America',
    countryIndeed: 'El Salvador',
    states: {
      'San Salvador': ['San Salvador']
    }
  },
  {
    name: 'Nicaragua',
    code: 'NI',
    flag: '🇳🇮',
    region: 'North America',
    countryIndeed: 'Nicaragua',
    states: {
      Managua: ['Managua']
    }
  },
  {
    name: 'Belize',
    code: 'BZ',
    flag: '🇧🇿',
    region: 'North America',
    countryIndeed: 'Belize',
    states: {
      Belize: ['Belize City'],
      Cayo: ['Belmopan']
    }
  },
  {
    name: 'Cuba',
    code: 'CU',
    flag: '🇨🇺',
    region: 'North America',
    countryIndeed: 'Cuba',
    states: {
      'La Habana': ['Havana']
    }
  },
  {
    name: 'Dominican Republic',
    code: 'DO',
    flag: '🇩🇴',
    region: 'North America',
    countryIndeed: 'Dominican Republic',
    states: {
      'Distrito Nacional': ['Santo Domingo'],
      Santiago: ['Santiago de los Caballeros']
    }
  },
  {
    name: 'Haiti',
    code: 'HT',
    flag: '🇭🇹',
    region: 'North America',
    countryIndeed: 'Haiti',
    states: {
      Ouest: ['Port-au-Prince']
    }
  },
  {
    name: 'Jamaica',
    code: 'JM',
    flag: '🇯🇲',
    region: 'North America',
    countryIndeed: 'Jamaica',
    states: {
      Surrey: ['Kingston'],
      Cornwall: ['Montego Bay']
    }
  },
  {
    name: 'Trinidad and Tobago',
    code: 'TT',
    flag: '🇹🇹',
    region: 'North America',
    countryIndeed: 'Trinidad and Tobago',
    states: {
      'Port of Spain': ['Port of Spain']
    }
  },
  {
    name: 'Bahamas',
    code: 'BS',
    flag: '🇧🇸',
    region: 'North America',
    countryIndeed: 'Bahamas',
    states: {
      'New Providence': ['Nassau']
    }
  },
  {
    name: 'Barbados',
    code: 'BB',
    flag: '🇧🇧',
    region: 'North America',
    countryIndeed: 'Barbados',
    states: {
      'Saint Michael': ['Bridgetown']
    }
  },
  {
    name: 'Saint Lucia',
    code: 'LC',
    flag: '🇱🇨',
    region: 'North America',
    countryIndeed: 'Saint Lucia',
    states: {
      Castries: ['Castries']
    }
  },
  {
    name: 'Grenada',
    code: 'GD',
    flag: '🇬🇩',
    region: 'North America',
    countryIndeed: 'Grenada',
    states: {
      'Saint George': ["St. George's"]
    }
  },
  {
    name: 'Antigua and Barbuda',
    code: 'AG',
    flag: '🇦🇬',
    region: 'North America',
    countryIndeed: 'Antigua and Barbuda',
    states: {
      'Saint John': ["St. John's"]
    }
  },
  {
    name: 'Dominica',
    code: 'DM',
    flag: '🇩🇲',
    region: 'North America',
    countryIndeed: 'Dominica',
    states: {
      'Saint George': ['Roseau']
    }
  },
  {
    name: 'Saint Kitts and Nevis',
    code: 'KN',
    flag: '🇰🇳',
    region: 'North America',
    countryIndeed: 'Saint Kitts and Nevis',
    states: {
      'Saint George Basseterre': ['Basseterre']
    }
  },
  {
    name: 'Saint Vincent and the Grenadines',
    code: 'VC',
    flag: '🇻🇨',
    region: 'North America',
    countryIndeed: 'Saint Vincent and the Grenadines',
    states: {
      'Saint George': ['Kingstown']
    }
  },

  // =========================================================================
  // SOUTH AMERICA
  // =========================================================================
  {
    name: 'Brazil',
    code: 'BR',
    flag: '🇧🇷',
    region: 'South America',
    countryIndeed: 'Brazil',
    states: {
      'São Paulo': ['São Paulo', 'Campinas', 'São José dos Campos'],
      'Rio de Janeiro': ['Rio de Janeiro'],
      'Minas Gerais': ['Belo Horizonte'],
      'Rio Grande do Sul': ['Porto Alegre'],
      Paraná: ['Curitiba'],
      'Distrito Federal': ['Brasília']
    }
  },
  {
    name: 'Argentina',
    code: 'AR',
    flag: '🇦🇷',
    region: 'South America',
    countryIndeed: 'Argentina',
    states: {
      'Buenos Aires': ['Buenos Aires', 'La Plata'],
      Córdoba: ['Córdoba'],
      'Santa Fe': ['Rosario'],
      Mendoza: ['Mendoza']
    }
  },
  {
    name: 'Chile',
    code: 'CL',
    flag: '🇨🇱',
    region: 'South America',
    countryIndeed: 'Chile',
    states: {
      'Santiago Metropolitan': ['Santiago'],
      Valparaíso: ['Valparaíso', 'Viña del Mar']
    }
  },
  {
    name: 'Colombia',
    code: 'CO',
    flag: '🇨🇴',
    region: 'South America',
    countryIndeed: 'Colombia',
    states: {
      Bogotá: ['Bogotá'],
      Antioquia: ['Medellín'],
      'Valle del Cauca': ['Cali'],
      Atlántico: ['Barranquilla']
    }
  },
  {
    name: 'Peru',
    code: 'PE',
    flag: '🇵🇪',
    region: 'South America',
    countryIndeed: 'Peru',
    states: {
      Lima: ['Lima'],
      Arequipa: ['Arequipa']
    }
  },
  {
    name: 'Ecuador',
    code: 'EC',
    flag: '🇪🇨',
    region: 'South America',
    countryIndeed: 'Ecuador',
    states: {
      Pichincha: ['Quito'],
      Guayas: ['Guayaquil']
    }
  },
  {
    name: 'Uruguay',
    code: 'UY',
    flag: '🇺🇾',
    region: 'South America',
    countryIndeed: 'Uruguay',
    states: {
      Montevideo: ['Montevideo'],
      Maldonado: ['Punta del Este']
    }
  },
  {
    name: 'Paraguay',
    code: 'PY',
    flag: '🇵🇾',
    region: 'South America',
    countryIndeed: 'Paraguay',
    states: {
      Asunción: ['Asunción']
    }
  },
  {
    name: 'Bolivia',
    code: 'BO',
    flag: '🇧🇴',
    region: 'South America',
    countryIndeed: 'Bolivia',
    states: {
      'La Paz': ['La Paz'],
      'Santa Cruz': ['Santa Cruz de la Sierra']
    }
  },
  {
    name: 'Venezuela',
    code: 'VE',
    flag: '🇻🇪',
    region: 'South America',
    countryIndeed: 'Venezuela',
    states: {
      'Capital District': ['Caracas']
    }
  },
  {
    name: 'Guyana',
    code: 'GY',
    flag: '🇬🇾',
    region: 'South America',
    countryIndeed: 'Guyana',
    states: {
      'Demerara-Mahaica': ['Georgetown']
    }
  },
  {
    name: 'Suriname',
    code: 'SR',
    flag: '🇸🇷',
    region: 'South America',
    countryIndeed: 'Suriname',
    states: {
      Paramaribo: ['Paramaribo']
    }
  },

  // =========================================================================
  // AFRICA
  // =========================================================================
  {
    name: 'Nigeria',
    code: 'NG',
    flag: '🇳🇬',
    region: 'Africa',
    countryIndeed: 'Nigeria',
    states: {
      Lagos: ['Lagos', 'Ikeja', 'Victoria Island'],
      FCT: ['Abuja'],
      Rivers: ['Port Harcourt'],
      Oyo: ['Ibadan']
    }
  },
  {
    name: 'South Africa',
    code: 'ZA',
    flag: '🇿🇦',
    region: 'Africa',
    countryIndeed: 'South Africa',
    states: {
      Gauteng: ['Johannesburg', 'Pretoria', 'Sandton'],
      'Western Cape': ['Cape Town', 'Stellenbosch'],
      'KwaZulu-Natal': ['Durban']
    }
  },
  {
    name: 'Egypt',
    code: 'EG',
    flag: '🇪🇬',
    region: 'Africa',
    countryIndeed: 'Egypt',
    states: {
      Cairo: ['Cairo', 'New Cairo'],
      Giza: ['Giza', 'Smart Village'],
      Alexandria: ['Alexandria']
    }
  },
  {
    name: 'Kenya',
    code: 'KE',
    flag: '🇰🇪',
    region: 'Africa',
    countryIndeed: 'Kenya',
    states: {
      Nairobi: ['Nairobi'],
      Mombasa: ['Mombasa'],
      Kisumu: ['Kisumu']
    }
  },
  {
    name: 'Morocco',
    code: 'MA',
    flag: '🇲🇦',
    region: 'Africa',
    countryIndeed: 'Morocco',
    states: {
      'Casablanca-Settat': ['Casablanca'],
      'Rabat-Salé-Kénitra': ['Rabat'],
      'Marrakech-Safi': ['Marrakech'],
      'Tanger-Tetouan-Al Hoceima': ['Tangier']
    }
  },
  {
    name: 'Ghana',
    code: 'GH',
    flag: '🇬🇭',
    region: 'Africa',
    countryIndeed: 'Ghana',
    states: {
      'Greater Accra': ['Accra'],
      Ashanti: ['Kumasi']
    }
  },
  {
    name: 'Ethiopia',
    code: 'ET',
    flag: '🇪🇹',
    region: 'Africa',
    countryIndeed: 'Ethiopia',
    states: {
      'Addis Ababa': ['Addis Ababa']
    }
  },
  {
    name: 'Rwanda',
    code: 'RW',
    flag: '🇷🇼',
    region: 'Africa',
    countryIndeed: 'Rwanda',
    states: {
      Kigali: ['Kigali']
    }
  },
  {
    name: 'Tanzania',
    code: 'TZ',
    flag: '🇹🇿',
    region: 'Africa',
    countryIndeed: 'Tanzania',
    states: {
      'Dar es Salaam': ['Dar es Salaam'],
      Arusha: ['Arusha']
    }
  },
  {
    name: 'Uganda',
    code: 'UG',
    flag: '🇺🇬',
    region: 'Africa',
    countryIndeed: 'Uganda',
    states: {
      Central: ['Kampala']
    }
  },
  {
    name: 'Algeria',
    code: 'DZ',
    flag: '🇩🇿',
    region: 'Africa',
    countryIndeed: 'Algeria',
    states: {
      Algiers: ['Algiers'],
      Oran: ['Oran']
    }
  },
  {
    name: 'Tunisia',
    code: 'TN',
    flag: '🇹🇳',
    region: 'Africa',
    countryIndeed: 'Tunisia',
    states: {
      Tunis: ['Tunis'],
      Sfax: ['Sfax']
    }
  },
  {
    name: 'Senegal',
    code: 'SN',
    flag: '🇸🇳',
    region: 'Africa',
    countryIndeed: 'Senegal',
    states: {
      Dakar: ['Dakar']
    }
  },
  {
    name: "Côte d'Ivoire",
    code: 'CI',
    flag: '🇨🇮',
    region: 'Africa',
    countryIndeed: "Cote d'Ivoire",
    states: {
      Abidjan: ['Abidjan']
    }
  },
  {
    name: 'Cameroon',
    code: 'CM',
    flag: '🇨🇲',
    region: 'Africa',
    countryIndeed: 'Cameroon',
    states: {
      Littoral: ['Douala'],
      Centre: ['Yaoundé']
    }
  },
  {
    name: 'Angola',
    code: 'AO',
    flag: '🇦🇴',
    region: 'Africa',
    countryIndeed: 'Angola',
    states: {
      Luanda: ['Luanda']
    }
  },
  {
    name: 'Mozambique',
    code: 'MZ',
    flag: '🇲🇿',
    region: 'Africa',
    countryIndeed: 'Mozambique',
    states: {
      Maputo: ['Maputo']
    }
  },
  {
    name: 'Zambia',
    code: 'ZM',
    flag: '🇿🇲',
    region: 'Africa',
    countryIndeed: 'Zambia',
    states: {
      Lusaka: ['Lusaka']
    }
  },
  {
    name: 'Zimbabwe',
    code: 'ZW',
    flag: '🇿🇼',
    region: 'Africa',
    countryIndeed: 'Zimbabwe',
    states: {
      Harare: ['Harare']
    }
  },
  {
    name: 'Botswana',
    code: 'BW',
    flag: '🇧🇼',
    region: 'Africa',
    countryIndeed: 'Botswana',
    states: {
      'South-East': ['Gaborone']
    }
  },
  {
    name: 'Namibia',
    code: 'NA',
    flag: '🇳🇦',
    region: 'Africa',
    countryIndeed: 'Namibia',
    states: {
      Khomas: ['Windhoek']
    }
  },
  {
    name: 'Mauritius',
    code: 'MU',
    flag: '🇲🇺',
    region: 'Africa',
    countryIndeed: 'Mauritius',
    states: {
      'Port Louis': ['Port Louis', 'Ebene']
    }
  },
  {
    name: 'Madagascar',
    code: 'MG',
    flag: '🇲🇬',
    region: 'Africa',
    countryIndeed: 'Madagascar',
    states: {
      Analamanga: ['Antananarivo']
    }
  },
  {
    name: 'Mali',
    code: 'ML',
    flag: '🇲🇱',
    region: 'Africa',
    countryIndeed: 'Mali',
    states: {
      Bamako: ['Bamako']
    }
  },
  {
    name: 'Niger',
    code: 'NE',
    flag: '🇳🇪',
    region: 'Africa',
    countryIndeed: 'Niger',
    states: {
      Niamey: ['Niamey']
    }
  },
  {
    name: 'Burkina Faso',
    code: 'BF',
    flag: '🇧🇫',
    region: 'Africa',
    countryIndeed: 'Burkina Faso',
    states: {
      Kadiogo: ['Ouagadougou']
    }
  },
  {
    name: 'Benin',
    code: 'BJ',
    flag: '🇧🇯',
    region: 'Africa',
    countryIndeed: 'Benin',
    states: {
      Littoral: ['Cotonou']
    }
  },
  {
    name: 'Togo',
    code: 'TG',
    flag: '🇹🇬',
    region: 'Africa',
    countryIndeed: 'Togo',
    states: {
      Maritime: ['Lomé']
    }
  },
  {
    name: 'Sierra Leone',
    code: 'SL',
    flag: '🇸🇱',
    region: 'Africa',
    countryIndeed: 'Sierra Leone',
    states: {
      'Western Area': ['Freetown']
    }
  },
  {
    name: 'Liberia',
    code: 'LR',
    flag: '🇱🇷',
    region: 'Africa',
    countryIndeed: 'Liberia',
    states: {
      Montserrado: ['Monrovia']
    }
  },
  {
    name: 'Guinea',
    code: 'GN',
    flag: '🇬🇳',
    region: 'Africa',
    countryIndeed: 'Guinea',
    states: {
      Conakry: ['Conakry']
    }
  },
  {
    name: 'Guinea-Bissau',
    code: 'GW',
    flag: '🇬🇼',
    region: 'Africa',
    countryIndeed: 'Guinea-Bissau',
    states: {
      Bissau: ['Bissau']
    }
  },
  {
    name: 'Gambia',
    code: 'GM',
    flag: '🇬🇲',
    region: 'Africa',
    countryIndeed: 'Gambia',
    states: {
      Banjul: ['Banjul']
    }
  },
  {
    name: 'Cabo Verde',
    code: 'CV',
    flag: '🇨🇻',
    region: 'Africa',
    countryIndeed: 'Cabo Verde',
    states: {
      Praia: ['Praia']
    }
  },
  {
    name: 'Mauritania',
    code: 'MR',
    flag: '🇲🇷',
    region: 'Africa',
    countryIndeed: 'Mauritania',
    states: {
      Nouakchott: ['Nouakchott']
    }
  },
  {
    name: 'Chad',
    code: 'TD',
    flag: '🇹🇩',
    region: 'Africa',
    countryIndeed: 'Chad',
    states: {
      "N'Djamena": ["N'Djamena"]
    }
  },
  {
    name: 'Sudan',
    code: 'SD',
    flag: '🇸🇩',
    region: 'Africa',
    countryIndeed: 'Sudan',
    states: {
      Khartoum: ['Khartoum']
    }
  },
  {
    name: 'South Sudan',
    code: 'SS',
    flag: '🇸🇸',
    region: 'Africa',
    countryIndeed: 'South Sudan',
    states: {
      'Central Equatoria': ['Juba']
    }
  },
  {
    name: 'Eritrea',
    code: 'ER',
    flag: '🇪🇷',
    region: 'Africa',
    countryIndeed: 'Eritrea',
    states: {
      Maekel: ['Asmara']
    }
  },
  {
    name: 'Djibouti',
    code: 'DJ',
    flag: '🇩🇯',
    region: 'Africa',
    countryIndeed: 'Djibouti',
    states: {
      Djibouti: ['Djibouti City']
    }
  },
  {
    name: 'Somalia',
    code: 'SO',
    flag: '🇸🇴',
    region: 'Africa',
    countryIndeed: 'Somalia',
    states: {
      Banaadir: ['Mogadishu']
    }
  },
  {
    name: 'Republic of the Congo',
    code: 'CG',
    flag: '🇨🇬',
    region: 'Africa',
    countryIndeed: 'Republic of the Congo',
    states: {
      Brazzaville: ['Brazzaville']
    }
  },
  {
    name: 'DR Congo',
    code: 'CD',
    flag: '🇨🇩',
    region: 'Africa',
    countryIndeed: 'DR Congo',
    states: {
      Kinshasa: ['Kinshasa']
    }
  },
  {
    name: 'Gabon',
    code: 'GA',
    flag: '🇬🇦',
    region: 'Africa',
    countryIndeed: 'Gabon',
    states: {
      Estuaire: ['Libreville']
    }
  },
  {
    name: 'Equatorial Guinea',
    code: 'GQ',
    flag: '🇬🇶',
    region: 'Africa',
    countryIndeed: 'Equatorial Guinea',
    states: {
      'Bioko Norte': ['Malabo']
    }
  },
  {
    name: 'Central African Republic',
    code: 'CF',
    flag: '🇨🇫',
    region: 'Africa',
    countryIndeed: 'Central African Republic',
    states: {
      Bangui: ['Bangui']
    }
  },
  {
    name: 'Burundi',
    code: 'BI',
    flag: '🇧🇮',
    region: 'Africa',
    countryIndeed: 'Burundi',
    states: {
      Bujumbura: ['Bujumbura']
    }
  },
  {
    name: 'Malawi',
    code: 'MW',
    flag: '🇲🇼',
    region: 'Africa',
    countryIndeed: 'Malawi',
    states: {
      Central: ['Lilongwe'],
      Southern: ['Blantyre']
    }
  },
  {
    name: 'Lesotho',
    code: 'LS',
    flag: '🇱🇸',
    region: 'Africa',
    countryIndeed: 'Lesotho',
    states: {
      Maseru: ['Maseru']
    }
  },
  {
    name: 'Eswatini',
    code: 'SZ',
    flag: '🇸🇿',
    region: 'Africa',
    countryIndeed: 'Eswatini',
    states: {
      Hhohho: ['Mbabane']
    }
  },
  {
    name: 'Comoros',
    code: 'KM',
    flag: '🇰🇲',
    region: 'Africa',
    countryIndeed: 'Comoros',
    states: {
      'Grande Comore': ['Moroni']
    }
  },
  {
    name: 'Seychelles',
    code: 'SC',
    flag: '🇸🇨',
    region: 'Africa',
    countryIndeed: 'Seychelles',
    states: {
      Mahé: ['Victoria']
    }
  },
  {
    name: 'São Tomé and Príncipe',
    code: 'ST',
    flag: '🇸🇹',
    region: 'Africa',
    countryIndeed: 'Sao Tome and Principe',
    states: {
      'Água Grande': ['São Tomé']
    }
  },
  {
    name: 'Libya',
    code: 'LY',
    flag: '🇱🇾',
    region: 'Africa',
    countryIndeed: 'Libya',
    states: {
      Tripoli: ['Tripoli'],
      Benghazi: ['Benghazi']
    }
  },

  // =========================================================================
  // OCEANIA
  // =========================================================================
  {
    name: 'Australia',
    code: 'AU',
    flag: '🇦🇺',
    region: 'Oceania',
    countryIndeed: 'Australia',
    states: {
      'New South Wales': ['Sydney', 'Newcastle', 'Wollongong'],
      Victoria: ['Melbourne', 'Geelong'],
      Queensland: ['Brisbane', 'Gold Coast'],
      'Western Australia': ['Perth'],
      'South Australia': ['Adelaide'],
      'Australian Capital Territory': ['Canberra'],
      Tasmania: ['Hobart'],
      'Northern Territory': ['Darwin']
    }
  },
  {
    name: 'New Zealand',
    code: 'NZ',
    flag: '🇳🇿',
    region: 'Oceania',
    countryIndeed: 'New Zealand',
    states: {
      Auckland: ['Auckland'],
      Wellington: ['Wellington'],
      Canterbury: ['Christchurch'],
      Otago: ['Dunedin', 'Queenstown']
    }
  },
  {
    name: 'Fiji',
    code: 'FJ',
    flag: '🇫🇯',
    region: 'Oceania',
    countryIndeed: 'Fiji',
    states: {
      Central: ['Suva'],
      Western: ['Nadi', 'Lautoka']
    }
  },
  {
    name: 'Papua New Guinea',
    code: 'PG',
    flag: '🇵🇬',
    region: 'Oceania',
    countryIndeed: 'Papua New Guinea',
    states: {
      'National Capital District': ['Port Moresby']
    }
  },
  {
    name: 'Samoa',
    code: 'WS',
    flag: '🇼🇸',
    region: 'Oceania',
    countryIndeed: 'Samoa',
    states: {
      Tuamasaga: ['Apia']
    }
  },
  {
    name: 'Tonga',
    code: 'TO',
    flag: '🇹🇴',
    region: 'Oceania',
    countryIndeed: 'Tonga',
    states: {
      Tongatapu: ["Nuku'alofa"]
    }
  },
  {
    name: 'Vanuatu',
    code: 'VU',
    flag: '🇻🇺',
    region: 'Oceania',
    countryIndeed: 'Vanuatu',
    states: {
      Shefa: ['Port Vila']
    }
  },
  {
    name: 'Solomon Islands',
    code: 'SB',
    flag: '🇸🇧',
    region: 'Oceania',
    countryIndeed: 'Solomon Islands',
    states: {
      Guadalcanal: ['Honiara']
    }
  },
  {
    name: 'Kiribati',
    code: 'KI',
    flag: '🇰🇮',
    region: 'Oceania',
    countryIndeed: 'Kiribati',
    states: {
      'Gilbert Islands': ['South Tarawa']
    }
  },
  {
    name: 'Micronesia',
    code: 'FM',
    flag: '🇫🇲',
    region: 'Oceania',
    countryIndeed: 'Micronesia',
    states: {
      Pohnpei: ['Palikir']
    }
  },
  {
    name: 'Marshall Islands',
    code: 'MH',
    flag: '🇲🇭',
    region: 'Oceania',
    countryIndeed: 'Marshall Islands',
    states: {
      Majuro: ['Majuro']
    }
  },
  {
    name: 'Palau',
    code: 'PW',
    flag: '🇵🇼',
    region: 'Oceania',
    countryIndeed: 'Palau',
    states: {
      Melekeok: ['Ngerulmud']
    }
  },
  {
    name: 'Nauru',
    code: 'NR',
    flag: '🇳🇷',
    region: 'Oceania',
    countryIndeed: 'Nauru',
    states: {
      Yaren: ['Yaren']
    }
  },
  {
    name: 'Tuvalu',
    code: 'TV',
    flag: '🇹🇻',
    region: 'Oceania',
    countryIndeed: 'Tuvalu',
    states: {
      Funafuti: ['Funafuti']
    }
  }
];

/**
 * Legacy-compatible nested map: Region -> Country -> State -> Cities[]
 */
export const GLOBAL_LOCATIONS: Record<string, Record<string, Record<string, string[]>>> =
  GLOBAL_COUNTRY_CATALOG.reduce((acc, entry) => {
    if (!acc[entry.region]) acc[entry.region] = {};
    acc[entry.region][entry.name] = entry.states;
    return acc;
  }, {} as Record<string, Record<string, Record<string, string[]>>>);

export interface PopularDestination {
  label: string;
  flag: string;
  region: string;
  country: string;
  state: string;
  city: string;
  jobType?: string;
}

export const POPULAR_DESTINATIONS: PopularDestination[] = [
  { label: 'Dhaka', flag: '🇧🇩', region: 'Asia', country: 'Bangladesh', state: 'Dhaka Division', city: 'Dhaka' },
  {
    label: 'Remote Worldwide',
    flag: '🌐',
    region: GLOBAL_REMOTE_REGION,
    country: GLOBAL_REMOTE_COUNTRY,
    state: ALL_STATES_OPTION,
    city: ALL_CITIES_OPTION,
    jobType: 'Remote'
  },
  { label: 'London', flag: '🇬🇧', region: 'Europe', country: 'UK', state: 'England', city: 'London' },
  { label: 'New York', flag: '🇺🇸', region: 'North America', country: 'USA', state: 'New York', city: 'New York City' },
  { label: 'Dubai', flag: '🇦🇪', region: 'Middle East', country: 'UAE', state: 'Dubai', city: 'Dubai' },
  { label: 'Berlin', flag: '🇩🇪', region: 'Europe', country: 'Germany', state: 'Berlin', city: 'Berlin' },
  { label: 'Toronto', flag: '🇨🇦', region: 'North America', country: 'Canada', state: 'Ontario', city: 'Toronto' },
  { label: 'Singapore', flag: '🇸🇬', region: 'Asia', country: 'Singapore', state: 'Central Region', city: 'Singapore' },
  { label: 'Riyadh', flag: '🇸🇦', region: 'Middle East', country: 'Saudi Arabia', state: 'Riyadh', city: 'Riyadh' },
  { label: 'Bengaluru', flag: '🇮🇳', region: 'Asia', country: 'India', state: 'Karnataka', city: 'Bengaluru' }
];

/**
 * Filter Option Constants
 */
export const JOB_TYPES = ['All', 'Remote', 'On-site', 'Hybrid'];

export const EMPLOYMENT_TYPES = ['All', 'Full-time', 'Part-time', 'Contract', 'Internship'];

export const EXPERIENCE_LEVELS = ['All', 'Entry', 'Mid', 'Senior', 'Lead / Principal'];

export const INDUSTRIES = [
  'All',
  'IT & Software',
  'AI & Data Science',
  'Healthcare',
  'Finance & FinTech',
  'E-Commerce',
  'Education',
  'Engineering',
  'Business & Management',
  'Marketing & Sales',
  'Design & Creative',
  'Logistics & Supply Chain',
  'Research & Science'
];

export const SALARY_RANGES = [
  'Any Salary',
  '$500 – $2,000',
  '$2,000 – $5,000',
  '$5,000 – $10,000',
  '$10,000+'
];

export const WORK_AUTHORIZATIONS = [
  'Any',
  'Visa sponsorship available',
  'Local work permit required',
  'Remote global (No visa needed)'
];

const COUNTRY_BY_NAME = new Map<string, CountryGeoEntry>(
  GLOBAL_COUNTRY_CATALOG.map((c) => [c.name.toLowerCase(), c])
);

export const getCountryMeta = (countryName: string): CountryGeoEntry | null => {
  if (!countryName) return null;
  const low = countryName.trim().toLowerCase();
  if (low === 'united states' || low === 'united states of america' || low === 'us') {
    return COUNTRY_BY_NAME.get('usa') || null;
  }
  if (low === 'united kingdom' || low === 'great britain') {
    return COUNTRY_BY_NAME.get('uk') || null;
  }
  if (low === 'united arab emirates') {
    return COUNTRY_BY_NAME.get('uae') || null;
  }
  return COUNTRY_BY_NAME.get(low) || null;
};

export const getCountryIndeed = (countryName: string): string => {
  if (!countryName || countryName === GLOBAL_REMOTE_COUNTRY) return 'USA';
  return getCountryMeta(countryName)?.countryIndeed || countryName;
};

export const getCountryCityCount = (entry: CountryGeoEntry): number => {
  const unique = new Set<string>();
  Object.values(entry.states || {}).forEach((cities) => {
    cities.forEach((c) => unique.add(c));
  });
  return unique.size;
};

export const getCountryObjectsForRegion = (region: string): CountryGeoEntry[] => {
  if (region === GLOBAL_REMOTE_REGION) {
    return [
      {
        name: GLOBAL_REMOTE_COUNTRY,
        code: 'WW',
        flag: '🌐',
        region: 'Asia',
        countryIndeed: 'USA',
        states: { [ALL_STATES_OPTION]: [ALL_CITIES_OPTION] }
      }
    ];
  }
  if (!region || region === ALL_REGIONS_OPTION) {
    return [...GLOBAL_COUNTRY_CATALOG];
  }
  return GLOBAL_COUNTRY_CATALOG.filter((c) => c.region === region);
};

export const getCountriesForRegion = (region: string): string[] => {
  return getCountryObjectsForRegion(region).map((c) => c.name);
};

export const getStatesForCountry = (_region: string, country: string): string[] => {
  if (!country || country === GLOBAL_REMOTE_COUNTRY) {
    return [ALL_STATES_OPTION];
  }
  const meta = getCountryMeta(country);
  if (!meta) return [ALL_STATES_OPTION];
  return [ALL_STATES_OPTION, ...Object.keys(meta.states)];
};

export const getCitiesForState = (_region: string, country: string, state: string): string[] => {
  if (!country || country === GLOBAL_REMOTE_COUNTRY) {
    return [ALL_CITIES_OPTION];
  }
  const meta = getCountryMeta(country);
  if (!meta) return [ALL_CITIES_OPTION];

  if (!state || state === ALL_STATES_OPTION) {
    const allCities = new Set<string>();
    Object.values(meta.states).forEach((list) => list.forEach((c) => allCities.add(c)));
    return [ALL_CITIES_OPTION, ...Array.from(allCities)];
  }

  const list = meta.states[state] || [];
  return [ALL_CITIES_OPTION, ...list];
};

export const getDefaultGeoForRegion = (region: string) => {
  if (region === GLOBAL_REMOTE_REGION) {
    return {
      country: GLOBAL_REMOTE_COUNTRY,
      state: ALL_STATES_OPTION,
      city: ALL_CITIES_OPTION
    };
  }
  const countries = getCountriesForRegion(region);
  const country = countries[0] || '';
  const states = getStatesForCountry(region, country);
  const state = states[1] || states[0] || ALL_STATES_OPTION;
  const cities = getCitiesForState(region, country, state);
  const city = cities[1] || cities[0] || ALL_CITIES_OPTION;
  return { country, state, city };
};
