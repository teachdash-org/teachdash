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

// The student's lesson page sending a dropdown answer (web-item-dropdown R5-S2 to R5-S7), over
// the application registry and a stubbed backend.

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
    { type: 'text', text: 'The cat ' },
    { type: 'gap', options: ['is', 'was', 'are'] },
    { type: 'text', text: ' here and the ' },
    { type: 'gap', options: ['dog', 'cat'] },
    { type: 'text', text: ' there and ' },
    { type: 'gap', options: ['a', 'b'] },
    { type: 'text', text: '.' },
  ],
}
const two = { segments: content.segments.slice(0, 5) }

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
              { id: 'i2', type: 'dropdown', title: null, content: itemContent },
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

const selects = () => screen.getAllByRole('combobox') as HTMLSelectElement[]
const pick = (at: number, value: string) =>
  fireEvent.change(selects()[at], { target: { value } })
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  })
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
async function ready() {
  await screen.findAllByRole('combobox')
  await act(async () => {})
}
// "Check" is pressed from the keyboard: focus on it, then Space as a click.
function pressSend() {
  const button = send()
  button.focus()
  fireEvent.click(button)
}

test('[web-item-dropdown/R5-S2] Send sends the option index of each gap, in the stored order', async () => {
  backend({}, two)
  open()
  await ready()
  pick(0, '2')
  pick(1, '0')

  fireEvent.click(send())

  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(String(puts()[0][0])).toBe(`/api/${PUT}`)
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: [2, 0],
  })
  // the 200 is followed by one re-read of the answers
  await waitFor(() => expect(send().textContent).toBe('Check'))
  const reads = fetchMock.mock.calls.filter(
    (call) => String(call[0]) === `/api/${LESSON}/answers`,
  )
  expect(reads).toHaveLength(2)
})

test.each([
  { ui: 'en', bundle: en, gap: (n: number) => `Gap ${n}` },
  { ui: 'ru', bundle: ru, gap: (n: number) => `Пропуск ${n}` },
])(
  '[web-item-dropdown/R5-S3] Empty gaps stop the send and every empty gap is marked, UI language $ui',
  async ({ ui, gap }) => {
    await setUiLanguage(ui)
    backend()
    open()
    await ready()
    pick(1, '1')
    const requests = fetchMock.mock.calls.length

    pressSend()

    const message = (n: number) =>
      ui === 'en'
        ? `Gap ${n}: choose an option.`
        : `Пропуск ${n}: выберите вариант.`
    const first = await screen.findByText(message(1))
    const third = screen.getByText(message(3))
    const all = selects()
    expect(all[0].getAttribute('aria-invalid')).toBe('true')
    expect(all[2].getAttribute('aria-invalid')).toBe('true')
    expect(all[1].getAttribute('aria-invalid')).toBeNull()
    expect(all[0].getAttribute('aria-describedby')).toBe(first.id)
    expect(all[2].getAttribute('aria-describedby')).toBe(third.id)
    expect(all[0].getAttribute('aria-label')).toBe(gap(1))
    expect(screen.queryByText(message(2))).toBeNull()
    expect(first.closest('[role="alert"]')).toBeNull()
    await waitForFocus(all[0])
    // no request, no banner, Check idle with its label, the pick stays
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(screen.queryByRole('alert')).toBeNull()
    expect((send() as HTMLButtonElement).disabled).toBe(false)
    expect(send().textContent).toBe(ui === 'en' ? 'Check' : 'Проверить')
    expect(all[1].value).toBe('1')
  },
)

test('[web-item-dropdown/R5-S3] With all three gaps empty all three are marked', async () => {
  backend()
  open()
  await ready()
  pressSend()
  await screen.findByText('Gap 3: choose an option.')
  expect(
    selects().map((select) => select.getAttribute('aria-invalid')),
  ).toEqual(['true', 'true', 'true'])
})

