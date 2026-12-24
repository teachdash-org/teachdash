import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { AnswerResultItem } from '../../ui/AnswerResultItem'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
} from '../registry'
import { PhotoAnswerResult, PhotoViewer } from './AnswerResult'
import { photoAnswerEntry } from './entry'

// The stored photos (web-item-photo-answer R4-S1, R4-S2, R4-S4): the component alone, its
// viewer alone and `AnswerResultItem` over the application registry. No image is ever fetched.

const A = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'
const B = '1c9d1054-7b67-4b4a-8e1f-3b4d5e6f7081'
const Result = photoAnswerEntry.AnswerResult!

beforeEach(async () => {
  await setUiLanguage('en')
})

afterEach(async () => {
  cleanup()
  await setUiLanguage('en')
})

function show(answer: unknown, lang = 'en') {
  return render(
    <Result
      content={{ prompt: 'Photograph it.', maxPhotos: 3 }}
      answer={answer as never}
      marks={null}
      acceptedAnswers={null}
      lang={lang}
    />,
  )
}

test('[web-item-photo-answer/R4-S1] Stored photos are a group named by its visible label over a list of thumbnail links', async () => {
  for (const ui of ['en', 'ru']) {
    await setUiLanguage(ui)
    const text = ui === 'en' ? en : ru
    const { container } = show({ mediaIds: [A, B] })
    const label = text.items.photoAnswer.result.label
    const group = screen.getByRole('group', { name: label })
    const visible = screen.getByText(label)
    expect(group.getAttribute('aria-labelledby')).toBe(visible.id)
    expect(visible.getAttribute('lang')).toBe(ui)
    const items = within(group).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    const links = within(group).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      `/api/media/${A}`,
      `/api/media/${B}`,
    ])
    links.forEach((a, index) => {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toBe('noopener noreferrer')
      const caption = text.items.photoAnswer.tile.name.replace(
        '{{n}}',
        String(index + 1),
      )
      const name = text.items.photoAnswer.result.open
        .replace('{{n}}', String(index + 1))
        .replace('{{total}}', '2')
      expect(a.getAttribute('aria-label')).toBe(name)
      expect(name.startsWith(caption)).toBe(true)
      expect(a.textContent).toBe(caption)
      const image = a.querySelector('img')!
      expect(image.getAttribute('alt')).toBe('')
      expect(image.getAttribute('loading')).toBe('lazy')
      expect(image.getAttribute('src')).toBe(a.getAttribute('href'))
    })
    // no result line, mark, comment, button or file name of its own
    expect(
      container.querySelector('button, [role="alert"], [role="status"]'),
    ).toBeNull()
    expect(container.textContent).not.toContain(A)
    cleanup()
  }
})

test('[web-item-photo-answer/R4-S1] Only canonical ids give a link, and the count of the link names follows the links shown', () => {
  show({ mediaIds: [A, 'nope'] })
  const links = screen.getAllByRole('link')
  expect(links).toHaveLength(1)
  expect(links[0].getAttribute('aria-label')).toBe(
    'Photo 1 of 1: open full size (opens in a new tab)',
  )
  expect(links[0].getAttribute('href')).toBe(`/api/media/${A}`)
})

test('[web-item-photo-answer/R4-S1] Any other answer renders nothing and never throws', () => {
  const answers: unknown[] = [
    { mediaIds: [] },
    { mediaIds: ['../x', A.toUpperCase(), 5] },
    { mediaId: A },
    { mediaIds: A },
    { mediaIds: { 0: A, length: 1 } },
    null,
    undefined,
    'text',
    [],
    [{ mediaIds: [A] }],
    5,
  ]
  for (const answer of answers) {
    for (const lang of ['en', 'ru', '']) {
      const { container, unmount } = show(answer, lang)
      expect(container.innerHTML).toBe('')
      unmount()
    }
  }
})

