import { watchOverlayPosition } from './overlayPosition'
import { placeTranslation } from './translatePlacement'
import type { TranslateCapture } from './useTranslateSelection'

/** Keeps `float` by the captured selection: the button, and the popover from 64rem. With
 * `stays` it is not given up while the words are out of sight. */
export function watchSelectionPosition(
  { mark, range }: TranslateCapture,
  float: HTMLElement,
  wide: boolean,
  stays?: boolean,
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
      const placement = placeTranslation({
        end: lastLine ?? anchor,
        bounds: anchor,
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
