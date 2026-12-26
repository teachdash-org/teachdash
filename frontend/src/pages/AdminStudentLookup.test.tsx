import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import i18n from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import buttonStyles from '../ui/Button.module.css'
import retryStyles from '../ui/ErrorWithRetry.module.css'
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

const teacherOfIvan = `GET admin/students/${ivan.id}/teachers`
const sendOfIvan = `POST admin/users/${ivan.id}/reset-link`

// The admin, the languages, a teacher list of one, Anna as Ivan's teacher, the lookup from
// `lookup` and any other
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
    if (key === teacherOfIvan) {
      return Promise.resolve(json([anna]))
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

function open(path = '/admin') {
  window.history.pushState(null, '', path)
  return render(
    <BrowserRouter>
      <App />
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
        bundle.studentLookup.teacher,
      ])
      await waitFor(() => expect(details(bundle)[4][1]).toBe(anna.name))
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
      expect(labels).toHaveLength(4)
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
    en.studentLookup.teacher,
  ])
  await waitFor(() => expect(details()[4][1]).toBe(anna.name))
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

test('[web-admin-teachers/R9-S10] While a lookup runs', async () => {
  for (const before of ['result', 'banner', 'link error']) {
    // given
    cleanup()
    fetchMock.mockReset()
    const held = deferred()
    let count = 0
    backend(
      () => {
        count++
        if (count > 1) return held.promise
        return before === 'banner' ? problem(500, 'INTERNAL_ERROR') : json(ivan)
      },
      {
        [sendOfIvan]: () =>
          before === 'result' ? linkAnswer() : problem(500, 'INTERNAL_ERROR'),
      },
    )
    open()
    await lookUp()
    if (before !== 'banner') {
      await result()
      await within(section()).findByRole('link', { name: anna.name })
      fireEvent.click(sendButton())
      if (before === 'result') await screen.findByDisplayValue(LINK)
      else await screen.findByRole('alert')
    } else await screen.findByRole('alert')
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
    expect(
      within(section()).queryByRole('link', { name: anna.name }),
    ).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByDisplayValue(LINK)).toBeNull()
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
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByDisplayValue(LINK)).toBeNull()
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
  fireEvent.click(
    await within(section()).findByRole('link', { name: anna.name }),
  )
  await waitFor(() =>
    expect(window.location.pathname).toBe(`/admin/teachers/${anna.id}`),
  )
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
    // the alert stands after its teacher's row
    const teacherRow = within(screen.getByRole('table'))
      .getByText(anna.name)
      .closest('tr')!
    const followRow = teacherRow.nextElementSibling
    expect(followRow).toBeInstanceOf(HTMLTableRowElement)
    expect(followRow!.contains(rowError)).toBe(true)
    const order = [section(), link, search, pagers[0], teacherRow, rowError]
    order.slice(1).forEach((element, index) => {
      expect(
        order[index].compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })
    expect(section().contains(link)).toBe(false)
  }
})

const teacherRequests = () =>
  requests('/teachers').filter((call: unknown[]) =>
    String(call[0]).includes('/students/'),
  )
const sends = () => requests('/reset-link')

const LINK = 'https://x.test/set#token=s'
const linkAnswer = () => json({ link: LINK }, 201)
const mailedAnswer = () => json({ mailedTo: ivan.email }, 202)

// The value of the Teacher row.
function teacherRow(bundle: typeof en = en) {
  const term = within(section(bundle)).getByText(bundle.studentLookup.teacher, {
    selector: 'dt',
  })
  return within(term.nextElementSibling as HTMLElement)
}

function sendButton(bundle: typeof en = en) {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: bundle.studentLookup.send,
  })
}

function close(bundle: typeof en = en) {
  return screen.getByRole('button', { name: bundle.issuedLink.close })
}

async function answer(held: ReturnType<typeof deferred>, response: Response) {
  await act(async () => {
    held.resolve(response)
    await held.promise
  })
}

test('[web-admin-teachers/R10-S1] The teacher is named and linked', async () => {
  // given a list searched and paged
  const held = deferred()
  let teachers = { items: [anna], total: 21 }
  backend(undefined, {
    [teacherOfIvan]: () => held.promise,
    'GET admin/teachers': () => json(teachers),
    // not empty: an empty list makes the teacher page look the teacher up for its flag
    'GET admin/teachers/10/students': () => json([ivan]),
  })
  open('/admin?q=an&page=2')
  await lookUp()
  await result()

  // then the rest is shown and usable while the row loads
  expect(teacherRow().getByText(en.ui.loading)).toBeTruthy()
  expect(details()).toHaveLength(5)
  expect(sendButton().disabled).toBe(false)
  expect(teacherRequests()).toHaveLength(1)
  expect(String(teacherRequests()[0][0])).toBe(
    `/api/admin/students/${ivan.id}/teachers`,
  )

  // when
  await answer(held, json([anna]))

  // then
  const link = teacherRow().getByRole('link', { name: anna.name })
  expect(link.getAttribute('href')).toBe(`/admin/teachers/${anna.id}`)
  const listed = requests('/api/admin/teachers?').length
  // a lookup of the teacher, if one were sent, ends at once
  teachers = { items: [], total: 0 }
  fireEvent.click(link)
  expect(
    await screen.findByRole('heading', { level: 1, name: anna.name }),
  ).toBeTruthy()
  expect(requests('/api/admin/teachers?')).toHaveLength(listed)
  expect(window.history.state.usr).toEqual({
    title: anna.name,
    from: '?q=an&page=2',
  })
})

