import { useEffect, type RefObject } from 'react'
import { useIsWide } from './useIsWide'

/** The attribute of a shown sticky bottom bar, for what must not stand over it. */
export const BOTTOM_BAR_ATTRIBUTE = 'data-bottom-bar'

// While a sticky bottom bar is shown the document reserves its height (and the tab bar's below
// 64rem) at the bottom, so it covers no focused control (WCAG 2.4.11).
export function useReservedBottomBar(bar: RefObject<HTMLElement | null>) {
  const wide = useIsWide()

  useEffect(() => {
    const element = bar.current
    if (!element) return
    element.setAttribute(BOTTOM_BAR_ATTRIBUTE, '')
    const root = document.documentElement
    const reserve = () => {
      const height = `${element.offsetHeight}px`
      root.style.scrollPaddingBottom = wide
        ? height
        : `calc(${height} + var(--tabbar-occupied-height))`
    }
    reserve()
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(reserve)
        : undefined
    observer?.observe(element)
    return () => {
      observer?.disconnect()
      root.style.scrollPaddingBottom = ''
    }
  }, [bar, wide])
}
