import type { FocusEvent } from 'react'

// In the two-column editor the preview is sticky. When it is taller than the pane, the
// browser's own scroll to a focused control in the stuck preview stops short and leaves the
// control outside the window (WCAG 2.4.11). The handlers below, for the preview's root, scroll
// the pane as far as the preview has to move for the control to be in view. Nothing moves when
// the control is in view, on a pointer press, or where the preview is not sticky (one column,
// phones). The preview's previous sibling is the form column and their parent is the grid.

// A pointer press that is under way, the click it ends in included.
let pressing = false
// The control that kept the focus when the window or the tab lost it.
let lostWithWindow: EventTarget | null = null

function stopListening() {
  window.removeEventListener('pointerup', release, true)
  window.removeEventListener('pointercancel', release, true)
  window.removeEventListener('keydown', onKeyDown, true)
}

// A key ends a press whose end never came (a context menu can take `pointerup`), at once: the
// Tab of this key moves the focus before any timer runs.
function onKeyDown() {
  stopListening()
  pressing = false
}

function release() {
  stopListening()
  // A label focuses its control on the click, which follows `pointerup` in the same task.
  setTimeout(() => {
    pressing = false
  })
}

function onPointerDown() {
  pressing = true
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
  window.addEventListener('keydown', onKeyDown, true)
}

function onBlur(event: FocusEvent) {
  lostWithWindow = document.activeElement === event.target ? event.target : null
}

function onFocus(event: FocusEvent<HTMLElement>) {
  const returning = lostWithWindow === event.target
  lostWithWindow = null
  if (returning || pressing) return
  const preview = event.currentTarget
  const form = preview.previousElementSibling
  const grid = preview.parentElement
  const pane = grid?.parentElement
  if (!form || !grid || !pane) return
  if (getComputedStyle(preview).position !== 'sticky') return

  const control = event.target.getBoundingClientRect()
  const paneTop = pane.getBoundingClientRect().top
  const paneBottom = Math.min(paneTop + pane.clientHeight, window.innerHeight)
  if (control.top >= paneTop && control.bottom <= paneBottom) return

  // The preview stands at its natural place (the top of the grid row) until that passes the
  // pane's padding, stays there, and moves again once the bottom of the grid reaches it.
  const margin = parseFloat(getComputedStyle(pane).paddingTop) || 0
  const stuck = paneTop + margin
  const box = preview.getBoundingClientRect()
  const showTop = stuck - (control.top - box.top)
  // The preview's top that brings the control into view, never past the control's own top.
  const wanted =
    control.bottom > paneBottom
      ? Math.max(showTop, paneBottom - margin - (control.bottom - box.top))
      : showTop
  pane.scrollTop +=
    wanted >= stuck
      ? form.getBoundingClientRect().top - wanted
      : grid.getBoundingClientRect().bottom - box.height - wanted
}

export const revealInPreview = { onPointerDown, onFocus, onBlur }
