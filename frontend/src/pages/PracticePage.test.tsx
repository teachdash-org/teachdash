import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { setWide } from '../test-viewport'
import { icons } from '../ui/icons'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

const ENTRY = {
  id: '1',
  text: 'apple',
  translation: 'яблоко',
  context: null,
  sourceLanguage: 'en',
  translationLanguage: 'ru',
  course: null,
  lesson: null,
  addedBy: 'STUDENT',
  practice: null,
}

type Handler = (url: URL) => Response | Promise<Response>

const BATCH = 'student/vocabulary/practice'

function backend(role: string | null, practice?: Handler) {
  const routes: Record<string, Handler> = {
    me: () =>
      role === null
        ? problem(401, 'UNAUTHENTICATED')
        : Response.json({
            id: '1',
            name: 'Sam Student',
            email: 's@example.com',
            role,
            timeZone: 'UTC',
            nativeLanguage: 'ru',
          }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': () => Response.json([]),
    'student/vocabulary': () => Response.json({ items: [ENTRY], total: 1 }),
    'admin/teachers': () => Response.json({ items: [], total: 0 }),
    'teacher/courses': () => Response.json({ items: [], total: 0 }),
    [BATCH]: practice ?? (() => batch([])),
  }
  fetchMock.mockImplementation((url: string) => {
    const [path] = url.replace('/api/', '').split('?')
    const handler = routes[path]
    return Promise.resolve(
      handler
        ? handler(new URL(url, 'http://localhost'))
        : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

function Probe() {
  const location = useLocation()
  const type = useNavigationType()
  return (
    <output data-testid="location">{`${location.pathname}|${type}`}</output>
  )
}

function open(path: string, wide = true) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
}

const here = () => screen.getByTestId('location').textContent
const practiceRequests = () =>
  fetchMock.mock.calls.filter((call) =>
    String(call[0]).includes('vocabulary/practice'),
  )
const heading = (name: string) =>
  screen.findByRole('heading', { level: 1, name })

test('[web-vocabulary/R6-S1] Only a student reaches the practice page', async () => {
  for (const [role, landing, path] of [
    ['ADMIN', en.rail.teachers, '/admin'],
    ['TEACHER', en.rail.courses, '/teacher'],
    [null, en.login.title, '/login'],
  ] as const) {
    // given
    backend(role)

    // when
    const view = open('/student/vocabulary/practice')

    // then
    expect(await heading(landing)).toBeTruthy()
    await act(async () => {})
    expect(here()).toContain(`${path}|`)
    expect(practiceRequests()).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // and a student stays
  backend('STUDENT')
  open('/student/vocabulary/practice')
  expect(await heading(en.vocabulary.practice.title)).toBeTruthy()
})

test('[web-vocabulary/R6-S2] Practise opens the practice page', async () => {
  for (const [language, wide] of [
    ['en', true],
    ['en', false],
    ['ru', true],
    ['ru', false],
  ] as const) {
    // given
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    backend('STUDENT')
    const view = open('/student/vocabulary', wide)
    await screen.findByText('apple')

    // then "Practise" is a quiet link with the play icon before "Add word"
    const link = within(screen.getByRole('main')).getByRole('link', {
      name: copy.vocabulary.practice.action,
    })
    expect(link.className).toContain('quiet')
    const sample = render(<icons.play />)
    expect(link.querySelector('svg')!.innerHTML).toBe(
      sample.container.querySelector('svg')!.innerHTML,
    )
    sample.unmount()
    const add = within(screen.getByRole('main')).getByRole('button', {
      name: copy.vocabulary.add.action,
    })
    expect(
      link.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // when
    fireEvent.click(link)

    // then
    const title = await heading(copy.vocabulary.practice.title)
    await waitForFocus(title)
    expect(here()).toBe('/student/vocabulary/practice|PUSH')

    // and the way back leads to the dictionary
    if (wide) {
      const back = screen.getByRole('link', {
        name: copy.vocabulary.practice.back,
      })
      expect(back.getAttribute('href')).toBe('/student/vocabulary')
      fireEvent.click(back)
    } else {
      const back = screen.getByRole('button', {
        name: `${copy.titleBar.back}: ${copy.rail.dictionary}`,
      })
      expect(back.parentElement!.parentElement!.textContent).toContain(
        copy.rail.dictionary,
      )
      expect(
        screen.queryByRole('link', { name: copy.vocabulary.practice.back }),
      ).toBeNull()
      fireEvent.click(back)
    }
    expect(await heading(copy.rail.dictionary)).toBeTruthy()
    expect(here()).toBe('/student/vocabulary|PUSH')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R6-S5] Dictionary stays current on the practice page', async () => {
  for (const wide of [true, false]) {
    // given
    backend('STUDENT')
    const view = open('/student/vocabulary/practice', wide)
    await heading(en.vocabulary.practice.title)
    const nav = screen.getByRole('navigation', { name: en.rail.label })
    // The links and buttons of the bar itself; the menus' items are not among them.
    const current = () =>
      Array.from(nav.children)
        .filter((item) => item.getAttribute('aria-current') === 'page')
        .map((item) => item.textContent)

    // when, at 360 CSS px, "More" is opened
    if (wide) {
      // then
      expect(current()).toEqual([en.rail.dictionary])
    } else {
      expect(current()).toEqual([en.rail.more])
      fireEvent.click(within(nav).getByRole('button', { name: en.rail.more }))
      const menu = screen.getByRole('menu')
      expect(
        within(menu)
          .getByRole('menuitem', { name: en.rail.dictionary })
          .getAttribute('aria-current'),
      ).toBe('page')
      expect(
        Array.from(
          document.querySelectorAll('[aria-current="page"]'),
          (item) => item.textContent,
        ),
      ).toEqual([en.rail.more, en.rail.dictionary])
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

const pairOf = (
  sourceLanguage: string,
  translationLanguage: string,
  total: number,
  learned: number,
) => ({ sourceLanguage, translationLanguage, total, learned })

const EN_RU = pairOf('en', 'ru', 12, 3)
const RU_EN = pairOf('ru', 'en', 1, 0)

// A practice response: the default pair is the first one unless `first` says otherwise.
const batch = (
  pairs: ReturnType<typeof pairOf>[],
  tasks: unknown[] = [],
  first = pairs[0],
) =>
  Response.json({
    mode: 'TYPE',
    sourceLanguage: first?.sourceLanguage ?? null,
    translationLanguage: first?.translationLanguage ?? null,
    pairs,
    tasks,
  })

const CHOOSE_TASK = {
  entryId: '1',
  prompt: 'apple',
  options: ['яблоко', 'груша', 'слива', 'инжир'],
}
const TYPE_TASK = { entryId: '1', prompt: 'яблоко' }

// The arrival request (no language named) gets `arrival`, every later one `started`.
function practice(
  arrival: () => Response | Promise<Response>,
  started?: Handler,
) {
  backend('STUDENT', (url) =>
    url.searchParams.has('sourceLanguage') && started
      ? started(url)
      : arrival(),
  )
}

// A response that waits for `answer`.
function held() {
  let answer: (response: Response) => void = () => {}
  let fail: (error: Error) => void = () => {}
  const response = new Promise<Response>((resolve, reject) => {
    answer = resolve
    fail = reject
  })
  return { response, answer, fail }
}

const query = (call: number) =>
  String(practiceRequests()[call][0]).split('?')[1]
const radio = (name: string) =>
  screen.getByRole<HTMLInputElement>('radio', { name })
const startButton = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.vocabulary.practice.start,
  })
const languages = () =>
  screen.getByRole<HTMLSelectElement>('combobox', {
    name: en.vocabulary.practice.languages,
  })
const retryName = { name: en.ui.tryAgain }

async function openStart() {
  open('/student/vocabulary/practice')
  await screen.findByRole('radio', { name: en.vocabulary.practice.type })
}

test('[web-vocabulary/R6-S6] The start view offers the modes and the pairs', async () => {
  for (const pairs of [[EN_RU, RU_EN], [EN_RU]]) {
    // given
    practice(() => batch(pairs))

    // when
    await openStart()

    // then
    expect(practiceRequests()).toHaveLength(1)
    expect(practiceRequests()[0][0]).toBe(
      '/api/student/vocabulary/practice?mode=TYPE',
    )
    const group = screen.getByRole('group', {
      name: en.vocabulary.practice.mode,
    })
    expect(within(group).getAllByRole('radio')).toEqual([
      radio(en.vocabulary.practice.choose),
      radio(en.vocabulary.practice.type),
    ])
    expect(radio(en.vocabulary.practice.choose).checked).toBe(true)
    expect(startButton().className).toContain('primary')
    if (pairs.length > 1) {
      expect(languages().value).toBe('en-ru')
      expect(
        Array.from(languages().options, (option) => option.textContent),
      ).toEqual([
        'English – Russian (12 words, 3 learned)',
        'Russian – English (1 word, 0 learned)',
      ])
      expect(
        languages().compareDocumentPosition(group) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    } else {
      expect(
        screen.queryByRole('combobox', {
          name: en.vocabulary.practice.languages,
        }),
      ).toBeNull()
    }
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R6-S7] Start loads a batch of the chosen mode and pair', async () => {
  for (const [mode, task] of [
    ['CHOOSE', CHOOSE_TASK],
    ['TYPE', TYPE_TASK],
  ] as const) {
    // given
    const gate = held()
    practice(
      () => batch([EN_RU, RU_EN]),
      () => gate.response,
    )
    await openStart()
    fireEvent.change(languages(), { target: { value: 'ru-en' } })
    fireEvent.click(
      radio(
        mode === 'CHOOSE'
          ? en.vocabulary.practice.choose
          : en.vocabulary.practice.type,
      ),
    )
    const start = startButton()
    start.focus()
    // a held Enter or Space is refused, a first press is not
    for (const key of ['Enter', ' ']) {
      expect(fireEvent.keyDown(start, { key, repeat: true })).toBe(false)
      expect(fireEvent.keyDown(start, { key })).toBe(true)
    }

    // when
    fireEvent.click(start)
    fireEvent.click(start)

    // then
    expect(practiceRequests()).toHaveLength(2)
    expect(query(1)).toBe(
      `mode=${mode}&sourceLanguage=ru&translationLanguage=en`,
    )
    expect(document.activeElement).toBe(
      await heading(en.vocabulary.practice.title),
    )
    expect(start.disabled).toBe(true)
    expect(start.getAttribute('aria-busy')).toBe('true')
    expect(within(start).getByText(en.ui.loading).textContent).toBe(
      en.ui.loading,
    )
    expect(radio(en.vocabulary.practice.choose).disabled).toBe(true)
    expect(radio(en.vocabulary.practice.type).disabled).toBe(true)
    expect(languages().disabled).toBe(true)

    // and the first task of the response is shown
    await act(async () => {
      gate.answer(
        batch([EN_RU, RU_EN], [task, { ...task, entryId: '2' }], RU_EN),
      )
    })
    expect(screen.getByText('1 of 2')).toBeTruthy()
    expect(screen.getByText(task.prompt).getAttribute('lang')).toBe(
      mode === 'CHOOSE' ? 'ru' : 'en',
    )
    expect(
      screen.queryByRole('button', { name: en.vocabulary.practice.start }),
    ).toBeNull()
    expect(document.activeElement).not.toBe(document.body)
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R6-S8] A dictionary with no words', async () => {
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    await setUiLanguage(language)
    practice(() => batch([]))

    // when
    open('/student/vocabulary/practice')

    // then
    expect(await screen.findByText(copy.vocabulary.practice.empty)).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: copy.vocabulary.practice.openDictionary })
        .getAttribute('href'),
    ).toBe('/student/vocabulary')
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.queryByRole('group')).toBeNull()
    expect(
      screen.queryByRole('combobox', {
        name: copy.vocabulary.practice.languages,
      }),
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: copy.vocabulary.practice.start }),
    ).toBeNull()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R6-S9] A fully learned pair', async () => {
  const learned = pairOf('en', 'ru', 4, 4)
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const pairs of [[learned, RU_EN], [learned]]) {
      // given
      await setUiLanguage(language)
      practice(() => batch(pairs))

      // when
      open('/student/vocabulary/practice')

      // then
      expect(
        await screen.findByText(copy.vocabulary.practice.allLearned),
      ).toBeTruthy()
      expect(screen.queryByRole('radio')).toBeNull()
      expect(
        screen.queryByRole('button', { name: copy.vocabulary.practice.start }),
      ).toBeNull()
      const select = screen.queryByRole('combobox', {
        name: copy.vocabulary.practice.languages,
      })
      if (pairs.length === 1) {
        expect(select).toBeNull()
      } else {
        // and the other pair has the form, with no new request
        fireEvent.change(select!, { target: { value: 'ru-en' } })
        expect(screen.getAllByRole('radio')).toHaveLength(2)
        expect(
          screen.getByRole('button', { name: copy.vocabulary.practice.start }),
        ).toBeTruthy()
        expect(
          screen.queryByText(copy.vocabulary.practice.allLearned),
        ).toBeNull()
        expect(practiceRequests()).toHaveLength(1)
      }
      cleanup()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R6-S10] Too few different translations for a choice', async () => {
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    await setUiLanguage(language)
    practice(
      () => batch([EN_RU, RU_EN]),
      (url) =>
        url.searchParams.get('mode') === 'CHOOSE'
          ? problem(409, 'NOT_ENOUGH_ENTRIES')
          : batch([EN_RU, RU_EN], [TYPE_TASK]),
    )
    open('/student/vocabulary/practice')
    const start = () =>
      screen.getByRole('button', { name: copy.vocabulary.practice.start })
    const choose = () => radio(copy.vocabulary.practice.choose)
    await screen.findByRole('radio', { name: copy.vocabulary.practice.choose })
    const select = () =>
      screen.getByRole('combobox', {
        name: copy.vocabulary.practice.languages,
      })

    // when
    await act(async () => {
      fireEvent.click(start())
    })

    // then
    expect(choose().disabled).toBe(true)
    const described = choose().getAttribute('aria-describedby')!
    expect(document.getElementById(described)!.textContent).toBe(
      copy.vocabulary.practice.chooseHint,
    )
    expect(radio(copy.vocabulary.practice.type).checked).toBe(true)
    expect(document.activeElement).toBe(radio(copy.vocabulary.practice.type))
    expect(screen.queryByRole('alert')).toBeNull()

    // and another pair allows the choice again
    fireEvent.change(select(), { target: { value: 'ru-en' } })
    expect(choose().disabled).toBe(false)
    expect(choose().getAttribute('aria-describedby')).toBeNull()
    expect(screen.queryByText(copy.vocabulary.practice.chooseHint)).toBeNull()

    // and "Start" loads a TYPE batch
    await act(async () => {
      fireEvent.click(start())
    })
    expect(query(2)).toBe('mode=TYPE&sourceLanguage=ru&translationLanguage=en')
    expect(screen.getByText(TYPE_TASK.prompt)).toBeTruthy()
    cleanup()
    fetchMock.mockReset()
  }
})

