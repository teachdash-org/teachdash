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

// The student's lesson page sending a word-box answer and showing its result
// (web-item-word-box R5-S4 to R5-S7, R6-S1, R6-S3, R6-S5 and R6-S6, the page parts), over the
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

const content = {
  segments: [
    { type: 'text', text: 'I ' },
    { type: 'gap' },
    { type: 'text', text: ' to school and ' },
    { type: 'gap' },
    { type: 'text', text: ' home, ' },
    { type: 'gap' },
    { type: 'text', text: '.' },
  ],
  wordBox: ['go', 'go', 'ran', 'swim'],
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
              {
                id: 'i2',
                type: 'gap-fill-word-box',
                title: null,
                content,
              },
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

const boxButtons = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('form ul button'))
const gaps = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('form p button'))
const startAgain = () =>
  screen.getByRole('button', {
    name: /^(Start again|Начать заново)$/,
  }) as HTMLButtonElement
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  }) as HTMLButtonElement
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
const place = (slot: number, gap: number) => {
  press(boxButtons()[slot])
  press(gaps()[gap])
}
const fill = () => {
  place(0, 0)
  place(2, 1)
  place(1, 2)
}
const invalid = () => gaps().map((gap) => gap.getAttribute('aria-invalid'))
const messageIds = (gap: number) => gaps()[gap].getAttribute('aria-describedby')

async function ready() {
  await waitFor(() => expect(gaps()).toHaveLength(3))
  await act(async () => {})
}

test('[web-item-word-box/R5-S4] Send sends one word per gap, and only "Send" sends', async () => {
  backend()
  open()
  await ready()

  // every control of the View is a `type="button"`, and a press on one sends nothing
  fill()
  press(gaps()[2])
  press(startAgain())
  fill()
  const own = [...boxButtons(), ...gaps(), startAgain()]
  expect(own.map((button) => button.type)).toEqual(own.map(() => 'button'))
  expect(calls('PUT')).toHaveLength(0)

  // Tab visits the DOM order: the words, the gaps, "Start again", "Check"
  const form = document.querySelector('form')!
  expect(Array.from(form.querySelectorAll('button, [tabindex]'))).toEqual([
    ...own,
    send(),
  ])

  press(send())

  await waitFor(() => expect(reads()).toHaveLength(2))
  expect(calls('PUT')).toHaveLength(1)
  expect(String(calls('PUT')[0][0])).toBe(`/api/${PUT}`)
  expect(body()).toEqual({ answer: ['go', 'ran', 'go'] })
})

test.each([
  {
    ui: 'en',
    bundle: en,
    message: (n: number) => `Gap ${n}: select a word.`,
  },
  {
    ui: 'ru',
    bundle: ru,
    message: (n: number) => `Пропуск ${n}: выберите слово.`,
  },
])(
  '[web-item-word-box/R5-S5] Empty gaps stop the send, every one is marked, and a change of a gap clears its mark only, UI language $ui',
  async ({ ui, bundle, message }) => {
    await setUiLanguage(ui)
    backend()
    open()
    await ready()
    place(2, 1)
    const requests = fetchMock.mock.calls.length
    const name = gaps()[0].textContent

    press(send())

    const first = await screen.findByText(message(1))
    const third = screen.getByText(message(3))
    expect(screen.queryByText(message(2))).toBeNull()
    expect(invalid()).toEqual(['true', null, 'true'])
    expect(messageIds(0)).toBe(first.id)
    expect(messageIds(2)).toBe(third.id)
    expect(gaps()[0].textContent).toBe(name)
    expect(first.querySelector('svg')).not.toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    await waitForFocus(gaps()[0])
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(send().disabled).toBe(false)
    expect(send().textContent).toBe(bundle.studentLesson.check)

    // a press on a marked empty gap with nothing picked keeps the mark
    press(gaps()[2])
    expect(screen.getByText(message(3))).toBeTruthy()
    expect(document.body.textContent).toContain(
      bundle.items.wordBox.view.live.selectFirst,
    )

    // a pick clears nothing; filling gap 1 clears its mark only, also when emptied again
    press(boxButtons()[0])
    expect(invalid()).toEqual(['true', null, 'true'])
    press(gaps()[0])
    expect(invalid()).toEqual([null, null, 'true'])
    expect(screen.queryByText(message(1))).toBeNull()
    press(gaps()[0])
    expect(invalid()).toEqual([null, null, 'true'])

    // the next send marks both again, with the same codes and no banner
    press(send())
    await screen.findByText(message(1))
    expect(invalid()).toEqual(['true', null, 'true'])
    await waitForFocus(gaps()[0])
    expect(screen.queryByRole('alert')).toBeNull()

    // "Start again" empties gap 2, and the empty marked gaps stay marked
    press(startAgain())
    expect(invalid()).toEqual(['true', null, 'true'])
    expect(calls('PUT')).toHaveLength(0)
  },
)

