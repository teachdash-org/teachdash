import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { expect, test } from 'vitest'
import type { Item } from '../api/items'
import { useItemDraft } from './useItemDraft'
import { hintToSend, useItemSettings } from './useItemSettings'

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'i1',
    type: 'gap-fill',
    title: null,
    payload: { text: 'Hello' },
    position: 1,
    version: 3,
    teacherOnly: false,
    createdAt: '',
    updatedAt: '',
    hint: null,
    maxAttempts: null,
    ...overrides,
  }
}

// The selection and the row are state beside the hooks, so a test can change the row and
// call a function of the settings in one update, as the page does.
function setup(initial: Item = item()) {
  const { result } = renderHook(() => {
    const [selected, select] = useState(initial.id)
    const [row, setRow] = useState<Item | undefined>(initial)
    const listed = row?.id === selected ? row : undefined
    return {
      settings: useItemSettings(selected, listed),
      draft: useItemDraft(selected, listed),
      select,
      setRow,
    }
  })
  return {
    result,
    now: () => result.current.settings!,
    list: (next: Item | undefined) => act(() => result.current.setRow(next)),
  }
}

test('[web-content-items/R25-S5] The settings start from the listed item with nothing changed', () => {
  const { now } = setup(item({ maxAttempts: 10, hint: 'Look' }))
  expect(now()).toMatchObject({
    itemId: 'i1',
    maxAttempts: 10,
    hint: 'Look',
    base: { maxAttempts: 10, hint: 'Look' },
    changed: { maxAttempts: false, hint: false },
    unsaved: false,
  })
})

test('[web-content-items/R33-S17] Unchanged fields follow a new list', () => {
  const { now, list } = setup(item({ maxAttempts: 2, hint: 'Look' }))
  list(item({ maxAttempts: 4, hint: 'Listen' }))
  expect(now()).toMatchObject({
    maxAttempts: 4,
    hint: 'Listen',
    base: { maxAttempts: 4, hint: 'Listen' },
    unsaved: false,
  })
  list(item())
  expect(now()).toMatchObject({ maxAttempts: null, hint: '', unsaved: false })
})

test('[web-content-items/R33-S17] A typed field keeps its value and base over a new list', () => {
  const { now, list } = setup()
  act(() => now().setHint('Mine'))
  list(item({ maxAttempts: 4, hint: 'Theirs' }))
  expect(now()).toMatchObject({
    maxAttempts: 4,
    hint: 'Mine',
    base: { maxAttempts: 4, hint: null },
    changed: { maxAttempts: false, hint: true },
    unsaved: true,
  })
  act(() => now().setMaxAttempts(1))
  list(item({ maxAttempts: 7 }))
  expect(now()).toMatchObject({
    maxAttempts: 1,
    base: { maxAttempts: 4 },
    changed: { maxAttempts: true },
  })
})

test('[web-content-items/R25-S13] Blanks typed into an empty textarea stay while the stored hint is the same', () => {
  const { now, list } = setup()
  act(() => now().setHint('  \n\u00a0'))
  list(item({ title: 'Renamed' }))
  expect(now()).toMatchObject({ hint: '  \n\u00a0', unsaved: false })
  act(() => now().setHint('  \n\u00a0a'))
  expect(now()).toMatchObject({ hint: '  \n\u00a0a', unsaved: true })
})

test.each([
  ['a blank text and no hint', null, ' \t\n\u00a0\u0085\u3000', false],
  ['an emptied hint', 'Look', '', true],
  ['a blank text over a hint', 'Look', ' \u00a0 ', true],
  ['CRLF and LF', 'one\r\ntwo', 'one\ntwo', false],
  ['CR and LF', 'one\rtwo', 'one\ntwo', false],
  ['a zero width space', null, '\u200b', true],
  ['a byte order mark', null, '\ufeff', true],
  ['a file separator, blank to Java only', null, '\u001c', true],
  ['a space added', 'Look', 'Look ', true],
])(
  '[web-content-items/R25-S6] The hint comparison of %s',
  (_name, stored, typed, changed) => {
    const { now } = setup(item({ hint: stored }))
    act(() => now().setHint(typed))
    expect(now().changed.hint).toBe(changed)
  },
)

