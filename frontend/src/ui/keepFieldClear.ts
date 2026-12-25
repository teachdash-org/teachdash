import type { FocusEvent } from 'react'

// WebKit reveals a focused field with its own scroll a moment after the focus, ignoring the
// `scroll-padding` that reserves the tab bar and a sticky bar: a field behind them stays hidden
// (R10-S9) or lands clipped. Scrolling it once, at the focus and before that reveal, finds it
// in view and leaves it there; `nearest` honours the reserve and moves nothing when the field
// is already clear.
export function keepFieldClear(event: FocusEvent<HTMLElement>) {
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
