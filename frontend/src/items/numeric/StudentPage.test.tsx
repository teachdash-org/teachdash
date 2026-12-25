import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
} from '../registry'

// The student's lesson page with the numeric entry (web-item-numeric R4-S6, D13), over a test
// registry with the entry through `ItemTypesContext`.

const fetchMock = vi.fn()
const registry: readonly AnyItemTypeEntry[] = ITEM_TYPES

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
              { id: 'i2', type: 'numeric', title: null, content },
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
    // `unit` absent in the second question
    content: {
      questions: [
        { text: 'How fast is the train?', unit: 'km/h' },
        { text: 'Freezing point?' },
      ],
    },
    names: ['How fast is the train? km/h', 'Freezing point?'],
    texts: ['How fast is the train?', 'Freezing point?'],
  },
  {
    ui: 'ru',
    target: 'ru',
    bundle: ru,
    content: {
      questions: [{ text: 'Какая у поезда скорость?', unit: 'км/ч' }],
    },
    names: ['Какая у поезда скорость? км/ч'],
    texts: ['Какая у поезда скорость?'],
  },
])(
  '[web-item-numeric/R4-S6] A student sees the live questions in a form with one Send button, UI language $ui',
  async ({ ui, target, bundle, content, names, texts }) => {
    // given a student's lesson page with a numeric, a theory and an unregistered item
    await setUiLanguage(ui)
    backend(target, content)
    setWide(true)

    // when the page is shown and the student types a value
    render(
      <ItemTypesContext value={registry}>
        <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
          <App />
        </MemoryRouter>
      </ItemTypesContext>,
      { onCaughtError },
    )
    const first = (await screen.findByRole('textbox', {
      name: names[0],
    })) as HTMLInputElement
    const requests = fetchMock.mock.calls.length
    fireEvent.change(first, { target: { value: '42' } })

    // then the questions stand in exactly the order received
    const labels = Array.from(document.querySelectorAll('label[for]'))
    expect(labels.map((label) => label.textContent)).toEqual(texts)
    expect(
      screen
        .getAllByRole('textbox')
        .map((input) => input.getAttribute('aria-labelledby')),
    ).toHaveLength(names.length)

    // and the inputs stand in one form with exactly one Check button; the typed value is shown
    // and no request is made
    expect(first.value).toBe('42')
    const sends = screen.getAllByRole('button', {
      name: bundle.studentLesson.check,
    })
    expect(sends).toHaveLength(1)
    const form = first.closest('form')!
    expect(form).toBeTruthy()
    expect(form.contains(sends[0])).toBe(true)
    expect(document.querySelectorAll('form')).toHaveLength(1)
    expect(
      screen
        .getAllByRole('textbox')
        .every((input) => input.closest('form') === form),
    ).toBe(true)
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
