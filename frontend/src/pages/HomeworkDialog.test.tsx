import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { useEffect } from 'react'
import {
  MemoryRouter,
  useLocation,
  useNavigate,
  type NavigateFunction,
} from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { ApiError } from '../api/client'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { refusalReason } from './homeworkRefusal'

// The "Add to homework" dialog of the lesson page (web-homework R2 and R3). The POST and the
// PUT against the real backend and the busy dialog are in e2e/homeworkSelect.spec.ts, as are
// the phone width and the keyboard flow of R3.

type Route = () => Response | Promise<Response>

const fetchMock = vi.fn()

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'NOT_FOUND') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

// A request that answers when `release` is called.
function held(answer: Route) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: (async () => {
      await gate
      return answer()
    }) as Route,
    release: () => act(async () => release()),
  }
}

const lesson = 'teacher/courses/c1/lessons/l1'
const studentsPath = 'teacher/courses/c1/students'
const homeworkOf = (student: string) => `${studentsPath}/${student}/homework`
const STUDENTS = `GET ${studentsPath}`
const HOMEWORK = `GET ${homeworkOf('s1')}`
const putPath = (homework: string, item: string) =>
  `PUT ${homeworkOf('s1')}/${homework}/items/${item}`

const row = (id: string, title: string, position: number) => ({
  id,
  title,
  position,
  createdAt: '',
  updatedAt: '',
})
const item = (id: string, position: number) => ({
  id,
  type: 'gap-fill',
  title: null,
  payload: {},
  position,
  version: 0,
  createdAt: '',
  updatedAt: '',
})
const assigned = (id: string, name: string) => ({
  id,
  name,
  assignedAt: '2026-12-01T10:00:00Z',
})
const anna = assigned('s1', 'Anna Smith')
const boris = assigned('s2', 'Boris Ivanov')
const homework = (
  id: string,
  title: string | null,
  status = 'new',
  createdAt = '2026-12-03T10:00:00Z',
) => ({ id, title, dueDate: null, status, itemCount: 1, createdAt })
const week = homework('h1', 'Week 1')

let routes: Record<string, Route> = {}

function backend(extra: Record<string, Route> = {}) {
  routes = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Teacher',
        email: 'teacher@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'Russian B1',
        instructionLanguage: 'ru',
        targetLanguage: null,
      }),
    'GET teacher/courses/c1/lessons': () => json([row('l1', 'Greetings', 1)]),
    [`GET ${lesson}/parts`]: () => json([row('p1', 'Vocabulary', 1)]),
    [`GET ${lesson}/parts/p1/items`]: () =>
      json([item('i1', 1), item('i2', 2)]),
    [STUDENTS]: () => json([anna, boris]),
    [HOMEWORK]: () => json([week]),
    [`GET ${homeworkOf('s2')}`]: () => json([]),
    ...extra,
  }
}

const sent = () =>
  fetchMock.mock.calls.map(
    ([url, init]) =>
      `${(init as RequestInit | undefined)?.method ?? 'GET'} ${String(url).replace('/api/', '')}`,
  )
const times = (request: string) =>
  sent().filter((entry) => entry === request).length
const writes = () => sent().filter((entry) => !entry.startsWith('GET'))

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '')
    const handler = routes[`${init?.method ?? 'GET'} ${path}`]
    return handler ? handler() : problem(404)
  })
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await i18next.changeLanguage('en')
})

// The lesson page in select mode with every checkbox of the lesson ticked.
async function selectAll(copy = en) {
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
      <App />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('button', { name: copy.homeworkSelect.start }),
  )
  const boxes = await screen.findAllByRole('checkbox')
  boxes.forEach((box) => fireEvent.click(box))
}

function openDialog(copy = en) {
  const add = screen.getByRole('button', { name: copy.homeworkSelect.add })
  add.focus()
  fireEvent.click(add)
  return screen.getByRole('dialog', { name: copy.homeworkDialog.title })
}

const dialog = () => screen.getByRole<HTMLDialogElement>('dialog')
const inDialog = () => within(dialog())
const field = (label: string) =>
  inDialog().getByLabelText<HTMLInputElement>(label)
const student = () =>
  inDialog().getByRole<HTMLSelectElement>('combobox', {
    name: en.homeworkDialog.student,
  })
const which = () =>
  inDialog().getByRole<HTMLSelectElement>('combobox', {
    name: en.homeworkDialog.homework,
  })
const shown = (select: HTMLSelectElement) =>
  select.selectedOptions[0]?.textContent
const options = (select: HTMLSelectElement) =>
  Array.from(select.options, (option) => option.textContent)
const cancel = () =>
  inDialog().getByRole<HTMLButtonElement>('button', {
    name: en.homeworkDialog.cancel,
  })
const submit = () =>
  inDialog().getByRole<HTMLButtonElement>('button', {
    name: en.homeworkDialog.submit,
  })
const retry = () =>
  inDialog().getByRole<HTMLButtonElement>('button', { name: en.ui.tryAgain })
const queryRetry = () =>
  inDialog().queryByRole('button', { name: en.ui.tryAgain })
const title = () => field(en.homeworkDialog.titleLabel)
const instruction = () => field(en.homeworkDialog.instructionLabel)
const due = () => field(en.homeworkDialog.dueLabel)

const type = (control: HTMLElement, value: string) =>
  fireEvent.change(control, { target: { value } })

async function chooseStudent(id = 's1') {
  await waitFor(() => expect(student().options.length).toBeGreaterThan(1))
  type(student(), id)
}

// Anna chosen and "Week 1" offered.
async function chooseWeek() {
  await chooseStudent()
  await waitFor(() => expect(options(which())).toContain('Week 1'))
  type(which(), 'h1')
}

