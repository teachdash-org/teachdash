import { watchOverlayPosition } from './overlayPosition'
import { placeTranslation } from './translatePlacement'
import { BOTTOM_BAR_ATTRIBUTE } from './useReservedBottomBar'
import type { TranslateCapture } from './useTranslateSelection'

/** Keeps `float` by the captured selection: the button, and the popover from 64rem. With
 * `stays` it is not given up while the words are out of sight. The popover gives its button as
 * `clearOf` and stands beyond it, so the two never overlap. */
export function watchSelectionPosition(
  { mark, range }: TranslateCapture,
  float: HTMLElement,
  wide: boolean,
  stays?: boolean,
  clearOf?: HTMLElement,
) {
  // The words may be gone (the item was read again): the last rectangles stay.
  let last: DOMRect | undefined
  let lastLine: DOMRect | undefined
  const anchor = {
    getBoundingClientRect() {
      const rect = range.getBoundingClientRect()
      if (rect.width || rect.height) last = rect
      return last ?? rect
    },
    get parentElement() {
      return mark.isConnected ? (mark as HTMLElement) : null
    },
  }
  return watchOverlayPosition(
    anchor,
    float,
    ({ anchor, viewport }) => {
      const lines = range.getClientRects()
      lastLine = lines[lines.length - 1] ?? lastLine
      const box = float.getBoundingClientRect()
      const root = document.documentElement
      const tabBar = parseFloat(
        getComputedStyle(root).getPropertyValue('--tabbar-occupied-height'),
      )
      const end = lastLine ?? anchor
      // A button that is gone, or not shown where it stands, takes no room.
      const other = clearOf?.closest('[data-side]')
        ? clearOf.getBoundingClientRect()
        : undefined
      const taken = other?.height ? other : undefined
      // The highest of the shown bars.
      const barTops = [
        ...document.querySelectorAll(`[${BOTTOM_BAR_ATTRIBUTE}]`),
      ]
        .map((bar) => bar.getBoundingClientRect())
        .filter((bar) => bar.height && bar.bottom > 0)
        .map((bar) => bar.top)
      // The button's hint runs on past the selection's end.
      const lead = float
        .querySelector('[data-translate-lead]')
        ?.getBoundingClientRect().width
      const placement = placeTranslation({
        barTop: barTops.length ? Math.min(...barTops) : undefined,
        lead: lead || undefined,
        end: taken
          ? {
              left: end.left,
              right: end.right,
              top: end.top,
              bottom: Math.max(end.bottom, taken.bottom),
            }
          : end,
        bounds: taken
          ? {
              left: anchor.left,
              right: anchor.right,
              top: Math.min(anchor.top, taken.top),
              bottom: anchor.bottom,
            }
          : anchor,
        size: box,
        viewport,
        tabBarTop: tabBar ? root.clientHeight - tabBar : undefined,
        wide,
        gap: parseFloat(getComputedStyle(float).rowGap) || 0,
      })
      // An ancestor may be the containing block of a fixed box: take its origin off.
      if (box.width) {
        placement.left -= box.left - (parseFloat(float.style.left) || 0)
        placement.top -= box.top - (parseFloat(float.style.top) || 0)
      }
      return placement
    },
    undefined,
    undefined,
    stays,
  )
}
