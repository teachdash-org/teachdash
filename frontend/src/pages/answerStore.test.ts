import { expect, test, vi } from 'vitest'
import type { StoredAnswer } from '../api/studentLessons'
import { createAnswerStore } from './answerStore'

const EARLIER = '2026-03-01T10:00:00Z'
const LATER = '2026-03-01T11:00:00Z'

function entry(
  answer: string,
  submittedAt = EARLIER,
  over: Partial<StoredAnswer> = {},
): StoredAnswer {
  return {
    itemId: 'i1',
    result: 'unchecked',
    answer,
    submittedAt,
    itemChanged: false,
    locked: false,
    acceptedAnswers: null,
    marks: null,
    checkedAt: null,
    comment: null,
    commentedAt: null,
    previous: null,
    ...over,
  }
}

const put = (submittedAt: string | null) => ({
  submittedAt,
  result: 'unchecked',
})

test('a whole read older than the one applied to an item changes nothing', () => {
  const store = createAnswerStore()
  const older = store.next()
  const newer = store.next()
  store.applyRead([entry('new', LATER)], newer)
  const held = store.get('i1')

  store.applyRead([entry('old')], older)
  store.applyRead([], older)

  expect(store.get('i1')).toBe(held)
  expect(store.answers().get('i1')?.answer).toBe('new')
})

test('an older read of one item is refused', () => {
  const store = createAnswerStore()
  const older = store.next()
  store.applyRead([entry('new', LATER)], store.next())
  const held = store.get('i1')

  expect(store.applyOwn('i1', undefined, older)).toBe(false)
  expect(store.get('i1')).toBe(held)
})

test('an item never seen is compared with the newest whole read', () => {
  const store = createAnswerStore()
  const older = store.next()
  store.applyRead([], store.next())

  store.applyRead([entry('old')], older)
  expect(store.applyOwn('i1', entry('old'), older)).toBe(false)
  expect(store.answers().size).toBe(0)

  expect(store.applyOwn('i1', entry('new'), store.next())).toBe(true)
})

test('a whole read refuses one item and applies the others', () => {
  const store = createAnswerStore()
  const read = store.next()
  store.applyOwn('i1', entry('own', LATER), store.next())

  store.applyRead(
    [entry('old'), entry('other', EARLIER, { itemId: 'i2' })],
    read,
  )

  expect(store.answers().get('i1')?.answer).toBe('own')
  expect(store.answers().get('i2')?.answer).toBe('other')
})

test('an applied read holds its own entry object', () => {
  const store = createAnswerStore()
  store.applyRead([entry('cat')], store.next())
  const second = entry('cat')

  store.applyRead([second], store.next())

  expect(store.answers().get('i1')).toBe(second)
})

test('a read sent after a write is applied, one sent before it is not', () => {
  const store = createAnswerStore()
  const send = store.next()
  const before = store.next()
  store.saved('i1', put(EARLIER), 'mine', send)

  expect(store.applyOwn('i1', undefined, before)).toBe(false)
  expect(store.get('i1')?.sent?.value).toBe('mine')

  store.applyRead([entry('mine')], store.next())
  expect(store.get('i1')?.sent).toBeUndefined()
  expect(store.answers().get('i1')?.answer).toBe('mine')
})

test('a write that a read sent after the send holds adds nothing and moves the number', () => {
  const store = createAnswerStore()
  const send = store.next()
  const verdict = { checkedAt: LATER, commentedAt: LATER }
  store.applyRead([entry('mine', EARLIER, verdict)], store.next())
  const between = store.next()

  store.saved('i1', put(EARLIER), 'mine', send)

  expect(store.get('i1')?.sent).toBeUndefined()
  expect(store.get('i1')?.told).toEqual({ submittedAt: EARLIER, ...verdict })
  expect(store.applyOwn('i1', undefined, between)).toBe(false)
})

test('a write older than the answer a later read holds does not replace it', () => {
  const store = createAnswerStore()
  const send = store.next()
  store.applyRead([entry('theirs', LATER)], store.next())
  const between = store.next()

  store.saved('i1', put(EARLIER), 'mine', send)

  expect(store.get('i1')?.sent).toBeUndefined()
  expect(store.answers().get('i1')?.answer).toBe('theirs')
  expect(store.get('i1')?.told?.submittedAt).toBe(LATER)
  expect(store.applyOwn('i1', undefined, between)).toBe(false)
})

test('a write is added when the read with that save started before the send', () => {
  const store = createAnswerStore()
  store.applyRead([entry('mine', EARLIER, { checkedAt: LATER })], store.next())

  store.saved('i1', put(EARLIER), 'mine', store.next())

  expect(store.get('i1')?.sent).toEqual({
    submittedAt: EARLIER,
    result: 'unchecked',
    value: 'mine',
  })
  expect(store.get('i1')?.told).toEqual({
    submittedAt: EARLIER,
    checkedAt: null,
    commentedAt: null,
  })
})

