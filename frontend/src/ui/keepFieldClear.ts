import { useEffect, useRef, type FocusEvent, type RefObject } from 'react'
import { BOTTOM_BAR_ATTRIBUTE } from './useReservedBottomBar'

// The release events of a student's page: a press that is under way ends at its click, or at
// a key: a touch gives the focus after `pointerup`.
export const TOUCH_RELEASE_EVENTS = [
  'click',
  'pointercancel',
  'keydown',
] as const

// WebKit reveals a focused field with its own scroll a moment after the focus, ignoring the
// `scroll-padding` that reserves the tab bar and a sticky bar: a field behind them stays hidden
// (R10-S9) or lands clipped. Scrolling it once, at the focus and before that reveal, finds it
// in view and leaves it there; `nearest` honours the reserve and moves nothing when the field
// is already clear.
function scrollClear(target: HTMLElement) {
  // The box of a radio or a checkbox is only the first line of its row: reveal the whole row.
  const row =
    target instanceof HTMLInputElement &&
    (target.type === 'radio' || target.type === 'checkbox')
      ? target.closest('label')
      : null
  // jsdom has no `scrollIntoView`.
  ;(row ?? target).scrollIntoView?.({ block: 'nearest' })
}

function isField(target: EventTarget) {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

// Keep in step with the `scroll-margin-block` rule of `HomeworkLayout.module.css`.
const CONTROLS =
  'a[href], button, input, select, textarea, summary, audio[controls], video, iframe, [tabindex]:not([tabindex="-1"])'

// Scrolling the document cannot move such a box, so it would only jump the page.
function isPinned(target: Element, root: Element) {
  for (
    let node: Element | null = target;
    node && node !== root;
    node = node.parentElement
  ) {
    const { position } = getComputedStyle(node)
    if (position === 'sticky' || position === 'fixed') return true
  }
  return false
}

function overlaps(a: DOMRect, b: DOMRect) {
  return (
    a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left
  )
}

// A bottom bar that appears can stand over the control that has the focus inside `root`: it
// is scrolled clear, once (web-live-lesson R4-S22). Not one that no bar covers (it may be
// scrolled out of view on purpose), not `main`, not one in a pinned box, and nothing under a
// modal dialog.
export function revealCoveredFocus(root: Element) {
  const target = document.activeElement
  if (
    !(target instanceof HTMLElement) ||
    !root.contains(target) ||
    target.tagName === 'MAIN' ||
    document.querySelector('dialog[open]') ||
    isPinned(target, root)
  ) {
    return
  }
  const box = target.getBoundingClientRect()
  const bars = [...document.querySelectorAll(`[${BOTTOM_BAR_ATTRIBUTE}]`)]
  if (bars.some((bar) => overlaps(box, bar.getBoundingClientRect()))) {
    scrollClear(target)
  }
}

// Scrolls the focused field inside `rootRef`, or with `targets: 'controls'` any focused control,
// into the clear, except where the page must stay where it is. `releaseEvents` are the document
// events that end a press; it is a constant of the module that passes it.
export function useKeepFieldClear(
  rootRef: RefObject<HTMLElement | null>,
  releaseEvents: readonly (
    'pointerup' | 'pointercancel' | 'click' | 'keydown'
  )[],
  enabled = true,
  targets: 'fields' | 'controls' = 'fields',
) {
  // The field that lost the focus because the window or the tab did: when it gets the focus
  // back the page stays where the person left it. It is recorded when the window blurs, while
  // the field still holds the focus: `document.hasFocus()` inside the field's own blur differs
  // by browser.
  const lostWithWindow = useRef<EventTarget | null>(null)
  // A press that is under way: the focus it gives a field must not scroll the page before
  // the click lands.
  const pressing = useRef(false)
  // The last input was a pointer: a control that a tap makes a script focus, long after the
  // press ended, must not move the page either. A field is scrolled to all the same.
  const byPointer = useRef(false)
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
    function onPointer() {
      byPointer.current = true
    }
    function onKey() {
      byPointer.current = false
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', recordField)
    document.addEventListener('visibilitychange', onHidden)
    releaseEvents.forEach((type) =>
      document.addEventListener(type, release, true),
    )
    return () => {
      window.removeEventListener('blur', recordField)
      document.removeEventListener('visibilitychange', onHidden)
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey, true)
      releaseEvents.forEach((type) =>
        document.removeEventListener(type, release, true),
      )
    }
  }, [enabled, releaseEvents, rootRef])
  return {
    onFocus(event: FocusEvent<HTMLElement>) {
      const returning = lostWithWindow.current === event.target
      lostWithWindow.current = null
      if (returning || pressing.current) return
      const { target, currentTarget } = event
      const field = isField(target)
      if (targets === 'fields') {
        if (field) scrollClear(target)
      } else if (
        target.matches(CONTROLS) &&
        (field || !byPointer.current) &&
        !isPinned(target, currentTarget)
      ) {
        scrollClear(target)
      }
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
