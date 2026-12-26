import {
  act,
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
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'

// The student answers an item with no right answers (web-item-test R7-S12, R7-S13, R7-S16), on
// the lesson and homework pages over the application registry and a stubbed backend.

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const LESSON = 'student/courses/11/lessons/5'
const PUT = `${LESSON}/items/i2/answer`

type Handler = () => Response | Promise<Response>

const option = (text: string) => ({ text })

const oneQuestion = (text: string, unchecked: boolean) => ({
  unchecked,
  questions: [
    { text, multiple: false, options: [option('run'), option('table')] },
  ],
})

function backend(routes: Record<string, Handler>) {
  const all: Record<string, Handler> = {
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
          targetLanguage: 'en',
        },
      ]),
    'student/teachers': () => Response.json([]),
    'student/homework': () => Response.json([]),
    [`${LESSON}/answers`]: () => Response.json([]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler
        ? handler()
        : new Response(JSON.stringify({ status: 404, code: 'NOT_FOUND' }), {
            status: 404,
            headers: { 'Content-Type': 'application/problem+json' },
          }),
    )
  })
}

const lessonOf =
  (...items: { id: string; content: unknown }[]): Handler =>
  () =>
    Response.json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Warm-up',
          items: items.map((each) => ({
            type: 'test',
            title: null,
            ...each,
          })),
        },
      ],
    })

function open(path = '/student/courses/11/lessons/5') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
const bodyOf = (call: unknown[]) =>
  JSON.parse((call[1] as RequestInit).body as string)

function held() {
  let release!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { route: () => promise, release }
}

const forms = () => Array.from(document.querySelectorAll('form'))
const submitOf = (form: HTMLElement) =>
  form.querySelector('button[type="submit"]') as HTMLButtonElement

test.each(['en', 'ru'] as const)(
  '[web-item-test/R7-S12] An unchecked item reads "Send" and, while held, "Sending…", UI language %s',
  async (ui) => {
    await setUiLanguage(ui)
    const t = ui === 'ru' ? ru : en
    const put = held()
    backend({
      [LESSON]: lessonOf(
        { id: 'i2', content: oneQuestion('Pick one', true) },
        { id: 'i3', content: oneQuestion('Pick the verb', false) },
      ),
      [PUT]: put.route,
    })
    open()
    await waitFor(() => expect(forms()).toHaveLength(2))
    await act(async () => {})
    const [unchecked, checkedItem] = forms()
    const button = submitOf(unchecked)
    expect(
      within(button).getByText(t.studentLesson.send, { exact: true }),
    ).toBeTruthy()
    expect(within(unchecked).queryByText(t.studentLesson.check)).toBeNull()
    expect(
      within(submitOf(checkedItem)).getByText(t.studentLesson.check),
    ).toBeTruthy()

    fireEvent.click(button)

    await waitFor(() => expect(button.getAttribute('aria-busy')).toBe('true'))
    expect(button.disabled).toBe(true)
    expect(
      within(unchecked).getByRole('button', { name: t.studentLesson.sending }),
    ).toBe(button)
    expect(puts()).toHaveLength(1)
    expect(puts()[0][0]).toBe(`/api/${PUT}`)
    expect(bodyOf(puts()[0])).toEqual({ answer: [[]] })
    await act(async () => put.release(Response.json({ result: 'unchecked' })))
  },
)

test('[web-item-test/R7-S12] An unchecked item on the homework page keeps the label "Save"', async () => {
  backend({
    'student/homework/5': () =>
      Response.json({
        id: '5',
        courseId: '11',
        courseTitle: 'English B1',
        teacherName: 'Anna',
        title: 'Week 1',
        instruction: null,
        dueDate: null,
        status: 'new',
        createdAt: '2026-03-09T12:00:00Z',
        sentAt: null,
        reviewComment: null,
        reviewCommentAt: null,
        items: [
          {
            id: 'i2',
            type: 'test',
            title: null,
            content: oneQuestion('Pick one', true),
            lessonId: '5',
            lessonTitle: 'Greetings',
            available: true,
            state: 'todo',
            locked: false,
            answer: null,
          },
        ],
      }),
  })
  open('/student/homework/5')
  await screen.findByLabelText('run')
  await act(async () => {})
  expect(submitOf(forms()[0]).textContent).toContain('Save')
  expect(
    within(forms()[0]).queryByRole('button', { name: en.studentLesson.send }),
  ).toBeNull()
})

const twoKinds = (a: string, b: string, verbs: string[]) => ({
  unchecked: true,
  questions: [
    { text: a, multiple: false, options: [option(verbs[0]), option('table')] },
    { text: b, multiple: true, options: verbs.map(option) },
  ],
})

