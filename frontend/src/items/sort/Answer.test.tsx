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

// The student's lesson page sending a sort answer (web-item-sort R5-S3 to R5-S8, the page
// parts), over the application registry and a stubbed backend.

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

const content = {
  titles: ['Animals', 'Fruit'],
  words: ['pear', 'cat', 'apple', 'dog'],
}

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

function backend(extra: Record<string, Handler> = {}) {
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
            items: [
              { id: 'i2', type: 'sort', title: null, content },
              { id: 'i3', type: 'sort', title: null, content },
            ],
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

function open() {
  return render(
    <ItemTypesContext value={ITEM_TYPES}>
      <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
    { onCaughtError },
  )
}

// The first item of the page is the one every test works on.
const form = () => document.querySelector('form')!
const bankButtons = () =>
  Array.from(
    form().querySelectorAll<HTMLButtonElement>('ul[aria-label] button'),
  )
const columns = () =>
  Array.from(form().querySelectorAll<HTMLElement>('[role="group"]'))
const targets = () =>
  columns().map((group) => group.querySelector<HTMLButtonElement>('button')!)
const placed = (column: number) =>
  Array.from(
    columns()[column].querySelectorAll<HTMLButtonElement>('li button'),
  ).map((button) => button.textContent)
const word = (text: string) =>
  Array.from(form().querySelectorAll<HTMLButtonElement>('li button')).find(
    (button) => button.textContent === text,
  )!
const startAgain = () =>
  Array.from(form().querySelectorAll('button')).find((button) =>
    /^(Start again|Начать заново)$/.test(button.textContent!),
  )!
const send = () =>
  Array.from(form().querySelectorAll('button')).find(
    (button) => button.type === 'submit',
  )!
const controls = () =>
  Array.from(form().querySelectorAll('button')).filter(
    (button) => button.type !== 'submit',
  )
const calls = (method: string) =>
  fetchMock.mock.calls.filter(
    (call) =>
      ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method,
  )
const reads = () =>
  fetchMock.mock.calls.filter(
    (call) => String(call[0]) === `/api/${LESSON}/answers`,
  )
const body = () =>
  JSON.parse((calls('PUT')[0][1] as RequestInit).body as string)
const press = (button: HTMLButtonElement) => {
  act(() => button.focus())
  fireEvent.click(button)
}
const place = (text: string, column: number) => {
  press(word(text))
  press(targets()[column])
}
// cat and dog in Animals, apple and pear in Fruit, in this order.
const fill = () => {
  place('cat', 0)
  place('dog', 0)
  place('apple', 1)
  place('pear', 1)
}
const invalid = () =>
  bankButtons().map((button) => button.getAttribute('aria-invalid'))
const marked = () =>
  bankButtons()
    .filter((button) => button.getAttribute('aria-invalid') === 'true')
    .map((button) => button.textContent)
const columnMarks = () =>
  columns().map((column) => column.getAttribute('aria-invalid'))

async function ready() {
  await waitFor(() => expect(columns()).toHaveLength(2))
  await act(async () => {})
}

test('[web-item-sort/R5-S3] Send sends one list of words per column, and only "Send" sends', async () => {
  backend()
  open()
  await ready()

  // every control of the View is a `type="button"`, and a press on one sends nothing
  fill()
  press(word('dog'))
  press(startAgain())
  fill()
  expect(controls().map((button) => button.type)).toEqual(
    controls().map(() => 'button'),
  )
  expect(calls('PUT')).toHaveLength(0)

  // Tab visits the DOM order: per column "Put here" and its words, "Start again", "Check"; no
  // column is a tab stop
  expect(
    Array.from(
      form().querySelectorAll('button:not(:disabled), [tabindex]'),
      (node) => node.textContent,
    ),
  ).toEqual(['cat', 'dog', 'apple', 'pear', 'Start again', 'Check'])

  press(send())

  await waitFor(() => expect(reads()).toHaveLength(2))
  expect(calls('PUT')).toHaveLength(1)
  expect(String(calls('PUT')[0][0])).toBe(`/api/${PUT}`)
  expect(body()).toEqual({
    answer: [
      ['cat', 'dog'],
      ['apple', 'pear'],
    ],
  })
})

test('[web-item-sort/R5-S3] All words in one column send an empty second list', async () => {
  backend()
  open()
  await ready()
  for (const text of content.words) place(text, 0)
  press(send())
  await waitFor(() => expect(calls('PUT')).toHaveLength(1))
  expect(body()).toEqual({ answer: [content.words, []] })
})

test.each([
  { ui: 'en', bundle: en, message: 'Put this word in a column.' },
  { ui: 'ru', bundle: ru, message: 'Положите это слово в столбец.' },
])(
  '[web-item-sort/R5-S4] Loose words stop the send, all are marked under one message and the first takes focus, UI language $ui',
  async ({ ui, bundle, message }) => {
    await setUiLanguage(ui)
    backend()
    open()
    await ready()
    const requests = fetchMock.mock.calls.length
    const names = bankButtons().map((button) => button.textContent)

    press(send())

    const found = await screen.findAllByText(message)
    expect(found).toHaveLength(1)
    expect(invalid()).toEqual(['true', 'true', 'true', 'true'])
    for (const button of bankButtons()) {
      expect(button.getAttribute('aria-describedby')).toBe(found[0].id)
    }
    expect(bankButtons().map((button) => button.textContent)).toEqual(names)
    expect(columnMarks()).toEqual([null, null])
    expect(found[0].querySelector('svg')).not.toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    await waitForFocus(bankButtons()[0])
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(send().disabled).toBe(false)
    expect(send().textContent).toBe(bundle.studentLesson.check)
    // the result live region is not written
    expect(
      Array.from(
        form().querySelectorAll('[role="status"]'),
        (node) => node.textContent,
      ),
    ).toEqual(['', ''])
  },
)

test('[web-item-sort/R5-S4] With "cat" placed the other three are marked', async () => {
  backend()
  open()
  await ready()
  place('cat', 0)
  press(send())
  await screen.findByText('Put this word in a column.')
  expect(marked()).toEqual(['pear', 'apple', 'dog'])
  expect(word('cat').getAttribute('aria-invalid')).toBeNull()
  expect(calls('PUT')).toHaveLength(0)
})

test('[web-item-sort/R5-S5] A word mark clears when it is placed, and returns only at the next Send', async () => {
  backend()
  open()
  await ready()
  press(send())
  await screen.findByText('Put this word in a column.')

  // a pick clears nothing
  press(word('pear'))
  expect(marked()).toEqual(['pear', 'cat', 'apple', 'dog'])

  press(targets()[0])
  expect(word('pear').getAttribute('aria-invalid')).toBeNull()
  expect(marked()).toEqual(['cat', 'apple', 'dog'])
  expect(screen.getByText('Put this word in a column.')).toBeTruthy()

  press(startAgain())
  expect(marked()).toEqual(['cat', 'apple', 'dog'])

  // the last marked word placed: the message is gone, and a take-back restores nothing
  fill()
  expect(screen.queryByText('Put this word in a column.')).toBeNull()
  press(word('dog'))
  expect(marked()).toEqual([])
  expect(screen.queryByText('Put this word in a column.')).toBeNull()

  // the next send marks "dog" only, and the same codes again do so too
  for (const round of [1, 2]) {
    press(send())
    await screen.findByText('Put this word in a column.')
    expect(marked(), `round ${round}`).toEqual(['dog'])
    await waitForFocus(word('dog'))
    place('dog', 0)
    expect(marked()).toEqual([])
    press(word('dog'))
  }
  expect(calls('PUT')).toHaveLength(0)
  expect(screen.queryByRole('alert')).toBeNull()
})

test.each(['en', 'ru'])(
  '[web-item-sort/R5-S6] While the PUT is held the View is disabled, one request is sent and focus comes back, UI language %s',
  async (ui) => {
    await setUiLanguage(ui)
    const held = pending()
    backend({ [PUT]: () => held.promise })
    open()
    await ready()
    fill()

    press(send())
    fireEvent.submit(form())

    const sending = ui === 'en' ? 'Checking…' : 'Проверка…'
    await waitFor(() => expect(send().textContent).toContain(sending))
    expect(controls().every((button) => button.disabled)).toBe(true)
    expect(send().disabled).toBe(true)
    expect([placed(0), placed(1)]).toEqual([
      ['cat', 'dog'],
      ['apple', 'pear'],
    ])
    expect(calls('PUT')).toHaveLength(1)

    held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))

    await waitFor(() => expect(send().disabled).toBe(false))
    expect(word('cat').disabled).toBe(false)
    expect(startAgain().disabled).toBe(false)
    // "Put here" is enabled again as soon as a word is picked
    expect(targets()[0].disabled).toBe(true)
    expect([placed(0), placed(1)]).toEqual([
      ['cat', 'dog'],
      ['apple', 'pear'],
    ])
    await waitForFocus(send())
  },
)

