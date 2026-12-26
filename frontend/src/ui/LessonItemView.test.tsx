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
import { gapFillEntry } from '../items/gapFill/entry'
import { theoryEntry } from '../items/theory/entry'
import { LessonItemView } from './LessonItemView'

afterEach(cleanup)

const SECRET = 'the student wrote this'

function boom(): never {
  throw new Error(SECRET)
}

const base = {
  names: { short: 'x', full: 'x', description: 'x' },
  icon: 'tTheory',
  initialPayload: () => ({}),
  outlineText: () => '',
  Editor: () => null,
} as const

// An entry whose `project` throws, and one whose `View` throws.
const projectThrows: ItemTypeEntry = {
  ...base,
  code: 'projectThrows',
  project: boom,
  View: () => <p>never shown</p>,
}
const viewThrows: ItemTypeEntry = {
  ...base,
  code: 'viewThrows',
  project: (payload) => payload,
  View: boom,
}
const registry: readonly AnyItemTypeEntry[] = [
  theoryEntry,
  gapFillEntry,
  projectThrows,
  viewThrows,
]

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => logged.mockRestore())

function show(items: { id: string; type: string; title: string | null }[]) {
  return render(
    <ItemTypesContext value={registry}>
      {items.map((item) => (
        <LessonItemView
          key={item.id}
          itemId={item.id}
          type={item.type}
          title={item.title}
          lang="en"
          source={{ payload: { text: `Text of ${item.id}` } }}
        />
      ))}
    </ItemTypesContext>,
    { onCaughtError },
  )
}

test('[web-content-items/R22-S6] An item of an unregistered type is a muted line and the next item is shown as usual', () => {
  // given an item of a type with no entry, titled "Odd", followed by a theory item
  show([
    { id: 'i1', type: 'nope', title: 'Odd' },
    { id: 'i2', type: 'theory', title: null },
  ])

  // then the title and the unsupported line show, with no control
  expect(screen.getByRole('heading', { level: 3, name: 'Odd' })).toBeTruthy()
  expect(screen.getByText(en.studentLesson.unsupported)).toBeTruthy()
  expect(screen.queryAllByRole('button')).toHaveLength(0)
  expect(screen.queryAllByRole('textbox')).toHaveLength(0)

  // and the theory item after it is shown by its View over the projected content
  expect(screen.getByText('Text of i2')).toBeTruthy()
  expect(screen.getAllByText(en.studentLesson.unsupported)).toHaveLength(1)
})

test('[web-content-items/R22-S6] A registered type shows its registry View with no frame, no form and no button', () => {
  // given the registered type theory and the answerable gap-fill, with no answer frame
  show([{ id: 'i1', type: 'theory', title: 'Hello' }])

  // then the View shows its content and the unsupported line does not
  expect(screen.getByRole('heading', { level: 3, name: 'Hello' })).toBeTruthy()
  expect(screen.getByText('Text of i1')).toBeTruthy()
  expect(screen.queryByText(en.studentLesson.unsupported)).toBeNull()
  expect(document.querySelector('form')).toBeNull()
})

test('[web-content-items/R22-S7] A project or a View that throws shows its title and the muted line, and the other items stay', () => {
  // given one item of each: a throwing project, a throwing View, a null gap-fill, a working one
  const view = render(
    <ItemTypesContext value={registry}>
      <h1>Lesson</h1>
      {[
        { id: 'p', type: 'projectThrows', title: 'Project' },
        { id: 'v', type: 'viewThrows', title: 'Broken view' },
      ].map((item) => (
        <LessonItemView
          key={item.id}
          itemId={item.id}
          type={item.type}
          title={item.title}
          lang="en"
          source={{ payload: { text: SECRET } }}
        />
      ))}
      <LessonItemView
        itemId="g"
        type="gap-fill"
        title="Gaps"
        lang="en"
        source={{ payload: null }}
      />
      <LessonItemView
        itemId="t"
        type="theory"
        title="Fine"
        lang="en"
        source={{ payload: { text: 'Works' } }}
      />
    </ItemTypesContext>,
    { onCaughtError },
  )

  // then each item that throws shows its title and the line
  for (const name of ['Project', 'Broken view']) {
    const heading = screen.getByRole('heading', { level: 3, name })
    expect(
      heading.parentElement?.textContent?.includes(
        en.studentLesson.unsupported,
      ),
    ).toBe(true)
  }
  expect(screen.getAllByText(en.studentLesson.unsupported)).toHaveLength(2)

  // and the others are shown as usual, the page outside the items still there
  expect(screen.getByRole('heading', { level: 3, name: 'Gaps' })).toBeTruthy()
  expect(screen.getByText('Works')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  expect(view.container.textContent).not.toContain('never shown')

  // and nothing of the item's content was written to the console
  const text = logged.mock.calls
    .flat()
    .map((arg: unknown) =>
      arg instanceof Error ? `${arg}${arg.stack}` : String(arg),
    )
    .join('\n')
  expect(text).not.toContain(SECRET)
})

test('[web-content-items/R22-S7] A throwing item is tried again when its payload changes', () => {
  // given a throwing project
  const view = show([{ id: 'p', type: 'projectThrows', title: 'Project' }])
  expect(screen.getByText(en.studentLesson.unsupported)).toBeTruthy()

  // when the same item comes again as a type that works, the boundary starts over
  view.rerender(
    <ItemTypesContext value={registry}>
      <LessonItemView
        itemId="p"
        type="theory"
        title="Project"
        lang="en"
        source={{ payload: { text: 'Now works' } }}
      />
    </ItemTypesContext>,
  )
  expect(screen.getByText('Now works')).toBeTruthy()
})

test('An extra block of the page stands after the title, first when untitled, outside the item boundary', () => {
  // given a working item and one whose View throws, each with an extra block, and one without
  render(
    <ItemTypesContext value={registry}>
      {[
        { id: 'a', type: 'theory', title: 'Hello', extra: <p>Extra a</p> },
        { id: 'b', type: 'viewThrows', title: null, extra: <p>Extra b</p> },
        { id: 'c', type: 'theory', title: 'Plain', extra: undefined },
      ].map((item) => (
        <LessonItemView
          key={item.id}
          itemId={item.id}
          type={item.type}
          title={item.title}
          lang="en"
          source={{ payload: { text: `Text of ${item.id}` } }}
          extra={item.extra}
        />
      ))}
    </ItemTypesContext>,
    { onCaughtError },
  )

  // then it follows the title, comes first without one and outlives a failing View
  const heading = screen.getByRole('heading', { name: 'Hello' })
  expect(heading.nextElementSibling?.textContent).toBe('Extra a')
  const failed = screen.getByText('Extra b')
  expect(failed.previousElementSibling).toBeNull()
  expect(failed.nextElementSibling?.textContent).toBe(
    en.studentLesson.unsupported,
  )
  const plain = screen.getByRole('heading', { name: 'Plain' })
    .parentElement as HTMLElement
  expect(plain.textContent).toBe('PlainText of c')
})
