import type { Item } from '../api/items'
import { entryFor, typeNames, type AnyItemTypeEntry } from '../items/registry'
import { firstLine, payloadText } from '../items/text'
import { icons } from './icons'

// What a row shows of an item. A type with no entry is "Other": an empty icon slot and the
// first line of a `payload.text` when there is one.
export function rowParts(
  item: Item,
  types: readonly AnyItemTypeEntry[],
  t: (key: string) => string,
) {
  const entry = entryFor(item.type, types)
  return {
    name: t(typeNames(entry).short),
    text: entry
      ? entry.outlineText(item.payload)
      : firstLine(payloadText(item.payload)),
    Icon: entry ? icons[entry.icon] : null,
  }
}

// The name of a row: "{type}, {text}", the type alone for an item with no text.
export function rowName(name: string, text: string) {
  return text ? `${name}, ${text}` : name
}
