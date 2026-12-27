// What a time zone id is shown as, ordered by and found by (web-client R2). The stored and
// sent value stays the id; the name comes from `Intl`, not from the translation resources.

import { zonesByAbbreviation } from './zoneAbbreviations'

export type Zone = {
  id: string
  // The `longGeneric` name `Intl` gives, which can be only an offset ("GMT-03:00").
  name?: string
  // The current offset, such as "UTC+05:30". Without it the zone is shown as its raw id.
  offset?: string
}

// Names by UI language and id, and offset formatters by id: building them for the whole
// list takes tens to hundreds of milliseconds, so they live as long as the page. The offset
// itself is read on every call, so a long-lived tab follows a change of daylight saving.
const names = new Map<string, Map<string, string | undefined>>()
const offsetFormats = new Map<string, Intl.DateTimeFormat | undefined>()

function zoneNamePart(
  format: Intl.DateTimeFormat,
  at: Date,
): string | undefined {
  return format.formatToParts(at).find((part) => part.type === 'timeZoneName')
    ?.value
}

function zoneName(id: string, lang: string, at: Date): string | undefined {
  let byId = names.get(lang)
  if (!byId) {
    byId = new Map()
    names.set(lang, byId)
  }
  if (!byId.has(id)) {
    let name: string | undefined
    try {
      name = zoneNamePart(
        new Intl.DateTimeFormat(lang, {
          timeZone: id,
          timeZoneName: 'longGeneric',
        }),
        at,
      )
    } catch {
      // An id `Intl` does not know, or no `longGeneric` support.
    }
    byId.set(id, name)
  }
  return byId.get(id)
}

// `en-US` gives the same "GMT+05:30" form in every engine.
function zoneOffset(id: string, at: Date): string | undefined {
  if (!offsetFormats.has(id)) {
    let format: Intl.DateTimeFormat | undefined
    try {
      format = new Intl.DateTimeFormat('en-US', {
        timeZone: id,
        timeZoneName: 'longOffset',
      })
    } catch {
      // An id `Intl` does not know, or no `longOffset` support.
    }
    offsetFormats.set(id, format)
  }
  const format = offsetFormats.get(id)
  const value = format && zoneNamePart(format, at)
  if (!value) {
    return undefined
  }
  return value === 'GMT' ? 'UTC+00:00' : value.replace('GMT', 'UTC')
}

export function zoneOf(id: string, lang: string, at = new Date()): Zone {
  const name = zoneName(id, lang, at)
  const offset = name === undefined ? undefined : zoneOffset(id, at)
  return offset === undefined ? { id } : { id, name, offset }
}

// The name to show: none when it only repeats the offset.
function shownName({ name }: Zone): string | undefined {
  return name && !/^(GMT|UTC)($|[+\-−])/.test(name) ? name : undefined
}

export function zoneLabel(zone: Zone): string {
  if (!zone.offset) {
    return zone.id
  }
  const name = shownName(zone)
  return name
    ? `${name} (${zone.offset}), ${zone.id}`
    : `${zone.offset}, ${zone.id}`
}

export function zoneHint({ id, offset }: Zone): string {
  return offset ? `${offset}, ${id}` : id
}

// A table row's lines: "name (offset)" (the offset alone when there is no name to show) and
// the id, or the raw id alone.
export function zoneLines(zone: Zone): [string] | [string, string] {
  if (!zone.offset) {
    return [zone.id]
  }
  const name = shownName(zone)
  return [name ? `${name} (${zone.offset})` : zone.offset, zone.id]
}

function offsetMinutes({ offset }: Zone): number {
  const parts = /^UTC([+-])(\d\d):(\d\d)/.exec(offset ?? '')
  if (!parts) {
    return Number.POSITIVE_INFINITY
  }
  const minutes = Number(parts[2]) * 60 + Number(parts[3])
  return parts[1] === '-' ? -minutes : minutes
}

// By current offset, then by name in the UI language, then by id; zones without an offset
// come last.
export function orderedZones(
  ids: string[],
  lang: string,
  at = new Date(),
): Zone[] {
  const collator = new Intl.Collator(lang)
  return ids
    .map((id) => {
      const zone = zoneOf(id, lang, at)
      return { zone, minutes: offsetMinutes(zone) }
    })
    .sort(
      (a, b) =>
        (a.minutes === b.minutes ? 0 : a.minutes < b.minutes ? -1 : 1) ||
        collator.compare(a.zone.name ?? '', b.zone.name ?? '') ||
        (a.zone.id < b.zone.id ? -1 : a.zone.id > b.zone.id ? 1 : 0),
    )
    .map(({ zone }) => zone)
}

// The offset as people write it: "utc+03:00", "utc+3", "gmt+03:00" and "gmt+3".
function offsetForms(offset: string): string[] {
  const long = offset.slice(3)
  const short = long.replace(/^([+-])0/, '$1').replace(/:00$/, '')
  return [long, short].flatMap((form) => [`utc${form}`, `gmt${form}`])
}

// A test of one zone against a search text: a case-insensitive substring of the name, of the
// id (`_` read as a space) or of the offset, or, for a text that is a whole abbreviation such
// as "CET", one of that abbreviation's zones. A text of spaces only matches every zone.
export function zoneMatcher(query: string, lang: string) {
  const fold = (text: string) => text.toLocaleLowerCase(lang)
  const wanted = fold(query.trim()).replaceAll('_', ' ')
  const abbreviated = zonesByAbbreviation.get(wanted)
  return (zone: Zone): boolean => {
    if (wanted === '' || abbreviated?.has(zone.id)) {
      return true
    }
    const name = shownName(zone)
    return [
      ...(name ? [name] : []),
      zone.id.replaceAll('_', ' '),
      ...(zone.offset ? offsetForms(zone.offset) : []),
    ].some((text) => fold(text).includes(wanted))
  }
}