test('[web-item-dropdown/R5-S4] A choice clears the mark of its gap and the next send checks everything again', async () => {
  backend()
  open()
  await ready()
  pressSend()
  await screen.findByText('Gap 1: choose an option.')

  pick(0, '1')

  expect(screen.queryByText('Gap 1: choose an option.')).toBeNull()
  expect(selects()[0].getAttribute('aria-invalid')).toBeNull()
  expect(screen.getByText('Gap 3: choose an option.')).toBeTruthy()
  expect(puts()).toHaveLength(0)

  // the next send finds the gaps still empty and marks them again, focus on the first
  pick(1, '0')
  pressSend()
  await screen.findByText('Gap 3: choose an option.')
  expect(selects()[2].getAttribute('aria-invalid')).toBe('true')
  expect(puts()).toHaveLength(0)
  await waitForFocus(selects()[2])

  // a pick in the last gap and a send sends the body
  pick(2, '1')
  pressSend()
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: [1, 0, 1],
  })
})

test('[web-item-dropdown/R5-S4] In an item of one gap, marked, picked, emptied again and sent, the gap is marked with focus and no banner', async () => {
  const one = { segments: content.segments.slice(0, 3) }
  backend({}, one)
  open()
  await ready()
  pressSend()
  await screen.findByText('Gap 1: choose an option.')
  pick(0, '1')
  expect(selects()[0].getAttribute('aria-invalid')).toBeNull()
  pick(0, '')

  pressSend()

  await screen.findByText('Gap 1: choose an option.')
  expect(selects()[0].getAttribute('aria-invalid')).toBe('true')
  await waitForFocus(selects()[0])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(en.studentLesson.sendFailed)).toBeNull()
  expect(puts()).toHaveLength(0)
})

test('[web-item-dropdown/R5-S4] A message from a 400 goes with the choice of its gap', async () => {
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[0]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  pick(2, '1')
  fireEvent.click(send())
  await screen.findByText(/Gap 1: this option is not valid/)

  pick(0, '2')

  expect(screen.queryByText(/Gap 1: this option is not valid/)).toBeNull()
  expect(selects()[0].getAttribute('aria-invalid')).toBeNull()
})

test('[web-item-dropdown/R5-S5] While the PUT is held the selects are disabled and one request is sent', async () => {
  const held = pending()
  backend({ [PUT]: () => held.promise as unknown as Response }, two)
  const { container } = open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  const select = selects()[0]
  send().focus()

  fireEvent.click(send())
  fireEvent.submit(container.querySelector('form')!)

  await waitFor(() => expect(screen.getByText('Checking…')).toBeTruthy())
  expect(send().getAttribute('aria-busy')).toBe('true')
  expect(selects().every((s) => s.disabled)).toBe(true)
  expect((send() as HTMLButtonElement).disabled).toBe(true)
  expect(puts()).toHaveLength(1)

  held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))
  await waitFor(() => expect(send().textContent).toBe('Check'))
  expect(selects().every((s) => !s.disabled)).toBe(true)
  await waitForFocus(send())
  expect(selects()[0]).toBe(select)
})

test('[web-item-dropdown/R5-S5] A submit from a select gives focus back to that select once it is enabled', async () => {
  const held = pending()
  backend({ [PUT]: () => held.promise as unknown as Response }, two)
  const { container } = open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  selects()[1].focus()

  fireEvent.submit(container.querySelector('form')!)
  await waitFor(() => expect(selects()[1].disabled).toBe(true))
  held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))

  await waitFor(() => expect(selects()[1].disabled).toBe(false))
  await waitForFocus(selects()[1])
})

test('[web-item-dropdown/R5-S5] A failed answers read holds every select and Send', async () => {
  backend({ [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR') }, two)
  open()
  await screen.findAllByRole('combobox')
  await waitFor(() => expect(selects().every((s) => s.disabled)).toBe(true))
  expect((send() as HTMLButtonElement).disabled).toBe(true)
  expect(send().textContent).toBe('Check')
  fireEvent.click(send())
  expect(puts()).toHaveLength(0)
})

test('[web-item-dropdown/R5-S5] A select picked while the item shows its result is editable', async () => {
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          {
            itemId: 'i2',
            result: 'wrong',
            answer: [0, 0],
            marks: ['wrong', 'correct'],
            acceptedAnswers: [['was'], ['dog']],
            itemChanged: false,
          },
        ]),
    },
    two,
  )
  open()
  await ready()
  expect(selects().every((s) => !s.disabled)).toBe(true)
  expect(selects().map((s) => s.value)).toEqual(['0', '0'])
  pick(0, '1')
  expect(selects()[0].value).toBe('1')
})

