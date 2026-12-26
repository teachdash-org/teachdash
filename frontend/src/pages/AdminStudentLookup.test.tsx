import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { BrowserRouter, useNavigate, type NavigateFunction } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import i18n from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import buttonStyles from '../ui/Button.module.css'
import badgeStyles from '../ui/StatusBadge.module.css'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code: string, errors?: unknown[]) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const admin = {
  id: '1',
  name: 'Ada Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
  timeZone: 'UTC',
}

const anna = {
  id: '10',
  name: 'Anna Smith',
  email: 'anna@example.com',
  timeZone: 'Europe/Berlin',
  active: true,
  hasPassword: true,
}

const ivan = {
  id: '20',
  name: 'Ivan Petrov',
  email: 'ivan@example.com',
  timeZone: 'Europe/Moscow',
  active: true,
  nativeLanguage: 'ru',
}

type Handler = (init?: RequestInit) => Response | Promise<Response>

// The admin, the languages, a teacher list of one, the lookup from `lookup` and any other
// request from `routes`, keyed as "METHOD path".
function backend(
  lookup: Handler = () => json(ivan),
  routes: Record<string, Handler> = {},
) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '').split('?')[0]
    const key = `${init?.method ?? 'GET'} ${path}`
    const handler = routes[key]
    if (handler) return Promise.resolve(handler(init))
    if (path === 'me') return Promise.resolve(json(admin))
    if (path === 'languages') {
      return Promise.resolve(json([{ code: 'en', content: false }]))
    }
    if (key === 'GET admin/teachers') {
      return Promise.resolve(json({ items: [anna], total: 1 }))
    }
    if (key === 'POST admin/students/lookup') {
      return Promise.resolve(lookup(init))
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
}

function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function requests(part: string) {
  return fetchMock.mock.calls.filter((call: unknown[]) =>
    String(call[0]).includes(part),
  )
}

const lookups = () => requests('/api/admin/students/lookup')

let navigateTo: NavigateFunction

function Navigator() {
  const navigate = useNavigate()
  useLayoutEffect(() => {
    navigateTo = navigate
  })
  return null
}

function open(path = '/admin') {
  window.history.pushState(null, '', path)
  return render(
    <BrowserRouter>
      <App />
      <Navigator />
    </BrowserRouter>,
  )
}

function emailField(bundle: typeof en = en) {
  return screen.findByLabelText<HTMLInputElement>(bundle.studentLookup.email)
}

function findButton(bundle: typeof en = en) {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: bundle.studentLookup.submit,
  })
}

function section(bundle: typeof en = en) {
  return screen
    .getByRole('heading', { level: 2, name: bundle.studentLookup.title })
    .closest('section')!
}

async function lookUp(email = ivan.email, bundle: typeof en = en) {
  fireEvent.change(await emailField(bundle), { target: { value: email } })
  fireEvent.click(findButton(bundle))
}

function result(name = ivan.name) {
  return screen.findByRole('heading', { level: 3, name })
}

function noResult() {
  expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
  expect(section().querySelector('dl')).toBeNull()
}

// The labels and values of the result, in order.
function details(bundle: typeof en = en) {
  return [...section(bundle).querySelectorAll('dt')].map((term) => [
    term.textContent,
    term.nextElementSibling!.textContent,
  ])
}

function statusBadge(text: string) {
  return within(section()).getByText(text).closest('span')!
}

