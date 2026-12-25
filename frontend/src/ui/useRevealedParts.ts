import {
  useCallback,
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

// The sources that are state of their own: F, the part holding keyboard focus, and A, the
// part of the last action. S, the part of the selected item, is derived by the caller.
// `press` is no source: it keeps the head of a pointer press shown until its click.
type Sources = { focus?: string; action?: string; press?: string }

// Which part heads show their action lines (R9-S16 to R9-S29). From 64rem a head shows them
// when its part is in a source (S, F or A: at most three parts) or when the caller says it
// is always shown (its items are none, loading or failed); below 64rem every head shows them.
// A hidden head keeps its space, so showing or hiding it moves nothing.
export function useRevealedParts({
  wide,
  selectedPartId,
  selectedItemId,
}: {
  wide: boolean
  selectedPartId: string | undefined
  selectedItemId: string | undefined
}) {
  const [sources, setSources] = useState<Sources>({})

  // Scroll compensation: the chosen row stays when the untouched draft row of an earlier part
  // goes with the choice (R9-S49), and a pressed head button stays when the status banner
  // above the list goes. The element's top is measured before the change; in a layout effect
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
    const held = anchor.current
    if (!held) return
    anchor.current = null
    // An old measurement is of a change that never came.
    if (performance.now() - held.at > 500 || !held.element.isConnected) return
    const shift = held.element.getBoundingClientRect().top - held.top
    if (shift !== 0) window.scrollBy({ top: shift, behavior: 'instant' })
  }, [selectedItemId, sources.action])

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

  // Focus entering a part: F is that part only when the browser shows a focus ring on the
  // target (`:focus-visible`), so a mouse down never reveals a head (R9-S28).
  function onFocus(event: FocusEvent) {
    const partId = partOf(event.target)
    if (partId === undefined) return
    change({
      focus: event.target.matches(':focus-visible') ? partId : undefined,
    })
  }

  // A pointer press on the buttons of a head keeps that head shown until its click has
  // landed: the press may drop F (the button takes focus with no ring, or, in Safari, none
  // at all), and the head must stay under the pointer (R9-S40). The press changes no source,
  // so no other head goes before the click (R9-S41); the click's own action marks A, and a
  // press that the page ignores changes nothing (R3-S26).
  function onPointerDown(event: PointerEvent) {
    if (!(event.target instanceof Element)) return
    if (!event.target.closest('[data-head-actions]')) return
    const partId = partOf(event.target)
    if (partId === undefined) return
    setSources((current) => ({ ...current, press: partId }))
    // After the click (its handlers have run) or a cancelled press.
    const release = () => {
      window.removeEventListener('click', release)
      window.removeEventListener('pointercancel', release)
      setSources((current) =>
        current.press === partId ? { ...current, press: undefined } : current,
      )
    }
    window.addEventListener('click', release)
    window.addEventListener('pointercancel', release)
  }

  // Focus leaving the parts clears F; focus moving into a part (also another one) is
  // settled by its own focus event, so the buttons about to take focus stay shown.
  function onBlur(event: FocusEvent) {
    if (partOf(event.relatedTarget) !== undefined) return
    change({ focus: undefined })
  }

  function isRevealed(partId: string, always: boolean) {
    if (!wide || always) return true
    return (
      partId === sources.focus ||
      partId === sources.action ||
      partId === sources.press ||
      partId === selectedPartId
    )
  }

  return {
    isRevealed,
    markAction,
    holdPosition,
    listProps: { onFocus, onBlur, onPointerDown },
  }
}
