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
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import fieldStyles from '../ui/Field.module.css'

const fetchMock = vi.fn()

const JANUARY = new Date('2027-01-15T12:00:00Z')
const JULY = new Date('2027-07-15T12:00:00Z')

const LISTED = [
  'Europe/Moscow',
  'Asia/Tokyo',
  'America/New_York',
  'Asia/Kolkata',
]
const ORDERED = [
  'Asia/Tokyo',
  'Africa/Nairobi',
  'Asia/Riyadh',
  'Europe/Moscow',
  'Europe/Minsk',
  'Etc/GMT+3',
  'Etc/GMT+10',
]

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
  localStorage.clear()
  await setUiLanguage('en')
})

function zoneList(zones: string[]) {
  vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(zones)
}

function browserZone(zone: string) {
  const real = Intl.DateTimeFormat.prototype.resolvedOptions
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(
    function (this: Intl.DateTimeFormat) {
      return { ...real.call(this), timeZone: zone }
    },
  )
}

function clock(now: Date) {
  vi.useFakeTimers({ now, toFake: ['Date'] })
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

type FormName =
  'createTeacher' | 'addStudent' | 'addStudents' | 'join' | 'profile'
const FORMS: FormName[] = [
  'createTeacher',
  'addStudent',
  'addStudents',
  'join',
  'profile',
]

// Answers the routes of the five forms for a user whose stored zone is `zone`. A save of
// the profile waits for `save` when given.
function backend(form: FormName, zone: string, save?: Promise<void>) {
  const role =
    form === 'createTeacher' ? 'ADMIN' : form === 'join' ? undefined : 'TEACHER'
  const user = {
    id: '1',
    name: 'Anna',
    email: 'anna@example.com',
    role,
    timeZone: zone,
    nativeLanguage: role === 'ADMIN' ? undefined : 'en',
  }
  fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const method = init.method ?? 'GET'
    if (path === 'me' && method === 'PATCH') {
      await save
      return json(user)
    }
    if (path === 'me') {
      return role ? json(user) : json({ code: 'UNAUTHENTICATED' }, 401)
    }
    if (path === 'languages') {
      return json([{ code: 'en', content: false }])
    }
    if (path === 'join-links/preview') {
      return json({ teacherName: 'Maria' })
    }
    if (path === 'teacher/students/bulk') {
      return json({ results: [{ index: 0, status: 'created', id: '2' }] })
    }
    if (method === 'POST') {
      return json({ id: '2' }, 201)
    }
    return json({ items: [], total: 0 })
  })
}

const PATHS: Record<FormName, string> = {
  createTeacher: '/admin',
  addStudent: '/teacher/students',
  addStudents: '/teacher/students',
  join: '/join#token=abc',
  profile: '/profile',
}

// Renders the form and returns the fieldset of its time zone field.
async function openForm(
  form: FormName,
  {
    zone = 'Europe/Moscow',
    text = en,
    save = undefined as Promise<void> | undefined,
  } = {},
) {
  backend(form, zone, save)
  window.history.replaceState(null, '', PATHS[form])
  render(
    <MemoryRouter initialEntries={[PATHS[form]]}>
      <App />
    </MemoryRouter>,
  )
  if (form === 'createTeacher') {
    fireEvent.click(
      await screen.findByRole('button', { name: text.adminTeachers.add }),
    )
  }
  if (form === 'addStudent') {
    fireEvent.click(
      await screen.findByRole('button', { name: text.students.add }),
    )
  }
  if (form === 'addStudents') {
    fireEvent.click(
      await screen.findByRole('button', { name: text.students.bulk.open }),
    )
  }
  const label = {
    createTeacher: text.adminTeachers.create.timeZone,
    addStudent: text.students.create.timeZone,
    addStudents: text.students.create.timeZone,
    join: text.join.timeZone,
    profile: text.profile.timeZone,
  }[form]
  return (await screen.findByRole('group', {
    name: label,
  })) as HTMLFieldSetElement
}

function parts(group: HTMLElement, text: typeof en = en) {
  const search = within(group).getByLabelText<HTMLInputElement>(
    text.timeZone.search,
  )
  const select = within(group).getByRole<HTMLSelectElement>('combobox')
  return { search, select }
}

