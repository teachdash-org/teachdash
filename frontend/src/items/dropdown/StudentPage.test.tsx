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

// The student's lesson page with the dropdown entry (web-item-dropdown R4-S6, D2), over the
// application registry.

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

function backend(target: string) {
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
                type: 'dropdown',
                title: null,
                content: {
                  segments: [
                    { type: 'text', text: 'The cat ' },
                    { type: 'gap', options: ['is', 'was', 'are'] },
                    { type: 'text', text: ' here.' },
                  ],
                },
              },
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
  { ui: 'en', target: 'en', bundle: en, gap: 'Gap 1' },
  { ui: 'ru', target: 'ru', bundle: ru, gap: 'Пропуск 1' },
])(
  '[web-item-dropdown/R4-S6] A student sees the answer form with the selects and Send, UI language $ui',
  async ({ ui, target, bundle, gap }) => {
    // given a student's lesson page with a dropdown, a theory and an unregistered item
    await setUiLanguage(ui)
    backend(target)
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
    const select = (await screen.findByRole('combobox', {
      name: gap,
    })) as HTMLSelectElement
    const requests = fetchMock.mock.calls.length
    fireEvent.change(select, { target: { value: '1' } })

    // then the dropdown is one form with its text, the select and one Check button
    expect(select.getAttribute('lang')).toBe(target)
    expect(select.options[0].textContent).toBe(bundle.items.dropdown.choose)
    expect(select.options[0].getAttribute('lang')).toBe(ui)
    const form = select.closest('form')!
    expect(
      within(form).getAllByRole('button', { name: bundle.studentLesson.check }),
    ).toHaveLength(1)
    expect(form.textContent).toContain('The cat')
    expect(document.querySelectorAll('form')).toHaveLength(1)

    // and the pick stays in the select and no request is sent for it
    expect(select.selectedOptions[0].textContent).toBe('was')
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
