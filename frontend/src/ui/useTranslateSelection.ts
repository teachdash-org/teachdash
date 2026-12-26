import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { ITEM_ATTRIBUTE, OWN_UI_ATTRIBUTE } from './translateContext'
import {
  MARK_ATTRIBUTE,
  readSelection,
  type TranslatableSelection,
} from './translateText'

// Everything the press uses, taken when the button appears (web-translate R1-S20).
export type TranslateCapture = TranslatableSelection & { itemId: string }

// How long a selection has to rest before the button follows it; hiding waits as long, so a
// tap on the button that collapses the selection still presses it.
export const SETTLE_DELAY = 250

function readCapture(selection: Selection): TranslateCapture | null {
  if (selection.rangeCount === 0 || selection.isCollapsed) return null
  const read = readSelection(selection.getRangeAt(0))
  const item = read?.mark.closest(`[${ITEM_ATTRIBUTE}]`)
  return read && item
    ? { ...read, itemId: item.getAttribute(ITEM_ATTRIBUTE)! }
    : null
}

function sameCapture(a: TranslateCapture, b: TranslateCapture) {
  return (
    a.mark === b.mark &&
    a.selection === b.selection &&
    a.context === b.context &&
    a.range.compareBoundaryPoints(Range.START_TO_START, b.range) === 0 &&
    a.range.compareBoundaryPoints(Range.END_TO_END, b.range) === 0
  )
}

const elementOf = (node: Node | null) =>
  node instanceof Element ? node : (node?.parentElement ?? null)

/** Where focus goes when the button it would return to is gone: the item, never `<body>`. */
export function focusItem(itemId: string) {
  const item = Array.from(
    document.querySelectorAll<HTMLElement>(`[${ITEM_ATTRIBUTE}]`),
  ).find((frame) => frame.getAttribute(ITEM_ATTRIBUTE) === itemId)
  if (!item) return
  item.tabIndex = -1
  item.addEventListener('blur', () => item.removeAttribute('tabindex'), {
    once: true,
  })
  item.focus({ preventScroll: true })
}

/** Follows the document selection: what "Translate" is shown for. */
export function useTranslateSelection({
  button,
  panel,
  close,
}: {
  button: RefObject<HTMLButtonElement | null>
  panel: RefObject<{ capture: TranslateCapture } | null>
  close: () => void
}) {
  const [shown, setShown] = useState<TranslateCapture | null>(null)
  const current = useRef<TranslateCapture | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const pointerDown = useRef(false)
  // The selection whose button Escape or close removed: it stays away until another is made.
  const dismissed = useRef<TranslateCapture | null>(null)

  const show = useCallback((capture: TranslateCapture | null) => {
    current.current = capture
    setShown(capture)
  }, [])

  const apply = useCallback(() => {
    if (pointerDown.current) return
    const selection = document.getSelection()
    if (!selection) return
    if (
      elementOf(selection.anchorNode)?.closest(`[${OWN_UI_ATTRIBUTE}]`) != null
    ) {
      return
    }
    const next = readCapture(selection)
    if (next && dismissed.current && sameCapture(dismissed.current, next))
      return
    dismissed.current = null
    if (next) {
      // A new selection closes the panel of the one before.
      if (panel.current && !sameCapture(panel.current.capture, next)) close()
      if (!current.current || !sameCapture(current.current, next)) show(next)
    } else if (
      !panel.current &&
      !(button.current && document.activeElement === button.current)
    ) {
      show(null)
    }
  }, [button, panel, close, show])

  // Drops a pending change.
  const drop = useCallback(() => window.clearTimeout(timer.current), [])

  const settle = useCallback(() => {
    drop()
    timer.current = window.setTimeout(apply, SETTLE_DELAY)
  }, [apply, drop])

  // Escape and close of the panel remove the button too (web-translate R4-S4). Its words are
  // kept as dismissed only while they still read as selected: after a collapsed selection a
  // double click on the same word offers the button again (R4-S13).
  const dismiss = useCallback(
    (capture: TranslateCapture) => {
      const selection = document.getSelection()
      const now = selection && readCapture(selection)
      dismissed.current = now && sameCapture(now, capture) ? capture : null
      show(null)
      settle()
    },
    [show, settle],
  )

  useEffect(() => {
    // The last pointer press: on which label, and by what.
    let press: { label: Element | null; type: string } | undefined

    function onPointerDown(event: PointerEvent) {
      pointerDown.current = true
      const label = elementOf(event.target as Node)?.closest('label') ?? null
      press = { label, type: event.pointerType }
    }

    // A long press or a handle drag may end with `pointercancel` and no `pointerup`.
    function onPointerEnd() {
      pointerDown.current = false
      settle()
    }

    // A mouse drag that selects words of an option must not also pick it (R1-S18). Touch and
    // keyboard clicks pass, as does a click on the control itself.
    function onClick(event: MouseEvent) {
      const last = press
      press = undefined
      const target = elementOf(event.target as Node)
      const label = target?.closest('label')
      if (
        !label ||
        last?.label !== label ||
        last.type !== 'mouse' ||
        event.detail === 0 ||
        target!.closest('input, select, textarea') ||
        !(
          label.matches(`[${MARK_ATTRIBUTE}]`) ||
          label.querySelector(`[${MARK_ATTRIBUTE}]`)
        )
      ) {
        return
      }
      const selection = document.getSelection()
      if (
        selection &&
        !selection.isCollapsed &&
        (label.contains(selection.anchorNode) ||
          label.contains(selection.focusNode))
      ) {
        event.preventDefault()
      }
    }

    // A mouse selection leaves focus on the page or on a container of the words (a table's
    // scroll region in the marked text too), from where the next Tab may not reach the button:
    // it goes there instead, as from a formula of the marked text that is no tab stop (R4-S3).
    // From any other element that does not contain all the words, and with the panel open,
    // Tab stays native (R4-S12).
    function onTab(event: KeyboardEvent) {
      const capture = current.current
      const target = button.current
      const focused = document.activeElement
      if (
        event.shiftKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.defaultPrevented ||
        panel.current ||
        !capture ||
        !target ||
        // The range of words that left the page moves to an ancestor that stayed.
        !capture.mark.isConnected ||
        (focused &&
          !focused.contains(capture.range.commonAncestorContainer) &&
          !(
            focused.getAttribute('tabindex') === '-1' &&
            capture.mark.contains(focused)
          ))
      ) {
        return
      }
      target.focus({ preventScroll: true, focusVisible: true })
      // A button behind a modal dialog takes no focus: the key is not swallowed then.
      if (document.activeElement === target) event.preventDefault()
    }

    // Escape with only the button shown hides it (R4-S7). The panel takes its own.
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Tab') {
        onTab(event)
        return
      }
      const capture = current.current
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        panel.current ||
        !capture
      ) {
        return
      }
      dismissed.current = capture
      drop()
      if (button.current && document.activeElement === button.current) {
        focusItem(capture.itemId)
      }
      show(null)
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('selectionchange', settle)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerEnd, true)
    document.addEventListener('pointercancel', onPointerEnd, true)
    document.addEventListener('click', onClick, true)
    return () => {
      drop()
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('selectionchange', settle)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerEnd, true)
      document.removeEventListener('pointercancel', onPointerEnd, true)
      document.removeEventListener('click', onClick, true)
    }
  }, [settle, drop, show, button, panel])

  return { shown, settle, dismiss }
}
