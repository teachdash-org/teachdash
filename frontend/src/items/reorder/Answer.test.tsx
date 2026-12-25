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
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { waitForFocus } from '../../test-focus'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'
import { reorderEntry, type ReorderContent } from './entry'

// The student's lesson page sending a reorder answer: the body, the marks, the messages and the
// busy state (web-item-reorder R5-S2 to R5-S6 and R5-S8, the component parts), over the
// application registry and a stubbed backend.

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const LESSON = 'student/courses/11/lessons/5'
const PUT = `${LESSON}/items/i2/answer`

const two: ReorderContent = {
  mode: 'words',
  entries: [
    { units: ['apples', 'I', 'green', 'like'] },
    { units: ['books', 'She', 'reads'] },
  ],
}
const three: ReorderContent = {
  mode: 'words',
  entries: [...two.entries, { units: ['went', 'we'], hint: 'Past tense' }],
}
const ORDER = [
  ['I', 'like', 'green', 'apples'],
  ['She', 'reads', 'books'],
]

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

function problem(status: number, code: string, errors?: unknown) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

type Handler = () => Response | Promise<Response>

function backend(extra: Record<string, Handler> = {}, content: unknown = two) {
  const all: Record<string, Handler> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Sam Student',
        email: 's@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': () =>
      Response.json([
        {
          id: '11',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        },
      ]),
    [LESSON]: () =>
      Response.json({
        id: '5',
        title: 'Greetings',
        parts: [
          {
            id: 'p1',
            title: 'Warm-up',
            items: [{ id: 'i2', type: 'reorder', title: null, content }],
          },
        ],
      }),
    [`${LESSON}/answers`]: () => Response.json([]),
    [PUT]: () => Response.json({ itemId: 'i2', result: 'wrong' }),
    ...extra,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

async function open() {
  const view = render(
    <ItemTypesContext value={ITEM_TYPES}>
      <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
    { onCaughtError },
  )
  await screen.findByRole('button', { name: /^(Check|Проверить)$/ })
  await act(async () => {})
  return view
}

const lines = () =>
  screen.getAllByRole('list', { name: /^(Your answer|Ваш ответ)$/ })
const banks = () =>
  screen.getAllByRole('list', { name: /(to choose from|на выбор)$/ })
const boxes = () =>
  screen.getAllByRole('group', { name: /^(Your answer|Ваш ответ)$/ })
const texts = (list: HTMLElement) =>
  within(list)
    .queryAllByRole('button')
    .map((button) => button.textContent)
// Places the units of an entry (by its index) from its bank, in order.
const place = (at: number, ...names: string[]) => {
  for (const name of names) {
    fireEvent.click(within(banks()[at]).getAllByRole('button', { name })[0]!)
  }
}
const take = (at: number, name: string) =>
  fireEvent.click(within(lines()[at]).getAllByRole('button', { name })[0]!)
const startAgain = (at: number) =>
  screen.getAllByRole('button', { name: /^(Start again|Начать заново)$/ })[at]!
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  })
// "Check" is pressed from the keyboard: focus on it, then Space as a click.
function pressSend() {
  const button = send()
  button.focus()
  fireEvent.click(button)
}
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
const body = (call: unknown[]) =>
  JSON.parse((call[1] as RequestInit).body as string)
const reads = () =>
  fetchMock.mock.calls.filter((call) =>
    String(call[0]).includes(`${LESSON}/answers`),
  )
// The messages that a box's `aria-describedby` names.
const described = (box: HTMLElement) =>
  (box.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? null)
const invalid = () =>
  boxes().map((box) => box.getAttribute('aria-invalid') === 'true')
const statuses = () => screen.getAllByRole('status').map((s) => s.textContent)

test.each([{ ui: 'en' }, { ui: 'ru' }])(
  '[web-item-reorder/R5-S2] Send sends the placed texts of each entry in line order, UI language $ui',
  async ({ ui }) => {
    // given every unit of both entries placed
    await setUiLanguage(ui)
    backend()
    await open()
    place(0, ...ORDER[0]!)
    place(1, ...ORDER[1]!)
    const before = reads().length

    // when "Check" is pressed
    pressSend()

    // then one PUT carries one list per entry, the texts in line order
    await waitFor(() => expect(reads()).toHaveLength(before + 1))
    expect(puts()).toHaveLength(1)
    expect(puts()[0]![0]).toBe(`/api/${PUT}`)
    expect(body(puts()[0]!)).toEqual({ answer: ORDER })
  },
)