test('[web-admin-teachers/R10-S2] The student has no teacher', async () => {
  for (const [language, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    cleanup()
    await i18n.changeLanguage(language)
    backend(undefined, { [teacherOfIvan]: () => json([]) })
    open()

    // when
    await lookUp(ivan.email, bundle)
    await result()

    // then
    await waitFor(() =>
      expect(details(bundle)[4][1]).toBe(bundle.studentLookup.noTeacher),
    )
    expect(teacherRow(bundle).queryByRole('link')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  }
})

test('[web-admin-teachers/R10-S3] The teacher request fails', async () => {
  const failures: Handler[] = [
    () => problem(500, 'INTERNAL_ERROR'),
    () => problem(404, 'NOT_FOUND'),
    () => Promise.reject(new TypeError('offline')),
    () => json({ items: [] }),
    () => json([{ id: '10' }]),
  ]
  for (const failing of failures) {
    // given
    cleanup()
    fetchMock.mockReset()
    backend(undefined, {
      [teacherOfIvan]: failing,
      [sendOfIvan]: linkAnswer,
    })
    open()

    // when
    await lookUp()
    await result()

    // then
    const alert = await teacherRow().findByRole('alert')
    expect(alert.textContent).toBe(en.studentLookup.teacherFailed)
    const retry = teacherRow().getByRole('button', { name: en.ui.tryAgain })
    expect(retry.classList.contains(buttonStyles.secondary)).toBe(true)
    expect(alert.parentElement?.classList.contains(retryStyles.compact)).toBe(
      true,
    )
    expect(screen.queryByText(en.studentLookup.noTeacher)).toBeNull()
    expect(details()).toHaveLength(5)
    fireEvent.click(sendButton())
    expect(await screen.findByDisplayValue(LINK)).toBeTruthy()
  }
})

test('[web-admin-teachers/R10-S4] Try again repeats only the teacher request', async () => {
  for (const [teachers, run] of [
    [[anna], 'button'],
    [[], 'button'],
    [[anna], 'deactivated'],
    [[anna], 'sending'],
    [[anna], 'moved'],
  ] as const) {
    // given
    cleanup()
    fetchMock.mockReset()
    const held = deferred()
    let count = 0
    backend(() => json({ ...ivan, active: run !== 'deactivated' }), {
      [teacherOfIvan]: () =>
        ++count === 1 ? problem(500, 'INTERNAL_ERROR') : held.promise,
      [sendOfIvan]: () => deferred().promise,
    })
    open()
    await lookUp()
    const retry = await screen.findByRole<HTMLButtonElement>('button', {
      name: en.ui.tryAgain,
    })
    const search = screen.getByLabelText(en.adminTeachers.search.label)
    if (run === 'sending') fireEvent.click(sendButton())

    // when
    retry.focus()
    fireEvent.click(retry)
    fireEvent.click(retry)

    // then
    expect(teacherRequests()).toHaveLength(2)
    expect(lookups()).toHaveLength(1)
    expect(retry.getAttribute('aria-disabled')).toBe('true')
    expect(retry.disabled).toBe(false)
    expect(retry.textContent).toBe(en.ui.tryAgain)
    expect(document.activeElement).toBe(retry)
    if (run === 'moved') search.focus()
    await answer(held, json(teachers))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(details()[4][1]).toBe(
      teachers.length ? anna.name : en.studentLookup.noTeacher,
    )
    const field = await emailField()
    expect(document.activeElement).toBe(
      run === 'moved' ? search : run === 'button' ? sendButton() : field,
    )
  }
})

test('[web-admin-teachers/R10-S5] A failed retry', async () => {
  for (const moved of [false, true]) {
    // given
    cleanup()
    const held = deferred()
    let count = 0
    backend(undefined, {
      [teacherOfIvan]: () =>
        ++count === 1 ? problem(500, 'INTERNAL_ERROR') : held.promise,
    })
    open()
    await lookUp()
    const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
    const search = screen.getByLabelText(en.adminTeachers.search.label)

    // when
    retry.focus()
    fireEvent.click(retry)
    if (moved) search.focus()
    await answer(held, problem(500, 'INTERNAL_ERROR'))

    // then
    expect(teacherRow().getByRole('alert').textContent).toBe(
      en.studentLookup.teacherFailed,
    )
    expect(retry.isConnected).toBe(true)
    expect(retry.hasAttribute('aria-disabled')).toBe(false)
    expect(document.activeElement).toBe(moved ? search : retry)
  }
})

test('[web-admin-teachers/R10-S6] A late teacher answer of an older lookup', async () => {
  const olga = { ...ivan, id: '21', name: 'Olga Ivanova' }
  for (const late of [
    () => json([anna]),
    () => problem(500, 'INTERNAL_ERROR'),
  ]) {
    // given
    cleanup()
    const held = deferred()
    let found = ivan
    backend(() => json(found), {
      [teacherOfIvan]: () => held.promise,
      [`GET admin/students/${olga.id}/teachers`]: () => json([]),
    })
    open()
    await lookUp()
    await result()

    // when
    found = olga
    await lookUp('olga@example.com')
    await result(olga.name)
    await waitFor(() =>
      expect(details()[4][1]).toBe(en.studentLookup.noTeacher),
    )
    await answer(held, late())

    // then
    expect(details()[4][1]).toBe(en.studentLookup.noTeacher)
    expect(screen.queryByRole('alert')).toBeNull()
  }
})

test('[web-admin-teachers/R11-S1] The button is for an active student', async () => {
  for (const [language, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const active of [true, false]) {
      // given
      cleanup()
      await i18n.changeLanguage(language)
      backend(() => json({ ...ivan, active }))
      open()

      // when
      await lookUp(ivan.email, bundle)
      await result()
      await screen.findByRole('table')

      // then
      const button = screen.queryByRole('button', {
        name: bundle.studentLookup.send,
      })
      if (!active) {
        expect(button).toBeNull()
        continue
      }
      expect(button!.classList.contains(buttonStyles.secondary)).toBe(true)
      expect(section(bundle).contains(button)).toBe(true)
      const primary = screen
        .getAllByRole('button')
        .filter((item) => item.classList.contains(buttonStyles.primary))
      expect(primary.map((item) => item.textContent)).toEqual([
        bundle.adminTeachers.add,
      ])
    }
  }
})

test('[web-admin-teachers/R11-S2] A link answer shows the issued-link box', async () => {
  for (const run of ['plain', 'moved', 'row error', 'no link']) {
    // given
    cleanup()
    fetchMock.mockReset()
    const held = deferred()
    backend(undefined, {
      [sendOfIvan]: () => held.promise,
      'POST admin/users/10/reset-link': () => problem(500, 'INTERNAL_ERROR'),
      'POST admin/teachers': () => json({ id: '99' }, 201),
    })
    open()
    await screen.findByRole('table')
    const above: HTMLElement[] = []
    if (run === 'row error') {
      fireEvent.click(
        screen.getByRole('button', {
          name: en.adminTeachers.actions.resetLink,
        }),
      )
      above.push(await screen.findByRole('alert'))
      await waitFor(() =>
        expect(screen.getByRole('table').closest('[aria-busy]')).toBeNull(),
      )
      const followRow = within(screen.getByRole('table'))
        .getByText(anna.name)
        .closest('tr')!.nextElementSibling
      expect(followRow).toBeInstanceOf(HTMLTableRowElement)
      expect(followRow!.contains(above[0])).toBe(true)
    }
    if (run === 'no link') {
      fireEvent.click(
        screen.getByRole('button', { name: en.adminTeachers.add }),
      )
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
      above.push(await screen.findByRole('alert'))
    }
    await lookUp()
    await result()
    await within(section()).findByRole('link', { name: anna.name })
    const listed = requests('/api/admin/teachers?').length
    const sent = sends().length
    const button = sendButton()
    const search = screen.getByLabelText(en.adminTeachers.search.label)

    // when
    button.focus()
    fireEvent.click(button)
    // jsdom keeps the focus of a disabled button: take it off through another control
    search.focus()
    if (run !== 'moved') search.blur()
    await answer(held, linkAnswer())

    // then
    expect(sends()).toHaveLength(sent + 1)
    expect(String(sends()[sent][0])).toBe(
      `/api/admin/users/${ivan.id}/reset-link`,
    )
    const field = screen.getByDisplayValue(LINK)
    expect(section().contains(field)).toBe(true)
    expect(screen.getAllByDisplayValue(LINK)).toHaveLength(1)
    expect(
      screen.getByLabelText(en.issuedLink.label.replace('{{name}}', ivan.name)),
    ).toBe(field)
    expect(screen.getByText(en.issuedLink.note)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: en.issuedLink.copy }),
    ).toBeTruthy()
    await waitForFocus(run === 'moved' ? search : button)
    for (const alert of above) expect(alert.isConnected).toBe(true)

    // and "Close"
    fireEvent.click(close())
    expect(screen.queryByDisplayValue(LINK)).toBeNull()
    expect(document.activeElement).toBe(button)
    expect(requests('/api/admin/teachers?')).toHaveLength(listed)
    if (run === 'row error') expect(above[0].isConnected).toBe(false)
    if (run === 'no link') expect(above[0].isConnected).toBe(true)
  }
})

