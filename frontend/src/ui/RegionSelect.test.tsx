import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import type { Rect } from './regionGeometry'
import { RegionSelect } from './RegionSelect'

// A page of 1000 by 2000 pixels drawn 500 by 1000 CSS pixels at the window's corner.
const SIZE = { width: 1000, height: 2000 }

const changes = vi.fn<(region: Rect | null) => void>()
const announce = vi.fn<(message: string) => void>()
const enter = vi.fn()
const leave = vi.fn()
const viewerKeys = vi.fn()
const capture = vi.fn()

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = capture
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 500,
    height: 1000,
  } as DOMRect)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.useRealTimers()
})

// The region the selection last told.
const held = () => changes.mock.lastCall?.[0]

function Harness({
  start = null,
  readOnly,
}: {
  start?: Rect | null
  readOnly?: boolean
}) {
  const [region, setRegion] = useState(start)
  return (
    <div onKeyDown={viewerKeys}>
      <RegionSelect
        page={1}
        size={SIZE}
        region={region}
        onChange={(next) => {
          changes(next)
          setRegion(next)
        }}
        onAnnounce={announce}
        onEnter={enter}
        onLeave={leave}
        readOnly={readOnly}
      />
    </div>
  )
}

const rect = (
  left: number,
  top: number,
  width: number,
  height: number,
): Rect => ({ left, top, width, height })

const surface = () =>
  screen.getByRole('application', { name: 'Selection on page 1' })

const at = (x: number, y: number, pointerId = 1) => ({
  clientX: x,
  clientY: y,
  pointerId,
  pointerType: 'mouse',
  button: 0,
})
const down = (x: number, y: number, id?: number) =>
  fireEvent.pointerDown(surface(), at(x, y, id))
const move = (x: number, y: number) =>
  fireEvent.pointerMove(surface(), at(x, y))
const up = (x: number, y: number) => fireEvent.pointerUp(surface(), at(x, y))
const click = (x: number, y: number) =>
  fireEvent.click(surface(), { clientX: x, clientY: y })
// A press, a release and the click a browser makes of them.
function tap(x: number, y: number) {
  down(x, y)
  up(x, y)
  click(x, y)
}
function dragTo(from: [number, number], to: [number, number]) {
  down(...from)
  move(...to)
  up(...to)
  click(...to)
}

const key = (name: string, init: Record<string, unknown> = {}) =>
  fireEvent.keyDown(surface(), { key: name, ...init })
const release = (name: string) => fireEvent.keyUp(surface(), { key: name })
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const said = () => announce.mock.calls.map(([message]) => message)
const position = (x: number, y: number, width: number, height: number) =>
  `Left ${x}%, top ${y}%, width ${width}%, height ${height}%`
const drawnBox = () => {
  const outline = document.querySelector('svg rect')!
  return ['x', 'y', 'width', 'height'].map((name) => outline.getAttribute(name))
}

describe('dragging', () => {
  test('[web-import/R4-S2] a drag draws the region and announces it at the release', () => {
    render(<Harness />)

    down(50, 100)
    move(150, 200)
    move(250, 300)

    expect(drawnBox()).toEqual(['10%', '10%', '40%', '20%'])
    expect(said().filter(Boolean)).toEqual([])
    expect(changes).not.toHaveBeenCalled()

    up(250, 300)

    expect(held()).toEqual(rect(100, 200, 400, 400))
    expect(said().at(-1)).toBe(position(10, 10, 40, 20))
    expect(capture).toHaveBeenCalledWith(1)
    expect(document.activeElement).toBe(surface())
    expect(document.querySelectorAll('[data-handle]')).toHaveLength(8)
  })

  test('[web-import/R4-S2] a move stops at the edges with the size kept', () => {
    render(<Harness start={rect(100, 200, 400, 400)} />)

    dragTo([150, 200], [900, -100])

    expect(held()).toEqual(rect(600, 0, 400, 400))
  })

  test('[web-import/R4-S2] a handle resizes, also across the opposite edge', () => {
    render(<Harness start={rect(100, 200, 400, 400)} />)

    dragTo([250, 300], [400, 500])
    expect(held()).toEqual(rect(100, 200, 700, 800))

    dragTo([400, 500], [20, 40])
    expect(held()).toEqual(rect(20 * 2, 40 * 2, 60, 120))
  })

  test('[web-import/R4-S2] a finger takes a handle from 22 CSS px away, a mouse from 12', () => {
    render(<Harness start={rect(100, 200, 400, 400)} />)

    // 18 CSS px right of the bottom right corner.
    dragTo([268, 300], [278, 300])
    expect(held()).toEqual(rect(536, 600, 20, 0))

    cleanup()
    render(<Harness start={rect(100, 200, 400, 400)} />)
    fireEvent.pointerDown(surface(), { ...at(268, 300), pointerType: 'touch' })
    move(278, 300)
    up(278, 300)
    expect(held()).toEqual(rect(100, 200, 456, 400))
  })

  test('[web-import/R4-S2] the click that follows a drag changes nothing', () => {
    render(<Harness />)

    dragTo([50, 100], [250, 300])

    expect(changes).toHaveBeenCalledTimes(1)
    expect(held()).toEqual(rect(100, 200, 400, 400))
    expect(document.querySelector('[data-corner]')).toBeNull()
  })

  test('[web-import/R4-S2] a press that moves under 4 CSS px is a click', () => {
    render(<Harness />)

    down(50, 100)
    move(52, 102)
    up(52, 102)
    click(52, 102)

    expect(document.querySelector('[data-corner]')).not.toBeNull()
  })

  test.each([
    ['pointercancel', () => fireEvent.pointerCancel(surface(), at(0, 0))],
    ['lost capture', () => fireEvent.lostPointerCapture(surface(), at(0, 0))],
    ['the window losing focus', () => fireEvent.blur(window)],
    ['a second pointer', () => down(300, 300, 2)],
  ])(
    '[web-import/R4-S2] %s ends the drag with the region as it was',
    (_, interrupt) => {
      render(<Harness start={rect(100, 200, 400, 400)} />)
      down(150, 200)
      move(200, 250)
      expect(drawnBox()).toEqual(['20%', '15%', '40%', '20%'])

      interrupt()

      expect(drawnBox()).toEqual(['10%', '10%', '40%', '20%'])
      move(300, 350)
      up(300, 350)
      click(300, 350)
      expect(changes).not.toHaveBeenCalled()
      expect(document.querySelector('[data-corner]')).toBeNull()
    },
  )
})