test('[web-content-items/R25-S13] A blank text asks for no hint and another is sent as typed', () => {
  expect(hintToSend('')).toBeNull()
  expect(hintToSend(' \r\n\u00a0')).toBeNull()
  expect(hintToSend('  Look \r\n ')).toBe('  Look \r\n ')
  expect(hintToSend('\u200b')).toBe('\u200b')
})

test('[web-content-items/R25-S12] Values typed back are not changed', () => {
  const { now } = setup(item({ maxAttempts: 3, hint: 'Look' }))
  act(() => now().setHint('Look!'))
  act(() => now().setMaxAttempts(5))
  expect(now().changed).toEqual({ maxAttempts: true, hint: true })
  act(() => now().setHint('Look'))
  act(() => now().setMaxAttempts(3))
  expect(now().unsaved).toBe(false)
})

test('[web-content-items/R25-S11] Both fields settled in one update take the answered values', () => {
  const { result, now } = setup()
  act(() => now().setMaxAttempts(3))
  act(() => now().setHint('Look'))
  const settings = now()
  const answer = item({ maxAttempts: 3, hint: 'Look' })
  act(() => {
    result.current.setRow(answer)
    settings.settle('maxAttempts', answer, 3)
    settings.settle('hint', answer, 'Look')
  })
  expect(now()).toMatchObject({
    maxAttempts: 3,
    hint: 'Look',
    base: { maxAttempts: 3, hint: 'Look' },
    unsaved: false,
  })
})

test('[web-content-items/R25-S20] Values changed while the save ran stay unsaved', () => {
  const { result, now } = setup()
  act(() => now().setMaxAttempts(3))
  act(() => now().setHint('Look'))
  act(() => now().setMaxAttempts(5))
  act(() => now().setHint('Look!'))
  const settings = now()
  const answer = item({ maxAttempts: 3, hint: 'Look' })
  act(() => {
    result.current.setRow(answer)
    settings.settle('maxAttempts', answer, 3)
    settings.settle('hint', answer, 'Look')
  })
  expect(now()).toMatchObject({
    maxAttempts: 5,
    hint: 'Look!',
    base: { maxAttempts: 3, hint: 'Look' },
    changed: { maxAttempts: true, hint: true },
  })
})

test('[web-content-items/R25-S20] A field typed back to its base while the save ran is not overwritten', () => {
  const { result, now } = setup(item({ maxAttempts: 2, hint: 'Old' }))
  act(() => now().setMaxAttempts(3))
  act(() => now().setHint('New'))
  act(() => now().setMaxAttempts(2))
  act(() => now().setHint('Old'))
  const settings = now()
  const answer = item({ maxAttempts: 3, hint: 'New' })
  act(() => {
    result.current.setRow(answer)
    settings.settle('maxAttempts', answer, 3)
    settings.settle('hint', answer, 'New')
  })
  expect(now()).toMatchObject({
    maxAttempts: 2,
    hint: 'Old',
    base: { maxAttempts: 3, hint: 'New' },
    unsaved: true,
  })
})

test.each([
  ['emptied', ''],
  ['replaced by blanks', ' \n\u00a0'],
])(
  '[web-content-items/R25-S13] A removed hint that was %s leaves an empty textarea',
  (_name, pressed) => {
    const { result, now } = setup(item({ hint: 'Look' }))
    act(() => now().setHint(pressed))
    const settings = now()
    const answer = item()
    act(() => {
      result.current.setRow(answer)
      settings.settle('hint', answer, pressed)
    })
    expect(now()).toMatchObject({
      hint: '',
      base: { hint: null },
      unsaved: false,
    })
  },
)