function type(search: HTMLInputElement, value: string) {
  fireEvent.focus(search)
  fireEvent.change(search, { target: { value } })
}

const values = (select: HTMLSelectElement) =>
  Array.from(select.options).map((option) => option.value)

const optionText = (select: HTMLSelectElement, value: string) =>
  Array.from(select.options).find((option) => option.value === value)
    ?.textContent

const described = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)

const precedes = (first: Node, second: Node) =>
  Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  )

// What an option of a named zone reads, built from `Intl` itself.
function expected(zone: string, lang: string, at: Date) {
  const part = (locale: string, style: 'longGeneric' | 'longOffset') =>
    new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: style })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')!.value
  const offset = part('en-US', 'longOffset').replace('GMT', 'UTC')
  return `${part(lang, 'longGeneric')} (${offset}), ${zone}`
}

test.each(
  (['en', 'ru'] as const).flatMap((lang) =>
    FORMS.map((form) => [form, lang] as const),
  ),
)(
  '[web-client/R2-S6] The time zone field of %s shows name, offset and id in %s',
  async (form, lang) => {
    // given
    clock(JANUARY)
    zoneList(LISTED)
    browserZone('Europe/Moscow')
    const text = lang === 'en' ? en : ru
    await setUiLanguage(lang)

    // when
    const group = await openForm(form, { text })

    // then
    const { search, select } = parts(group, text)
    const legend = group.querySelector('legend')!
    const moscow =
      lang === 'en'
        ? 'Moscow Standard Time (UTC+03:00), Europe/Moscow'
        : 'Москва, стандартное время (UTC+03:00), Europe/Moscow'
    expect(group.firstElementChild).toBe(legend)
    expect(legend.textContent).toBe(text.profile.timeZone)
    expect(legend.className).not.toContain(fieldStyles.visuallyHidden)
    const labels = Array.from(group.querySelectorAll('label'))
    expect(labels.map((label) => label.textContent)).toEqual([
      text.timeZone.search,
      text.profile.timeZone,
    ])
    expect(labels[0].className).not.toContain(fieldStyles.visuallyHidden)
    expect(labels[1].className).toContain(fieldStyles.visuallyHidden)
    expect(search.type).toBe('search')
    expect(search.getAttribute('aria-controls')).toBe(select.id)
    const hint = within(group).getByText('UTC+03:00, Europe/Moscow')
    expect(precedes(legend, search)).toBe(true)
    expect(precedes(search, select)).toBe(true)
    expect(precedes(select, hint)).toBe(true)
    expect(select.getAttribute('aria-describedby')).toBe(hint.id)
    expect(select.value).toBe('Europe/Moscow')
    expect(select.selectedOptions[0].textContent).toBe(moscow)
    for (const zone of LISTED) {
      expect(optionText(select, zone)).toBe(expected(zone, lang, JANUARY))
    }
  },
)

test('[web-client/R2-S6] In July New York shows its summer offset', async () => {
  // given
  clock(JULY)
  zoneList(LISTED)
  browserZone('Europe/Moscow')

  // when
  const group = await openForm('join')

  // then
  expect(optionText(parts(group).select, 'America/New_York')).toContain(
    '(UTC-04:00), America/New_York',
  )
})

test.each([
  [
    'en',
    [
      'Etc/GMT+10',
      'Etc/GMT+3',
      'UTC',
      'Asia/Riyadh',
      'Africa/Nairobi',
      'Europe/Minsk',
      'Europe/Moscow',
      'Asia/Tokyo',
    ],
  ],
  [
    'ru',
    [
      'Etc/GMT+10',
      'Etc/GMT+3',
      'UTC',
      'Africa/Nairobi',
      'Europe/Minsk',
      'Europe/Moscow',
      'Asia/Riyadh',
      'Asia/Tokyo',
    ],
  ],
] as const)(
  '[web-client/R2-S8] Zones are ordered by offset, then by name, in %s',
  async (lang, order) => {
    // given
    zoneList(ORDERED)
    browserZone('Europe/Moscow')
    await setUiLanguage(lang)

    // when
    const group = await openForm('join', { text: lang === 'en' ? en : ru })

    // then
    const { select } = parts(group, lang === 'en' ? en : ru)
    expect(values(select)).toEqual(order)
    expect(select.value).toBe('Europe/Moscow')
  },
)