const FAILURES: [string, () => Response | Promise<Response>][] = [
  ['a network error', () => Promise.reject(new TypeError('offline'))],
  ['a 500', () => problem(500, 'INTERNAL_ERROR')],
  ['a body that is not a batch', () => Response.json({})],
]

test('[web-vocabulary/R6-S11] The page fails to load', async () => {
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const [kind, failure] of FAILURES) {
      // given the first request held
      await setUiLanguage(language)
      let gate = held()
      practice(() => gate.response)
      open('/student/vocabulary/practice')
      await heading(copy.vocabulary.practice.title)
      expect(await screen.findByText(copy.ui.loading)).toBeTruthy()
      const failNow = async () => {
        await act(async () => {
          void Promise.resolve(failure()).then(gate.answer, gate.fail)
        })
      }

      // when it fails
      await failNow()

      // then
      const alert = screen.getByRole('alert')
      expect(alert.textContent, kind).toBe(copy.vocabulary.practice.loadFailed)
      const retry = screen.getByRole('button', { name: copy.ui.tryAgain })
      expect(retry.className).toContain('secondary')
      expect(screen.queryByRole('radio')).toBeNull()
      expect(
        screen.queryByRole('button', { name: copy.vocabulary.practice.start }),
      ).toBeNull()
      expect(screen.queryByText(copy.ui.loading)).toBeNull()

      // and a pending retry keeps focus and sends nothing twice
      gate = held()
      retry.focus()
      fireEvent.click(retry)
      fireEvent.click(retry)
      expect(retry.getAttribute('aria-disabled')).toBe('true')
      expect(document.activeElement).toBe(retry)
      expect(practiceRequests()).toHaveLength(2)

      // and a failed retry keeps the alert and the button
      await failNow()
      expect(screen.getByRole('alert').textContent).toBe(
        copy.vocabulary.practice.loadFailed,
      )
      expect(document.activeElement).toBe(retry)

      // and a successful one shows the start view and focuses the h1
      gate = held()
      fireEvent.click(retry)
      await act(async () => {
        gate.answer(batch([EN_RU]))
      })
      expect(
        screen.getByRole('button', { name: copy.vocabulary.practice.start }),
      ).toBeTruthy()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1 }),
      )
      cleanup()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R6-S12] Start fails', async () => {
  for (const [kind, failure, message] of [
    [...FAILURES[0], en.errors.generic],
    [...FAILURES[1], en.errors.INTERNAL_ERROR],
    ['a 403', () => problem(403, 'FORBIDDEN'), en.errors.FORBIDDEN],
    [...FAILURES[2], en.errors.generic],
  ] as const) {
    // given
    let next: () => Response | Promise<Response> = failure
    practice(
      () => batch([EN_RU, RU_EN]),
      () => next(),
    )
    await openStart()
    fireEvent.click(radio(en.vocabulary.practice.type))
    const title = screen.getByRole('heading', { level: 1 })

    // when
    await act(async () => {
      fireEvent.click(startButton())
    })

    // then the form and its choices stay, with the alert and "Try again" under it
    expect(screen.getByRole('alert').textContent, kind).toBe(message)
    expect(radio(en.vocabulary.practice.type).checked).toBe(true)
    expect(languages().value).toBe('en-ru')
    const retry = screen.getByRole<HTMLButtonElement>('button', retryName)
    expect(
      startButton().compareDocumentPosition(retry) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(document.activeElement).toBe(startButton())

    // and "Try again" sends the same request, held
    let gate = held()
    next = () => gate.response
    retry.focus()
    fireEvent.click(retry)
    expect(practiceRequests()).toHaveLength(3)
    expect(query(2)).toBe(query(1))
    expect(document.activeElement).toBe(title)
    expect(retry.disabled).toBe(true)
    expect(retry.getAttribute('aria-busy')).toBe('true')
    expect(within(retry).getByText(en.ui.loading)).toBeTruthy()
    expect(startButton().disabled).toBe(true)
    expect(radio(en.vocabulary.practice.choose).disabled).toBe(true)
    expect(radio(en.vocabulary.practice.type).disabled).toBe(true)
    expect(languages().disabled).toBe(true)

    // and another failure keeps the alert, with focus on "Try again"
    await act(async () => {
      gate.answer(problem(500, 'INTERNAL_ERROR'))
    })
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(document.activeElement).toBe(retry)

    // and changing the mode or the pair removes the alert
    fireEvent.click(radio(en.vocabulary.practice.choose))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', retryName)).toBeNull()
    next = failure
    await act(async () => {
      fireEvent.click(startButton())
    })
    fireEvent.change(languages(), { target: { value: 'ru-en' } })
    expect(screen.queryByRole('alert')).toBeNull()

    // and success shows the first task
    await act(async () => {
      fireEvent.click(startButton())
    })
    gate = held()
    next = () => gate.response
    fireEvent.click(screen.getByRole('button', retryName))
    await act(async () => {
      gate.answer(batch([EN_RU, RU_EN], [CHOOSE_TASK]))
    })
    expect(screen.getByText(CHOOSE_TASK.prompt)).toBeTruthy()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R6-S13] A started batch has no tasks', async () => {
  const ruEn = pairOf('ru', 'en', 5, 1)
  for (const [name, pairs, expected] of [
    ['the pair learned', [pairOf('en', 'ru', 12, 12), ruEn], 'learned'],
    ['no words', [], 'empty'],
    ['the pair gone', [ruEn], 'first'],
  ] as const) {
    // given
    practice(
      () => batch([EN_RU, ruEn]),
      () => batch([...pairs], [], EN_RU),
    )
    await openStart()

    // when
    await act(async () => {
      fireEvent.click(startButton())
    })

    // then
    if (expected === 'learned') {
      expect(screen.getByText(en.vocabulary.practice.allLearned)).toBeTruthy()
      expect(languages().value).toBe('en-ru')
      expect(screen.queryByRole('radio')).toBeNull()
    } else if (expected === 'empty') {
      expect(screen.getByText(en.vocabulary.practice.empty)).toBeTruthy()
      expect(screen.queryByRole('radio')).toBeNull()
    } else {
      // one pair left: no select, and its numbers are the ones judged
      expect(
        screen.queryByRole('combobox', {
          name: en.vocabulary.practice.languages,
        }),
      ).toBeNull()
      expect(startButton().disabled).toBe(false)
      await act(async () => {
        fireEvent.click(startButton())
      })
      expect(query(2)).toContain('sourceLanguage=ru&translationLanguage=en')
    }
    expect(screen.queryByRole('alert'), name).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1 }),
    )
    cleanup()
    fetchMock.mockReset()
  }

  // and with other pairs left, the first one is selected with its numbers
  practice(
    () => batch([EN_RU, ruEn]),
    () => batch([ruEn, pairOf('de', 'ru', 2, 0)], [], EN_RU),
  )
  await openStart()
  await act(async () => {
    fireEvent.click(startButton())
  })
  expect(languages().value).toBe('ru-en')
  expect(languages().options[0].textContent).toBe(
    'Russian – English (5 words, 1 learned)',
  )
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
})

