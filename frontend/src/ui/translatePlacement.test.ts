import { expect, test } from 'vitest'
import { placeTranslation } from './translatePlacement'

const size = { width: 100, height: 40 }
const gap = 4
const wide = {
  size,
  gap,
  wide: true,
  viewport: { left: 8, top: 8, right: 1272, bottom: 792 },
}
const phone = {
  size,
  gap,
  wide: false,
  viewport: { left: 8, top: 8, right: 352, bottom: 632 },
  tabBarTop: 576,
}
const line = (top: number, left = 100, right = 300) => ({
  left,
  right,
  top,
  bottom: top + 20,
})

test('[web-translate/R1-S22] In the middle of the window it is below the end of the selection', () => {
  const bounds = { left: 40, right: 340, top: 300, bottom: 344 }
  const end = line(324, 40, 250)

  for (const window of [wide, phone]) {
    expect(placeTranslation({ ...window, end, bounds })).toEqual({
      left: 150,
      top: 348,
      side: 'below',
    })
  }
})

test('[web-translate/R1-S22] In the last line at 1280 it goes above the whole selection', () => {
  const bounds = { left: 40, right: 340, top: 746, bottom: 790 }

  expect(
    placeTranslation({ ...wide, end: line(770, 40, 250), bounds }),
  ).toEqual({ left: 150, top: 702, side: 'above' })
})

test.each([
  // The room above the tab bar holds it: it starts below the selection's end.
  { top: 510, expected: 534 },
  // It does not: its bottom edge is the top of the tab bar.
  { top: 550, expected: 536 },
])(
  '[web-translate/R1-S22] At the phone width it is not flipped and never covers the tab bar ($top)',
  ({ top, expected }) => {
    const end = line(top)

    expect(placeTranslation({ ...phone, end, bounds: end })).toEqual({
      left: 200,
      top: expected,
      side: 'below',
    })
  },
)

test('[web-translate/R1-S22] It stays inside the window at both sides', () => {
  const left = line(300, 10, 30)
  const right = line(300, 1200, 1279)

  expect(placeTranslation({ ...wide, end: left, bounds: left }).left).toBe(8)
  expect(placeTranslation({ ...wide, end: right, bounds: right }).left).toBe(
    1172,
  )
})

test('[web-translate/R4-S1] A popover by words scrolled below the window stays inside it', () => {
  const end = line(1200)

  expect(placeTranslation({ ...wide, end, bounds: end })).toEqual({
    left: 200,
    top: 752,
    side: 'above',
  })
})

test('[web-translate/R1-S22] The button, not its hint, ends where the selection ends', () => {
  const end = line(300, 360, 474)
  const hinted = { ...wide, size: { width: 300, height: 40 }, lead: 100 }

  expect(placeTranslation({ ...hinted, end, bounds: end }).left).toBe(374)
  // The hint would leave the window: the whole box is kept in it.
  const right = line(300, 1100, 1200)
  expect(placeTranslation({ ...hinted, end: right, bounds: right }).left).toBe(
    972,
  )
})

test.each([
  // Below would reach the bar: above the words.
  { name: 'flips above the bar', top: 690, expected: 646, side: 'above' },
  {
    name: 'stays below clear of the bar',
    top: 660,
    expected: 684,
    side: 'below',
  },
  // The words are under the bar's top: still clear of it.
  { name: 'ends above the bar', top: 760, expected: 692, side: 'above' },
])(
  '[web-translate/R1-S22] From 64rem the homework bar is the lower limit: $name',
  ({ top, expected, side }) => {
    const end = line(top)

    expect(
      placeTranslation({ ...wide, barTop: 736, end, bounds: end }),
    ).toEqual({ left: 200, top: expected, side })
  },
)

test('[web-translate/R1-S22] With no room above the words it stays inside the window', () => {
  const end = line(20)

  expect(placeTranslation({ ...wide, barTop: 60, end, bounds: end })).toEqual({
    left: 200,
    top: 44,
    side: 'below',
  })
})

test('[web-translate/R4-S2] Below 64rem the homework bar moves nothing', () => {
  const end = line(510)

  expect(placeTranslation({ ...phone, barTop: 500, end, bounds: end })).toEqual(
    placeTranslation({ ...phone, end, bounds: end }),
  )
})
