import { watchOverlayPosition, type OverlayBounds } from './overlayPosition'
import { OWN_UI_ATTRIBUTE } from './translateContext'
import { placeButton, placeTranslation } from './translatePlacement'
import { BOTTOM_BAR_ATTRIBUTE } from './useReservedBottomBar'
import type { TranslateCapture } from './useTranslateSelection'

// `rect` grown by the fields that overlap it vertically: in a line with a field the gap is
// kept from the field too (web-translate R1-S30).
function withFields(rect: OverlayBounds, fields: DOMRect[]) {
  let { top, bottom } = rect
  for (const field of fields) {
    if (field.top < rect.bottom && field.bottom > rect.top) {
      top = Math.min(top, field.top)
      bottom = Math.max(bottom, field.bottom)
    }
  }
  return { left: rect.left, right: rect.right, top, bottom }
}

// The fields of the marked text's line, without our own button that stands there too.
function fieldsBy(mark: Element) {
  return [
    ...(mark.parentElement?.querySelectorAll(
      'input, select, textarea, button',
    ) ?? []),
  ]
    .filter((field) => !field.closest(`[${OWN_UI_ATTRIBUTE}]`))
    .map((field) => field.getBoundingClientRect())
}

/** Keeps `float` by the captured selection: the button, and the popover from 64rem. With
 * `stays` it is not given up while the words are out of sight. The popover gives its button as
 * `clearOf` and stands beyond it, so the two never overlap; without `clearOf`, `float` is the
 * button, which has a placement of its own. */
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
  const watch = () =>
    watchOverlayPosition(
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
        const fields = fieldsBy(mark)
        const end = withFields(lastLine ?? anchor, fields)
        const bounds = withFields(anchor, fields)
        // The highest of the shown bars is the lower limit.
        const barTops = [
          ...document.querySelectorAll(`[${BOTTOM_BAR_ATTRIBUTE}]`),
        ]
          .map((bar) => bar.getBoundingClientRect())
          .filter((bar) => bar.height && bar.bottom > 0)
          .map((bar) => bar.top)
        const gap = parseFloat(getComputedStyle(float).rowGap) || 0
        let placement
        if (clearOf) {
          // A button that is gone, or not shown where it stands, takes no room.
          const other = clearOf.closest('[data-side]')
            ? clearOf.getBoundingClientRect()
            : undefined
          const taken = other?.height ? other : undefined
          if (taken) {
            end.bottom = Math.max(end.bottom, taken.bottom)
            bounds.top = Math.min(bounds.top, taken.top)
          }
          placement = placeTranslation({
            end,
            bounds,
            size: box,
            viewport,
            barTop: barTops.length ? Math.min(...barTops) : undefined,
            gap,
          })
        } else {
          // The button's hint runs on past the selection's end.
          const lead = float
            .querySelector('[data-translate-lead]')
            ?.getBoundingClientRect().width
          placement = placeButton({
            end,
            bounds,
            size: box,
            viewport,
            tabBarTop: tabBar ? root.clientHeight - tabBar : undefined,
            barTops,
            lead: lead || undefined,
            wide,
            gap,
          })
        }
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
  let stop = watch()
  // A bottom bar that appears, goes or changes its height rewrites the root's
  // `scroll-padding-bottom` (`reserveBottomBars`): the box is placed again, with no scroll
  // (web-translate R1-S29). Placing writes nothing to the root, so this cannot loop.
  const bars = new MutationObserver(() => {
    stop()
    stop = watch()
  })
  bars.observe(document.documentElement, { attributeFilter: ['style'] })
  return () => {
    bars.disconnect()
    stop()
  }
}
