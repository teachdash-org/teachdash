import { act, renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { Item } from '../api/items'
import { jsonEqual, normaliseTitle, useItemDraft } from './useItemDraft'

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'i1',
    type: 'theory',
    title: 'Greetings',
    payload: { text: 'Hello' },
    position: 1,
    version: 3,
    teacherOnly: false,
    hint: null,
    maxAttempts: null,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  }
}

function setup(initial: { id: string | undefined; listed: Item | undefined }) {
  return renderHook(
    ({ id, listed }: { id: string | undefined; listed: Item | undefined }) =>
      useItemDraft(id, listed),
    { initialProps: initial },
  )
}

test('A draft starts from the listed item with no unsaved changes', () => {
  const { result } = setup({ id: 'i1', listed: item({ title: null }) })
  expect(result.current).toMatchObject({
    itemId: 'i1',
    base: { title: null, payload: { text: 'Hello' }, version: 3 },
    title: '',
    payload: { text: 'Hello' },
    unsaved: false,
  })
})

test('No selection and an unresolved selection have no draft', () => {
  expect(setup({ id: undefined, listed: undefined }).result.current).toBe(
    undefined,
  )
  expect(setup({ id: 'i1', listed: undefined }).result.current).toBe(undefined)
  // an item that is not the selected one is not drafted
  expect(setup({ id: 'i2', listed: item() }).result.current).toBe(undefined)
})

test('Unsaved compares the normalised title and the payload as JSON', () => {
  const { result } = setup({
    id: 'i1',
    listed: item({ title: null, payload: { a: 1, b: [1, { c: 2 }] } }),
  })
  act(() => result.current!.setTitle('a'))
  expect(result.current!.unsaved).toBe(true)
  act(() => result.current!.setTitle(''))
  expect(result.current!.unsaved).toBe(false)
  // spaces are not trimmed: the backend normalises the title
  act(() => result.current!.setTitle(' '))
  expect(result.current!.unsaved).toBe(true)
  act(() => result.current!.setTitle(''))
  // the same JSON in another key order is no change
  act(() => result.current!.setPayload({ b: [1, { c: 2 }], a: 1 }))
  expect(result.current!.unsaved).toBe(false)
  act(() => result.current!.setPayload({ a: 1, b: [1, { c: 3 }] }))
  expect(result.current!.unsaved).toBe(true)
})

test('A reload keeps an unsaved draft and its base, and a saved draft follows the listed item', () => {
  const { result, rerender } = setup({ id: 'i1', listed: item() })
  act(() => result.current!.setPayload({ text: 'Hello!' }))
  // the item is reloaded with a newer version (another tab saved it meanwhile)
  rerender({
    id: 'i1',
    listed: item({ version: 4, payload: { text: 'Other' } }),
  })
  expect(result.current).toMatchObject({
    base: { version: 3, payload: { text: 'Hello' } },
    payload: { text: 'Hello!' },
    unsaved: true,
  })
  // while the item is unresolved (its part reloading) the draft stays
  rerender({ id: 'i1', listed: undefined })
  expect(result.current).toBe(undefined)
  rerender({ id: 'i1', listed: item({ version: 4 }) })
  expect(result.current!.payload).toEqual({ text: 'Hello!' })
  // with the changes undone the draft follows the listed item and its version
  act(() => result.current!.setPayload({ text: 'Hello' }))
  rerender({ id: 'i1', listed: item({ version: 5, title: 'New' }) })
  expect(result.current).toMatchObject({
    base: { version: 5, title: 'New' },
    title: 'New',
    unsaved: false,
  })
})

test('Another selection drops the draft, and a setter made for another item changes nothing', () => {
  const { result, rerender } = setup({ id: 'i1', listed: item() })
  const forFirst = result.current!
  act(() => forFirst.setPayload({ text: 'Typed' }))
  rerender({ id: 'i2', listed: item({ id: 'i2', title: null }) })
  expect(result.current).toMatchObject({ itemId: 'i2', unsaved: false })
  act(() => forFirst.setPayload({ text: 'Late' }))
  expect(result.current!.payload).toEqual({ text: 'Hello' })
  // back on the first item, its saved state shows
  rerender({ id: 'i1', listed: item() })
  expect(result.current).toMatchObject({
    payload: { text: 'Hello' },
    unsaved: false,
  })
})

test('Discard returns the draft to the saved state', () => {
  const { result } = setup({ id: 'i1', listed: item() })
  act(() => {
    result.current!.setTitle('Hi')
    result.current!.setPayload({ text: 'Hello!' })
  })
  expect(result.current!.unsaved).toBe(true)
  act(() => result.current!.discard())
  expect(result.current).toMatchObject({
    title: 'Greetings',
    payload: { text: 'Hello' },
    unsaved: false,
  })
})