const SEARCHED = [
  'Europe/Moscow',
  'Asia/Tokyo',
  'America/New_York',
  'Asia/Kolkata',
  'Etc/GMT-13',
]
const ALL = [
  'America/New_York',
  'UTC',
  'Europe/Moscow',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Etc/GMT-13',
]

async function searchForm(lang: 'en' | 'ru' = 'en') {
  clock(JANUARY)
  zoneList(SEARCHED)
  browserZone('Europe/Moscow')
  await setUiLanguage(lang)
  const text = lang === 'en' ? en : ru
  const group = await openForm('join', { text })
  return { group, ...parts(group, text) }
}

test.each([
  ['en', 'Europe/Moscow', 'JAPAN', ['Europe/Moscow', 'Asia/Tokyo']],
  ['ru', 'Europe/Moscow', 'япония', ['Europe/Moscow', 'Asia/Tokyo']],
  ['en', 'Europe/Moscow', 'tokyo', ['Europe/Moscow', 'Asia/Tokyo']],
  ['en', 'Europe/Moscow', 'new york', ['America/New_York', 'Europe/Moscow']],
  ['en', 'Asia/Tokyo', '+3', ['Europe/Moscow', 'Asia/Tokyo']],
  ['en', 'Asia/Tokyo', '+03', ['Europe/Moscow', 'Asia/Tokyo']],
  ['en', 'Asia/Tokyo', 'utc+3', ['Europe/Moscow', 'Asia/Tokyo']],
  ['en', 'Asia/Tokyo', 'GMT+3', ['Europe/Moscow', 'Asia/Tokyo']],
  ['en', 'Europe/Moscow', '+5:30', ['Europe/Moscow', 'Asia/Kolkata']],
  ['en', 'Europe/Moscow', '+05:30', ['Europe/Moscow', 'Asia/Kolkata']],
  ['en', 'Europe/Moscow', 'gmt+5:30', ['Europe/Moscow', 'Asia/Kolkata']],
  ['en', 'Europe/Moscow', '-5', ['America/New_York', 'Europe/Moscow']],
] as const)(
  '[web-client/R2-S9] The search in %s with %s chosen: %s',
  async (lang, chosen, query, options) => {
    // given
    const { group, search, select } = await searchForm(lang)
    fireEvent.change(select, { target: { value: chosen } })

    // when
    type(search, query)

    // then
    expect(values(select)).toEqual(options)
    expect(select.value).toBe(chosen)
    const count = lang === 'en' ? '1\u00a0time zone' : '1\u00a0часовой пояс'
    expect(within(group).getByRole('status').textContent).toBe(count)
    const shown = within(group).getByText(
      (_, element) => element?.textContent === count,
      { selector: 'p' },
    )
    expect(shown.className).toContain(fieldStyles.hint)
    expect(precedes(search, shown)).toBe(true)
    expect(precedes(shown, select)).toBe(true)
    expect(described(search)).toEqual([count])

    // when, then: the line goes with an empty input or one of spaces only
    for (const value of ['', '   ']) {
      type(search, query)
      type(search, value)
      expect(
        within(group).queryByText(/time zone|часов/, { selector: 'p' }),
      ).toBeNull()
      expect(described(search)).toEqual([])
    }
  },
)

