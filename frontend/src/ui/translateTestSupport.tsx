import { act, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'
import type { Translation } from './TranslateProvider'
import { SETTLE_DELAY } from './useTranslateSelection'

// What the tests of the translate control share: jsdom lays nothing out, so the range
// rectangles and `ResizeObserver` are stubbed; selections are ranges followed by
// `selectionchange`, with fake timers for the settle delay.

export function stubLayout() {
  vi.useFakeTimers()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
}

export function restoreLayout() {
  document.getSelection()!.removeAllRanges()
  vi.useRealTimers()
  vi.unstubAllGlobals()
}

export const fakeTranslation = () => ({
  translate: vi.fn<Translation['translate']>(() => new Promise(() => {})),
  addToDictionary: vi.fn(),
  courseLanguage: 'en',
  nativeLanguage: 'ru',
})

/** The text node that holds `text`, and where. */
export function find(root: Node, text: string): [Text, number] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const at = node.data.indexOf(text)
    if (at >= 0) return [node, at]
  }
  throw new Error(`No text "${text}"`)
}

export function settle() {
  act(() => vi.advanceTimersByTime(SETTLE_DELAY))
}

/** Selects from the start of `from` to the end of `to`, and lets the selection rest. */
export function select(
  root: Node,
  from: string,
  toRoot: Node = root,
  to: string = from,
) {
  const [startNode, start] = find(root, from)
  const [endNode, end] = find(toRoot, to)
  const range = document.createRange()
  range.setStart(startNode, start)
  range.setEnd(endNode, end + to.length)
  // Ends given out of document order would select nothing and prove nothing.
  if (range.collapsed) throw new Error(`Nothing between "${from}" and "${to}"`)
  const selection = document.getSelection()!
  selection.removeAllRanges()
  selection.addRange(range)
  fireEvent(document, new Event('selectionchange'))
  settle()
}

export function collapse() {
  document.getSelection()!.removeAllRanges()
  fireEvent(document, new Event('selectionchange'))
  settle()
}
