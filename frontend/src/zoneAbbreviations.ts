// The time zone abbreviations the zone search knows, by family: one list for the standard and
// the summer name, so a zone is found all year (web-client R2).
//
// A list holds every `Area/City` id of the areas Africa, America, Asia, Atlantic, Arctic and
// Europe, old names included, to which IANA tzdata 2026f gives one of its family's
// abbreviations at some time in 2025 or 2027. So it holds no link such as "US/Pacific" or
// "Canada/Eastern", which browsers do not offer. CST and CDT hold North America only, BST and
// GMT the United Kingdom only. The table is updated by hand when zone laws change.

const CENTRAL_EUROPEAN = [
  'Africa/Algiers',
  'Africa/Ceuta',
  'Africa/Tunis',
  'Arctic/Longyearbyen',
  'Atlantic/Jan_Mayen',
  'Europe/Amsterdam',
  'Europe/Andorra',
  'Europe/Belgrade',
  'Europe/Berlin',
  'Europe/Bratislava',
  'Europe/Brussels',
  'Europe/Budapest',
  'Europe/Busingen',
  'Europe/Copenhagen',
  'Europe/Gibraltar',
  'Europe/Ljubljana',
  'Europe/Luxembourg',
  'Europe/Madrid',
  'Europe/Malta',
  'Europe/Monaco',
  'Europe/Oslo',
  'Europe/Paris',
  'Europe/Podgorica',
  'Europe/Prague',
  'Europe/Rome',
  'Europe/San_Marino',
  'Europe/Sarajevo',
  'Europe/Skopje',
  'Europe/Stockholm',
  'Europe/Tirane',
  'Europe/Vaduz',
  'Europe/Vatican',
  'Europe/Vienna',
  'Europe/Warsaw',
  'Europe/Zagreb',
  'Europe/Zurich',
]

const EASTERN_EUROPEAN = [
  'Africa/Cairo',
  'Africa/Tripoli',
  'Asia/Beirut',
  'Asia/Famagusta',
  'Asia/Gaza',
  'Asia/Hebron',
  'Asia/Nicosia',
  'Europe/Athens',
  'Europe/Bucharest',
  'Europe/Chisinau',
  'Europe/Helsinki',
  'Europe/Kaliningrad',
  'Europe/Kiev',
  'Europe/Kyiv',
  'Europe/Mariehamn',
  'Europe/Nicosia',
  'Europe/Riga',
  'Europe/Sofia',
  'Europe/Tallinn',
  'Europe/Tiraspol',
  'Europe/Uzhgorod',
  'Europe/Vilnius',
  'Europe/Zaporozhye',
]

const WESTERN_EUROPEAN = [
  'Atlantic/Canary',
  'Atlantic/Faeroe',
  'Atlantic/Faroe',
  'Atlantic/Madeira',
  'Europe/Lisbon',
]

const BRITISH = ['Europe/Belfast', 'Europe/London']

const MOSCOW = [
  'Europe/Kirov',
  'Europe/Moscow',
  'Europe/Simferopol',
  'Europe/Volgograd',
]

const EASTERN = [
  'America/Atikokan',
  'America/Cancun',
  'America/Cayman',
  'America/Coral_Harbour',
  'America/Detroit',
  'America/Fort_Wayne',
  'America/Grand_Turk',
  'America/Indiana/Indianapolis',
  'America/Indiana/Marengo',
  'America/Indiana/Petersburg',
  'America/Indiana/Vevay',
  'America/Indiana/Vincennes',
  'America/Indiana/Winamac',
  'America/Indianapolis',
  'America/Iqaluit',
  'America/Jamaica',
  'America/Kentucky/Louisville',
  'America/Kentucky/Monticello',
  'America/Louisville',
  'America/Montreal',
  'America/Nassau',
  'America/New_York',
  'America/Nipigon',
  'America/Panama',
  'America/Pangnirtung',
  'America/Port-au-Prince',
  'America/Rainy_River',
  'America/Thunder_Bay',
  'America/Toronto',
  'America/Winnipeg',
]

const CENTRAL = [
  'America/Bahia_Banderas',
  'America/Belize',
  'America/Chicago',
  'America/Chihuahua',
  'America/Costa_Rica',
  'America/Edmonton',
  'America/El_Salvador',
  'America/Guatemala',
  'America/Havana',
  'America/Indiana/Knox',
  'America/Indiana/Tell_City',
  'America/Inuvik',
  'America/Knox_IN',
  'America/Managua',
  'America/Matamoros',
  'America/Menominee',
  'America/Merida',
  'America/Mexico_City',
  'America/Monterrey',
  'America/North_Dakota/Beulah',
  'America/North_Dakota/Center',
  'America/North_Dakota/New_Salem',
  'America/Ojinaga',
  'America/Rainy_River',
  'America/Rankin_Inlet',
  'America/Regina',
  'America/Resolute',
  'America/Swift_Current',
  'America/Tegucigalpa',
  'America/Winnipeg',
  'America/Yellowknife',
]

const MOUNTAIN = [
  'America/Boise',
  'America/Cambridge_Bay',
  'America/Ciudad_Juarez',
  'America/Creston',
  'America/Dawson',
  'America/Dawson_Creek',
  'America/Denver',
  'America/Edmonton',
  'America/Fort_Nelson',
  'America/Hermosillo',
  'America/Inuvik',
  'America/Mazatlan',
  'America/Phoenix',
  'America/Shiprock',
  'America/Vancouver',
  'America/Whitehorse',
  'America/Yellowknife',
]

const PACIFIC = [
  'America/Ensenada',
  'America/Los_Angeles',
  'America/Santa_Isabel',
  'America/Tijuana',
  'America/Vancouver',
  'Asia/Manila',
]

// The abbreviations of each family, in lower case, and its zones.
export const zoneFamilies: [string[], string[]][] = [
  [['cet', 'cest'], CENTRAL_EUROPEAN],
  [['eet', 'eest'], EASTERN_EUROPEAN],
  [['wet', 'west'], WESTERN_EUROPEAN],
  [['bst', 'gmt'], BRITISH],
  [['msk', 'мск'], MOSCOW],
  [['est', 'edt'], EASTERN],
  [['cst', 'cdt'], CENTRAL],
  [['mst', 'mdt'], MOUNTAIN],
  [['pst', 'pdt'], PACIFIC],
]

export const zonesByAbbreviation = new Map<string, Set<string>>(
  zoneFamilies.flatMap(([abbreviations, zones]) =>
    abbreviations.map((name): [string, Set<string>] => [name, new Set(zones)]),
  ),
)