test('[web-admin-teachers/R11-S3] A mailed answer shows the notice without "Wrong address?"', async () => {
  for (const [language, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    cleanup()
    await i18n.changeLanguage(language)
    const held = deferred()
    backend(undefined, { [sendOfIvan]: () => held.promise })
    open()
    await lookUp(ivan.email, bundle)
    await result()
    const button = sendButton(bundle)
    const search = screen.getByLabelText(bundle.adminTeachers.search.label)

    // when
    button.focus()
    fireEvent.click(button)
    search.focus()
    search.blur()
    await answer(held, mailedAnswer())

    // then
    const text = bundle.mailedLink.text.replace('{{email}}', ivan.email)
    const notice = within(
      within(section(bundle))
        .getByText(text, { normalizer: (value) => value })
        .closest('section')!,
    )
    expect(
      notice.getAllByRole('button').map((item) => item.textContent),
    ).toEqual([
      expect.stringContaining(bundle.mailedLink.sendAgain),
      bundle.mailedLink.close,
    ])
    expect(screen.queryByText(bundle.emailCorrect.open)).toBeNull()
    expect(screen.queryByText(bundle.issuedLink.copy)).toBeNull()
    expect(notice.queryByRole('textbox')).toBeNull()
    await waitForFocus(button)
    const said = bundle.mailedLink.announce.replace('{{email}}', ivan.email)
    const announced = () =>
      screen
        .queryAllByRole('status')
        .filter((status) => status.textContent === said)
    expect(announced()).toHaveLength(1)

    // and "Close"
    fireEvent.click(
      notice.getByRole('button', { name: bundle.mailedLink.close }),
    )
    expect(screen.queryByText(text, { normalizer: (v) => v })).toBeNull()
    expect(announced()).toHaveLength(0)
    expect(document.activeElement).toBe(button)
  }
})

test('[web-admin-teachers/R11-S4] While the link request runs', async () => {
  for (const earlier of [false, true]) {
    // given
    cleanup()
    fetchMock.mockReset()
    const held = deferred()
    let count = 0
    backend(undefined, {
      [sendOfIvan]: () =>
        earlier && ++count === 1 ? linkAnswer() : held.promise,
    })
    open()
    await lookUp()
    await result()
    const field = await emailField()
    const button = sendButton()
    if (earlier) {
      fireEvent.click(button)
      await screen.findByDisplayValue(LINK)
      await waitFor(() => expect(button.disabled).toBe(false))
    }
    const sent = sends().length

    // when
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.submit(field.closest('form')!)

    // then
    expect(sends()).toHaveLength(sent + 1)
    expect(lookups()).toHaveLength(1)
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('button', { name: en.studentLookup.sending })).toBe(
      button,
    )
    expect(button.querySelector('[aria-hidden="true"]')!.textContent).toBe(
      en.studentLookup.send,
    )
    expect(button.querySelector('svg')).toBeNull()
    expect(findButton().disabled).toBe(true)
    if (earlier) {
      fireEvent.click(close())
      expect(screen.queryByDisplayValue(LINK)).toBeNull()
      expect(document.activeElement).toBe(field)
    }
    await answer(held, linkAnswer())
    expect(button.disabled).toBe(false)
    expect(findButton().disabled).toBe(false)
  }
})

