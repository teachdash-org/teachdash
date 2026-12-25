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
    expect(
      screen.getByText(task.prompt).parentElement!.getAttribute('lang'),
    ).toBe(mode === 'CHOOSE' ? 'ru' : 'en')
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