// A `CHOOSE` or `TYPE` task of the entry `id`; the first has the texts of the tasks above.
const chooseTask = (id: number) => ({
  ...CHOOSE_TASK,
  entryId: String(id),
  prompt: id === 1 ? 'apple' : `word ${id}`,
})
const typeTask = (id: number) => ({
  entryId: String(id),
  prompt: id === 1 ? 'яблоко' : `перевод ${id}`,
})
const tasksOf = (mode: Mode, count: number) =>
  Array.from({ length: count }, (_, index) =>
    (mode === 'CHOOSE' ? chooseTask : typeTask)(index + 1),
  )

type Mode = 'CHOOSE' | 'TYPE'
type Answering = () => Response | Promise<Response>

const result = (changes: object = {}) =>
  Response.json({
    correct: true,
    expected: 'яблоко',
    streak: 1,
    learned: false,
    ...changes,
  })

const ANSWER_URL = /vocabulary\/(\d+)\/practice$/

const answerRequests = () =>
  fetchMock.mock.calls.filter((call) => ANSWER_URL.test(String(call[0])))
const sentTo = (call: number) => String(answerRequests()[call][0])
const sentBody = (call: number) =>
  String((answerRequests()[call][1] as RequestInit).body)

// Opens the page and starts a session of `tasks`; `answer` answers every POST.
async function startSession(
  mode: Mode,
  tasks: unknown[],
  answer: Answering,
  pairs = [EN_RU],
) {
  practice(
    () => batch(pairs),
    () => batch(pairs, tasks),
  )
  const others = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    ANSWER_URL.test(url)
      ? Promise.resolve(answer())
      : (others(url, init) as Promise<Response>),
  )
  open('/student/vocabulary/practice')
  await screen.findByRole('radio', { name: en.vocabulary.practice.type })
  fireEvent.click(
    radio(
      mode === 'CHOOSE'
        ? en.vocabulary.practice.choose
        : en.vocabulary.practice.type,
    ),
  )
  await act(async () => {
    fireEvent.click(startButton())
  })
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const optionGroup = () => screen.getByRole('group')
const answerInput = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: en.vocabulary.practice.answer,
  })