test('[web-admin-teachers/R11-S5] One box for the whole page', async () => {
  for (const kind of ['link', 'mailed']) {
    // given a teacher's link or notice
    cleanup()
    const mine = kind === 'link' ? linkAnswer : mailedAnswer
    backend(undefined, {
      [sendOfIvan]: mine,
      'POST admin/users/10/reset-link': () =>
        kind === 'link'
          ? json({ link: 'https://x.test/set#token=t' }, 201)
          : json({ mailedTo: anna.email }, 202),
    })
    open()
    await screen.findByRole('table')
    // Text that only the teacher's or only the student's box holds.
    const box = (id: 'anna' | 'ivan') =>
      kind === 'link'
        ? screen.queryByDisplayValue(
            id === 'ivan' ? LINK : 'https://x.test/set#token=t',
          )
        : screen.queryByText(
            en.mailedLink.text.replace(
              '{{email}}',
              id === 'ivan' ? ivan.email : anna.email,
            ),
          )
    const rowButton = () =>
      screen.getByRole<HTMLButtonElement>('button', {
        name: en.adminTeachers.actions.resetLink,
      })
    fireEvent.click(rowButton())
    await waitFor(() => expect(box('anna')).not.toBeNull())

    // when, then the lookup keeps it
    await lookUp()
    await result()
    expect(box('anna')).not.toBeNull()
    expect(section().contains(box('anna'))).toBe(false)

    // the student's closes it
    fireEvent.click(sendButton())
    await waitFor(() => expect(box('ivan')).not.toBeNull())
    expect(box('anna')).toBeNull()
    expect(section().contains(box('ivan'))).toBe(true)

    // and the teacher's new one closes the student's
    await waitFor(() => expect(rowButton().disabled).toBe(false))
    fireEvent.click(rowButton())
    await waitFor(() => expect(box('anna')).not.toBeNull())
    expect(box('ivan')).toBeNull()
    expect(section().contains(box('anna'))).toBe(false)
    expect(section().querySelector('dl')).not.toBeNull()
  }
})