test('[web-content-items/R25-S20] Blanks typed while a removal is saved stay', () => {
  const { result, now } = setup(item({ hint: 'Look' }))
  act(() => now().setHint(''))
  act(() => now().setHint('  '))
  const settings = now()
  const answer = item()
  act(() => {
    result.current.setRow(answer)
    settings.settle('hint', answer, '')
  })
  expect(now()).toMatchObject({ hint: '  ', base: { hint: null } })
})

test('[web-content-items/R25-S28] A list holding another value becomes the base and the typed value stays', () => {
  const { result, now } = setup(item({ maxAttempts: 3, hint: 'Look' }))
  act(() => now().setMaxAttempts(5))
  act(() => now().setHint(''))
  const settings = now()
  const listed = item({ maxAttempts: 7, hint: 'Theirs' })
  act(() => {
    result.current.setRow(listed)
    settings.settle('maxAttempts', listed, 5)
    settings.settle('hint', listed, '')
  })
  expect(now()).toMatchObject({
    maxAttempts: 5,
    hint: '',
    base: { maxAttempts: 7, hint: 'Theirs' },
    unsaved: true,
  })
  act(() => now().setMaxAttempts(7))
  act(() => now().setHint('Theirs'))
  expect(now().unsaved).toBe(false)
})

test('[web-content-items/R25-S29] An unknown field counts as changed until an item is listed later', () => {
  const stored = item({ maxAttempts: 3 })
  const { now, list } = setup(stored)
  act(() => now().setMaxAttempts(5))
  act(() => now().markUnknown('maxAttempts'))
  act(() => now().setMaxAttempts(3))
  expect(now().changed).toEqual({ maxAttempts: true, hint: false })
  // The same listed object says nothing new.
  list(stored)
  expect(now().unsaved).toBe(true)
  list(item({ maxAttempts: 3 }))
  expect(now()).toMatchObject({
    maxAttempts: 3,
    base: { maxAttempts: 3 },
    unsaved: false,
  })
})

test('[web-content-items/R25-S29] The item listed after an unknown outcome keeps the typed value', () => {
  const { now, list } = setup(item({ maxAttempts: 3, hint: 'Look' }))
  act(() => now().markUnknown('maxAttempts'))
  act(() => now().markUnknown('hint'))
  list(item({ maxAttempts: 8, hint: 'Theirs' }))
  expect(now()).toMatchObject({
    maxAttempts: 3,
    hint: 'Look',
    base: { maxAttempts: 8, hint: 'Theirs' },
    changed: { maxAttempts: true, hint: true },
  })
  // The mark is gone, not derived again: the field now counts by its value alone.
  act(() => now().setMaxAttempts(8))
  act(() => now().setHint('Theirs'))
  expect(now().unsaved).toBe(false)
})

test('[web-content-items/R25-S29] A row replaced in the update that marks the field does not clear the mark', () => {
  const { result, now, list } = setup(item({ maxAttempts: 3 }))
  const settings = now()
  act(() => {
    result.current.setRow(item({ maxAttempts: 3, hint: 'Saved' }))
    settings.markUnknown('maxAttempts')
  })
  expect(now().changed.maxAttempts).toBe(true)
  list(item({ maxAttempts: 3, hint: 'Saved' }))
  expect(now().unsaved).toBe(false)
})

test('[web-content-items/R33-S17] An item that is not listed for a while keeps the typed values', () => {
  const { result, now, list } = setup()
  act(() => now().setHint('Mine'))
  list(undefined)
  expect(result.current.settings).toBeUndefined()
  list(item({ maxAttempts: 2 }))
  expect(now()).toMatchObject({ hint: 'Mine', maxAttempts: 2 })
})