const OPTIONS = CHOOSE_TASK.options
// The texts that describe or name an element through its `attribute`.
const textsOf = (element: Element, attribute: string) =>
  element
    .getAttribute(attribute)!
    .split(' ')
    .map((id) => document.getElementById(id)!.textContent)
// The status regions of the page, which must be there before their text.
const statuses = () => screen.getAllByRole('status')

async function press(element: Element) {
  await act(async () => {
    fireEvent.click(element)
  })
}

async function typeAndCheck(value: string) {
  fireEvent.change(answerInput(), { target: { value } })
  await act(async () => {
    fireEvent.submit(answerInput().closest('form')!)
  })
}

const reset = () => {
  cleanup()
  fetchMock.mockReset()
}

test('[web-vocabulary/R7-S1] A choose-the-translation task', async () => {
  // given
  await startSession('CHOOSE', tasksOf('CHOOSE', 10), () => result())

  // then
  expect(screen.getByText('1 of 10')).toBeTruthy()
  expect(screen.getByText('apple').getAttribute('lang')).toBe('en')
  const group = optionGroup()
  const buttons = within(group).getAllByRole('button')
  expect(buttons).toEqual(OPTIONS.map((option) => button(option)))
  for (const [index, each] of buttons.entries()) {
    const text = within(each).getByText(OPTIONS[index])
    expect(text.getAttribute('lang')).toBe('ru')
    const digit = within(each).getByText(String(index + 1))
    expect(digit.getAttribute('aria-hidden')).toBe('true')
  }
  expect(button(en.vocabulary.practice.end).className).toContain('quiet')
  expect(document.activeElement).toBe(group)
  expect(textsOf(group, 'aria-labelledby')).toEqual(['apple'])
  expect(textsOf(group, 'aria-describedby')).toEqual(['1 of 10'])
})