test("[web-admin-teachers/R11-S6] What removes the student's box", async () => {
  const olga = 'olga@example.com'
  async function shownBox(lookup: () => Response = () => json(ivan)) {
    cleanup()
    fetchMock.mockReset()
    let next = () => json(ivan)
    backend(() => next(), {
      [sendOfIvan]: linkAnswer,
      'GET admin/teachers': () => json({ items: [anna], total: 21 }),
      'POST admin/teachers/10/deactivate': () =>
        new Response(null, { status: 204 }),
    })
    open()
    await screen.findByRole('table')
    await lookUp()
    await result()
    fireEvent.click(sendButton())
    await screen.findByDisplayValue(LINK)
    await waitFor(() => expect(findButton().disabled).toBe(false))
    next = lookup
  }
  const gone = () => expect(screen.queryByDisplayValue(LINK)).toBeNull()

  // a submit removes it at once, and it does not come back
  for (const [email, lookup] of [
    [olga, () => json(ivan)],
    [olga, () => problem(404, 'NOT_FOUND')],
    [olga, () => problem(500, 'INTERNAL_ERROR')],
    ['', () => json(ivan)],
  ] as const) {
    await shownBox(lookup)
    await lookUp(email)
    gone()
    await waitFor(() => expect(findButton().disabled).toBe(false))
    gone()
  }

  // leaving the page and returning
  await shownBox()
  fireEvent.click(within(section()).getByRole('link', { name: anna.name }))
  await waitFor(() => expect(window.location.pathname).not.toBe('/admin'))
  act(() => window.history.back())
  await emailField()
  gone()

  // the list's search, its pager and a deactivation keep it
  await shownBox()
  const kept = () =>
    expect(section().contains(screen.getByDisplayValue(LINK))).toBe(true)
  const search = screen.getByLabelText(en.adminTeachers.search.label)
  fireEvent.change(search, { target: { value: 'an' } })
  fireEvent.submit(search.closest('form')!)
  await waitFor(() => expect(window.location.search).toBe('?q=an'))
  kept()
  fireEvent.click(
    (
      await screen.findAllByRole('button', {
        name: en.adminTeachers.pager.next,
      })
    )[0],
  )
  await waitFor(() => expect(window.location.search).toBe('?q=an&page=2'))
  kept()
  fireEvent.click(
    await screen.findByRole('button', {
      name: en.adminTeachers.actions.deactivate,
    }),
  )
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: en.adminTeachers.deactivate.confirm,
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  kept()
})

const sentAgainText = (bundle: typeof en = en) =>
  screen.queryByText(bundle.mailedLink.sentAgain)

// The mailed-link notice for `address`, or null.
function noticeFor(address: string = ivan.email, bundle: typeof en = en) {
  const text = screen.queryByText(
    bundle.mailedLink.text.replace('{{email}}', address),
    { normalizer: (value) => value },
  )
  return text && text.closest('section')!
}

function inNotice(address?: string, bundle: typeof en = en) {
  return within(noticeFor(address, bundle)!)
}

function sendAgain(address?: string) {
  return inNotice(address).getByRole<HTMLButtonElement>('button', {
    name: en.mailedLink.sendAgain,
  })
}

const closeIn = (address?: string) =>
  inNotice(address).getByRole<HTMLButtonElement>('button', {
    name: en.mailedLink.close,
  })

// A found student whose reset-link requests are answered by `answers` in turn.
async function student(
  answers: Handler[],
  routes: Record<string, Handler> = {},
  bundle: typeof en = en,
) {
  cleanup()
  fetchMock.mockReset()
  let count = 0
  backend(undefined, { [sendOfIvan]: () => answers[count++](), ...routes })
  open()
  await screen.findByRole('table')
  await lookUp(ivan.email, bundle)
  await result()
  await within(section(bundle)).findByRole('link', { name: anna.name })
}

// Presses "Send password link" and waits for its answer.
async function send(bundle: typeof en = en) {
  const button = sendButton(bundle)
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(findButton(bundle).disabled).toBe(false))
}

const listRequests = () => requests('/api/admin/teachers?').length

const annaLink = 'https://x.test/set#token=t'
const annaLinkAnswer = () => json({ link: annaLink }, 201)
const annaMailedAnswer = () => json({ mailedTo: anna.email }, 202)
const sendOfAnna = 'POST admin/users/10/reset-link'

// Anna's row button; her request has ended when this returns.
async function teacherLink() {
  const button = screen.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.resetLink,
  })
  fireEvent.click(button)
  await waitFor(() => expect(button.disabled).toBe(false))
}

const deactivated409 = () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')

test('[web-admin-teachers/R11-S7] Send again for a student', async () => {
  for (const run of ['202', '201', '201 moved', 'button runs', 'close']) {
    // given the student's notice
    const held = deferred()
    await student([mailedAnswer, () => held.promise])
    await send()
    const listed = listRequests()
    const search = screen.getByLabelText(en.adminTeachers.search.label)

    if (run === 'button runs') {
      // when "Send password link" runs
      fireEvent.click(sendButton())

      // then
      expect(sendAgain().disabled).toBe(true)
      fireEvent.click(sendAgain())
      expect(sends()).toHaveLength(2)
      await answer(held, mailedAnswer())
      expect(sendAgain().disabled).toBe(false)
      continue
    }

    // when
    const again = sendAgain()
    again.focus()
    fireEvent.click(again)
    fireEvent.click(again)

    // then
    expect(sends()).toHaveLength(2)
    expect(String(sends()[1][0])).toBe(`/api/admin/users/${ivan.id}/reset-link`)
    expect(again.getAttribute('aria-busy')).toBe('true')
    expect(
      inNotice().getByRole('button', { name: en.mailedLink.sending }),
    ).toBe(again)
    expect(sendButton().disabled).toBe(true)
    expect(findButton().disabled).toBe(true)

    if (run === 'close') {
      fireEvent.click(closeIn())
      expect(noticeFor()).toBeNull()
      expect(document.activeElement).toBe(await emailField())
      expect(sendButton().disabled).toBe(true)
      await answer(held, mailedAnswer())
      expect(sendButton().disabled).toBe(false)
      continue
    }
    if (run === '201 moved') search.focus()
    await answer(held, run === '202' ? mailedAnswer() : linkAnswer())

    expect(sendButton().disabled).toBe(false)
    expect(findButton().disabled).toBe(false)
    expect(listRequests()).toBe(listed)
    if (run === '202') {
      expect(screen.getAllByText(en.mailedLink.sentAgain)).toHaveLength(1)
      expect(
        screen.getAllByText(
          en.mailedLink.text.replace('{{email}}', ivan.email),
        ),
      ).toHaveLength(1)
      await waitForFocus(sendAgain())
    } else {
      expect(noticeFor()).toBeNull()
      const field = screen.getByDisplayValue(LINK)
      expect(section().contains(field)).toBe(true)
      expect(sentAgainText()).toBeNull()
      await waitForFocus(run === '201' ? field : search)
    }
  }
})

