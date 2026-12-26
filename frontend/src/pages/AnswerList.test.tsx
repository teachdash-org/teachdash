import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import '../i18n'
import type { StudentResult } from '../api/studentResults'
import en from '../i18n/en.json'
import { AnswerList, useAnswerList, type AnswerPart } from './AnswerList'
import { useUnsavedDrafts } from './useDraftGuard'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const review = en.lessonResults.review

const entry = (itemId: string): StudentResult => ({
  itemId,
  result: 'unchecked',
  answer: 'A small room.',
  marks: null,
  acceptedAnswers: null,
  submittedAt: '2026-12-02T10:00:00Z',
  checkedAt: null,
  comment: null,
  commentedAt: null,
  previous: null,
  attempts: null,
  maxAttempts: null,
  teacherOnly: false,
  item: { type: 'free-text', title: itemId, payload: { prompt: 'Write.' } },
})

// A host as the pages are: the list under a heading, its reads applied by the host.
function Host({
  answers: first,
  parts,
  numbers,
  scrollBox,
}: {
  answers: StudentResult[]
  parts?: AnswerPart[]
  numbers?: ReadonlyMap<string, number>
  scrollBox?: () => HTMLElement | null
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const { drafts, onUnsaved } = useUnsavedDrafts()
  const list = useAnswerList({ heading, drafts, scrollBox })
  const [answers, setAnswers] = useState(first)
  return (
    <>
      <h2 ref={heading}>Name</h2>
      <AnswerList
        list={list}
        answers={answers}
        reread={async () => {
          const next = answers.map((each) => ({ ...each }))
          list.beforeApply(next)
          setAnswers(next)
          return 'ok'
        }}
        courseId="c1"
        studentId="s1"
        lessonId="l1"
        lang="en"
        level={parts ? 3 : undefined}
        parts={parts}
        numbers={numbers}
        empty={<p>Nothing</p>}
        onUnsaved={onUnsaved}
      />
    </>
  )
}

// Presses "Mark correct" on a row that stands 100px higher once the answers are read again.
async function markWithMovingRow(scrollBox: () => HTMLElement | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 204 })),
  )
  const windowScroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  render(<Host answers={[entry('i1')]} scrollBox={scrollBox} />)
  const pressed = screen.getByRole('button', {
    name: `${review.markCorrect}: i1`,
  })
  const at = (top: number) => ({ top }) as DOMRect
  vi.spyOn(pressed, 'getBoundingClientRect')
    .mockReturnValue(at(200))
    .mockReturnValueOnce(at(300))
  fireEvent.click(pressed)
  await screen.findByText(review.saved)
  return windowScroll
}

test('A given scroll box, not the window, keeps the acted row in place', async () => {
  const box = document.createElement('div')
  box.scrollBy = vi.fn()

  const windowScroll = await markWithMovingRow(() => box)

  expect(vi.mocked(box.scrollBy).mock.calls).toEqual([
    [{ top: -100, behavior: 'instant' }],
  ])
  expect(windowScroll).not.toHaveBeenCalled()
})

test('A host that has no scroll box at the time of a read scrolls the window', async () => {
  const windowScroll = await markWithMovingRow(() => null)

  expect(windowScroll.mock.calls).toEqual([
    [{ top: -100, behavior: 'instant' }],
  ])
})

const headings = () =>
  screen
    .getAllByRole('heading')
    .map((heading) => `${heading.tagName} ${heading.textContent}`)

const parts = (second: string[]): AnswerPart[] => [
  { id: 'p1', title: 'Warm-up', itemIds: ['i2'] },
  { id: 'p2', title: 'Practice', itemIds: second },
  { id: 'p3', title: 'No answers here', itemIds: ['i9'] },
]
const numbers = new Map([
  ['i1', 2],
  ['i2', 1],
])

test('Answers stand under their part titles in lesson order, one of no known part before the first', () => {
  render(
    <Host
      answers={[entry('i1'), entry('i2'), entry('i3')]}
      parts={parts(['i1'])}
      numbers={numbers}
    />,
  )

  expect(headings()).toEqual([
    'H2 Name',
    'H3 i3',
    'H3 Warm-up',
    'H4 1. i2',
    'H3 Practice',
    'H4 2. i1',
  ])
})

test('An answer whose part arrives later moves under it and keeps its typed text', () => {
  const answers = [entry('i1'), entry('i2')]
  const { rerender } = render(<Host answers={answers} parts={parts([])} />)
  fireEvent.click(
    screen.getByRole('button', { name: `${review.addComment}: i1` }),
  )
  const field = screen.getByRole('textbox')
  fireEvent.change(field, { target: { value: 'Half a sentence' } })

  rerender(<Host answers={answers} parts={parts(['i1'])} />)

  expect(headings().slice(-2)).toEqual(['H3 Practice', 'H4 i1'])
  expect(screen.getByRole('textbox')).toBe(field)
  expect((field as HTMLTextAreaElement).value).toBe('Half a sentence')
})

test('A list with no answer shows what the host gives for it', () => {
  render(<Host answers={[]} parts={parts([])} />)

  expect(screen.getByText('Nothing')).toBeTruthy()
  expect(headings()).toEqual(['H2 Name'])
})