test('[web-homework/R2-S1] The dialog opens on the student field', async () => {
  // given select mode with two items ticked in a course in Russian
  backend()
  await selectAll()

  // when the teacher presses "Add to homework"
  openDialog()

  // then "Student" lists the course's students behind its empty first option
  await waitForFocus(student)
  expect(options(student())).toEqual([
    'Choose a student…',
    'Anna Smith',
    'Boris Ivanov',
  ])
  expect(student().value).toBe('')
  expect(times(STUDENTS)).toBe(1)
  // and "Homework" has "New homework", with the three optional fields
  expect(shown(which())).toBe('New homework')
  expect(title().value).toBe('')
  expect(instruction().tagName).toBe('TEXTAREA')
  expect(due().type).toBe('date')
  expect(title().lang).toBe('ru')
  expect(instruction().lang).toBe('ru')
  // and "Cancel" stands before "Add to homework"
  expect(
    cancel().compareDocumentPosition(submit()) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test('[web-homework/R2-S2] "Homework" offers a new one and the student\'s new homework', async () => {
  for (const [copy, language, untitled] of [
    [en, 'en', 'Homework of December 3, 2026'],
    [ru, 'ru', 'Задание от 3 декабря 2026 г.'],
  ] as const) {
    // given Anna's homework of every status
    await i18next.changeLanguage(language)
    backend({
      [HOMEWORK]: () =>
        json([
          week,
          homework('h2', null),
          homework('h3', 'Sent', 'on review'),
          homework('h4', 'Back', 'returned'),
          homework('h5', 'Done', 'completed'),
        ]),
    })
    await selectAll(copy)
    openDialog(copy)
    const students = () =>
      inDialog().getByRole<HTMLSelectElement>('combobox', {
        name: copy.homeworkDialog.student,
      })
    const select = () =>
      inDialog().getByRole<HTMLSelectElement>('combobox', {
        name: copy.homeworkDialog.homework,
      })
    await waitFor(() => expect(students().options).toHaveLength(3))

    // when the teacher chooses Anna
    type(students(), 's1')

    // then the new ones are offered, and no others
    await waitFor(() => expect(select().options.length).toBeGreaterThan(1))
    expect(options(select())).toEqual([
      copy.homeworkDialog.new,
      'Week 1',
      untitled,
    ])
    expect(select().options[1].lang).toBe('ru')
    expect(select().options[2].lang).toBe('')

    // when "Week 1" is chosen
    type(select(), 'h1')

    // then the fields of a new homework are gone
    for (const label of [
      copy.homeworkDialog.titleLabel,
      copy.homeworkDialog.instructionLabel,
      copy.homeworkDialog.dueLabel,
    ]) {
      expect(inDialog().queryByLabelText(label)).toBeNull()
    }

    // when Boris is chosen
    type(students(), 's2')

    // then his list is read and "New homework" is back, with the fields
    expect(select().value).toBe('new')
    expect(times(`GET ${homeworkOf('s2')}`)).toBe(1)
    await waitFor(() => expect(select().options).toHaveLength(1))
    expect(
      inDialog().getByLabelText(copy.homeworkDialog.titleLabel),
    ).toBeTruthy()
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-homework/R2-S5] Success closes the dialog and the mode', async () => {
  for (const run of ['new', 'existing', 'list alert'] as const) {
    // given Anna chosen and two items ticked; in the third run under the list alert
    let reads = 0
    backend({
      [`POST ${homeworkOf('s1')}`]: () => json({}, 201),
      [putPath('h1', 'i1')]: () => json({}),
      [putPath('h1', 'i2')]: () => json({}),
      ...(run === 'list alert'
        ? {
            [`GET ${lesson}/parts`]: () =>
              ++reads === 1
                ? json([row('p1', 'Vocabulary', 1), row('p2', 'Quiz', 2)])
                : problem(500, 'INTERNAL_ERROR'),
            [`GET ${lesson}/parts/p2/items`]: () => json([]),
            [`PATCH ${lesson}/parts/p2/position`]: () =>
              json(row('p2', 'Quiz', 1)),
          }
        : {}),
    })
    if (run === 'list alert') {
      render(
        <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
          <App />
        </MemoryRouter>,
      )
      fireEvent.click(await screen.findByRole('button', { name: 'Up: Quiz' }))
      await screen.findByRole('button', { name: en.ui.tryAgain })
      fireEvent.click(screen.getByRole('button', { name: 'Select' }))
      const boxes = await screen.findAllByRole('checkbox')
      boxes.forEach((box) => fireEvent.click(box))
    } else {
      await selectAll()
    }
    openDialog()
    if (run === 'existing') await chooseWeek()
    else await chooseStudent()

    // when every request succeeds
    fireEvent.click(submit())

    // then the dialog and the mode are gone, focus is on "Select", the message has no link
    const message = await screen.findByText(
      'Added to homework. Student: Anna Smith. Items: 2.',
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Cancel selection' }),
    ).toBeNull()
    await waitForFocus(screen.getByRole('button', { name: 'Select' }))
    expect(message.closest('[role="status"]')).not.toBeNull()
    expect(message.closest('[role="status"]')!.querySelector('a')).toBeNull()
    if (run === 'list alert') {
      expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
    }
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-homework/R2-S6] What was typed stays while the mode is on', async () => {
  // given Anna, a title, instruction and date typed, then "Week 1" chosen
  let offered = [week]
  let students = [anna, boris]
  backend({
    [HOMEWORK]: () => json(offered),
    [STUDENTS]: () => json(students),
    [`POST ${homeworkOf('s2')}`]: () => json({}, 201),
  })
  await selectAll()
  openDialog()
  await chooseStudent()
  type(title(), 'Неделя 1')
  type(instruction(), 'Do both')
  type(due(), '2026-12-30')
  await waitFor(() => expect(options(which())).toContain('Week 1'))
  type(which(), 'h1')

  for (const close of ['cancel', 'escape'] as const) {
    // when the teacher closes the dialog and opens it again
    if (close === 'cancel') fireEvent.click(cancel())
    else fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('dialog')).toBeNull()
    const reads = [times(STUDENTS), times(HOMEWORK)]
    openDialog()

    // then the choice is as left, at once, and both lists are read again
    expect(shown(student())).toBe('Anna Smith')
    expect(shown(which())).toBe('Week 1')
    await waitForFocus(student)
    await waitFor(() =>
      expect([times(STUDENTS), times(HOMEWORK)]).toEqual([
        reads[0] + 1,
        reads[1] + 1,
      ]),
    )
    type(which(), 'new')
    expect(title().value).toBe('Неделя 1')
    expect(instruction().value).toBe('Do both')
    expect(due().value).toBe('2026-12-30')
    type(which(), 'h1')
  }

  // when the new homework list no longer offers "Week 1"
  fireEvent.click(cancel())
  offered = []
  openDialog()
  // then "New homework" is chosen
  await waitFor(() => expect(shown(which())).toBe('New homework'))
  expect(shown(student())).toBe('Anna Smith')

  // when the new student list no longer holds Anna
  fireEvent.click(cancel())
  students = [boris]
  openDialog()
  // then no student is chosen, "New homework", and the typed values are kept
  await waitFor(() => expect(student().value).toBe(''))
  expect(shown(student())).toBe('Choose a student…')
  expect(shown(which())).toBe('New homework')
  expect(title().value).toBe('Неделя 1')
  expect(instruction().value).toBe('Do both')
  expect(due().value).toBe('2026-12-30')

  const empty = async () => {
    await waitFor(() => expect(student().options.length).toBeGreaterThan(1))
    expect(student().value).toBe('')
    expect(shown(which())).toBe('New homework')
    expect([title().value, instruction().value, due().value]).toEqual([
      '',
      '',
      '',
    ])
  }

  // when the items are added and the dialog is opened anew
  type(student(), 's2')
  fireEvent.click(submit())
  await screen.findByText(/^Added to homework\./)
  fireEvent.click(screen.getByRole('button', { name: 'Select' }))
  for (const box of await screen.findAllByRole('checkbox')) fireEvent.click(box)
  openDialog()
  // then nothing is kept
  await empty()

  // nor after "Cancel selection" and a new "Select"
  type(student(), 's2')
  type(title(), 'x')
  fireEvent.click(cancel())
  fireEvent.click(screen.getByRole('button', { name: 'Cancel selection' }))
  fireEvent.click(screen.getByRole('button', { name: 'Select' }))
  for (const box of await screen.findAllByRole('checkbox')) fireEvent.click(box)
  openDialog()
  await empty()
})

test('[web-homework/R2-S8] The student list is loading, empty or failed', async () => {
  // given no student kept and the students request held
  for (const moved of [false, true]) {
    const gate = held(() => json([anna]))
    backend({ [STUDENTS]: gate.route })
    await selectAll()

    // when the dialog opens
    openDialog()

    // then "Loading…", submit cannot be used and focus is on "Cancel"
    expect(inDialog().getByText(en.ui.loading)).toBeTruthy()
    expect(submit().disabled).toBe(true)
    expect(document.activeElement).toBe(cancel())
    if (moved) title().focus()
    await gate.release()
    // and the ready list takes the focus, unless the teacher moved it
    await waitFor(() => expect(submit().disabled).toBe(false))
    await waitForFocus(() => (moved ? title() : student()))
    cleanup()
  }

  // and with no students the text, the link to the course and focus on "Cancel"
  backend({ [STUDENTS]: () => json([]) })
  await selectAll()
  openDialog()
  expect(
    await inDialog().findByText('No students are assigned to this course yet.'),
  ).toBeTruthy()
  expect(
    inDialog()
      .getByRole('link', { name: 'Go to the course' })
      .getAttribute('href'),
  ).toBe('/teacher/courses/c1')
  expect(document.activeElement).toBe(cancel())
  expect(inDialog().queryByRole('combobox')).toBeNull()
  cleanup()

  // and after a failure the alert with "Try again", focus on "Cancel"
  let answer: Route = () => problem(500, 'INTERNAL_ERROR')
  backend({ [STUDENTS]: () => answer() })
  await selectAll()
  openDialog()
  const alert = await inDialog().findByRole('alert')
  expect(alert.textContent).toBe('The students could not be loaded.')
  expect(
    inDialog().queryByRole('button', { name: en.homeworkDialog.submit }),
  ).toBeNull()
  expect(document.activeElement).toBe(cancel())

  // when "Try again" reads them again
  const gate = held(() => json([anna]))
  answer = gate.route
  retry().focus()
  fireEvent.click(retry())

  // then focus is on "Cancel" while they load, then on "Student"
  expect(document.activeElement).toBe(cancel())
  expect(inDialog().getByText(en.ui.loading)).toBeTruthy()
  await gate.release()
  await waitForFocus(student)
})

test('[web-homework/R2-S9] The homework list is loading, failed or gone', async () => {
  // given Anna's homework request held
  const gate = held(() => json([week]))
  backend({ [HOMEWORK]: gate.route })
  await selectAll()
  openDialog()

  // when the teacher chooses Anna
  await chooseStudent()

  // then "New homework" stays usable with its fields, "Loading…" under it
  const usable = () => {
    expect(shown(which())).toBe('New homework')
    expect(which().disabled).toBe(false)
    expect(title().disabled).toBe(false)
    expect(submit().disabled).toBe(false)
  }
  usable()
  const hint = document.getElementById(
    which().getAttribute('aria-describedby')!,
  )!
  expect(hint.textContent).toBe(en.ui.loading)
  await gate.release()
  expect(which().getAttribute('aria-describedby')).toBeNull()
  cleanup()

  // and after a failure the alert with "Try again"
  let answer: Route = () => problem(500, 'INTERNAL_ERROR')
  backend({ [HOMEWORK]: () => answer() })
  await selectAll()
  openDialog()
  await chooseStudent()
  expect((await inDialog().findByRole('alert')).textContent).toBe(
    'The homework list could not be loaded.',
  )
  usable()
  answer = () => json([week])
  retry().focus()
  fireEvent.click(retry())
  // which reads the list again, focus on "Homework"
  expect(document.activeElement).toBe(which())
  await waitFor(() => expect(options(which())).toContain('Week 1'))
  expect(inDialog().queryByRole('alert')).toBeNull()
  cleanup()

  // and after a 404 the students are read again, without Anna
  let students = [anna, boris]
  backend({
    [STUDENTS]: () => json(students),
    [HOMEWORK]: () => {
      students = [boris]
      return problem(404)
    },
  })
  await selectAll()
  openDialog()
  await chooseStudent()
  await waitFor(() =>
    expect(options(student())).toEqual(['Choose a student…', 'Boris Ivanov']),
  )
  expect(shown(student())).toBe('Choose a student…')
  expect(shown(which())).toBe('New homework')
  expect(queryRetry()).toBeNull()
  expect(inDialog().queryByRole('alert')).toBeNull()
})

test('[web-homework/R2-S10] Submitting without a student', async () => {
  // given no student chosen
  backend()
  await selectAll()
  openDialog()
  await waitForFocus(student)
  title().focus()

  // when the teacher presses "Add to homework"
  submit().focus()
  fireEvent.click(submit())

  // then the error stands under "Student", focus is on it and nothing is sent
  const error = inDialog().getByText('Choose a student.')
  expect(student().getAttribute('aria-describedby')).toBe(
    error.closest('[id]')!.id,
  )
  expect(student().getAttribute('aria-invalid')).toBe('true')
  await waitForFocus(student)
  expect(writes()).toEqual([])
})

test('[web-homework/R2-S11] A date that is not complete is not sent', async () => {
  for (const run of ['half typed', 'five digits'] as const) {
    // given Anna and "New homework"
    backend()
    await selectAll()
    openDialog()
    await chooseStudent()
    if (run === 'half typed') {
      // jsdom has no partial date input: the browser reports it in the validity
      Object.defineProperty(due(), 'validity', { value: { badInput: true } })
    } else {
      type(due(), '12345-01-01')
      expect(due().value).toBe('12345-01-01')
    }

    // when the teacher presses "Add to homework"
    submit().focus()
    fireEvent.click(submit())

    // then the error stands under the date, focus is on it and nothing is sent
    const error = inDialog().getByText(
      'Enter the full date or clear the field.',
    )
    expect(due().getAttribute('aria-describedby')).toBe(
      error.closest('[id]')!.id,
    )
    await waitForFocus(due)
    expect(writes()).toEqual([])
    cleanup()
  }
})

test('[web-homework/R2-S11] The date error goes when a half typed date is cleared', async () => {
  for (const leave of ['keyUp', 'blur'] as const) {
    // given a half typed date refused on submit
    backend()
    await selectAll()
    openDialog()
    await chooseStudent()
    const input = due()
    let badInput = true
    Object.defineProperty(input, 'validity', {
      get: () => ({ badInput }),
    })
    press()
    await waitForFocus(due)
    // a key that leaves it half typed keeps the message
    fireEvent[leave](input)
    expect(input.getAttribute('aria-invalid')).toBe('true')

    // when the teacher clears it: the value was "" and still is, so no change comes
    badInput = false
    fireEvent[leave](input)

    // then the message is gone
    expect(input.getAttribute('aria-invalid')).toBeNull()
    expect(
      inDialog().queryByText('Enter the full date or clear the field.'),
    ).toBeNull()
    cleanup()
  }
})

test('[web-homework/R2-S11] The date error goes when an existing homework hides the date', async () => {
  // given a half typed date refused on submit
  backend()
  await selectAll()
  openDialog()
  await chooseStudent()
  await waitFor(() => expect(options(which())).toContain('Week 1'))
  Object.defineProperty(due(), 'validity', { value: { badInput: true } })
  press()
  await waitForFocus(due)

  // when the teacher chooses an existing homework and then a new one again
  type(which(), 'h1')
  type(which(), which().options[0].value)

  // then the blank date field has no message
  expect(shown(which())).toBe('New homework')
  expect(due().getAttribute('aria-invalid')).toBeNull()
  expect(
    inDialog().queryByText('Enter the full date or clear the field.'),
  ).toBeNull()
})

test('[web-homework/R2-S12] Options with the same label are told apart', async () => {
  // given two students "Anna Smith" and homework with repeated labels
  backend({
    [STUDENTS]: () =>
      json([
        anna,
        assigned('s3', 'Anna Smith'),
        assigned('s2', 'Boris Ivanov'),
      ]),
    'GET teacher/students?page=0&size=100': () =>
      json({
        items: [
          ['s1', 'Anna Smith', 'anna@example.com'],
          ['s2', 'Boris Ivanov', 'boris@example.com'],
          ['s3', 'Anna Smith', 'annie@example.com'],
        ].map(([id, name, email]) => ({ id, name, email, timeZone: 'UTC' })),
        total: 3,
      }),
    [HOMEWORK]: () =>
      json([
        homework('h1', null, 'new', '2026-12-03T09:00:00Z'),
        homework('h2', null, 'new', '2026-12-03T15:30:00Z'),
        homework('h3', 'Week 1', 'new', '2026-12-04T09:00:00Z'),
        homework('h4', 'Week 1', 'new', '2026-12-05T09:00:00Z'),
        homework('h5', 'Week 2'),
        // two of one minute
        homework('h6', 'Week 3', 'new', '2026-12-06T09:00:05Z'),
        homework('h7', 'Week 3', 'new', '2026-12-06T09:00:40Z'),
      ]),
  })
  await selectAll()

  // when the teacher opens the dialog and chooses the student
  openDialog()
  await chooseStudent()

  // then the two Annas carry their emails, Boris none
  expect(options(student())).toEqual([
    'Choose a student…',
    'Anna Smith (anna@example.com)',
    'Anna Smith (annie@example.com)',
    'Boris Ivanov',
  ])
  // and each repeated homework label adds its date and time, the other nothing
  await waitFor(() => expect(which().options).toHaveLength(8))
  // the time is the browser's zone, which the tests fix
  const stamp = (at: string, timeStyle: 'short' | 'medium' = 'short') => {
    const date = new Date(at)
    const day = new Intl.DateTimeFormat('en', { dateStyle: 'long' })
    const time = new Intl.DateTimeFormat('en', { timeStyle })
    return `(${day.format(date)}, ${time.format(date)})`
  }
  expect(options(which())).toEqual([
    'New homework',
    `Homework of December 3, 2026 ${stamp('2026-12-03T09:00:00Z')}`,
    `Homework of December 3, 2026 ${stamp('2026-12-03T15:30:00Z')}`,
    `Week 1 ${stamp('2026-12-04T09:00:00Z')}`,
    `Week 1 ${stamp('2026-12-05T09:00:00Z')}`,
    'Week 2',
    // where the minutes read the same, the seconds tell them apart
    `Week 3 ${stamp('2026-12-06T09:00:05Z', 'medium')}`,
    `Week 3 ${stamp('2026-12-06T09:00:40Z', 'medium')}`,
  ])
  expect(new Set(options(which())).size).toBe(8)
})

test('[web-homework/R2-S13] Submit sends what the form shows while the lists are read again', async () => {
  for (const run of ['held', 'failed'] as const) {
    // given the dialog reopened with Anna and "Week 1" kept
    let students: Route = () => json([anna])
    let list: Route = () => json([week])
    const put = held(() => problem(409, 'ITEM_IN_HOMEWORK'))
    backend({
      [STUDENTS]: () => students(),
      [HOMEWORK]: () => list(),
      [putPath('h1', 'i1')]: put.route,
    })
    await selectAll()
    openDialog()
    await chooseWeek()
    fireEvent.click(cancel())
    const heldStudents = held(() => json([anna]))
    const heldList = held(() => json([]))
    const fail: Route = () => problem(500, 'INTERNAL_ERROR')
    students = run === 'held' ? heldStudents.route : fail
    list = run === 'held' ? heldList.route : fail
    openDialog()
    if (run === 'failed') {
      await waitFor(() =>
        expect(inDialog().getAllByRole('alert')).toHaveLength(2),
      )
    }
    expect(shown(student())).toBe('Anna Smith')
    expect(shown(which())).toBe('Week 1')

    // when the teacher presses "Add to homework"
    fireEvent.click(submit())

    // then the PUT goes to her "Week 1"
    await waitFor(() => expect(writes()).toEqual([putPath('h1', 'i1')]))
    if (run === 'held') {
      // and the lists that answer meanwhile wait for the submit to end
      await heldStudents.release()
      await heldList.release()
      expect(shown(which())).toBe('Week 1')
      await put.release()
      await waitFor(() => expect(shown(which())).toBe('New homework'))
      expect(shown(student())).toBe('Anna Smith')
    } else {
      await put.release()
      await waitFor(() => expect(submit().disabled).toBe(false))
      // and the form stays, the alert with its own "Try again" under "Student"
      expect(shown(student())).toBe('Anna Smith')
      expect(shown(which())).toBe('Week 1')
      const alert = inDialog().getByText('The students could not be loaded.')
      expect(
        student().compareDocumentPosition(alert) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(
        alert.compareDocumentPosition(which()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      const [again] = inDialog().getAllByRole('button', {
        name: en.ui.tryAgain,
      })
      const reads = times(STUDENTS)
      students = () => json([anna])
      again.focus()
      fireEvent.click(again)
      expect(document.activeElement).toBe(student())
      await waitFor(() =>
        expect(
          inDialog().queryByText('The students could not be loaded.'),
        ).toBeNull(),
      )
      expect(times(STUDENTS)).toBe(reads + 1)
      expect(document.activeElement).toBe(student())
    }
    cleanup()
    fetchMock.mockClear()
  }
})

test('nothing is sent once every ticked item is gone from the list', async () => {
  // a part move whose list reload failed, so "Try again" can take a ticked part away
  let reads = 0
  backend({
    [`GET ${lesson}/parts`]: () => {
      reads += 1
      if (reads === 1) {
        return json([row('p2', 'Quiz', 1), row('p1', 'Vocabulary', 2)])
      }
      return reads === 2
        ? problem(500, 'INTERNAL_ERROR')
        : json([row('p2', 'Quiz', 1)])
    },
    [`GET ${lesson}/parts/p2/items`]: () => json([]),
    [`PATCH ${lesson}/parts/p1/position`]: () =>
      json(row('p1', 'Vocabulary', 1)),
  })
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
      <App />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Up: Vocabulary' }))
  const again = await screen.findByRole('button', { name: en.ui.tryAgain })
  fireEvent.click(screen.getByRole('button', { name: 'Select' }))
  const boxes = await screen.findAllByRole('checkbox')
  boxes.forEach((box) => fireEvent.click(box))
  openDialog()
  await chooseStudent()

  // the list changes under the open dialog (jsdom keeps the page behind it pressable)
  fireEvent.click(again)
  await waitFor(() => expect(screen.queryAllByRole('checkbox')).toHaveLength(0))
  fireEvent.click(submit())

  expect(inDialog().getByRole('alert').textContent).toBe(
    'Choose at least one item.',
  )
  expect(writes()).toEqual([`PATCH ${lesson}/parts/p1/position`])
})

// Refusals, no answer and the re-reads (web-homework R3).

const POST = `POST ${homeworkOf('s1')}`
const WEEK_PUT = (item: string) => putPath('h1', item)
const ITEMS = `GET ${lesson}/parts/p1/items`
const CSRF_TEXT = en.errors.CSRF_INVALID
const GONE =
  'The student, the homework or an item is no longer available. Check your choice.'

const gapFill = (id: string, text: string, position: number) => ({
  ...item(id, position),
  payload: {
    segments: [
      { type: 'text', text },
      { type: 'gap', answers: ['cat'] },
    ],
  },
})
const three = [
  gapFill('i1', 'First ', 1),
  gapFill('i2', 'Second ', 2),
  gapFill('i3', 'Third ', 3),
]
const two = three.slice(0, 2)

// A refusal of the homework endpoints, naming the item it is about when the backend does.
function refuse(status: number, code: string, field?: string): Route {
  return () =>
    new Response(
      JSON.stringify({
        status,
        code,
        ...(field ? { errors: [{ field, code }] } : {}),
      }),
      { status, headers: { 'Content-Type': 'application/problem+json' } },
    )
}
const offline: Route = () => {
  throw new TypeError('offline')
}

// The router as the test reads and drives it.
const router: { navigate?: NavigateFunction; path: string } = { path: '' }
function Probe() {
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => {
    router.navigate = navigate
    router.path = `${location.pathname}${location.search}`
  })
  return null
}

const lessonUrl = '/teacher/courses/c1/lessons/l1'

// The lesson page in select mode, every checkbox ticked; the history entries let a test
// press the browser's Back or Forward.
async function selectWithHistory(entries = [lessonUrl], index = 0) {
  render(
    <MemoryRouter initialEntries={entries} initialIndex={index}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.homeworkSelect.start }),
  )
  const boxes = await screen.findAllByRole<HTMLInputElement>('checkbox')
  boxes.forEach((box) => fireEvent.click(box))
  // The row names, "{type}, {text}", as the alerts give them.
  return boxes.map((box) => box.getAttribute('aria-label')!)
}

async function ready(homeworkId: 'new' | 'h1') {
  openDialog()
  if (homeworkId === 'h1') await chooseWeek()
  else {
    await chooseStudent()
    await waitFor(() => expect(options(which())).toContain('Week 1'))
  }
}

function press() {
  submit().focus()
  fireEvent.click(submit())
}

const flat = (element: Element) =>
  element.textContent!.replace(/\s+/g, ' ').trim()
const alerts = () => inDialog().queryAllByRole('alert').map(flat)
const refusal = async () => flat(await inDialog().findByRole('alert'))
const pageCount = (value: number) =>
  Array.from(document.querySelectorAll('main p')).some(
    (line) => line.textContent === `Selected: ${value}`,
  )

test('[web-homework/R3-S1] A refused item of a new homework is named', async () => {
  for (const [code, reason] of [
    ['ITEM_NOT_ANSWERABLE', 'There is nothing to answer in this item.'],
    [
      'ITEM_IN_HOMEWORK',
      'The item is already in another homework of this student that is not completed.',
    ],
  ]) {
    // given a new homework with a title typed, the POST refusing the second item
    backend({
      [ITEMS]: () => json(two),
      [POST]: refuse(409, code, 'itemIds[1]'),
    })
    const names = await selectWithHistory()
    await ready('new')
    type(title(), 'Week 2')

    // when the teacher presses "Add to homework"
    press()

    // then the alert names it, and everything is as it was
    expect(await refusal()).toBe(
      `“${names[1]}” cannot be added, so no homework was created. ${reason}`,
    )
    expect(names[1]).toContain('Second')
    await waitForFocus(submit)
    expect(student().value).toBe('s1')
    expect(shown(which())).toBe('New homework')
    expect(title().value).toBe('Week 2')
    expect(pageCount(2)).toBe(true)
    cleanup()
    fetchMock.mockClear()
  }
})

test("[web-homework/R3-S2] A closed lesson links to the student's page", async () => {
  for (const run of ['new', 'h1'] as const) {
    // given Anna and two items ticked, the first request refused for a closed lesson
    backend({
      [ITEMS]: () => json(two),
      [POST]: refuse(409, 'LESSON_NOT_OPEN', 'itemIds[0]'),
      [WEEK_PUT('i1')]: refuse(409, 'LESSON_NOT_OPEN'),
    })
    const names = await selectWithHistory()
    await ready(run)

    // when the teacher presses "Add to homework"
    press()

    // then the alert names the first item sent and links to her lessons
    const lead =
      run === 'new'
        ? `“${names[0]}” cannot be added, so no homework was created.`
        : `Added 0 of 2. “${names[0]}” was not added.`
    expect(await refusal()).toBe(
      `${lead} The lesson is not open for this student. Go to Anna Smith's lessons`,
    )
    const link = inDialog().getByRole('link', {
      name: "Go to Anna Smith's lessons",
    })
    expect(link.getAttribute('href')).toBe('/teacher/courses/c1/students/s1')
    expect(link.getAttribute('target')).toBeNull()

    // and following it opens that page
    fireEvent.click(link)
    await waitFor(() =>
      expect(router.path).toBe('/teacher/courses/c1/students/s1'),
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-homework/R3-S3] Limits, a locked homework, other refusals and a gone target', async () => {
  const notCreated = (name: string) =>
    `“${name}” cannot be added, so no homework was created.`
  const runs: ['new' | 'h1', Route, (name: string) => string][] = [
    [
      'new',
      refuse(409, 'HOMEWORK_LIMIT_REACHED'),
      () =>
        'This student already has 100 homework assignments that are not completed.',
    ],
    [
      'new',
      refuse(409, 'ITEM_TEACHER_ONLY', 'itemIds[0]'),
      (name) =>
        `${notCreated(name)} The item is hidden from students. Show it, or the part it is in, to students first.`,
    ],
    [
      'new',
      refuse(409, 'UNKNOWN_CODE', 'itemIds[0]'),
      (name) => `${notCreated(name)} This item cannot be added (UNKNOWN_CODE).`,
    ],
    ['new', refuse(404, 'NOT_FOUND'), () => GONE],
    [
      'h1',
      refuse(409, 'HOMEWORK_ITEM_LIMIT_REACHED'),
      (name) =>
        `Added 0 of 2. “${name}” was not added. A homework can hold no more than 50 items.`,
    ],
    [
      'h1',
      refuse(409, 'HOMEWORK_LOCKED'),
      (name) =>
        `Added 0 of 2. “${name}” was not added. This homework can no longer be changed. Choose another one.`,
    ],
    [
      'h1',
      refuse(404, 'NOT_FOUND'),
      (name) => `Added 0 of 2. “${name}” was not added. ${GONE}`,
    ],
  ]
  for (const [homeworkId, answer, text] of runs) {
    // given two items ticked and the first request refused
    backend({
      [ITEMS]: () => json(two),
      [POST]: answer,
      [WEEK_PUT('i1')]: answer,
    })
    const names = await selectWithHistory()
    await ready(homeworkId)

    // when the teacher presses "Add to homework"
    press()

    // then the alert says why, the dialog stays with its choices and focus on submit
    expect(await refusal()).toBe(text(names[0]))
    await waitForFocus(submit)
    expect(student().value).toBe('s1')
    expect(which().value).toBe(homeworkId)
    expect(inDialog().queryByRole('link')).toBeNull()
    expect(writes()).toHaveLength(1)
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-homework/R3-S2] The refusal goes when the teacher chooses another student', async () => {
  for (const [status, code] of [
    [409, 'LESSON_NOT_OPEN'],
    [403, 'CSRF_INVALID'],
  ] as const) {
    // given a refused add for Anna
    backend({ [POST]: refuse(status, code) })
    await selectAll()
    openDialog()
    await chooseStudent()
    press()
    await refusal()

    // when the teacher chooses Boris
    type(student(), 's2')

    // then no message and no link to Anna are left
    expect(alerts()).toEqual([])
    expect(inDialog().queryByRole('link')).toBeNull()
    cleanup()
  }
})

test('[web-homework/R3-S3] The refusal goes when the teacher chooses another homework', async () => {
  // given "Week 1" locked
  backend({ [WEEK_PUT('i1')]: refuse(409, 'HOMEWORK_LOCKED') })
  await selectAll()
  openDialog()
  await chooseWeek()
  press()
  await refusal()

  // when the teacher chooses "New homework"
  type(which(), 'new')

  // then the message is gone
  expect(alerts()).toEqual([])
})

test('[web-homework/R3-S4] Field errors stand under their fields', async () => {
  // given a new homework whose POST answers 400 for the title and the instruction
  backend({
    [POST]: () =>
      new Response(
        JSON.stringify({
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: [
            { field: 'title', code: 'TOO_LONG' },
            { field: 'instruction', code: 'TOO_LONG' },
          ],
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      ),
  })
  await selectWithHistory()
  await ready('new')
  type(title(), 'Long title')
  type(instruction(), 'Long instruction')

  // when the teacher presses "Add to homework"
  press()

  // then each field shows its error, focus on "Title", the text kept
  await waitForFocus(title)
  for (const control of [title(), instruction()]) {
    expect(control.getAttribute('aria-invalid')).toBe('true')
    const error = document.getElementById(
      control.getAttribute('aria-describedby')!,
    )!
    expect(error.textContent).toBe(en.fieldErrors.TOO_LONG)
  }
  expect(title().value).toBe('Long title')
  expect(instruction().value).toBe('Long instruction')
  expect(alerts()).toEqual([])
})

test('[web-homework/R3-S5] A refusal part way through an existing homework', async () => {
  // given three items ticked, the second PUT answering 409
  let cause: Route = refuse(409, 'ITEM_IN_HOMEWORK')
  backend({
    [ITEMS]: () => json(three),
    [WEEK_PUT('i1')]: () => json({}),
    [WEEK_PUT('i2')]: () => cause(),
    [WEEK_PUT('i3')]: () => json({}),
  })
  const names = await selectWithHistory()
  await ready('h1')

  // when the teacher presses "Add to homework"
  press()

  // then no third PUT, the alert lists what was added, the three still ticked
  const alert = await inDialog().findByRole('alert')
  expect(flat(alert)).toContain(
    `Added 1 of 3. “${names[1]}” was not added. The item is already in another homework of this student that is not completed. Already added:`,
  )
  expect(
    within(alert)
      .getAllByRole('listitem')
      .map((entry) => entry.textContent),
  ).toEqual([names[0]])
  await waitForFocus(submit)
  expect(writes()).toEqual([WEEK_PUT('i1'), WEEK_PUT('i2')])
  expect(pageCount(3)).toBe(true)

  // when it is pressed again after the cause is gone
  cause = () => json({})
  fetchMock.mockClear()
  press()

  // then all three are sent again in order and the homework is filled
  expect(
    await screen.findByText(
      'Added to homework. Student: Anna Smith. Items: 3.',
    ),
  ).toBeTruthy()
  expect(writes()).toEqual(['i1', 'i2', 'i3'].map(WEEK_PUT))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('checkbox')).toBeNull()
  await waitForFocus(screen.getByRole('button', { name: 'Select' }))
})

test('[web-homework/R3-S6] A PUT with no answer stops the loop and claims nothing', async () => {
  const badGateway: Route = () => new Response('', { status: 502 })
  for (const [failing, answer] of [
    ['i1', offline],
    ['i1', refuse(500, 'INTERNAL_ERROR')],
    ['i2', badGateway],
  ] as const) {
    // given three items ticked, one PUT without an answer
    backend({
      [ITEMS]: () => json(three),
      [WEEK_PUT('i1')]: () => json({}),
      [WEEK_PUT('i2')]: () => json({}),
      [WEEK_PUT('i3')]: () => json({}),
      [WEEK_PUT(failing)]: answer,
    })
    const names = await selectWithHistory()
    await ready('h1')

    // when the teacher presses "Add to homework"
    press()

    // then the loop stops and the alert claims no outcome
    const added = failing === 'i1' ? 0 : 1
    const alert = await inDialog().findByRole('alert')
    expect(flat(alert)).toContain(
      `Added ${added} of 3. No answer came for “${names[added]}”: it may have been added. Adding again is safe.`,
    )
    expect(
      within(alert)
        .queryAllByRole('listitem')
        .map((entry) => entry.textContent),
    ).toEqual(names.slice(0, added))
    expect(flat(alert).includes('Already added:')).toBe(added > 0)
    await waitForFocus(submit)
    expect(writes()).toEqual(['i1', 'i2'].slice(0, added + 1).map(WEEK_PUT))
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-homework/R3-S7] A new homework with no answer may exist', async () => {
  const may =
    'No answer came from the server. The homework may have been created.'
  for (const [answer, listFails] of [
    [offline, false],
    [refuse(500, 'INTERNAL_ERROR'), false],
    [() => new Response('', { status: 504 }), false],
    [offline, true],
  ] as const) {
    // given a new homework with a title typed, the POST without an answer
    let failList = false
    backend({
      [HOMEWORK]: () => (failList ? offline() : json([week])),
      [POST]: answer,
    })
    await selectWithHistory()
    await ready('new')
    type(title(), 'Week 2')
    const reads = times(HOMEWORK)
    failList = listFails

    // when the teacher presses "Add to homework"
    press()

    // then the list is read again and "New homework" stays with the typed values
    await waitFor(() => expect(alerts().join(' | ')).toContain(may))
    expect(times(HOMEWORK)).toBe(reads + 1)
    expect(shown(which())).toBe('New homework')
    expect(title().value).toBe('Week 2')
    await waitForFocus(submit)
    expect(alerts()).toContain(listFails ? may : `${may} Check the list above.`)
    expect(alerts().join(' ').includes('Check the list')).toBe(!listFails)
    expect(writes()).toEqual([POST])
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-homework/R3-S8] Another answered failure of a POST shows the usual message', async () => {
  // given a new homework whose POST answers 403 CSRF_INVALID
  backend({ [POST]: refuse(403, 'CSRF_INVALID') })
  await selectWithHistory()
  await ready('new')
  type(title(), 'Week 2')

  // when the teacher presses "Add to homework"
  press()

  // then the usual message, the dialog open with focus on submit and the values kept
  expect(await refusal()).toBe(CSRF_TEXT)
  await waitForFocus(submit)
  expect(title().value).toBe('Week 2')
  expect(student().value).toBe('s1')
})

test('[web-homework/R3-S9] Leaving the page or the mode stops the requests', async () => {
  for (const run of ['back', 'forward', 'forward new'] as const) {
    // given three items ticked, the first PUT held, or the POST of a new homework held
    const gate = held(() => json({}))
    backend({
      [ITEMS]: () => json(three),
      [WEEK_PUT('i1')]: gate.route,
      [WEEK_PUT('i2')]: () => json({}),
      [WEEK_PUT('i3')]: () => json({}),
      [POST]: gate.route,
    })
    if (run === 'back') {
      await selectWithHistory(['/teacher/courses/c1', lessonUrl], 1)
    } else {
      await selectWithHistory([lessonUrl, `${lessonUrl}?item=i1`], 0)
    }
    await ready(run === 'forward new' ? 'new' : 'h1')
    press()
    const first = run === 'forward new' ? POST : WEEK_PUT('i1')
    await waitFor(() => expect(writes()).toEqual([first]))

    // when the teacher presses Back or Forward, and the held request then answers
    await act(
      async () => void (await router.navigate!(run === 'back' ? -1 : 1)),
    )
    await gate.release()

    // then nothing more is sent and nothing is said on the page
    expect(writes()).toEqual([first])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(/Added/)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    if (run === 'back') {
      expect(router.path).toBe('/teacher/courses/c1')
    } else {
      // and the mode has ended, with that item shown
      expect(router.path).toBe(`${lessonUrl}?item=i1`)
      // no row has a checkbox (the item's head has its own, web-content-items R23)
      expect(
        document.querySelector('[data-item-id] input[type="checkbox"]'),
      ).toBeNull()
      await waitForFocus(() => screen.getByRole('heading', { level: 2 }))
    }
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-homework/R3-S10] The flow reads in Russian', async () => {
  // given the UI in Russian, a theory item, a gap-fill item and "Анна Иванова"
  await i18next.changeLanguage('ru')
  let refused = false
  backend({
    'GET me': () =>
      json({
        id: '1',
        name: 'Учитель',
        email: 'teacher@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'Русский язык',
        instructionLanguage: 'ru',
        targetLanguage: null,
      }),
    'GET teacher/courses/c1/lessons': () => json([row('l1', 'Приветствие', 1)]),
    [`GET ${lesson}/parts`]: () => json([row('p1', 'Слова', 1)]),
    [ITEMS]: () =>
      json([
        { ...item('t1', 1), type: 'theory', payload: { text: 'Привет' } },
        gapFill('i1', 'Заполните пропуски ', 2),
      ]),
    [STUDENTS]: () => json([assigned('s1', 'Анна Иванова')]),
    [HOMEWORK]: () => json([]),
    [POST]: () => {
      if (refused) return json({}, 201)
      refused = true
      return refuse(409, 'ITEM_TEACHER_ONLY', 'itemIds[0]')()
    },
  })
  render(
    <MemoryRouter initialEntries={[lessonUrl]}>
      <App />
    </MemoryRouter>,
  )
  const noEnglish = (element: Element) => {
    const names = Array.from(element.querySelectorAll('[aria-label]'), (node) =>
      node.getAttribute('aria-label'),
    )
    expect(`${element.textContent} ${names.join(' ')}`).not.toMatch(/[A-Za-z]/)
  }

  // when the teacher enters select mode and ticks the item
  fireEvent.click(await screen.findByRole('button', { name: 'Выбрать' }))
  const boxes = await screen.findAllByRole<HTMLInputElement>('checkbox')
  expect(boxes[0].disabled).toBe(true)
  fireEvent.click(boxes[1])

  // then the mode reads in Russian
  expect(
    screen.getByText('Нельзя добавить: здесь не нужно отвечать.'),
  ).toBeTruthy()
  expect(document.querySelector('main')!.textContent).toContain('Выбрано: 1')
  expect(screen.getByRole('button', { name: 'Отменить выбор' })).toBeTruthy()
  noEnglish(document.querySelector('main')!)

  // when the dialog is opened and submitted without a student
  fireEvent.click(
    screen.getByRole('button', { name: 'Добавить в домашнее задание' }),
  )
  const box = within(
    screen.getByRole('dialog', { name: 'Добавить в домашнее задание' }),
  )
  const chosen = await box.findByRole<HTMLSelectElement>('combobox', {
    name: 'Ученик',
  })
  const add = box.getByRole('button', { name: 'Добавить в домашнее задание' })
  fireEvent.click(add)

  // then its labels and the error read in Russian
  for (const label of [
    'Домашнее задание',
    'Название (необязательно)',
    'Инструкция (необязательно)',
    'Срок сдачи (необязательно)',
  ]) {
    expect(box.getByLabelText(label)).toBeTruthy()
  }
  expect(box.getByRole('option', { name: 'Новое задание' })).toBeTruthy()
  expect(box.getByRole('button', { name: 'Отмена' })).toBeTruthy()
  expect(box.getByText('Выберите ученика.')).toBeTruthy()
  noEnglish(screen.getByRole('dialog'))

  // and adding it to a new homework is refused in Russian, the item being hidden
  type(chosen, 's1')
  fireEvent.click(add)
  const alert = await box.findByRole('alert')
  // Unit tests read a plain space after «в»; the shipped U+00A0 is checked by copyRules.test.ts.
  expect(alert.textContent!.trim()).toBe(
    `Элемент «${boxes[1].getAttribute('aria-label')}» нельзя добавить, поэтому задание не создано. Элемент скрыт от учеников. Сначала откройте ученикам сам элемент или часть, в которой он находится.`,
  )
  noEnglish(screen.getByRole('dialog'))
  await waitForFocus(add)

  // and pressing again adds it, the success reading in Russian
  fireEvent.click(add)
  expect(
    await screen.findByText(
      'Добавлено в домашнее задание. Ученик: Анна Иванова. Элементов: 1.',
    ),
  ).toBeTruthy()
  noEnglish(document.querySelector('main')!)
})

test('[web-homework/R3-S13] A 404 reads the items and students again', async () => {
  for (const run of ['one deleted', 'unassigned', 'both deleted'] as const) {
    // given two items ticked and a title typed
    let listed = two
    let students = [anna, boris]
    const posted: unknown[] = []
    let created = false
    backend({
      [ITEMS]: () => json(listed),
      [STUDENTS]: () => json(students),
      [POST]: () => {
        if (created) return json({}, 201)
        created = true
        listed = run === 'one deleted' ? two.slice(0, 1) : []
        return problem(404)
      },
      [WEEK_PUT('i1')]: () => {
        students = [boris]
        return problem(404)
      },
    })
    const answer = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') posted.push(JSON.parse(String(init.body)))
      return answer(url, init)
    })
    await selectWithHistory()
    await ready('new')
    type(title(), 'Week 2')
    if (run === 'unassigned') type(which(), 'h1')
    const reads = [times(ITEMS), times(STUDENTS)]

    // when the teacher presses "Add to homework" and the request answers 404
    press()

    // then both are read again and the alert stays
    await waitFor(() =>
      expect([times(ITEMS), times(STUDENTS)]).toEqual([
        reads[0] + 1,
        reads[1] + 1,
      ]),
    )
    expect(await refusal()).toContain(GONE)
    await waitForFocus(submit)

    if (run === 'unassigned') {
      // and no student is chosen, "New homework", the title kept
      await waitFor(() => expect(student().value).toBe(''))
      expect(shown(student())).toBe('Choose a student…')
      expect(shown(which())).toBe('New homework')
      expect(title().value).toBe('Week 2')
      expect(alerts()[0]).toContain(GONE)
    } else if (run === 'one deleted') {
      // and the row is gone; the second POST holds the other item
      await waitFor(() => expect(pageCount(1)).toBe(true))
      expect(screen.getAllByRole('checkbox', { hidden: true })).toHaveLength(1)
      expect(title().value).toBe('Week 2')
      press()
      await screen.findByText(
        'Added to homework. Student: Anna Smith. Items: 1.',
      )
      expect(posted).toHaveLength(2)
      expect((posted[1] as { itemIds: string[] }).itemIds).toEqual(['i1'])
    } else {
      // and with nothing left the second press sends nothing
      await waitFor(() => expect(pageCount(0)).toBe(true))
      press()
      expect(alerts()).toEqual(['Choose at least one item.'])
      expect(writes()).toEqual([POST])
    }
    cleanup()
    fetchMock.mockClear()
  }
})

// Parts of a lesson, one of which another tab may hide (web-content-structure R31).
const hiddenRow = (id: string, title: string, position: number) => ({
  ...row(id, title, position),
  hidden: true,
})

const partHead = (name: string) =>
  screen.getByRole('heading', { level: 2, name, hidden: true }).closest('li')!

const boxesOf = (partId: string) =>
  Array.from(
    document.querySelectorAll<HTMLInputElement>(
      `[data-part-id="${partId}"] input[type="checkbox"]`,
    ),
  )

test('[web-content-structure/R31-S1] Select mode cannot tick items of a hidden part', async () => {
  // given a visible part with one item and a hidden part with two
  backend({
    [`GET ${lesson}/parts`]: () =>
      json([row('p1', 'Vocabulary', 1), hiddenRow('p2', 'Grammar', 2)]),
    [`GET ${lesson}/parts/p1/items`]: () => json([item('i1', 1)]),
    [`GET ${lesson}/parts/p2/items`]: () =>
      json([item('i2', 1), item('i3', 2)]),
  })

  // when the teacher enters select mode and ticks every box
  await selectAll()

  // then the hidden part's boxes are disabled, with the reason, and are not counted
  await waitFor(() => expect(boxesOf('p2')).toHaveLength(2))
  for (const box of boxesOf('p2')) {
    expect(box.disabled).toBe(true)
    expect(box.checked).toBe(false)
    expect(
      document.getElementById(box.getAttribute('aria-describedby')!)!
        .textContent,
    ).toBe(en.homeworkSelect.hidden)
  }
  expect(boxesOf('p1')[0].disabled).toBe(false)
  screen.getByText('Selected: 1', { selector: ':not([role="status"])' })
  expect(screen.queryByText(en.homeworkSelect.nothing)).toBeNull()

  // and when every part is hidden the bar says that nothing can be selected
  cleanup()
  backend({
    [`GET ${lesson}/parts`]: () =>
      json([hiddenRow('p1', 'Vocabulary', 1), hiddenRow('p2', 'Grammar', 2)]),
    [`GET ${lesson}/parts/p1/items`]: () => json([item('i1', 1)]),
    [`GET ${lesson}/parts/p2/items`]: () => json([item('i2', 1)]),
  })
  await selectAll()
  await screen.findByText(en.homeworkSelect.nothing)
  expect(boxesOf('p1')[0].disabled).toBe(true)
  expect(boxesOf('p2')[0].disabled).toBe(true)
})

test('[web-content-structure/R31-S2] A homework refused for a part hidden meanwhile', async () => {
  const refusalOf = (status: number, code: string) =>
    refusalReason(
      new ApiError({ message: code, status, code }),
      i18next.t.bind(i18next),
    )
  const runs = [
    { existing: false, status: 409, code: 'ITEM_TEACHER_ONLY' },
    { existing: true, status: 409, code: 'ITEM_TEACHER_ONLY' },
    { existing: false, status: 404, code: 'NOT_FOUND' },
  ]
  for (const { existing, status, code } of runs) {
    cleanup()
    fetchMock.mockClear()
    // given a title and a due date typed and items of two parts ticked, the second part
    // hidden in another tab, whose read also answers another title
    let hiddenElsewhere = false
    const answer = () => (hiddenElsewhere ? problem(status, code) : json({}))
    backend({
      [`GET ${lesson}/parts`]: () =>
        json([
          row('p1', 'Vocabulary', 1),
          hiddenElsewhere
            ? hiddenRow('p2', 'Renamed elsewhere', 2)
            : row('p2', 'Grammar', 2),
        ]),
      [`GET ${lesson}/parts/p1/items`]: () => json([item('i1', 1)]),
      [`GET ${lesson}/parts/p2/items`]: () => json([item('i2', 1)]),
      [`POST ${homeworkOf('s1')}`]: answer,
      [putPath('h1', 'i1')]: () => json({}),
      [putPath('h1', 'i2')]: answer,
    })
    await selectAll()
    openDialog()
    if (existing) {
      await chooseWeek()
    } else {
      await chooseStudent()
      type(title(), 'Week 2')
      type(due(), '2027-01-15')
    }
    hiddenElsewhere = true
    expect(times(`GET ${lesson}/parts`)).toBe(1)

    // when
    fireEvent.click(submit())

    // then the alert gives the reason, and the dialog stays with what was typed
    await inDialog().findByText(refusalOf(status, code), { exact: false })
    await waitFor(() => expect(times(`GET ${lesson}/parts`)).toBe(2))
    if (existing) {
      expect(shown(which())).toBe('Week 1')
    } else {
      expect(title().value).toBe('Week 2')
      expect(due().value).toBe('2027-01-15')
    }
    expect(student().value).toBe('s1')
    // and the part is marked, keeps its title, and its items no longer count
    await waitFor(() =>
      within(partHead('Grammar')).getByText(en.parts.hidden.mark),
    )
    expect(screen.queryByText('Renamed elsewhere')).toBeNull()
    expect(boxesOf('p2')[0].disabled).toBe(true)
    expect(boxesOf('p2')[0].checked).toBe(false)
    screen.getByText('Selected: 1', { selector: ':not([role="status"])' })

    // and a further send holds none of them
    fetchMock.mockClear()
    hiddenElsewhere = false
    routes[`POST ${homeworkOf('s1')}`] = () => json({})
    await waitFor(() => expect(submit().disabled).toBe(false))
    fireEvent.click(submit())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    if (existing) {
      expect(writes()).toEqual([putPath('h1', 'i1')])
    } else {
      expect(writes()).toEqual([`POST ${homeworkOf('s1')}`])
      const [, init] = fetchMock.mock.calls.find(
        ([, options]) => (options as RequestInit).method === 'POST',
      )!
      expect(JSON.parse(String((init as RequestInit).body)).itemIds).toEqual([
        'i1',
      ])
    }
  }
})

// The dialog open over a lesson of two parts with their items ticked, ready to be sent. The
// parts reads answer in turn, the last one again.
async function refusable(reads: Route[], extra: Record<string, Route>) {
  let count = 0
  backend({
    [`GET ${lesson}/parts`]: () => reads[Math.min(count++, reads.length - 1)](),
    [`GET ${lesson}/parts/p1/items`]: () => json([item('i1', 1)]),
    [`GET ${lesson}/parts/p2/items`]: () => json([item('i2', 1)]),
    ...extra,
  })
  await selectAll()
  openDialog()
  await chooseStudent()
  type(title(), 'Week 2')
}

const twoParts = () =>
  json([row('p1', 'Vocabulary', 1), row('p2', 'Grammar', 2)])
const secondPartHidden = () =>
  json([row('p1', 'Vocabulary', 1), hiddenRow('p2', 'Grammar', 2)])
const markOf = () =>
  within(partHead('Grammar')).queryByText(en.parts.hidden.mark)

test('[web-content-structure/R31-S2] A newer read of the parts wins over the re-read of a refusal', async () => {
  // given the re-read of a 404 held, with the mark that the part had before
  const stale = held(secondPartHidden)
  const gone = held(() => problem(404))
  let itemReads = 0
  await refusable([twoParts, stale.route, twoParts], {
    [`GET ${lesson}/parts/p2/items`]: () =>
      itemReads++ === 0 ? json([item('i2', 1)]) : gone.route(),
    [`POST ${homeworkOf('s1')}`]: () => problem(404),
  })
  fireEvent.click(submit())
  await waitFor(() => expect(times(`GET ${lesson}/parts`)).toBe(2))

  // when the 404 of a part's items starts a newer read of the list, and the old one answers
  await gone.release()
  await waitFor(() => expect(times(`GET ${lesson}/parts`)).toBe(3))
  await stale.release()
  await act(async () => {})

  // then the old mark does not come back
  expect(markOf()).toBeNull()
})

test('[web-content-structure/R31-S2] The re-read of a refusal waits for a read of the list in flight', async () => {
  // given a 404 whose items reload finds a part gone, so that the list is read again
  const list = held(() =>
    json([
      row('p1', 'Vocabulary', 1),
      row('p2', 'Grammar', 2),
      row('p3', 'Added elsewhere', 3),
    ]),
  )
  let itemReads = 0
  let sends = 0
  await refusable([twoParts, twoParts, list.route, secondPartHidden], {
    [`GET ${lesson}/parts/p2/items`]: () =>
      itemReads++ === 1 ? problem(404) : json([item('i2', 1)]),
    [`GET ${lesson}/parts/p3/items`]: () => json([]),
    [`POST ${homeworkOf('s1')}`]: () =>
      sends++ === 0 ? problem(404) : problem(409, 'ITEM_TEACHER_ONLY'),
  })
  fireEvent.click(submit())
  await waitFor(() => expect(times(`GET ${lesson}/parts`)).toBe(3))

  // when a refusal comes while that read is in flight
  await waitFor(() => expect(submit().disabled).toBe(false))
  fireEvent.click(submit())
  await waitFor(() => expect(sends).toBe(2))
  await act(async () => {})

  // then its re-read waits, and the newer list is not dropped
  expect(times(`GET ${lesson}/parts`)).toBe(3)
  await list.release()
  await waitFor(() => expect(times(`GET ${lesson}/parts`)).toBe(4))
  await waitFor(() => expect(markOf()).not.toBeNull())
  expect(screen.queryByText('Added elsewhere')).not.toBeNull()
})

test('[web-content-structure/R31-S2] A re-read of the parts that fails changes nothing and says nothing', async () => {
  await refusable([twoParts, () => problem(500, 'INTERNAL')], {
    [`POST ${homeworkOf('s1')}`]: () => problem(409, 'ITEM_TEACHER_ONLY'),
  })

  fireEvent.click(submit())
  await waitFor(() => expect(times(`GET ${lesson}/parts`)).toBe(2))
  await act(async () => {})

  // The dialog keeps its one alert, the refusal, and the page shows no other.
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.getAllByRole('alert', { hidden: true })).toHaveLength(1)
  expect(screen.queryByText(en.parts.loadFailed)).toBeNull()
  expect(title().value).toBe('Week 2')
  expect(markOf()).toBeNull()
})
