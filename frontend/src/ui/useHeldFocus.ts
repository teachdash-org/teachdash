import { useLayoutEffect, useRef, type RefObject } from 'react'
import { MAIN_ID } from './Page'

// A control of the editor pane, told apart by what a remount keeps (ids are new after it):
// the `index`th element of the pane with this tag, type and accessible name.
type ControlKey = {
  tag: string
  type: string | null
  name: string
  index: number
}

// The focus the pane held when it left the page. `control` is absent for a control of the
// pane's own dialog, which the remount closes.
export type HeldFocus = {
  itemId: string
  control?: ControlKey
  selection?: [number, number, 'forward' | 'backward' | 'none']
}

function nameOf(element: Element) {
  const labelledBy = element
    .getAttribute('aria-labelledby')
    ?.split(' ')
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')
  const label = (element as HTMLInputElement).labels?.[0]
  return (
    element.getAttribute('aria-label') ??
    labelledBy ??
    (label ?? element).textContent ??
    ''
  )
}

function sameKind(
  pane: Element,
  tag: string,
  type: string | null,
  name: string,
) {
  return Array.from(pane.getElementsByTagName(tag)).filter(
    (element) =>
      element.getAttribute('type') === type && nameOf(element) === name,
  )
}

function held(pane: Element, itemId: string): HeldFocus | undefined {
  const active = document.activeElement
  if (!active || !pane.contains(active)) return undefined
  if (active.closest('dialog')) return { itemId }
  const tag = active.tagName
  const type = active.getAttribute('type')
  const name = nameOf(active)
  const index = sameKind(pane, tag, type, name).indexOf(active)
  const { selectionStart, selectionEnd, selectionDirection } =
    active as HTMLInputElement
  return {
    itemId,
    control: { tag, type, name, index },
    selection:
      typeof selectionStart === 'number' && typeof selectionEnd === 'number'
        ? [selectionStart, selectionEnd, selectionDirection ?? 'none']
        : undefined,
  }
}

function restore(pane: Element, { control, selection }: HeldFocus) {
  const found =
    control &&
    (sameKind(pane, control.tag, control.type, control.name)[control.index] as
      HTMLInputElement | undefined)
  if (found && !found.disabled) {
    found.focus()
    if (selection) found.setSelectionRange(...selection)
    return
  }
  // The Title field is the form's first input; a type with no form has the heading alone.
  const title = pane.querySelector<HTMLElement>('form input')
  ;(title ?? pane.querySelector('h2'))?.focus()
}

// The window crossing 64rem mounts the editor anew: the pane that leaves records its focused
// control in `heldRef`, and the one that comes restores it, if nothing else took the focus
// (web-content-items R1-S46 to R1-S49). The page empties `heldRef` after each commit.
export function useHeldFocus(
  paneRef: RefObject<HTMLElement | null>,
  itemId: string | undefined,
  heldRef: RefObject<HeldFocus | undefined> | undefined,
) {
  const shownId = useRef(itemId)
  useLayoutEffect(() => {
    shownId.current = itemId
  })
  useLayoutEffect(() => {
    const pane = paneRef.current
    if (!pane || !heldRef) return
    const kept = heldRef.current
    const active = document.activeElement
    if (
      kept &&
      kept.itemId === shownId.current &&
      (active === document.body || active?.id === MAIN_ID)
    ) {
      restore(pane, kept)
    }
    return () => {
      if (shownId.current !== undefined) {
        heldRef.current = held(pane, shownId.current)
      }
    }
  }, [paneRef, heldRef])
}