describe('two corners', () => {
  test('[web-import/R4-S3] a click marks a corner and the next one makes the region', () => {
    render(<Harness />)

    tap(50, 100)

    expect(document.querySelector('[data-corner]')!.getAttribute('cx')).toBe(
      '10%',
    )
    expect(said().at(-1)).toBe(en.imports.region.secondCorner)

    tap(250, 300)

    expect(held()).toEqual(rect(100, 200, 400, 400))
    expect(said().at(-1)).toBe(position(10, 10, 40, 20))
    expect(document.querySelector('[data-corner]')).toBeNull()
  })

  test('[web-import/R4-S3] a click with no coordinates marks no corner and removes nothing', () => {
    render(<Harness start={rect(100, 200, 400, 400)} />)

    // As some assistive technology activates the surface.
    fireEvent.click(surface(), { detail: 0, clientX: 0, clientY: 0 })

    expect(document.querySelector('[data-corner]')).toBeNull()
    expect(changes).not.toHaveBeenCalled()
    expect(announce).not.toHaveBeenCalled()
  })

  test('[web-import/R4-S3] the first click removes the region, also inside it', () => {
    render(<Harness start={rect(100, 200, 400, 400)} />)

    tap(150, 200)

    expect(held()).toBeNull()
    expect(document.querySelector('svg rect')).toBeNull()
    expect(document.querySelector('[data-corner]')).not.toBeNull()
  })

  test('[web-import/R4-S3] Escape after the first click removes the mark and stays', () => {
    render(<Harness />)
    tap(50, 100)

    key('Escape')

    expect(document.querySelector('[data-corner]')).toBeNull()
    expect(leave).not.toHaveBeenCalled()
    tap(250, 300)
    expect(held()).toBeNull()
  })
})