test('[web-item-sort/R5-S6] While the re-read is held the View stays disabled', async () => {
  const held = pending()
  let read = 0
  backend({
    [`${LESSON}/answers`]: () =>
      read++ === 0 ? Response.json([]) : held.promise,
  })
  open()
  await ready()
  fill()
  act(() => send().focus())

  fireEvent.submit(form())

  await waitFor(() => expect(reads()).toHaveLength(2))
  expect(controls().every((button) => button.disabled)).toBe(true)

  held.finish(Response.json([]))

  await waitFor(() => expect(word('cat').disabled).toBe(false))
  await waitForFocus(send())
})

test('[web-item-sort/R5-S6] With the stored answers failing the View and "Send" are held', async () => {
  backend({ [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await ready()
  await waitFor(() => expect(send().disabled).toBe(true))
  expect([...controls(), ...targets()].every((button) => button.disabled)).toBe(
    true,
  )
  fireEvent.click(send())
  expect(calls('PUT')).toHaveLength(0)
})

const at = (index: number) => `answer[${index}]`

async function sendInto(errors: unknown) {
  backend({ [PUT]: () => problem(400, 'VALIDATION_FAILED', errors) })
  open()
  await ready()
  fill()
  press(send())
}

test.each([
  {
    ui: 'en',
    message:
      'These words are not valid here. Reload the lesson and place the words again.',
  },
  {
    ui: 'ru',
    message:
      'Эти слова здесь недопустимы. Загрузите урок заново и снова разложите слова.',
  },
])(
  '[web-item-sort/R5-S7] A 400 at a column is shown at that column, not at a word, UI language $ui',
  async ({ ui, message }) => {
    await setUiLanguage(ui)
    await sendInto([
      { field: at(0), code: 'INVALID_FORMAT' },
      { field: at(1), code: 'INVALID_TYPE' },
    ])

    await waitFor(() => expect(screen.getAllByText(message)).toHaveLength(2))
    const found = screen.getAllByText(message)
    for (const [index, column] of columns().entries()) {
      expect(column.getAttribute('tabindex')).toBe('-1')
      expect(column.getAttribute('aria-invalid')).toBe('true')
      expect(column.getAttribute('aria-describedby')).toBe(found[index].id)
      // the message stands under the box, not in it
      expect(column.contains(found[index])).toBe(false)
      expect(column.parentElement!.contains(found[index])).toBe(true)
      expect(found[index].querySelector('svg')).not.toBeNull()
    }
    await waitForFocus(columns()[0])
    expect(screen.queryByRole('alert')).toBeNull()
    expect(form().querySelectorAll('button[aria-invalid]')).toHaveLength(0)

    // the take-back clears Animals only, a pick clears nothing, "Start again" clears Fruit
    press(word('cat'))
    press(word('cat'))
    expect(word('cat').getAttribute('aria-pressed')).toBe('true')
    expect(columnMarks()).toEqual([null, 'true'])
    press(word('dog'))
    expect(columnMarks()).toEqual([null, 'true'])
    expect(screen.getAllByText(message)).toHaveLength(1)
    press(startAgain())
    expect(columnMarks()).toEqual([null, null])
    expect(screen.queryByText(message)).toBeNull()
    expect(columns()[1].getAttribute('tabindex')).toBeNull()
  },
)

test.each([
  {
    code: 'NO_SUCH_CODE',
    text: 'These words are not valid here. Reload the lesson and place the words again.',
  },
  { code: 'TOO_LONG', text: en.fieldErrors.TOO_LONG },
])(
  '[web-item-sort/R5-S7] A 400 with $code at a column has its text, never the raw key',
  async ({ code, text }) => {
    await sendInto([{ field: at(1), code }])

    const found = await screen.findByText(text)
    expect(columnMarks()).toEqual([null, 'true'])
    expect(columns()[1].getAttribute('aria-describedby')).toBe(found.id)
    expect(document.body.textContent).not.toContain('fieldErrors.')
    await waitForFocus(columns()[1])
  },
)

test.each([
  {
    name: 'a 400 at `answer`',
    answer: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
    banner: en.studentLesson.answerInvalid,
  },
  {
    name: 'a 404 with the lesson still there',
    answer: () => problem(404, 'NOT_FOUND'),
    banner: en.studentLesson.sendFailed,
  },
  {
    name: 'a 413',
    answer: () => problem(413, 'FILE_TOO_LARGE'),
    banner: en.studentLesson.tooLarge,
  },
  {
    name: 'a 500',
    answer: () => problem(500, 'INTERNAL_ERROR'),
    banner: en.studentLesson.sendFailed,
  },
  {
    name: 'a network failure',
    answer: () => Promise.reject(new TypeError('Failed to fetch')),
    banner: en.studentLesson.sendFailed,
  },
])(
  '[web-item-sort/R5-S8] $name shows the banner of the frame and marks nothing',
  async ({ answer, banner }) => {
    const held = pending()
    let puts = 0
    backend({ [PUT]: () => (puts++ === 0 ? answer() : held.promise) })
    open()
    await ready()
    fill()
    press(send())

    await screen.findByText(banner)
    expect([placed(0), placed(1)]).toEqual([
      ['cat', 'dog'],
      ['apple', 'pear'],
    ])
    expect(form().querySelectorAll('[aria-invalid]')).toHaveLength(0)
    if (banner === en.studentLesson.answerInvalid) {
      expect(
        screen.getByRole('button', { name: en.studentLesson.reload }),
      ).toBeTruthy()
    }

    // the banner clears when the next send starts
    await waitFor(() => expect(send().disabled).toBe(false))
    press(send())
    await waitFor(() => expect(screen.queryByText(banner)).toBeNull())
    held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))
    await waitFor(() => expect(send().disabled).toBe(false))
  },
)

test('[web-item-sort/R5-S8] a 409 is the locked state of the frame, with no banner, and marks nothing', async () => {
  backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') })
  open()
  await ready()
  fill()
  press(send())

  const line = await screen.findByText(en.studentLesson.locked)
  expect(screen.queryByRole('alert')).toBeNull()
  expect([placed(0), placed(1)]).toEqual([
    ['cat', 'dog'],
    ['apple', 'pear'],
  ])
  expect(form().querySelectorAll('[aria-invalid]')).toHaveLength(0)
  expect(within(form()).queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
})
