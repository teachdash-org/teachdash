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
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page with the numeric result and the failures of a send (web-item-numeric
// R5-S10, R6-S1, R6-S4, R6-S6 and R6-S7, the page parts), over the application registry and a
// stubbed backend.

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
  questions: [
    { text: 'A train covers 120 km in 2 hours. How fast is it?', unit: 'km/h' },
    { text: 'Freezing point of the solution?' },
    { text: 'How many wheels does a car have?' },
  ],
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
              { id: 'i2', type: 'numeric', title: null, content: itemContent },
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

const fields = () => screen.getAllByRole('textbox') as HTMLInputElement[]
const type = (at: number, value: string) =>
  fireEvent.change(fields()[at], { target: { value } })
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  })
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
async function ready() {
  await screen.findAllByRole('textbox')
  await act(async () => {})
}
const rows = () => screen.queryAllByRole('listitem')
const nbsp = '\u00a0'

const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: ['58', '-0,5', '5'],
  marks: ['wrong', 'correct', 'wrong'],
  acceptedAnswers: [['60 ± 0.5'], ['-0.5 ± 0.1'], ['4']],
  itemChanged: false,
  ...extra,
})

async function fillAll() {
  type(0, '58')
  type(1, '-0,5')
  type(2, '5')
}

test('[web-item-numeric/R5-S10] A 400 at the answer is the changed-item banner and marks no field', async () => {
  // given a send answered by a 400 at `answer`
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await ready()
  await fillAll()
  send().focus()

  // when the student presses "Check"
  fireEvent.click(send())

  // then the frame's banner with "Reload" shows, no field is marked, the texts stay
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
  expect(
    within(alert.closest('form')!).getByRole('button', { name: 'Reload' }),
  ).toBeTruthy()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', '5'])
  expect(document.activeElement).toBe(send())
})

test('[web-item-numeric/R5-S10] A locked answer, a too large body, any other failure and a network error are the frame banners', async () => {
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
    await fillAll()
    send().focus()

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', '5'])
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(screen.queryByText(en.items.numeric.unitErrors.number)).toBeNull()
    expect(document.activeElement).toBe(send())
    view.unmount()
    fetchMock.mockReset()
  }

  // the 409 run is the locked state of web-student-content R8-S8, with no banner
  backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') })
  const view = open()
  await ready()
  await fillAll()
  send().focus()

  fireEvent.click(send())

  const line = await screen.findByText(en.studentLesson.locked)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', '5'])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(screen.queryByText(en.items.numeric.unitErrors.number)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
  view.unmount()
  fetchMock.mockReset()
})

test('[web-item-numeric/R5-S10] A 404 on send reads the lesson again and shows the generic banner when the item is still there', async () => {
  backend({ [PUT]: () => problem(404, 'NOT_FOUND') })
  open()
  await ready()
  await fillAll()

  fireEvent.click(send())

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentLesson.sendFailed)
  expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', '5'])
})

