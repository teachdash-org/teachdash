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

// The student's lesson page with a drag item of the picture labels type in the answer frame
// (web-item-label-pictures R6-S3 to R6-S6, the page parts), over the application registry and a
// stubbed backend.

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

const content = (count = 3) => ({
  mode: 'drag',
  pictures: [
    { url: '/api/media/m1' },
    { url: '/api/media/m2' },
    { url: '/api/media/m3' },
  ].slice(0, count),
  labels: ['dog', 'bird', 'Fox', 'cat'],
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
const label = (text: string) =>
  within(
    screen.getByRole('list', { name: 'Labels' }),
  ).getByRole<HTMLButtonElement>('button', { name: text })
const putHere = (number: number) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: `Put here: picture ${number}`,
  })
const placed = (text: string, number: number) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: `${text}, picture ${number}`,
  })
const group = (number: number) =>
  screen.getByRole('group', { name: `Label for picture ${number}` })
const marked = () =>
  Array.from(document.querySelectorAll('[aria-invalid="true"]'))
const alert = () => document.querySelector('[role="alert"]')
const place = (text: string, number: number) => {
  fireEvent.click(label(text))
  fireEvent.click(putHere(number))
}
const stored = (answer: (string | null)[], result = 'wrong') =>
  Response.json([
    {
      itemId: 'i2',
      result,
      answer,
      marks: answer.map(() => 'wrong'),
      acceptedAnswers: answer.map(() => ['cat']),
      itemChanged: false,
    },
  ])

test('[web-item-label-pictures/R6-S3] A refused Check marks every unplaced picture on its group, focuses the first and sends nothing', async () => {
  backend(content())
  open()
  await ready()
  place('cat', 1)
  send().focus()
  fireEvent.click(send())
  await waitFor(() => expect(marked()).toHaveLength(2))
  expect(puts()).toHaveLength(0)
  expect(marked()).toEqual([group(2), group(3)])
  expect(document.activeElement).toBe(group(2))
  expect(
    screen.getAllByText(en.items.labelPictures.unitErrors.REQUIRED),
  ).toHaveLength(2)
  expect(alert()).toBeNull()
  expect((send() as HTMLButtonElement).disabled).toBe(false)
  // the placements stay, the empty "Put here" buttons stay disabled, the status says nothing
  expect(placed('cat', 1)).toBeTruthy()
  expect(putHere(2).disabled).toBe(true)
  expect(
    screen.getAllByRole('status').map((status) => status.textContent),
  ).toContain('“cat” put on picture 1.')
})

test('[web-item-label-pictures/R6-S3] Check from a stored answer with a label outside the pool marks that picture', async () => {
  backend(content(), {
    [`${LESSON}/answers`]: () => stored(['cat', 'zebra', 'Fox']),
  })
  open()
  await ready()
  expect(placed('cat', 1)).toBeTruthy()
  expect(putHere(2)).toBeTruthy()
  fireEvent.click(send())
  await waitFor(() => expect(marked()).toHaveLength(1))
  expect(marked()).toEqual([group(2)])
  expect(puts()).toHaveLength(0)
})

test('[web-item-label-pictures/R6-S4] A mark leaves when its picture is placed and the next Check marks again', async () => {
  backend(content())
  open()
  await ready()
  place('cat', 1)
  fireEvent.click(send())
  await waitFor(() => expect(marked()).toHaveLength(2))
  place('dog', 2)
  expect(marked()).toEqual([group(3)])
  expect(puts()).toHaveLength(0)
  fireEvent.click(send())
  await waitFor(() => expect(document.activeElement).toBe(group(3)))
  expect(marked()).toEqual([group(3)])
  expect(puts()).toHaveLength(0)
  place('Fox', 3)
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(bodyOf(puts()[0])).toEqual({ answer: ['cat', 'dog', 'Fox'] })
})

