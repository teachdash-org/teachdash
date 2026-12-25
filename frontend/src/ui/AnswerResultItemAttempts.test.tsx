import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { onCaughtError } from '../caughtError'
import en from '../i18n/en.json'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  type ItemTypeEntry,
} from '../items/registry'
import { AnswerResultItem } from './AnswerResultItem'

function boom(): never {
  throw new Error('boom')
}

const base = {
  names: { short: 'x', full: 'x', description: 'x' },
  icon: 'tTheory',
  initialPayload: () => ({}),
  outlineText: () => '',
  Editor: () => null,
  View: () => null,
} as const

const registry: readonly AnyItemTypeEntry[] = [
  { ...base, code: 'noResult', project: (payload) => payload },
  {
    ...base,
    code: 'resultThrows',
    project: (payload) => payload,
    AnswerResult: boom,
  },
  {
    ...base,
    code: 'projectThrows',
    project: boom,
    AnswerResult: () => <p>never shown</p>,
  },
] as ItemTypeEntry[]

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  logged.mockRestore()
  cleanup()
})

const badge = en.items.hidden.label
const line = 'Attempts: 2 of 3'
const wrong = en.studentLesson.result.wrong

test.each([
  ['an unknown type', 'nope', 'Cats', 'Cats', 'wrong'],
  ['a type without AnswerResult', 'noResult', 'Cats', 'Cats', 'wrong'],
  ['a type whose AnswerResult throws', 'resultThrows', 'Cats', 'Cats', 'wrong'],
  ['a type whose project throws', 'projectThrows', 'Cats', 'Cats', 'wrong'],
  [
    'an item with no title',
    'gap-fill',
    null,
    en.items.types.gapFill.full,
    'wrong',
  ],
  ['an unknown result', 'noResult', 'Cats', 'Cats', 'later'],
])(
  '[web-course-students/R15-S6] %s keeps the badge and the attempts line',
  (_name, type, title, heading, result) => {
    // given a hidden and limited entry
    // when it is rendered
    render(
      <ItemTypesContext value={registry}>
        <AnswerResultItem
          type={type}
          title={title}
          payload={{}}
          result={result}
          answer={[]}
          marks={[]}
          acceptedAnswers={[]}
          lang="en"
          attempts={2}
          maxAttempts={3}
          teacherOnly
        />
      </ItemTypesContext>,
      { onCaughtError },
    )

    // then heading, badge, result line where known and attempts line show, in this order
    const section = screen.getByRole('heading', { level: 2, name: heading })
      .parentElement as HTMLElement
    const known = result === 'wrong' ? wrong : ''
    expect(section.textContent).toBe(`${heading}${badge}${known}${line}`)
  },
)
