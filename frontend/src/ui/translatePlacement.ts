import { clampOverlayStart, type OverlayBounds } from './overlayPosition'

type Input = {
  // The last line of the selection, and the whole selection.
  end: OverlayBounds
  bounds: OverlayBounds
  size: { width: number; height: number }
  viewport: OverlayBounds
  gap: number
}

// Where the popover stands, from 64rem: below the selection's end, and above the selection when
// there is no room below. `barTop`, the top of the highest bottom bar, is the lower limit, so
// it goes above before it goes over the bar.
export function placeTranslation({
  end,
  bounds,
  size,
  viewport,
  barTop,
  gap,
}: Input & { barTop?: number }) {
  const left = clampOverlayStart(
    end.right - size.width,
    size.width,
    viewport.left,
    viewport.right,
  )
  const below = end.bottom + gap
  const above = bounds.top - gap - size.height
  // With no room above, the box stays in the window, over the bar.
  const floor =
    barTop === undefined
      ? viewport.bottom
      : Math.min(barTop - gap, viewport.bottom)
  if (below + size.height > floor && above >= viewport.top) {
    // An open popover may stand by words that are scrolled below the window.
    const top = clampOverlayStart(above, size.height, viewport.top, floor)
    return { left, top, side: 'above' }
  }
  const top = clampOverlayStart(
    below,
    size.height,
    viewport.top,
    viewport.bottom,
  )
  return { left, top, side: 'below' }
}

// Where the "Translate" button stands (web-translate R1-S22, R1-S28, R4-S2). From 64rem above
// the whole selection, clear of the bottom bars; with no room there, below its end. Below 64rem
// docked at the inline end above the tab bar and the highest bar, and above the selection when
// the words are under that place.
export function placeButton({
  end,
  bounds,
  size,
  viewport,
  tabBarTop,
  barTops,
  lead = size.width,
  wide,
  gap,
}: Input & {
  // The top edge of the phone tab bar, when there is one.
  tabBarTop?: number
  // The top edges of the shown sticky bottom bars of the page.
  barTops: number[]
  // The width of the part that ends where the selection ends; the whole box by default.
  lead?: number
  wide: boolean
}) {
  const left = clampOverlayStart(
    end.right - lead,
    size.width,
    viewport.left,
    viewport.right,
  )
  const above = bounds.top - gap - size.height
  if (wide) {
    if (above >= viewport.top) {
      const floor = Math.min(
        ...barTops.map((top) => top - gap),
        viewport.bottom,
      )
      const top = clampOverlayStart(above, size.height, viewport.top, floor)
      return { left, top, side: 'above' }
    }
    const top = clampOverlayStart(
      end.bottom + gap,
      size.height,
      viewport.top,
      viewport.bottom,
    )
    return { left, top, side: 'below' }
  }

  // A bar counts only while the docked box fits above it: the homework bar rides up at the end
  // of the page.
  const floor = Math.min(
    tabBarTop ?? viewport.bottom,
    ...barTops.filter((top) => top - gap - size.height >= viewport.top),
  )
  const dock = {
    left: viewport.right - size.width,
    top: Math.max(viewport.top, floor - gap - size.height),
  }
  const covered =
    bounds.right + gap > dock.left &&
    bounds.left - gap < viewport.right &&
    bounds.bottom + gap > dock.top &&
    bounds.top - gap < dock.top + size.height
  if (covered && above >= viewport.top) {
    // Words that meet the box end above its lower edge, so this is higher than the dock.
    return { left, top: above, side: 'above' }
  }
  return { ...dock, side: 'docked' }
}
