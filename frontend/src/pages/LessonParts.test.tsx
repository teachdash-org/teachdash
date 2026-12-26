import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import '../i18n'
import type { Item } from '../api/items'
import { LessonParts } from './LessonParts'
import type { ReactNode } from 'react'
import type { PreviewPart } from './useLessonPreview'

afterEach(cleanup)

const item = (id: string, teacherOnly: boolean): Item => ({
  id,
  type: 'theory',
  title: `Title ${id}`,
  payload: { text: `Text ${id}` },
  version: 1,
  teacherOnly,
  position: 0,
  createdAt: '2026-12-02T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
  hint: null,
  maxAttempts: null,
})

const parts: PreviewPart[] = [
  {
    part: { id: 'p1', title: 'Warm-up' } as PreviewPart['part'],
    items: {
      status: 'ready',
      items: [item('i1', false), item('i2', true), item('i3', false)],
    },
  },
]

const show = (itemExtra?: (item: Item, partId: string) => ReactNode) =>
  render(
    <LessonParts
      parts={parts}
      lang="en"
      headingRef={() => {}}
      onRetryPart={() => {}}
      itemExtra={itemExtra}
    />,
  )

test('Each shown item gets the block the page gives for it and its part', () => {
  show((shown, partId) => (
    <p>
      Extra {partId}/{shown.id}
    </p>
  ))

  expect(screen.getAllByText(/^Extra /).map((el) => el.textContent)).toEqual([
    'Extra p1/i1',
    'Extra p1/i3',
  ])
})

test('Without the slot an item shows its title and content only', () => {
  show()

  const title = screen.getByRole('heading', { name: 'Title i1' })
  expect(title.parentElement?.textContent).toBe('Title i1Text i1')
})
