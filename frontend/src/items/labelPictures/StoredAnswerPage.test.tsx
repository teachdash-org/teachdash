import {
  act,
  cleanup,
  configure,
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
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page with a stored answer of the picture labels type (web-item-label-
// pictures R7-S5, R7-S6 and R7-S9, the page parts): the View found by text after a reload, the
// changed item, and "Answer again", over the application registry and a stubbed backend.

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
const DELETE = PUT

type Mode = 'type' | 'pick' | 'drag'
const MODES = ['type', 'pick', 'drag'] as const

const content = (
  mode: Mode,
  labels = ['dog', 'bird', 'Fox', 'cat'],
  count = 3,
) => ({
  mode,
  pictures: [
    { url: '/api/media/m1' },
    { url: '/api/media/m2', alt: 'A small dog' },
    { url: '/api/media/m3' },
    { url: '/api/media/m4' },
  ].slice(0, count),
  ...(mode === 'type' ? {} : { labels }),
})

type Handler = () => Response | Promise<Response>

// The lesson has the item i2 and, after it, the item i3 that was never answered.
function backend(
  body: () => unknown,
  answers: () => unknown[],
  extra: Record<string, Handler> = {},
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
                type: 'label-pictures',
                title: null,
                content: body(),
              },
              {
                id: 'i3',
                type: 'label-pictures',
                title: null,
                content: body(),
              },
            ],
          },
        ],
      }),
    [`${LESSON}/answers`]: () => Response.json(answers()),
    [PUT]: () => Response.json({ itemId: 'i2', result: 'wrong' }),
    ...extra,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = url.replace('/api/', '').split('?')[0]
    const handler =
      init?.method === 'DELETE' && key === DELETE
        ? (extra.delete ?? (() => new Response(null, { status: 204 })))
        : all[key]
    return Promise.resolve(
      handler
        ? handler()
        : new Response(
            JSON.stringify({ status: 401, code: 'UNAUTHENTICATED' }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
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

const forms = () =>
  Array.from(document.querySelectorAll('form')) as HTMLFormElement[]
const send = (at = 0) =>
  within(forms()[at]).getByRole('button', {
    name: /^(Check|Checking…)$/,
  }) as HTMLButtonElement
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
const bodyOf = (call: unknown[]) =>
  JSON.parse((call[1] as RequestInit).body as string)
const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: ['cat', 'dog', 'bird'],
  marks: ['correct', 'correct', 'wrong'],
  acceptedAnswers: [['cat'], ['dog'], ['Fox']],
  itemChanged: false,
  ...extra,
})
const ready = async () => {
  await screen.findAllByRole('button', { name: 'Check' })
  await act(async () => {})
}
const rowsOf = (form: HTMLElement) =>
  Array.from(
    within(form).queryByRole('list', { name: 'Result per picture' })
      ?.children ?? [],
  ).map((row) => row.textContent)
const chosen = (select: HTMLSelectElement) =>
  select.selectedOptions[0]?.textContent
const inForm = (at: number) => within(forms()[at])
const boxes = (at: number) =>
  inForm(at).queryAllByRole('textbox') as HTMLInputElement[]
const selects = (at: number) =>
  inForm(at).queryAllByRole('combobox') as HTMLSelectElement[]
const bank = (at: number) =>
  inForm(at)
    .queryAllByRole('list', { name: 'Labels' })
    .flatMap((list) => within(list).queryAllByRole('button'))
    .map((button) => button.textContent)
const placedOn = (text: string, number: number, at = 0) =>
  inForm(at).queryByRole('button', { name: `${text}, picture ${number}` })

const ROWS = [
  'CorrectPicture 1Your label: cat',
  'CorrectPicture 2Your label: dog',
  'Not correctPicture 3Your label: birdRight answer: Fox',
]

test.each(MODES)(
  '[web-item-label-pictures/R7-S5] A reload shows the stored labels and the result, whatever the order of the pool, and a Check without a change sends the stored answer, %s',
  async (mode) => {
    // the backend reshuffles the labels on every read
    const orders = [
      ['dog', 'bird', 'Fox', 'cat'],
      ['Fox', 'cat', 'bird', 'dog'],
    ]
    let reads = 0
    backend(
      () => content(mode, orders[Math.min(reads, 1)]),
      () => [stored()],
      {
        [LESSON]: () => {
          const labels = orders[Math.min(reads, 1)]
          reads += 1
          return Response.json({
            id: '5',
            title: 'Greetings',
            parts: [
              {
                id: 'p1',
                title: 'Warm-up',
                items: ['i2', 'i3'].map((id) => ({
                  id,
                  type: 'label-pictures',
                  title: null,
                  content: content(mode, labels),
                })),
              },
            ],
          })
        },
      },
    )

    for (const visit of [0, 1]) {
      const view = open()
      await ready()
      if (mode === 'type') {
        expect(boxes(0).map((box) => box.value)).toEqual(['cat', 'dog', 'bird'])
        expect(boxes(1).map((box) => box.value)).toEqual(['', '', ''])
      } else if (mode === 'pick') {
        expect(selects(0).map(chosen)).toEqual(['cat', 'dog', 'bird'])
        expect(selects(1).map(chosen)).toEqual(['Choose', 'Choose', 'Choose'])
      } else {
        expect(placedOn('cat', 1)).not.toBeNull()
        expect(placedOn('dog', 2)).not.toBeNull()
        expect(placedOn('bird', 3)).not.toBeNull()
        // the others stay in the list, in the order of this read
        expect(bank(0)).toEqual(orders[visit].filter((l) => l === 'Fox'))
        expect(
          (
            inForm(0).getByRole('button', {
              name: 'Start again',
            }) as HTMLButtonElement
          ).disabled,
        ).toBe(false)
        // the unanswered item is empty
        expect(bank(1)).toHaveLength(4)
        expect(
          (
            inForm(1).getByRole('button', {
              name: 'Start again',
            }) as HTMLButtonElement
          ).disabled,
        ).toBe(true)
      }
      // the result and its rows under the answered item only, none a tab stop
      expect(rowsOf(forms()[0])).toEqual(ROWS)
      expect(rowsOf(forms()[1])).toEqual([])
      expect(
        forms()[0].querySelectorAll(
          'ol[aria-label] button, ol[aria-label] [tabindex]',
        ),
      ).toHaveLength(0)
      expect(within(forms()[1]).queryByText('Not correct')).toBeNull()
      expect(
        within(forms()[1]).queryByRole('button', { name: 'Answer again' }),
      ).toBeNull()
      view.unmount()
    }

    // a press of "Check" without a change sends the stored answer again, as one PUT
    open()
    await ready()
    expect(puts()).toHaveLength(0)
    fireEvent.click(send(0))
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(bodyOf(puts()[0])).toEqual({ answer: ['cat', 'dog', 'bird'] })
    await act(async () => {})
    expect(puts()).toHaveLength(1)
  },
)

test.each(MODES)(
  '[web-item-label-pictures/R7-S5] A stored right answer shows no Check and Answer again is the only control after the rows, %s',
  async (mode) => {
    backend(
      () => content(mode),
      () => [
        stored({
          result: 'correct',
          answer: ['cat', 'dog', 'Fox'],
          marks: ['correct', 'correct', 'correct'],
        }),
      ],
    )
    open()
    await screen.findAllByRole('button', { name: 'Answer again' })
    await act(async () => {})
    expect(
      within(forms()[0]).queryByRole('button', { name: /^Check/ }),
    ).toBeNull()
    // the unanswered second item keeps its "Check"
    expect(send(1).textContent).toBe('Check')
    expect(
      within(forms()[0]).getAllByRole('list', { name: 'Result per picture' }),
    ).toHaveLength(1)
    expect(puts()).toHaveLength(0)
  },
)

const pictureFixture = (mode: Mode) => {
  // the teacher has renamed "dog" to "pup" since the answer
  const labels = ['cat', 'pup', 'Fox', 'bird']
  return { mode, labels }
}

const changed = (extra: Record<string, unknown> = {}) =>
  stored({
    answer: ['cat', 'dog', 'Fox'],
    marks: ['correct', 'correct', 'correct'],
    result: 'wrong',
    itemChanged: true,
    ...extra,
  })

const alert = () => document.querySelector('[role="alert"]')
const marked = () =>
  Array.from(document.querySelectorAll('[aria-invalid="true"]'))
const noRows = () => {
  expect(screen.queryByRole('list', { name: 'Result per picture' })).toBeNull()
  // the mount report changes the frame's value with no student edit: only the note stands
  // (web-student-content R5-S11)
  expect(screen.queryByText('Result of your previous answer')).toBeNull()
}

test('[web-item-label-pictures/R7-S6] A renamed label shows picture 2 as unlabelled, the note and no rows, and Check is refused at that picture, pick', async () => {
  const { mode, labels } = pictureFixture('pick')
  backend(
    () => content(mode, labels),
    () => [changed()],
  )
  open()
  await ready()
  const form = forms()[0]
  const note = within(form).getByText(
    'The teacher changed this item after your answer.',
  )
  const line = within(form).getByText('Not correct')
  // the note stands inside the result block, above the item result line
  // (the result line sits in its own focusable wrapper since the #1106 frame)
  const block = note.closest('[role="status"]')?.parentElement
  expect(block).not.toBe(form)
  expect(block?.contains(line)).toBe(true)
  expect(
    note.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(selects(0).map(chosen)).toEqual(['cat', 'Choose', 'Fox'])
  expect(marked()).toEqual([])
  noRows()

  send(0).focus()
  fireEvent.click(send(0))
  await waitFor(() => expect(marked()).toHaveLength(1))
  expect(puts()).toHaveLength(0)
  expect(marked()).toEqual([selects(0)[1]])
  expect(document.activeElement).toBe(selects(0)[1])
  expect(within(form).getByText('Label this picture.')).toBeTruthy()
  noRows()
  expect(alert()).toBeNull()
})

test('[web-item-label-pictures/R7-S6] A renamed label placed on a picture is dropped and its group is marked, drag', async () => {
  const { mode, labels } = pictureFixture('drag')
  backend(
    () => content(mode, labels),
    () => [changed()],
  )
  open()
  await ready()
  const form = forms()[0]
  expect(
    within(form).getByText('The teacher changed this item after your answer.'),
  ).toBeTruthy()
  expect(placedOn('cat', 1)).not.toBeNull()
  expect(placedOn('Fox', 3)).not.toBeNull()
  expect(placedOn('dog', 2)).toBeNull()
  expect(
    within(form).getByRole('button', { name: 'Put here: picture 2' }),
  ).toBeTruthy()
  // the pool holds the new text and the unused one
  expect(bank(0).sort()).toEqual(['bird', 'pup'])
  noRows()

  send(0).focus()
  fireEvent.click(send(0))
  await waitFor(() => expect(marked()).toHaveLength(1))
  expect(puts()).toHaveLength(0)
  const group = within(form).getByRole('group', {
    name: 'Label for picture 2',
  })
  expect(marked()).toEqual([group])
  expect(document.activeElement).toBe(group)
  noRows()
})

test('[web-item-label-pictures/R7-S6] A fourth picture is empty, and Check is refused at it, type', async () => {
  backend(
    () => content('type', undefined, 4),
    () => [changed({ answer: ['cat', 'dog', 'Fox'] })],
  )
  open()
  await ready()
  const form = forms()[0]
  expect(
    within(form).getByText('The teacher changed this item after your answer.'),
  ).toBeTruthy()
  expect(boxes(0).map((box) => box.value)).toEqual(['cat', 'dog', 'Fox', ''])
  noRows()
  expect(within(form).getByText('Not correct')).toBeTruthy()

  send(0).focus()
  fireEvent.click(send(0))
  await waitFor(() => expect(marked()).toHaveLength(1))
  expect(puts()).toHaveLength(0)
  expect(marked()).toEqual([boxes(0)[3]])
  expect(document.activeElement).toBe(boxes(0)[3])
})

test('[web-item-label-pictures/R7-S6] A fourth picture in a pick item is reported as a fitted array of four and a label sends all four', async () => {
  backend(
    () => content('pick', ['cat', 'dog', 'Fox', 'bird'], 4),
    () => [changed()],
  )
  open()
  await ready()
  expect(selects(0).map(chosen)).toEqual(['cat', 'dog', 'Fox', 'Choose'])
  noRows()
  expect(within(forms()[0]).getByText('Not correct')).toBeTruthy()
  const last = selects(0)[3]
  fireEvent.change(last, {
    target: {
      value: Array.from(last.options).find(
        (option) => option.textContent === 'bird',
      )!.value,
    },
  })
  fireEvent.click(send(0))
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(bodyOf(puts()[0])).toEqual({ answer: ['cat', 'dog', 'Fox', 'bird'] })
})

test.each(MODES)(
  '[web-item-label-pictures/R7-S6] A removed last picture reports the answer cut to two, so the next Check is not refused at the answer, %s',
  async (mode) => {
    backend(
      () => content(mode, ['cat', 'dog', 'Fox', 'bird'], 2),
      () => [changed()],
    )
    open()
    await ready()
    const form = forms()[0]
    expect(
      within(form).getByText(
        'The teacher changed this item after your answer.',
      ),
    ).toBeTruthy()
    noRows()
    if (mode === 'type') {
      expect(boxes(0).map((box) => box.value)).toEqual(['cat', 'dog'])
    } else if (mode === 'pick') {
      expect(selects(0).map(chosen)).toEqual(['cat', 'dog'])
    } else {
      expect(placedOn('cat', 1)).not.toBeNull()
      expect(placedOn('dog', 2)).not.toBeNull()
    }
    fireEvent.click(send(0))
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(bodyOf(puts()[0])).toEqual({ answer: ['cat', 'dog'] })
  },
)

test.each(MODES)(
  '[web-item-label-pictures/R7-S9] "Answer again" empties the View, removes the result block and reports an empty answer once, %s',
  async (mode) => {
    backend(
      () => content(mode),
      () => [stored()],
    )
    open()
    await ready()
    const form = forms()[0]
    expect(rowsOf(form)).toEqual(ROWS)
    fireEvent.click(within(form).getByRole('button', { name: 'Answer again' }))
    const dialog = await screen.findByRole('dialog', {
      name: en.studentLesson.restart.item.title,
    })
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Answer again' }),
    )
    await waitFor(() =>
      expect(
        within(forms()[0]).queryByRole('button', { name: 'Answer again' }),
      ).toBeNull(),
    )
    await act(async () => {})

    // the View is empty and no result stays
    expect(rowsOf(forms()[0])).toEqual([])
    expect(within(forms()[0]).queryByText('Not correct')).toBeNull()
    if (mode === 'type') {
      expect(boxes(0).map((box) => box.value)).toEqual(['', '', ''])
    } else if (mode === 'pick') {
      expect(selects(0).map(chosen)).toEqual(['Choose', 'Choose', 'Choose'])
    } else {
      expect(placedOn('cat', 1)).toBeNull()
      expect(bank(0).sort()).toEqual(['Fox', 'bird', 'cat', 'dog'])
      expect(
        (
          within(forms()[0]).getByRole('button', {
            name: 'Start again',
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true)
      expect(
        within(forms()[0]).queryAllByRole('button', { pressed: true }),
      ).toHaveLength(0)
    }
    // focus is on "Check", never <body>
    expect(document.activeElement).toBe(send(0))

    // "Check" with no label marks every picture rather than posting an empty answer
    fireEvent.click(send(0))
    await waitFor(() => expect(marked()).toHaveLength(3))
    expect(puts()).toHaveLength(0)
  },
)

test.each(MODES)(
  '[web-item-label-pictures/R7-S9] "Answer again" after a right answer brings Check back with focus on it, %s',
  async (mode) => {
    backend(
      () => content(mode),
      () => [
        stored({
          result: 'correct',
          answer: ['cat', 'dog', 'Fox'],
          marks: ['correct', 'correct', 'correct'],
        }),
      ],
    )
    open()
    await screen.findAllByRole('button', { name: 'Answer again' })
    await act(async () => {})
    const form = forms()[0]
    expect(within(form).queryByRole('button', { name: /^Check/ })).toBeNull()
    fireEvent.click(within(form).getByRole('button', { name: 'Answer again' }))
    const dialog = await screen.findByRole('dialog', {
      name: en.studentLesson.restart.item.title,
    })
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Answer again' }),
    )
    await waitFor(() =>
      expect(
        within(forms()[0]).queryByRole('button', { name: 'Answer again' }),
      ).toBeNull(),
    )
    await act(async () => {})
    expect(send(0).textContent).toBe('Check')
    expect(document.activeElement).toBe(send(0))
    expect(rowsOf(forms()[0])).toEqual([])
  },
)
