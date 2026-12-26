import { describe, expect, test } from 'vitest'
import {
  centredRect,
  hitTest,
  keyStep,
  moveRect,
  pagePoint,
  rectFromCorners,
  resizeByHandle,
  resizeByStep,
  toFractions,
  toPercent,
  tooSmall,
  type Handle,
  type Rect,
} from './regionGeometry'

const page = { width: 1000, height: 2000 }
const rect = (
  left: number,
  top: number,
  width: number,
  height: number,
): Rect => ({ left, top, width, height })
const region = rect(100, 200, 400, 400)

describe('points and corners', () => {
  test('[web-import/R4-S2] a client point becomes a page pixel, clamped to the page', () => {
    const box = { left: 10, top: 20, width: 500, height: 1000 }
    expect(pagePoint({ x: 60, y: 120 }, box, page)).toEqual({ x: 100, y: 200 })
    expect(pagePoint({ x: 60.3, y: 120.3 }, box, page)).toEqual({
      x: 101,
      y: 201,
    })
    expect(pagePoint({ x: 0, y: 500 }, box, page).x).toBe(0)
    expect(pagePoint({ x: 900, y: 500 }, box, page).x).toBe(1000)
    expect(pagePoint({ x: 100, y: 0 }, box, page).y).toBe(0)
    expect(pagePoint({ x: 100, y: 5000 }, box, page).y).toBe(2000)
    const same = { left: 0, top: 0, width: 1000, height: 2000 }
    expect(pagePoint({ x: 7, y: 9 }, same, page)).toEqual({ x: 7, y: 9 })
  })

  test('[web-import/R4-S2] two corners make the rectangle in any order', () => {
    const a = { x: 100, y: 200 }
    const b = { x: 500, y: 600 }
    const c = { x: 500, y: 200 }
    const d = { x: 100, y: 600 }
    for (const [from, to] of [
      [a, b],
      [b, a],
      [c, d],
      [d, c],
    ]) {
      expect(rectFromCorners(from, to)).toEqual(region)
    }
    expect(rectFromCorners(a, a)).toEqual(rect(100, 200, 0, 0))
  })
})

describe('moving and resizing', () => {
  test('[web-import/R4-S2] a move keeps the size and stops at each edge and corner', () => {
    expect(moveRect(region, 10, 20, page)).toEqual(rect(110, 220, 400, 400))
    for (const [dx, dy, left, top] of [
      [-5000, 0, 0, 200],
      [5000, 0, 600, 200],
      [0, -5000, 100, 0],
      [0, 5000, 100, 1600],
      [-5000, -5000, 0, 0],
      [5000, -5000, 600, 0],
      [-5000, 5000, 0, 1600],
      [5000, 5000, 600, 1600],
    ]) {
      expect(moveRect(region, dx, dy, page)).toEqual(rect(left, top, 400, 400))
    }
  })

  test.each<[Handle, Rect]>([
    ['nw', rect(50, 100, 450, 500)],
    ['n', rect(100, 100, 400, 500)],
    ['ne', rect(50, 100, 50, 500)],
    ['e', rect(50, 200, 50, 400)],
    ['se', rect(50, 100, 50, 100)],
    ['s', rect(100, 100, 400, 100)],
    ['sw', rect(50, 100, 450, 100)],
    ['w', rect(50, 200, 450, 400)],
  ])(
    '[web-import/R4-S2] the handle %s follows the point',
    (handle, expected) => {
      expect(resizeByHandle(region, handle, { x: 50, y: 100 }, page)).toEqual(
        expected,
      )
    },
  )

  test('[web-import/R4-S2] a handle past one or both edges turns the rectangle over, inside the page', () => {
    expect(resizeByHandle(region, 'e', { x: 40, y: 0 }, page)).toEqual(
      rect(40, 200, 60, 400),
    )
    expect(resizeByHandle(region, 'se', { x: 40, y: 50 }, page)).toEqual(
      rect(40, 50, 60, 150),
    )
    expect(resizeByHandle(region, 'nw', { x: 9000, y: 9000 }, page)).toEqual(
      rect(500, 600, 500, 1400),
    )
    expect(resizeByHandle(region, 'nw', { x: -50, y: -50 }, page)).toEqual(
      rect(0, 0, 500, 600),
    )
  })

  test('[web-import/R4-S4] a key step moves the right or bottom edge, to the page edge and to 32 px', () => {
    expect(resizeByStep(region, 10, 0, page)).toEqual(rect(100, 200, 410, 400))
    expect(resizeByStep(region, 0, 20, page)).toEqual(rect(100, 200, 400, 420))
    expect(resizeByStep(region, -10, -20, page)).toEqual(
      rect(100, 200, 390, 380),
    )
    expect(resizeByStep(rect(100, 200, 40, 33), -10, -20, page)).toEqual(
      rect(100, 200, 32, 32),
    )
    expect(resizeByStep(rect(590, 1590, 400, 400), 20, 40, page)).toEqual(
      rect(590, 1590, 410, 410),
    )
  })

  test('[web-import/R4-S4] a side under 32 px does not shrink and grows by one step', () => {
    const small = rect(100, 200, 20, 10)
    expect(resizeByStep(small, -10, -20, page)).toEqual(small)
    expect(resizeByStep(small, 10, 20, page)).toEqual(rect(100, 200, 30, 30))
  })
})