test.each([
  {
    ui: 'en',
    bundle: en,
    invalid:
      'Gap 1: this option is not valid. Reload the lesson and choose again.',
    three:
      'Gap 3: this option is not valid. Reload the lesson and choose again.',
  },
  {
    ui: 'ru',
    bundle: ru,
    invalid:
      'Пропуск 1: этот вариант недопустим. Загрузите урок заново и выберите снова.',
    three:
      'Пропуск 3: этот вариант недопустим. Загрузите урок заново и выберите снова.',
  },
])(
  '[web-item-dropdown/R5-S6] A 400 at a gap is shown at that gap, UI language $ui',
  async ({ ui, invalid, three }) => {
    await setUiLanguage(ui)
    backend({
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[0]', code: 'INVALID_FORMAT' },
          { field: 'answer[2]', code: 'INVALID_TYPE' },
        ]),
    })
    open()
    await ready()
    pick(0, '1')
    pick(1, '1')
    pick(2, '1')

    fireEvent.click(send())

    await screen.findByText(invalid)
    expect(screen.getByText(three)).toBeTruthy()
    const all = selects()
    expect(all[0].getAttribute('aria-invalid')).toBe('true')
    expect(all[2].getAttribute('aria-invalid')).toBe('true')
    expect(all[1].getAttribute('aria-invalid')).toBeNull()
    await waitForFocus(all[0])
    expect(all.map((s) => s.value)).toEqual(['1', '1', '1'])
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-item-dropdown/R5-S6] Another code reads the field message, an unknown code the not-valid text, never the key', async () => {
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[1]', code: 'TOO_LONG' },
      ]),
  })
  open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  pick(2, '1')
  fireEvent.click(send())
  await screen.findByText(`Gap 2: ${en.fieldErrors.TOO_LONG}`)
  cleanup()
  fetchMock.mockReset()

  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[1]', code: 'NO_SUCH_CODE' },
      ]),
  })
  open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  pick(2, '1')
  fireEvent.click(send())
  await screen.findByText(
    'Gap 2: this option is not valid. Reload the lesson and choose again.',
  )
  expect(screen.queryByText(/NO_SUCH_CODE|fieldErrors/)).toBeNull()
})

test('[web-item-dropdown/R5-S6] A 400 at a gap at or past the gap count marks nothing; the marks are cleared when the next send starts', async () => {
  let at = 'answer[5]'
  backend(
    {
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: at, code: 'INVALID_FORMAT' },
        ]),
    },
    two,
  )
  open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  send().focus()

  fireEvent.click(send())

  // an index at or past the gap count draws no select: the generic banner, focus on Check
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentLesson.sendFailed)
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(screen.queryByText(/not valid/)).toBeNull()
  expect(document.activeElement).toBe(send())

  // a mark at a real gap, then the next send with no new pick: marks and messages are gone
  at = 'answer[1]'
  fireEvent.click(send())
  await screen.findByText(/^Gap 2: this option is not valid/)
  expect(selects()[1].getAttribute('aria-invalid')).toBe('true')
  const held = pending()
  backend({ [PUT]: () => held.promise as unknown as Response }, two)
  fireEvent.click(send())
  await waitFor(() => expect(screen.queryByText(/not valid/)).toBeNull())
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))
  await waitFor(() => expect(send().textContent).toBe('Check'))
})

test('[web-item-dropdown/R5-S6] A 400 at the answer is the changed-item banner and marks no select', async () => {
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  pick(2, '1')
  send().focus()

  fireEvent.click(send())

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
  expect(
    within(alert.closest('form')!).getByRole('button', { name: 'Reload' }),
  ).toBeTruthy()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(document.activeElement).toBe(send())
})