// What a control is described by: '' for a field with no mark and no message.
const describedOf = (control: Element) =>
  (control.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join('')
    .trim()
const marks = () => fields().map(describedOf)
const icons = () =>
  document.querySelectorAll('form [aria-hidden="true"] > svg').length
const right = 'Correct'
const wrong = (answer: string) => `Not correct Right answer: ${answer}`
const sixty = wrong(`60 ± 0.5${nbsp}km/h`)
const checked = [sixty, right, wrong('4')]

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-numeric/R6-S1] A correct result marks each field, with no rows, UI language $ui',
  async ({ ui, bundle }) => {
    await setUiLanguage(ui)
    backend({
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            result: 'correct',
            answer: ['59,5', '-0,5', '4'],
            marks: ['correct', 'correct', 'correct'],
          }),
        ]),
    })
    const { container } = open()
    await ready()
    const form = container.querySelector('form')!
    const word = bundle.studentLesson.result.correct

    expect(form.querySelector('ol')).toBeNull()
    expect(marks()).toEqual([word, word, word])
    expect(icons()).toBe(3)
    // the icon follows the unit, and the field itself when there is none
    const [withUnit, bare] = fields().map((field) => field.nextElementSibling!)
    expect(withUnit.textContent).toBe('km/h')
    expect(withUnit.querySelector('[aria-hidden="true"] > svg')).not.toBeNull()
    expect(bare.querySelector(':scope > svg')).not.toBeNull()
    expect(form.textContent).not.toContain(
      bundle.items.numeric.result.rightAnswer.replace('{{answer}}', ''),
    )
    // the item result word is the only visible one (the hidden words carry a `lang`)
    expect(
      within(form)
        .getAllByText(word)
        .filter((node) => !node.hasAttribute('lang')),
    ).toHaveLength(1)
  },
)

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-numeric/R6-S2] A wrong result gives the right number with its unit under a wrong field, UI language $ui',
  async ({ ui, bundle }) => {
    await setUiLanguage(ui)
    backend({ [`${LESSON}/answers`]: () => Response.json([stored()]) })
    const { container } = open()
    await ready()
    const bad = bundle.studentLesson.result.wrong
    const line = (answer: string) =>
      `${bad} ${bundle.items.numeric.result.rightAnswer.replace('{{answer}}', answer)}`

    expect(container.querySelector('form ol')).toBeNull()
    expect(marks()).toEqual([
      line(`60 ± 0.5${nbsp}km/h`),
      bundle.studentLesson.result.correct,
      line('4'),
    ])
    // the number with its unit is one span in the content language
    expect(
      Array.from(
        container.querySelectorAll('form [id] > span:last-child > [lang="en"]'),
        (node) => node.textContent,
      ),
    ).toEqual([`60 ± 0.5${nbsp}km/h`, '4'])
    expect(document.querySelector('[aria-invalid]')).toBeNull()
  },
)

test('[web-item-numeric/R6-S3] A stored null or empty text is marked on the empty field, a number is not', async () => {
  const runs: [unknown, string][] = [
    [null, wrong('-0.5 ± 0.1')],
    ['', wrong('-0.5 ± 0.1')],
    [7, ''],
  ]
  for (const [second, described] of runs) {
    backend({
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['<b>1</b>', second, '4'],
            marks: ['wrong', 'wrong', 'correct'],
          }),
        ]),
    })
    const view = open()
    await ready()

    expect(fields().map((field) => field.value)).toEqual(['<b>1</b>', '', '4'])
    expect(document.querySelector('form b')).toBeNull()
    expect(marks()[1]).toBe(described)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-item-numeric/R6-S4] Only the checked text shows the mark, a new send replaces the marks', async () => {
  const held = pending()
  let count = 0
  backend({
    [`${LESSON}/answers`]: () => {
      count += 1
      return Response.json([
        count === 1
          ? stored()
          : stored({
              result: 'correct',
              answer: ['60', '-0,5', '4'],
              marks: ['correct', 'correct', 'correct'],
            }),
      ])
    },
    [PUT]: () => held.promise as unknown as Response,
  })
  const { container } = open()
  await ready()
  expect(marks()).toEqual(checked)
  const first = fields()[0]
  first.focus()

  for (const text of ['59', '58', '58 ', '58.0', '60']) {
    type(0, text)
    expect(marks()).toEqual([text === '58' ? sixty : '', right, wrong('4')])
    expect(fields()[0]).toBe(first)
    expect(document.activeElement).toBe(first)
  }
  expect(screen.getByText('Not correct', { selector: 'p > span' })).toBeTruthy()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(send().textContent).toBe('Check')

  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: ['60', '-0,5', '5'],
  })
  expect(container.querySelector('div[aria-busy="true"]')).not.toBeNull()
  expect(marks()).toEqual(['', right, wrong('4')])

  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
  // field 1 holds "60", which is now the checked text
  await waitFor(() => expect(marks()).toEqual([right, right, '']))
  expect(container.querySelector('div[aria-busy="true"]')).toBeNull()
})

