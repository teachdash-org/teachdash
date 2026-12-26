import { useCallback, useSyncExternalStore } from 'react'

// The builder's 80rem split: the lesson tree sits in place from here up, and is a drawer
// from 64rem (the rail split of `useIsWide`) to here.
export const TREE_IN_PLACE_QUERY = '(min-width: 80rem)'

// A window so small that a fixed bar would leave no room for the page, as at 400% zoom
// (web-live-lesson R4-S31).
export const SHORT_NARROW_QUERY = '(width < 40rem) and (max-height: 30rem)'

/** True while the query matches; false where `matchMedia` is missing. */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(
    subscribe,
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia(query).matches,
    () => false,
  )
}