test('[web-item-dropdown/R5-S7] A locked answer, a too large body and any other failure are the frame banners', async () => {
  // the 409 run is the locked state of web-student-content R8-S8, with no banner
  {
    backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') })
    const view = open()
    await ready()
    pick(0, '1')
    pick(1, '1')
    pick(2, '1')
    send().focus()

    fireEvent.click(send())

    const line = await screen.findByText(en.studentLesson.locked)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(selects().map((s) => s.value)).toEqual(['1', '1', '1'])
    expect(selects().every((s) => s.disabled)).toBe(true)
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
    backend({ [PUT]: reply })
    const view = open()
    await ready()
    pick(0, '1')
    pick(1, '1')
    pick(2, '1')
    send().focus()

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(selects().map((s) => s.value)).toEqual(['1', '1', '1'])
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(document.activeElement).toBe(send())

    // the banner clears when the next send starts
    const held = pending()
    backend({ [PUT]: () => held.promise as unknown as Response })
    fireEvent.click(send())
    await waitFor(() => expect(screen.queryByText(text)).toBeNull())
    held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))
    await waitFor(() => expect(send().textContent).toBe('Check'))
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-item-dropdown/R5-S7] A 404 on send reads the lesson again and shows the generic banner when the item is still there', async () => {
  backend({ [PUT]: () => problem(404, 'NOT_FOUND') })
  open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  pick(2, '1')

  fireEvent.click(send())

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentLesson.sendFailed)
  expect(selects().map((s) => s.value)).toEqual(['1', '1', '1'])
  expect(document.activeElement).toBe(send())
})

test('[web-item-dropdown/R5-S7] A 404 on send and a 404 on the re-read show the not-available state, focus on the heading', async () => {
  let loads = 0
  backend({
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
            items: [{ id: 'i2', type: 'dropdown', title: null, content }],
          },
        ],
      })
    },
    [PUT]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await ready()
  pick(0, '1')
  pick(1, '1')
  pick(2, '1')
  send().focus()

  fireEvent.click(send())

  await screen.findByText(en.studentLesson.notFound)
  await waitForFocus(screen.getByRole('heading', { level: 1 }))
  expect(screen.queryAllByRole('combobox')).toHaveLength(0)
})

// The stored answer and its result (web-item-dropdown R6-S1, R6-S3, R6-S5, R6-S6).
const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: [0, null],
  marks: ['correct', 'wrong'],
  acceptedAnswers: [['is'], ['dog']],
  itemChanged: false,
  ...extra,
})
const rows = () => screen.queryAllByRole('listitem')
// What a control is described by: '' for a unit with no mark and no message.
const describedOf = (control: Element) =>
  (control.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join('')
    .trim()
const marks = () => selects().map(describedOf)
const right = 'Correct'
const wrong = (answer: string) => `Not correct Right answer: ${answer}`
const shownPicks = () => selects().map((s) => s.selectedOptions[0].textContent)
// Three gaps: "is" is right in the first, "dog" in the second and "was" in the third.
const three = {
  segments: [
    ...content.segments.slice(0, 4),
    { type: 'text', text: ' and ' },
    { type: 'gap', options: ['was', 'were'] },
  ],
}
const wrongThree = () =>
  stored({
    answer: [0, null, 1],
    marks: ['correct', 'wrong', 'wrong'],
    acceptedAnswers: [['is'], ['dog'], ['was']],
  })

test.each([
  { ui: 'en', bundle: en, gap: 'Gap' },
  { ui: 'ru', bundle: ru, gap: 'Пропуск' },
])(
  '[web-item-dropdown/R6-S1] A correct result marks each gap, with no rows, UI language $ui',
  async ({ ui, bundle, gap }) => {
    await setUiLanguage(ui)
    backend(
      {
        [`${LESSON}/answers`]: () =>
          Response.json([
            stored({
              result: 'correct',
              answer: [1, 0],
              marks: ['correct', 'correct'],
              acceptedAnswers: [['was'], ['dog']],
            }),
          ]),
      },
      two,
    )
    const { container } = open()
    await ready()
    const form = container.querySelector('form')!
    const word = bundle.studentLesson.result.correct

    expect(form.querySelector('ol')).toBeNull()
    expect(marks()).toEqual([word, word])
    expect(selects().map((s) => s.getAttribute('aria-label'))).toEqual([
      `${gap} 1`,
      `${gap} 2`,
    ])
    expect(form.textContent).not.toContain(
      bundle.items.dropdown.result.rightAnswer.replace('{{answer}}', ''),
    )
    // the item result word is the only visible one (the hidden words carry a `lang`)
    expect(
      within(form)
        .getAllByText(word)
        .filter((node) => !node.hasAttribute('lang')),
    ).toHaveLength(1)
    expect(form.querySelectorAll('p [tabindex]')).toHaveLength(0)
  },
)

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-dropdown/R6-S2] A wrong result marks each gap and gives the right answer after a wrong one, UI language $ui',
  async ({ ui, bundle }) => {
    await setUiLanguage(ui)
    backend(
      { [`${LESSON}/answers`]: () => Response.json([wrongThree()]) },
      three,
    )
    const { container } = open()
    await ready()
    const bad = bundle.studentLesson.result.wrong
    const line = (answer: string) =>
      `${bad} ${bundle.items.dropdown.result.rightAnswer.replace('{{answer}}', answer)}`

    expect(container.querySelector('form ol')).toBeNull()
    expect(shownPicks()).toEqual(['is', bundle.items.dropdown.choose, 'were'])
    expect(marks()).toEqual([
      bundle.studentLesson.result.correct,
      line('dog'),
      line('was'),
    ])
    expect(
      Array.from(
        container.querySelectorAll(
          'form p [id] > span:last-child > [lang="en"]',
        ),
        (node) => node.textContent,
      ),
    ).toEqual(['dog', 'was'])
  },
)

