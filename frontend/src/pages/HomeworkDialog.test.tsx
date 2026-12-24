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
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'

// The "Add to homework" dialog of the lesson page (web-homework R2). The POST and the PUT
// against the real backend and the busy dialog are in e2e/homeworkSelect.spec.ts.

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
  await waitFor(() => expect(which().options).toHaveLength(6))
  // the time is the browser's zone, which the tests fix
  const stamp = (at: string) => {
    const date = new Date(at)
    const day = new Intl.DateTimeFormat('en', { dateStyle: 'long' })
    const time = new Intl.DateTimeFormat('en', { timeStyle: 'short' })
    return `(${day.format(date)}, ${time.format(date)})`
  }
  expect(options(which())).toEqual([
    'New homework',
    `Homework of December 3, 2026 ${stamp('2026-12-03T09:00:00Z')}`,
    `Homework of December 3, 2026 ${stamp('2026-12-03T15:30:00Z')}`,
    `Week 1 ${stamp('2026-12-04T09:00:00Z')}`,
    `Week 1 ${stamp('2026-12-05T09:00:00Z')}`,
    'Week 2',
  ])
  expect(new Set(options(which())).size).toBe(6)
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