test('[web-item-word-box/R5-S5] With all three gaps empty all three are marked', async () => {
  backend()
  open()
  await ready()
  press(send())
  await screen.findByText('Gap 3: select a word.')
  expect(invalid()).toEqual(['true', 'true', 'true'])
  expect(calls('PUT')).toHaveLength(0)
})

const everything = () => [...boxButtons(), ...gaps(), startAgain()]

test.each(['en', 'ru'])(
  '[web-item-word-box/R5-S6] While the PUT is held the View is disabled, one request is sent and focus comes back, UI language %s',
  async (ui) => {
    await setUiLanguage(ui)
    const held = pending()
    backend({ [PUT]: () => held.promise })
    const { container } = open()
    await ready()
    fill()
    press(boxButtons()[3])

    press(send())
    fireEvent.submit(container.querySelector('form')!)

    const sending = ui === 'en' ? 'Checking…' : 'Проверка…'
    await waitFor(() => expect(screen.getByText(sending)).toBeTruthy())
    expect(everything().every((button) => button.disabled)).toBe(true)
    expect(send().disabled).toBe(true)
    expect(boxButtons()[3].getAttribute('aria-pressed')).toBe('true')
    expect(gaps().map((gap) => gap.textContent!.split(': ')[1])).toEqual([
      'go',
      'ran',
      'go',
    ])
    expect(calls('PUT')).toHaveLength(1)

    held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))

    await waitFor(() => expect(send().disabled).toBe(false))
    expect(gaps().every((gap) => !gap.disabled)).toBe(true)
    expect(boxButtons()[3].disabled).toBe(false)
    expect(startAgain().disabled).toBe(false)
    await waitForFocus(send())
  },
)

test('[web-item-word-box/R5-S6] While the re-read is held the View stays disabled, and focus returns to the gap that had it', async () => {
  const held = pending()
  let read = 0
  backend({
    [`${LESSON}/answers`]: () =>
      read++ === 0 ? Response.json([]) : held.promise,
  })
  const { container } = open()
  await ready()
  fill()
  act(() => gaps()[0].focus())

  fireEvent.submit(container.querySelector('form')!)

  await waitFor(() => expect(reads()).toHaveLength(2))
  expect(everything().every((button) => button.disabled)).toBe(true)

  held.finish(Response.json([]))

  await waitFor(() => expect(gaps()[0].disabled).toBe(false))
  await waitForFocus(gaps()[0])
})