test('a write is added over an earlier save that a read sent after the send holds', () => {
  const store = createAnswerStore()
  const send = store.next()
  store.applyRead([entry('old', EARLIER)], store.next())

  store.saved('i1', put(LATER), 'mine', send)

  expect(store.get('i1')?.sent?.value).toBe('mine')
})

test('a write that stored nothing changes nothing', () => {
  const store = createAnswerStore()
  const send = store.next()
  const read = store.next()

  store.saved('i1', put(null), '', send)

  expect(store.get('i1')).toBeUndefined()
  expect(store.applyOwn('i1', undefined, read)).toBe(true)
})

test('a later read without a held answer raises dropped and keeps what went', () => {
  const store = createAnswerStore()
  store.applyRead([entry('cat')], store.next())

  store.applyOwn('i1', undefined, store.next())

  expect(store.get('i1')?.dropped).toBe(1)
  expect(store.get('i1')?.droppedAnswers).toEqual(['cat'])
  store.applyRead([], store.next())
  expect(store.get('i1')?.dropped).toBe(1)
})

test('a later read without a sent answer raises dropped', () => {
  const store = createAnswerStore()
  store.saved('i1', put(EARLIER), 'mine', store.next())

  store.applyRead([], store.next())

  expect(store.get('i1')?.sent).toBeUndefined()
  expect(store.get('i1')?.dropped).toBe(1)
  expect(store.get('i1')?.droppedAnswers).toEqual(['mine'])
})

test('a save of another device raises external, the own one and a verdict do not', () => {
  const store = createAnswerStore()
  const external = () => store.get('i1')?.external
  store.applyRead([entry('cat')], store.next())
  expect(external()).toBe(1)

  store.applyRead([entry('cat', EARLIER, { checkedAt: LATER })], store.next())
  store.saved('i1', put(LATER), 'mine', store.next())
  store.applyOwn('i1', entry('mine', LATER), store.next())
  expect(external()).toBe(1)

  store.applyRead([entry('dog', '2026-03-01T12:00:00Z')], store.next())
  expect(external()).toBe(2)
})

test('an own read leaves what the announcement was told', () => {
  const store = createAnswerStore()
  store.applyRead([entry('cat')], store.next())

  store.applyOwn('i1', undefined, store.next())
  expect(store.get('i1')?.told?.submittedAt).toBe(EARLIER)

  store.applyRead([], store.next())
  expect(store.get('i1')?.told).toBeUndefined()
})

test('an own removal empties the record and refuses a read sent before its answer', () => {
  const store = createAnswerStore()
  store.applyRead([entry('cat')], store.next())
  store.saved('i1', put(LATER), 'mine', store.next())
  store.removeStarted('i1')
  expect(store.get('i1')?.removing).toBe(true)
  const read = store.next()

  store.removed('i1')

  expect(store.get('i1')?.sent).toBeUndefined()
  expect(store.get('i1')).toMatchObject({ removing: false, dropped: 0 })
  expect(store.get('i1')?.told).toBeUndefined()
  expect(store.answers().size).toBe(0)
  expect(store.applyOwn('i1', entry('cat'), read)).toBe(false)
  store.applyRead([], store.next())
  expect(store.get('i1')?.dropped).toBe(0)
})

test('a failed removal leaves the answer and its number', () => {
  const store = createAnswerStore()
  store.applyRead([entry('cat')], store.next())
  const read = store.next()

  store.removeStarted('i1')
  store.removeFailed('i1')

  expect(store.get('i1')?.removing).toBe(false)
  expect(store.answers().get('i1')?.answer).toBe('cat')
  expect(store.applyOwn('i1', entry('dog', LATER), read)).toBe(true)
})

test('a failed removal of an item never seen leaves it as new as the newest whole read', () => {
  const store = createAnswerStore()
  const older = store.next()
  store.applyRead([], store.next())

  store.removeStarted('i1')
  store.removeFailed('i1')

  expect(store.applyOwn('i1', entry('old'), older)).toBe(false)
})

test('a removal whose frame is gone leaves the record but tells the page nothing', () => {
  const store = createAnswerStore()
  store.applyRead([entry('cat')], store.next())
  const read = store.next()
  store.removeStarted('i1')

  store.removedUnseen('i1')

  expect(store.get('i1')).toMatchObject({ removing: false })
  expect(store.get('i1')?.told).toBeUndefined()
  expect(store.applyOwn('i1', entry('cat'), read)).toBe(false)
  expect(store.applyOwn('i1', undefined, store.next())).toBe(true)
  expect(store.answers().has('i1')).toBe(false)
})

test('an unseen removal counts for the read that drops the answer, and for no later one', () => {
  const store = createAnswerStore()
  store.applyOwn('i1', entry('cat'), store.next())
  store.removedUnseen('i1')

  store.applyOwn('i1', undefined, store.next())
  expect(store.get('i1')?.unseenRemoval).toBe(true)

  store.applyOwn('i1', undefined, store.next())
  expect(store.get('i1')?.unseenRemoval).toBe(false)
})