test('A Save answer becomes the base, and the draft too unless it changed after the Save was sent', () => {
  // the draft equals what was sent: it takes the answered values, the normalised title too
  const first = setup({ id: 'i1', listed: item() })
  act(() => first.result.current!.setTitle('  Hi  '))
  const answer = item({ title: 'Hi', version: 4 })
  act(() =>
    first.result.current!.saved(answer, {
      title: '  Hi  ',
      payload: { text: 'Hello' },
    }),
  )
  first.rerender({ id: 'i1', listed: answer })
  expect(first.result.current).toMatchObject({
    base: { title: 'Hi', payload: { text: 'Hello' }, version: 4 },
    title: 'Hi',
    unsaved: false,
  })

  // typed after the Save was sent: the draft stays, unsaved against the answered base
  const second = setup({ id: 'i1', listed: item({ title: null }) })
  act(() => second.result.current!.setPayload({ text: 'Hello!' }))
  const sent = { title: null, payload: second.result.current!.payload }
  act(() => second.result.current!.setPayload({ text: 'Hello!?' }))
  const saved = item({ title: null, payload: { text: 'Hello!' }, version: 4 })
  act(() => second.result.current!.saved(saved, sent))
  second.rerender({ id: 'i1', listed: saved })
  expect(second.result.current).toMatchObject({
    base: { payload: { text: 'Hello!' }, version: 4 },
    payload: { text: 'Hello!?' },
    unsaved: true,
  })

  // a Save with no changes: the base takes the next version
  const third = setup({ id: 'i1', listed: item() })
  const same = item({ version: 4 })
  act(() =>
    third.result.current!.saved(same, {
      title: 'Greetings',
      payload: { text: 'Hello' },
    }),
  )
  third.rerender({ id: 'i1', listed: same })
  expect(third.result.current).toMatchObject({
    base: { version: 4 },
    unsaved: false,
  })

  // an answer for an item no longer selected changes nothing
  const fourth = setup({ id: 'i1', listed: item() })
  const late = fourth.result.current!.saved
  fourth.rerender({ id: 'i2', listed: item({ id: 'i2' }) })
  act(() =>
    late(item({ title: 'Late', version: 9 }), { title: 'Late', payload: {} }),
  )
  expect(fourth.result.current).toMatchObject({
    itemId: 'i2',
    base: { title: 'Greetings', version: 3 },
  })
})

test('A conflict rebases the draft on the listed item and keeps the typed text, also with nothing typed', () => {
  const welcome = item({
    title: 'Welcome',
    payload: { text: 'Hello there' },
    version: 4,
  })
  // typed text: the base becomes the listed item, the draft stays and is unsaved against it
  const typed = setup({ id: 'i1', listed: item() })
  act(() => typed.result.current!.setPayload({ text: 'Hello!' }))
  act(() => typed.result.current!.rebase(welcome))
  typed.rerender({ id: 'i1', listed: welcome })
  expect(typed.result.current).toMatchObject({
    base: { title: 'Welcome', payload: { text: 'Hello there' }, version: 4 },
    title: 'Greetings',
    payload: { text: 'Hello!' },
    unsaved: true,
  })
  // and Discard then returns to the listed item
  act(() => typed.result.current!.discard())
  expect(typed.result.current).toMatchObject({
    title: 'Welcome',
    payload: { text: 'Hello there' },
    unsaved: false,
  })

  // nothing typed (a Save with no changes answered 409): the sent text stays as the draft,
  // also when the listed item arrives before the rebase
  const untouched = setup({ id: 'i1', listed: item() })
  const before = untouched.result.current!
  untouched.rerender({ id: 'i1', listed: welcome })
  act(() => before.rebase(welcome))
  expect(untouched.result.current).toMatchObject({
    base: { version: 4 },
    title: 'Greetings',
    payload: { text: 'Hello' },
    unsaved: true,
  })

  // a rebase made for another item changes nothing
  const other = setup({ id: 'i1', listed: item() })
  act(() => other.result.current!.rebase(item({ id: 'i2', version: 9 })))
  expect(other.result.current!.base.version).toBe(3)
})

// A setter taken before `adopt`, `saved` or `rebase` and called before the screen updates for it
// (R16-S14, R8-S40): the call, the setter and, for `adopt`, the new selection run in one `act`.
const unsavedItem = () =>
  item({ id: 'new', title: null, payload: { text: 'x' }, version: 0 })
const createdItem = (text: string) =>
  item({ id: 'n1', title: null, payload: { text }, version: 1 })

test('[web-content-items/R16-S14] A payload typed between the first Save answer and the render is kept', () => {
  // given a draft with a typed payload that a Save sent
  const { result, rerender } = setup({ id: 'new', listed: unsavedItem() })
  act(() => result.current!.setPayload({ text: 'x!' }))
  const before = result.current!
  const created = createdItem('x!')

  // when the draft is adopted and the old setter is called before the render
  act(() => {
    before.adopt(created, { title: null, payload: { text: 'x!' } })
    before.setPayload({ text: 'x!?' })
    rerender({ id: 'n1', listed: created })
  })

  // then the typed payload is on the created item, unsaved
  expect(result.current).toMatchObject({
    itemId: 'n1',
    base: { version: 1 },
    title: '',
    payload: { text: 'x!?' },
    unsaved: true,
  })
})