test('[web-admin-teachers/R11-S8] A deactivated account answers the button', async () => {
  for (const [language, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const box of ['none', 'link', 'notice', 'teacher', 'moved']) {
      // given
      cleanup()
      await i18n.changeLanguage(language)
      const held = deferred()
      const earlier = {
        link: [linkAnswer],
        notice: [mailedAnswer],
      }[box as 'link' | 'notice']
      await student(
        [...(earlier ?? []), () => held.promise],
        { [sendOfAnna]: annaLinkAnswer },
        bundle,
      )
      if (earlier) await send(bundle)
      if (box === 'teacher') {
        fireEvent.click(
          screen.getByRole('button', {
            name: bundle.adminTeachers.actions.resetLink,
          }),
        )
        await screen.findByDisplayValue(annaLink)
      }
      const button = sendButton(bundle)
      const search = screen.getByLabelText(bundle.adminTeachers.search.label)
      expect(
        within(section(bundle)).getByText(bundle.adminTeachers.status.ACTIVE),
      ).toBeTruthy()

      // when
      button.focus()
      fireEvent.click(button)
      if (box === 'moved') search.focus()
      await answer(held, deactivated409())

      // then
      const alert = within(section(bundle)).getByRole('alert')
      expect(alert.textContent).toBe(
        language === 'en'
          ? 'This account is deactivated, so a password link cannot be sent.'
          : 'Эта учётная запись деактивирована, поэтому ссылку отправить нельзя.',
      )
      expect(details(bundle)[1][1]).toBe(
        bundle.adminTeachers.status.DEACTIVATED,
      )
      expect(button.isConnected).toBe(false)
      expect(
        screen.queryByRole('button', { name: bundle.studentLookup.send }),
      ).toBeNull()
      const field = await emailField(bundle)
      await waitForFocus(box === 'moved' ? search : field)
      expect(screen.queryByDisplayValue(LINK)).toBeNull()
      expect(noticeFor(ivan.email, bundle)).toBeNull()
      expect(screen.queryByDisplayValue(annaLink) !== null).toBe(
        box === 'teacher',
      )
    }
  }
})

test('[web-admin-teachers/R11-S9] A deactivated account answers Send again', async () => {
  // given
  await student([mailedAnswer, deactivated409])
  await send()

  // when
  sendAgain().focus()
  fireEvent.click(sendAgain())

  // then
  const alert = await inNotice().findByRole('alert')
  expect(alert.textContent).toBe(en.studentLookup.deactivated)
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(
    inNotice()
      .getAllByRole('button')
      .map((item) => item.textContent),
  ).toEqual([en.mailedLink.close])
  await waitForFocus(closeIn())
  expect(details()[1][1]).toBe(en.adminTeachers.status.DEACTIVATED)
  expect(
    screen.queryByRole('button', { name: en.studentLookup.send }),
  ).toBeNull()

  // and "Close"
  fireEvent.click(closeIn())
  expect(noticeFor()).toBeNull()
  expect(document.activeElement).toBe(await emailField())
})