test('[web-item-label-pictures/R6-S4] A 400 at answer[1] marks picture 2, focuses it, and taking its label back clears the mark', async () => {
  backend(content(), {
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await ready()
  place('cat', 1)
  place('dog', 2)
  place('Fox', 3)
  send().focus()
  fireEvent.click(send())
  await waitFor(() => expect(marked()).toHaveLength(1))
  expect(marked()).toEqual([group(2)])
  expect(
    screen.getByText(
      'This label is not valid. Reload the lesson and label this picture again.',
    ),
  ).toBeTruthy()
  expect(document.activeElement).toBe(group(2))
  expect(alert()).toBeNull()
  fireEvent.click(placed('dog', 2))
  expect(marked()).toEqual([])
  fireEvent.click(send())
  await waitFor(() => expect(marked()).toHaveLength(1))
  expect(marked()).toEqual([group(2)])
  expect(puts()).toHaveLength(1)
})

test('[web-item-label-pictures/R6-S4] A 400 at the answer is the changed-item banner and an index past the count marks nothing', async () => {
  for (const errors of [
    [{ field: 'answer', code: 'TOO_SHORT' }],
    [{ field: 'answer[7]', code: 'INVALID_FORMAT' }],
  ]) {
    backend(content(), {
      [PUT]: () => problem(400, 'VALIDATION_FAILED', errors),
    })
    const view = open()
    await ready()
    place('cat', 1)
    place('dog', 2)
    place('Fox', 3)
    send().focus()
    fireEvent.click(send())
    await waitFor(() => expect(puts().length).toBeGreaterThan(0))
    if (errors[0].field === 'answer') {
      await screen.findByText(en.studentLesson.answerInvalid)
      expect(alert()).not.toBeNull()
    }
    await act(async () => {})
    expect(marked()).toEqual([])
    view.unmount()
    fetchMock.mockReset()
  }
})

test.each(['wrong', 'correct'] as const)(
  '[web-item-label-pictures/R6-S5] While the PUT is held every control is disabled, the selection is kept, one PUT is sent and focus comes back as R4-S26 says, %s',
  async (result) => {
    const held = pending()
    let reads = 0
    backend(content(), {
      [PUT]: () => held.promise as unknown as Response,
      [`${LESSON}/answers`]: () => {
        reads += 1
        return reads === 1
          ? Response.json([])
          : stored(['cat', 'dog', 'bird'], result)
      },
    })
    open()
    await ready()
    place('cat', 1)
    place('dog', 2)
    place('bird', 3)
    fireEvent.click(label('Fox'))
    send().focus()
    fireEvent.click(send())
    await waitFor(() => expect(puts()).toHaveLength(1))
    const buttons = () =>
      within(document.querySelector('form')!)
        .getAllByRole<HTMLButtonElement>('button')
        .filter((button) => button !== send())
    expect(buttons().every((button) => button.disabled)).toBe(true)
    expect(label('Fox').getAttribute('aria-pressed')).toBe('true')
    expect(send().textContent).toContain('Checking…')
    fireEvent.submit(send().closest('form')!)
    await act(async () => {})
    expect(puts()).toHaveLength(1)
    held.finish(Response.json({ itemId: 'i2', result }))
    await waitFor(() => expect(label('Fox').disabled).toBe(false))
    if (result === 'wrong') {
      await waitFor(() => expect(send().textContent).toBe('Check'))
      expect(document.activeElement).toBe(send())
    } else {
      // a right result has no "Check": focus is on the result line
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Check' })).toBeNull(),
      )
      const line = screen
        .getAllByText(en.studentLesson.result.correct)
        .map((text) => text.closest('[tabindex="-1"]'))
        .find((found) => found !== null && found.closest('form') !== null)
      expect(line).toBeTruthy()
      expect(document.activeElement).toBe(line)
    }
    expect(document.activeElement).not.toBe(document.body)
    expect(label('Fox').getAttribute('aria-pressed')).toBe('true')
    expect(placed('cat', 1)).toBeTruthy()
  },
)

test('[web-item-label-pictures/R6-S5] When the stored answers cannot be loaded every control and Check are disabled', async () => {
  backend(content(), {
    [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await screen.findByText(en.studentLesson.answersFailed)
  await act(async () => {})
  expect(label('dog').disabled).toBe(true)
  expect(putHere(1).disabled).toBe(true)
  expect((send() as HTMLButtonElement).disabled).toBe(true)
  fireEvent.submit(send().closest('form')!)
  await act(async () => {})
  expect(puts()).toHaveLength(0)
})
