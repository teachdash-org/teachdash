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
import { entryFor } from '../items/registry'
import { setWide } from '../test-viewport'

// A multiple-choice item with no right answers on the lesson page (web-item-test R7): what a
// save sends, what counts as unsaved, and the number of attempts beside it. The backend is
// answered by `fetch` stubs.

const fetchMock = vi.fn()

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const failed = () => json({ status: 500, code: 'INTERNAL_ERROR' }, 500)

type Question = {
  text: string
  multiple: boolean
  options: { text: string; correct: boolean }[]
}
type Payload = { questions: Question[]; unchecked?: boolean | null }

// `*` in front of a text marks the option as correct.
function q(text: string, options: string[], multiple = false): Question {
  return {
    text,
    multiple,
    options: options.map((option) => ({
      text: option.replace(/^\*/, ''),
      correct: option.startsWith('*'),
    })),
  }
}

const marked = () => q('Pick a colour', ['*red', 'dog'])
const unmarked = () => q('Pick a colour', ['red', 'dog'])

type Stored = {
  id: string
  type: string
  title: string | null
  payload: Payload
  position: number
  version: number
  teacherOnly: boolean
  hint: string | null
  maxAttempts: number | null
  createdAt: string
  updatedAt: string
}

function stored(
  payload: Payload,
  settings: Partial<Stored> = {},
  id = 't1',
): Stored {
  return {
    id,
    type: 'test',
    title: id,
    payload,
    position: 1,
    version: 1,
    teacherOnly: false,
    hint: null,
    maxAttempts: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...settings,
  }
}

const PARTS = 'teacher/courses/c1/lessons/l1/parts'
const ITEMS = `${PARTS}/p1/items`
const PATCH = `PATCH ${ITEMS}/t1`
const CREATE = `POST ${ITEMS}`
const HINT = `PUT ${ITEMS}/t1/hint`
const LIMIT = `PUT ${ITEMS}/t1/attempts`
const HIDE = `PUT ${ITEMS}/t1/teacher-only`

type Route = (init: RequestInit) => Response | Promise<Response>

// The items of the part as the backend holds them, and the routes by "METHOD path".
let items: Stored[]
let routes: Record<string, Route>

const bodyOf = (init: RequestInit) =>
  JSON.parse(String(init.body)) as Record<string, unknown>

function backend(...list: Stored[]) {
  items = list
  const course = {
    id: 'c1',
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  }
  const first = () => items[0]
  routes = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () => json(course),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    [`GET ${PARTS}`]: () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    [`GET ${ITEMS}`]: () => json(items),
    // An unchecked item loses its limit at the Save, as the backend does.
    [PATCH]: (init) => {
      const { payload, title } = bodyOf(init) as {
        payload: Payload
        title: string | null
      }
      Object.assign(first(), { payload, title, version: first().version + 1 })
      if (payload.unchecked) first().maxAttempts = null
      return json(first())
    },
    [CREATE]: (init) => {
      const { payload } = bodyOf(init) as { payload: Payload }
      items.push(stored(payload, { title: null }, 't9'))
      return json(items.at(-1), 201)
    },
    [HINT]: (init) => {
      first().hint = bodyOf(init).text as string
      return json(first())
    },
    [LIMIT]: (init) => {
      first().maxAttempts = bodyOf(init).maxAttempts as number
      return json(first())
    },
    // Another tab saved the item as unchecked: the answer is the whole item.
    [HIDE]: () => {
      Object.assign(first(), {
        payload: { questions: [unmarked()], unchecked: true },
        maxAttempts: null,
        version: first().version + 1,
      })
      return json(first())
    },
  }
  pending = 0
  fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const route = routes[key]
    const response = await (route ? route(init) : failed())
    // the body of a failed answer may go unread
    if (!response.ok) return response
    pending += 1
    const done = <T,>(body: Promise<T>) => body.finally(() => (pending -= 1))
    const text = response.text.bind(response)
    response.text = () => done(text())
    const json = response.json.bind(response)
    response.json = () => done(json())
    return response
  })
}

