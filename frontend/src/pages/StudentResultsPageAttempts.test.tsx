import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { listStudentResults } from '../api/studentResults'
import { onCaughtError } from '../caughtError'
import en from '../i18n/en.json'
import { setUiLanguage } from '../i18n'
import { setWide } from '../test-viewport'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const payload = {
  segments: [
    { type: 'text', text: 'The ' },
    { type: 'gap', answers: ['cat'] },
  ],
}

function entry(title: string, extra: Record<string, unknown>) {
  return {
    itemId: title,
    result: 'wrong',
    answer: ['kitty'],
    acceptedAnswers: [['cat']],
    marks: ['wrong'],
    item: { type: 'gap-fill', title, payload },
    ...extra,
  }
}

// Each unusable form of a count; `undefined` leaves the field out of the JSON.
const badNumbers: [string, unknown][] = [
  ['missing', undefined],
  ['null', null],
  ['a string', '2'],
  ['zero', 0],
  ['negative', -1],
  ['a fraction', 1.5],
  ['an object', { value: 2 }],
]
const badFlags: [string, unknown][] = [
  ['missing', undefined],
  ['null', null],
  ['"true"', 'true'],
  ['1', 1],
]

const unusableUsed = badNumbers.map(([name, value]) =>
  entry(`used ${name}`, { attempts: value, maxAttempts: 3 }),
)
const unusableMax = badNumbers.map(([name, value]) =>
  entry(`max ${name}`, { attempts: 2, maxAttempts: value }),
)
const unusableFlag = badFlags.map(([name, value]) =>
  entry(`flag ${name}`, { teacherOnly: value }),
)
const control = entry('control', {
  attempts: 2,
  maxAttempts: 3,
  teacherOnly: true,
})
const all = [...unusableUsed, ...unusableMax, ...unusableFlag, control]

function answerAll() {
  fetchMock.mockImplementation((url: string) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    if (path === 'me') {
      return Promise.resolve(
        Response.json({
          id: '1',
          name: 'Tess Teacher',
          email: 't@example.com',
          role: 'TEACHER',
          timeZone: 'UTC',
          nativeLanguage: 'en',
        }),
      )
    }
    if (path === 'languages') {
      return Promise.resolve(Response.json([{ code: 'en', content: false }]))
    }
    if (path === 'teacher/courses/c1') {
      return Promise.resolve(
        Response.json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        }),
      )
    }
    return Promise.resolve(Response.json(all))
  })
}

test('[web-course-students/R15-S5] the parser keeps only positive integers and a true teacherOnly', async () => {
  // given entries with missing and malformed values, and a valid control entry
  answerAll()

  // when the entries are read
  const results = await listStudentResults('c1', 's1', 'l1')
  const read = results.map(
    ({ itemId, attempts, maxAttempts, teacherOnly }) => ({
      itemId,
      attempts,
      maxAttempts,
      teacherOnly,
    }),
  )

  // then an unusable number is null on its own and teacherOnly is true only for `true`
  expect(read).toEqual([
    ...unusableUsed.map(({ itemId }) => ({
      itemId,
      attempts: null,
      maxAttempts: 3,
      teacherOnly: false,
    })),
    ...unusableMax.map(({ itemId }) => ({
      itemId,
      attempts: 2,
      maxAttempts: null,
      teacherOnly: false,
    })),
    ...unusableFlag.map(({ itemId }) => ({
      itemId,
      attempts: null,
      maxAttempts: null,
      teacherOnly: false,
    })),
    { itemId: 'control', attempts: 2, maxAttempts: 3, teacherOnly: true },
  ])
})

test('[web-course-students/R15-S5] the page shows neither text for unusable values and both for the valid entry', async () => {
  // given the same entries as stubbed answers
  answerAll()
  setWide(true)

  // when the results page shows them
  render(
    <MemoryRouter
      initialEntries={['/teacher/courses/c1/students/s1/lessons/l1']}
    >
      <App />
    </MemoryRouter>,
    { onCaughtError },
  )
  await screen.findByRole('heading', { level: 2, name: 'control' })

  const sectionOf = (name: string) =>
    screen.getByRole('heading', { level: 2, name }).parentElement!

  // then no unusable entry has the line or the badge, and each keeps heading, result and answer
  for (const { itemId } of all.slice(0, -1)) {
    const section = within(sectionOf(itemId))
    expect(section.queryByText(/Attempts/), itemId).toBeNull()
    expect(section.queryByText(en.items.hidden.label), itemId).toBeNull()
    // the result line and the hidden word of the wrong row
    expect(
      section.getAllByText(en.studentLesson.result.wrong),
      itemId,
    ).toHaveLength(2)
    expect(section.getByRole('listitem').textContent, itemId).toContain('kitty')
  }
  const section = within(sectionOf('control'))
  expect(section.getByText(en.items.hidden.label)).toBeTruthy()
  expect(section.getByText('Attempts: 2 of 3')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})