test('[web-content-items/R33-S16] Another item drops the typed values and a late call changes nothing', () => {
  const { result, now, list } = setup()
  act(() => now().setHint('Mine'))
  const left = now()
  act(() => {
    result.current.select('i2')
    result.current.setRow(item({ id: 'i2', hint: 'Other' }))
  })
  act(() => now().setHint('Typed in the other'))
  act(() => {
    left.setHint('Late')
    left.setMaxAttempts(9)
    left.settle('hint', item({ hint: 'Late' }), 'Mine')
    left.markUnknown('maxAttempts')
    left.drop()
  })
  expect(now()).toMatchObject({
    itemId: 'i2',
    hint: 'Typed in the other',
    maxAttempts: null,
    changed: { maxAttempts: false, hint: true },
  })
  act(() => result.current.select('i1'))
  list(item())
  expect(now()).toMatchObject({ itemId: 'i1', hint: '', unsaved: false })
})

test('[web-content-items/R33-S6] "Discard" of the item draft leaves the settings alone', () => {
  const { result, now } = setup(item({ title: 'Greetings' }))
  act(() => result.current.draft!.setTitle('Hi'))
  act(() => now().setHint('Mine'))
  act(() => result.current.draft!.discard())
  expect(result.current.draft).toMatchObject({
    title: 'Greetings',
    unsaved: false,
  })
  expect(now()).toMatchObject({ hint: 'Mine', unsaved: true })
})

test('[web-content-items/R33-S2] Dropping the settings shows the listed values and leaves the item draft', () => {
  const { result, now } = setup(item({ maxAttempts: 2, hint: 'Look' }))
  act(() => result.current.draft!.setTitle('Hi'))
  act(() => now().setHint('Mine'))
  act(() => now().setMaxAttempts(5))
  act(() => now().markUnknown('hint'))
  act(() => now().drop())
  expect(now()).toMatchObject({ hint: 'Look', maxAttempts: 2, unsaved: false })
  expect(result.current.draft).toMatchObject({ title: 'Hi', unsaved: true })
})

test('[web-content-items/R33-S16] A selection with no listed item drops the typed values', () => {
  const { result, now, list } = setup()
  act(() => now().setHint('Mine'))
  act(() => result.current.select('i2'))
  expect(result.current.settings).toBeUndefined()
  act(() => result.current.select('i1'))
  list(item())
  expect(now()).toMatchObject({ itemId: 'i1', hint: '', unsaved: false })
})

test('[web-content-items/R25-S20] A sent field typed back before its outcome is known keeps what is typed', () => {
  const { result, now, list } = setup()
  act(() => now().setMaxAttempts(3))
  act(() => now().setHint('Look'))
  act(() => now().markSent(['maxAttempts', 'hint']))
  // The limit's call failed, its outcome not yet known; "No limit" is chosen again.
  act(() => now().setMaxAttempts(null))
  // The hint's answer already holds the limit the backend stored.
  const answer = item({ maxAttempts: 3, hint: 'Look' })
  act(() => {
    result.current.setRow(answer)
    now().settle('hint', answer, 'Look')
  })
  expect(now()).toMatchObject({
    maxAttempts: null,
    base: { maxAttempts: null },
  })
  // The list read says what is stored.
  list(item({ maxAttempts: 3, hint: 'Look' }))
  act(() => now().settle('maxAttempts', item({ maxAttempts: 3 }), 3))
  expect(now()).toMatchObject({
    maxAttempts: null,
    base: { maxAttempts: 3 },
    changed: { maxAttempts: true, hint: false },
  })
})

test('[web-content-items/R33-S17] A released field follows the listed item again', () => {
  const { now, list } = setup()
  act(() => now().markSent(['maxAttempts']))
  list(item({ maxAttempts: 4 }))
  expect(now()).toMatchObject({
    maxAttempts: null,
    base: { maxAttempts: null },
  })
  act(() => now().release('maxAttempts'))
  expect(now()).toMatchObject({ maxAttempts: 4, unsaved: false })
})