test('an unseen removal ends with a new save, and with a read that still holds an answer', () => {
  const store = createAnswerStore()
  store.applyOwn('i1', entry('cat'), store.next())
  store.removedUnseen('i1')

  store.saved('i1', put(LATER), 'dog', store.next())
  expect(store.get('i1')?.unseenRemoval).toBe(false)

  store.removedUnseen('i1')
  store.applyOwn('i1', entry('cow'), store.next())
  expect(store.get('i1')?.unseenRemoval).toBe(false)
})

test('a shown end is taken out, and the end of another send stays', () => {
  const store = createAnswerStore()
  const first = store.startSend('i1', 'dog')!
  store.endSend('i1', first, {})
  const second = store.startSend('i1', 'cow')!
  store.endSend('i1', second, {})

  store.endShown('i1', first)
  expect(store.get('i1')?.ended?.at).toBe(second)

  store.endShown('i1', second)
  expect(store.get('i1')?.ended).toBeUndefined()
})

const sentAnswer = (submittedAt = LATER) => ({
  itemId: 'i1',
  ...put(submittedAt),
  submittedAt,
})

test('a send holds its value and the start, and a second one is refused until it ends', () => {
  const writes = vi.fn()
  const store = createAnswerStore(writes)

  const at = store.startSend('i1', 'dog')!

  expect(store.get('i1')?.sending).toEqual({ value: 'dog', at, dropped: 0 })
  expect(writes).toHaveBeenCalledTimes(1)
  expect(store.startSend('i1', 'cow')).toBeUndefined()
  expect(store.get('i1')?.sending?.value).toBe('dog')
  expect(store.startSend('i2', 'cow')).toBeGreaterThan(at)

  store.endSend('i1', at, {})

  expect(store.get('i1')?.sending).toBeUndefined()
  expect(store.startSend('i1', 'cow')).toBeGreaterThan(at)
})

test.each([
  ['a 200', { sent: sentAnswer() }],
  ['a failure', { failure: { cause: new Error('offline'), at: 9 } }],
  ['a lesson that is gone', {}],
])('a send that ends with %s leaves how it ended', (_, outcome) => {
  const store = createAnswerStore()
  store.applyRead([entry('cat')], store.next())
  store.applyRead([], store.next())
  const at = store.startSend('i1', 'dog')!

  store.endSend('i1', at, outcome)

  expect(store.get('i1')?.sending).toBeUndefined()
  expect(store.get('i1')?.ended).toStrictEqual({
    ...outcome,
    value: 'dog',
    at,
    dropped: 1,
  })
})

test('a send keeps `dropped` and the earlier `sent` of its start', () => {
  const store = createAnswerStore()
  store.saved('i1', put(EARLIER), 'cat', store.next())
  const earlier = store.get('i1')?.sent
  const at = store.startSend('i1', 'dog')!

  store.sendSaved('i1', at, sentAnswer())

  expect(store.get('i1')?.sending).toEqual({
    value: 'dog',
    at,
    dropped: 0,
    earlier,
  })
  expect(store.get('i1')?.sent).toEqual({
    submittedAt: LATER,
    result: 'unchecked',
    value: 'dog',
  })
  store.applyRead([], store.next())
  expect(store.get('i1')?.sending).toEqual({ value: 'dog', at, dropped: 0 })
  expect(store.get('i1')?.dropped).toBe(1)
})

test('a read that clears `sent` clears the earlier one of the pending send', () => {
  const store = createAnswerStore()
  store.saved('i1', put(EARLIER), 'cat', store.next())
  store.startSend('i1', 'dog')

  store.applyOwn('i1', entry('cat'), store.next())

  expect(store.get('i1')?.sent).toBeUndefined()
  expect(store.get('i1')?.sending?.value).toBe('dog')
  expect(store.get('i1')?.sending?.earlier).toBeUndefined()
})

test('a read leaves an item with no send without one', () => {
  const store = createAnswerStore()

  store.applyRead([entry('cat')], store.next())

  expect(store.get('i1')?.sending).toBeUndefined()
})

test('the 200 and the end of a send the store does not hold write nothing', () => {
  const old = createAnswerStore()
  const at = old.startSend('i1', 'dog')!
  const writes = vi.fn()
  // Another session: its own numbers, and no such send.
  const store = createAnswerStore(writes)

  store.sendSaved('i1', at, sentAnswer())
  store.endSend('i1', at, { sent: sentAnswer() })

  expect(store.get('i1')).toBeUndefined()
  expect(writes).not.toHaveBeenCalled()
})

test('an ended send cannot write into the one after it', () => {
  const store = createAnswerStore()
  const first = store.startSend('i1', 'dog')!
  store.endSend('i1', first, {})
  store.startSend('i1', 'cow')
  const held = store.get('i1')

  store.sendSaved('i1', first, sentAnswer())
  store.endSend('i1', first, { sent: sentAnswer() })

  expect(store.get('i1')).toBe(held)
})