test('[web-client/R2-S9] The count is announced by a region that joins on the first focus', async () => {
  // given
  const { search, select } = await searchForm()
  const before = screen.queryAllByRole('status')
  expect(values(select)).toEqual(ALL)

  // when
  fireEvent.focus(search)

  // then the region is there, empty, before its text changes
  const added = screen
    .getAllByRole('status')
    .filter((region) => !before.includes(region))
  expect(added).toHaveLength(1)
  const region = added[0]
  expect(region.textContent).toBe('')

  // when, then: the chosen zone is not counted
  fireEvent.change(search, { target: { value: 'utc' } })
  expect(region.textContent).toBe('6\u00a0time zones')
  fireEvent.change(search, { target: { value: 'asia' } })
  expect(region.textContent).toBe('2\u00a0time zones')
  expect(values(select)).toEqual([
    'Europe/Moscow',
    'Asia/Kolkata',
    'Asia/Tokyo',
  ])

  // when, then: spaces only count as empty, as does an empty input
  for (const value of ['   ', '']) {
    fireEvent.change(search, { target: { value: 'asia' } })
    fireEvent.change(search, { target: { value } })
    expect(values(select)).toEqual(ALL)
    expect(region.textContent).toBe('')
  }
  fireEvent.blur(search)
  expect(region.isConnected).toBe(true)
})

test('[web-client/R2-S9] Russian counts take their plural forms', async () => {
  // given
  const { group, search } = await searchForm('ru')

  // when, then
  type(search, 'utc')
  const region = within(group).getByRole('status')
  expect(region.textContent).toBe('6\u00a0часовых поясов')
  type(search, 'asia')
  expect(region.textContent).toBe('2\u00a0часовых пояса')
})

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-client/R2-S10] A search with no match says so in %s',
  async (lang, text) => {
    // given
    const { group, search, select } = await searchForm(lang)

    // when
    type(search, 'zzzz')

    // then
    const message = text.timeZone.noMatches
    const shown = within(group).getByText(message, { selector: 'p' })
    expect(shown.className).toContain(fieldStyles.hint)
    expect(precedes(search, shown)).toBe(true)
    expect(precedes(shown, select)).toBe(true)
    expect(described(search)).toEqual([message])
    expect(values(select)).toEqual(['Europe/Moscow'])
    expect(select.value).toBe('Europe/Moscow')
    expect(within(group).getByRole('status').textContent).toBe(message)
  },
)

// Fills the other required fields of a form.
async function fill(form: FormName) {
  const text = {
    createTeacher: en.adminTeachers.create,
    addStudent: en.students.create,
    addStudents: en.students.create,
    join: en.join,
    profile: en.profile,
  }[form]
  const set = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  if (form === 'addStudents') {
    set(en.students.bulk.lines, 'Zoe zoe@example.com')
  } else {
    set(text.name, 'Zoe')
  }
  if (form === 'profile') {
    return
  }
  if (form !== 'addStudents') {
    set((text as typeof en.join).email, 'zoe@example.com')
  }
  const language = screen.getByLabelText<HTMLSelectElement>(
    (text as typeof en.join).nativeLanguage,
  )
  // the language list has arrived once an option beyond the placeholder exists
  await waitFor(() => expect(language.options.length).toBeGreaterThan(1))
  set((text as typeof en.join).nativeLanguage, 'en')
  if (form === 'join') {
    set(en.join.password, 'student-pass-1')
    set(en.join.confirm, 'student-pass-1')
  }
}

test.each(FORMS)(
  '[web-client/R2-S12] %s sends the IANA id of the zone found by search',
  async (form) => {
    // given
    zoneList(LISTED)
    const group = await openForm(form)
    await fill(form)
    const { search, select } = parts(group)

    // when
    type(search, 'tokyo')
    fireEvent.change(select, { target: { value: 'Asia/Tokyo' } })
    fireEvent.submit(group.closest('form')!)

    // then
    const sent = () =>
      fetchMock.mock.calls
        .map((call) => (call[1] as RequestInit | undefined) ?? {})
        .filter((init) => init.body && String(init.body).includes('timeZone'))
    await waitFor(() => expect(sent()).toHaveLength(1))
    expect(JSON.parse(String(sent()[0].body)).timeZone).toBe('Asia/Tokyo')
  },
)

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-client/R2-S13] A zone without a name shows its offset once in %s',
  async (lang, text) => {
    // given
    zoneList(LISTED)
    await setUiLanguage(lang)

    // when
    const group = await openForm('profile', { zone: 'Etc/GMT+3', text })

    // then
    const { select } = parts(group, text)
    expect(select.selectedOptions[0].textContent).toBe('UTC-03:00, Etc/GMT+3')
    expect(described(select)).toEqual(['UTC-03:00, Etc/GMT+3'])
    expect(optionText(select, 'UTC')).toBe('UTC+00:00, UTC')
  },
)

