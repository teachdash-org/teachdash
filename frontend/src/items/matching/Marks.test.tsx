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
import { waitForFocus } from '../../test-focus'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page sending a matching answer: the marks, the messages and the busy
// state (web-item-matching R5-S3 to R5-S7 and R5-S9, the component parts), over the application
// registry and a stubbed backend.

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
  left: ['apple', 'dog', 'house', 'tree'],
  right: ['дерево', 'дом', 'собака', 'яблоко'],
}
const three = {
  left: ['apple', 'dog', 'house'],
  right: ['дом', 'яблоко', 'собака'],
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

function backend(
  extra: Record<string, Handler> = {},
  itemContent: unknown = content,
) {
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
              { id: 'i2', type: 'matching', title: null, content: itemContent },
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

// An item by its text, with or without its pair suffix.
const item = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}(, .+)?$`) })
const press = (name: string) => fireEvent.click(item(name))
const pair = (left: string, right: string) => {
  press(left)
  press(right)
}
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  })
const items = () =>
  within(document.querySelector('form')!)
    .getAllByRole('list')
    .flatMap((list) => Array.from(list.querySelectorAll('button')))
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
const body = (call: unknown[]) =>
  JSON.parse((call[1] as RequestInit).body as string)
async function ready() {
  await screen.findByRole('button', { name: /^apple(, .+)?$/ })
  await act(async () => {})
}
// "Check" is pressed from the keyboard: focus on it, then Space as a click.
function pressSend() {
  const button = send()
  button.focus()
  fireEvent.click(button)
}
// The message that an item's `aria-describedby` names.
const described = (button: HTMLElement) =>
  (button.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? null)
const statuses = () => screen.getAllByRole('status').map((s) => s.textContent)

test.each([
  { ui: 'en', message: 'Pair this item.', tail: 'пара' },
  { ui: 'ru', message: 'Выберите пару для этого элемента.', tail: 'пара' },
])(
  '[web-item-matching/R5-S3] Unpaired left items stop the send and every one is marked, UI language $ui',
  async ({ ui, message }) => {
    await setUiLanguage(ui)
    backend()
    open()
    await ready()
    pair('apple', 'яблоко')
    press('дом')
    const requests = fetchMock.mock.calls.length
    const before = statuses()

    pressSend()

    const messages = await screen.findAllByText(message)
    expect(messages).toHaveLength(3)
    for (const name of ['dog', 'house', 'tree']) {
      expect(item(name).getAttribute('aria-invalid')).toBe('true')
      expect(described(item(name))).toEqual([message])
      // the message stands inside the item's own list entry, under the button
      const entry = item(name).closest('li')!
      expect(
        entry.contains(
          document.getElementById(item(name).getAttribute('aria-describedby')!),
        ),
      ).toBe(true)
      expect(entry.querySelector('[role="alert"]')).toBeNull()
      expect(entry.querySelector('svg')).toBeTruthy()
    }
    expect(item('apple').getAttribute('aria-invalid')).toBeNull()
    expect(item('apple').getAttribute('aria-describedby')).toBeNull()
    // no right item is marked
    expect(item('дом').getAttribute('aria-invalid')).toBeNull()
    await waitForFocus(item('dog'))
    // no request, no banner, Check idle and enabled, no live write; the pairs and the pick stay
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(screen.queryByRole('alert')).toBeNull()
    expect((send() as HTMLButtonElement).disabled).toBe(false)
    expect(send().textContent).toBe(ui === 'en' ? 'Check' : 'Проверить')
    expect(statuses()).toEqual(before)
    expect(item('apple').textContent).toContain('1')
    expect(item('дом').getAttribute('aria-pressed')).toBe('true')
  },
)

test('[web-item-matching/R5-S3] With nothing paired and "dog" pending all four are marked, "dog" keeps its pressed state', async () => {
  backend()
  open()
  await ready()
  press('dog')

  pressSend()

  await screen.findAllByText('Pair this item.')
  expect(
    items()
      .slice(0, 4)
      .map((button) => button.getAttribute('aria-invalid')),
  ).toEqual(['true', 'true', 'true', 'true'])
  expect(item('dog').getAttribute('aria-pressed')).toBe('true')
  await waitForFocus(item('apple'))
  expect(puts()).toHaveLength(0)
})

test('[web-item-matching/R5-S4] A change of an item pair clears its mark only, and the next send checks everything again', async () => {
  backend()
  open()
  await ready()
  pair('apple', 'яблоко')
  pressSend()
  await screen.findAllByText('Pair this item.')
  expect(screen.getAllByText('Pair this item.')).toHaveLength(3)

  // pairing "dog" clears its mark and message only
  pair('dog', 'собака')
  expect(item('dog').getAttribute('aria-invalid')).toBeNull()
  expect(item('dog').getAttribute('aria-describedby')).toBeNull()
  expect(screen.getAllByText('Pair this item.')).toHaveLength(2)
  expect(item('house').getAttribute('aria-invalid')).toBe('true')
  expect(item('tree').getAttribute('aria-invalid')).toBe('true')

  // making "house" pending is not a change of its pair
  press('house')
  expect(item('house').getAttribute('aria-pressed')).toBe('true')
  expect(item('house').getAttribute('aria-invalid')).toBe('true')
  expect(screen.getAllByText('Pair this item.')).toHaveLength(2)
  expect(puts()).toHaveLength(0)

  // the second send marks both again, focus on "house"
  pressSend()
  await waitFor(() =>
    expect(screen.getAllByText('Pair this item.')).toHaveLength(2),
  )
  expect(item('house').getAttribute('aria-invalid')).toBe('true')
  await waitForFocus(item('house'))
  expect(puts()).toHaveLength(0)

  // a pair made and undone is marked again at the next send, with the same codes
  press('dog')
  expect(item('dog').getAttribute('aria-invalid')).toBeNull()
  pressSend()
  await waitFor(() =>
    expect(item('dog').getAttribute('aria-invalid')).toBe('true'),
  )
  expect(item('dog').closest('li')!.textContent).toContain('Pair this item.')
  await waitForFocus(item('dog'))

  // the whole pairing sends the right text of each left item in the left order
  pair('dog', 'собака')
  pair('house', 'дом')
  pair('tree', 'дерево')
  pressSend()
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(body(puts()[0])).toEqual({
    answer: ['яблоко', 'собака', 'дом', 'дерево'],
  })
})

test('[web-item-matching/R5-S4] A message that came from a 400 goes as soon as the pair of its item changes, also when its partner is pressed', async () => {
  backend(
    {
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[0]', code: 'INVALID_FORMAT' },
          { field: 'answer[2]', code: 'INVALID_TYPE' },
        ]),
    },
    three,
  )
  open()
  await ready()
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  pair('house', 'дом')
  fireEvent.click(send())
  await screen.findAllByText(/This match is not valid/)
  expect(item('apple').getAttribute('aria-invalid')).toBe('true')

  // its right partner is pressed: the pair is undone, the mark, message and badge go
  press('яблоко')

  expect(item('apple').getAttribute('aria-invalid')).toBeNull()
  expect(item('apple').getAttribute('aria-describedby')).toBeNull()
  expect(item('apple').textContent).toBe('apple')
  expect(screen.getAllByText(/This match is not valid/)).toHaveLength(1)
  expect(item('house').getAttribute('aria-invalid')).toBe('true')
})

test('[web-item-matching/R5-S5] While the PUT is held the items are disabled and one request is sent', async () => {
  const held = pending()
  backend({ [PUT]: () => held.promise as unknown as Response }, three)
  const { container } = open()
  await ready()
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  pair('house', 'дом')
  send().focus()

  fireEvent.click(send())
  fireEvent.submit(container.querySelector('form')!)

  await waitFor(() => expect(screen.getByText('Checking…')).toBeTruthy())
  expect(send().getAttribute('aria-busy')).toBe('true')
  expect(items()).toHaveLength(6)
  expect(items().every((button) => button.disabled)).toBe(true)
  // each keeps its badge and a paired item has no aria-pressed
  for (const button of items()) {
    expect(button.querySelector('[aria-hidden="true"]')).toBeTruthy()
    expect(button.hasAttribute('aria-pressed')).toBe(false)
  }
  expect((send() as HTMLButtonElement).disabled).toBe(true)
  expect(puts()).toHaveLength(1)

  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() => expect(send().textContent).toBe('Check'))
  expect(items().every((button) => !button.disabled)).toBe(true)
  await waitForFocus(send())
  expect(item('apple').textContent).toContain('1')
})

test('[web-item-matching/R5-S5] A submit from an item gives focus back to that item once it is enabled', async () => {
  const held = pending()
  backend({ [PUT]: () => held.promise as unknown as Response }, three)
  const { container } = open()
  await ready()
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  pair('house', 'дом')
  item('dog').focus()

  fireEvent.submit(container.querySelector('form')!)
  await waitFor(() => expect(item('dog')).toHaveProperty('disabled', true))
  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))

  await waitFor(() => expect(item('dog')).toHaveProperty('disabled', false))
  await waitForFocus(item('dog'))
})

test('[web-item-matching/R5-S5] A failed answers read holds every item and Send', async () => {
  backend(
    { [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR') },
    three,
  )
  open()
  await screen.findByRole('button', { name: /^apple/ })
  await waitFor(() =>
    expect(items().every((button) => button.disabled)).toBe(true),
  )
  expect((send() as HTMLButtonElement).disabled).toBe(true)
  expect(send().textContent).toBe('Check')
  fireEvent.click(send())
  expect(puts()).toHaveLength(0)
})

test('[web-item-matching/R5-S5] An item pressed while the item shows its result is enabled and editable', async () => {
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          {
            itemId: 'i2',
            result: 'wrong',
            answer: ['яблоко', null, 'дом'],
            marks: ['correct', 'wrong', 'correct'],
            acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
            itemChanged: false,
          },
        ]),
    },
    three,
  )
  open()
  await ready()
  expect(items().every((button) => !button.disabled)).toBe(true)
  press('dog')
  expect(item('dog').getAttribute('aria-pressed')).toBe('true')
})

test.each([
  {
    ui: 'en',
    invalid:
      'This match is not valid. Reload the lesson and pair this item again.',
  },
  {
    ui: 'ru',
    invalid:
      'Эта пара недопустима. Загрузите урок заново и снова выберите пару.',
  },
])(
  '[web-item-matching/R5-S6] A 400 at a left item is shown at that item, UI language $ui',
  async ({ ui, invalid }) => {
    await setUiLanguage(ui)
    backend(
      {
        [PUT]: () =>
          problem(400, 'VALIDATION_FAILED', [
            { field: 'answer[0]', code: 'INVALID_FORMAT' },
            { field: 'answer[2]', code: 'INVALID_TYPE' },
          ]),
      },
      three,
    )
    open()
    await ready()
    pair('apple', 'яблоко')
    pair('dog', 'собака')
    pair('house', 'дом')

    fireEvent.click(send())

    await screen.findAllByText(invalid)
    expect(screen.getAllByText(invalid)).toHaveLength(2)
    expect(item('apple').getAttribute('aria-invalid')).toBe('true')
    expect(item('house').getAttribute('aria-invalid')).toBe('true')
    expect(item('dog').getAttribute('aria-invalid')).toBeNull()
    expect(described(item('apple'))).toEqual([invalid])
    await waitForFocus(item('apple'))
    // the pairs stay and no banner is drawn
    expect(item('dog').textContent).toContain('2')
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-item-matching/R5-S6] Another code reads the field message alone, an unknown code the not-valid text, never the key', async () => {
  backend(
    {
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[1]', code: 'TOO_LONG' },
        ]),
    },
    three,
  )
  open()
  await ready()
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  pair('house', 'дом')
  fireEvent.click(send())
  const message = await screen.findByText(en.fieldErrors.TOO_LONG)
  expect(described(item('dog'))).toEqual([en.fieldErrors.TOO_LONG])
  expect(message.textContent).toBe(en.fieldErrors.TOO_LONG)
  cleanup()
  fetchMock.mockReset()

  backend(
    {
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[1]', code: 'NO_SUCH_CODE' },
        ]),
    },
    three,
  )
  open()
  await ready()
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  pair('house', 'дом')
  fireEvent.click(send())
  await screen.findByText(
    'This match is not valid. Reload the lesson and pair this item again.',
  )
  expect(screen.queryByText(/NO_SUCH_CODE|fieldErrors/)).toBeNull()
})

test('[web-item-matching/R5-S6] A 400 at the answer is the changed-item banner and marks no item', async () => {
  const runs = [
    [{ field: 'answer', code: 'TOO_SHORT' }],
    [
      { field: 'answer', code: 'TOO_LONG' },
      { field: 'answer[0]', code: 'INVALID_FORMAT' },
    ],
  ]
  for (const errors of runs) {
    backend({ [PUT]: () => problem(400, 'VALIDATION_FAILED', errors) }, three)
    const view = open()
    await ready()
    pair('apple', 'яблоко')
    pair('dog', 'собака')
    pair('house', 'дом')
    send().focus()

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
    expect(
      within(alert.closest('form')!).getByRole('button', { name: 'Reload' }),
    ).toBeTruthy()
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(document.activeElement).toBe(send())
    expect(item('dog').textContent).toContain('2')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-item-matching/R5-S6] A 400 at an item past the left count marks nothing; the marks are cleared when the next send starts', async () => {
  let at = 'answer[5]'
  backend(
    {
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: at, code: 'INVALID_FORMAT' },
        ]),
    },
    three,
  )
  open()
  await ready()
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  pair('house', 'дом')
  send().focus()

  fireEvent.click(send())

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentLesson.sendFailed)
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(document.activeElement).toBe(send())

  at = 'answer[1]'
  fireEvent.click(send())
  await screen.findByText(/^This match is not valid/)
  expect(item('dog').getAttribute('aria-invalid')).toBe('true')
  const held = pending()
  backend({ [PUT]: () => held.promise as unknown as Response }, three)
  fireEvent.click(send())
  await waitFor(() => expect(screen.queryByText(/not valid/)).toBeNull())
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() => expect(send().textContent).toBe('Check'))
})

test('[web-item-matching/R5-S7] A locked answer, a too large body and any other failure are the frame banners', async () => {
  // the 409 run is the locked state of web-student-content R8-S8, with no banner
  {
    backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') }, three)
    const view = open()
    await ready()
    pair('apple', 'яблоко')
    pair('dog', 'собака')
    pair('house', 'дом')
    send().focus()

    fireEvent.click(send())

    const line = await screen.findByText(en.studentLesson.locked)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(item('dog').textContent).toContain('2')
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
    expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
    view.unmount()
    fetchMock.mockReset()
  }
  const runs: [Handler, string][] = [
    [() => problem(413, 'FILE_TOO_LARGE'), en.studentLesson.tooLarge],
    [() => problem(500, 'INTERNAL_ERROR'), en.studentLesson.sendFailed],
    [
      () => Promise.reject(new TypeError('network')) as never,
      en.studentLesson.sendFailed,
    ],
  ]
  for (const [reply, text] of runs) {
    backend({ [PUT]: reply }, three)
    const view = open()
    await ready()
    pair('apple', 'яблоко')
    pair('dog', 'собака')
    pair('house', 'дом')
    send().focus()

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(item('dog').textContent).toContain('2')
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(document.activeElement).toBe(send())

    // the banner clears when the next send starts
    const held = pending()
    backend({ [PUT]: () => held.promise as unknown as Response }, three)
    fireEvent.click(send())
    await waitFor(() => expect(screen.queryByText(text)).toBeNull())
    held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
    await waitFor(() => expect(send().textContent).toBe('Check'))
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-item-matching/R5-S7] A 404 on send and a 404 on the re-read show the not-available state, focus on the heading', async () => {
  let loads = 0
  backend(
    {
      [LESSON]: () => {
        loads += 1
        if (loads > 1) return problem(404, 'NOT_FOUND')
        return Response.json({
          id: '5',
          title: 'Greetings',
          parts: [
            {
              id: 'p1',
              title: 'Warm-up',
              items: [
                { id: 'i2', type: 'matching', title: null, content: three },
              ],
            },
          ],
        })
      },
      [PUT]: () => problem(404, 'NOT_FOUND'),
    },
    three,
  )
  open()
  await ready()
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  pair('house', 'дом')
  send().focus()

  fireEvent.click(send())

  await screen.findByText(en.studentLesson.notFound)
  await waitForFocus(screen.getByRole('heading', { level: 1 }))
  expect(screen.queryAllByRole('button', { name: 'apple' })).toHaveLength(0)
})

test('[web-item-matching/R5-S7] A 404 on send and a 200 on the re-read show the could-not-be-sent banner, the pairs stay and focus is on Send', async () => {
  let loads = 0
  backend(
    {
      [LESSON]: () => {
        loads += 1
        return Response.json({
          id: '5',
          title: 'Greetings',
          parts: [
            {
              id: 'p1',
              title: 'Warm-up',
              items: [
                { id: 'i2', type: 'matching', title: null, content: three },
              ],
            },
          ],
        })
      },
      [PUT]: () => problem(404, 'NOT_FOUND'),
    },
    three,
  )
  open()
  await ready()
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  pair('house', 'дом')
  send().focus()

  fireEvent.click(send())

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentLesson.sendFailed)
  expect(loads).toBeGreaterThan(1)
  expect(screen.queryByText(en.studentLesson.notFound)).toBeNull()
  expect(item('dog').textContent).toContain('2')
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  await waitForFocus(send())
})

test('[web-item-matching/R5-S7] A corrupt item with no left item shows the form, Send posts an empty answer and a 400 at the answer is the banner', async () => {
  backend(
    {
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer', code: 'TOO_LONG' },
        ]),
    },
    { left: [], right: [] },
  )
  open()
  await screen.findByText(en.items.editor.preview.empty)
  await act(async () => {})
  expect(document.querySelectorAll('form')).toHaveLength(1)

  fireEvent.click(send())

  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(body(puts()[0])).toEqual({ answer: [] })
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
})

test('[web-item-matching/R5-S9] A marked item reads its state and its message through aria-describedby, as a button with no role change', async () => {
  backend(
    {
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[2]', code: 'INVALID_FORMAT' },
        ]),
    },
    three,
  )
  open()
  await ready()
  pair('apple', 'яблоко')
  pressSend()
  await screen.findAllByText('Pair this item.')

  // marked by the check: a native button, no role attribute, described by its message
  const dog = item('dog')
  expect(dog.tagName).toBe('BUTTON')
  expect(dog.hasAttribute('role')).toBe(false)
  expect(dog.getAttribute('type')).toBe('button')
  expect(dog.getAttribute('aria-invalid')).toBe('true')
  expect(described(dog)).toEqual(['Pair this item.'])
  expect(document.querySelectorAll('[role="alert"]')).toHaveLength(0)

  // the other marked item by a 400
  pair('dog', 'собака')
  pair('house', 'дом')
  fireEvent.click(send())
  await screen.findByText(/This match is not valid/)
  const house = item('house')
  expect(house.getAttribute('aria-invalid')).toBe('true')
  expect(described(house)).toEqual([
    'This match is not valid. Reload the lesson and pair this item again.',
  ])
  expect(house.hasAttribute('role')).toBe(false)
  // Tab order: the items, then Check; the messages are no tab stop
  const form = house.closest('form')!
  expect(
    Array.from(form.querySelectorAll('[tabindex]')).filter(
      (element) => !(element instanceof HTMLButtonElement),
    ),
  ).toHaveLength(0)
  expect(form.querySelectorAll('p[id] button')).toHaveLength(0)
})