test('[web-item-reorder/R5-S2] An item of one entry sends a list of one list', async () => {
  backend({}, { mode: 'words', entries: [two.entries[1]] })
  await open()
  place(0, ...ORDER[1]!)

  pressSend()

  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(body(puts()[0]!)).toEqual({ answer: [ORDER[1]] })
})

test('[web-item-reorder/R5-S3] `check` marks every entry whose value does not hold its units as a multiset', () => {
  const check = reorderEntry.check!
  const content: ReorderContent = {
    mode: 'words',
    entries: [{ units: ['go', 'went', 'go'] }],
  }
  const run = (value: unknown) => check(value as string[][], content)
  const required = { 0: ['REQUIRED'] }

  for (const value of [
    [[]],
    [['go', 'went']],
    [['go', 'went', 'went']],
    [['go', 'go', 'went', 'go']],
    [null],
    [],
    undefined,
  ]) {
    expect(run(value)).toEqual(required)
  }
  expect(run([['go', 'go', 'went']])).toBeUndefined()
  expect(run([['went', 'go', 'go']])).toBeUndefined()
  // and content with no usable entry gives nothing and never throws
  for (const corrupt of [{ mode: 'words', entries: [] }, {}, null]) {
    expect(check([], corrupt as never)).toBeUndefined()
  }
})

