import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page with a type or pick item of the picture labels type in the answer
// frame (web-item-label-pictures R5-S3 to R5-S8, the page parts), over the application registry
// and a stubbed backend.

const fetchMock = vi.fn()

beforeEach(() => {
  // the first render of the whole app is slow on a loaded machine
  configure({ asyncUtilTimeout: 5000 })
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

type Mode = 'type' | 'pick'

const content = (mode: Mode, count = 3) => ({
  mode,
  pictures: [
    { url: '/api/media/m1' },
    { url: '/api/media/m2' },
    { url: '/api/media/m3' },
  ].slice(0, count),
  ...(mode === 'type' ? {} : { labels: ['dog', 'bird', 'Fox', 'cat'] }),
})

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

const problem = (
  status: number,
  code: string,
  errors?: { field: string; code: string }[],
) =>
  new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

type Handler = () => Response | Promise<Response>

function backend(
  body: unknown,
  extra: Record<string, Handler> = {},
  lesson?: Handler,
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
          instructionLanguage: 'en',
          targetLanguage: null,
        },
      ]),
    [LESSON]:
      lesson ??
      (() =>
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
                  type: 'label-pictures',
                  title: null,
                  content: body,
                },
              ],
            },
          ],
        })),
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

const send = () =>
  screen.getByRole('button', {
    name: /^((Check|Checking…|Проверить|Проверка…))$/,
  })
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
const bodyOf = (call: unknown[]) =>
  JSON.parse((call[1] as RequestInit).body as string)
const ready = async () => {
  await screen.findByRole('button', { name: 'Check' })
  await act(async () => {})
}
const boxes = () => screen.getAllByRole('textbox') as HTMLInputElement[]
const selects = () => screen.getAllByRole('combobox') as HTMLSelectElement[]
const choose = (select: HTMLSelectElement, text: string) =>
  fireEvent.change(select, {
    target: {
      value: Array.from(select.options).find(
        (option) => option.textContent === text,
      )!.value,
    },
  })
const fill = (mode: Mode, texts: string[]) =>
  texts.forEach((text, at) =>
    mode === 'type'
      ? fireEvent.change(boxes()[at], { target: { value: text } })
      : choose(selects()[at], text),
  )
const controls = (mode: Mode) => (mode === 'type' ? boxes() : selects())
const marked = () =>
  Array.from(document.querySelectorAll('[aria-invalid="true"]'))
const alert = () => document.querySelector('[role="alert"]')

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-label-pictures/R5-S3] A refused Check marks every unlabelled picture and focuses the first, no request, $ui',
  async ({ ui, bundle }) => {
    await setUiLanguage(ui)
    backend(content('type'))
    open()
    await screen.findByRole('button', { name: bundle.studentLesson.check })
    await act(async () => {})
    fireEvent.change(boxes()[0], { target: { value: 'cat' } })
    fireEvent.change(boxes()[2], { target: { value: '  ' } })
    send().focus()

    fireEvent.click(send())
    await waitFor(() => expect(marked()).toHaveLength(2))

    expect(puts()).toHaveLength(0)
    expect(marked()).toEqual([boxes()[1], boxes()[2]])
    expect(document.activeElement).toBe(boxes()[1])
    expect(
      screen.getAllByText(bundle.items.labelPictures.unitErrors.REQUIRED),
    ).toHaveLength(2)
    expect((send() as HTMLButtonElement).disabled).toBe(false)
    expect(alert()).toBeNull()
    expect(boxes().map((box) => box.value)).toEqual(['cat', '', '  '])
  },
)

test('[web-item-label-pictures/R5-S3] A pick item with a stored text outside the pool is refused at that picture', async () => {
  backend(content('pick'), {
    [`${LESSON}/answers`]: () =>
      Response.json([
        {
          itemId: 'i2',
          result: 'wrong',
          answer: ['cat', 'zebra', 'Fox'],
          marks: ['correct', 'wrong', 'correct'],
          acceptedAnswers: [['cat'], ['dog'], ['Fox']],
          itemChanged: false,
        },
      ]),
  })
  open()
  await ready()
  expect(
    selects().map((select) => select.selectedOptions[0].textContent),
  ).toEqual(['cat', 'Choose', 'Fox'])
  fireEvent.click(send())
  await waitFor(() => expect(marked()).toHaveLength(1))
  expect(marked()).toEqual([selects()[1]])
  expect(puts()).toHaveLength(0)
})