test('[web-item-word-box/R5-S6] With the stored answers failing the View and "Send" are held', async () => {
  backend({ [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await ready()
  await waitFor(() => expect(send().disabled).toBe(true))
  expect(everything().every((button) => button.disabled)).toBe(true)
  fireEvent.click(send())
  expect(calls('PUT')).toHaveLength(0)
})

const at = (index: number) => `answer[${index}]`
const invalidText = (n: number) =>
  `Gap ${n}: this word is not valid. Reload the lesson and select again.`

async function sendInto(answer: Handler) {
  backend({ [PUT]: answer })
  open()
  await ready()
  fill()
  press(send())
}

const refused = (errors: unknown) => () =>
  problem(400, 'VALIDATION_FAILED', errors)

test.each([
  { ui: 'en', text: invalidText },
  {
    ui: 'ru',
    text: (n: number) =>
      `Пропуск ${n}: это слово недопустимо. Загрузите урок заново и выберите снова.`,
  },
])(
  '[web-item-word-box/R5-S7] A 400 at a gap is shown at that gap, and "Start again" clears it, UI language $ui',
  async ({ ui, text }) => {
    await setUiLanguage(ui)
    await sendInto(
      refused([
        { field: at(0), code: 'INVALID_FORMAT' },
        { field: at(1), code: 'INVALID_TYPE' },
        { field: at(2), code: 'TOO_LONG' },
      ]),
    )

    await screen.findByText(text(1))
    expect(screen.getByText(text(2))).toBeTruthy()
    expect(screen.getByText(text(3))).toBeTruthy()
    expect(invalid()).toEqual(['true', 'true', 'true'])
    await waitForFocus(gaps()[0])
    expect(gaps()[0].textContent).toContain('go')

    press(startAgain())

    expect(invalid()).toEqual([null, null, null])
    expect(screen.queryByText(text(1))).toBeNull()
  },
)

test.each([
  {
    code: 'TOO_SHORT',
    message: `Gap 2: ${en.fieldErrors.TOO_SHORT}`,
  },
  { code: 'NO_SUCH_CODE', message: invalidText(2) },
])(
  '[web-item-word-box/R5-S7] A 400 with $code at a gap has its text, never the raw key',
  async ({ code, message }) => {
    await sendInto(refused([{ field: at(1), code }]))
    await screen.findByText(message)
    expect(invalid()).toEqual([null, 'true', null])
    expect(document.body.textContent).not.toContain('fieldErrors.')

    // the next send of the unchanged gap clears the mark and the message while it is held
    const held = pending()
    backend({ [PUT]: () => held.promise })
    press(send())
    await waitFor(() => expect(screen.queryByText(message)).toBeNull())
    expect(invalid()).toEqual([null, null, null])
    held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))
    await waitFor(() => expect(send().textContent).toBe(en.studentLesson.check))
  },
)

test.each([
  {
    name: '400 at answer',
    answer: refused([{ field: 'answer', code: 'TOO_SHORT' }]),
    banner: en.studentLesson.answerInvalid,
  },
  {
    name: '404',
    answer: () => problem(404, 'NOT_FOUND'),
    banner: en.studentLesson.sendFailed,
  },
  {
    name: '413',
    answer: () => problem(413, 'FILE_TOO_LARGE'),
    banner: en.studentLesson.tooLarge,
  },
  {
    name: '500',
    answer: () => problem(500, 'INTERNAL_ERROR'),
    banner: en.studentLesson.sendFailed,
  },
  {
    name: 'a network failure',
    answer: () => Promise.reject(new TypeError('Failed to fetch')),
    banner: en.studentLesson.sendFailed,
  },
])(
  '[web-item-word-box/R5-S7] $name shows the banner of the frame and marks no gap',
  async ({ answer, banner }) => {
    await sendInto(answer)

    await screen.findByText(banner)
    expect(invalid()).toEqual([null, null, null])
    expect(gaps().map((gap) => gap.textContent!.split(': ')[1])).toEqual([
      'go',
      'ran',
      'go',
    ])
    if (banner === en.studentLesson.answerInvalid) {
      expect(
        screen.getByRole('button', { name: en.studentLesson.reload }),
      ).toBeTruthy()
    }
    // the banner clears when the next send starts
    const held = pending()
    backend({ [PUT]: () => held.promise })
    press(send())
    await waitFor(() => expect(screen.queryByText(banner)).toBeNull())
  },
)

test('[web-item-word-box/R5-S7] 409 is the locked state of the frame, with no banner, and marks no gap', async () => {
  await sendInto(() => problem(409, 'HOMEWORK_LOCKED'))

  const line = await screen.findByText(en.studentLesson.locked)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(invalid()).toEqual([null, null, null])
  expect(gaps().map((gap) => gap.textContent!.split(': ')[1])).toEqual([
    'go',
    'ran',
    'go',
  ])
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
})

// The stored answer and its result (web-item-word-box R6-S1, R6-S3, R6-S5, R6-S6).
const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: ['go', 'ran', 'go'],
  marks: ['correct', 'correct', 'wrong'],
  acceptedAnswers: [['go'], ['ran'], ['swim']],
  itemChanged: false,
  ...extra,
})
const lesson =
  (...items: [string, unknown][]) =>
  () =>
    Response.json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Warm-up',
          items: items.map(([id, own]) => ({
            id,
            type: 'gap-fill-word-box',
            title: null,
            content: own,
          })),
        },
      ],
    })
