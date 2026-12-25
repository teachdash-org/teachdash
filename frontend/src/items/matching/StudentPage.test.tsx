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

// The student's lesson page with the matching entry (web-item-matching R4-S6, D2), over the
// application's registry.

const fetchMock = vi.fn()
const registry = ITEM_TYPES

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
              { id: 'i2', type: 'matching', title: null, content },
              {
                id: 'i3',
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
    content: {
      left: ['apple', 'dog', 'house'],
      right: ['дом', 'яблоко', 'собака'],
    },
    first: 'apple',
    second: 'яблоко',
    named: 'apple, pair 1',
  },
  {
    ui: 'ru',
    target: 'ru',
    bundle: ru,
    content: { left: ['Москва', 'Париж'], right: ['France', 'Russia'] },
    first: 'Москва',
    second: 'Russia',
    named: 'Москва, пара 1',
  },
])(
  '[web-item-matching/R4-S6] A student sees the answer form with the two lists and Send, UI language $ui',
  async ({ ui, target, bundle, content, first, second, named }) => {
    // given a student's lesson page with a matching, a theory and an unregistered item
    await setUiLanguage(ui)
    backend(target, content)
    setWide(true)

    // when the page is shown and the student makes a pair
    render(
      <ItemTypesContext value={registry}>
        <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
          <App />
        </MemoryRouter>
      </ItemTypesContext>,
      { onCaughtError },
    )
    const start = (await screen.findByRole('button', {
      name: first,
    })) as HTMLButtonElement
    const requests = fetchMock.mock.calls.length
    fireEvent.click(start)
    fireEvent.click(screen.getByRole('button', { name: second }))

    // then the right items stand in exactly the order received and carry the content language
    const lists = screen.getAllByRole('list')
    const matches = Array.from(lists[1].querySelectorAll('button'))
    expect(matches.map((b) => b.querySelector('[lang]')?.textContent)).toEqual(
      content.right,
    )
    expect(matches[0].querySelector('[lang]')?.getAttribute('lang')).toBe(
      target,
    )
    expect(
      Array.from(lists[0].querySelectorAll('button')).map(
        (b) => b.querySelector('[lang]')?.textContent,
      ),
    ).toEqual(content.left)

    // and the item is one form holding the two lists and exactly one Check button
    const form = start.closest('form')!
    expect(document.querySelectorAll('form')).toHaveLength(1)
    expect(within(form).getAllByRole('list')).toHaveLength(2)
    expect(
      within(form).getAllByRole('button', { name: bundle.studentLesson.check }),
    ).toHaveLength(1)
    expect(
      screen.getAllByRole('button', { name: bundle.studentLesson.check }),
    ).toHaveLength(1)

    // and the pair is shown with its badge and no request is sent for it
    expect(screen.getByRole('button', { name: named })).toBeTruthy()
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(
      fetchMock.mock.calls.filter(
        (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
      ),
    ).toEqual([])

    // and the unregistered item keeps its muted line and the theory item is shown as usual
    expect(screen.getByText(bundle.studentLesson.unsupported)).toBeTruthy()
    expect(screen.getByText('Say hello.')).toBeTruthy()
  },
)
