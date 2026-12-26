// A region of a page, in integer stored pixels of that page. Nothing here is in CSS pixels,
// so a resize of the window or a zoom needs no work.
export type Point = { x: number; y: number }
export type Size = { width: number; height: number }
export type Rect = {
  left: number
  top: number
  width: number
  height: number
}
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

// The server refuses a region with a shorter side.
export const MIN_SIDE = 32

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

// `box` is the drawn image in the same client coordinates as `client`.
export function pagePoint(
  client: Point,
  box: Size & { left: number; top: number },
  page: Size,
): Point {
  const at = (offset: number, drawn: number, side: number) =>
    clamp(Math.round((offset / drawn) * side), 0, side)
  return {
    x: at(client.x - box.left, box.width, page.width),
    y: at(client.y - box.top, box.height, page.height),
  }
}

export function rectFromCorners(a: Point, b: Point): Rect {
  return {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

export function moveRect(rect: Rect, dx: number, dy: number, page: Size): Rect {
  return {
    ...rect,
    left: clamp(rect.left + dx, 0, page.width - rect.width),
    top: clamp(rect.top + dy, 0, page.height - rect.height),
  }
}

// Past the opposite edge the rectangle turns over.
export function resizeByHandle(
  rect: Rect,
  handle: Handle,
  point: Point,
  page: Size,
): Rect {
  const x = clamp(point.x, 0, page.width)
  const y = clamp(point.y, 0, page.height)
  return rectFromCorners(
    {
      x: handle.includes('w') ? x : rect.left,
      y: handle.includes('n') ? y : rect.top,
    },
    {
      x: handle.includes('e') ? x : rect.left + rect.width,
      y: handle.includes('s') ? y : rect.top + rect.height,
    },
  )
}

// The keys move the right and the bottom edge only. A side under the minimum does not shrink.
export function resizeByStep(
  rect: Rect,
  dx: number,
  dy: number,
  page: Size,
): Rect {
  const side = (length: number, step: number, room: number) => {
    if (step > 0) return Math.min(length + step, room)
    if (step < 0) return Math.max(length + step, Math.min(length, MIN_SIDE))
    return length
  }
  return {
    left: rect.left,
    top: rect.top,
    width: side(rect.width, dx, page.width - rect.left),
    height: side(rect.height, dy, page.height - rect.top),
  }
}

export function handlePoints(rect: Rect): [Handle, Point][] {
  const { left, top } = rect
  const right = left + rect.width
  const bottom = top + rect.height
  const x = left + rect.width / 2
  const y = top + rect.height / 2
  return [
    ['nw', { x: left, y: top }],
    ['n', { x, y: top }],
    ['ne', { x: right, y: top }],
    ['e', { x: right, y }],
    ['se', { x: right, y: bottom }],
    ['s', { x, y: bottom }],
    ['sw', { x: left, y: bottom }],
    ['w', { x: left, y }],
  ]
}

// The nearest handle within `radius` (page pixels), else whether the point is in the region.
export function hitTest(
  rect: Rect,
  point: Point,
  radius: number,
): Handle | 'inside' | 'outside' {
  let nearest: Handle | undefined
  let best = radius
  for (const [handle, at] of handlePoints(rect)) {
    const distance = Math.hypot(point.x - at.x, point.y - at.y)
    if (distance <= best) {
      nearest = handle
      best = distance
    }
  }
  if (nearest) return nearest
  const inside =
    point.x >= rect.left &&
    point.x <= rect.left + rect.width &&
    point.y >= rect.top &&
    point.y <= rect.top + rect.height
  return inside ? 'inside' : 'outside'
}

// The region the keyboard starts with: in the middle, inside the page however short it is.
export function centredRect(page: Size): Rect {
  const height = Math.max(MIN_SIDE, Math.round(page.height / 4))
  return {
    left: Math.round(page.width / 4),
    top: Math.min(Math.round((3 * page.height) / 8), page.height - height),
    width: Math.round(page.width / 2),
    height,
  }
}

// Of a region, or of a whole page.
export function tooSmall({ width, height }: Size): boolean {
  return width < MIN_SIDE || height < MIN_SIDE
}

// One arrow press, in page pixels.
export function keyStep(page: Size): Point {
  const step = (side: number) => Math.max(1, Math.round(side / 100))
  return { x: step(page.width), y: step(page.height) }
}

// The rectangle of the request. The server rounds each edge back to a whole pixel, so it
// gets exactly these pixels.
export function toFractions(rect: Rect, page: Size) {
  return {
    x: rect.left / page.width,
    y: rect.top / page.height,
    width: rect.width / page.width,
    height: rect.height / page.height,
  }
}

// Whole percentages of the page, for the announcement.
export function toPercent(rect: Rect, page: Size) {
  const percent = (part: number, side: number) =>
    Math.round((part / side) * 100)
  return {
    x: percent(rect.left, page.width),
    y: percent(rect.top, page.height),
    width: percent(rect.width, page.width),
    height: percent(rect.height, page.height),
  }
}
