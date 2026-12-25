import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page with the test entry (web-item-test R4-S6, D2), over the application's
// registry.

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
              { id: 'i2', type: 'test', title: null, content },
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
    // `multiple` absent in the second question, the options in their stored order
    content: {
      questions: [
        {
          text: 'Pick the colours',
          multiple: true,
          options: [{ text: 'red' }, { text: 'dog' }, { text: 'blue' }],
        },
        { text: 'Say hello', options: [{ text: 'hi' }, { text: 'bye' }] },
      ],
    },
    first: 'dog',
    legends: ['Pick the colours', 'Say hello'],
    options: [
      ['red', 'dog', 'blue'],
      ['hi', 'bye'],
    ],
  },
  {
    ui: 'ru',
    target: 'ru',
    bundle: ru,
    content: {
      questions: [
        {
          text: 'Выберите глагол',
          multiple: false,
          options: [{ text: 'стол' }, { text: 'бежать' }, { text: 'синий' }],
        },
      ],
    },
    first: 'бежать',
    legends: ['Выберите глагол'],
    options: [['стол', 'бежать', 'синий']],
  },
])(
  '[web-item-test/R4-S6] A student sees the live questions and no Send button, UI language $ui',
  async ({ ui, target, bundle, content, first, legends, options }) => {
    // given a student's lesson page with a test, a theory and an unregistered item
    await setUiLanguage(ui)
    backend(target, content)
    setWide(true)

    // when the page is shown and the student picks an option
    render(
      <ItemTypesContext value={registry}>
        <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
          <App />
        </MemoryRouter>
      </ItemTypesContext>,
      { onCaughtError },
    )
    const start = (await screen.findByLabelText(first)) as HTMLInputElement
    const requests = fetchMock.mock.calls.length
    fireEvent.click(start)

    // then the fieldsets and the options stand in exactly the order received
    const sets = Array.from(document.querySelectorAll('fieldset'))
    expect(sets.map((s) => s.querySelector('legend')!.textContent)).toEqual(
      legends,
    )
    expect(
      sets.map((s) =>
        Array.from(s.querySelectorAll('li > label')).map((l) => l.textContent),
      ),
    ).toEqual(options)

    // and the pick is shown as a checked input, no request is sent for it, and the fieldsets
    // stand in one form with exactly one "Check" button
    expect(start.checked).toBe(true)
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(
      fetchMock.mock.calls.filter(
        (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
      ),
    ).toEqual([])
    const forms = sets.map((set) => set.closest('form'))
    expect(forms[0]).not.toBeNull()
    expect(new Set(forms).size).toBe(1)
    expect(
      screen.getAllByRole('button', { name: bundle.studentLesson.check }),
    ).toHaveLength(1)
    expect(
      forms[0]!.contains(
        screen.getByRole('button', { name: bundle.studentLesson.check }),
      ),
    ).toBe(true)

    // and the unregistered item keeps its muted line and the theory item is shown as usual
    expect(screen.getByText(bundle.studentLesson.unsupported)).toBeTruthy()
    expect(screen.getByText('Say hello.')).toBeTruthy()
  },
)