test('[web-item-dropdown/R6-S3] A pick takes the mark of its gap, restoring it brings it back, a new send replaces them', async () => {
  const held = pending()
  let count = 0
  backend(
    {
      [`${LESSON}/answers`]: () => {
        count += 1
        return Response.json([
          count === 1
            ? wrongThree()
            : stored({
                result: 'correct',
                answer: [0, 1, 1],
                marks: ['correct', 'correct', 'correct'],
                acceptedAnswers: [['is'], ['cat'], ['were']],
              }),
        ])
      },
      [PUT]: () => held.promise as unknown as Response,
    },
    three,
  )
  const { container } = open()
  await ready()
  const before = [right, wrong('dog'), wrong('was')]
  expect(marks()).toEqual(before)

  pick(1, '1')
  expect(marks()).toEqual([right, '', wrong('was')])
  pick(1, '')
  expect(marks()).toEqual(before)
  pick(1, '1')

  expect(screen.getByText('Not correct', { selector: 'p > span' })).toBeTruthy()
  expect(shownPicks()).toEqual(['is', 'cat', 'were'])
  expect(send().textContent).toBe('Check')
  expect((send() as HTMLButtonElement).disabled).toBe(false)
  expect(puts()).toHaveLength(0)

  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: [0, 1, 1],
  })
  expect(container.querySelector('div[aria-busy="true"]')).not.toBeNull()
  expect(marks()).toEqual([right, '', wrong('was')])

  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() => expect(marks()).toEqual([right, right, right]))
  expect(container.querySelector('div[aria-busy="true"]')).toBeNull()
  expect(
    screen.getByText('Correct', { selector: 'p > span:not([lang])' }),
  ).toBeTruthy()
})

test('[web-item-dropdown/R6-S9] A gap with an error of the client check shows no mark until a pick removes it', async () => {
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([stored({ answer: [0, null] })]),
    },
    two,
  )
  open()
  await ready()

  pressSend()

  await screen.findByText('Gap 2: choose an option.')
  expect(marks()).toEqual([right, 'Gap 2: choose an option.'])
  expect(puts()).toHaveLength(0)

  pick(1, '1')
  pick(1, '')
  expect(marks()).toEqual([right, wrong('dog')])
})

