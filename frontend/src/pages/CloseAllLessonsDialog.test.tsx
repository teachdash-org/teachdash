import { cleanup, render } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, expect, test } from 'vitest'
import '../i18n'
import { ConfirmCloseDialog } from './CloseAllLessonsDialog'

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
})

test('A confirmation whose opener is gone at closing gives focus to its fallback', () => {
  const opener = document.body.appendChild(document.createElement('button'))
  const heading = document.body.appendChild(document.createElement('h1'))
  heading.tabIndex = -1
  const fallbackFocus = createRef<HTMLHeadingElement>()
  fallbackFocus.current = heading
  const view = render(
    <ConfirmCloseDialog
      title="Title"
      body="Body"
      keepLabel="Keep"
      confirmLabel="Confirm"
      confirmingLabel="Confirming"
      opener={opener}
      fallbackFocus={fallbackFocus}
      onCancel={() => {}}
      onConfirm={() => Promise.resolve()}
    />,
  )

  opener.remove()
  view.unmount()

  expect(document.activeElement).toBe(heading)
})
