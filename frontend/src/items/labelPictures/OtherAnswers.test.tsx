import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { expect, test } from 'vitest'
import {
  addAnswer,
  altInput,
  answerInput,
  answerName,
  answerValues,
  bundle,
  captionInput,
  copy,
  describedText,
  discard,
  footer,
  inRow,
  labelInput,
  modeArea,
  modeGroup,
  openStored,
  pane,
  paneButton,
  patchBody,
  picture,
  radio,
  row,
  rows,
  save,
  saveButton,
  setUpEditorTests,
  statuses,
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

const title = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.editor.titleLabel,
  }) as HTMLInputElement
const removeAnswer = (answer: string) =>
  inRow(1, `${copy().answers.remove}: ${answer}, picture 1`)
const answersOf = () =>
  (patchBody().pictures as { otherAnswers?: string[] }[]).map(
    (one) => one.otherAnswers,
  )
const counterOf = (count: number) =>
  i18next.t('items.labelPictures.answers.counter', { count, max: 4 })
const described = (element: Element) =>
  element.getAttribute('aria-describedby') === null
    ? null
    : describedText(element)
const twoAnswers = () => [
  picture('A', { otherAnswers: ['sprinted', 'jogged'] }),
  picture('B'),
]

test('[web-item-label-pictures/R8-S4] Further answers are added and removed', async () => {
  await openStored({ mode: 'type', pictures: [picture('A'), picture('B')] })

  for (let count = 1; count <= 4; count += 1) {
    expect(addAnswer(1).disabled).toBe(false)
    fireEvent.click(addAnswer(1))
    expect(answerValues(1)).toHaveLength(count)
    const added = answerInput(1, count)
    expect(document.activeElement).toBe(added)
    expect(added.lang).toBe('en')
    expect(row(1).textContent).toContain(counterOf(count))
  }
  expect(addAnswer(1).disabled).toBe(true)
  expect(answerValues(2)).toEqual([])
  expect(row(2).textContent).not.toContain('accepted answers:')
  type(answerInput(1, 1), 'sprinted')

  // the second: the focus goes to the input that took its place
  fireEvent.click(removeAnswer(answerName(2)))
  expect(answerValues(1)).toEqual(['sprinted', '', ''])
  expect(document.activeElement).toBe(answerInput(1, 2))
  expect(addAnswer(1).disabled).toBe(false)
  // the last: to the one before
  fireEvent.click(removeAnswer(answerName(3)))
  expect(document.activeElement).toBe(answerInput(1, 2))
  fireEvent.click(removeAnswer(answerName(2)))
  expect(document.activeElement).toBe(answerInput(1, 1))
  expect(row(1).textContent).toContain(counterOf(1))
  // the only one: to "Add accepted answer"
  fireEvent.click(removeAnswer('sprinted'))
  expect(answerValues(1)).toEqual([])
  expect(document.activeElement).toBe(addAnswer(1))
  expect(row(1).textContent).not.toContain('accepted answers:')
  expect(answerValues(2)).toEqual([])
})