test('[web-vocabulary/R7-S2] A type-the-word task', async () => {
  // given
  await startSession('TYPE', tasksOf('TYPE', 10), () => result())

  // then
  expect(screen.getByText('1 of 10')).toBeTruthy()
  expect(screen.getByText('яблоко').getAttribute('lang')).toBe('ru')
  const input = answerInput()
  for (const [name, value] of [
    ['lang', 'en'],
    ['autocomplete', 'off'],
    ['autocapitalize', 'off'],
    ['autocorrect', 'off'],
    ['spellcheck', 'false'],
  ]) {
    expect(input.getAttribute(name), name).toBe(value)
  }
  expect(button(en.vocabulary.practice.check).className).toContain('primary')
  expect(button(en.vocabulary.practice.end)).toBeTruthy()
  expect(document.activeElement).toBe(input)
  expect(textsOf(input, 'aria-describedby')).toEqual(['яблоко', '1 of 10'])
})

test('[web-vocabulary/R7-S3] Choosing an option sends it once', async () => {
  // given the response held
  const gate = held()
  await startSession('CHOOSE', [chooseTask(7)], () => gate.response)
  const chosen = button('груша')
  chosen.focus()

  // when
  fireEvent.click(chosen)
  fireEvent.click(chosen)

  // then
  expect(answerRequests()).toHaveLength(1)
  expect(sentTo(0)).toBe('/api/student/vocabulary/7/practice')
  expect((answerRequests()[0][1] as RequestInit).method).toBe('POST')
  expect(sentBody(0)).toBe('{"mode":"CHOOSE","answer":"груша"}')
  expect(document.activeElement).toBe(optionGroup())
  expect(chosen.disabled).toBe(true)
  expect(chosen.getAttribute('aria-busy')).toBe('true')
  expect(within(chosen).getByText(en.vocabulary.practice.checking)).toBeTruthy()
  // the hidden label keeps the button's size
  expect(
    within(chosen).getByText('груша').closest('[aria-hidden="true"]'),
  ).not.toBeNull()
  for (const other of ['яблоко', 'слива', 'инжир']) {
    expect(button(other).disabled).toBe(false)
    expect(button(other).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button(other))
  }
  expect(answerRequests()).toHaveLength(1)
})