test('[web-content-items/R16-S14] A title typed between the answer and the render keeps the payload typed while the Save ran', () => {
  // given a payload sent by a Save and changed while it ran
  const { result, rerender } = setup({ id: 'new', listed: unsavedItem() })
  const sent = { title: null, payload: { text: 'x' } }
  act(() => result.current!.setPayload({ text: 'x!' }))
  const before = result.current!
  const created = createdItem('x')

  // when
  act(() => {
    before.adopt(created, sent)
    before.setTitle('s')
    rerender({ id: 'n1', listed: created })
  })

  // then both are kept
  expect(result.current).toMatchObject({
    itemId: 'n1',
    base: { version: 1, title: null, payload: { text: 'x' } },
    title: 's',
    payload: { text: 'x!' },
    unsaved: true,
  })
})

test('[web-content-items/R16-S14] A change between the answer and the render is kept with nothing typed before the Save', () => {
  // given a draft nothing was typed in, so nothing is stored
  const { result, rerender } = setup({ id: 'new', listed: unsavedItem() })
  const before = result.current!
  const created = createdItem('x')

  // when
  act(() => {
    before.adopt(created, { title: null, payload: { text: 'x' } })
    before.setPayload({ text: 'x?' })
    rerender({ id: 'n1', listed: created })
  })

  // then
  expect(result.current).toMatchObject({
    itemId: 'n1',
    base: { version: 1 },
    payload: { text: 'x?' },
    unsaved: true,
  })
})

test('[web-content-items/R16-S14] A second change between the answer and the render is kept too', () => {
  // given
  const { result, rerender } = setup({ id: 'new', listed: unsavedItem() })
  const before = result.current!
  const created = createdItem('x')

  // when two setters run before the render
  act(() => {
    before.adopt(created, { title: null, payload: { text: 'x' } })
    before.setTitle('s')
    before.setPayload({ text: 'x?' })
    rerender({ id: 'n1', listed: created })
  })

  // then
  expect(result.current).toMatchObject({
    itemId: 'n1',
    title: 's',
    payload: { text: 'x?' },
    unsaved: true,
  })
})

test('[web-content-items/R8-S40] A payload typed between the 200 and the render keeps the answered version and title', () => {
  // given a changed text that a Save sent, nothing typed since
  const { result, rerender } = setup({ id: 'i1', listed: item() })
  act(() => result.current!.setPayload({ text: 'Hello!' }))
  const before = result.current!
  const answer = item({ payload: { text: 'Hello!' }, version: 4 })

  // when the setter runs while the old item is still listed
  act(() => {
    before.saved(answer, { title: 'Greetings', payload: { text: 'Hello!' } })
    before.setPayload({ text: 'Hello!?' })
  })
  rerender({ id: 'i1', listed: answer })

  // then
  expect(result.current).toMatchObject({
    base: { version: 4, title: 'Greetings', payload: { text: 'Hello!' } },
    title: 'Greetings',
    payload: { text: 'Hello!?' },
    unsaved: true,
  })
})

test('[web-content-items/R8-S40] A title typed between the 200 and the render keeps the answered payload', () => {
  // given
  const { result, rerender } = setup({ id: 'i1', listed: item() })
  act(() => result.current!.setPayload({ text: 'Hello!' }))
  const before = result.current!
  const answer = item({ payload: { text: 'Hello!' }, version: 4 })

  // when
  act(() => {
    before.saved(answer, { title: 'Greetings', payload: { text: 'Hello!' } })
    before.setTitle('Hi')
  })
  rerender({ id: 'i1', listed: answer })

  // then
  expect(result.current).toMatchObject({
    base: { version: 4, payload: { text: 'Hello!' } },
    title: 'Hi',
    payload: { text: 'Hello!' },
    unsaved: true,
  })
})

test('A change typed after a conflict rebase keeps the rebased version', () => {
  // given a typed change and a listed item equal to it, with a newer version
  const { result, rerender } = setup({ id: 'i1', listed: item() })
  act(() => result.current!.setPayload({ text: 'Hello!' }))
  const before = result.current!
  const listed = item({ payload: { text: 'Hello!' }, version: 4 })

  // when the setter runs while the old item is still listed
  act(() => {
    before.rebase(listed)
    before.setPayload({ text: 'Hello!?' })
  })
  rerender({ id: 'i1', listed })

  // then
  expect(result.current).toMatchObject({
    base: { version: 4 },
    payload: { text: 'Hello!?' },
    unsaved: true,
  })
})

test('normaliseTitle and jsonEqual', () => {
  expect(normaliseTitle('')).toBe(null)
  expect(normaliseTitle(' a ')).toBe(' a ')
  expect(jsonEqual({ a: [1, 2] }, { a: [1, 2] })).toBe(true)
  expect(jsonEqual({ a: [1, 2] }, { a: [2, 1] })).toBe(false)
  expect(jsonEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false)
  expect(jsonEqual([1], { 0: 1 })).toBe(false)
  expect(jsonEqual(null, {})).toBe(false)
  expect(jsonEqual('a', 'a')).toBe(true)
})
