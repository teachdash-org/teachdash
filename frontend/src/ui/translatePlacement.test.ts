import { expect, test } from 'vitest'
import { placeButton, placeTranslation } from './translatePlacement'

const size = { width: 100, height: 40 }
const gap = 4
// The popover, from 64rem only.
const popover = {
  size,
  gap,
  viewport: { left: 8, top: 8, right: 1272, bottom: 792 },
}
const wide = { ...popover, wide: true, barTops: [] as number[] }
const phone = {
  size,
  gap,
  wide: false,
  barTops: [] as number[],
  viewport: { left: 8, top: 8, right: 352, bottom: 632 },
  tabBarTop: 576,
}
const line = (top: number, left = 100, right = 300) => ({
  left,
  right,
  top,
  bottom: top + 20,
})

test('[web-translate/R4-S1] The popover stands below the end of the selection where it fits', () => {
  const bounds = { left: 40, right: 340, top: 300, bottom: 344 }

  expect(
    placeTranslation({ ...popover, end: line(324, 40, 250), bounds }),
  ).toEqual({ left: 150, top: 348, side: 'below' })
})

test('[web-translate/R4-S1] With no room below, the popover goes above the whole selection', () => {
  const bounds = { left: 40, right: 340, top: 746, bottom: 790 }

  expect(
    placeTranslation({ ...popover, end: line(770, 40, 250), bounds }),
  ).toEqual({ left: 150, top: 702, side: 'above' })
})

test('[web-translate/R4-S1] A popover by words scrolled below the window stays inside it', () => {
  const end = line(1200)

  expect(placeTranslation({ ...popover, end, bounds: end })).toEqual({
    left: 200,
    top: 752,
    side: 'above',
  })
})

test('[web-translate/R4-S1] The popover stays inside the window at both sides', () => {
  const left = line(300, 10, 30)
  const right = line(300, 1200, 1279)

  expect(placeTranslation({ ...popover, end: left, bounds: left }).left).toBe(8)
  expect(placeTranslation({ ...popover, end: right, bounds: right }).left).toBe(
    1172,
  )
})

test('[web-translate/R4-S1] With no room above the words the popover stays below them, over the bar', () => {
  const end = line(20)

  expect(
    placeTranslation({ ...popover, barTop: 60, end, bounds: end }),
  ).toEqual({ left: 200, top: 44, side: 'below' })
})

