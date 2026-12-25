import {
  cleanup,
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
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { LabelPicturesAnswerResult } from './AnswerResult'
import { labelPicturesEntry } from './entry'

// The teacher's results page with a picture labels item (web-item-label-pictures R7-S7): the
// same rows through `AnswerResultItem`, no View, over the application registry and a stubbed
// backend. The real backend is the Playwright test of the same scenario.

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const payload = {
  mode: 'pick',
  pictures: [
    { mediaId: 'm1', label: 'cat' },
    { mediaId: 'm2', label: 'dog', alt: 'A small dog' },
    { mediaId: 'm3', label: 'Fox' },
  ],
  extraLabels: ['bird'],
}

const entry = {
  itemId: 'i1',
  result: 'wrong',
  answer: ['cat', null, 'bird'],
  submittedAt: '2026-12-02T10:00:00Z',
  itemChanged: false,
  acceptedAnswers: [['cat'], ['dog'], ['Fox']],
  marks: ['correct', 'wrong', 'wrong'],
  checkedAt: null,
  comment: null,
  commentedAt: null,
  previous: null,
  item: { type: 'label-pictures', title: null, payload },
}

type Route = () => Response | Promise<Response>

function backend(course: Route) {
  const all: Record<string, Route> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Tess Teacher',
        email: 't@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'teacher/courses/c1': course,
    'teacher/courses/c1/students/s1/lessons/l1/answers': () =>
      Response.json([entry]),
    'teacher/courses/c1/students/s1/answers/unchecked': () => Response.json([]),
    'teacher/courses/c1/students/s1/progress': () =>
      Response.json({ lessons: [], total: {} }),
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler
        ? handler()
        : new Response(JSON.stringify({ status: 401, code: 'X' }), {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          }),
    )
  })
}

function open() {
  return render(
    <MemoryRouter
      initialEntries={['/teacher/courses/c1/students/s1/lessons/l1']}
    >
      <App />
    </MemoryRouter>,
    { onCaughtError },
  )
}

const course = (target: string | null, instruction: string) => () =>
  Response.json({
    id: 'c1',
    title: 'English B1',
    instructionLanguage: instruction,
    targetLanguage: target,
  })

test("[web-item-label-pictures/R7-S7] The teacher's page shows the heading, the result line and the rows, with no View and no lang when the content language is unknown", async () => {
  backend(() => new Response(null, { status: 500 }))
  const { container } = open()
  const list = await screen.findByRole('list', { name: 'Result per picture' })
  expect(
    screen.getByRole('heading', { level: 2, name: 'Picture labels' }),
  ).toBeTruthy()
  expect(
    screen.getAllByText('Not correct').filter((node) => !node.closest('ol')),
  ).toHaveLength(1)
  expect(Array.from(list.children).map((row) => row.textContent)).toEqual([
    'CorrectPicture 1Your label: cat',
    'Not correctPicture 2No labelRight answer: dog',
    'Not correctPicture 3Your label: birdRight answer: Fox',
  ])
  // the pictures come from the projected content of the snapshot, named by alt or "Picture n"
  expect(
    Array.from(list.querySelectorAll('img')).map((img) => [
      img.getAttribute('src'),
      img.getAttribute('alt'),
    ]),
  ).toEqual([
    ['/api/media/m1', 'Picture 1'],
    ['/api/media/m2', 'A small dog'],
    ['/api/media/m3', 'Picture 3'],
  ])
  // no View: no field, no select and no form on the page, no button in the result rows, no
  // button in the item's block but the teacher's comment button, and no list of labels
  const block = list.closest('section')!
  expect(
    container.querySelectorAll('input, select, textarea, form'),
  ).toHaveLength(0)
  expect(
    Array.from(block.querySelectorAll('button'), (one) => one.textContent),
  ).toEqual(['Add comment'])
  expect(list.querySelectorAll('button')).toHaveLength(0)
  expect(screen.queryByText('Choose')).toBeNull()
  // no answer key in the item's block: no data attribute and no attribute value that holds
  // "correct" (the page chrome around it is not the item)
  for (const element of [block, ...block.querySelectorAll('*')]) {
    expect(
      element.getAttributeNames().filter((name) => name.startsWith('data-')),
    ).toEqual([])
    for (const name of element.getAttributeNames()) {
      expect(element.getAttribute(name)!.toLowerCase()).not.toContain('correct')
    }
  }
  // an unknown content language leaves every label span without `lang`
  const spans = Array.from(list.querySelectorAll('span')).filter((span) =>
    ['cat', 'bird', 'dog', 'Fox'].includes(span.textContent ?? ''),
  )
  expect(spans.length).toBeGreaterThan(0)
  for (const span of spans) expect(span.hasAttribute('lang')).toBe(false)
})

test("[web-item-label-pictures/R7-S7] In Russian over an English course the label spans carry lang en, and the strings are the page's", async () => {
  await setUiLanguage('ru')
  backend(course('en', 'ru'))
  open()
  const text = ru.items.labelPictures.result
  const list = await screen.findByRole('list', { name: text.perPicture })
  await waitFor(() =>
    expect(list.querySelector('span[lang="en"]')).not.toBeNull(),
  )
  const labels = Array.from(list.querySelectorAll('span[lang="en"]')).map(
    (span) => span.textContent,
  )
  expect(labels).toEqual(['cat', 'dog', 'bird', 'Fox'])
  const second = within(list.children[1] as HTMLElement)
  expect(second.getByText(text.noLabel)).toBeTruthy()
})

test('[web-item-label-pictures/R7-S7] AnswerResult reads its props only and is exported from the type module, and it mounts with no frame', () => {
  expect(labelPicturesEntry.AnswerResult).toBe(LabelPicturesAnswerResult)
  const { container } = render(
    <LabelPicturesAnswerResult
      content={{
        mode: 'type',
        pictures: [{ url: '/api/media/a' }],
      }}
      answer={['cat']}
      marks={['correct']}
      acceptedAnswers={[['cat']]}
      lang=""
    />,
  )
  expect(container.querySelectorAll('li')).toHaveLength(1)
  expect(container.querySelector('form')).toBeNull()
})