describe('the keyboard', () => {
  test.each(['ArrowRight', 'Enter'])(
    '[web-import/R4-S4] a first %s makes the centred region, announced once after 500 ms',
    (first) => {
      vi.useFakeTimers()
      render(<Harness />)

      key(first)
      release(first)

      expect(held()).toEqual(rect(250, 750, 500, 500))
      wait(499)
      expect(said()).toEqual([])
      wait(1)
      wait(2000)
      expect(said()).toEqual([position(25, 38, 50, 25)])
      expect(enter).not.toHaveBeenCalled()
    },
  )

  test('[web-import/R4-S4] arrows move by 1% and Shift with an arrow resizes, one announcement for a run of keys', () => {
    vi.useFakeTimers()
    render(<Harness start={rect(250, 750, 500, 500)} />)

    key('ArrowRight')
    wait(400)
    key('ArrowDown')
    wait(400)
    key('ArrowRight', { shiftKey: true })
    key('ArrowDown', { shiftKey: true })
    expect(held()).toEqual(rect(260, 770, 510, 520))
    wait(500)

    expect(said()).toEqual([position(26, 39, 51, 26)])
    key('ArrowLeft')
    key('ArrowUp')
    key('ArrowLeft', { shiftKey: true })
    key('ArrowUp', { shiftKey: true })
    expect(held()).toEqual(rect(250, 750, 500, 500))
  })

  test('[web-import/R4-S4] Shift with an arrow stops at the page edge and at 32 px', () => {
    render(<Harness start={rect(960, 1960, 40, 40)} />)

    key('ArrowRight', { shiftKey: true })
    key('ArrowDown', { shiftKey: true })
    expect(held()).toEqual(rect(960, 1960, 40, 40))

    key('ArrowLeft', { shiftKey: true })
    key('ArrowUp', { shiftKey: true })
    expect(held()).toEqual(rect(960, 1960, 32, 32))
  })

  test('[web-import/R4-S4] a region under 32 px drawn by pointer does not shrink and grows by a step', () => {
    vi.useFakeTimers()
    render(<Harness />)
    dragTo([50, 100], [60, 105])
    expect(held()).toEqual(rect(100, 200, 20, 10))
    expect(said().at(-1)).toBe(
      `${position(10, 10, 2, 1)} ${en.imports.region.tooSmall}`,
    )

    key('ArrowLeft', { shiftKey: true })
    key('ArrowUp', { shiftKey: true })
    expect(held()).toEqual(rect(100, 200, 20, 10))

    key('ArrowRight', { shiftKey: true })
    key('ArrowDown', { shiftKey: true })
    expect(held()).toEqual(rect(100, 200, 30, 30))
  })

  test('[web-import/R4-S4] Enter on a region tells the page when the key is released, once', () => {
    render(<Harness start={rect(100, 200, 400, 400)} />)

    key('Enter')
    key('Enter', { repeat: true })
    key('Enter', { repeat: true })
    expect(enter).not.toHaveBeenCalled()

    release('Enter')

    expect(enter).toHaveBeenCalledTimes(1)
    expect(changes).not.toHaveBeenCalled()
  })

  test('[web-import/R4-S4] a held Enter that made the region, or a release from elsewhere, tells nothing', () => {
    render(<Harness />)

    key('Enter')
    key('Enter', { repeat: true })
    release('Enter')
    expect(enter).not.toHaveBeenCalled()

    release('Enter')
    key('Enter')
    fireEvent.blur(surface())
    release('Enter')
    expect(enter).not.toHaveBeenCalled()
  })

  test('[web-import/R4-S4] Escape removes the region, a second Escape leaves', () => {
    render(<Harness start={rect(100, 200, 400, 400)} />)

    key('Escape')

    expect(held()).toBeNull()
    expect(said().at(-1)).toBe(en.imports.region.cleared)
    expect(leave).not.toHaveBeenCalled()

    key('Escape')

    expect(leave).toHaveBeenCalledTimes(1)
  })

  test('[web-import/R4-S4] a key with Ctrl, Alt or Meta is left to the browser, the others stay here', () => {
    render(<Harness start={rect(100, 200, 400, 400)} />)

    for (const modifier of ['ctrlKey', 'altKey', 'metaKey']) {
      for (const name of ['ArrowRight', 'Enter', 'Escape']) {
        expect(key(name, { [modifier]: true })).toBe(true)
      }
    }
    expect(changes).not.toHaveBeenCalled()
    expect(viewerKeys).toHaveBeenCalledTimes(9)
    viewerKeys.mockClear()
    for (const name of ['ArrowRight', 'Enter', 'Escape']) {
      expect(key(name)).toBe(false)
    }
    expect(viewerKeys).not.toHaveBeenCalled()
    expect(key('Tab')).toBe(true)
  })
})

test('[web-import/R6-S1] a read-only selection shows the region and takes no input', () => {
  render(<Harness start={rect(100, 200, 400, 400)} readOnly />)

  expect(drawnBox()).toEqual(['10%', '10%', '40%', '20%'])
  expect(screen.queryByRole('application')).toBeNull()
  expect(document.querySelector('[tabindex]')).toBeNull()
  expect(document.querySelector('[data-handle]')).toBeNull()
})

describe('a tap and a mouse press', () => {
  const press = (pointerType: string, x: number, y: number) =>
    fireEvent.pointerDown(surface(), { ...at(x, y), pointerType })

  // The events a browser makes of a tap or a click. A canceled `pointerdown` suppresses
  // the compatibility mouse events, so the mouse sends none here.
  function point(pointerType: string, x: number, y: number) {
    const place = { clientX: x, clientY: y }
    press(pointerType, x, y)
    fireEvent.pointerUp(surface(), { ...at(x, y), pointerType })
    if (pointerType !== 'mouse') {
      fireEvent.mouseDown(surface(), place)
      fireEvent.mouseUp(surface(), place)
    }
    fireEvent.click(surface(), place)
  }

  test.each(['touch', 'pen'])(
    '[web-import/R4-S9] a %s press is not canceled',
    (pointerType) => {
      render(<Harness />)

      expect(press(pointerType, 50, 100)).toBe(true)
    },
  )

  test('[web-import/R4-S9] a mouse press is canceled', () => {
    render(<Harness />)

    expect(press('mouse', 50, 100)).toBe(false)
  })

  test.each(['touch', 'pen', 'mouse'])(
    '[web-import/R4-S9] two points by %s mark a corner and then make the region',
    (pointerType) => {
      render(<Harness />)

      point(pointerType, 50, 100)

      expect(document.querySelectorAll('[data-corner]')).toHaveLength(1)

      point(pointerType, 250, 300)

      expect(changes.mock.calls).toEqual([[null], [rect(100, 200, 400, 400)]])
      expect(document.activeElement).toBe(surface())
    },
  )
})
