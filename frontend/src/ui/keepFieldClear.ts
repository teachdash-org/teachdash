import { useEffect, useRef, type FocusEvent, type RefObject } from 'react'

// WebKit reveals a focused field with its own scroll a moment after the focus, ignoring the
// `scroll-padding` that reserves the tab bar and a sticky bar: a field behind them stays hidden
// (R10-S9) or lands clipped. Scrolling it once, at the focus and before that reveal, finds it
// in view and leaves it there; `nearest` honours the reserve and moves nothing when the field
// is already clear.
function keepFieldClear(event: FocusEvent<HTMLElement>) {
  const field = event.target
  if (
    field instanceof HTMLInputElement ||
    field instanceof HTMLTextAreaElement ||
    field instanceof HTMLSelectElement
  ) {
    // The box of a radio or a checkbox is only the first line of its row: reveal the whole row.
    const row =
      field instanceof HTMLInputElement &&
      (field.type === 'radio' || field.type === 'checkbox')
        ? field.closest('label')
        : null
    ;(row ?? field).scrollIntoView({ block: 'nearest' })
  }
}

// `keepFieldClear` for the fields inside `rootRef`, except where the page must stay where it
// is. `releaseEvents` are the document events that end a press; it is a constant of the module
// that passes it.
export function useKeepFieldClear(
  rootRef: RefObject<HTMLElement | null>,
  releaseEvents: readonly (
    'pointerup' | 'pointercancel' | 'click' | 'keydown'
  )[],
  enabled = true,
) {
  // The field that lost the focus because the window or the tab did: when it gets the focus
  // back the page stays where the person left it. It is recorded when the window blurs, while
  // the field still holds the focus: `document.hasFocus()` inside the field's own blur differs
  // by browser.
  const lostWithWindow = useRef<EventTarget | null>(null)
  // A press that is under way: the focus it gives a field must not scroll the page before
  // the click lands.
  const pressing = useRef(false)
  useEffect(() => {
    if (!enabled) return
    function recordField() {
      const active = document.activeElement
      lostWithWindow.current =
        active && rootRef.current?.contains(active) ? active : null
    }
    function onHidden() {
      if (document.visibilityState === 'hidden') recordField()
    }
    function release() {
      pressing.current = false
    }
    window.addEventListener('blur', recordField)
    document.addEventListener('visibilitychange', onHidden)
    releaseEvents.forEach((type) =>
      document.addEventListener(type, release, true),
    )
    return () => {
      window.removeEventListener('blur', recordField)
      document.removeEventListener('visibilitychange', onHidden)
      releaseEvents.forEach((type) =>
        document.removeEventListener(type, release, true),
      )
    }
  }, [enabled, releaseEvents, rootRef])
  return {
    onFocus(event: FocusEvent<HTMLElement>) {
      const returning = lostWithWindow.current === event.target
      lostWithWindow.current = null
      if (!returning && !pressing.current) keepFieldClear(event)
    },
    onPointerDown() {
      pressing.current = true
      lostWithWindow.current = null
    },
    onKeyDown() {
      pressing.current = false
    },
  }
}
