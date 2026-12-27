import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { expect, test } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import {
  captionInput,
  openStored,
  picture,
  preview,
  setUpEditorTests,
  type,
} from './editorTestSupport'
import { project } from './project'
import { LabelPicturesView } from './View'

// The captions of a picture labels item (web-item-label-pictures R8): the projection, the view
// and the Editor's preview.

setUpEditorTests()

const view = en.items.labelPictures.view
const numbered = (text: string, number: number) =>
  text.replace('{{number}}', String(number))

const markdown = '<b>Who</b> **runs**? $x^2$\n[l](u)'
const captions = [markdown, 'Where is the bus?', undefined]
const contentOf = (mode: string, shown: (string | undefined)[] = captions) =>
  project({
    mode,
    pictures: shown.map((caption, at) => ({
      mediaId: `m${at}`,
      label: `word${at}`,
      caption,
    })),
  })

// The ids of the description, as the texts they point at, in their order.
const description = (node: Element) =>
  node
    .getAttribute('aria-describedby')
    ?.split(' ')
    .map((id) => document.getElementById(id)!.textContent) ?? []
const cells = () =>
  [1, 2, 3].map((number) =>
    screen
      .getByRole('img', { name: numbered(view.pictureName, number) })
      .closest('li')!,
  )
// The one control under a picture, by the name it has without captions (R3-S4).
const controlOf = (mode: string, number: number) =>
  mode === 'drag'
    ? screen.getByRole('button', { name: numbered(view.targetFor, number) })
    : screen.getByRole(mode === 'type' ? 'textbox' : 'combobox', {
        name: numbered(view.answer, number),
      })

// "How students see it" and the lesson preview render the View with no `onAnswer`; the student
// page renders it controlled by the answer frame, which also marks it.
const places = [
  { place: 'preview', marked: false },
  { place: 'student page', marked: true },
]

test.each(
  ['type', 'pick', 'drag'].flatMap((mode) =>
    ['en', 'ru'].flatMap((course) =>
      places.map((one) => ({ ...one, mode, course })),
    ),
  ),
)(
  '[web-item-label-pictures/R8-S13] The view shows each caption under its picture as plain text, $mode, $course course, $place',
  async ({ mode, course, marked }) => {
    await i18next.changeLanguage('en')
    render(
      <LabelPicturesView
        content={contentOf(mode)}
        lang={course}
        {...(marked
          ? {
              answer: [null, null, null],
              onAnswer: () => {},
              errors: { 0: ['REQUIRED'], 2: ['REQUIRED'] },
            }
          : {})}
      />,
    )
    const error = en.items.labelPictures.unitErrors.REQUIRED
    cells().forEach((cell, at) => {
      const caption = captions[at]
      const control = controlOf(mode, at + 1)
      // the mark of a drag picture describes its group, not its button
      const before = marked && at !== 1 && mode !== 'drag' ? [error] : []
      if (caption === undefined) {
        expect(cell.querySelector('figure, figcaption')).toBeNull()
        expect(description(control)).toEqual(before)
        return
      }
      const figcaption = cell.querySelector('figure > figcaption')!
      expect(figcaption.textContent).toBe(caption)
      expect(figcaption.querySelector('b, strong, a, math, .katex')).toBeNull()
      expect(
        figcaption.firstElementChild!.closest('[lang]')!.getAttribute('lang'),
      ).toBe(course)
      // under the frame, above the control
      const figure = figcaption.parentElement!
      expect(figure.firstElementChild!.querySelector('img')).not.toBeNull()
      expect(figure.lastElementChild).toBe(figcaption)
      expect(
        figure.compareDocumentPosition(control) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(description(control)).toEqual([...before, caption])
    })

    const picture = cells()[0].querySelector('img')!
    fireEvent.error(picture)
    expect(cells()[0].textContent).toContain(view.loadFailed)
    expect(cells()[0].querySelector('figcaption')!.textContent).toBe(markdown)
  },
)

test.each(['type', 'pick', 'drag'])(
  '[web-item-label-pictures/R8-S14] A caption edit keeps what was tried in the preview, %s',
  async (mode) => {
    await i18next.changeLanguage('en')
    const content = contentOf(mode)
    const shown = render(<LabelPicturesView content={content} lang="en" />)
    const drop = () => cells()[0].querySelector('button')!
    if (mode === 'type') {
      fireEvent.change(controlOf(mode, 1), { target: { value: 'a bus' } })
    } else if (mode === 'pick') {
      fireEvent.change(controlOf(mode, 1), { target: { value: '1' } })
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'word1' }))
      fireEvent.click(drop())
    }

    shown.rerender(
      <LabelPicturesView
        content={contentOf(mode, ['A new caption', captions[1], undefined])}
        lang="en"
      />,
    )

    expect(cells()[0].querySelector('figcaption')!.textContent).toBe(
      'A new caption',
    )
    if (mode === 'type') {
      expect((controlOf(mode, 1) as HTMLInputElement).value).toBe('a bus')
    } else if (mode === 'pick') {
      expect((controlOf(mode, 1) as HTMLSelectElement).value).toBe('1')
    } else {
      expect(drop().textContent).toBe('word1')
    }
  },
)

test.each(['type', 'pick', 'drag'] as const)(
  '[web-item-label-pictures/R8-S14] A caption typed in the editor keeps what was tried in the preview, %s',
  async (mode) => {
    await openStored({
      mode,
      pictures: [picture('A', { caption: 'Where is the bus?' }), picture('B')],
    })
    const shown = within(preview())
    const name = numbered(view.answer, 1)
    // the drop button under picture 1, not a label of the list
    const drop = () =>
      preview().querySelector('img')!.closest('li')!.querySelector('button')!
    if (mode === 'type') {
      type(shown.getByRole('textbox', { name }) as HTMLInputElement, 'a bus')
    } else if (mode === 'pick') {
      fireEvent.change(shown.getByRole('combobox', { name }), {
        target: { value: '1' },
      })
    } else {
      fireEvent.click(shown.getByRole('button', { name: 'B' }))
      fireEvent.click(drop())
      expect(drop().textContent).toBe('B')
    }

    type(captionInput(1), 'A new caption')

    await waitFor(() =>
      expect(preview().querySelector('figcaption')!.textContent).toBe(
        'A new caption',
      ),
    )
    if (mode === 'type') {
      expect(
        (shown.getByRole('textbox', { name }) as HTMLInputElement).value,
      ).toBe('a bus')
    } else if (mode === 'pick') {
      expect(
        (shown.getByRole('combobox', { name }) as HTMLSelectElement).value,
      ).toBe('1')
    } else {
      expect(drop().textContent).toBe('B')
    }
  },
)

test('[web-item-label-pictures/R8-S15] The projection carries captions and never further answers', () => {
  const pictures = [
    {
      mediaId: 'm1',
      label: 'ran',
      caption: 'First line\nSecond line',
      otherAnswers: ['sprinted', 'мчался'],
    },
    {
      mediaId: 'm2',
      label: 'sat',
      caption: '   ',
      otherAnswers: ['sprinted', 'мчался'],
    },
  ]
  for (const mode of ['type', 'pick']) {
    const content = project({ mode, pictures })
    expect(content.pictures).toStrictEqual([
      { url: '/api/media/m1', caption: 'First line\nSecond line' },
      { url: '/api/media/m2' },
    ])
    expect(JSON.stringify(content)).not.toMatch(/otherAnswers|sprinted|мчался/)
  }
})