// Every request that changes something, as "METHOD path" and its body.
const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .filter(([, init]) => (init?.method ?? 'GET') !== 'GET')
    .map(([url, init]) => ({
      call: `${init!.method} ${url.replace('/api/', '')}`,
      body: init!.body === undefined ? undefined : bodyOf(init!),
    }))
const calls = () => writes().map((write) => write.call)

// A request that answers when `release` is called.
function held(answer: Route) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: (async (init) => {
      await gate
      return answer(init)
    }) as Route,
    release: async () => {
      await act(async () => release())
      await settled()
    },
  }
}

const bundle = () => (i18next.language === 'ru' ? ru : en)
const copy = () => bundle().items.test
const answering = () => bundle().items.answering
const editor = () => bundle().items.editor
const pane = () => screen.getByRole('region', { name: editor().label })
const box = () =>
  within(pane()).getByRole<HTMLInputElement>('checkbox', {
    name: copy().unchecked,
  })
const titleField = () =>
  within(pane()).getByRole<HTMLInputElement>('textbox', {
    name: editor().titleLabel,
  })
const optionField = () =>
  within(pane()).getByRole<HTMLInputElement>('textbox', {
    name: /^Question 1, option 1$/,
  })
const saveButton = () =>
  within(pane()).getByRole<HTMLButtonElement>('button', {
    name: editor().save,
  })
const discardButton = () =>
  within(pane()).getByRole<HTMLButtonElement>('button', {
    name: editor().discard,
  })
const itemForm = () => titleField().closest('form')!
const itemNote = () => saveButton().parentElement!.parentElement!.textContent
const hint = () =>
  within(pane()).getByRole<HTMLTextAreaElement>('textbox', {
    name: answering().hint,
  })
const settingsForm = () => hint().closest('form')!
const settingsButton = () =>
  settingsForm().querySelector<HTMLButtonElement>('button[type="submit"]')!
const settingsUnsaved = () =>
  settingsForm().textContent!.includes(editor().note.unsaved)
const limit = () =>
  within(pane()).queryByRole<HTMLSelectElement>('combobox', {
    name: answering().attempts,
  })
const choose = (value: string) =>
  fireEvent.change(limit()!, { target: { value } })
