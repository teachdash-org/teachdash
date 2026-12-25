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
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page with a label-pictures item and its result (web-item-label-pictures
// R7-S1 and R7-S8, the page parts), over the application registry and a stubbed backend.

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

type Mode = 'type' | 'pick' | 'drag'

const content = (mode: Mode) => ({
  mode,
  pictures: [
    { url: '/api/media/m1' },
    { url: '/api/media/m2', alt: 'A small dog' },
    { url: '/api/media/m3' },
  ],
  ...(mode === 'type' ? {} : { labels: ['dog', 'bird', 'Fox', 'cat'] }),
})

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

type Handler = () => Response | Promise<Response>

function backend(mode: Mode, extra: Record<string, Handler> = {}) {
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
                content: content(mode),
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

const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  })
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: ['cat', 'dog', 'bird'],
  marks: ['correct', 'correct', 'wrong'],
  acceptedAnswers: [['cat'], ['dog'], ['Fox']],
  itemChanged: false,
  ...extra,
})
const resultRows = () =>
  Array.from(
    screen.queryByRole('list', { name: 'Result per picture' })?.children ?? [],
  ).map((row) => row.textContent)
async function ready() {
  await screen.findByRole('list', { name: 'Result per picture' })
  await act(async () => {})
}

test('[web-item-label-pictures/R7-S1] The page shows the item result once and the rows under it, in the answer frame', async () => {
  backend('pick', {
    [`${LESSON}/answers`]: () =>
      Response.json([
        stored({
          result: 'correct',
          answer: ['cat', 'dog', 'Fox'],
          marks: ['correct', 'correct', 'correct'],
        }),
      ]),
  })
  const { container } = open()
  await ready()
  const form = container.querySelector('form')!
  expect(resultRows()).toEqual([
    'CorrectPicture 1Your label: cat',
    'CorrectPicture 2Your label: dog',
    'CorrectPicture 3Your label: Fox',
  ])
  // the visible result word is the item result line alone; the rows are no tab stop
  const visible = within(form)
    .getAllByText('Correct')
    .filter((node) => !node.closest('ol'))
  expect(visible).toHaveLength(1)
  const list = within(form).getByRole('list', { name: 'Result per picture' })
  expect(list.querySelectorAll('button, [tabindex]')).toHaveLength(0)
  // a right result has no "Check", and "Answer again" is the only control after the rows
  expect(screen.queryByRole('button', { name: /^Check/ })).toBeNull()
  expect(
    within(form)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['Answer again'])
})