test('[web-item-dropdown/R6-S9] A gap with a server error shows no mark, the checked option brings it back', async () => {
  backend(
    {
      [`${LESSON}/answers`]: () => Response.json([stored({ answer: [0, 1] })]),
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[0]', code: 'INVALID_FORMAT' },
        ]),
    },
    two,
  )
  open()
  await ready()

  pressSend()

  const message = en.items.dropdown.unitErrors.invalid.replace(
    '{{number}}',
    '1',
  )
  await screen.findByText(message)
  expect(marks()).toEqual([message, wrong('dog')])

  pick(0, '1')
  expect(marks()).toEqual(['', wrong('dog')])
  pick(0, '0')
  expect(marks()).toEqual([right, wrong('dog')])
})

test('[web-item-dropdown/R6-S5] A reload shows the stored choices and the result, the other item shows none', async () => {
  const lesson = () =>
    Response.json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Warm-up',
          items: [
            { id: 'i2', type: 'dropdown', title: null, content: two },
            { id: 'i3', type: 'dropdown', title: null, content: two },
          ],
        },
      ],
    })
  backend(
    {
      [LESSON]: lesson,
      [`${LESSON}/answers`]: () =>
        Response.json([stored({ answer: [2, null] })]),
    },
    two,
  )
  open()
  await ready()
  const all = selects()
  expect(all.map((s) => s.selectedOptions[0].textContent)).toEqual([
    'are',
    'Choose',
    'Choose',
    'Choose',
  ])
  expect(marks()).toEqual([right, wrong('dog'), '', ''])
  expect(screen.queryByText(/unsaved/i)).toBeNull()
  cleanup()

  backend({ [LESSON]: lesson }, two)
  open()
  await ready()
  expect(
    selects().every((s) => s.selectedOptions[0].textContent === 'Choose'),
  ).toBe(true)
  expect(marks()).toEqual(['', '', '', ''])
  cleanup()

  backend(
    {
      [LESSON]: lesson,
      [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR'),
    },
    two,
  )
  open()
  await screen.findAllByRole('combobox')
  await waitFor(() => expect(selects().every((s) => s.disabled)).toBe(true))
  const buttons = screen.getAllByRole('button', { name: 'Check' })
  expect(buttons).toHaveLength(2)
  expect(buttons.every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
})

test('[web-item-dropdown/R6-S6] A changed item shows the note and the missing choices as unchosen', async () => {
  const note = en.studentLesson.itemChanged
  // the first gap lost its third option
  const shrunk = {
    segments: [
      { type: 'text', text: 'The cat ' },
      { type: 'gap', options: ['is', 'was'] },
      { type: 'text', text: ' here and the ' },
      { type: 'gap', options: ['dog', 'cat'] },
    ],
  }
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: [2, 1],
            itemChanged: true,
            marks: ['wrong', 'correct'],
            acceptedAnswers: [['is'], ['cat']],
          }),
        ]),
    },
    shrunk,
  )
  open()
  await ready()
  const status = screen.getByText(note)
  expect(status.closest('[role="status"]')).not.toBeNull()
  expect(selects().map((s) => s.selectedOptions[0].textContent)).toEqual([
    'Choose',
    'cat',
  ])
  // the item result line is shown, with no rows although the units line up
  expect(screen.getByText('Not correct')).toBeTruthy()
  expect(rows()).toHaveLength(0)
  expect(marks().every((mark) => mark === '')).toBe(true)
  cleanup()

  // three gaps now: the answer fitted
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([stored({ answer: [2, 1], itemChanged: true })]),
    },
    content,
  )
  open()
  await ready()
  expect(screen.getByText(note)).toBeTruthy()
  expect(selects().map((s) => s.selectedOptions[0].textContent)).toEqual([
    'are',
    'cat',
    'Choose',
  ])
  expect(rows()).toHaveLength(0)
  expect(marks().every((mark) => mark === '')).toBe(true)
  cleanup()

  // one gap now: the answer fitted
  const one = { segments: content.segments.slice(0, 3) }
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([stored({ answer: [2, 1], itemChanged: true })]),
    },
    one,
  )
  open()
  await ready()
  expect(screen.getByText(note)).toBeTruthy()
  expect(selects().map((s) => s.selectedOptions[0].textContent)).toEqual([
    'are',
  ])
  expect(rows()).toHaveLength(0)
  expect(marks().every((mark) => mark === '')).toBe(true)
})