test('[web-item-label-pictures/R8-S5] Blank and repeated further answers are found at Save, by exact match', async () => {
  await openStored({
    mode: 'type',
    pictures: [
      picture('A', {
        label: 'ran',
        otherAnswers: ['  ', 'ran', 'sprinted', 'sprinted'],
      }),
      picture('B', { label: 'ran', otherAnswers: ['sprinted'] }),
    ],
  })
  type(title(), 'Past tense')
  await save()

  expect(writes()).toEqual([])
  const errors = copy().errors.answer
  expect(describedText(answerInput(1, 1))).toBe(errors.REQUIRED)
  expect(describedText(answerInput(1, 2))).toBe(errors.INVALID_FORMAT)
  expect(describedText(answerInput(1, 4))).toBe(errors.INVALID_FORMAT)
  expect(Array.from(marked())).toEqual([
    answerInput(1, 1),
    answerInput(1, 2),
    answerInput(1, 4),
  ])
  await waitFor(() => expect(document.activeElement).toBe(answerInput(1, 1)))
  expect(within(pane()).queryByRole('alert')).toBeNull()

  cleanup()
  await openStored({
    mode: 'type',
    pictures: [
      picture('A', { label: 'ran', otherAnswers: ['Ran', 'ran ', 'ran.'] }),
      picture('B'),
    ],
  })
  type(title(), 'Past tense')
  await save()
  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(answersOf()).toEqual([['Ran', 'ran ', 'ran.'], undefined])
  expect(marked()).toHaveLength(0)
})

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R8-S8] A mode switch warns, keeps the further answers and restores them, %s',
  async (ui) => {
    await openStored({ mode: 'type', pictures: twoAnswers() }, { ui })
    const words = () => copy().answers
    expect(described(modeGroup())).toBe(words().willRemove)

    for (const mode of ['pick', 'drag'] as const) {
      fireEvent.click(radio(mode))
      expect(answerValues(1)).toEqual([])
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(described(modeGroup())).toBeNull()
      const note = within(modeArea()).getByText(words().cleared, {
        selector: 'p',
      })
      expect(note.querySelector('svg')).toBeTruthy()
      expect(statuses()).toEqual([words().cleared])
      expect(
        within(row(1)).queryByRole('button', {
          name: (name) => name.startsWith(words().add),
        }),
      ).toBeNull()
    }

    fireEvent.click(radio('type'))
    expect(modeArea().textContent).not.toContain(words().cleared)
    expect(statuses()).toEqual([])
    expect(answerValues(1)).toEqual(['sprinted', 'jogged'])
    expect(footer()).toContain(bundle().items.editor.note.saved)

    cleanup()
    await openStored(
      { mode: 'type', pictures: [picture('A'), picture('B')] },
      { ui },
    )
    expect(modeArea().textContent).not.toContain(words().willRemove)
    fireEvent.click(addAnswer(1))
    expect(described(modeGroup())).toBe(words().willRemove)
    const subject = i18next.t('items.labelPictures.answers.removeContext', {
      answer: answerName(1),
      number: 1,
    })
    fireEvent.click(inRow(1, `${words().remove}: ${subject}`))
    expect(described(modeGroup())).toBeNull()
    expect(modeArea().textContent).not.toContain(words().willRemove)

    fireEvent.click(radio('pick'))
    expect(described(modeGroup())).toBeNull()
    expect(modeArea().textContent).not.toContain(words().willRemove)
    expect(modeArea().textContent).not.toContain(words().cleared)
    expect(statuses()).toEqual([])
  },
)

test.each(['save', 'save and discard', 'discard'])(
  '[web-item-label-pictures/R8-S9] A Save in pick or drag sends no further answers, and what is kept after it, %s',
  async (run) => {
    await openStored({ mode: 'type', pictures: twoAnswers() })
    fireEvent.click(addAnswer(1))
    fireEvent.click(radio('pick'))

    if (run === 'discard') {
      await discard()
      await waitFor(() =>
        expect((radio('type') as HTMLInputElement).checked).toBe(true),
      )
      expect(answerValues(1)).toEqual(['sprinted', 'jogged'])
      expect(footer()).toContain(bundle().items.editor.note.saved)
      return
    }

    await save()
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(patchBody().mode).toBe('pick')
    expect(answersOf()).toEqual([undefined, undefined])
    await waitFor(() =>
      expect(footer()).toContain(bundle().items.editor.note.saved),
    )

    if (run === 'save') {
      fireEvent.click(radio('type'))
      expect(answerValues(1)).toEqual(['sprinted', 'jogged', ''])
      expect(footer()).toContain(bundle().items.editor.note.unsaved)
    } else {
      type(labelInput(1), 'changed')
      await discard()
      await waitFor(() => expect(labelInput(1).value).toBe('A'))
      fireEvent.click(radio('type'))
      expect(answerValues(1)).toEqual([])
      expect(answerValues(2)).toEqual([])
    }
  },
)

