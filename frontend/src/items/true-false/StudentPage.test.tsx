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

// The student's lesson page with the true-false entry (web-item-true-false R4-S10), over the
// application's registry, which holds the entry. The widths of the item
// column are computed layout, which is in `e2e/itemTrueFalse.spec.ts`.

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
              { id: 'i2', type: 'true-false', title: null, content: first },
              { id: 'i3', type: 'true-false', title: null, content: second },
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
    first: {
      allowNotStated: true,
      statements: [
        { text: 'London is the capital of France.' },
        { text: 'Water boils at 100 degrees Celsius at sea level.' },
        { text: 'The guide speaks Italian.' },
      ],
    },
    // `allowNotStated` absent
    second: { statements: [{ text: 'The Earth is flat.' }] },
    legends: [
      'London is the capital of France.',
      'Water boils at 100 degrees Celsius at sea level.',
      'The guide speaks Italian.',
      'The Earth is flat.',
    ],
    words: [
      ['True', 'False', 'Not stated'],
      ['True', 'False', 'Not stated'],
      ['True', 'False', 'Not stated'],
      ['True', 'False'],
    ],
    pick: 'False',
  },
  {
    ui: 'ru',
    target: 'ru',
    bundle: ru,
    first: {
      allowNotStated: true,
      statements: [
        { text: 'Москва — столица России.' },
        { text: 'Гид говорит по-итальянски.' },
      ],
    },
    second: { allowNotStated: false, statements: [{ text: 'Земля плоская.' }] },
    legends: [
      'Москва — столица России.',
      'Гид говорит по-итальянски.',
      'Земля плоская.',
    ],
    words: [
      ['Верно', 'Неверно', 'Не указано'],
      ['Верно', 'Неверно', 'Не указано'],
      ['Верно', 'Неверно'],
    ],
    pick: 'Не указано',
  },
])(
  '[web-item-true-false/R4-S10] A student sees the live statements and the answer form with one Send button, UI language $ui',
  async ({ ui, target, bundle, first, second, legends, words, pick }) => {
    // given a student's lesson page with two true-false items, a theory and an unregistered item
    await setUiLanguage(ui)
    backend(target, first, second)
    setWide(true)

    // when the page is shown and the student picks an answer
    render(
      <ItemTypesContext value={registry}>
        <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
          <App />
        </MemoryRouter>
      </ItemTypesContext>,
      { onCaughtError },
    )
    await screen.findByText(legends[0])
    const requests = fetchMock.mock.calls.length
    const sets = Array.from(document.querySelectorAll('fieldset'))
    const start = Array.from(sets[1].querySelectorAll('label')).find(
      (label) => label.textContent === pick,
    )!
    fireEvent.click(start.querySelector('span')!)

    // then each item shows its statements in exactly the order received, "Not stated" only
    // where `allowNotStated` is true, each item in one form with exactly one "Check" button
    expect(sets.map((s) => s.querySelector('legend')!.textContent)).toEqual(
      legends,
    )
    expect(
      sets.map((s) =>
        Array.from(s.querySelectorAll('label')).map((l) => l.textContent),
      ),
    ).toEqual(words)
    const forms = sets.map((set) => set.closest('form'))
    expect(forms.every((form) => form !== null)).toBe(true)
    // the fieldsets of one item share one form (the last fieldset is the second item's, which
    // has its own), all in the received order
    const own = forms[forms.length - 1]
    expect(forms.slice(0, -1).every((form) => form === forms[0])).toBe(true)
    expect(own).not.toBe(forms[0])
    expect(
      screen.getAllByRole('button', { name: bundle.studentLesson.check }),
    ).toHaveLength(2)
    for (const form of new Set(forms)) {
      expect(
        within(form!).getAllByRole('button', {
          name: bundle.studentLesson.check,
        }),
      ).toHaveLength(1)
    }

    // and the pick is shown as a checked input and no request is sent for it
    expect((start.querySelector('input') as HTMLInputElement).checked).toBe(
      true,
    )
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