test('[web-item-label-pictures/R5-S4] The next send checks everything again and the repaired text is sent', async () => {
  backend(content('type'))
  open()
  await ready()
  fill('type', ['cat'])
  fireEvent.click(send())
  await waitFor(() => expect(marked()).toHaveLength(2))
  fireEvent.change(boxes()[1], { target: { value: 'dog' } })
  expect(marked()).toEqual([boxes()[2]])
  expect(puts()).toHaveLength(0)
  fireEvent.click(send())
  await waitFor(() => expect(document.activeElement).toBe(boxes()[2]))
  expect(marked()).toEqual([boxes()[2]])
  expect(puts()).toHaveLength(0)
  fireEvent.change(boxes()[2], { target: { value: 'fox' } })
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(bodyOf(puts()[0])).toEqual({ answer: ['cat', 'dog', 'fox'] })
})

test('[web-item-label-pictures/R5-S5] A text of 101 letters stops the send and is marked, 100 letters is sent', async () => {
  backend(content('type', 2))
  open()
  await ready()
  fill('type', ['a'.repeat(101), 'b'.repeat(100)])
  fireEvent.click(send())
  await waitFor(() => expect(marked()).toHaveLength(1))
  expect(puts()).toHaveLength(0)
  expect(marked()).toEqual([boxes()[0]])
  expect(document.activeElement).toBe(boxes()[0])
  screen.getByText('The label is longer than 100 characters. Shorten it.')
  expect(boxes()[0].value).toHaveLength(101)
  fireEvent.change(boxes()[0], { target: { value: 'a'.repeat(100) } })
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
})

const invalidText = en.items.labelPictures.unitErrors.invalid

test.each(['type', 'pick'] as const)(
  '[web-item-label-pictures/R5-S6] A 400 at two pictures marks them with the not-valid text and focuses the first, %s',
  async (mode) => {
    backend(content(mode), {
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[0]', code: 'INVALID_FORMAT' },
          { field: 'answer[2]', code: 'INVALID_TYPE' },
        ]),
    })
    open()
    await ready()
    fill(mode, ['cat', 'dog', 'Fox'])
    send().focus()
    fireEvent.click(send())
    await waitFor(() => expect(marked()).toHaveLength(2))
    expect(marked()).toEqual([controls(mode)[0], controls(mode)[2]])
    expect(screen.getAllByText(invalidText)).toHaveLength(2)
    expect(document.activeElement).toBe(controls(mode)[0])
    expect(alert()).toBeNull()
    expect(
      mode === 'type'
        ? boxes().map((box) => box.value)
        : selects().map((s) => s.selectedOptions[0].textContent),
    ).toEqual(['cat', 'dog', 'Fox'])
  },
)

test('[web-item-label-pictures/R5-S6] A TOO_LONG and an unknown code at a picture, then the next send clears them', async () => {
  let runs = 0
  backend(content('type'), {
    [PUT]: () => {
      runs += 1
      return runs === 1
        ? problem(400, 'VALIDATION_FAILED', [
            { field: 'answer[1]', code: 'TOO_LONG' },
          ])
        : problem(400, 'VALIDATION_FAILED', [
            { field: 'answer[1]', code: 'NO_SUCH_CODE' },
          ])
    },
  })
  open()
  await ready()
  fill('type', ['cat', 'dog', 'Fox'])
  fireEvent.click(send())
  await screen.findByText(
    'The label is longer than 100 characters. Shorten it.',
  )
  expect(marked()).toEqual([boxes()[1]])
  fireEvent.click(send())
  await screen.findByText(invalidText)
  expect(marked()).toEqual([boxes()[1]])
  expect(screen.queryByText(/longer than 100/)).toBeNull()
  expect(document.body.textContent).not.toContain('NO_SUCH_CODE')
})

test.each([
  {
    run: 'too short',
    errors: [{ field: 'answer', code: 'TOO_SHORT' }],
  },
  {
    run: 'too long with a unit code',
    errors: [
      { field: 'answer', code: 'TOO_LONG' },
      { field: 'answer[0]', code: 'INVALID_FORMAT' },
    ],
  },
])(
  '[web-item-label-pictures/R5-S6] A 400 at the answer is the changed-item banner and marks no picture, $run',
  async ({ errors }) => {
    backend(content('type'), {
      [PUT]: () => problem(400, 'VALIDATION_FAILED', errors),
    })
    open()
    await ready()
    fill('type', ['cat', 'dog', 'Fox'])
    send().focus()
    fireEvent.click(send())
    await screen.findByText(en.studentLesson.answerInvalid)
    expect(alert()).not.toBeNull()
    expect(marked()).toEqual([])
    expect(
      screen.getByRole('button', { name: en.studentLesson.reload }),
    ).toBeTruthy()
    expect(document.activeElement).toBe(send())
    expect(boxes().map((box) => box.value)).toEqual(['cat', 'dog', 'Fox'])
  },
)