test('[web-item-label-pictures/R8-S18] Kept further answers and extra labels together', async () => {
  const stored = {
    mode: 'type' as const,
    pictures: twoAnswers(),
  }
  const answers = () => copy().answers
  const extra = () => copy().extra

  async function toPickWithFerry() {
    fireEvent.click(radio('pick'))
    expect(statuses()).toEqual([answers().cleared])
    expect(modeArea().textContent).toContain(answers().cleared)
    expect(described(modeGroup())).toBeNull()
    fireEvent.click(paneButton(extra().add))
    type(
      within(pane()).getByRole('textbox', {
        name: extra().item.replace('{{number}}', '1'),
      }) as HTMLInputElement,
      'a ferry',
    )
    // the warning joins the note; the status says nothing new
    expect(described(modeGroup())).toBe(extra().willRemove)
    expect(modeArea().textContent).toContain(answers().cleared)
    expect(statuses()).toEqual([answers().cleared])
    fireEvent.click(radio('type'))
    expect(answerValues(1)).toEqual(['sprinted', 'jogged'])
    expect(described(modeGroup())).toBe(answers().willRemove)
    expect(modeArea().textContent).not.toContain(answers().cleared)
    expect(modeArea().textContent).toContain(extra().cleared)
    expect(statuses()).toEqual([extra().cleared])
    expect(footer()).toContain(bundle().items.editor.note.saved)
  }

  await openStored(stored)
  await toPickWithFerry()
  fireEvent.click(radio('pick'))
  expect(statuses()).toEqual([answers().cleared])
  await save()
  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(patchBody().extraLabels).toEqual(['a ferry'])
  expect(answersOf()).toEqual([undefined, undefined])

  cleanup()
  await openStored(stored)
  await toPickWithFerry()
  type(labelInput(2), 'B changed')
  expect(saveButton().disabled).toBe(false)
  await save()
  await waitFor(() => expect(writes()).toHaveLength(2))
  expect(answersOf()).toEqual([['sprinted', 'jogged'], undefined])
  expect('extraLabels' in patchBody()).toBe(false)
})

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
  ...(['REQUIRED', 'TOO_LONG', 'INVALID_FORMAT'] as const).map((code) => ({
    field: 'payload.pictures[0].otherAnswers[1]',
    code,
    control: () => answerInput(1, 2) as HTMLInputElement | HTMLTextAreaElement,
    message: () => copy().errors.answer[code].replace('{{max}}', '100'),
    hint: () => '',
  })),
]

test.each(serverErrors)(
  '[web-item-label-pictures/R8-S10] Server errors at the caption and the further answers, $field $code',
  async ({ field, code, control, message, hint }) => {
    await openStored(
      {
        mode: 'type',
        pictures: [
          picture('A', { otherAnswers: ['one', 'two'] }),
          picture('B'),
        ],
      },
      { errors: [{ field, code }] },
    )
    type(captionInput(1), 'A long caption')
    await save()

    await waitFor(() =>
      expect(control().getAttribute('aria-invalid')).toBe('true'),
    )
    // the message comes first in the description, then the hint of the field, if it has one
    expect(describedText(control())).toBe(`${message()} ${hint()}`.trim())
    expect(marked()).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(control()))
    expect(within(pane()).queryByRole('alert')).toBeNull()
  },
)

test.each([
  { mode: 'type' as const, code: 'TOO_LONG' },
  { mode: 'pick' as const, code: 'INVALID_FORMAT' },
])(
  '[web-item-label-pictures/R8-S10] Server errors at the caption and the further answers, the list in $mode, $code',
  async ({ mode, code }) => {
    await openStored(
      {
        mode,
        pictures: [
          picture('A', { otherAnswers: ['one', 'two'] }),
          picture('B'),
        ],
      },
      { errors: [{ field: 'payload.pictures[0].otherAnswers', code }] },
    )
    type(altInput(1), 'A runner')
    await save()

    await waitFor(() => expect(within(pane()).getByRole('alert')).toBeTruthy())
    expect(marked()).toHaveLength(0)
    const message = copy().errors.answers.tooMany.replace('{{max}}', '4')
    if (mode === 'pick') return
    const text = within(row(1)).getByText(message)
    const after = (first: Node, second: Node) =>
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    expect(after(addAnswer(1), text)).toBeTruthy()
    expect(after(text, captionInput(1))).toBeTruthy()
    expect(row(2).textContent).not.toContain(message)
  },
)