test.each([
  { ui: 'en', message: 'Place all the parts.', name: 'Your answer' },
  { ui: 'ru', message: 'Расставьте все части.', name: 'Ваш ответ' },
])(
  '[web-item-reorder/R5-S3] Incomplete entries stop the send and every one is marked, UI language $ui',
  async ({ ui, message, name }) => {
    // given entry 1 partly placed, entry 2 complete and entry 3 with nothing
    await setUiLanguage(ui)
    backend({}, three)
    await open()
    place(0, 'I', 'like')
    place(1, ...ORDER[1]!)
    const requests = fetchMock.mock.calls.length
    const before = statuses()
    const held = () => [...lines(), ...banks()].map(texts)
    const was = held()

    // when "Check" is pressed from the keyboard
    pressSend()

    // then entries 1 and 3 are marked on their boxes, with their message under box and hint
    expect(await screen.findAllByText(message)).toHaveLength(2)
    expect(invalid()).toEqual([true, false, true])
    for (const box of boxes()) {
      expect(box.getAttribute('tabindex')).toBe('-1')
    }
    expect(screen.getAllByRole('group', { name })).toHaveLength(3)
    for (const at of [0, 2]) {
      const box = boxes()[at]!
      expect(described(box)).toEqual([message])
      const text = document.getElementById(
        box.getAttribute('aria-describedby')!,
      )!
      const exercise = text.closest('[aria-labelledby]')!
      expect(exercise.contains(box)).toBe(true)
      expect(
        box.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(text.querySelector('svg')).toBeTruthy()
      expect(exercise.querySelector('[role="alert"]')).toBeNull()
      // the hint of the entry stands before its message
      const hint = within(exercise as HTMLElement).queryByText('Past tense')
      if (hint) {
        expect(
          hint.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
      }
    }
    expect(boxes()[1]!.getAttribute('aria-describedby')).toBeNull()
    expect(document.querySelector('button[aria-invalid]')).toBeNull()

    // and focus is on the first marked box, nothing is sent, announced or moved
    await waitForFocus(boxes()[0]!)
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(screen.queryByRole('alert')).toBeNull()
    expect((send() as HTMLButtonElement).disabled).toBe(false)
    expect(send().textContent).toBe(ui === 'en' ? 'Check' : 'Проверить')
    expect(statuses()).toEqual(before)
    expect(held()).toEqual(was)
  },
)

test('[web-item-reorder/R5-S3] One entry with nothing placed, and a repeated unit left over, are marked', async () => {
  backend({}, { mode: 'words', entries: [{ units: ['go', 'went', 'go'] }] })
  await open()

  pressSend()
  await screen.findByText('Place all the parts.')
  expect(invalid()).toEqual([true])
  await waitForFocus(boxes()[0]!)

  // "go", "went" placed: the box stays marked after the next send, with a partly emptied bank
  place(0, 'go', 'went')
  expect(invalid()).toEqual([false])
  pressSend()
  await screen.findByText('Place all the parts.')
  expect(invalid()).toEqual([true])
  expect(texts(banks()[0]!)).toEqual(['go'])
  expect(puts()).toHaveLength(0)
})

test('[web-item-reorder/R5-S4] A change of an entry line clears its mark only, and the next send checks everything again', async () => {
  // given three marked entries, each with a unit placed
  backend({}, three)
  await open()
  place(1, 'She')
  pressSend()
  await waitFor(() => expect(invalid()).toEqual([true, true, true]))
  expect(screen.getAllByText('Place all the parts.')).toHaveLength(3)

  // when a unit is placed in entry 1
  place(0, 'I')

  // then only entry 1 loses its mark, description and message
  expect(invalid()).toEqual([false, true, true])
  expect(boxes()[0]!.getAttribute('aria-describedby')).toBeNull()
  expect(screen.getAllByText('Place all the parts.')).toHaveLength(2)

  // and a take-back clears entry 2 only
  take(1, 'She')
  expect(invalid()).toEqual([false, false, true])
  expect(screen.getAllByText('Place all the parts.')).toHaveLength(1)
  expect(puts()).toHaveLength(0)

  // and the second send marks all three again, focus on the first
  pressSend()
  await waitFor(() => expect(invalid()).toEqual([true, true, true]))
  await waitForFocus(boxes()[0]!)
  expect(screen.queryByRole('alert')).toBeNull()

  // and with the same codes again the marks come back after "Start again" and a send
  place(0, 'like')
  fireEvent.click(startAgain(0))
  expect(invalid()).toEqual([false, true, true])
  pressSend()
  await waitFor(() => expect(invalid()).toEqual([true, true, true]))
  await waitForFocus(boxes()[0]!)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(puts()).toHaveLength(0)

  // and once every entry holds all of its units the value is sent
  place(0, ...ORDER[0]!)
  place(1, ...ORDER[1]!)
  place(2, 'we', 'went')
  pressSend()
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(body(puts()[0]!)).toEqual({ answer: [...ORDER, ['we', 'went']] })
})

test('[web-item-reorder/R5-S4] A message from a 400 goes when the line of its entry changes', async () => {
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[0]', code: 'INVALID_FORMAT' },
        { field: 'answer[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  await open()
  place(0, ...ORDER[0]!)
  place(1, ...ORDER[1]!)
  pressSend()
  await screen.findAllByText(/This order is not valid/)

  take(0, 'like')

  expect(invalid()).toEqual([false, true])
  expect(screen.getAllByText(/This order is not valid/)).toHaveLength(1)
})

test.each([
  { ui: 'en', busy: 'Checking…', idle: 'Check' },
  { ui: 'ru', busy: 'Проверка…', idle: 'Проверить' },
])(
  '[web-item-reorder/R5-S5] While the PUT and the re-read are held every unit and "Start again" are disabled, then focus is on "Send", UI language $ui',
  async ({ ui, busy, idle }) => {
    await setUiLanguage(ui)
    const put = pending()
    const reread = pending()
    let answers = 0
    backend({
      [PUT]: () => put.promise,
      [`${LESSON}/answers`]: () =>
        answers++ === 0 ? Response.json([]) : reread.promise,
    })
    const { container } = await open()
    place(0, ...ORDER[0]!)
    place(1, ...ORDER[1]!)
    const buttons = () => [
      ...[...lines(), ...banks()].flatMap((list) =>
        within(list).queryAllByRole('button'),
      ),
      startAgain(0),
      startAgain(1),
    ]
    const disabled = () =>
      buttons().map((button) => (button as HTMLButtonElement).disabled)

    // when "Check" is pressed and a second submit is dispatched while the first is in flight
    pressSend()
    fireEvent.submit(container.querySelector('form')!)

    // then everything is natively disabled, "Check" reads the busy label and one PUT is sent
    expect(disabled()).toEqual(Array(9).fill(true))
    expect(send().textContent).toContain(busy)
    expect(puts()).toHaveLength(1)

    // and the same holds while the re-read is held
    await act(async () => {
      put.finish(Response.json({ itemId: 'i2', result: 'wrong' }))
    })
    expect(disabled()).toEqual(Array(9).fill(true))

    // and after the re-read the units are enabled in the same lines, focus on "Check"
    await act(async () => {
      reread.finish(Response.json([]))
    })
    await waitFor(() => expect(disabled()).toEqual(Array(9).fill(false)))
    expect(lines().map(texts)).toEqual(ORDER)
    await waitForFocus(send())
    expect(send().textContent).toBe(idle)
  },
)

test('[web-item-reorder/R5-S5] A partly emptied bank and a full line are disabled by `disabled` in the controlled View only', () => {
  const View = reorderEntry.View
  render(
    <View
      content={two}
      lang="en"
      answer={[['I'], []]}
      onAnswer={() => {}}
      disabled
    />,
  )

  for (const button of screen.getAllByRole('button')) {
    expect((button as HTMLButtonElement).disabled).toBe(true)
  }
  expect(screen.getAllByRole('button').length).toBeGreaterThan(7)
})

test('[web-item-reorder/R5-S5] A failed answers read holds every unit and "Send"', async () => {
  backend({ [`${LESSON}/answers`]: () => problem(500, 'INTERNAL') })
  await open()

  for (const button of [...banks()].flatMap((list) =>
    within(list).getAllByRole('button'),
  )) {
    expect((button as HTMLButtonElement).disabled).toBe(true)
  }
  expect((send() as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(send())
  expect(puts()).toHaveLength(0)
})

test.each([
  {
    ui: 'en',
    bundle: en,
    text: 'This order is not valid. Reload the lesson and place the parts in order again.',
  },
  {
    ui: 'ru',
    bundle: ru,
    text: 'Этот порядок недопустим. Загрузите урок заново и снова расставьте части по порядку.',
  },
])(
  '[web-item-reorder/R5-S6] A 400 at an entry is shown at that entry, UI language $ui',
  async ({ ui, text }) => {
    await setUiLanguage(ui)
    backend({
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[0]', code: 'INVALID_FORMAT' },
          { field: 'answer[1]', code: 'INVALID_TYPE' },
        ]),
    })
    await open()
    place(0, ...ORDER[0]!)
    place(1, ...ORDER[1]!)

    pressSend()

    await waitFor(() => expect(invalid()).toEqual([true, true]))
    expect(boxes().map(described)).toEqual([[text], [text]])
    await waitForFocus(boxes()[0]!)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(lines().map(texts)).toEqual(ORDER)
  },
)

test.each([
  { ui: 'en', code: 'TOO_SHORT', text: en.fieldErrors.TOO_SHORT },
  { ui: 'ru', code: 'TOO_SHORT', text: ru.fieldErrors.TOO_SHORT },
  { ui: 'en', code: 'TOO_LONG', text: en.fieldErrors.TOO_LONG },
  { ui: 'ru', code: 'TOO_LONG', text: ru.fieldErrors.TOO_LONG },
  { ui: 'en', code: 'NO_SUCH_CODE', text: en.items.reorder.unitErrors.invalid },
  { ui: 'ru', code: 'NO_SUCH_CODE', text: ru.items.reorder.unitErrors.invalid },
])(
  '[web-item-reorder/R5-S6] The code $code at answer[1] reads its text, never the raw key, UI language $ui',
  async ({ ui, code, text }) => {
    await setUiLanguage(ui)
    backend({
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [{ field: 'answer[1]', code }]),
    })
    await open()
    place(0, ...ORDER[0]!)
    place(1, ...ORDER[1]!)

    pressSend()

    await waitFor(() => expect(invalid()).toEqual([false, true]))
    expect(described(boxes()[1]!)).toEqual([text])
  },
)

test('[web-item-reorder/R5-S6] A 400 at the answer is the changed item banner and marks no entry; marks clear at the next send; an index past the entries marks nothing', async () => {
  let call = 0
  backend({
    [PUT]: () => {
      call += 1
      if (call === 1) {
        return problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[0]', code: 'INVALID_FORMAT' },
        ])
      }
      if (call === 2) {
        return problem(400, 'VALIDATION_FAILED', [
          { field: 'answer', code: 'TOO_SHORT' },
          { field: 'answer[0]', code: 'INVALID_FORMAT' },
        ])
      }
      return problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[2]', code: 'INVALID_FORMAT' },
      ])
    },
  })
  await open()
  place(0, ...ORDER[0]!)
  place(1, ...ORDER[1]!)
  pressSend()
  await waitFor(() => expect(invalid()).toEqual([true, false]))

  pressSend()
  expect(invalid()).toEqual([false, false])
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
  expect(
    screen.getByRole('button', { name: en.studentLesson.reload }),
  ).toBeTruthy()
  expect(invalid()).toEqual([false, false])
  await waitForFocus(send())

  pressSend()
  await screen.findByText(en.studentLesson.sendFailed)
  expect(invalid()).toEqual([false, false])
})

