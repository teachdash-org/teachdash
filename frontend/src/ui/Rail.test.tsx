import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { useRef, useState } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import type { User } from '../auth/AuthProvider'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { icons, type IconName } from './icons'
import {
  LeaveGuardProvider,
  useLeaveGuardRegistration,
  type LeaveAsk,
} from './LeaveGuard'
import { Rail, type RoleItem } from './Rail'

// jsdom has no layout: the menu's placement would close it at once. Placement and the
// column widths are checked in the browser (e2e).
vi.mock('./overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('./overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

afterEach(async () => {
  cleanup()
  await setUiLanguage('en')
})

// Stand-in links: what "More" does must not move when a role's list does.
const link = (to: string, label: string, icon: IconName): RoleItem => ({
  to,
  icon,
  label,
  current: [{ path: to, end: false }],
})
const five = [
  link('/one', 'rail.home', 'home'),
  link('/two', 'rail.teachers', 'people'),
  link('/three', 'rail.courses', 'book'),
  link('/four', 'rail.students', 'link'),
  link('/five', 'header.logout', 'logOut'),
]
const labels = (copy: typeof en) => [
  copy.rail.home,
  copy.rail.teachers,
  copy.rail.courses,
  copy.rail.students,
  copy.header.logout,
]

const user = { id: '1', name: 'Anna Smith', role: 'STUDENT' } as User

function Location() {
  return <output>{useLocation().pathname}</output>
}

// What an icon draws, whatever its size, to tell which icon a control shows.
const glyph = (element: Element) => element.querySelector('svg')?.innerHTML
function drawn(name: IconName) {
  const Icon = icons[name]
  const view = render(<Icon />)
  const inner = glyph(view.container)
  view.unmount()
  return inner
}

// A page with unsaved changes, asking the way the lesson page does.
function UnsavedPage({ ask }: { ask: LeaveAsk }) {
  const [opener, setOpener] = useState<HTMLElement | null>()
  const keep = useRef<HTMLButtonElement>(null)
  useLeaveGuardRegistration(true, (proceed, from) => {
    ask(proceed, from)
    setOpener(from)
  })
  const close = () => setOpener(undefined)
  return (
    <>
      <input aria-label="draft" />
      {opener !== undefined && (
        <Dialog
          title={en.items.discard.title}
          onCancel={close}
          onClose={close}
          returnFocusTo={opener}
          initialFocus={keep}
        >
          <Button ref={keep} onClick={close}>
            {en.items.discard.cancel}
          </Button>
        </Dialog>
      )}
    </>
  )
}

function renderRail({
  links = five,
  path = '/one',
  wide = false,
  ask,
}: {
  links?: RoleItem[]
  path?: string
  wide?: boolean
  ask?: LeaveAsk
} = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LeaveGuardProvider>
        <Rail
          user={user}
          wide={wide}
          profileButton={{ current: null }}
          loggingOut={false}
          onLogout={() => {}}
          links={links}
        />
        {ask && <UnsavedPage ask={ask} />}
        <button type="button">outside</button>
        <Location />
      </LeaveGuardProvider>
    </MemoryRouter>,
  )
}

const bar = (copy: typeof en = en) =>
  screen.getByRole('navigation', { name: copy.rail.label })

// The bar's own controls, in DOM order, leaving out what sits in the menus.
const controls = (copy: typeof en = en) =>
  Array.from(
    bar(copy).querySelectorAll<HTMLElement>(':scope > a, :scope > button'),
  )

const texts = (elements: HTMLElement[]) =>
  elements.map((element) => element.textContent)

const more = (copy: typeof en = en) =>
  screen.getByRole('button', { name: copy.rail.more })

function openMore(copy: typeof en = en) {
  fireEvent.click(more(copy))
  return screen.getByRole('menu')
}