test.each(['type', 'pick', 'drag'] as const)(
  '[web-item-label-pictures/R7-S8] After a result the View stays editable, and a new send replaces the rows, %s',
  async (mode) => {
    const held = pending()
    let reads = 0
    backend(mode, {
      [`${LESSON}/answers`]: () => {
        reads += 1
        return Response.json([
          reads === 1
            ? stored()
            : stored({
                result: 'correct',
                marks: ['correct', 'correct', 'correct'],
                answer: ['cat', 'dog', 'Fox'],
              }),
        ])
      },
      [PUT]: () => held.promise as unknown as Response,
    })
    const { container } = open()
    await ready()
    const before = resultRows()
    expect(before).toEqual([
      'CorrectPicture 1Your label: cat',
      'CorrectPicture 2Your label: dog',
      'Not correctPicture 3Your label: birdRight answer: Fox',
    ])
    const viewIcons = (root: Element) =>
      Array.from(root.querySelectorAll('svg')).filter(
        (icon) => !icon.closest('ol[aria-label]'),
      ).length
    const iconsBefore = viewIcons(container.querySelector('form')!)
    const live = screen.getAllByRole('status').map((s) => s.textContent)

    // the student changes a label without sending
    if (mode === 'type') {
      fireEvent.change(
        screen.getByRole('textbox', { name: 'Label for picture 3' }),
        {
          target: { value: 'Fox' },
        },
      )
    } else if (mode === 'pick') {
      const select = screen.getByRole('combobox', {
        name: 'Label for picture 3',
      }) as HTMLSelectElement
      fireEvent.change(select, {
        target: {
          value: Array.from(select.options).find(
            (option) => option.textContent === 'Fox',
          )!.value,
        },
      })
    } else {
      // the stored "bird" stands on picture 3: take it back, then put "Fox" there
      fireEvent.click(screen.getByRole('button', { name: 'bird, picture 3' }))
      fireEvent.click(screen.getByRole('button', { name: 'Fox' }))
      fireEvent.click(
        screen.getByRole('button', { name: 'Put here: picture 3' }),
      )
    }

    expect(resultRows()).toEqual(before)
    // the changed answer is marked as unchecked (web-student-content R5-S6)
    screen.getByText('Result of your previous answer')
    const form = container.querySelector('form')!
    // the View carries no mark, icon or colour of the result: it draws the icons it had
    expect(form.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(viewIcons(form)).toBe(iconsBefore)
    // the frame's own live regions are not written (the drag status is the View's)
    if (mode !== 'drag') {
      expect(screen.getAllByRole('status').map((s) => s.textContent)).toEqual(
        live,
      )
    }
    expect(send().textContent).toBe('Check')
    expect((send() as HTMLButtonElement).disabled).toBe(false)
    expect(puts()).toHaveLength(0)

    fireEvent.click(send())
    await waitFor(() => expect(puts()).toHaveLength(1))
    // the second PUT carries the new answer, in every mode
    expect(JSON.parse(puts()[0][1].body as string)).toEqual({
      answer: ['cat', 'dog', 'Fox'],
    })
    expect(container.querySelector('[aria-busy="true"] ol')).not.toBeNull()
    expect(resultRows()).toEqual(before)

    held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
    await waitFor(() =>
      expect(resultRows()).toEqual([
        'CorrectPicture 1Your label: cat',
        'CorrectPicture 2Your label: dog',
        'CorrectPicture 3Your label: Fox',
      ]),
    )
    expect(container.querySelector('[aria-busy="true"]')).toBeNull()
    // the new result replaced the old one: no previous-answer line
    expect(screen.queryByText('Result of your previous answer')).toBeNull()
  },
)

// Picture 3 gets the label "Fox", or none (`null`), in the way of each mode.
function setThird(mode: Mode, label: string | null) {
  if (mode === 'type') {
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Label for picture 3' }),
      { target: { value: label ?? '' } },
    )
  } else if (mode === 'pick') {
    const select = screen.getByRole('combobox', {
      name: 'Label for picture 3',
    }) as HTMLSelectElement
    fireEvent.change(select, {
      target: {
        value: Array.from(select.options).find(
          (option) => option.textContent === (label ?? 'Choose'),
        )!.value,
      },
    })
  } else if (label === null) {
    fireEvent.click(screen.getByRole('button', { name: 'Fox, picture 3' }))
  } else {
    fireEvent.click(screen.getByRole('button', { name: label }))
    fireEvent.click(screen.getByRole('button', { name: 'Put here: picture 3' }))
  }
}
const rightStored = () =>
  Response.json([
    stored({
      result: 'correct',
      answer: ['cat', 'dog', 'Fox'],
      marks: ['correct', 'correct', 'correct'],
    }),
  ])
const checkButton = () => screen.queryByRole('button', { name: /^Check/ })
const previous = () => screen.queryByText('Result of your previous answer')

test.each(['type', 'pick', 'drag'] as const)(
  '[web-item-label-pictures/R7-S8] A right result: Check is gone, an edit brings it back with the previous-answer line, putting the label back hides both with no request, %s',
  async (mode) => {
    backend(mode, { [`${LESSON}/answers`]: rightStored })
    open()
    await ready()
    const before = resultRows()
    expect(checkButton()).toBeNull()
    expect(previous()).toBeNull()

    setThird(mode, null)
    const button = checkButton() as HTMLButtonElement
    expect(button.textContent).toBe('Check')
    expect(button.disabled).toBe(false)
    expect(previous()).not.toBeNull()
    expect(resultRows()).toEqual(before)

    setThird(mode, 'Fox')
    expect(checkButton()).toBeNull()
    expect(previous()).toBeNull()
    expect(resultRows()).toEqual(before)
    expect(puts()).toHaveLength(0)
  },
)

test.each(['type', 'pick', 'drag'] as const)(
  '[web-item-label-pictures/R7-S8] After a refused Check on an edited right answer the View drops the mark, Check stays shown with the answer restored and a press sends one PUT, %s',
  async (mode) => {
    backend(mode, { [`${LESSON}/answers`]: rightStored })
    open()
    await ready()
    setThird(mode, null)
    fireEvent.click(checkButton()!)
    await waitFor(() =>
      expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(
        1,
      ),
    )
    expect(puts()).toHaveLength(0)

    setThird(mode, 'Fox')
    // the View drops the mark of the changed picture, the frame keeps its unit errors
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0)
    expect(checkButton()).not.toBeNull()
    expect(previous()).toBeNull()

    fireEvent.click(checkButton()!)
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(JSON.parse(puts()[0][1].body as string)).toEqual({
      answer: ['cat', 'dog', 'Fox'],
    })
  },
)
