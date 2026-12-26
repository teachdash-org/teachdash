import { useLayoutEffect, useRef, useState } from 'react'
import type { Item } from '../api/items'

// The saved state of the open item: what the next Save is based on.
export type SavedItem = {
  title: string | null
  payload: unknown
  version: number
}

type DraftState = {
  itemId: string
  base: SavedItem
  // The Title field's text (empty for no title) and the payload being edited.
  draft: { title: string; payload: unknown }
  // The id `adopt` replaced, until a Save answer or a rebase builds a new state.
  adoptedFrom?: string
}

// The draft of the open item and what changes it (design.md decision 2). Each setter belongs
// to the item it was made for: a late call made for another item changes nothing. Two calls
// still apply before the screen has updated for a Save answer: a setter made for `new` also
// writes into the item adopted from `new`, and a saved item's setter changes the answered
// draft, not the older listed item.
export type ItemDraft = {
  itemId: string
  base: SavedItem
  title: string
  payload: unknown
  unsaved: boolean
  setTitle: (title: string) => void
  setPayload: (payload: unknown) => void
  // The draft becomes the saved state again (a confirmed Discard, "Load saved version").
  discard: () => void
  // A Save of this item answered 200 with `answer` for the request that sent `sent`: `base`
  // becomes the answered item; the draft becomes the answered values (the title as the
  // backend normalised it) when it still equals what was sent, else it stays, still unsaved
  // (typed while the Save ran, R8-S6).
  saved: (answer: Item, sent: SentDraft) => void
  // A Save of this item answered 409 and the part's list holds it as `listed`: `base` becomes
  // the listed item, so the next Save carries its version, and the draft stays as it is (the
  // typed title and payload, also when they equal the old base), design.md decision 5.
  rebase: (listed: Item) => void
  // The first Save of a local draft answered 201 with `created`: the draft is re-keyed from its
  // synthetic id to the created item's, with `created` as `base`; the values typed while the
  // request ran stay as unsaved changes, else the draft is the answered values (R16-S12). The
  // caller selects the created item in the same update.
  adopt: (created: Item, sent: SentDraft) => void
}

// The title and payload a Save sent.
export type SentDraft = { title: string | null; payload: unknown }

// An empty Title field is no title; the text is not trimmed (the backend normalises it).
export function normaliseTitle(title: string): string | null {
  return title === '' ? null : title
}

// Two JSON values are equal when they have the same shape and values, whatever the order of
// the keys of an object.
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    a === null ||
    b === null
  ) {
    return false
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, index) => jsonEqual(value, b[index]))
    )
  }
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Object.keys(left)
  return (
    keys.length === Object.keys(right).length &&
    keys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(right, key) &&
        jsonEqual(left[key], right[key]),
    )
  )
}

function isUnsaved(state: DraftState): boolean {
  return (
    normaliseTitle(state.draft.title) !== state.base.title ||
    !jsonEqual(state.draft.payload, state.base.payload)
  )
}

// The payload of an item as the draft takes it (`normalisePayload` of its type).
export type PayloadReader = (item: Item) => unknown

const asListed: PayloadReader = (item) => item.payload

function savedOf(item: Item, read: PayloadReader): SavedItem {
  return { title: item.title, payload: read(item), version: item.version }
}

function fromItem(item: Item, read: PayloadReader): DraftState {
  return {
    itemId: item.id,
    base: savedOf(item, read),
    draft: { title: item.title ?? '', payload: read(item) },
  }
}

// The draft for the item as listed now. Another item starts from its listed state (choosing
// another item drops the draft). A list reload never resets a draft with unsaved changes: it
// keeps its `base`, so the next Save carries the version the typed text was based on, while
// the head and the row show the listed item. A draft with no unsaved changes follows the
// listed item (title, payload and version).
function resolve(
  state: DraftState | undefined,
  item: Item | undefined,
  read: PayloadReader,
): DraftState | undefined {
  if (!item) return undefined
  if (!state || state.itemId !== item.id) return fromItem(item, read)
  if (isUnsaved(state)) return state
  const { base } = state
  return base.version === item.version &&
    base.title === item.title &&
    jsonEqual(base.payload, read(item))
    ? state
    : fromItem(item, read)
}