test('[web-translate/R4-S1] A popover that fits on neither side stays inside the window', () => {
  const end = line(400)
  const tall = { ...popover, size: { width: 100, height: 700 } }

  expect(placeTranslation({ ...tall, end, bounds: end })).toEqual({
    left: 200,
    top: 92,
    side: 'below',
  })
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
  '[web-translate/R1-S22] The homework bar is the lower limit of the popover: $name',
  ({ top, expected, side }) => {
    const end = line(top)

    expect(
      placeTranslation({ ...popover, barTop: 736, end, bounds: end }),
    ).toEqual({ left: 200, top: expected, side })
  },
)

test('[web-translate/R1-S22] In the middle of the window the button is above the whole selection', () => {
  const bounds = { left: 40, right: 340, top: 300, bottom: 344 }

  // Its end is the end of the last line.
  expect(placeButton({ ...wide, end: line(324, 40, 250), bounds })).toEqual({
    left: 150,
    top: 256,
    side: 'above',
  })
})

test('[web-translate/R1-S22] With no room above, the button is below the end of the selection', () => {
  const bounds = { left: 40, right: 340, top: 20, bottom: 64 }

  expect(placeButton({ ...wide, end: line(44, 40, 250), bounds })).toEqual({
    left: 150,
    top: 68,
    side: 'below',
  })
})

test.each([
  { name: 'no bar', barTops: [], end: line(770), bounds: 20, top: 752 },
  { name: 'over the bar', barTops: [60], end: line(20), bounds: 20, top: 44 },
])(
  '[web-translate/R1-S22] With no room above and none below the button stays inside the window: $name',
  ({ barTops, end, bounds, top }) => {
    expect(
      placeButton({
        ...wide,
        barTops,
        end,
        bounds: { ...end, top: bounds },
      }),
    ).toEqual({ left: 200, top, side: 'below' })
  },
)

test.each([
  // The words are behind the highest bar: the button above them is not.
  { name: 'behind a bar', words: 760, barTops: [736, 700], top: 656 },
  { name: 'partly below the window', words: 800, barTops: [], top: 752 },
])(
  '[web-translate/R1-S22] A button above the words stays clear of the bars and inside the window: $name',
  ({ words, barTops, top }) => {
    const end = line(words)

    expect(placeButton({ ...wide, barTops, end, bounds: end })).toEqual({
      left: 200,
      top,
      side: 'above',
    })
  },
)

test('[web-translate/R1-S22] The button stays inside the window at both sides', () => {
  const left = line(300, 10, 30)
  const right = line(300, 1200, 1279)

  expect(placeButton({ ...wide, end: left, bounds: left }).left).toBe(8)
  expect(placeButton({ ...wide, end: right, bounds: right }).left).toBe(1172)
})

test('[web-translate/R1-S22] The button, not its hint, ends where the selection ends', () => {
  const end = line(300, 360, 474)
  const hinted = { ...wide, size: { width: 300, height: 40 }, lead: 100 }

  expect(placeButton({ ...hinted, end, bounds: end }).left).toBe(374)
  // The hint would leave the window: the whole box is kept in it.
  const right = line(300, 1100, 1200)
  expect(placeButton({ ...hinted, end: right, bounds: right }).left).toBe(972)
})

test.each([
  { name: 'the button alone', width: 100, left: 252 },
  { name: 'with a hint', width: 300, left: 52 },
])(
  '[web-translate/R1-S28] Below 64rem the button is docked at the inline end above the tab bar: $name',
  ({ width, left }) => {
    const end = line(300)

    expect(
      placeButton({
        ...phone,
        size: { width, height: 40 },
        lead: 100,
        end,
        bounds: end,
      }),
    ).toEqual({ left, top: 532, side: 'docked' })
  },
)

test.each([
  // The words reach the docked box: the button ends where the selection ends.
  {
    name: 'under the dock',
    words: line(520, 200, 330),
    width: 100,
    at: [230, 476],
  },
  // Words at the start side come within the gap of the box only with the hint.
  {
    name: 'under the hint',
    words: line(520, 10, 200),
    width: 300,
    at: [52, 476],
  },
  // Within the gap above the box.
  {
    name: 'within the gap',
    words: line(510, 200, 330),
    width: 100,
    at: [230, 466],
  },
  // Half behind the tab bar: still above the words, and higher than the dock.
  {
    name: 'half behind the tab bar',
    words: line(565, 200, 330),
    width: 100,
    at: [230, 521],
  },
])(
  '[web-translate/R1-S28] Words that meet the docked box move the button above them: $name',
  ({ words, width, at: [left, top] }) => {
    expect(
      placeButton({
        ...phone,
        size: { width, height: 40 },
        lead: 100,
        end: words,
        bounds: words,
      }),
    ).toEqual({ left, top, side: 'above' })
  },
)

test.each([
  { name: 'beside the box', words: line(520, 10, 200) },
  { name: 'the gap above the box', words: line(508, 200, 330) },
])(
  '[web-translate/R1-S28] Words that do not meet the docked box leave it docked: $name',
  ({ words }) => {
    expect(placeButton({ ...phone, end: words, bounds: words })).toEqual({
      left: 252,
      top: 532,
      side: 'docked',
    })
  },
)

test('[web-translate/R1-S28] With no room above the words the button stays docked', () => {
  const bounds = { left: 100, right: 330, top: 20, bottom: 560 }

  expect(placeButton({ ...phone, end: line(540, 100, 330), bounds })).toEqual({
    left: 252,
    top: 532,
    side: 'docked',
  })
})

test.each([
  { name: 'the homework bar', barTops: [500], top: 456 },
  { name: 'the highest of two bars', barTops: [540, 500], top: 456 },
  { name: 'a bar the box just fits above', barTops: [52], top: 8 },
  { name: 'a bar ridden up, over the next one', barTops: [20, 500], top: 456 },
  { name: 'a bar ridden up, over the tab bar', barTops: [51], top: 532 },
])(
  '[web-translate/R4-S2] Below 64rem the button is docked above the highest bar that fits: $name',
  ({ barTops, top }) => {
    const end = line(300)

    expect(placeButton({ ...phone, barTops, end, bounds: end })).toEqual({
      left: 252,
      top,
      side: 'docked',
    })
  },
)
