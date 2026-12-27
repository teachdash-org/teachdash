import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { expect, test, vi } from 'vitest'
import {
  altInput,
  bundle,
  captionInput,
  copy,
  describedText,
  footer,
  group,
  inRow,
  labelInput,
  openStored,
  patchBody,
  picture,
  radio,
  row,
  save,
  setUpEditorTests,
  type,
  upload,
  writes,
} from './editorTestSupport'

// The captions and further answers of a picture labels item in the Editor
// (web-item-label-pictures R8). The images are not resized in jsdom.
vi.mock('../../media/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../media/prepareImage')>()),
  prepareImage: async (file: File) => file,
}))

setUpEditorTests()

const two = 'What did she do?\nLook at the picture.'
const groupHint = () =>
  document.getElementById(group().getAttribute('aria-describedby')!)!
    .textContent
const textboxes = (number: number) =>
  within(row(number))
    .getAllByRole('textbox')
    .map((input) => (input as HTMLInputElement).labels![0].textContent)
const inOrder = (elements: Element[]) =>
  elements
    .slice(1)
    .every(
      (element, at) =>
        elements[at].compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    )

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R8-S1] The caption and the further answers of a row, in each mode, %s course',
  async (course) => {
    await openStored(
      {
        mode: 'type',
        pictures: [
          picture('A', {
            caption: two,
            otherAnswers: ['sprinted', 'jogged'],
          }),
          picture('B'),
        ],
      },
      { course },
    )
    expect(groupHint()).toBe(copy().hintType)
    const caption = captionInput(1)
    expect(caption.tagName).toBe('TEXTAREA')
    expect(caption.rows).toBe(2)
    expect(caption.value).toBe(two)
    await waitFor(() => expect(captionInput(1).lang).toBe(course))
    expect(describedText(caption)).toBe(copy().captionHint)
    expect(captionInput(2).value).toBe('')
    expect(captionInput(2).lang).toBe(course)
    for (const number of [1, 2]) {
      expect(
        inOrder([
          labelInput(number),
          captionInput(number),
          altInput(number),
          inRow(number, copy().replace),
        ]),
      ).toBe(true)
    }

    for (const mode of ['pick', 'drag'] as const) {
      cleanup()
      await openStored(
        {
          mode,
          pictures: [picture('A', { caption: two }), picture('B')],
        },
        { course },
      )
      expect(groupHint()).toBe(copy().hint)
      await waitFor(() => expect(captionInput(1).lang).toBe(course))
      expect(captionInput(1).value).toBe(two)
      for (const number of [1, 2]) {
        expect(textboxes(number)).toEqual([
          copy().pictureLabel,
          copy().caption,
          copy().alt,
        ])
      }
    }
  },
)

test('[web-item-label-pictures/R8-S2] Captions and further answers stay with their pictures through other edits', async () => {
  const first = picture('A', { caption: two, otherAnswers: ['sprinted'] })
  const second = picture('B', { caption: 'Where is the bus?' })
  const third = picture('C')
  await openStored({ mode: 'type', pictures: [first, second, third] })
  expect(footer()).toContain(bundle().items.editor.note.saved)
  expect(writes()).toEqual([])

  type(labelInput(3), 'C changed')
  fireEvent.click(
    inRow(
      1,
      `${bundle().items.move.down}: ${i18next.t('items.labelPictures.rowName', { number: 1 })}`,
    ),
  )
  fireEvent.click(inRow(2, copy().replace))
  await upload(2, 'F9')
  await save()

  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(patchBody()).toStrictEqual({
    mode: 'type',
    pictures: [
      second,
      { ...first, mediaId: 'F9' },
      { ...third, label: 'C changed' },
    ],
  })
})

// The text of the dialog "Remove picture n?", which is then closed.
function removeText(number: number) {
  fireEvent.click(
    inRow(number, i18next.t('items.labelPictures.removeFor', { number })),
  )
  const dialog = screen.getByRole('dialog')
  const text = describedText(dialog)
  fireEvent.click(
    within(dialog).getByRole('button', { name: copy().removeDialog.cancel }),
  )
  return text
}
const removal = (key: 'body' | 'bodyTexts', number: number) =>
  i18next.t(`items.labelPictures.removeDialog.${key}`, { number })

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R8-S11] "Remove picture" says when more texts go with it, UI language %s',
  async (ui) => {
    await openStored(
      {
        mode: 'type',
        pictures: [
          picture('A', { caption: 'Where is the bus?' }),
          picture('B', { otherAnswers: ['sprinted'] }),
          picture('C'),
        ],
      },
      { ui },
    )
    expect(removeText(1)).toBe(removal('bodyTexts', 1))
    expect(removeText(2)).toBe(removal('bodyTexts', 2))
    expect(removeText(3)).toBe(removal('body', 3))

    type(captionInput(3), '   ')
    expect(removeText(3)).toBe(removal('body', 3))

    fireEvent.click(radio('pick'))
    expect(removeText(2)).toBe(removal('bodyTexts', 2))
    expect(removeText(3)).toBe(removal('body', 3))
  },
)