test('[web-client/R2-S14] A zone the browser does not know shows its id and is saved as it is', async () => {
  // given
  zoneList(LISTED)
  const group = await openForm('profile', { zone: 'Mars/Olympus' })

  // then
  const { select } = parts(group)
  expect(select.selectedOptions[0].textContent).toBe('Mars/Olympus')
  expect(described(select)).toEqual(['Mars/Olympus'])
  expect(values(select).at(-1)).toBe('Mars/Olympus')

  // when
  fireEvent.click(screen.getByRole('button', { name: en.profile.save }))

  // then
  await screen.findByText(en.profile.saved)
  const patch = fetchMock.mock.calls.find(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PATCH',
  )!
  expect(JSON.parse(String((patch[1] as RequestInit).body)).timeZone).toBe(
    'Mars/Olympus',
  )
})

test.each(['profile', 'join'] as const)(
  '[web-client/R2-S15] A UI language switch on %s keeps the choice and the query',
  async (form) => {
    // given
    zoneList(ORDERED)
    browserZone('Europe/Moscow')
    const group = await openForm(form)
    const { search, select } = parts(group)
    fireEvent.change(select, { target: { value: 'Asia/Tokyo' } })
    type(search, 'tokyo')

    // when
    await act(() => setUiLanguage('ru'))

    // then
    expect(select.value).toBe('Asia/Tokyo')
    expect(search.value).toBe('tokyo')
    expect(optionText(select, 'Asia/Tokyo')).toBe(
      expected('Asia/Tokyo', 'ru', new Date()),
    )
    expect(described(select)).toEqual(['UTC+09:00, Asia/Tokyo'])
    fireEvent.change(search, { target: { value: '' } })
    expect(values(select)).toEqual([
      'Etc/GMT+10',
      'Etc/GMT+3',
      'UTC',
      'Africa/Nairobi',
      'Europe/Minsk',
      'Europe/Moscow',
      'Asia/Riyadh',
      'Asia/Tokyo',
    ])
  },
)

test('[web-client/R2-S16] The search is disabled while the profile saves', async () => {
  // given
  zoneList(LISTED)
  let release: () => void = () => undefined
  const save = new Promise<void>((resolve) => {
    release = resolve
  })
  const group = await openForm('profile', { save })
  const { search, select } = parts(group)
  expect(search.disabled).toBe(false)

  // when
  fireEvent.click(screen.getByRole('button', { name: en.profile.save }))

  // then
  await waitFor(() => expect(search.disabled).toBe(true))
  expect(select.disabled).toBe(true)
  release()
  await waitFor(() => expect(search.disabled).toBe(false))
})

// The zone list of web-client/R2-S19 and R2-S20: "CET" has two matches, "tokyo" one.
const KEYED = ['Europe/Paris', 'Africa/Tunis', 'Europe/Moscow', 'Asia/Tokyo']

const selected = {
  en: 'Selected: Japan Standard Time (UTC+09:00), Asia/Tokyo',
  ru: 'Выбран часовой пояс: Япония, стандартное время (UTC+09:00), Asia/Tokyo',
}

// Real focus, so that `document.activeElement` and the blur of the search are those of a page.
function searchFor(search: HTMLInputElement, value: string) {
  act(() => search.focus())
  fireEvent.change(search, { target: { value } })
}