test('[web-vocabulary/R7-S4] Feedback for a chosen translation', async () => {
  for (const [chosen, changes, word, line] of [
    ['яблоко', {}, 'right', en.studentLesson.result.correct],
    ['груша', { correct: false }, 'wrong', en.studentLesson.result.wrong],
    [
      'груша',
      { correct: false, expected: 'айва' },
      'wrong',
      en.studentLesson.result.wrong,
    ],
  ] as const) {
    // given
    const gate = held()
    await startSession('CHOOSE', tasksOf('CHOOSE', 2), () => gate.response)
    const before = statuses()
    const prompt = screen.getByText('apple')
    fireEvent.click(button(chosen))

    // when
    await act(async () => {
      gate.answer(result(changes))
    })

    // then the options are a list with the chosen one marked
    expect(screen.queryByRole('group')).toBeNull()
    const list = within(screen.getByRole('main')).getByRole('list')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(within(list).queryByRole('button')).toBeNull()
    const sample = render(word === 'right' ? <icons.right /> : <icons.wrong />)
    const mark = sample.container.querySelector('svg')!.innerHTML
    sample.unmount()
    for (const [index, item] of items.entries()) {
      const own = OPTIONS[index] === chosen
      expect(item.querySelector('svg')?.innerHTML).toBe(own ? mark : undefined)
      expect(
        within(item).queryByText(en.vocabulary.practice.answer) !== null,
      ).toBe(own)
    }

    // and the result is announced by a region that was there before
    const expected = 'expected' in changes ? changes.expected : 'яблоко'
    const text = screen.getByText(expected, { selector: 'p > span' })
    expect(text.getAttribute('lang')).toBe('ru')
    expect(text.parentElement!.textContent).toBe(`Expected: ${expected}`)
    const region = text.closest('[role="status"]')!
    expect(before).toContain(region)
    expect(within(region as HTMLElement).getByText(line)).toBeTruthy()
    expect(region.querySelector('svg')!.innerHTML).toBe(mark)

    // and the word and the options keep their places
    expect(screen.getByText('apple')).toBe(prompt)
    expect(
      prompt.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      list.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const next = button(en.vocabulary.practice.next)
    expect(next.className).toContain('primary')
    expect(document.activeElement).toBe(next)
    reset()
  }
})

test('[web-vocabulary/R7-S5] A typed answer is sent as typed', async () => {
  // given a ru-en batch and the response held
  const gate = held()
  await startSession(
    'TYPE',
    [{ entryId: '4', prompt: 'fir tree' }],
    () => gate.response,
    [pairOf('ru', 'en', 5, 0)],
  )
  const before = statuses()
  const input = answerInput()
  const form = input.closest('form')!
  fireEvent.change(input, { target: { value: '  Ёлка ' } })

  // when
  fireEvent.submit(form)
  fireEvent.submit(form)

  // then
  expect(answerRequests()).toHaveLength(1)
  expect(sentBody(0)).toBe('{"mode":"TYPE","answer":"  Ёлка "}')
  expect(document.activeElement).toBe(input)
  expect(input.readOnly).toBe(true)
  const check = button(en.vocabulary.practice.checking)
  expect(check.disabled).toBe(true)
  expect(check.getAttribute('aria-busy')).toBe('true')
  // the idle label keeps the width
  expect(within(check).getByText(en.vocabulary.practice.check)).toBeTruthy()

  // and the result
  await act(async () => {
    gate.answer(result({ expected: 'ёлка' }))
  })
  expect(input.readOnly).toBe(true)
  expect(input.value).toBe('  Ёлка ')
  const text = screen.getByText('ёлка', { selector: 'p > span' })
  expect(text.getAttribute('lang')).toBe('ru')
  const region = text.closest('[role="status"]')!
  expect(before).toContain(region)
  expect(region.textContent).toContain(en.studentLesson.result.correct)
  expect(region.textContent).toContain('Expected: ёлка')
  expect(queryButton(en.vocabulary.practice.check)).toBeNull()
  expect(document.activeElement).toBe(button(en.vocabulary.practice.next))
  fireEvent.submit(form)
  expect(answerRequests()).toHaveLength(1)
})

test('[web-vocabulary/R7-S7] An answer that cannot be sent', async () => {
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const [value, sent, message] of [
      ['', 0, copy.vocabulary.practice.typeWord],
      ['   ', 0, copy.vocabulary.practice.typeWord],
      ['x'.repeat(201), 1, copy.fieldErrors.TOO_LONG],
    ] as const) {
      // given
      await startSession(
        'TYPE',
        [typeTask(1)],
        () =>
          new Response(
            JSON.stringify({
              status: 400,
              errors: [{ field: 'answer', code: 'TOO_LONG' }],
            }),
            {
              status: 400,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
      )
      await act(async () => {
        await setUiLanguage(language)
      })
      const input = screen.getByRole<HTMLInputElement>('textbox')
      fireEvent.change(input, { target: { value } })
      const check = button(copy.vocabulary.practice.check)
      check.focus()

      // when
      await act(async () => {
        fireEvent.click(check)
      })

      // then
      expect(answerRequests()).toHaveLength(sent)
      expect(screen.getByText(message)).toBeTruthy()
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(textsOf(input, 'aria-describedby')).toContain(message)
      expect(input.value).toBe(value)
      expect(input.readOnly).toBe(false)
      expect(document.activeElement).toBe(input)
      expect(screen.queryByRole('alert')).toBeNull()
      reset()
      await setUiLanguage('en')
    }
  }
})

test('[web-vocabulary/R7-S8] A word just learned is named', async () => {
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const mode of ['CHOOSE', 'TYPE'] as const) {
      for (const learned of [true, false]) {
        // given
        await startSession(mode, tasksOf(mode, 1), () => result({ learned }))
        await act(async () => {
          await setUiLanguage(language)
        })

        // when
        if (mode === 'CHOOSE') {
          await press(button('яблоко'))
        } else {
          fireEvent.change(screen.getByRole('textbox'), {
            target: { value: 'apple' },
          })
          await press(button(copy.vocabulary.practice.check))
        }

        // then
        const badge = screen.queryByText(copy.vocabulary.practice.learnedNow)
        if (learned) {
          expect(badge!.className).toContain('success')
        } else {
          expect(badge).toBeNull()
        }
        reset()
        await setUiLanguage('en')
      }
    }
  }
})