describe('hit testing', () => {
  test('[web-import/R4-S2] a point is a handle, inside or outside', () => {
    for (const [handle, x, y] of [
      ['nw', 100, 200],
      ['n', 300, 200],
      ['ne', 500, 200],
      ['e', 500, 400],
      ['se', 500, 600],
      ['s', 300, 600],
      ['sw', 100, 600],
      ['w', 100, 400],
    ] as const) {
      expect(hitTest(region, { x: x + 10, y: y - 10 }, 24)).toBe(handle)
    }
    expect(hitTest(region, { x: 300, y: 400 }, 24)).toBe('inside')
    expect(hitTest(region, { x: 600, y: 400 }, 24)).toBe('outside')
    expect(hitTest(region, { x: 525, y: 600 }, 24)).toBe('outside')
  })

  test('[web-import/R4-S2] the nearest of overlapping handles wins', () => {
    const small = rect(100, 100, 40, 40)
    expect(hitTest(small, { x: 138, y: 141 }, 44)).toBe('se')
    expect(hitTest(small, { x: 121, y: 101 }, 44)).toBe('n')
    expect(hitTest(small, { x: 101, y: 122 }, 44)).toBe('w')
  })
})

describe('the keyboard and the request', () => {
  test('[web-import/R4-S4] the centred region of a tall, a wide and a 32 px page', () => {
    expect(centredRect(page)).toEqual(rect(250, 750, 500, 500))
    expect(centredRect({ width: 2000, height: 100 })).toEqual(
      rect(500, 38, 1000, 32),
    )
    expect(centredRect({ width: 32, height: 32 })).toEqual(rect(8, 0, 16, 32))
  })

  test('[web-import/R4-S4] a side under 32 px is too small', () => {
    expect(tooSmall({ width: 31, height: 32 })).toBe(true)
    expect(tooSmall({ width: 32, height: 31 })).toBe(true)
    expect(tooSmall({ width: 32, height: 32 })).toBe(false)
  })

  test('[web-import/R4-S4] a key step is 1% of the side, at least one pixel', () => {
    expect(keyStep(page)).toEqual({ x: 10, y: 20 })
    expect(keyStep({ width: 32, height: 32 })).toEqual({ x: 1, y: 1 })
  })

  test('[web-import/R4-S4] the announcement has whole percentages', () => {
    expect(toPercent(rect(250, 750, 500, 500), page)).toEqual({
      x: 25,
      y: 38,
      width: 50,
      height: 25,
    })
  })

  // The formula of `PageCropper.region` and the check of `CropRequest.Rect`.
  function server(fraction: ReturnType<typeof toFractions>, side: number) {
    const left = Math.round(fraction.x * side)
    const top = Math.round(fraction.y * side)
    return {
      left,
      top,
      width:
        Math.min(side, Math.round((fraction.x + fraction.width) * side)) - left,
      height:
        Math.min(side, Math.round((fraction.y + fraction.height) * side)) - top,
    }
  }
  function refused(left: number, width: number, side: number) {
    const sent = rect(left, left, width, width)
    const fraction = toFractions(sent, { width: side, height: side })
    const got = server(fraction, side)
    return !(
      got.left === left &&
      got.top === left &&
      got.width === width &&
      got.height === width &&
      fraction.x + fraction.width <= 1 + 1e-9 &&
      fraction.y + fraction.height <= 1 + 1e-9
    )
  }

  test('[web-import/R4-S2] the server rounds the fractions back to the same pixels', () => {
    const wrong: string[] = []
    for (const side of [33, 1000, 1240, 1754, 2999]) {
      for (let left = 0; left < side; left++) {
        for (let width = 1; left + width <= side; width++) {
          if (refused(left, width, side)) wrong.push(`${side} ${left} ${width}`)
        }
      }
    }
    for (const left of [0, 1, 31, 32, 2000, 3967, 3968, 3999]) {
      for (let width = 1; left + width <= 4000; width++) {
        if (refused(left, width, 4000)) wrong.push(`4000 ${left} ${width}`)
      }
    }
    expect(wrong.slice(0, 5)).toEqual([])
  })

  test('[web-import/R4-S2] the fractions are taken from each side of the page', () => {
    expect(toFractions(region, page)).toEqual({
      x: 0.1,
      y: 0.1,
      width: 0.4,
      height: 0.2,
    })
  })
})
