import { clampOverlayStart, type OverlayBounds } from './overlayPosition'

type Input = {
  // The last line of the selection, and the whole selection.
  end: OverlayBounds
  bounds: OverlayBounds
  size: { width: number; height: number }
  viewport: OverlayBounds
  // The top edge of the phone tab bar, when there is one.
  tabBarTop?: number
  // The top edge of a sticky bottom bar of the page (the homework bar), while it is on screen.
  barTop?: number
  // The width of the part that ends where the selection ends; the whole box by default.
  lead?: number
  wide: boolean
  gap: number
}

// Where the "Translate" button and the popover stand (web-translate R1-S22): below the
// selection's end. From 64rem they go above the selection when there is no room below; below
// 64rem never, and they stay above the tab bar. From 64rem a bottom bar is the lower limit
// too, so they go above the selection before they go over it.
export function placeTranslation({
  end,
  bounds,
  size,
  viewport,
  tabBarTop,
  barTop,
  lead = size.width,
  wide,
  gap,
}: Input) {
  const left = clampOverlayStart(
    end.right - lead,
    size.width,
    viewport.left,
    viewport.right,
  )
  const below = end.bottom + gap
  const limit = wide ? viewport.bottom : (tabBarTop ?? viewport.bottom)
  const above = bounds.top - gap - size.height
  // With no room above, the box stays in the window, over the bar.
  const floor =
    barTop === undefined ? limit : Math.min(barTop - gap, viewport.bottom)
  if (wide && below + size.height > floor && above >= viewport.top) {
    // An open popover may stand by words that are scrolled below the window.
    const top = clampOverlayStart(above, size.height, viewport.top, floor)
    return { left, top, side: 'above' }
  }
  const top = clampOverlayStart(below, size.height, viewport.top, limit)
  return { left, top, side: 'below' }
}