test('[web-vocabulary/R7-S9] Next shows the next task', async () => {
  for (const mode of ['CHOOSE', 'TYPE'] as const) {
    // given the feedback of task 1
    await startSession(mode, tasksOf(mode, 10), () => result())
    if (mode === 'CHOOSE') await press(button('яблоко'))
    else await typeAndCheck('apple')

    // when
    await press(button(en.vocabulary.practice.next))

    // then
    expect(screen.getByText('2 of 10')).toBeTruthy()
    expect(screen.queryByText(en.studentLesson.result.correct)).toBeNull()
    expect(queryButton(en.vocabulary.practice.next)).toBeNull()
    if (mode === 'CHOOSE') {
      expect(within(optionGroup()).getAllByRole('button')).toHaveLength(4)
      expect(document.activeElement).toBe(optionGroup())
    } else {
      expect(answerInput().value).toBe('')
      expect(answerInput().readOnly).toBe(false)
      expect(document.activeElement).toBe(answerInput())
    }
    reset()
  }
})

test('[web-vocabulary/R7-S10] Keys 1 to 4 pick an option only inside the question', async () => {
  // given digits pressed where and how they do nothing
  let gate = held()
  await startSession('CHOOSE', tasksOf('CHOOSE', 2), () => gate.response)
  const group = optionGroup()
  fireEvent.keyDown(button(en.vocabulary.practice.end), { key: '3' })
  fireEvent.keyDown(document.body, { key: '3' })
  fireEvent.click(document.querySelector('[data-item="profile"]')!)
  fireEvent.keyDown(
    within(screen.getByRole('menu')).getAllByRole('menuitem')[0],
    {
      key: '3',
    },
  )
  for (const changes of [
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { repeat: true },
  ]) {
    fireEvent.keyDown(group, { key: '3', ...changes })
  }
  fireEvent.keyDown(group, { key: '5' })
  expect(answerRequests()).toHaveLength(0)

  // when "3" is pressed on the group, and again while the request runs
  fireEvent.keyDown(group, { key: '3' })
  fireEvent.keyDown(group, { key: '1' })

  // then the third option is sent once
  expect(answerRequests()).toHaveLength(1)
  expect(sentBody(0)).toBe('{"mode":"CHOOSE","answer":"слива"}')

  // and nothing in the feedback
  await act(async () => {
    gate.answer(result({ correct: false }))
  })
  fireEvent.keyDown(screen.getByRole('list'), { key: '2' })
  fireEvent.keyDown(button(en.vocabulary.practice.next), { key: '2' })
  expect(answerRequests()).toHaveLength(1)

  // and on an option too
  await press(button(en.vocabulary.practice.next))
  gate = held()
  fireEvent.keyDown(button('яблоко'), { key: '3' })
  expect(sentBody(1)).toBe('{"mode":"CHOOSE","answer":"слива"}')
  reset()

  // and in TYPE a digit is only typed
  await startSession('TYPE', tasksOf('TYPE', 1), () => result())
  expect(fireEvent.keyDown(answerInput(), { key: '3' })).toBe(true)
  expect(answerRequests()).toHaveLength(0)
})

const ANSWER_FAILURES: [string, Answering, string][] = [
  [
    'a network error',
    () => Promise.reject(new TypeError('offline')),
    en.errors.generic,
  ],
  ['a 500', () => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
  [
    'no correct',
    () => Response.json({ expected: 'x', streak: 0, learned: false }),
    en.errors.generic,
  ],
  [
    'no expected',
    () => Response.json({ correct: true, streak: 0, learned: false }),
    en.errors.generic,
  ],
]

// A failed answer, its retry held and failing again, and the retry that succeeds.
async function retryRun(mode: Mode, failure: Answering, message: string) {
  let next: Answering = failure
  await startSession(mode, tasksOf(mode, 2), () => next())
  const choosing = mode === 'CHOOSE'
  const control = choosing ? optionGroup() : answerInput()
  const body = choosing
    ? '{"mode":"CHOOSE","answer":"груша"}'
    : '{"mode":"TYPE","answer":"apple"}'
  const kept = () => {
    expect(screen.getByRole('alert').textContent).toBe(message)
    if (choosing) {
      for (const option of OPTIONS) {
        const each = button(option)
        expect(each.getAttribute('aria-disabled')).toBe('true')
        expect(each.disabled).toBe(false)
      }
    } else {
      expect(answerInput().value).toBe('apple')
      expect(answerInput().readOnly).toBe(true)
      expect(button(en.vocabulary.practice.check).disabled).toBe(true)
    }
  }

  // when
  if (choosing) await press(button('груша'))
  else await typeAndCheck('apple')

  // then
  kept()
  const retry = button(en.ui.tryAgain)
  expect(
    control.compareDocumentPosition(screen.getByRole('alert')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(document.activeElement).toBe(retry)

  // and "Try again" sends the same, held
  let gate = held()
  next = () => gate.response
  fireEvent.click(retry)
  fireEvent.click(retry)
  expect(answerRequests()).toHaveLength(2)
  expect(sentTo(1)).toBe(sentTo(0))
  expect(sentBody(0)).toBe(body)
  expect(sentBody(1)).toBe(body)
  expect(document.activeElement).toBe(control)
  expect(retry.disabled).toBe(true)
  expect(retry.getAttribute('aria-busy')).toBe('true')
  expect(within(retry).getByText(en.vocabulary.practice.checking)).toBeTruthy()

  // and another failure keeps the alert, with focus on "Try again"
  await act(async () => {
    gate.answer(await Promise.resolve(failure()).catch(() => Response.error()))
  })
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(document.activeElement).toBe(retry)

  // and a success shows the feedback
  gate = held()
  fireEvent.click(retry)
  await act(async () => {
    gate.answer(result())
  })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText(en.studentLesson.result.correct)).toBeTruthy()
  expect(document.activeElement).toBe(button(en.vocabulary.practice.next))
}

test('[web-vocabulary/R7-S11] A network or server failure can be retried', async () => {
  for (const mode of ['CHOOSE', 'TYPE'] as const) {
    for (const [, failure, message] of ANSWER_FAILURES) {
      await retryRun(mode, failure, message)
      reset()
    }
  }
})

test('[web-vocabulary/R7-S12] Another refusal shows the server text', async () => {
  for (const mode of ['CHOOSE', 'TYPE'] as const) {
    await retryRun(
      mode,
      () => problem(403, 'CSRF_INVALID'),
      en.errors.CSRF_INVALID,
    )
    reset()
  }
})

test('[web-vocabulary/R7-S13] A deleted word is skipped with a line', async () => {
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const mode of ['CHOOSE', 'TYPE'] as const) {
      // given task 2 of 10
      let next: Answering = () => result()
      await startSession(mode, tasksOf(mode, 10), () => next())
      await act(async () => {
        await setUiLanguage(language)
      })
      const answerNow = async () => {
        if (mode === 'CHOOSE') {
          await press(button('яблоко'))
          return
        }
        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'apple' },
        })
        await press(button(copy.vocabulary.practice.check))
      }
      const line = () => screen.queryByText(copy.vocabulary.practice.skipped)
      await answerNow()
      await press(button(copy.vocabulary.practice.next))
      const before = statuses()
      expect(line()).toBeNull()

      // when
      next = () => problem(404, 'NOT_FOUND')
      await answerNow()

      // then
      expect(
        screen.getByText(
          copy.vocabulary.practice.progress
            .replace('{{n}}', '3')
            .replace('{{total}}', '10'),
        ),
      ).toBeTruthy()
      expect(before).toContain(line()!.closest('[role="status"]'))
      expect(
        line()!.compareDocumentPosition(
          screen.getByText(mode === 'CHOOSE' ? 'word 3' : 'перевод 3'),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(document.activeElement).toBe(
        mode === 'CHOOSE' ? optionGroup() : screen.getByRole('textbox'),
      )

      // and the line is gone at the task after it
      next = () => result()
      await answerNow()
      expect(line()).not.toBeNull()
      await press(button(copy.vocabulary.practice.next))
      expect(line()).toBeNull()
      reset()
      await setUiLanguage('en')
    }
  }
})

