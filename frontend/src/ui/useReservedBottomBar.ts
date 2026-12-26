import { useEffect, type RefObject } from 'react'
import { useIsWide } from './useIsWide'

/** The attribute of a shown sticky bottom bar, for what must not stand over it. */
export const BOTTOM_BAR_ATTRIBUTE = 'data-bottom-bar'

// The sum of all shown bars, plus the tab bar's below 64rem.
export function reserveBottomBars(wide: boolean) {
  const bars = [
    ...document.querySelectorAll<HTMLElement>(`[${BOTTOM_BAR_ATTRIBUTE}]`),
  ]
  const height = `${bars.reduce((sum, bar) => sum + bar.offsetHeight, 0)}px`
  const style = document.documentElement.style
  if (bars.length === 0) style.scrollPaddingBottom = ''
  else {
    style.scrollPaddingBottom = wide
      ? height
      : `calc(${height} + var(--tabbar-occupied-height))`
  }
}

// While a sticky or fixed bottom bar is shown the document reserves its height (and the tab
// bar's below 64rem) at the bottom, so it covers no focused control (WCAG 2.4.11). A bar
// that is always rendered passes `shown` while it has nothing to show.
export function useReservedBottomBar(
  bar: RefObject<HTMLElement | null>,
  shown = true,
) {
  const wide = useIsWide()

  useEffect(() => {
    const element = bar.current
    if (!element || !shown) return
    element.setAttribute(BOTTOM_BAR_ATTRIBUTE, '')
    const reserve = () => reserveBottomBars(wide)
    reserve()
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(reserve)
        : undefined
    observer?.observe(element)
    return () => {
      observer?.disconnect()
      element.removeAttribute(BOTTOM_BAR_ATTRIBUTE)
      reserve()
    }
  }, [bar, wide, shown])
}
