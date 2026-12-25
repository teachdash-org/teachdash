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
import { reorderEntry } from './entry'

// The student's lesson page with the reorder entry (web-item-reorder R4-S5), over a registry
// that holds the entry (it is registered in group 5). The widths of the item column and the wrap
// rule are computed layout, which is in `e2e/itemReorder.spec.ts`.

const fetchMock = vi.fn()
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== reorderEntry.code),
  reorderEntry,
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

function backend(target: string, first: unknown, second: unknown) {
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
              { id: 'i2', type: 'reorder', title: null, content: first },
              { id: 'i3', type: 'reorder', title: null, content: second },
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
    // the units already shuffled, as the backend gives them
    first: {
      mode: 'words',
      entries: [
        {
          units: ['apples', 'I', 'green', 'like'],
          hint: 'Say what Anna likes',
        },
      ],
    },
    second: { mode: 'letters', entries: [{ units: ['t', 'c', 'a'] }] },
    bank: ['apples', 'I', 'green', 'like'],
    firstBank: 'Words to choose from',
    secondBank: 'Letters to choose from',
    answer: 'Your answer',
    start: 'Start again',
    hint: 'Say what Anna likes',
  },
  {
    ui: 'ru',
    target: 'ru',
    bundle: ru,
    first: {
      mode: 'words',
      entries: [
        {
          units: ['яблоки', 'Я', 'зелёные', 'люблю'],
          hint: 'Скажи, что любит Анна',
        },
      ],
    },
    second: { mode: 'letters', entries: [{ units: ['т', 'к', 'о'] }] },
    bank: ['яблоки', 'Я', 'зелёные', 'люблю'],
    firstBank: 'Слова на выбор',
    secondBank: 'Буквы на выбор',
    answer: 'Ваш ответ',
    start: 'Начать заново',
    hint: 'Скажи, что любит Анна',
  },
])(
  '[web-item-reorder/R4-S5] A student sees the answer form with the exercises and Send, UI language $ui',
  async ({
    ui,
    target,
    bundle,
    first,
    second,
    bank,
    firstBank,
    secondBank,
    answer,
    start,
    hint,
  }) => {
    // given a student's lesson page with two reorder items, a theory and an unregistered item
    await setUiLanguage(ui)
    backend(target, first, second)
    setWide(true)

    // when the page is shown and the student places and takes back units
    render(
      <ItemTypesContext value={registry}>
        <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
          <App />
        </MemoryRouter>
      </ItemTypesContext>,
      { onCaughtError },
    )
    await screen.findByText(hint)
    const requests = fetchMock.mock.calls.length
    const banks = screen.getAllByRole('list', { name: firstBank })
    const lines = screen.getAllByRole('list', { name: answer })
    const texts = (list: HTMLElement) =>
      Array.from(list.querySelectorAll('button')).map((b) => b.textContent)
    const click = (list: HTMLElement, name: string) =>
      fireEvent.click(
        Array.from(list.querySelectorAll('button')).find(
          (b) => b.textContent === name,
        )!,
      )
    const [second1, second2] = [
      first.entries[0].units[2],
      first.entries[0].units[1],
    ]
    click(banks[0], second1)
    click(banks[0], second2)
    click(lines[0], second1)

    // then each reorder item shows its units in exactly the order received, never reshuffled
    expect(banks).toHaveLength(1)
    expect(screen.getAllByRole('list', { name: secondBank })).toHaveLength(1)
    expect(texts(banks[0])).toEqual(bank.filter((unit) => unit !== second2))

    // and the picks are shown in the line, the hint and "Start again" are there, and each
    // reorder item has one "Check" button
    expect(texts(lines[0])).toEqual([second2])
    expect(screen.getByText(hint)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: start })).toHaveLength(2)
    expect(
      screen.getAllByRole('button', { name: bundle.studentLesson.check }),
    ).toHaveLength(2)
    for (const list of banks.concat(
      screen.getAllByRole('list', { name: secondBank }),
    )) {
      expect(
        within(list.closest('form')!).getAllByRole('button', {
          name: bundle.studentLesson.check,
        }),
      ).toHaveLength(1)
    }

    // and no request is sent for the picks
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
