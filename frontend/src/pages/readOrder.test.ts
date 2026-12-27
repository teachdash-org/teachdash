import { expect, test } from 'vitest'
import { createReadOrder } from './readOrder'

test('every number is greater than the one before', () => {
  const order = createReadOrder()
  const first = order.next()
  expect(order.next()).toBeGreaterThan(first)
})

test('a read older than the one applied is refused', () => {
  const order = createReadOrder()
  const older = order.next()
  const newer = order.next()

  expect(order.take(newer)).toBe(true)
  expect(order.take(older)).toBe(false)
})

test('a newer read is applied after an older one', () => {
  const order = createReadOrder()
  const older = order.next()
  const newer = order.next()

  expect(order.take(older)).toBe(true)
  expect(order.take(newer)).toBe(true)
})

test('a read applied after a request started counts, whenever it started itself', () => {
  const order = createReadOrder()
  const read = order.next()
  const request = order.next()
  expect(order.appliedSince(request)).toBe(false)

  order.take(read)

  expect(order.appliedSince(request)).toBe(true)
})

test('a read applied before a request started, or refused, does not count', () => {
  const order = createReadOrder()
  const older = order.next()
  order.take(order.next())
  const request = order.next()

  order.take(older)

  expect(order.appliedSince(request)).toBe(false)
})

test('the newest read is the start of the applied one, not of a refused one', () => {
  const order = createReadOrder()
  expect(order.newestRead()).toBe(0)
  const older = order.next()
  const newer = order.next()

  order.take(newer)
  order.take(older)

  expect(order.newestRead()).toBe(newer)
})
