import { useState } from 'react'
import type { Item } from '../api/items'
import { hintToSend } from '../items/hintToSend'

export { hintToSend }

// The values of the two settings of an item as their fields hold them: the chosen limit (null
// for "No limit") and the hint's text (empty for no hint).
type Typed = { maxAttempts: number | null; hint: string }
export type SettingsField = keyof Typed

type FieldState<F extends SettingsField> = {
  // The stored value the typed one is compared with.
  base: Item[F]
  typed: Typed[F]
  // A call sent this field and its outcome is not told yet: the field follows no listed
  // item, so a value typed back to the base meanwhile is not overwritten by a row refresh.
  sent?: true
  // A call for this field had an unknown outcome: the field is unsaved whatever it holds,
  // until an item listed later says what is stored. `seen` is the item listed at the moment
  // of the failure, set by the first render after it.
  unknown?: { seen?: Item }
}

type SettingsState = {
  itemId: string
  maxAttempts: FieldState<'maxAttempts'>
  hint: FieldState<'hint'>
}

// The settings of the open item. Each function belongs to the item it was made for: a late
// call made for another item changes nothing.
export type ItemSettings = {
  itemId: string
  maxAttempts: number | null
  hint: string
  base: { maxAttempts: number | null; hint: string | null }
  changed: Record<SettingsField, boolean>
  unsaved: boolean
  setMaxAttempts: (maxAttempts: number | null) => void
  setHint: (hint: string) => void
  // The press sends these fields: until each is settled, released or marked unknown it
  // follows no listed item.
  markSent: (fields: SettingsField[]) => void
  // Nothing more will be said about what `field` sent (the call was refused or not made):
  // it follows the listed item again if it is unchanged.
  release: (field: SettingsField) => void
  // `item` (an answer, or the item of a list read) says what is stored after a call that
  // sent the value `pressed`, the field's typed value at the press. The stored value becomes
  // the base. It also becomes the typed value if it is the value sent and nothing was typed
  // since the press.
  settle: <F extends SettingsField>(
    field: F,
    item: Item,
    pressed: Typed[F],
  ) => void
  // The call for `field` failed and the list could not be read either.
  markUnknown: (field: SettingsField) => void
  // The typed values are thrown away: the fields show the listed item.
  drop: () => void
}

// The hint as it is compared: a textarea gives every line break as LF.
function comparable(hint: string | null): string | null {
  return hintToSend(hint ?? '')?.replace(/\r\n?/g, '\n') ?? null
}

function fieldChanged(state: SettingsState, field: SettingsField): boolean {
  if (state[field].unknown) return true
  return field === 'hint'
    ? comparable(state.hint.typed) !== comparable(state.hint.base)
    : state.maxAttempts.typed !== state.maxAttempts.base
}

// Whether `item` holds what the call for `field` sent, `pressed` being the field's typed value
// at the press.
export function holdsSent<F extends SettingsField>(
  field: F,
  item: Item,
  pressed: Typed[F],
): boolean {
  if (field === 'maxAttempts') return item.maxAttempts === pressed
  const sent = hintToSend(pressed as string)
  return comparable(item.hint) === comparable(sent)
}

function typedOf<F extends SettingsField>(field: F, stored: Item[F]): Typed[F] {
  return (field === 'hint' ? (stored ?? '') : stored) as Typed[F]
}

function fromItem(item: Item): SettingsState {
  return {
    itemId: item.id,
    maxAttempts: { base: item.maxAttempts, typed: item.maxAttempts },
    hint: { base: item.hint, typed: item.hint ?? '' },
  }
}

// One field against the item as listed now. An unchanged field follows a listed value that
// differs from its base (so blanks typed into an empty textarea stay); a changed one keeps
// its value and base. An unknown field takes the first later listed value as its base and
// keeps what is typed.
function resolveField<F extends SettingsField>(
  state: SettingsState,
  field: F,
  item: Item,
): FieldState<F> {
  const current = state[field] as FieldState<F>
  if (current.sent) return current
  if (current.unknown) {
    const { seen } = current.unknown
    if (seen === item) return current
    return seen
      ? { base: item[field], typed: current.typed }
      : { ...current, unknown: { seen: item } }
  }
  if (fieldChanged(state, field) || current.base === item[field]) return current
  return { base: item[field], typed: typedOf(field, item[field]) }
}