test('[web-admin-teachers/R11-S10] Other failures of the button', async () => {
  const runs: [Handler, string][] = [
    [() => problem(409, 'LINK_CONFLICT'), en.errors.LINK_CONFLICT],
    [() => problem(429, 'RATE_LIMITED'), en.errors.RATE_LIMITED],
    [
      () => problem(422, 'EMAIL_NOT_DELIVERABLE'),
      en.errors.EMAIL_NOT_DELIVERABLE,
    ],
    [() => problem(404, 'NOT_FOUND'), en.errors.NOT_FOUND],
    [() => problem(403, 'CSRF_INVALID'), en.errors.CSRF_INVALID],
    [() => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
    [() => Promise.reject(new TypeError('offline')), en.errors.generic],
  ]
  for (const [index, [failing, message]] of runs.entries()) {
    // given an earlier box of the student
    const held = deferred()
    const again = deferred()
    await student([
      linkAnswer,
      () => held.promise.then(failing),
      () => again.promise,
    ])
    await send()
    const button = sendButton()
    const search = screen.getByLabelText(en.adminTeachers.search.label)
    const moved = index === 0

    // when
    button.focus()
    fireEvent.click(button)
    // jsdom keeps the focus of a disabled button: take it off through another control
    search.focus()
    if (!moved) search.blur()
    await answer(held, json({}))
    await waitFor(() => expect(button.disabled).toBe(false))

    // then
    const alert = screen.getByRole('alert')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(alert.textContent).toBe(message)
    const field = screen.getByDisplayValue(LINK)
    for (const [first, then] of [
      [button, alert],
      [alert, field],
    ]) {
      expect(
        first.compareDocumentPosition(then) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }
    expect(details()).toHaveLength(5)
    await waitForFocus(moved ? search : button)

    // and pressing it again removes the alert and sends a new request
    fireEvent.click(button)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(sends()).toHaveLength(3)
  }
})

test('[web-admin-teachers/R11-S11] Failures of Send again', async () => {
  const runs: [Handler, string][] = [
    [() => problem(429, 'RATE_LIMITED'), en.errors.RATE_LIMITED],
    [() => problem(409, 'LINK_CONFLICT'), en.errors.LINK_CONFLICT],
    [
      () => problem(422, 'EMAIL_NOT_DELIVERABLE'),
      en.errors.EMAIL_NOT_DELIVERABLE,
    ],
    [() => problem(404, 'NOT_FOUND'), en.errors.NOT_FOUND],
    [() => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
    [() => Promise.reject(new TypeError('offline')), en.errors.generic],
  ]
  for (const [index, [failing, message]] of runs.entries()) {
    // given
    await student([mailedAnswer, failing, mailedAnswer])
    await send()

    // when
    fireEvent.click(sendAgain())

    // then
    const alert = await inNotice().findByRole('alert')
    expect(alert.textContent).toBe(message)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(sendAgain()).toBeTruthy()
    expect(closeIn()).toBeTruthy()
    const retry = inNotice().queryByRole('button', { name: en.ui.tryAgain })
    if (index === 0) {
      expect(retry).toBeNull()
      continue
    }
    fireEvent.click(retry!)
    await waitFor(() => expect(sentAgainText()).not.toBeNull())
    expect(sends()).toHaveLength(3)
    expect(screen.queryByRole('alert')).toBeNull()
  }
})

test('[web-admin-teachers/R11-S12] A link that cannot be shown', async () => {
  const bodies: Handler[] = [
    () => json({ secret: 'body-marker' }, 201),
    () => json({ link: '', mailedTo: '', secret: 'body-marker' }, 202),
    () => new Response('<html>body-marker', { status: 200 }),
  ]
  const logged = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
    (level) => vi.spyOn(console, level),
  )
  for (const [language, bundle, text] of [
    [
      'en',
      en,
      'Ivan Petrov: a link was created, but it could not be shown. Earlier links no longer work. To create a new one, use “Send password link”.',
    ],
    [
      'ru',
      ru,
      'Ivan Petrov: ссылка создана, но показать её не удалось. Прежние ссылки больше не работают. Чтобы создать новую, нажмите «Отправить ссылку для сброса пароля».',
    ],
  ] as const) {
    for (const [index, body] of bodies.entries()) {
      for (const owner of ['student', 'teacher']) {
        // given an earlier box of the student, or a teacher's
        cleanup()
        await i18n.changeLanguage(language)
        const held = deferred()
        await student(
          [...(owner === 'student' ? [linkAnswer] : []), () => held.promise],
          { [sendOfAnna]: annaLinkAnswer },
          bundle,
        )
        if (owner === 'student') await send(bundle)
        else {
          fireEvent.click(
            screen.getByRole('button', {
              name: bundle.adminTeachers.actions.resetLink,
            }),
          )
          await screen.findByDisplayValue(annaLink)
        }
        const button = sendButton(bundle)
        const search = screen.getByLabelText(bundle.adminTeachers.search.label)

        // when
        button.focus()
        fireEvent.click(button)
        search.focus()
        if (index > 0) search.blur()
        await answer(held, await body())
        await waitFor(() => expect(button.disabled).toBe(false))

        // then
        const alert = screen.getByRole('alert')
        expect(alert.textContent).toBe(text)
        expect(section(bundle).contains(alert)).toBe(true)
        await waitForFocus(index > 0 ? button : search)
        expect(screen.queryByDisplayValue(LINK)).toBeNull()
        expect(screen.queryByDisplayValue(annaLink) !== null).toBe(
          owner === 'teacher',
        )
        const kept = JSON.stringify([
          document.body.innerHTML,
          { ...window.localStorage },
          { ...window.sessionStorage },
          logged.flatMap((spy) => spy.mock.calls).map(String),
        ])
        expect(kept).not.toContain('body-marker')
      }
    }
  }
})

test('[web-admin-teachers/R11-S13] Send again answers with a link that cannot be shown', async () => {
  for (const body of [
    () => json({}, 201),
    () => new Response('<html>', { status: 200 }),
  ]) {
    // given
    await student([mailedAnswer, body])
    await send()

    // when
    fireEvent.click(sendAgain())

    // then
    const alert = await inNotice().findByRole('alert')
    expect(alert.textContent).toBe(
      'Ivan Petrov: a link was created, but it could not be shown. Earlier links no longer work. To create a new one, use “Send password link”.',
    )
    expect(
      inNotice().getByRole('button', { name: en.ui.tryAgain }),
    ).toBeTruthy()
    expect(sendAgain()).toBeTruthy()
    expect(closeIn()).toBeTruthy()
  }
})

test('[web-admin-teachers/R11-S14] A late answer of a resend', async () => {
  const answers: Handler[] = [
    mailedAnswer,
    deactivated409,
    () => problem(500, 'INTERNAL_ERROR'),
    linkAnswer,
  ]
  for (const gone of ['close', 'teacher']) {
    for (const late of answers) {
      // given the held resend, and the notice gone
      const held = deferred()
      await student([mailedAnswer, () => held.promise], {
        [sendOfAnna]: annaLinkAnswer,
      })
      await send()
      fireEvent.click(sendAgain())
      if (gone === 'close') fireEvent.click(closeIn())
      else {
        await teacherLink()
        await screen.findByDisplayValue(annaLink)
      }
      expect(noticeFor()).toBeNull()
      const search = screen.getByLabelText(en.adminTeachers.search.label)
      search.focus()

      // when
      await answer(held, await late())

      // then
      expect(sendButton().disabled).toBe(false)
      expect(noticeFor()).toBeNull()
      expect(screen.queryByDisplayValue(LINK)).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(sentAgainText()).toBeNull()
      expect(screen.queryByDisplayValue(annaLink) !== null).toBe(
        gone === 'teacher',
      )
      expect(details()[1][1]).toBe(en.adminTeachers.status.ACTIVE)
      expect(document.activeElement).toBe(search)
    }
  }
})

test("[web-admin-teachers/R11-S17] A teacher's notice while a student's link request runs", async () => {
  const wrongAddress = () =>
    screen.getByRole<HTMLButtonElement>('button', {
      name: en.emailCorrect.open,
    })

  // given a teacher's notice, when the student's request is held and then fails
  let held = deferred()
  await student([() => held.promise], { [sendOfAnna]: annaMailedAnswer })
  await teacherLink()
  await waitFor(() => expect(wrongAddress().disabled).toBe(false))
  fireEvent.click(sendButton())

  // then
  expect(wrongAddress().disabled).toBe(true)
  await answer(held, problem(500, 'INTERNAL_ERROR'))
  expect(wrongAddress().disabled).toBe(false)

  // a teacher's box that arrives while the request is held is replaced by the answer
  for (const teacher of [annaLinkAnswer, annaMailedAnswer]) {
    for (const own of [linkAnswer, mailedAnswer]) {
      held = deferred()
      await student([() => held.promise], { [sendOfAnna]: teacher })
      fireEvent.click(sendButton())
      await teacherLink()
      const box =
        teacher === annaLinkAnswer
          ? (await screen.findByDisplayValue(annaLink)).closest('section')!
          : noticeFor(anna.email)!
      const inside = within(box).getByRole('button', {
        name: en.mailedLink.close,
      })
      inside.focus()
      expect(document.activeElement).toBe(inside)

      await answer(held, own())

      expect(box.isConnected).toBe(false)
      expect(screen.queryByDisplayValue(annaLink)).toBeNull()
      expect(noticeFor(anna.email)).toBeNull()
      expect(
        screen.queryByDisplayValue(LINK) !== null || noticeFor() !== null,
      ).toBe(true)
      await waitForFocus(sendButton())
    }
  }

  // and a held resend of the student disables it too
  held = deferred()
  await student([mailedAnswer, () => held.promise], {
    [sendOfAnna]: annaMailedAnswer,
  })
  await send()
  fireEvent.click(sendAgain())
  await teacherLink()
  expect(noticeFor()).toBeNull()
  expect(wrongAddress().disabled).toBe(true)
  await answer(held, mailedAnswer())
  expect(wrongAddress().disabled).toBe(false)
})

test("[web-admin-teachers/R8-S20] Try again of a found student's notice waits for Send password link", async () => {
  // given the student's notice with a resend error and Try again
  const held = deferred()
  const own = deferred()
  const failed = () => problem(500, 'INTERNAL_ERROR')
  await student([mailedAnswer, failed, () => held.promise, () => own.promise])
  await send()
  fireEvent.click(sendAgain())
  const retry = await waitFor(() =>
    inNotice().getByRole<HTMLButtonElement>('button', {
      name: en.ui.tryAgain,
    }),
  )
  await waitFor(() => expect(retry.disabled).toBe(false))

  // when "Send password link" is held
  fireEvent.click(sendButton())

  // then Try again is natively disabled, has no busy state and sends nothing
  expect(retry.disabled).toBe(true)
  expect(retry.getAttribute('aria-busy')).toBeNull()
  expect(retry.getAttribute('aria-disabled')).toBeNull()
  const sent = sends().length
  fireEvent.click(retry)
  expect(sends()).toHaveLength(sent)

  // and is enabled again when that request fails
  await answer(held, failed())
  expect(retry.isConnected).toBe(true)
  expect(retry.disabled).toBe(false)

  // and during its own retry it stays aria-disabled, not disabled, with focus
  retry.focus()
  fireEvent.click(retry)
  await act(async () => {})
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  expect(retry.disabled).toBe(false)
  expect(document.activeElement).toBe(retry)
  await answer(own, failed())
})

test.each(['lost', 'moved'])(
  "[web-admin-teachers/R8-S21] A link answering a found student's Send again takes the focus left on the page area (%s)",
  async (run) => {
    // given a held Send again with focus on <main>
    const held = deferred()
    await student([mailedAnswer, () => held.promise])
    await send()
    fireEvent.click(sendAgain())
    const search = screen.getByLabelText(en.adminTeachers.search.label)
    screen.getByRole('main').focus()
    expect(document.activeElement).toBe(screen.getByRole('main'))
    if (run === 'moved') search.focus()

    // when
    await answer(held, linkAnswer())

    // then
    const field = screen.getByDisplayValue(LINK)
    await waitForFocus(run === 'moved' ? search : field)
  },
)
