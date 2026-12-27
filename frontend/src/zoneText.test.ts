import { expect, test } from 'vitest'
import { zoneFamilies, zonesByAbbreviation } from './zoneAbbreviations'
import {
  orderedZones,
  zoneHint,
  zoneLabel,
  zoneMatcher,
  zoneOf,
} from './zoneText'

const JANUARY = new Date('2027-01-15T12:00:00Z')

function found(query: string, ids: string[]) {
  const matches = zoneMatcher(query, 'en')
  return ids.filter((id) => matches(zoneOf(id, 'en', JANUARY)))
}

test('[web-client/R2-S6] A zone reads as name, offset and id, its hint as offset and id', () => {
  const moscow = zoneOf('Europe/Moscow', 'en', JANUARY)
  expect(zoneLabel(moscow)).toBe(
    'Moscow Standard Time (UTC+03:00), Europe/Moscow',
  )
  expect(zoneHint(moscow)).toBe('UTC+03:00, Europe/Moscow')
  expect(zoneLabel(zoneOf('Europe/Moscow', 'ru', JANUARY))).toBe(
    'Москва, стандартное время (UTC+03:00), Europe/Moscow',
  )
})

test('[web-client/R2-S13] A name that is only an offset is left out', () => {
  expect(zoneLabel(zoneOf('Etc/GMT+3', 'en', JANUARY))).toBe(
    'UTC-03:00, Etc/GMT+3',
  )
  expect(zoneLabel(zoneOf('UTC', 'ru', JANUARY))).toBe('UTC+00:00, UTC')
})

test('[web-client/R2-S14] A zone Intl rejects is its raw id and comes last', () => {
  const unknown = zoneOf('Mars/Olympus', 'en', JANUARY)
  expect(zoneLabel(unknown)).toBe('Mars/Olympus')
  expect(zoneHint(unknown)).toBe('Mars/Olympus')
  expect(
    orderedZones(
      ['Mars/Olympus', 'Etc/GMT-13', 'Etc/GMT+10'],
      'en',
      JANUARY,
    ).map((zone) => zone.id),
  ).toEqual(['Etc/GMT+10', 'Etc/GMT-13', 'Mars/Olympus'])
})

test('[web-client/R2-S8] Negative offsets come first, the largest first', () => {
  expect(
    orderedZones(
      ['Asia/Tokyo', 'Etc/GMT+3', 'UTC', 'Etc/GMT+10', 'Asia/Kolkata'],
      'en',
      JANUARY,
    ).map((zone) => zone.id),
  ).toEqual(['Etc/GMT+10', 'Etc/GMT+3', 'UTC', 'Asia/Kolkata', 'Asia/Tokyo'])
})

test('[web-client/R2-S9] An offset is found in each way of writing it', () => {
  const ids = [
    'Europe/Moscow',
    'Etc/GMT-13',
    'Asia/Kolkata',
    'America/Sao_Paulo',
  ]
  for (const query of ['+3', '+03', 'utc+3', 'GMT+3', 'UTC+03:00']) {
    expect(found(query, ids), query).toEqual(['Europe/Moscow'])
  }
  for (const query of ['+5:30', '+05:30', 'gmt+5:30', 'utc+05:30']) {
    expect(found(query, ids), query).toEqual(['Asia/Kolkata'])
  }
  for (const query of ['-3', 'gmt-03:00']) {
    expect(found(query, ids), query).toEqual(['America/Sao_Paulo'])
  }
  expect(found('+13', ids)).toEqual(['Etc/GMT-13'])
})

test('[web-client/R2-S9] An underscore of an id reads as a space', () => {
  const ids = ['America/New_York', 'Europe/Moscow']
  expect(found('new york', ids)).toEqual(['America/New_York'])
  expect(found('new_york', ids)).toEqual(['America/New_York'])
  expect(found('   ', ids)).toEqual(ids)
})