// "Attempt 1 of N" in the UI language.
const attemptLine = () => {
  const start = answering().attempt.replace('{{n}}', '1').split('{{max}}')[0]
  return within(pane()).queryByText((text) => text.startsWith(start))
}
// The requests whose answers are not yet read by the page.
let pending = 0
const settled = () => waitFor(() => expect(pending).toBe(0))
async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element)
  })
  await settled()
}
const press = (element: () => HTMLElement) => click(element())
const toggle = () => press(box)
// Turns the checkbox on through the dialog.
async function turnOn() {
  await toggle()
  await click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: copy().uncheckedDialog.confirm,
    }),
  )
}
const rowOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-item-id="${id}"]`)!

async function open(query = '?item=t1') {
  render(
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
    </MemoryRouter>,
  )
  if (query) {
    await screen.findByRole(
      'checkbox',
      { name: copy().unchecked },
      { timeout: 5000 },
    )
  }
}

async function openDraft() {
  await open('')
  fireEvent.click(await screen.findByRole('button', { name: 'Add item' }))
  fireEvent.click(
    await screen.findByRole('button', { name: /^Multiple choice/ }),
  )
  await screen.findByRole(
    'checkbox',
    { name: copy().unchecked },
    { timeout: 5000 },
  )
}

const retitle = () =>
  fireEvent.change(titleField(), { target: { value: 'Renamed' } })

function fillDraft() {
  const text = (name: RegExp, value: string) =>
    fireEvent.change(within(pane()).getByRole('textbox', { name }), {
      target: { value },
    })
  text(/^Question 1, text$/, 'Which one?')
  text(/^Question 1, option 1$/, 'run')
  text(/^Question 1, option 2$/, 'table')
}

test.each([
  {
    run: 'a: no flag, the title changed',
    item: () => stored({ questions: [marked()] }),
    act: retitle,
    unchecked: false,
  },
  {
    run: 'b: a null flag, the title changed',
    item: () => stored({ questions: [marked()], unchecked: null }),
    act: retitle,
    unchecked: false,
  },
  {
    run: 'c: an unchecked item, the title changed',
    item: () => stored({ questions: [unmarked()], unchecked: true }),
    act: retitle,
    unchecked: true,
  },
  {
    run: 'd: the checkbox turned on',
    item: () => stored({ questions: [unmarked()] }),
    act: toggle,
    unchecked: true,
  },
  {
    run: 'e: the checkbox turned off',
    item: () => stored({ questions: [unmarked()], unchecked: true }),
    act: toggle,
    unchecked: false,
  },
  { run: 'f: a new draft', item: null, act: fillDraft, unchecked: false },
  {
    run: 'g: a new draft with the checkbox on',
    item: null,
    act: async () => {
      fillDraft()
      await toggle()
    },
    unchecked: true,
  },
])(
  '[web-item-test/R7-S2] Every save of a test item sends `unchecked` as a boolean, $run',
  async (run) => {
    if (run.item) {
      backend(run.item())
      await open()
    } else {
      backend()
      await openDraft()
    }
    await run.act()

    await press(saveButton)

    expect(calls()).toEqual([run.item ? PATCH : CREATE])
    const { payload } = writes()[0].body as { payload: Payload }
    expect(payload.unchecked).toBe(run.unchecked)
    if (run.unchecked) {
      const correct = payload.questions.flatMap((question) =>
        question.options.map((option) => option.correct),
      )
      expect(correct).toEqual([false, false])
    }
  },
)

test.each([
  { flag: 'no', payload: { questions: [unmarked()] } },
  { flag: 'a null', payload: { questions: [unmarked()], unchecked: null } },
])(
  '[web-item-test/R7-S3] A stored item with $flag flag does not become unsaved by itself',
  async ({ payload }) => {
    backend(
      stored(payload),
      stored({ questions: [unmarked()] }, { position: 2 }, 't2'),
    )
    await open()
    const saved = () => {
      expect(itemNote()).toContain(editor().note.saved)
      expect(discardButton().disabled).toBe(true)
    }
    saved()

    fireEvent.change(optionField(), { target: { value: 'reds' } })
    expect(itemNote()).toContain(editor().note.unsaved)
    fireEvent.change(optionField(), { target: { value: 'red' } })
    saved()

    await toggle()
    expect(box().checked).toBe(true)
    await toggle()
    expect(box().checked).toBe(false)
    saved()

    await click(rowOf('t2'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(titleField().value).toBe('t2')
  },
)

test('[web-item-test/R7-S3] The entry normalises a payload object to one object', () => {
  const normalise = entryFor('test')!.normalisePayload!
  for (const flag of [{}, { unchecked: null }, { unchecked: true }]) {
    const payload = { questions: [unmarked()], ...flag }
    const result = normalise(payload) as Payload
    expect(normalise(payload)).toBe(result)
    expect(result.unchecked).toBe('unchecked' in flag && !!flag.unchecked)
    expect(result.questions).toBe(payload.questions)
  }
})

test('[web-item-test/R7-S7] "Discard" restores the marks and the flag', async () => {
  backend(stored({ questions: [marked()] }, { maxAttempts: 2 }))
  await open()
  await turnOn()
  expect(box().checked).toBe(true)

  await press(discardButton)
  await click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  expect(box().checked).toBe(false)
  expect(
    within(pane()).getByRole<HTMLInputElement>('radio', {
      name: 'Question 1, option 1 is correct',
    }).checked,
  ).toBe(true)
  expect(limit()!.value).toBe('2')
  expect(itemNote()).toContain(editor().note.saved)
  expect(settingsUnsaved()).toBe(false)
  expect(writes()).toEqual([])
})

const limited = () =>
  stored({ questions: [marked()] }, { maxAttempts: 2, hint: 'Look' })

// No select and no attempt line; the form is the hint's alone.
function hintOnly() {
  expect(limit()).toBeNull()
  expect(attemptLine()).toBeNull()
  expect(within(settingsForm()).getByRole('heading').textContent).toBe(
    answering().headingHint,
  )
  expect(settingsButton().textContent).toContain(answering().saveHint)
  expect(settingsButton().textContent).not.toContain(answering().save)
}

test('[web-item-test/R7-S10] The attempts select and preview line stay away until the saved item is checked again', async () => {
  backend(limited())
  await open()
  expect(attemptLine()!.textContent).toBe('Attempt 1 of 2')

  await turnOn()
  hintOnly()
  expect(hint().value).toBe('Look')
  await press(saveButton)
  hintOnly()
  fireEvent.change(hint(), { target: { value: 'Look here' } })
  await press(settingsButton)
  expect(calls()).toEqual([PATCH, HINT])

  await toggle()
  expect(box().checked).toBe(false)
  hintOnly()
  await press(saveButton)

  expect(limit()!.value).toBe('')
  expect(limit()!.selectedOptions[0].textContent).toBe(answering().noLimit)
  expect(attemptLine()).toBeNull()
  choose('3')
  expect(attemptLine()!.textContent).toBe('Attempt 1 of 3')
  expect(calls()).toEqual([PATCH, HINT, PATCH])
})

test('[web-item-test/R7-S10] With no Save, turning the checkbox off shows the stored limit at once', async () => {
  backend(limited())
  await open()

  await turnOn()
  hintOnly()
  await toggle()

  expect(limit()!.value).toBe('2')
  expect(attemptLine()!.textContent).toBe('Attempt 1 of 2')
  expect(writes()).toEqual([])
})

test.each(['en', 'ru'])(
  '[web-item-test/R7-S17] An item stored as unchecked opens with nothing about correct answers, UI language %s',
  async (ui) => {
    await i18next.changeLanguage(ui)
    const questions = [unmarked(), q('Pick two', ['one', 'two'], true)]
    backend(
      stored(
        { questions, unchecked: true },
        { maxAttempts: 2, hint: 'Look', title: null },
      ),
    )
    await open()

    expect(box().checked).toBe(true)
    const group = within(pane()).getByRole('group', { name: copy().label })
    expect(group.querySelector('li > label input')).toBeNull()
    for (const gone of [
      copy().correctHeading,
      copy().clearCorrect,
      copy().noCorrect,
    ]) {
      expect(group.textContent).not.toContain(gone)
    }
    expect(group.textContent).toContain(
      ui === 'en'
        ? 'Each has 2 to 10 options. A question'
        : 'В каждом от 2 до 10 вариантов. Длина',
    )
    expect(
      within(group).getAllByRole('checkbox', {
        name:
          ui === 'en'
            ? 'Several options can be chosen'
            : 'Можно выбрать несколько вариантов',
      }),
    ).toHaveLength(2)
    expect(itemForm().textContent).toContain(editor().note.saved)
    hintOnly()
    expect(
      within(pane()).getByRole('button', { name: answering().showHint }),
    ).toBeTruthy()
  },
)

// "3" chosen, "Save hint and attempts" pressed with its `PUT` held, the checkbox turned on.
async function turnedOnWhileSaving(answer?: Route) {
  backend(
    stored({ questions: [unmarked()] }, { maxAttempts: 2 }),
    stored({ questions: [unmarked()] }, { position: 2 }, 't2'),
  )
  const call = held(answer ?? routes[LIMIT])
  routes[LIMIT] = call.route
  await open()
  choose('3')
  await press(settingsButton)
  await turnOn()
  return call
}

test('[web-item-test/R7-S18] A limit save that answers after the checkbox is on leaves nothing hidden unsaved', async () => {
  const call = await turnedOnWhileSaving()
  await call.release()

  expect(settingsUnsaved()).toBe(false)
  await press(settingsButton)
  expect(calls()).toEqual([LIMIT])

  await press(saveButton)
  expect(itemNote()).toContain(editor().note.saved)
  expect(settingsUnsaved()).toBe(false)
  await toggle()
  await press(saveButton)

  expect(limit()!.value).toBe('')
  expect(calls()).toEqual([LIMIT, PATCH, PATCH])
})

test('[web-item-test/R7-S18] After the first Save the item can be left', async () => {
  const call = await turnedOnWhileSaving()
  await call.release()

  await press(saveButton)
  await click(rowOf('t2'))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(titleField().value).toBe('t2')
})

test('[web-item-test/R7-S18] Off again before a Save shows the reset limit as unsaved', async () => {
  const call = await turnedOnWhileSaving()
  await call.release()

  await toggle()

  expect(limit()!.value).toBe('2')
  expect(settingsUnsaved()).toBe(true)
})

test('[web-item-test/R7-S18] A limit save with an unknown outcome is not unsaved while the checkbox is on', async () => {
  const call = await turnedOnWhileSaving(failed)
  routes[`GET ${ITEMS}`] = failed
  await call.release()
  await waitFor(() => expect(settingsButton().disabled).toBe(false))

  expect(box().checked).toBe(true)
  expect(settingsUnsaved()).toBe(false)
  await press(settingsButton)
  expect(calls()).toEqual([LIMIT])
  // the outcome was unknown, so the field says so once it is shown again
  await toggle()
  expect(settingsUnsaved()).toBe(true)
})

const message = en.errors.generic
const announced = () =>
  screen.getAllByRole('status').map((status) => status.textContent)
const invalid = (field: HTMLElement) =>
  field.getAttribute('aria-invalid') === 'true'
const requestEnded = () =>
  waitFor(() => expect(settingsButton().disabled).toBe(false))

test('[web-item-test/R7-S18] The message of a failed limit save goes with the hidden limit', async () => {
  backend(stored({ questions: [unmarked()] }, { maxAttempts: 2 }))
  routes[LIMIT] = failed
  await open()
  choose('3')
  await press(settingsButton)
  await requestEnded()
  expect(invalid(limit()!)).toBe(true)

  await turnOn()
  await toggle()

  expect(invalid(limit()!)).toBe(false)
  expect(within(settingsForm()).queryByText(message)).toBeNull()
})

test('[web-item-test/R7-S18] A limit save that fails while the limit is hidden says nothing', async () => {
  const call = await turnedOnWhileSaving(failed)
  await call.release()
  await requestEnded()

  expect(announced()).not.toContain(message)
  await toggle()
  expect(invalid(limit()!)).toBe(false)
  expect(within(settingsForm()).queryByText(message)).toBeNull()
})

test('[web-item-test/R7-S18] A hint error stays, is announced and takes focus while the limit is hidden', async () => {
  backend(stored({ questions: [unmarked()] }, { maxAttempts: 2 }))
  const call = held(failed)
  routes[LIMIT] = call.route
  routes[HINT] = failed
  await open()
  choose('3')
  fireEvent.change(hint(), { target: { value: 'Look' } })
  await press(settingsButton)
  await turnOn()
  // the focus is on the page body, where the save's own error would take it
  ;(document.activeElement as HTMLElement).blur()
  await call.release()
  await requestEnded()

  expect(calls()).toEqual([LIMIT, HINT])
  expect(invalid(hint())).toBe(true)
  expect(announced()).toContain(message)
  expect(document.activeElement).toBe(hint())
  await toggle()
  expect(invalid(limit()!)).toBe(false)
  expect(invalid(hint())).toBe(true)
})

// "3" chosen and not saved; then another tab's unchecked save arrives with the answer of
// "Hidden from students".
async function savedElsewhere() {
  backend(
    stored({ questions: [unmarked()] }, { maxAttempts: 2 }),
    stored({ questions: [unmarked()] }, { position: 2 }, 't2'),
  )
  await open()
  choose('3')
  expect(settingsUnsaved()).toBe(true)
  await click(
    within(pane()).getByRole('checkbox', { name: en.items.hidden.label }),
  )
  expect(box().checked).toBe(true)
}

test('[web-item-test/R7-S19] An item saved as unchecked elsewhere drops the typed limit', async () => {
  await savedElsewhere()

  expect(limit()).toBeNull()
  expect(settingsUnsaved()).toBe(false)
  await press(settingsButton)
  expect(calls()).toEqual([HIDE])

  fireEvent.change(hint(), { target: { value: 'Look' } })
  await press(settingsButton)
  expect(writes().slice(1)).toEqual([{ call: HINT, body: { text: 'Look' } }])

  await toggle()
  await press(saveButton)
  expect(limit()!.value).toBe('')
  expect(calls()).toEqual([HIDE, HINT, PATCH])
})

test('[web-item-test/R7-S19] Leaving an item saved as unchecked elsewhere asks nothing', async () => {
  await savedElsewhere()

  await click(rowOf('t2'))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(titleField().value).toBe('t2')
})
