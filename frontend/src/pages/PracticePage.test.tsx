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

function backend(role: string | null) {
  const routes: Record<string, () => Response> = {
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
  }
  fetchMock.mockImplementation((url: string) => {
    const [path] = url.replace('/api/', '').split('?')
    const handler = routes[path]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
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