const enterDown = (element: Element, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(element, { key: 'Enter', ...init })

const enterUp = (element: Element) => fireEvent.keyUp(element, { key: 'Enter' })

// Presses and releases Enter; false when the keydown's default was prevented.
function enter(element: Element, init: KeyboardEventInit = {}) {
  const down = enterDown(element, init)
  enterUp(element)
  return down
}

// The requests that would write something (the join page asks for its preview by POST).
const written = () =>
  fetchMock.mock.calls.filter(
    (call) =>
      !String(call[0]).includes('join-links/preview') &&
      ['POST', 'PATCH'].includes(
        (call[1] as RequestInit | undefined)?.method ?? '',
      ),
  )

// The values of the form's controls, without the time zone field's own two.
function otherValues(group: HTMLFieldSetElement) {
  return Array.from(group.closest('form')!.elements)
    .filter((element) => !group.contains(element))
    .map((element) => (element as HTMLInputElement).value)
}

// A filled form with a time zone list of R2-S19 and the browser in Moscow.
async function filledForm(form: FormName, zone = 'Europe/Moscow') {
  clock(JANUARY)
  zoneList(KEYED)
  browserZone('Europe/Moscow')
  const group = await openForm(form, { zone })
  await fill(form)
  return { group, ...parts(group) }
}

test.each([
  ['en', en, '2\u00a0time zones'],
  ['ru', ru, '2\u00a0часовых пояса'],
] as const)(
  '[web-client/R2-S17] "CET" in Add teacher counts the zones of the abbreviation in %s',
  async (lang, text, count) => {
    // given
    clock(JANUARY)
    zoneList(['Europe/Paris', 'Africa/Tunis', 'Europe/Moscow', 'Asia/Tokyo'])
    browserZone('Europe/Moscow')
    await setUiLanguage(lang)
    const group = await openForm('createTeacher', { text })
    const { search, select } = parts(group, text)

    // when
    type(search, 'CET')

    // then
    // the order of the two is R2-S8's, by name in the UI language
    expect(values(select).sort()).toEqual([
      'Africa/Tunis',
      'Europe/Moscow',
      'Europe/Paris',
    ])
    expect(within(group).getByRole('status').textContent).toBe(count)
  },
)

test('[web-client/R2-S9] After Enter has picked a zone the region reads it, until the next change', async () => {
  // given
  const { group, search, select } = await filledForm('join')
  searchFor(search, 'tokyo')
  const region = within(group).getByRole('status')

  // when
  enter(search)

  // then
  expect(region.textContent).toBe(selected.en)

  // when, then: a change of the search text brings back the count
  fireEvent.change(search, { target: { value: 'toky' } })
  expect(region.textContent).toBe('1\u00a0time zone')

  // when, then: a change of the chosen zone, and back, does not bring "Selected" again
  enter(search)
  expect(region.textContent).toBe(selected.en)
  fireEvent.change(select, { target: { value: 'Europe/Moscow' } })
  expect(region.textContent).toBe('1\u00a0time zone')
  fireEvent.change(select, { target: { value: 'Asia/Tokyo' } })
  expect(region.textContent).toBe('1\u00a0time zone')

  // when, then: an empty search empties the region
  enter(search)
  expect(region.textContent).toBe(selected.en)
  fireEvent.change(search, { target: { value: '' } })
  expect(region.textContent).toBe('')
})

test.each(FORMS)(
  '[web-client/R2-S11] Enter in the search of %s picks the only match and sends nothing',
  async (form) => {
    // given
    const { group, search, select } = await filledForm(form)
    searchFor(search, 'tokyo')
    const before = otherValues(group)

    // when
    const down = enterDown(search)

    // then nothing acts before the release, and the default is prevented
    expect(down).toBe(false)
    expect(select.value).toBe('Europe/Moscow')

    // when
    enterUp(search)

    // then
    expect(select.value).toBe('Asia/Tokyo')
    expect(group.isConnected).toBe(true)
    expect(otherValues(group)).toEqual(before)
    expect(written()).toEqual([])
  },
)

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-client/R2-S18] Enter picks the only match and announces it in %s',
  async (lang, text) => {
    // given
    clock(JANUARY)
    zoneList(KEYED)
    browserZone('Europe/Moscow')
    await setUiLanguage(lang)
    const group = await openForm('profile', { text })
    const { search, select } = parts(group, text)
    searchFor(search, 'tokyo')

    // when
    enter(search)

    // then
    const count = lang === 'en' ? '1\u00a0time zone' : '1\u00a0часовой пояс'
    expect(select.value).toBe('Asia/Tokyo')
    expect(document.activeElement).toBe(search)
    expect(search.value).toBe('tokyo')
    expect(
      within(group).getByText((_, element) => element?.textContent === count, {
        selector: 'p',
      }),
    ).toBeTruthy()
    expect(within(group).getByRole('status').textContent).toBe(selected[lang])
    expect(select.selectedOptions[0].textContent).toBe(
      expected('Asia/Tokyo', lang, JANUARY),
    )
  },
)

