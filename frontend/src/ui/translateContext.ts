import { createContext, type ReactNode } from 'react'

// What the marks below it are offered with: given a mark's id (the value of its
// `data-translate`), what is drawn after the marked element (the button, while the element holds
// the selection). The translate provider fills it for the item frame; `null` (no provider, or a
// place that offers nothing, such as a builder preview) leaves every element unmarked.
export const TranslateMarkContext = createContext<
  ((markId: string) => ReactNode) | null
>(null)
