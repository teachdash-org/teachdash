import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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

function backend(
  target: string,
  content: unknown,
  extra: Record<string, () => Response> = {},
) {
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
    ...extra,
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

// Three items and five matches, two of them extras the content does not tell apart.
const withExtras = {
  left: ['apple', 'dog', 'house'],
  right: ['cycling', 'дом', 'яблоко', 'cooking', 'собака'],
}

async function openWithExtras(extra: Record<string, () => Response> = {}) {
  backend('en', withExtras, extra)
  setWide(true)
  render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
    { onCaughtError },
  )
  await screen.findByRole('button', { name: 'apple' })
}

// The markup of a match without its own text.
const bare = (button: Element) =>
  button.parentElement!.outerHTML.replaceAll(button.textContent!, '')

test('[web-item-matching/R7-S11] The student page offers the extras with nothing that marks them', async () => {
  // given a content with three items and five matches
  // when the page is shown
  await openWithExtras()

  // then there are three items and five matches in the order received
  const [items, matches] = screen
    .getAllByRole('list')
    .map((list) => Array.from(list.querySelectorAll('button')))
  expect(items).toHaveLength(3)
  expect(matches.map((button) => button.textContent)).toEqual(withExtras.right)

  // and no element tells an extra from a right: every match has the same markup
  expect(new Set(matches.map(bare)).size).toBe(1)

  // and the view writes nothing beyond the hint, the two headings and the texts
  const view = screen.getByRole('heading', { name: 'Items' }).parentElement!
    .parentElement!.parentElement!
  const words = en.items.matching.view
  expect(view.textContent).toBe(
    [
      words.hint,
      words.itemsHeading,
      ...withExtras.left,
      words.matchesHeading,
      ...withExtras.right,
    ].join(''),
  )
})

test('[web-item-matching/R7-S12] Matches left over do not stop Send, and a chosen extra is sent', async () => {
  // given the student's page with five matches
  await openWithExtras({
    'student/courses/11/lessons/5/items/i2/answer': () =>
      Response.json({ itemId: 'i2', result: 'wrong' }),
  })
  const press = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }))

  // when the student pairs every item, one with an extra, and presses "Send"
  press('apple')
  press('яблоко')
  press('dog')
  press('cycling')
  press('house')
  press('дом')
  press(en.studentLesson.check)

  // then one PUT holds the chosen text of each item in the left order
  const puts = () =>
    (fetchMock.mock.calls as [string, RequestInit | undefined][]).filter(
      ([, init]) => init?.method === 'PUT',
    )
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse(String(puts()[0][1]!.body))).toEqual({
    answer: ['яблоко', 'cycling', 'дом'],
  })
  // and no item is marked, and the matches left over have no badge and no message
  expect(screen.queryByText(en.items.matching.unitErrors.REQUIRED)).toBeNull()
  for (const name of ['cooking', 'собака']) {
    const left = screen.getByRole('button', { name })
    expect(left.querySelector('[aria-hidden="true"]')).toBeNull()
    expect(left.hasAttribute('aria-describedby')).toBe(false)
  }
})