test.each([
  {
    name: '404 with the item still there',
    response: () => problem(404, 'NOT_FOUND'),
    banner: en.studentLesson.sendFailed,
  },
  {
    name: '413',
    response: () => problem(413, 'FILE_TOO_LARGE'),
    banner: en.studentLesson.tooLarge,
  },
  {
    name: '500',
    response: () => problem(500, 'INTERNAL'),
    banner: en.studentLesson.sendFailed,
  },
  {
    name: 'a network failure',
    response: () => Promise.reject(new TypeError('offline')),
    banner: en.studentLesson.sendFailed,
  },
])(
  '[web-item-reorder/R5-S8] $name is the frame banner; the lines stay and no entry is marked',
  async ({ response, banner }) => {
    let call = 0
    const held = pending()
    backend({
      [PUT]: () => (call++ === 0 ? response() : held.promise),
    })
    await open()
    place(0, ...ORDER[0]!)
    place(1, ...ORDER[1]!)

    pressSend()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(banner)
    expect(invalid()).toEqual([false, false])
    expect(lines().map(texts)).toEqual(ORDER)

    // and the banner clears when the next send starts
    pressSend()
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-item-reorder/R5-S8] 409 is the locked state of the frame, with no banner; the lines stay and no entry is marked', async () => {
  backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') })
  await open()
  place(0, ...ORDER[0]!)
  place(1, ...ORDER[1]!)

  pressSend()

  const line = await screen.findByText(en.studentLesson.locked)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(invalid()).toEqual([false, false])
  expect(lines().map(texts)).toEqual(ORDER)
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
})

test('[web-item-reorder/R5-S8] A 404 on send and on the re-read of the lesson shows the not-available state', async () => {
  let lesson = 0
  backend({
    [LESSON]: () =>
      lesson++ === 0
        ? Response.json({
            id: '5',
            title: 'Greetings',
            parts: [
              {
                id: 'p1',
                title: 'Warm-up',
                items: [
                  { id: 'i2', type: 'reorder', title: null, content: two },
                ],
              },
            ],
          })
        : problem(404, 'NOT_FOUND'),
    [PUT]: () => problem(404, 'NOT_FOUND'),
  })
  await open()
  place(0, ...ORDER[0]!)
  place(1, ...ORDER[1]!)

  pressSend()

  await screen.findByText(en.studentLesson.notFound)
  await waitForFocus(screen.getByRole('heading', { level: 1 }))
  expect(document.querySelector('form')).toBeNull()
})

test('[web-item-reorder/R5-S8] A corrupt content with no usable entry shows the muted line and Send posts an empty answer', async () => {
  backend({}, { mode: 'words', entries: [] })
  await open()

  expect(screen.getByText(en.items.editor.preview.empty)).toBeTruthy()
  pressSend()

  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(body(puts()[0]!)).toEqual({ answer: [] })
})