// Makes the backend refuse the time zone of the next write of a form.
function refuseTimeZone() {
  const answer = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) =>
    ['POST', 'PATCH'].includes(init.method!)
      ? new Response(
          JSON.stringify({
            status: 400,
            code: 'VALIDATION_FAILED',
            errors: [{ field: 'timeZone', code: 'INVALID_FORMAT' }],
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        )
      : answer(url, init),
  )
}

const SAVE = { join: en.join.submit, profile: en.profile.save }

test.each([
  ['join', 'Europe/Moscow'],
  ['profile', 'Europe/Moscow'],
  ['join', 'Asia/Tokyo'],
  ['profile', 'Asia/Tokyo'],
] as const)(
  '[web-client/R2-S18] Enter on %s with %s chosen clears the time zone error only when it picks',
  async (form, chosen) => {
    // given
    const { group, search, select } = await filledForm(form)
    fireEvent.change(select, { target: { value: chosen } })
    searchFor(search, 'tokyo')
    refuseTimeZone()
    fireEvent.click(screen.getByRole('button', { name: SAVE[form] }))
    await waitFor(() =>
      expect(select.getAttribute('aria-invalid')).toBe('true'),
    )
    await waitFor(() => expect(search.disabled).toBe(false))
    act(() => search.focus())

    // when
    enter(search)

    // then
    expect(select.value).toBe('Asia/Tokyo')
    expect(select.getAttribute('aria-invalid')).toBe(
      chosen === 'Asia/Tokyo' ? 'true' : null,
    )
    expect(within(group).getByRole('status').textContent).toBe(selected.en)
  },
)

test.each(['Europe/Moscow', 'Asia/Tokyo'])(
  '[web-client/R2-S18] Enter on /profile with %s chosen clears "Saved." only when it picks',
  async (chosen) => {
    // given
    const { group, search, select } = await filledForm('profile', chosen)
    searchFor(search, 'tokyo')
    fireEvent.click(screen.getByRole('button', { name: en.profile.save }))
    await screen.findByText(en.profile.saved)
    await waitFor(() => expect(search.disabled).toBe(false))
    act(() => search.focus())

    // when
    enter(search)

    // then
    expect(select.value).toBe('Asia/Tokyo')
    expect(screen.queryByText(en.profile.saved) !== null).toBe(
      chosen === 'Asia/Tokyo',
    )
    expect(within(group).getByRole('status').textContent).toBe(selected.en)
  },
)

test.each(FORMS)(
  '[web-client/R2-S19] Enter with several matches moves the focus of %s to the select',
  async (form) => {
    // given
    const showPicker = vi.fn()
    Object.defineProperty(HTMLSelectElement.prototype, 'showPicker', {
      configurable: true,
      value: showPicker,
    })
    const { group, search, select } = await filledForm(form)
    searchFor(search, 'CET')
    const clicked = vi.spyOn(select, 'click')

    // when
    enter(search)

    // then
    expect(document.activeElement).toBe(select)
    expect(select.value).toBe('Europe/Moscow')
    expect(search.value).toBe('CET')
    expect(within(group).getByRole('status').textContent).toBe(
      '2\u00a0time zones',
    )
    expect(showPicker).not.toHaveBeenCalled()
    expect(clicked).not.toHaveBeenCalled()
    expect(written()).toEqual([])

    // when, then: an Enter in the select does not submit: the shared select prevents its
    // keypress and leaves the other two events alone
    expect(enterDown(select)).toBe(true)
    expect(fireEvent.keyPress(select, { key: 'Enter', charCode: 13 })).toBe(
      false,
    )
    expect(enterUp(select)).toBe(true)
    Reflect.deleteProperty(HTMLSelectElement.prototype, 'showPicker')
  },
)