const box = (gapCount: number, wordBox: string[]) => ({
  segments: Array.from({ length: gapCount }, () => [
    { type: 'text', text: 'A ' },
    { type: 'gap' },
  ]).flat(),
  wordBox,
})
const gapWords = () =>
  gaps().map((gap) => gap.textContent!.split(': ')[1] ?? '')
const usedWords = () => boxButtons().map((button) => button.disabled)
// What a control is described by: '' for a unit with no mark and no message.
const describedOf = (control: Element) =>
  (control.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join('')
    .trim()
const marks = () => gaps().map(describedOf)
const right = 'Correct'
const wrong = (answer: string) => `Not correct Right answer: ${answer}`
async function shownGaps(count: number) {
  await waitFor(() => expect(gaps()).toHaveLength(count))
  await act(async () => {})
}

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-word-box/R6-S1] A correct result marks each gap, with no rows, UI language $ui',
  async ({ ui, bundle }) => {
    await setUiLanguage(ui)
    backend({
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({ result: 'correct', marks: Array(3).fill('correct') }),
        ]),
    })
    const { container } = open()
    await ready()

    const form = container.querySelector('form')!
    const word = bundle.studentLesson.result.correct
    expect(form.querySelector('ol')).toBeNull()
    expect(marks()).toEqual([word, word, word])
    expect(gapWords()).toEqual(['go', 'ran', 'go'])
    expect(gaps().map((gap) => gap.getAttribute('aria-label'))).toEqual([
      null,
      null,
      null,
    ])
    expect(
      within(form)
        .getAllByText(word)
        .filter((node) => !node.hasAttribute('lang')),
    ).toHaveLength(1)
    expect(form.querySelectorAll('p [tabindex]')).toHaveLength(0)
  },
)

const markedFour = () =>
  stored({
    answer: ['go', 'go', null, '  '],
    marks: ['correct', 'wrong', 'wrong', 'wrong'],
    acceptedAnswers: [['go'], ['ran'], ['go'], ['**swim**']],
  })
const four = () => lesson(['i2', box(4, ['go', 'go', 'go', 'ran', '**swim**'])])

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-word-box/R6-S2] A wrong result marks each gap and gives the right answer after a wrong one, UI language $ui',
  async ({ ui, bundle }) => {
    await setUiLanguage(ui)
    backend({
      [LESSON]: four(),
      [`${LESSON}/answers`]: () => Response.json([markedFour()]),
    })
    const { container } = open()
    await shownGaps(4)
    const bad = bundle.studentLesson.result.wrong
    const line = (answer: string) =>
      `${bad} ${bundle.items.wordBox.result.rightAnswer.replace('{{answer}}', answer)}`

    expect(container.querySelector('ol')).toBeNull()
    expect(marks()).toEqual([
      bundle.studentLesson.result.correct,
      line('ran'),
      line('go'),
      '',
    ])
    expect(gapWords()).toEqual(['go', 'go', '', ''])
    expect(screen.getByText(bundle.studentLesson.previousResult)).toBeTruthy()
    // the right answer is plain text in the content language
    expect(container.querySelector('p strong, p b')).toBeNull()
    // the description of gap 2 follows its button directly
    const second = gaps()[1].parentElement!.nextElementSibling!
    expect(second.id).toBe(gaps()[1].getAttribute('aria-describedby'))
    expect(
      second.querySelector(':scope > span:last-child > [lang="en"]')
        ?.textContent,
    ).toBe('ran')
  },
)

