import { render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { LabelPicturesAnswerResult } from './AnswerResult'
import {
  answerInput,
  answerValues,
  copy,
  inRow,
  openStored,
  picture,
  preview,
  setUpEditorTests,
} from './editorTestSupport'
import { project } from './project'

// The accepted answers under a wrong result row (web-item-label-pictures R8): the component
// alone over the props of the lesson page and the teacher's results page, which mount it alike.

setUpEditorTests()

const rowsOf = () =>
  within(
    screen.getByRole('list', { name: copy().result.perPicture }),
  ).getAllByRole('listitem')

function show(props: {
  answers: string[][]
  marks: string[]
  accepted: string[][]
  lang: string
}) {
  const content = project({
    mode: 'type',
    pictures: props.answers.map((otherAnswers, at) => ({
      mediaId: `m${at}`,
      label: `l${at}`,
      caption: `caption ${at + 1}`,
      otherAnswers,
    })),
  })
  return render(
    <LabelPicturesAnswerResult
      content={content}
      answer={props.answers.map((_, at) => `sent ${at + 1}`)}
      marks={props.marks}
      acceptedAnswers={props.accepted}
      lang={props.lang}
    />,
  )
}

test.each([
  {
    lang: 'en',
    lists: ['ran', 'ran or sprinted', 'ran, sprinted, or jogged'],
  },
  {
    lang: 'ru',
    lists: ['ran', 'ran или sprinted', 'ran, sprinted или jogged'],
  },
  // no content language (the teacher's results): the UI language, and no `lang`
  { lang: '', lists: ['ran', 'ran or sprinted', 'ran, sprinted, or jogged'] },
])(
  '[web-item-label-pictures/R8-S16] A wrong row lists every accepted answer, content language "$lang"',
  ({ lang, lists }) => {
    show({
      answers: [[], [], [], []],
      marks: ['wrong', 'wrong', 'wrong', 'correct'],
      accepted: [
        ['ran'],
        ['ran', 'sprinted'],
        ['ran', 'sprinted', 'jogged'],
        ['sat', 'sits'],
      ],
      lang,
    })
    const rows = rowsOf()
    expect(rows.map((row) => row.textContent)).toEqual([
      `Not correctPicture 1Your label: sent 1Right answer: ${lists[0]}`,
      `Not correctPicture 2Your label: sent 2Right answer: ${lists[1]}`,
      `Not correctPicture 3Your label: sent 3Right answer: ${lists[2]}`,
      // a correct row has no right-answer line; the exact texts show no caption either
      'CorrectPicture 4Your label: sent 4',
    ])
    const list = within(rows[2]).getByText(lists[2])
    expect(list.getAttribute('lang')).toBe(lang || null)
  },
)

test('[web-item-label-pictures/R8-S16] A further answer that looks like markup is literal text in the result and in the editor', async () => {
  const odd = ['<b>x</b>', '$$a$$', '[l](u)']
  const stored = {
    mode: 'type' as const,
    pictures: [picture('A', { otherAnswers: odd }), picture('B')],
  }
  const result = show({
    answers: [odd, []],
    marks: ['wrong', 'correct'],
    accepted: [['A', ...odd], ['B']],
    lang: 'en',
  })
  const row = rowsOf()[0]
  const line = within(row).getByText('A, <b>x</b>, $$a$$, or [l](u)')
  expect(line.getAttribute('lang')).toBe('en')
  expect(row.querySelector('b, a, math, .katex')).toBeNull()
  result.unmount()

  await openStored(stored)
  expect(answerValues(1)).toEqual(odd)
  odd.forEach((text, at) => {
    const input = answerInput(1, at + 1)
    expect(input.value).toBe(text)
    expect(input.lang).toBe('en')
    const remove = inRow(1, `${copy().answers.remove}: ${text}, picture 1`)
    expect(remove.querySelector('b, a, math, .katex')).toBeNull()
    expect(input.closest('li')!.querySelector('b, a, math, .katex')).toBeNull()
    // the further answers stand nowhere else
    expect(preview().textContent).not.toContain(text)
  })
})