test('[web-client/R47-S1] A list of one, two or three links is shown whole, with no More', () => {
  for (const count of [1, 2, 3]) {
    // given a narrow page whose role list has `count` links
    const view = renderRail({ links: five.slice(0, count) })

    // then the bar shows every link and Profile, one column each
    expect(texts(controls())).toEqual([
      ...labels(en).slice(0, count),
      en.header.profile,
    ])
    expect(bar().dataset.columns).toBe(String(count + 1))

    // and there is no "More" button and no "More" menu
    expect(screen.queryByRole('button', { name: en.rail.more })).toBeNull()
    expect(screen.getAllByRole('menu', { hidden: true })).toHaveLength(1)
    view.unmount()
  }
})

test('[web-client/R47-S2] A longer list keeps two links and puts the rest under More', async () => {
  for (const count of [4, 5]) {
    for (const [language, copy] of [
      ['en', en],
      ['ru', ru],
    ] as const) {
      // given a narrow page whose role list has `count` links
      await setUiLanguage(language)
      const view = renderRail({ links: five.slice(0, count) })

      // then two links, "More" with its icon and word, and Profile make four columns
      const [first, second] = labels(copy)
      expect(texts(controls(copy))).toEqual([
        first,
        second,
        copy.rail.more,
        copy.header.profile,
      ])
      expect(controls(copy)[2]).toBe(more(copy))
      expect(glyph(more(copy))).toBe(drawn('more'))
      expect(bar(copy).dataset.columns).toBe('4')

      // and the other links are neither in the bar nor in the accessibility tree
      expect(screen.queryByRole('menu')).toBeNull()
      expect(screen.queryByRole('menuitem')).toBeNull()
      for (const hidden of labels(copy).slice(2, count)) {
        expect(screen.queryByRole('link', { name: hidden })).toBeNull()
      }

      // and these four are the tab stops, in this order
      const tabStops = Array.from(
        bar(copy).querySelectorAll<HTMLElement>('a[href], button'),
      ).filter((element) => element.tabIndex >= 0)
      expect(tabStops).toEqual(controls(copy))
      view.unmount()
    }
  }
})

test('[web-client/R47-S3] The desktop rail shows every link and no More', () => {
  // given a wide page whose role list has five links
  renderRail({ wide: true })

  // then all five links in list order, then Profile, and no "More"
  const rail = bar()
  expect(
    texts(Array.from(rail.querySelectorAll(':scope > *:not([role])'))),
  ).toEqual([...labels(en), en.header.profile])
  expect(screen.queryByRole('button', { name: en.rail.more })).toBeNull()
  expect(screen.getAllByRole('menu', { hidden: true })).toHaveLength(1)
})

test('[web-client/R48-S1] The More button is a menu button with an icon and a word', () => {
  // given a bar with "More"
  renderRail()
  const button = more()
  expect(button.getAttribute('aria-haspopup')).toBe('menu')
  expect(button.getAttribute('aria-expanded')).toBe('false')

  // when it is activated
  const menu = openMore()

  // then it reports the open menu that it controls
  expect(button.getAttribute('aria-expanded')).toBe('true')
  expect(button.getAttribute('aria-controls')).toBe(menu.id)

  // and it has one icon (no chevron), its word and no tooltip
  expect(button.querySelectorAll('svg')).toHaveLength(1)
  expect(glyph(button)).toBe(drawn('more'))
  expect(button.textContent).toBe(en.rail.more)
  expect(button.nextElementSibling).toBe(menu)
})

test('[web-client/R48-S2] The menu holds the further links in list order', async () => {
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given a narrow page with five links
    await setUiLanguage(language)
    const view = renderRail()

    // when "More" is opened
    const menu = openMore(copy)

    // then the menu is named by its title alone
    expect(screen.getByRole('menu', { name: copy.rail.more })).toBe(menu)
    const hidden = labels(copy).slice(2)
    expect(menu.textContent).toBe(copy.rail.more + hidden.join(''))

    // and it holds the further links, in order, and nothing else
    const items = within(menu).getAllByRole('menuitem')
    expect(texts(items)).toEqual(hidden)
    expect(items.map((item) => item.getAttribute('href'))).toEqual([
      '/three',
      '/four',
      '/five',
    ])
    expect(items.map(glyph)).toEqual(
      (['book', 'link', 'logOut'] as const).map(drawn),
    )
    expect(within(menu).queryByRole('menuitemradio')).toBeNull()
    expect(within(menu).queryByRole('group')).toBeNull()

    // and focus is on the first of them
    expect(document.activeElement).toBe(items[0])
    view.unmount()
  }
})