test('[web-item-word-box/R6-S3] After a result the View stays editable, the marks of changed gaps go and a new send replaces them', async () => {
  let held = pending()
  let count = 0
  backend({
    [LESSON]: four(),
    [`${LESSON}/answers`]: () => {
      count += 1
      return Response.json([
        count === 1
          ? markedFour()
          : stored({
              answer: ['go', 'ran', 'go', '**swim**'],
              marks: Array(4).fill('correct'),
              acceptedAnswers: [['go'], ['ran'], ['go'], ['**swim**']],
            }),
      ])
    },
    [PUT]: () => held.promise,
  })
  const { container } = open()
  await shownGaps(4)
  const before = [right, wrong('ran'), wrong('go'), '']
  expect(marks()).toEqual(before)
  const live = () =>
    Array.from(
      container.querySelectorAll('[role="status"]'),
      (node) => node.textContent,
    ).filter((text) => /correct/i.test(text ?? ''))
  expect(live()).toEqual([])

  // gap 2 emptied, then "ran" in it, "go" in gap 3 and "**swim**" in gap 4
  press(gaps()[1])
  expect(marks()).toEqual([right, '', wrong('go'), ''])
  place(3, 1)
  place(1, 2)
  expect(marks()).toEqual([right, '', '', ''])
  place(4, 3)

  expect(marks()).toEqual([right, '', '', ''])
  expect(screen.getByText('Not correct', { selector: 'p > span' })).toBeTruthy()
  expect(live()).toEqual([])
  expect(send().textContent).toBe(en.studentLesson.check)
  expect(send().disabled).toBe(false)
  expect(calls('PUT')).toHaveLength(0)

  press(send())
  await waitFor(() => expect(calls('PUT')).toHaveLength(1))
  expect(body()).toEqual({ answer: ['go', 'ran', 'go', '**swim**'] })
  expect(container.querySelector('div[aria-busy="true"]')).not.toBeNull()
  expect(marks()).toEqual([right, '', '', ''])

  held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))

  await waitFor(() => expect(marks()).toEqual(Array(4).fill(right)))
  const word = en.studentLesson.result.wrong
  await waitFor(() => expect(live()).toEqual([word]))

  // the same result word is announced again: the next send empties the region first
  held = pending()
  press(send())
  await waitFor(() => expect(live()).toEqual([]))
  held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))
  await waitFor(() => expect(live()).toEqual([word]))
})

test('[web-item-word-box/R6-S9] A gap keeps its mark only while it holds the checked word', async () => {
  backend({
    [LESSON]: lesson(['i2', box(2, ['go', 'go', 'ran'])]),
    [`${LESSON}/answers`]: () =>
      Response.json([
        stored({
          answer: ['go', 'ran'],
          marks: ['correct', 'wrong'],
          acceptedAnswers: [['go'], ['go']],
        }),
      ]),
  })
  open()
  await shownGaps(2)
  expect(marks()).toEqual([right, wrong('go')])

  press(gaps()[0])
  expect(marks()).toEqual(['', wrong('go')])
  expect(document.activeElement).toBe(gaps()[0])
  // the other "go" of the box
  place(1, 0)
  expect(marks()).toEqual([right, wrong('go')])
  expect(document.activeElement).toBe(boxButtons()[0])

  press(gaps()[1])
  expect(marks()).toEqual([right, ''])
  expect(document.activeElement).toBe(gaps()[1])
  place(0, 1)
  expect(marks()).toEqual([right, ''])
  expect(document.activeElement).toBe(boxButtons()[2])
  press(gaps()[1])
  place(2, 1)
  expect(marks()).toEqual([right, wrong('go')])
  expect(document.activeElement).toBe(boxButtons()[0])
})