const sentAnswer = ['cat', 'dog', 'Fox']

// The stored entry the re-read finds after the send: right, or wrong at picture 3.
const storedAfter = (result: 'correct' | 'wrong') =>
  Response.json([
    {
      itemId: 'i2',
      result,
      answer: sentAnswer,
      marks:
        result === 'correct'
          ? ['correct', 'correct', 'correct']
          : ['correct', 'correct', 'wrong'],
      acceptedAnswers: [
        ['cat'],
        ['dog'],
        result === 'correct' ? ['Fox'] : ['x'],
      ],
      itemChanged: false,
    },
  ])

// The line that takes focus when "Check" is gone (web-student-content R4-S26).
const resultLine = () =>
  screen
    .getAllByText(en.studentLesson.result.correct)
    .map((text) => text.closest('[tabindex="-1"]'))
    .find((line) => line !== null && line.closest('form') !== null)

test.each(
  (['type', 'pick'] as const).flatMap((mode) =>
    (['wrong', 'correct'] as const).map((result) => ({ mode, result })),
  ),
)(
  '[web-item-label-pictures/R5-S7] While the PUT is held every control is disabled, one PUT is sent and focus comes back as R4-S26 says, $mode, $result',
  async ({ mode, result }) => {
    const held = pending()
    let reads = 0
    backend(content(mode), {
      [PUT]: () => held.promise as unknown as Response,
      [`${LESSON}/answers`]: () => {
        reads += 1
        return reads === 1 ? Response.json([]) : storedAfter(result)
      },
    })
    open()
    await ready()
    fill(mode, sentAnswer)
    send().focus()
    fireEvent.click(send())
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(controls(mode).every((control) => control.disabled)).toBe(true)
    expect(send().textContent).toContain('Checking…')
    // a second submit in code is refused
    fireEvent.submit(send().closest('form')!)
    await act(async () => {})
    expect(puts()).toHaveLength(1)

    held.finish(Response.json({ itemId: 'i2', result }))
    await waitFor(() =>
      expect(controls(mode).every((control) => !control.disabled)).toBe(true),
    )
    if (result === 'wrong') {
      expect(send().textContent).toBe('Check')
      expect(document.activeElement).toBe(send())
    } else {
      // a right result has no "Check": focus is on the result line
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Check' })).toBeNull(),
      )
      expect(document.activeElement).toBe(resultLine())
      expect(document.activeElement).not.toBe(document.body)
    }
    expect(
      mode === 'type'
        ? boxes().map((box) => box.value)
        : selects().map((s) => s.selectedOptions[0].textContent),
    ).toEqual(sentAnswer)
  },
)

test.each(['wrong', 'correct'] as const)(
  '[web-item-label-pictures/R5-S7] Enter in an input sends and focus returns to that input; a held re-read keeps the controls disabled, %s',
  async (result) => {
    const reread = pending()
    let reads = 0
    backend(content('type'), {
      [`${LESSON}/answers`]: () => {
        reads += 1
        return reads === 1
          ? Response.json([])
          : (reread.promise as unknown as Response)
      },
    })
    open()
    await ready()
    fill('type', sentAnswer)
    boxes()[1].focus()
    fireEvent.submit(boxes()[1].closest('form')!)
    await waitFor(() => expect(puts()).toHaveLength(1))
    await waitFor(() => expect(reads).toBe(2))
    // the answer was sent and the re-read is held
    expect(boxes().every((box) => box.disabled)).toBe(true)
    expect(puts()).toHaveLength(1)
    reread.finish(storedAfter(result))
    await waitFor(() =>
      expect(boxes().every((box) => !box.disabled)).toBe(true),
    )
    expect(document.activeElement).toBe(boxes()[1])
    // "Check" is back after a wrong result and gone after a right one
    expect(screen.queryByRole('button', { name: 'Check' }) === null).toBe(
      result === 'correct',
    )
  },
)

