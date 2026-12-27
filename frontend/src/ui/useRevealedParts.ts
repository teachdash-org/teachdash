import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from 'react'

// `PartHead` marks its item with `data-part-id`: that tells which part an element is in.
function partOf(element: EventTarget | null): string | undefined {
  if (!(element instanceof Element)) return undefined
  return (
    element.closest('[data-part-id]')?.getAttribute('data-part-id') ?? undefined
  )
}

// F: a part whose focused element shows a ring, or is one of its head's own buttons, with a
// ring or without (a press the page ignores leaves focus there).
function focusedPartOf(element: EventTarget | null): string | undefined {
  if (!(element instanceof Element)) return undefined
  const counts =
    element.matches(':focus-visible') ||
    element.closest('[data-head-actions]') !== null
  return counts ? partOf(element) : undefined
}

// The parts whose head is shown now, read from the page: that also takes in a head shown
// only because its part is empty, loading or failed.
function partsShown(list: Element) {
  return new Set(
    [...list.querySelectorAll('[data-part-id]')]
      .filter(
        (part) =>
          !part.querySelector('[data-head-actions][aria-hidden="true"]'),
      )
      .map(partOf),
  )
}

// The sources that are state of their own: F, the part holding keyboard focus, and A, the
// part of the last action. S, the part of the selected item, is derived by the caller.
type Sources = { focus?: string; action?: string }

// Which part heads show their action lines (R9-S16 to R9-S29). From 64rem a head shows them
// when its part is in a source (S, F or A: at most three parts) or when the caller says it
// is always shown (its items are none, loading or failed); below 64rem every head shows them.
// A hidden head keeps its space, so showing or hiding it moves nothing.
export function useRevealedParts({
  wide,
  selectedPartId,
  selectedItemId,
  layoutState,
}: {
  wide: boolean
  selectedPartId: string | undefined
  selectedItemId: string | undefined
  // Changes with what else moves the heads (a show or hide of a part, R28-S11).
  layoutState?: string
}) {
  const [sources, setSources] = useState<Sources>({})
  // While the primary pointer button is down in the parts: the heads shown when it went down
  // stay shown, and focus changes leave F alone. The ref holds how to drop the press, as
  // focus events have to see it at once.
  const [held, setHeld] = useState<ReadonlySet<string | undefined>>()
  const stopPress = useRef<() => void>(null)
  useEffect(() => () => stopPress.current?.(), [])

  // Scroll compensation: the chosen row stays when the untouched draft row of an earlier part
  // goes with the choice (R9-S49), and a pressed head button stays when the status banner
  // above the list goes, or when the parts' hidden state changes what is around it: the
  // "Show all" row, the mark, the button's label (R28-S11). The element's top is measured before the change; in a layout effect
  // (after layout, before paint) the window scrolls by what it moved, as far as the document
  // allows.
  const anchor = useRef<{ element: Element; top: number; at: number }>(null)

  const holdPosition = useCallback((element: Element | null) => {
    if (!element?.closest('[data-part-id]')) return
    anchor.current = {
      element,
      top: element.getBoundingClientRect().top,
      at: performance.now(),
    }
  }, [])

  useLayoutEffect(() => {
    const measured = anchor.current
    if (!measured) return
    anchor.current = null
    const { element, top, at } = measured
    // An old measurement is of a change that never came.
    if (performance.now() - at > 500 || !element.isConnected) return
    const shift = element.getBoundingClientRect().top - top
    if (shift !== 0) window.scrollBy({ top: shift, behavior: 'instant' })
  }, [selectedItemId, sources.action, layoutState])

  const change = useCallback((patch: Sources) => {
    setSources((current) =>
      Object.entries(patch).every(
        ([key, value]) => current[key as keyof Sources] === value,
      )
        ? current
        : { ...current, ...patch },
    )
  }, [])

  // A is the part of an item added, moved or deleted, a part renamed or moved, and also of
  // a part whose "Rename" or "Delete" dialog opens or whose "Up" or "Down" is pressed.
  const markAction = useCallback(
    (partId: string) => {
      holdPosition(document.activeElement)
      change({ action: partId })
    },
    [change, holdPosition],
  )

  // Focus entering a part: a mouse down on a row never reveals a head (R9-S28).
  function onFocus(event: FocusEvent) {
    if (stopPress.current || partOf(event.target) === undefined) return
    change({ focus: focusedPartOf(event.target) })
  }

  // A press holds the heads until its click has landed, so a pressed button stays under the
  // pointer (R9-S40, R9-S41). It ends without a click on a cancel, a context menu, or a
  // release that brings none (R9-S48); F is then read from the focused element.
  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return
    stopPress.current?.()
    const { pointerId } = event
    let noClick: number | undefined

    function stop() {
      window.clearTimeout(noClick)
      window.removeEventListener('click', end)
      window.removeEventListener('contextmenu', end)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('pointerup', onUp)
      stopPress.current = null
    }
    function end() {
      stop()
      setHeld(undefined)
      change({ focus: focusedPartOf(document.activeElement) })
    }
    function onCancel(cancel: globalThis.PointerEvent) {
      if (cancel.pointerId === pointerId) end()
    }
    // On touch the click may come well after the release.
    function onUp(up: globalThis.PointerEvent) {
      if (up.pointerId === pointerId) noClick = window.setTimeout(end, 500)
    }

    // Bubble phase: the page's click handlers have run.
    window.addEventListener('click', end)
    window.addEventListener('contextmenu', end)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('pointerup', onUp)
    stopPress.current = stop
    setHeld(partsShown(event.currentTarget))
  }

  // Focus leaving the parts clears F; focus moving into a part (also another one) is
  // settled by its own focus event, so the buttons about to take focus stay shown.
  function onBlur(event: FocusEvent) {
    if (stopPress.current || partOf(event.relatedTarget) !== undefined) return
    // The window losing focus: the element keeps it, so its head must not hide.
    if (!event.relatedTarget && document.activeElement === event.target) return
    change({ focus: undefined })
  }

  function isRevealed(partId: string, always: boolean) {
    if (!wide || always) return true
    return (
      partId === sources.focus ||
      partId === sources.action ||
      partId === selectedPartId ||
      held?.has(partId) === true
    )
  }

  return {
    isRevealed,
    markAction,
    holdPosition,
    listProps: { onFocus, onBlur, onPointerDown },
  }
}