test('[web-item-photo-answer/R4-S1] The component and the viewer are exported and mount with their props only', () => {
  const { container } = render(
    <PhotoAnswerResult
      content={null as never}
      answer={{ mediaIds: [A] }}
      marks={null}
      acceptedAnswers={null}
      lang=""
    />,
  )
  expect(container.querySelectorAll('a')).toHaveLength(1)
  expect(container.querySelector('[lang=""]')).toBeNull()
  cleanup()
  const viewer = render(<PhotoViewer ids={[A, B, 'nope']} />)
  expect(viewer.container.querySelectorAll('a')).toHaveLength(2)
  // neither draws a dialog or a lightbox
  fireEvent.click(viewer.container.querySelector('a')!)
  expect(document.querySelector('dialog, [role="dialog"]')).toBeNull()
})

test('[web-item-photo-answer/R4-S2] A failed image keeps the placeholder frame and its link still opens', () => {
  const { container } = render(<PhotoViewer ids={[A, B]} />)
  const [first, second] = Array.from(container.querySelectorAll('img'))
  fireEvent.error(first)
  fireEvent.load(second)

  const links = screen.getAllByRole('link')
  // every thumbnail is in the same frame with the placeholder behind a loaded picture
  expect(container.querySelectorAll('svg')).toHaveLength(1)
  expect(container.querySelectorAll('img')).toHaveLength(1)
  expect(links[0].querySelector('svg')).not.toBeNull()
  expect(links[1].querySelector('svg')).toBeNull()
  expect(links[0].getAttribute('href')).toBe(`/api/media/${A}`)
  // no banner and no button
  expect(
    container.querySelector('button, [role="alert"], [role="status"]'),
  ).toBeNull()
})

const entryOf = (
  answer: unknown,
  registry: readonly AnyItemTypeEntry[],
  title: string | null = null,
) => (
  <ItemTypesContext value={registry}>
    <AnswerResultItem
      type="photo-answer"
      title={title}
      payload={{ prompt: 'Photograph it.', maxPhotos: 3 }}
      result="unchecked"
      answer={answer}
      marks={null}
      acceptedAnswers={null}
      lang="en"
    />
  </ItemTypesContext>
)

test.each([
  ['en', en],
  ['ru', ru],
])(
  '[web-item-photo-answer/R4-S4] The results item shows the heading, the result line and the sent photos (%s)',
  async (ui, text) => {
    await setUiLanguage(ui)
    render(entryOf({ mediaIds: [A, B] }, ITEM_TYPES), { onCaughtError })
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: text.items.types.photoAnswer.full,
      }),
    ).toBeTruthy()
    expect(screen.getByText(text.studentLesson.result.unchecked)).toBeTruthy()
    const group = screen.getByRole('group', {
      name: text.items.photoAnswer.result.label,
    })
    expect(within(group).getAllByRole('link')).toHaveLength(2)
  },
)

test('[web-item-photo-answer/R4-S4] An answer with no canonical id leaves the heading and the result line only', () => {
  render(entryOf({ mediaIds: ['nope'] }, ITEM_TYPES), { onCaughtError })
  expect(
    screen.getByRole('heading', { level: 2, name: 'Photo answer' }),
  ).toBeTruthy()
  expect(screen.getByText(en.studentLesson.result.unchecked)).toBeTruthy()
  expect(screen.queryByRole('group')).toBeNull()
  expect(screen.queryByRole('link')).toBeNull()
})

test('[web-item-photo-answer/R4-S4] A failing AnswerResult leaves the heading and the result line only', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  const failing: AnyItemTypeEntry = {
    ...photoAnswerEntry,
    AnswerResult: () => {
      throw new Error('boom')
    },
  } as AnyItemTypeEntry
  render(entryOf({ mediaIds: [A] }, [failing], 'My photos'), { onCaughtError })
  expect(
    screen.getByRole('heading', { level: 2, name: 'My photos' }),
  ).toBeTruthy()
  expect(screen.getByText(en.studentLesson.result.unchecked)).toBeTruthy()
  expect(screen.queryByRole('link')).toBeNull()
  logged.mockRestore()
})