test.each([
  {
    ui: 'en' as const,
    bundle: en,
    waiting: 'Waiting for the teacher',
    texts: ['Pick a verb', 'Pick two verbs'],
    verbs: ['read', 'walk', 'jump'],
  },
  {
    ui: 'ru' as const,
    bundle: ru,
    waiting: 'Ждёт проверки учителем',
    texts: ['Выберите глагол', 'Выберите два глагола'],
    verbs: ['читать', 'ходить', 'прыгать'],
  },
])(
  '[web-item-test/R7-S13] After sending, the student waits for the teacher and sees no marks, UI language $ui',
  async ({ ui, bundle, waiting, texts, verbs }) => {
    await setUiLanguage(ui)
    let stored: number[][] | null = null
    const content = twoKinds(texts[0], texts[1], verbs)
    backend({
      [LESSON]: lessonOf({ id: 'i2', content }),
      [`${LESSON}/answers`]: () =>
        Response.json(
          stored === null
            ? []
            : [
                {
                  itemId: 'i2',
                  result: 'unchecked',
                  answer: stored,
                  marks: null,
                  acceptedAnswers: null,
                  submittedAt: '2026-03-02T09:05:00Z',
                  locked: false,
                  itemChanged: false,
                },
              ],
        ),
      [PUT]: () => {
        stored = bodyOf(puts().at(-1)!).answer
        return Response.json({
          result: 'unchecked',
          submittedAt: '2026-03-02T09:05:00Z',
          locked: false,
        })
      },
    })
    const inputs = () =>
      Array.from(document.querySelectorAll('input')) as HTMLInputElement[]
    const picks = () => inputs().flatMap((each, at) => (each.checked ? at : []))
    const ready = async () => {
      await waitFor(() => expect(inputs()).toHaveLength(5))
      await act(async () => {})
    }
    const announced = () =>
      Array.from(document.querySelectorAll('[role="status"], [aria-live]'))
        .map((region) => region.textContent)
        .filter((text) => text === waiting)
    const send = () =>
      screen.getByRole('button', { name: bundle.studentLesson.send })
    const expectWaiting = () => {
      // the visible item line and the hidden announcement
      expect(screen.getAllByText(waiting)).toHaveLength(2)
      expect(announced()).toEqual([waiting])
    }
    const expectUnmarkedView = () => {
      const fieldsets = Array.from(document.querySelectorAll('fieldset'))
      expect(fieldsets).toHaveLength(2)
      for (const fieldset of fieldsets) {
        // a marked unit holds the mark's icon and its hidden word
        expect(fieldset.querySelector('svg')).toBeNull()
        expect(fieldset.textContent).not.toContain(
          bundle.studentLesson.result.correct,
        )
      }
      expect(document.body.textContent).not.toMatch(
        /Right answer|Правильный ответ/,
      )
      expect(document.querySelector('ol[aria-label]')).toBeNull()
      expect(send()).toBeTruthy()
    }

    const first = open()
    await ready()
    fireEvent.click(inputs()[0])
    fireEvent.click(inputs()[2])
    fireEvent.click(inputs()[3])
    fireEvent.click(send())

    await waitFor(expectWaiting)
    expect(picks()).toEqual([0, 2, 3])
    expectUnmarkedView()

    first.unmount()
    open()
    await ready()
    await screen.findByText(waiting)
    expect(picks()).toEqual([0, 2, 3])
    expectUnmarkedView()
    expect(
      screen.getByRole('button', {
        name: new RegExp(`^${bundle.studentLesson.restart.item.action}`),
      }),
    ).toBeTruthy()

    fireEvent.click(inputs()[4])
    fireEvent.click(send())

    await waitFor(expectWaiting)
    expect(picks()).toEqual([0, 2, 3, 4])
    expect(puts()).toHaveLength(2)
    expect(bodyOf(puts()[1])).toEqual({
      answer: [[0], [0, 1, 2]],
    })
    expectUnmarkedView()
  },
)

test('[web-item-test/R7-S16] A changed unchecked item keeps the note on the student page and draws no rows', async () => {
  backend({
    [LESSON]: lessonOf({ id: 'i2', content: oneQuestion('Pick one', true) }),
    [`${LESSON}/answers`]: () =>
      Response.json([
        {
          itemId: 'i2',
          result: 'unchecked',
          answer: [[4]],
          marks: null,
          acceptedAnswers: null,
          submittedAt: '2026-03-02T09:05:00Z',
          locked: false,
          itemChanged: true,
        },
      ]),
  })
  open()
  await screen.findByLabelText('run')
  await act(async () => {})
  const note = screen.getByText(en.studentLesson.itemChanged)
  expect(note.closest('[role="status"]')).not.toBeNull()
  expect(document.querySelector('ol[aria-label]')).toBeNull()
})