// Keeps the draft of the selected item, keyed by its id: `base` (the saved title, payload and
// version) and `draft` (the Title field's text and the payload). Unsaved means the
// normalised title differs from the saved one, or the payloads differ as JSON. `selectedId`
// is the selection (`?item`) and `item` the selected item as listed, undefined while it is not
// resolved (a part reloading): the draft stays then, and it is dropped only when the selection
// changes. `read` is applied wherever an item's payload enters the state.
export function useItemDraft(
  selectedId: string | undefined,
  item: Item | undefined,
  read: PayloadReader = asListed,
): ItemDraft | undefined {
  const [stored, setStored] = useState<DraftState>()
  // Another selection drops the draft (adjusted while rendering, so no frame shows it).
  if (stored && stored.itemId !== selectedId) {
    setStored(undefined)
  }
  const listed = item && item.id === selectedId ? item : undefined
  // The listed item as last rendered: a setter called later resolves against it.
  const latestItem = useRef(listed)
  useLayoutEffect(() => {
    latestItem.current = listed
  })
  const current = resolve(
    stored && stored.itemId === selectedId ? stored : undefined,
    listed,
    read,
  )
  if (!current) return undefined

  const { itemId } = current
  // Changes the draft of `itemId` only, starting from its state as resolved now.
  function update(change: (state: DraftState) => DraftState) {
    setStored((previous) => {
      // Made before `adopt` or `saved` rendered: `previous` is newer than the listed item.
      if (previous?.adoptedFrom === itemId) return change(previous)
      const listed = latestItem.current
      const state =
        previous &&
        previous.itemId === listed?.id &&
        listed.version < previous.base.version
          ? previous
          : resolve(previous, listed, read)
      return state && state.itemId === itemId ? change(state) : previous
    })
  }
  return {
    itemId,
    base: current.base,
    title: current.draft.title,
    payload: current.draft.payload,
    unsaved: isUnsaved(current),
    setTitle: (title) =>
      update((state) => ({ ...state, draft: { ...state.draft, title } })),
    setPayload: (payload) =>
      update((state) => ({ ...state, draft: { ...state.draft, payload } })),
    discard: () =>
      update((state) => ({
        ...state,
        draft: { title: state.base.title ?? '', payload: state.base.payload },
      })),
    saved: (answer, sent) =>
      update((state) => {
        const unchanged =
          normaliseTitle(state.draft.title) === sent.title &&
          jsonEqual(state.draft.payload, sent.payload)
        return {
          itemId: state.itemId,
          base: savedOf(answer, read),
          draft: unchanged
            ? { title: answer.title ?? '', payload: read(answer) }
            : state.draft,
        }
      }),
    // Not through `resolve`: a draft with no unsaved changes would follow a newer listed item
    // there, and the text the Save sent would go. With nothing stored yet the draft is the one
    // this object was made from.
    rebase: (listed) =>
      setStored((previous) => {
        if (listed.id !== itemId) return previous
        const state =
          previous === undefined
            ? current
            : previous.itemId === itemId
              ? previous
              : undefined
        if (state === undefined) return previous
        return {
          itemId,
          base: savedOf(listed, read),
          draft: state.draft,
        }
      }),
    adopt: (created, sent) =>
      setStored((previous) => {
        const state =
          previous === undefined
            ? current
            : previous.itemId === itemId
              ? previous
              : undefined
        if (state === undefined) return previous
        const unchanged =
          normaliseTitle(state.draft.title) === sent.title &&
          jsonEqual(state.draft.payload, sent.payload)
        return {
          itemId: created.id,
          adoptedFrom: itemId,
          base: savedOf(created, read),
          draft: unchanged
            ? { title: created.title ?? '', payload: read(created) }
            : state.draft,
        }
      }),
  }
}
