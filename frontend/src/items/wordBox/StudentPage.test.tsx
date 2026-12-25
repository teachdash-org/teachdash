import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'
import { wordBoxEntry } from './entry'

// The student's lesson page with the word-box entry (web-item-word-box R4-S5), over a registry
// that holds the entry (it is registered in group 5). The widths of the item column and the wrap
// rule are computed layout, which is in `e2e/itemWordBox.spec.ts`.

const fetchMock = vi.fn()
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== wordBoxEntry.code),
  wordBoxEntry,
]

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const LESSON = 'student/courses/11/lessons/5'

function backend(target: string, content: unknown) {
  const all: Record<string, () => Response> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Sam Student',
        email: 's@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': () =>
      Response.json([
        {
          id: '11',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: target,
        },
      ]),
    [LESSON]: () =>
      Response.json({
        id: '5',
        title: 'Greetings',
        parts: [
          {
            id: 'p1',
            title: 'Warm-up',
            items: [
              {
                id: 'i1',
                type: 'theory',
                title: 'Hello',
                content: { text: 'Say hello.' },
              },
              {
                id: 'i2',
                type: 'gap-fill-word-box',
                title: null,
                content,
              },
              {
                id: 'i4',
                type: 'unregistered-type',
                title: 'Odd',
                content: {},
              },
            ],
          },
        ],
      }),
    [`${LESSON}/answers`]: () => Response.json([]),
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler
        ? handler()
        : new Response(
            JSON.stringify({ status: 401, code: 'UNAUTHENTICATED' }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
    )
  })
}

test.each([
  {
    ui: 'en',
    target: 'en',
    bundle: en,
    // the box already shuffled, as the backend gives it
    content: {
      segments: [
        { type: 'text', text: 'I have a ' },
        { type: 'gap' },
        { type: 'text', text: ' and a ' },
        { type: 'gap' },
        { type: 'text', text: '.' },
      ],
      wordBox: ['fish', 'cat', 'bird', 'dog'],
    },
    box: 'Word box',
    start: 'Start again',
    empty: (n: number) => `Gap ${n}, empty`,
    filled: (n: number, w: string) => `Gap ${n}: ${w}`,
  },
  {
    ui: 'ru',
    target: 'ru',
    bundle: ru,
    content: {
      segments: [
        { type: 'text', text: 'У меня есть ' },
        { type: 'gap' },
        { type: 'text', text: ' и ' },
        { type: 'gap' },
        { type: 'text', text: '.' },
      ],
      wordBox: ['рыба', 'кот', 'птица', 'пёс'],
    },
    box: 'Набор слов',
    start: 'Начать заново',
    empty: (n: number) => `Пропуск ${n}, пусто`,
    filled: (n: number, w: string) => `Пропуск ${n}: ${w}`,
  },
])(
  '[web-item-word-box/R4-S5] A student sees the answer form with the View and Send, UI language $ui',
  async ({ ui, target, bundle, content, box, start, empty, filled }) => {
    // given a student's lesson page with a word-box item, a theory and an unregistered item
    await setUiLanguage(ui)
    backend(target, content)
    setWide(true)

    // when the page is shown and the student picks, puts and empties words
    render(
      <ItemTypesContext value={registry}>
        <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
          <App />
        </MemoryRouter>
      </ItemTypesContext>,
      { onCaughtError },
    )
    await screen.findByText(bundle.items.wordBox.view.hint)
    const requests = fetchMock.mock.calls.length
    const texts = () =>
      within(screen.getByRole('list', { name: box }))
        .getAllByRole('button')
        .map((button) => button.textContent)
    const [fish, cat, bird, dog] = content.wordBox
    const pick = (word: string) =>
      fireEvent.click(
        within(screen.getByRole('list', { name: box })).getByRole('button', {
          name: word,
        }),
      )
    const gapOf = (name: string) =>
      screen.getByRole('button', {
        name: (accessible) => accessible.replace(/:(?=\S)/, ': ') === name,
      })
    pick(cat)
    fireEvent.click(gapOf(empty(1)))
    pick(bird)
    fireEvent.click(gapOf(empty(2)))
    fireEvent.click(gapOf(filled(2, bird)))

    // then the item shows its box in exactly the order received, never reshuffled, the used word
    // kept in its place
    expect(texts()).toEqual([
      fish,
      `${cat}${bundle.items.wordBox.view.used}`,
      bird,
      dog,
    ])

    // and the filled gap is shown in the text, and one form holds the instruction, the box,
    // the gaps, "Start again" and one "Check" button
    expect(gapOf(filled(1, cat)).textContent).toBe(filled(1, cat))
    const forms = document.querySelectorAll('form')
    expect(forms).toHaveLength(1)
    const form = within(forms[0])
    expect(form.getByText(bundle.items.wordBox.view.hint)).toBeTruthy()
    expect(form.getByRole('list', { name: box })).toBeTruthy()
    expect(forms[0].contains(gapOf(filled(1, cat)))).toBe(true)
    expect(forms[0].contains(gapOf(empty(2)))).toBe(true)
    expect(form.getByRole('button', { name: start })).toBeTruthy()
    expect(
      screen.getAllByRole('button', { name: bundle.studentLesson.check }),
    ).toHaveLength(1)
    expect(
      form.getByRole('button', { name: bundle.studentLesson.check }),
    ).toBeTruthy()

    // and no request is sent for the placements
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(
      fetchMock.mock.calls.filter(
        (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
      ),
    ).toEqual([])

    // and the line "cannot be shown yet" is gone for the type, the unregistered item keeps its
    // muted line and the theory item is shown as usual
    expect(screen.getAllByText(bundle.studentLesson.unsupported)).toHaveLength(
      1,
    )
    expect(screen.getByText('Say hello.')).toBeTruthy()
  },
)
