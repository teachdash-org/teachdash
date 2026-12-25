import { expect, test } from 'vitest'
import { catalogueRowOf } from './catalogue'
import type { ItemTypeEntry, MarkedViewProps, ViewProps } from './registry'

type Entry = ItemTypeEntry<null, null, string[]>

const plain: (props: ViewProps<null, string[]>) => null = () => null
const marked: (props: MarkedViewProps<null, string[]>) => null = () => null

const GAP_FILL = catalogueRowOf('gap-fill')

const base = {
  code: GAP_FILL.code,
  names: GAP_FILL.names,
  icon: GAP_FILL.icon,
  initialPayload: () => null,
  draftPayload: () => null,
  outlineText: () => '',
  Editor: () => null,
  project: () => null,
} satisfies Omit<Entry, 'View' | 'marksInView'>

test('[web-student-content/R5-S19] Only an entry that marks in place has a View that takes the checked result', () => {
  const unflagged: Entry = { ...base, View: plain }
  const flagged: Entry = { ...base, View: marked, marksInView: true }
  // @ts-expect-error a View that takes `checked` needs `marksInView`
  const untied: Entry = { ...base, View: marked }

  expect([unflagged, flagged, untied].map((e) => e.marksInView)).toEqual([
    undefined,
    true,
    undefined,
  ])
})