// The limit of an item whose saved payload takes none: the listed one, with no mark of a call.
function listedLimit(
  current: FieldState<'maxAttempts'>,
  item: Item,
): FieldState<'maxAttempts'> {
  const { maxAttempts } = item
  return current.base === maxAttempts &&
    current.typed === maxAttempts &&
    !current.sent &&
    !current.unknown
    ? current
    : { base: maxAttempts, typed: maxAttempts }
}

// The same object when nothing changes.
function resolve(
  state: SettingsState | undefined,
  item: Item,
  stored: boolean,
): SettingsState {
  if (!state) return fromItem(item)
  const maxAttempts = stored
    ? listedLimit(state.maxAttempts, item)
    : resolveField(state, 'maxAttempts', item)
  const hint = resolveField(state, 'hint', item)
  return maxAttempts === state.maxAttempts && hint === state.hint
    ? state
    : { itemId: state.itemId, maxAttempts, hint }
}

// Keeps what is typed in "Number of attempts" and "Hint for students" of the selected item,
// apart from its draft (web-content-items R25, R33). `selectedId` and `item` are as
// `useItemDraft` takes them: with the item not listed (a part reloading) there is nothing to
// show and the typed values stay; another selection drops them.
//
// An item may take no limit (web-item-test R7). While `hidden` (its draft or its saved payload
// takes none) the limit is not unsaved, so it is not sent. While `stored` (the saved one takes
// none) the limit also follows the listed item, so nothing typed before returns.
export function useItemSettings(
  selectedId: string | undefined,
  item: Item | undefined,
  { hidden = false, stored: storedTakesNone = false } = {},
): ItemSettings | undefined {
  const [stored, setStored] = useState<SettingsState>()
  const listed = item && item.id === selectedId ? item : undefined
  const mine = stored && stored.itemId === selectedId ? stored : undefined
  const current = listed ? resolve(mine, listed, storedTakesNone) : mine
  // Adjusted while rendering, so the stored state is always the one shown and the functions
  // below apply to it as it is.
  if (current !== stored) setStored(current)
  if (!listed || !current) return undefined

  const { itemId } = current
  function update(change: (state: SettingsState) => SettingsState) {
    setStored((previous) =>
      previous && previous.itemId === itemId ? change(previous) : previous,
    )
  }
  const changed = {
    maxAttempts: !hidden && fieldChanged(current, 'maxAttempts'),
    hint: fieldChanged(current, 'hint'),
  }
  return {
    itemId,
    maxAttempts: current.maxAttempts.typed,
    hint: current.hint.typed,
    base: { maxAttempts: current.maxAttempts.base, hint: current.hint.base },
    changed,
    unsaved: changed.maxAttempts || changed.hint,
    setMaxAttempts: (typed) =>
      update((state) => ({
        ...state,
        maxAttempts: { ...state.maxAttempts, typed },
      })),
    setHint: (typed) =>
      update((state) => ({ ...state, hint: { ...state.hint, typed } })),
    markSent: (fields) =>
      update((state) => {
        let next = state
        for (const field of fields) {
          next = { ...next, [field]: { ...next[field], sent: true } }
        }
        return next
      }),
    release: (field) =>
      update((state) =>
        state[field].sent
          ? { ...state, [field]: { ...state[field], sent: undefined } }
          : state,
      ),
    settle: (field, from, pressed) =>
      update((state) => {
        const value = from[field]
        const typed = state[field].typed
        return {
          ...state,
          [field]: {
            base: value,
            typed:
              holdsSent(field, from, pressed) && typed === pressed
                ? typedOf(field, value)
                : typed,
          },
        }
      }),
    markUnknown: (field) =>
      update((state) => ({
        ...state,
        [field]: { ...state[field], sent: undefined, unknown: {} },
      })),
    drop: () =>
      setStored((previous) =>
        previous?.itemId === itemId ? undefined : previous,
      ),
  }
}
