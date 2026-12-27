import { waitFor } from '@testing-library/react'

// Waits, with the default `waitFor` timeout, until focus is on exactly `target`. A
// dialog closed by a request's answer hands focus back in an effect cleanup that may run
// after the dialog left the DOM; this waits for that hand-back, never for `<body>`.
// `target` is the element or a function that finds it (called on every try).
export async function waitForFocus(target: Element | (() => Element | null)) {
  let bodyTarget = false
  await waitFor(() => {
    const element = typeof target === 'function' ? target() : target
    if (element === document.body) {
      bodyTarget = true
      return
    }
    if (document.activeElement !== element) {
      throw new Error(
        `Focus is on ${describe(document.activeElement)}, not on ${describe(element)}`,
      )
    }
  })
  if (bodyTarget) {
    throw new Error('waitForFocus does not wait for <body>; check it directly')
  }
}

function describe(element: Element | null) {
  if (!element) return 'nothing'
  const name = element.getAttribute('aria-label') ?? element.textContent ?? ''
  return `<${element.tagName.toLowerCase()}> "${name.trim().slice(0, 60)}"`
}

// A browser takes the focus from a control that gets disabled. jsdom does not, and its
// `blur()` ignores a disabled control: a field takes the focus and is removed with it.
export function dropFocus() {
  const other = document.body.appendChild(document.createElement('input'))
  other.focus()
  other.remove()
}