test('[web-item-word-box/R6-S9] A gap with a server error shows no mark, the other keeps its own', async () => {
  backend({
    [LESSON]: lesson(['i2', box(2, ['go', 'go', 'ran'])]),
    [`${LESSON}/answers`]: () =>
      Response.json([
        stored({
          answer: ['go', 'ran'],
          marks: ['correct', 'wrong'],
          acceptedAnswers: [['go'], ['go']],
        }),
      ]),
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[0]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await shownGaps(2)

  press(send())

  await screen.findByText(invalidText(1))
  expect(marks()).toEqual([invalidText(1), wrong('go')])
  await waitForFocus(gaps()[0])
})

test('[web-item-word-box/R6-S5] A reload shows the stored words and the result, the other item shows none', async () => {
  const own = box(3, ['go', 'went', 'go'])
  const two = lesson(['i2', own], ['i3', own])
  backend({
    [LESSON]: two,
    [`${LESSON}/answers`]: () =>
      Response.json([
        stored({
          answer: ['go', null, 'go'],
          marks: ['correct', 'wrong', 'correct'],
          acceptedAnswers: [['go'], ['went'], ['go']],
        }),
      ]),
  })
  open()
  await shownGaps(6)

  expect(gapWords()).toEqual(['go', '', 'go', '', '', ''])
  expect(usedWords()).toEqual([true, false, true, false, false, false])
  expect(marks()).toEqual([right, wrong('went'), right, '', '', ''])
  expect(calls('PUT')).toHaveLength(0)
  cleanup()

  backend({ [LESSON]: two })
  open()
  await shownGaps(6)
  expect(gapWords()).toEqual(['', '', '', '', '', ''])
  expect(marks()).toEqual(Array(6).fill(''))
  cleanup()

  backend({
    [LESSON]: two,
    [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await shownGaps(6)
  await waitFor(() => expect(gaps().every((gap) => gap.disabled)).toBe(true))
  const buttons = screen.getAllByRole('button', {
    name: en.studentLesson.check,
  })
  expect(buttons).toHaveLength(2)
  expect(buttons.every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
})

const changed = (answer: string[]) =>
  stored({
    answer,
    itemChanged: true,
    marks: ['correct', 'wrong'],
    acceptedAnswers: [['go'], ['ran']],
  })

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-word-box/R6-S6] A changed item shows the note, no rows and no marks, and a new send marks the gaps, UI language $ui',
  async ({ ui, bundle }) => {
    await setUiLanguage(ui)
    let read = 0
    backend({
      [LESSON]: lesson(['i2', box(2, ['go', 'run'])]),
      [`${LESSON}/answers`]: () =>
        Response.json([
          read++ === 0
            ? changed(['go', 'ran'])
            : stored({
                answer: ['go', 'run'],
                marks: ['correct', 'correct'],
                acceptedAnswers: [['go'], ['run']],
              }),
        ]),
    })
    const { container } = open()
    await shownGaps(2)

    const note = screen.getByText(bundle.studentLesson.itemChanged)
    const result = screen.getByText(bundle.studentLesson.result.wrong)
    expect(
      note.compareDocumentPosition(result) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(container.querySelector('ol')).toBeNull()
    expect(gapWords()).toEqual(['go', ''])
    expect(marks()).toEqual(['', ''])

    place(1, 1)
    press(send())

    const word = bundle.studentLesson.result.correct
    await waitFor(() => expect(marks()).toEqual([word, word]))
    expect(body()).toEqual({ answer: ['go', 'run'] })
    expect(screen.queryByText(bundle.studentLesson.itemChanged)).toBeNull()
  },
)

test('[web-item-word-box/R6-S6] With another number of gaps the words still in the box are kept', async () => {
  backend({
    [LESSON]: lesson(['i2', box(3, ['go', 'run', 'x'])]),
    [`${LESSON}/answers`]: () => Response.json([changed(['go', 'ran'])]),
  })
  const { container } = open()
  await shownGaps(3)

  expect(screen.getByText(en.studentLesson.itemChanged)).toBeTruthy()
  expect(container.querySelector('ol')).toBeNull()
  expect(gapWords()).toEqual(['go', '', ''])
  expect(marks()).toEqual(['', '', ''])
})