// The stubbed list of web-client/R2-S17, with the "UTC" a form adds to it.
const ABBREVIATION_LIST = [
  'Europe/Paris',
  'Africa/Tunis',
  'Europe/Kiev',
  'Europe/Kyiv',
  'Atlantic/Canary',
  'Europe/London',
  'Europe/Jersey',
  'Europe/Moscow',
  'Asia/Omsk',
  'America/New_York',
  'America/Panama',
  'America/Chicago',
  'America/Havana',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'Asia/Manila',
  'Asia/Shanghai',
  'Asia/Dhaka',
  'Asia/Tokyo',
  'UTC',
]

const RUNS = (['en', 'ru'] as const).flatMap((lang) =>
  [JANUARY, new Date('2027-07-15T12:00:00Z')].map(
    (at) => [lang, at.getUTCMonth() === 0 ? 'January' : 'July', at] as const,
  ),
)

test.each(RUNS)(
  '[web-client/R2-S17] Each abbreviation finds its zones in %s in %s',
  (lang, _, at) => {
    // given
    const zones = ABBREVIATION_LIST.map((id) => zoneOf(id, lang, at))
    const search = (query: string) =>
      zones
        .filter(zoneMatcher(query, lang))
        .map((zone) => zone.id)
        .sort()
    // "West" is in the English name of Atlantic/Canary, "Омск" the Russian one of Asia/Omsk.
    const western = lang === 'en' ? ['Atlantic/Canary'] : []
    const omsk = lang === 'ru' ? ['Asia/Omsk'] : []
    const found: Record<string, string[]> = {
      CET: ['Europe/Paris', 'Africa/Tunis'],
      CEST: ['Europe/Paris', 'Africa/Tunis'],
      EET: ['Europe/Kiev', 'Europe/Kyiv'],
      EEST: ['Europe/Kiev', 'Europe/Kyiv'],
      WET: ['Atlantic/Canary'],
      WEST: ['Atlantic/Canary'],
      BST: ['Europe/London'],
      GMT: ABBREVIATION_LIST,
      MSK: ['Europe/Moscow', 'Asia/Omsk'],
      МСК: ['Europe/Moscow', ...omsk],
      EST: ['America/New_York', 'America/Panama', ...western],
      EDT: ['America/New_York', 'America/Panama'],
      CST: ['America/Chicago', 'America/Havana'],
      CDT: ['America/Chicago', 'America/Havana'],
      MST: ['America/Denver', 'America/Phoenix'],
      MDT: ['America/Denver', 'America/Phoenix'],
      PST: ['America/Los_Angeles', 'Asia/Manila'],
      PDT: ['America/Los_Angeles', 'Asia/Manila'],
    }

    // when, then
    for (const [query, expected] of Object.entries(found)) {
      expect(search(query), query).toEqual([...expected].sort())
    }
  },
)

test.each(['en', 'ru'] as const)(
  '[web-client/R2-S17] Case and spaces around an abbreviation make no difference in %s',
  (lang) => {
    const search = (query: string) =>
      ABBREVIATION_LIST.map((id) => zoneOf(id, lang, JANUARY))
        .filter(zoneMatcher(query, lang))
        .map((zone) => zone.id)
    expect(search(' cEt ')).toEqual(search('CET'))
    expect(search('мск')).toEqual(search('МСК'))
    expect(search(' мСк ')).toEqual(search('МСК'))
    expect(search('CET')).toContain('Europe/Paris')
    expect(search('МСК')).toContain('Europe/Moscow')
  },
)

test('[web-client/R2-S17] An abbreviation counts only as the whole search text', () => {
  const search = (query: string) =>
    ABBREVIATION_LIST.filter((id) =>
      zoneMatcher(query, 'ru')(zoneOf(id, 'ru', JANUARY)),
    )
  expect(search('cet x')).toEqual([])
  expect(search('ce')).toEqual([])
})