test('[web-admin-teachers/R9-S1] The section stands above the list, idle', async () => {
  for (const [language, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    cleanup()
    await i18n.changeLanguage(language)
    backend()

    // when
    open()
    const search = await screen.findByLabelText(
      bundle.adminTeachers.search.label,
    )
    await screen.findByRole('table')

    // then
    const [title] = screen.getAllByRole('heading', { level: 1 })
    const heading = screen.getByRole('heading', {
      level: 2,
      name: bundle.studentLookup.title,
    })
    const field = await emailField(bundle)
    const button = findButton(bundle)
    const order = [title, heading, field, button, search]
    order.slice(1).forEach((element, index) => {
      expect(
        order[index].compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })
    expect(button.classList.contains(buttonStyles.secondary)).toBe(true)
    expect(field.type).toBe('email')
    expect(field.getAttribute('spellcheck')).toBe('false')
    expect(field.getAttribute('autocapitalize')).toBe('off')
    expect(field.getAttribute('autocorrect')).toBe('off')
    expect(field.hasAttribute('autocomplete')).toBe(false)
    expect(field.closest('form')!.noValidate).toBe(true)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const primary = screen
      .getAllByRole('button')
      .filter((item) => item.classList.contains(buttonStyles.primary))
    expect(primary.map((item) => item.textContent)).toEqual([
      bundle.adminTeachers.add,
    ])
    expect(lookups()).toHaveLength(0)
  }
})

test('[web-admin-teachers/R9-S2] A found student is shown', async () => {
  for (const [language, bundle, name] of [
    ['en', en, 'Russian'],
    ['ru', ru, 'Русский'],
  ] as const) {
    for (const by of ['button', 'Enter']) {
      // given
      cleanup()
      fetchMock.mockReset()
      await i18n.changeLanguage(language)
      backend()
      open()
      const field = await emailField(bundle)
      fireEvent.change(field, { target: { value: ivan.email } })

      // when (jsdom has no implicit submission: Enter is the form's submit)
      if (by === 'button') fireEvent.click(findButton(bundle))
      else fireEvent.submit(field.closest('form')!)
      await result()

      // then
      expect(lookups()).toHaveLength(1)
      const init = lookups()[0][1] as RequestInit
      expect(init.method).toBe('POST')
      expect(JSON.parse(init.body as string)).toEqual({ email: ivan.email })
      const shown = details(bundle)
      expect(shown.map(([label]) => label)).toEqual([
        bundle.adminTeachers.create.email,
        bundle.studentLookup.status,
        bundle.students.columns.timeZone,
        bundle.students.columns.nativeLanguage,
      ])
      expect(shown[0][1]).toBe(ivan.email)
      expect(shown[1][1]).toBe(bundle.adminTeachers.status.ACTIVE)
      expect(shown[2][1]).toContain('Europe/Moscow')
      expect(shown[3][1]).toBe(name)
      const badge = within(section(bundle))
        .getByText(bundle.adminTeachers.status.ACTIVE)
        .closest('span')!
      expect(badge.classList.contains(badgeStyles.success)).toBe(true)
      expect(badge.querySelector('path')!.getAttribute('d')).toBe(
        'M7 10.2l2 2 4-4.4',
      )
      const said = bundle.studentLookup.found.replace('{{name}}', ivan.name)
      expect(
        within(section(bundle))
          .getAllByRole('status')
          .filter((status) => status.textContent === said),
      ).toHaveLength(1)
    }
  }
})

test('[web-admin-teachers/R9-S3] A native language that is absent or has no name', async () => {
  for (const nativeLanguage of [undefined, null, 'sv']) {
    // given
    cleanup()
    backend(() => json({ ...ivan, nativeLanguage }))
    open()

    // when
    await lookUp()
    await result()

    // then
    const labels = details().map(([label]) => label)
    if (nativeLanguage === 'sv') {
      expect(details()[3]).toEqual([
        en.students.columns.nativeLanguage,
        nativeLanguage,
      ])
    } else {
      expect(labels).not.toContain(en.students.columns.nativeLanguage)
      expect(labels).toHaveLength(3)
      expect(details().every(([, value]) => value !== '')).toBe(true)
    }
  }
})

test("[web-admin-teachers/R9-S4] A deactivated student's status", async () => {
  // given
  backend(() => json({ ...ivan, active: false }))
  open()

  // when
  await lookUp()
  await result()

  // then
  const badge = statusBadge(en.adminTeachers.status.DEACTIVATED)
  expect(badge.classList.contains(badgeStyles.neutral)).toBe(true)
  const icon = badge.querySelector('svg')!
  expect(icon.getAttribute('aria-hidden')).toBe('true')
  expect(icon.querySelector('path')!.getAttribute('d')).toBe('M5 15L15 5')
  expect(details().map(([label]) => label)).toEqual([
    en.adminTeachers.create.email,
    en.studentLookup.status,
    en.students.columns.timeZone,
    en.students.columns.nativeLanguage,
  ])
})

test('[web-admin-teachers/R9-S5] A blank email sends nothing', async () => {
  for (const run of ['empty', 'spaces', 'after a result']) {
    // given
    cleanup()
    fetchMock.mockReset()
    backend()
    open()
    const field = await emailField()
    if (run === 'after a result') {
      await lookUp()
      await result()
    }
    const sent = lookups().length
    fireEvent.change(field, {
      target: { value: run === 'spaces' ? '   ' : '' },
    })

    // when
    findButton().focus()
    fireEvent.click(findButton())

    // then
    await waitForFocus(field)
    expect(lookups()).toHaveLength(sent)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    const message = screen.getByText(en.fieldErrors.REQUIRED)
    expect(field.getAttribute('aria-describedby')).toBe(
      message.closest('[id]')!.id,
    )
    noResult()
    fireEvent.change(field, { target: { value: 'i' } })
    expect(screen.queryByText(en.fieldErrors.REQUIRED)).toBeNull()
    expect(field.hasAttribute('aria-invalid')).toBe(false)
  }
})

test('[web-admin-teachers/R9-S6] A value the backend rejects is a field error', async () => {
  for (const code of ['INVALID_FORMAT', 'TOO_LONG'] as const) {
    // given
    cleanup()
    backend(() => problem(400, 'VALIDATION_FAILED', [{ field: 'email', code }]))
    open()

    // when
    await lookUp('wrong')

    // then
    const message = await screen.findByText(en.fieldErrors[code])
    const field = await emailField()
    await waitForFocus(field)
    expect(field.value).toBe('wrong')
    expect(field.getAttribute('aria-describedby')).toBe(
      message.closest('[id]')!.id,
    )
    expect(screen.queryByRole('alert')).toBeNull()
    noResult()
  }
})

test('[web-admin-teachers/R9-S7] No student with this email', async () => {
  for (const [language, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    cleanup()
    fetchMock.mockReset()
    await i18n.changeLanguage(language)
    const held: ReturnType<typeof deferred>[] = []
    backend(() => {
      held.push(deferred())
      return held[held.length - 1].promise
    })
    open()
    const field = await emailField(bundle)
    fireEvent.change(field, { target: { value: 'no@example.com' } })
    const said = () =>
      within(section(bundle))
        .getAllByRole('status')
        .filter((status) => status.textContent === bundle.studentLookup.none)

    for (let submit = 0; submit < 2; submit++) {
      // when
      fireEvent.submit(field.closest('form')!)

      // then: the region is cleared while the request runs, so the text is new again
      expect(said()).toHaveLength(0)
      await act(async () => {
        held[submit].resolve(problem(404, 'NOT_FOUND'))
        await held[submit].promise
      })
      await waitFor(() => expect(said()).toHaveLength(1))
      const visible = within(section(bundle))
        .getAllByText(bundle.studentLookup.none)
        .filter((element) => !element.closest('[role]'))
      expect(visible).toHaveLength(1)
      expect(screen.queryByRole('alert')).toBeNull()
      expect(field.hasAttribute('aria-invalid')).toBe(false)
      expect(field.value).toBe('no@example.com')
      expect(section(bundle).querySelector('dl')).toBeNull()
    }
  }
})

test('[web-admin-teachers/R9-S8] Any other lookup failure is a banner', async () => {
  const runs: [Handler, string][] = [
    [() => problem(403, 'CSRF_INVALID'), en.errors.CSRF_INVALID],
    [() => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
    [() => Promise.reject(new TypeError('offline')), en.errors.generic],
    [() => new Response('<html>', { status: 200 }), en.errors.generic],
    ...['id', 'name', 'email', 'timeZone', 'active'].map(
      (key): [Handler, string] => [
        () => json({ ...ivan, [key]: undefined }),
        en.errors.generic,
      ],
    ),
    [() => json({ ...ivan, active: 'yes' }), en.errors.generic],
  ]
  for (const [failing, message] of runs) {
    // given
    cleanup()
    fetchMock.mockReset()
    let fail = true
    const second = deferred()
    backend(() => (fail ? failing() : second.promise))
    open()

    // when
    await lookUp()

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(message)
    expect(section().contains(alert)).toBe(true)
    const field = await emailField()
    expect(field.value).toBe(ivan.email)
    expect(field.hasAttribute('aria-invalid')).toBe(false)
    noResult()

    // and pressing "Find" again removes the banner and sends the request again
    fail = false
    await waitFor(() => expect(findButton().disabled).toBe(false))
    fireEvent.click(findButton())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(lookups()).toHaveLength(2)
  }
})

test('[web-admin-teachers/R9-S9] The session ended', async () => {
  // given
  backend(() => problem(401, 'UNAUTHENTICATED'))
  open()

  // when
  await lookUp()

  // then the login page, with its session message and nothing of the lookup
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(window.location.pathname).toBe('/login')
  expect(screen.queryByText(en.studentLookup.title)).toBeNull()
  expect(screen.queryByText(en.errors.UNAUTHENTICATED)).toBeNull()
  expect(screen.queryByText(ivan.name)).toBeNull()
})

// The teacher row and the link box of this scenario come with their slices.
test('[web-admin-teachers/R9-S10] While a lookup runs', async () => {
  for (const before of ['result', 'banner']) {
    // given
    cleanup()
    fetchMock.mockReset()
    const held = deferred()
    let count = 0
    backend(() => {
      count++
      if (count > 1) return held.promise
      return before === 'result' ? json(ivan) : problem(500, 'INTERNAL_ERROR')
    })
    open()
    await lookUp()
    if (before === 'result') await result()
    else await screen.findByRole('alert')
    const field = await emailField()
    await waitFor(() => expect(findButton().disabled).toBe(false))
    fireEvent.change(field, { target: { value: 'olga@example.com' } })

    // when
    const button = findButton()
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.submit(field.closest('form')!)

    // then
    noResult()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(lookups()).toHaveLength(2)
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(
      screen.getByRole('button', { name: en.studentLookup.searching }),
    ).toBe(button)
    // the idle label keeps the width, hidden; no spinner
    expect(button.querySelector('[aria-hidden="true"]')!.textContent).toBe(
      en.studentLookup.submit,
    )
    expect(button.querySelector('svg')).toBeNull()
    expect(field.readOnly).toBe(true)
    await act(async () => {
      held.resolve(json(ivan))
      await held.promise
    })
    await result()
    expect(field.readOnly).toBe(false)
    expect(button.disabled).toBe(false)
  }
})

test('[web-admin-teachers/R9-S11] Focus after a lookup', async () => {
  const answers = {
    found: () => json(ivan),
    'not found': () => problem(404, 'NOT_FOUND'),
    failure: () => problem(500, 'INTERNAL_ERROR'),
  }
  for (const answer of Object.values(answers)) {
    for (const by of ['field', 'button', 'moved']) {
      // given
      cleanup()
      const held = deferred()
      backend(() => held.promise)
      open()
      const field = await emailField()
      const search = await screen.findByLabelText(en.adminTeachers.search.label)
      fireEvent.change(field, { target: { value: ivan.email } })
      const button = findButton()

      // when
      if (by === 'button') {
        button.focus()
        fireEvent.click(button)
        // a browser drops the focus of a button that becomes disabled; jsdom keeps it
        // and ignores blur() on it, so focus is taken off through another control
        search.focus()
        search.blur()
        expect(document.activeElement).toBe(document.body)
      } else {
        field.focus()
        fireEvent.submit(field.closest('form')!)
      }
      if (by === 'moved') search.focus()
      await act(async () => {
        held.resolve(answer())
        await held.promise
      })
      await waitFor(() => expect(button.disabled).toBe(false))

      // then
      const target = { field, button, moved: search }[by]!
      await waitForFocus(target)
    }
  }
})

// Following the teacher's name comes with the Teacher row; here the page is left by its
// address.
test('[web-admin-teachers/R9-S12] The address stays on the page only', async () => {
  // given
  const pushed = vi.spyOn(window.history, 'pushState')
  const replaced = vi.spyOn(window.history, 'replaceState')
  backend()
  open()
  await lookUp()
  await result()
  const private_ = [ivan.email, ivan.name, ivan.timeZone, 'ivan']
  const nothingStored = () => {
    const held = JSON.stringify([
      window.location.href,
      window.history.state,
      { ...window.localStorage },
      { ...window.sessionStorage },
      pushed.mock.calls,
      replaced.mock.calls,
    ])
    for (const value of private_) expect(held).not.toContain(value)
  }
  nothingStored()

  // when
  await act(async () => void (await navigateTo(`/admin/teachers/${anna.id}`)))
  nothingStored()
  act(() => window.history.back())

  // then
  await waitFor(() => expect(window.location.pathname).toBe('/admin'))
  const field = await emailField()
  expect(field.value).toBe('')
  noResult()
  expect(lookups()).toHaveLength(1)
  nothingStored()
})

test('[web-admin-teachers/R9-S13] The lookup leaves the list alone', async () => {
  for (const found of [true, false]) {
    // given a teacher's link above the list and a row-action error
    cleanup()
    fetchMock.mockReset()
    backend(() => (found ? json(ivan) : problem(404, 'NOT_FOUND')), {
      'GET admin/teachers': () => json({ items: [anna], total: 21 }),
      'POST admin/teachers': () =>
        json({ id: '99', setPasswordLink: 'https://x.test/set#token=z' }, 201),
      'POST admin/users/10/reset-link': () => problem(500, 'INTERNAL_ERROR'),
    })
    open('/admin?q=an&page=2')
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: en.adminTeachers.add }))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.change(dialog.getByLabelText(en.adminTeachers.create.name), {
      target: { value: 'Zoe Young' },
    })
    fireEvent.change(dialog.getByLabelText(en.adminTeachers.create.email), {
      target: { value: 'zoe@example.com' },
    })
    await dialog.findByRole('option', { name: 'English' })
    fireEvent.change(
      dialog.getByLabelText(en.adminTeachers.create.nativeLanguage),
      { target: { value: 'en' } },
    )
    fireEvent.click(
      dialog.getByRole('button', { name: en.adminTeachers.create.submit }),
    )
    const link = await screen.findByDisplayValue('https://x.test/set#token=z')
    fireEvent.click(
      screen.getByRole('button', {
        name: en.adminTeachers.actions.resetLink,
      }),
    )
    const rowError = await screen.findByRole('alert')
    await waitFor(() =>
      expect(screen.getByRole('table').closest('[aria-busy]')).toBeNull(),
    )
    const search = screen.getByLabelText<HTMLInputElement>(
      en.adminTeachers.search.label,
    )
    const table = screen.getByRole('table')
    const rows = table.textContent
    const address = window.location.search
    const listRequests = () => requests('/api/admin/teachers?').length
    const listed = listRequests()

    // when
    await lookUp()
    if (found) await result()
    else await screen.findAllByText(en.studentLookup.none)

    // then
    expect(listRequests()).toBe(listed)
    expect(window.location.search).toBe(address)
    expect(address).toBe('?q=an&page=2')
    expect(search.value).toBe('an')
    expect(table.textContent).toBe(rows)
    const pagers = screen.getAllByRole('navigation', {
      name: en.adminTeachers.pager.label,
    })
    expect(pagers).toHaveLength(2)
    expect(pagers[0].textContent).toContain('2')
    expect(rowError.isConnected).toBe(true)
    const order = [section(), link, rowError, search, pagers[0]]
    order.slice(1).forEach((element, index) => {
      expect(
        order[index].compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })
    expect(section().contains(link)).toBe(false)
  }
})
