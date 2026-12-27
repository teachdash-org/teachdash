import { fireEvent, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import {
  altInput,
  bundle,
  captionInput,
  copy,
  describedText,
  labelInput,
  openStored,
  pane,
  patchBody,
  picture,
  radio,
  rows,
  save,
  setUpEditorTests,
  type,
  writes,
} from './editorTestSupport'

// The further answers of the typing mode and the labels two pictures may share, in the picture
// labels Editor (web-item-label-pictures R8).

setUpEditorTests()

const ran = () => [
  picture('A', { label: 'ran' }),
  picture('B', { label: 'ran' }),
]
const marked = () => pane().querySelectorAll('[aria-invalid]')
const labels = () =>
  (patchBody().pictures as { label: string }[]).map((one) => one.label)

test.each(['title', 'alt text'])(
  '[web-item-label-pictures/R8-S6] A stored type item with repeated labels can be saved, after a change of the %s',
  async (field) => {
    await openStored({ mode: 'type', pictures: ran() })
    if (field === 'title') {
      type(
        within(pane()).getByRole('textbox', {
          name: bundle().items.editor.titleLabel,
        }) as HTMLInputElement,
        'Past tense',
      )
    } else {
      type(altInput(1), 'A runner')
    }
    await save()

    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(labels()).toEqual(['ran', 'ran'])
    expect(rows()).toHaveLength(2)
    expect(marked()).toHaveLength(0)
  },
)

test('[web-item-label-pictures/R8-S7] The pick and drag modes still refuse a repeated label', async () => {
  // A stored `extraLabels: []` is not sent again, so back in the typing mode the item still
  // differs from the stored one and "Save" can be pressed.
  await openStored({ mode: 'type', pictures: ran(), extraLabels: [] })

  for (const mode of ['pick', 'drag'] as const) {
    fireEvent.click(radio(mode))
    await save()
    expect(writes()).toEqual([])
    expect(labelInput(2).getAttribute('aria-invalid')).toBe('true')
    expect(describedText(labelInput(2))).toBe(
      copy().errors.label.INVALID_FORMAT,
    )
    expect(marked()).toHaveLength(1)
  }

  fireEvent.click(radio('type'))
  await save()
  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(patchBody().mode).toBe('type')
  expect(labels()).toEqual(['ran', 'ran'])
})

// One case per server error path and code; `control` is the marked control.
const serverErrors = [
  {
    field: 'payload.pictures[0].caption',
    code: 'TOO_LONG',
    control: () => captionInput(1),
    message: () => copy().errors.caption.TOO_LONG.replace('{{max}}', '300'),
    hint: () => copy().captionHint,
  },
]

test.each(serverErrors)(
  '[web-item-label-pictures/R8-S10] Server errors at the caption and the further answers, $field $code',
  async ({ field, code, control, message, hint }) => {
    await openStored(
      { mode: 'type', pictures: [picture('A'), picture('B')] },
      { errors: [{ field, code }] },
    )
    type(captionInput(1), 'A long caption')
    await save()

    await waitFor(() =>
      expect(control().getAttribute('aria-invalid')).toBe('true'),
    )
    // the message comes first in the description, then the hint of the field
    expect(describedText(control())).toBe(`${message()} ${hint()}`)
    expect(marked()).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(control()))
    expect(within(pane()).queryByRole('alert')).toBeNull()
  },
)