test('[web-client/R48-S5] A link in the menu asks about unsaved changes, and Keep editing returns to More', () => {
  // given a page with unsaved changes and the "More" menu open
  const ask = vi.fn<LeaveAsk>()
  renderRail({ ask })
  const draft = screen.getByRole<HTMLInputElement>('textbox', { name: 'draft' })
  fireEvent.change(draft, { target: { value: 'Unsaved text' } })
  const menu = openMore()

  // when a link is chosen
  fireEvent.click(
    within(menu).getByRole('menuitem', { name: en.rail.students }),
  )

  // then "Discard changes?" opens and the address does not change
  screen.getByRole('dialog', { name: en.items.discard.title })
  expect(ask).toHaveBeenCalledTimes(1)
  expect(ask.mock.calls[0][1]).toBe(more())
  expect(screen.getByRole('status').textContent).toBe('/one')

  // when "Keep editing" is pressed
  fireEvent.click(screen.getByRole('button', { name: en.items.discard.cancel }))

  // then the dialog closes, the draft is kept and focus is on "More"
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('/one')
  expect(
    screen.getByRole<HTMLInputElement>('textbox', { name: 'draft' }).value,
  ).toBe('Unsaved text')
  expect(document.activeElement).toBe(more())
  expect(more().getAttribute('aria-expanded')).toBe('false')
})

test('[web-client/R48-S6] Arrows, Home, End, Escape, Tab and an outside press follow the shared menu', () => {
  // given the open "More" menu with three links
  renderRail()
  const menu = openMore()
  const items = within(menu).getAllByRole('menuitem')
  const press = (key: string, shiftKey = false) =>
    fireEvent.keyDown(document.activeElement!, { key, shiftKey })

  // then the arrows, Home and End move among the links, wrapping at the ends
  for (const [key, index] of [
    ['ArrowDown', 1],
    ['ArrowDown', 2],
    ['ArrowDown', 0],
    ['ArrowUp', 2],
    ['Home', 0],
    ['End', 2],
  ] as const) {
    press(key)
    expect(document.activeElement, key).toBe(items[index])
  }

  // and Escape closes it and returns focus to "More"
  press('Escape')
  expect(more().getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(more())

  // and Tab and Shift+Tab close it from "More", leaving the browser to move on
  for (const shiftKey of [false, true]) {
    openMore()
    expect(press('Tab', shiftKey)).toBe(true)
    expect(more().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(more())
  }

  // and a press outside closes it and leaves focus where the press put it
  openMore()
  const outside = screen.getByRole('button', { name: 'outside' })
  act(() => outside.focus())
  fireEvent.pointerDown(outside)
  expect(more().getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(outside)
})

test('[web-client/R48-S7] The current page under More is marked in the bar and in the menu', () => {
  // given a bar with "More", on a route of a link in its menu or nested in it
  for (const path of ['/four', '/four/nested']) {
    const view = renderRail({ path })
    expect(more().getAttribute('aria-current')).toBe('page')

    // when the menu is opened
    const menu = openMore()

    // then "More" stays current and only that link is current in the menu
    expect(more().getAttribute('aria-current')).toBe('page')
    expect(
      Array.from(bar().querySelectorAll('[aria-current]')).map(
        (element) => element.textContent,
      ),
    ).toEqual([en.rail.more, en.rail.students])
    expect(
      within(menu)
        .getByRole('menuitem', { name: en.rail.students })
        .getAttribute('aria-current'),
    ).toBe('page')
    view.unmount()
  }

  // and on a bar link's route and on /profile nothing under "More" is current
  for (const [path, current] of [
    ['/two', en.rail.teachers],
    ['/profile', en.header.profile],
  ]) {
    const view = renderRail({ path })
    openMore()
    expect(texts(Array.from(bar().querySelectorAll('[aria-current]')))).toEqual(
      [current],
    )
    view.unmount()
  }
})