// Every member of every family, as design.md "The lists" gives them.
const FAMILIES: [string[], string][] = [
  [
    ['cet', 'cest'],
    'Africa/Algiers Africa/Ceuta Africa/Tunis Arctic/Longyearbyen Atlantic/Jan_Mayen Europe/Amsterdam Europe/Andorra Europe/Belgrade Europe/Berlin Europe/Bratislava Europe/Brussels Europe/Budapest Europe/Busingen Europe/Copenhagen Europe/Gibraltar Europe/Ljubljana Europe/Luxembourg Europe/Madrid Europe/Malta Europe/Monaco Europe/Oslo Europe/Paris Europe/Podgorica Europe/Prague Europe/Rome Europe/San_Marino Europe/Sarajevo Europe/Skopje Europe/Stockholm Europe/Tirane Europe/Vaduz Europe/Vatican Europe/Vienna Europe/Warsaw Europe/Zagreb Europe/Zurich',
  ],
  [
    ['eet', 'eest'],
    'Africa/Cairo Africa/Tripoli Asia/Beirut Asia/Famagusta Asia/Gaza Asia/Hebron Asia/Nicosia Europe/Athens Europe/Bucharest Europe/Chisinau Europe/Helsinki Europe/Kaliningrad Europe/Kiev Europe/Kyiv Europe/Mariehamn Europe/Nicosia Europe/Riga Europe/Sofia Europe/Tallinn Europe/Tiraspol Europe/Uzhgorod Europe/Vilnius Europe/Zaporozhye',
  ],
  [
    ['wet', 'west'],
    'Atlantic/Canary Atlantic/Faeroe Atlantic/Faroe Atlantic/Madeira Europe/Lisbon',
  ],
  [['bst', 'gmt'], 'Europe/Belfast Europe/London'],
  [
    ['msk', 'мск'],
    'Europe/Kirov Europe/Moscow Europe/Simferopol Europe/Volgograd',
  ],
  [
    ['est', 'edt'],
    'America/Atikokan America/Cancun America/Cayman America/Coral_Harbour America/Detroit America/Fort_Wayne America/Grand_Turk America/Indiana/Indianapolis America/Indiana/Marengo America/Indiana/Petersburg America/Indiana/Vevay America/Indiana/Vincennes America/Indiana/Winamac America/Indianapolis America/Iqaluit America/Jamaica America/Kentucky/Louisville America/Kentucky/Monticello America/Louisville America/Montreal America/Nassau America/New_York America/Nipigon America/Panama America/Pangnirtung America/Port-au-Prince America/Rainy_River America/Thunder_Bay America/Toronto America/Winnipeg',
  ],
  [
    ['cst', 'cdt'],
    'America/Bahia_Banderas America/Belize America/Chicago America/Chihuahua America/Costa_Rica America/Edmonton America/El_Salvador America/Guatemala America/Havana America/Indiana/Knox America/Indiana/Tell_City America/Inuvik America/Knox_IN America/Managua America/Matamoros America/Menominee America/Merida America/Mexico_City America/Monterrey America/North_Dakota/Beulah America/North_Dakota/Center America/North_Dakota/New_Salem America/Ojinaga America/Rainy_River America/Rankin_Inlet America/Regina America/Resolute America/Swift_Current America/Tegucigalpa America/Winnipeg America/Yellowknife',
  ],
  [
    ['mst', 'mdt'],
    'America/Boise America/Cambridge_Bay America/Ciudad_Juarez America/Creston America/Dawson America/Dawson_Creek America/Denver America/Edmonton America/Fort_Nelson America/Hermosillo America/Inuvik America/Mazatlan America/Phoenix America/Shiprock America/Vancouver America/Whitehorse America/Yellowknife',
  ],
  [
    ['pst', 'pdt'],
    'America/Ensenada America/Los_Angeles America/Santa_Isabel America/Tijuana America/Vancouver Asia/Manila',
  ],
]

test('[web-client/R2-S17] The table lists exactly the zones of each family', () => {
  const expected = Object.fromEntries(
    FAMILIES.flatMap(([abbreviations, zones]) =>
      abbreviations.map((name) => [name, zones.split(' ').sort()]),
    ),
  )
  const table = Object.fromEntries(
    [...zonesByAbbreviation].map(([name, zones]) => [name, [...zones].sort()]),
  )
  expect(table).toEqual(expected)
})

test('[web-client/R2-S17] Intl accepts every id of the table and no list repeats one', () => {
  for (const [, zones] of zoneFamilies) {
    expect(new Set(zones).size).toBe(zones.length)
    for (const id of zones) {
      expect(
        () => new Intl.DateTimeFormat('en', { timeZone: id }),
        id,
      ).not.toThrow()
    }
  }
})
