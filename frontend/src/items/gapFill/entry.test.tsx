import { cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, expect, test } from 'vitest'
import '../../i18n'
import type { Item } from '../../api/items'
import { ItemRows } from '../../ui/ItemRows'
import { entryFor } from '../registry'

// The gap-fill entry of the application's registry (web-content-items R9-S3, R11-S6) and its
// row (the text parts of R11-S7).

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const entry = () => entryFor('gap-fill')!

test.each([
  {
    ui: 'en',
    names: ['Gaps', 'Gap fill', 'The student types the missing words.'],
  },
  {
    ui: 'ru',
    names: ['Пропуски', 'Пропуски', 'Ученик вписывает пропущенные слова.'],
  },
])(
  '[web-content-items/R9-S3] The gap-fill entry, UI language $ui',
  async ({ ui, names }) => {
    // given the application's registry and the UI language
    await i18next.changeLanguage(ui)

    // when the entry of the code `gap-fill` is read and its functions are called
    const gapFill = entry()

    // then its names are the three keys and its icon is tType
    expect(gapFill.code).toBe('gap-fill')
    expect(gapFill.names).toEqual({
      short: 'items.types.gapFill.short',
      full: 'items.types.gapFill.full',
      description: 'items.types.gapFill.description',
    })
    expect([
      i18next.t(gapFill.names.short),
      i18next.t(gapFill.names.full),
      i18next.t(gapFill.names.description),
    ]).toEqual(names)
    expect(gapFill.icon).toBe('tType')

    // and it has no starting payload and a draft payload of no segments, for either language
    expect(gapFill.initialPayload('en')).toBeNull()
    expect(gapFill.initialPayload('ru')).toBeNull()
    expect(gapFill.draftPayload?.('en')).toEqual({ segments: [] })
    expect(gapFill.draftPayload?.('ru')).toEqual({ segments: [] })

    // and project drops the answers
    const projected = gapFill.project({
      segments: [
        { type: 'text', text: 'I ' },
        { type: 'gap', answers: ['go', 'walk'] },
      ],
    })
    expect(projected).toEqual({
      segments: [{ type: 'text', text: 'I ' }, { type: 'gap' }],
    })
    const json = JSON.stringify(projected)
    expect(json).not.toContain('go')
    expect(json).not.toContain('walk')
    expect(json).not.toContain('answers')

    // and project never throws for a payload that is not {segments: array}, a null or a segment
    // of an unknown type
    for (const payload of [
      null,
      undefined,
      {},
      { segments: 'x' },
      { segments: [null, { type: 'other' }, { type: 'text', text: 'a' }] },
    ]) {
      expect(() => gapFill.project(payload)).not.toThrow()
    }
    expect(
      gapFill.project({
        segments: [null, { type: 'other' }, { type: 'text', text: 'a' }],
      }),
    ).toEqual({ segments: [{ type: 'text', text: 'a' }] })

    // and the entry has no answerBody and an AnswerResult
    expect(gapFill.answerBody).toBeUndefined()
    expect(gapFill.AnswerResult).toBeDefined()
  },
)

test('[web-content-items/R11-S6] outlineText writes each gap as ___ and gives the first non-blank line, never throwing', () => {
  const outline = entry().outlineText
  const text = (value: string) => ({ type: 'text', text: value })
  const gap = (answer: string) => ({ type: 'gap', answers: [answer] })
  expect(
    outline({
      segments: [
        text('\n\nI have a '),
        gap('kitty'),
        text(' to school.\nSecond line'),
      ],
    }),
  ).toBe('I have a ___ to school.')
  expect(outline({ segments: [gap('a'), gap('b')] })).toBe('______')
  expect(outline({ segments: [text('Hello')] })).toBe('Hello')
  expect(outline({ segments: [] })).toBe('')
  expect(outline(null)).toBe('')
  expect(outline({ segments: 'x' })).toBe('')
  expect(outline({ segments: [null, text('Hi')] })).toBe('Hi')
  expect(
    outline({ segments: [text('Я иду в '), gap('школу'), text('.')] }),
  ).toBe('Я иду в ___.')
  // never clamped
  const long = 'word '.repeat(100).trim()
  expect(outline({ segments: [text(long), gap('a')] })).toBe(`${long}___`)
})

function row(id: string, type: string, payload: unknown): Item {
  return {
    id,
    type,
    title: null,
    payload,
    position: 1,
    version: 1,
    teacherOnly: false,
    hint: null,
    maxAttempts: null,
    createdAt: '',
    updatedAt: '',
  }
}

test.each([
  {
    ui: 'en',
    name: 'Gaps, I have a ___ to school every single day of the week, even on holidays.',
    segments: [
      { type: 'text', text: 'I have a ' },
      { type: 'gap', answers: ['kitty'] },
      {
        type: 'text',
        text: ' to school every single day of the week, even on holidays.',
      },
    ],
  },
  {
    ui: 'ru',
    name: 'Пропуски, Я иду в ___ каждый день недели, даже в праздники.',
    segments: [
      { type: 'text', text: 'Я иду в ' },
      { type: 'gap', answers: ['школу'] },
      { type: 'text', text: ' каждый день недели, даже в праздники.' },
    ],
  },
])(
  '[web-content-items/R11-S7] The row of a gap-fill item shows the short name and the text with ___, UI language $ui',
  async ({ ui, name, segments }) => {
    await i18next.changeLanguage(ui)
    render(
      <ItemRows
        title="Vocabulary"
        items={[row('g1', 'gap-fill', { segments })]}
      />,
    )
    const button = screen.getByRole('button', { name })
    expect(button.querySelector('svg')).not.toBeNull()
  },
)