test.each(['type', 'pick'] as const)(
  '[web-item-label-pictures/R5-S7] When the stored answers cannot be loaded every control and Check are disabled, %s',
  async (mode) => {
    backend(content(mode), {
      [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR'),
    })
    open()
    await screen.findByText(en.studentLesson.answersFailed)
    await act(async () => {})
    expect(controls(mode).every((control) => control.disabled)).toBe(true)
    expect((send() as HTMLButtonElement).disabled).toBe(true)
    fireEvent.submit(send().closest('form')!)
    await act(async () => {})
    expect(puts()).toHaveLength(0)
  },
)

test('[web-item-label-pictures/R5-S7] A text typed while the item shows its result is enabled and editable', async () => {
  backend(content('type'), {
    [`${LESSON}/answers`]: () =>
      Response.json([
        {
          itemId: 'i2',
          result: 'wrong',
          answer: ['cat', 'dog', 'bird'],
          marks: ['correct', 'correct', 'wrong'],
          acceptedAnswers: [['cat'], ['dog'], ['Fox']],
          itemChanged: false,
        },
      ]),
  })
  open()
  await screen.findByRole('list', { name: 'Result per picture' })
  expect(boxes().every((box) => !box.disabled)).toBe(true)
  fireEvent.change(boxes()[2], { target: { value: 'Fox' } })
  expect(boxes()[2].value).toBe('Fox')
})

test.each([
  { run: '404, the lesson is gone', reply: () => problem(404, 'NOT_FOUND') },
])(
  '[web-item-label-pictures/R5-S8] A 404 on send reads the lesson again: $run',
  async () => {
    let loads = 0
    backend(content('type'), { [PUT]: () => problem(404, 'NOT_FOUND') }, () => {
      loads += 1
      return loads === 1
        ? Response.json({
            id: '5',
            title: 'Greetings',
            parts: [
              {
                id: 'p1',
                title: 'Warm-up',
                items: [
                  {
                    id: 'i2',
                    type: 'label-pictures',
                    title: null,
                    content: content('type'),
                  },
                ],
              },
            ],
          })
        : problem(404, 'NOT_FOUND')
    })
    open()
    await ready()
    fill('type', ['cat', 'dog', 'Fox'])
    fireEvent.click(send())
    await screen.findByText(en.studentLesson.notFound)
    expect(screen.queryAllByRole('textbox')).toHaveLength(0)
  },
)

test('[web-item-label-pictures/R5-S8] A 404 with the lesson still there, a 409, a 413, a 500 and a network failure are the frame banners', async () => {
  const runs: [Handler, string | null][] = [
    [() => problem(404, 'NOT_FOUND'), en.studentLesson.sendFailed],
    [() => problem(409, 'HOMEWORK_LOCKED'), null],
    [() => problem(413, 'FILE_TOO_LARGE'), en.studentLesson.tooLarge],
    [() => problem(500, 'INTERNAL_ERROR'), en.studentLesson.sendFailed],
    [
      () => Promise.reject(new TypeError('network')),
      en.studentLesson.sendFailed,
    ],
  ]
  for (const [reply, text] of runs) {
    backend(content('type'), { [PUT]: reply })
    const view = open()
    await ready()
    fill('type', ['cat', 'dog', 'Fox'])
    send().focus()
    fireEvent.click(send())
    if (text === null) {
      const line = await screen.findByText(en.studentLesson.locked)
      expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
      expect(alert()).toBeNull()
      expect(boxes().every((box) => box.disabled)).toBe(true)
    } else {
      await screen.findByText(text)
      expect(alert()?.textContent).toContain(text)
      expect(document.activeElement).toBe(send())
    }
    expect(marked()).toEqual([])
    expect(boxes().map((box) => box.value)).toEqual(['cat', 'dog', 'Fox'])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-item-label-pictures/R5-S8] A corrupt item with no picture shows the form and sends an empty answer', async () => {
  backend({ mode: 'type', pictures: [] })
  open()
  await ready()
  expect(screen.queryAllByRole('textbox')).toHaveLength(0)
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(bodyOf(puts()[0])).toEqual({ answer: [] })
})

test('[web-item-label-pictures/R5-S10] Enter on a closed select does not send, the click on Check does', async () => {
  backend(content('pick'))
  open()
  await ready()
  fill('pick', sentAnswer)
  const choices = () => selects().map((s) => s.selectedOptions[0].textContent)

  for (const select of selects()) {
    select.focus()
    expect(fireEvent.keyDown(select, { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyPress(select, { key: 'Enter', charCode: 13 })).toBe(
      false,
    )
  }
  await act(async () => {})
  expect(puts()).toHaveLength(0)
  expect(marked()).toEqual([])
  expect(choices()).toEqual(sentAnswer)

  send().focus()
  expect(fireEvent.keyPress(send(), { key: 'Enter', charCode: 13 })).toBe(true)
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(bodyOf(puts()[0])).toEqual({ answer: sentAnswer })
  // the re-read after the answer ends before the test does
  await waitFor(() =>
    expect(selects().every((select) => !select.disabled)).toBe(true),
  )
})