test.each(
  FORMS.flatMap((form) =>
    (
      [
        ['a text without a match', 'zzzz', {}],
        ['an empty input', '', {}],
        ['spaces only', '   ', {}],
        ['the end of a composition', 'tokyo', { isComposing: true }],
        ['the end of a composition by key code', 'tokyo', { keyCode: 229 }],
        ['a repeat without its first press', 'tokyo', { repeat: true }],
      ] as const
    ).map(([name, query, init]) => [form, name, query, init] as const),
  ),
)(
  '[web-client/R2-S20] Enter in %s does nothing for %s',
  async (form, _, query, init) => {
    // given
    const { group, search, select } = await filledForm(form)
    searchFor(search, query)
    const region = within(group).getByRole('status')
    const before = region.textContent

    // when
    const down = enter(search, init)

    // then
    expect(down).toBe(false)
    expect(select.value).toBe('Europe/Moscow')
    expect(document.activeElement).toBe(search)
    expect(region.textContent).toBe(before)
    expect(written()).toEqual([])
  },
)

test.each(FORMS)(
  '[web-client/R2-S20] An Enter released after the focus has left the search of %s does nothing',
  async (form) => {
    // given
    const { group, search, select } = await filledForm(form)
    searchFor(search, 'tokyo')
    const region = within(group).getByRole('status')

    // when
    enterDown(search)
    act(() => select.focus())
    enterUp(select)
    act(() => search.focus())
    enterUp(search)

    // then
    expect(select.value).toBe('Europe/Moscow')
    expect(region.textContent).toBe('1\u00a0time zone')
    expect(written()).toEqual([])
  },
)

test.each(FORMS)(
  '[web-client/R2-S20] A composing Enter in %s acts on nothing, also after a press whose release never came',
  async (form) => {
    // given
    const { group, search, select } = await filledForm(form)
    searchFor(search, 'zzzz')
    enterDown(search)
    fireEvent.change(search, { target: { value: 'tokyo' } })
    const region = within(group).getByRole('status')

    // when
    enter(search, { isComposing: true })

    // then
    expect(select.value).toBe('Europe/Moscow')
    expect(document.activeElement).toBe(search)
    expect(region.textContent).toBe('1\u00a0time zone')
    expect(written()).toEqual([])
  },
)

test.each(FORMS)(
  '[web-client/R2-S20] A release of Enter without its own press in %s does nothing',
  async (form) => {
    // given
    const { group, search, select } = await filledForm(form)
    searchFor(search, 'zzzz')
    enter(search)
    fireEvent.change(search, { target: { value: 'tokyo' } })
    const region = within(group).getByRole('status')

    // when
    enterUp(search)

    // then
    expect(select.value).toBe('Europe/Moscow')
    expect(document.activeElement).toBe(search)
    expect(region.textContent).toBe('1\u00a0time zone')
    expect(written()).toEqual([])
  },
)

test.each(
  FORMS.flatMap((form) =>
    (['tokyo', 'CET'] as const).map((query) => [form, query] as const),
  ),
)(
  '[web-client/R2-S20] A held Enter in %s with "%s" acts once, on release',
  async (form, query) => {
    // given
    const { group, search, select } = await filledForm(form)
    searchFor(search, query)
    const region = within(group).getByRole('status')
    const count = region.textContent

    // when the key repeats
    const downs = [
      enterDown(search),
      enterDown(search, { repeat: true }),
      enterDown(search, { repeat: true }),
    ]

    // then nothing has happened yet
    expect(downs).toEqual([false, false, false])
    expect(select.value).toBe('Europe/Moscow')
    expect(document.activeElement).toBe(search)
    expect(region.textContent).toBe(count)

    // when
    enterUp(search)

    // then
    if (query === 'tokyo') {
      expect(select.value).toBe('Asia/Tokyo')
      expect(document.activeElement).toBe(search)
      expect(region.textContent).toBe(selected.en)
    } else {
      expect(select.value).toBe('Europe/Moscow')
      expect(document.activeElement).toBe(select)
      expect(region.textContent).toBe(count)
    }
    expect(written()).toEqual([])
  },
)