test('[web-vocabulary/R7-S15] A choice is no longer possible during a session', async () => {
  // given
  await startSession(
    'CHOOSE',
    tasksOf('CHOOSE', 2),
    () => problem(409, 'NOT_ENOUGH_ENTRIES'),
    [EN_RU, RU_EN],
  )

  // when
  await press(button('яблоко'))

  // then
  expect(languages().value).toBe('en-ru')
  expect(practiceRequests()).toHaveLength(2)
  const choose = radio(en.vocabulary.practice.choose)
  expect(choose.disabled).toBe(true)
  expect(textsOf(choose, 'aria-describedby')).toEqual([
    en.vocabulary.practice.chooseHint,
  ])
  expect(radio(en.vocabulary.practice.type).checked).toBe(true)
  expect(document.activeElement).toBe(radio(en.vocabulary.practice.type))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-vocabulary/R7-S19] A language switch keeps the session', async () => {
  // given the feedback of task 3
  await startSession('CHOOSE', tasksOf('CHOOSE', 10), () =>
    result({ correct: false, learned: true }),
  )
  for (let done = 0; done < 2; done++) {
    await press(button('груша'))
    await press(button(en.vocabulary.practice.next))
  }
  await press(button('груша'))
  const requests = fetchMock.mock.calls.filter((call) =>
    String(call[0]).includes('vocabulary'),
  ).length

  // when
  await act(async () => {
    await setUiLanguage('ru')
  })

  // then
  expect(screen.getByText('3 из 10')).toBeTruthy()
  expect(screen.getByText('word 3').getAttribute('lang')).toBe('en')
  expect(screen.getByRole('list').textContent).toContain('груша')
  expect(
    screen.getByText('яблоко', { selector: 'p > span' }).parentElement!
      .textContent,
  ).toBe('Правильный ответ: яблоко')
  expect(screen.getByText(ru.studentLesson.result.wrong)).toBeTruthy()
  expect(screen.getByText(ru.vocabulary.practice.learnedNow)).toBeTruthy()
  expect(button('Дальше')).toBeTruthy()
  expect(button('Закончить')).toBeTruthy()
  expect(
    fetchMock.mock.calls.filter((call) =>
      String(call[0]).includes('vocabulary'),
    ),
  ).toHaveLength(requests)
  reset()
  await setUiLanguage('en')

  // and a typed value with a shown alert
  await startSession('TYPE', tasksOf('TYPE', 2), () =>
    problem(500, 'INTERNAL_ERROR'),
  )
  await typeAndCheck('apple')
  await act(async () => {
    await setUiLanguage('ru')
  })
  expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('apple')
  expect(screen.getByRole('textbox').getAttribute('lang')).toBe('en')
  expect(screen.getByRole('alert').textContent).toBe(ru.errors.INTERNAL_ERROR)
  expect(button('Проверить')).toBeTruthy()
  expect(button(ru.ui.tryAgain)).toBeTruthy()
  expect(screen.getByText('яблоко').getAttribute('lang')).toBe('ru')
  expect(answerRequests()).toHaveLength(1)
  reset()
  await setUiLanguage('en')

  // and a shown field error
  await startSession('TYPE', tasksOf('TYPE', 2), () => result())
  await typeAndCheck('  ')
  await act(async () => {
    await setUiLanguage('ru')
  })
  expect(screen.getByText(ru.vocabulary.practice.typeWord)).toBeTruthy()
  expect(screen.queryByText(en.vocabulary.practice.typeWord)).toBeNull()
})