test.each(['en', 'ru'])(
  '[web-item-numeric/R6-S6] A reload shows the stored texts and marks every field, UI language %s',
  async (ui) => {
    await setUiLanguage(ui)
    backend({
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['59,5', '-0.5', ''],
            marks: ['correct', 'correct', 'wrong'],
          }),
        ]),
    })
    const { container } = open()
    await ready()

    // the fields hold the stored texts exactly as typed, nothing is announced
    expect(fields().map((field) => field.value)).toEqual(['59,5', '-0.5', ''])
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    // each field, the empty one too, is marked as the stored marks say, with no list
    expect(container.querySelector('form ol')).toBeNull()
    const bundle = ui === 'ru' ? ru : en
    const bad = `${bundle.studentLesson.result.wrong} ${bundle.items.numeric.result.rightAnswer.replace('{{answer}}', '4')}`
    expect(marks()).toEqual([
      bundle.studentLesson.result.correct,
      bundle.studentLesson.result.correct,
      bad,
    ])
    // the View is editable
    expect(fields().every((field) => !field.disabled)).toBe(true)
    type(2, 'abc')
    expect(fields()[2].value).toBe('abc')
  },
)

test.each([
  { ui: 'en', note: en.studentLesson.itemChanged },
  { ui: 'ru', note: ru.studentLesson.itemChanged },
])(
  '[web-item-numeric/R6-S7] A changed item shows the note and no rows, and the fields keep their stored index, UI language $ui',
  async ({ ui, note }) => {
    await setUiLanguage(ui)
    // a question added at the end
    backend({
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['58', '-0,5'],
            marks: ['wrong', 'correct'],
            acceptedAnswers: [['60'], ['-0.5']],
            itemChanged: true,
          }),
        ]),
    })
    open()
    await ready()
    expect(screen.getByText(note).closest('[role="status"]')).not.toBeNull()
    expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', ''])
    expect(rows()).toHaveLength(0)
    expect(marks()).toEqual(['', '', ''])
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    cleanup()

    // the last question removed: the stored third slot is dropped
    backend(
      {
        [`${LESSON}/answers`]: () =>
          Response.json([stored({ itemChanged: true })]),
      },
      { questions: content.questions.slice(0, 2) },
    )
    open()
    await ready()
    expect(screen.getByText(note)).toBeTruthy()
    expect(fields().map((field) => field.value)).toEqual(['58', '-0,5'])
    expect(rows()).toHaveLength(0)
    expect(marks()).toEqual(['', ''])
  },
)

test('[web-item-numeric/R6-S10] A field with an error of the client check shows no mark', async () => {
  backend({
    [`${LESSON}/answers`]: () =>
      Response.json([
        stored({
          answer: ['58', '-0,5', ''],
          marks: ['wrong', 'correct', 'wrong'],
        }),
      ]),
  })
  open()
  await ready()
  expect(marks()).toEqual([sixty, right, wrong('4')])

  fireEvent.click(send())

  await waitFor(() =>
    expect(fields()[2].getAttribute('aria-invalid')).toBe('true'),
  )
  expect(marks()).toEqual([sixty, right, en.items.numeric.unitErrors.number])
  expect(fields()[0].getAttribute('aria-invalid')).toBeNull()
  expect(fields()[1].getAttribute('aria-invalid')).toBeNull()
  expect(puts()).toHaveLength(0)
})

test('[web-item-numeric/R6-S10] A field with a server error shows no mark until its checked text is restored', async () => {
  backend({
    [`${LESSON}/answers`]: () =>
      Response.json([
        stored({
          answer: ['58', '-0,5', '4'],
          marks: ['wrong', 'correct', 'correct'],
        }),
      ]),
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[0]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await ready()

  fireEvent.click(send())

  await waitFor(() =>
    expect(fields()[0].getAttribute('aria-invalid')).toBe('true'),
  )
  expect(marks()).toEqual([en.items.numeric.unitErrors.number, right, right])

  type(0, '59')
  expect(marks()).toEqual(['', right, right])
  type(0, '58')
  expect(marks()).toEqual([sixty, right, right])
  expect(fields()[0].getAttribute('aria-invalid')).toBeNull()
})
