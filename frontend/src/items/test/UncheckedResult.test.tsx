import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { AnswerResultItem } from '../../ui/AnswerResultItem'
import rows from '../../ui/ResultRows.module.css'
import type { TestPayload } from './Editor'
import { testEntry, type TestContent } from './entry'

// The teacher's rows of a test answer nobody marked (web-item-test R7-S14 to R7-S16).

afterEach(async () => {
  cleanup()
  await setUiLanguage('en')
})

const AnswerResult = testEntry.AnswerResult!

const content: TestContent = {
  unchecked: true,
  questions: [
    {
      text: 'Which word is a verb?',
      multiple: false,
      options: [{ text: 'read' }, { text: 'table' }],
    },
    {
      text: 'Pick two verbs',
      multiple: true,
      options: [{ text: 'read' }, { text: 'dog' }, { text: 'walk' }],
    },
    {
      text: 'Pick a number',
      multiple: false,
      options: [{ text: 'one' }, { text: 'two' }],
    },
  ],
}
const answer = [[0], [0, 2], []]

// The snapshot of the content, as the teacher's pages get it in `payload`.
const snapshot: TestPayload = {
  unchecked: true,
  questions: content.questions.map((question) => ({
    ...question,
    options: question.options.map((option) => ({ ...option, correct: false })),
  })),
}

function result(props: {
  content?: TestContent
  answer?: number[][]
  marks?: unknown
  acceptedAnswers?: unknown
}) {
  return render(
    <AnswerResult
      content={content}
      answer={answer}
      marks={null}
      acceptedAnswers={null}
      lang="en"
      {...props}
    />,
  )
}

function item(props: {
  payload?: TestPayload
  result?: string
  answer?: number[][]
}) {
  return render(
    <AnswerResultItem
      type="test"
      title="Verbs"
      payload={snapshot}
      result="unchecked"
      answer={answer}
      marks={null}
      acceptedAnswers={null}
      lang="en"
      {...props}
    />,
  )
}

// The unmarked rows: their names, label weight class and lines, and nothing that marks them.
function expectUnmarked(t: typeof en, lines: string[][]) {
  const list = screen.getByRole('list', {
    name: t.items.test.result.perQuestionAnswers,
  })
  expect(list.tagName).toBe('OL')
  expect(list.className).toBe(rows.stacked)
  const items = within(list).getAllByRole('listitem')
  expect(
    items.map((row) =>
      Array.from(row.querySelectorAll('p'), (line) => line.textContent),
    ),
  ).toEqual(lines)
  // nothing but those lines: no hidden word
  expect(items.map((row) => row.textContent)).toEqual(
    lines.map((each) => each.join('')),
  )
  for (const row of items) {
    expect(row.querySelector('p')!.className).toBe(rows.label)
    // the mark slot stays, empty, so the text keeps its place
    expect(row.firstElementChild!.className).toBe(rows.mark)
    expect(row.firstElementChild!.childElementCount).toBe(0)
    expect(row.querySelector('svg')).toBeNull()
    expect(within(row).queryByText(t.studentLesson.result.correct)).toBeNull()
    expect(within(row).queryByText(t.studentLesson.result.wrong)).toBeNull()
  }
  expect(list.textContent).not.toMatch(/Right answer|Правильный ответ/)
}

const enLines = [
  ['Which word is a verb?', 'Your answer: read'],
  ['Pick two verbs', 'Your answer: read and walk'],
  ['Pick a number', 'No answer'],
]

test.each([
  { ui: 'en' as const, bundle: en, lines: enLines },
  {
    ui: 'ru' as const,
    bundle: ru,
    lines: [
      ['Which word is a verb?', 'Ваш ответ: read'],
      ['Pick two verbs', 'Ваш ответ: read и walk'],
      ['Pick a number', 'Нет ответа'],
    ],
  },
])(
  '[web-item-test/R7-S14] The teacher sees one unmarked row per question, UI language $ui',
  async ({ ui, bundle, lines }) => {
    await setUiLanguage(ui)
    // the content language is English in both runs, so the joined options follow it
    render(
      <AnswerResult
        content={content}
        answer={answer}
        marks={null}
        acceptedAnswers={null}
        lang={ui}
      />,
    )
    expect(bundle.items.test.result.perQuestionAnswers).toBe(
      ui === 'en' ? 'Answer per question' : 'Ответ по каждому вопросу',
    )
    expectUnmarked(bundle, lines)
  },
)

test.each(['correct', 'wrong'] as const)(
  '[web-item-test/R7-S15] A verdict %s keeps the unmarked rows',
  (verdict) => {
    item({ result: verdict })
    expect(screen.getByText(en.studentLesson.result[verdict])).toBeTruthy()
    expectUnmarked(en, enLines)
  },
)

test('[web-item-test/R7-S16] A checked answer from before the switch keeps its marked rows', () => {
  result({
    marks: ['correct', 'wrong', 'wrong'],
    acceptedAnswers: [['read'], ['walk'], ['two']],
  })
  const list = screen.getByRole('list', {
    name: en.items.test.result.perQuestion,
  })
  const items = within(list).getAllByRole('listitem')
  expect(items.map((row) => row.querySelectorAll('svg').length)).toEqual([
    1, 1, 1,
  ])
  expect(items[0].textContent).toContain(en.studentLesson.result.correct)
  expect(items[1].textContent).toContain('Right answer: walk')
})

test('[web-item-test/R7-S16] A changed item draws the rows of the snapshot, the dropped option among them', () => {
  // the present item no longer has "walk"; the page passes the snapshot of the answer
  item({ payload: snapshot })
  expectUnmarked(en, enLines)
})

test.each([
  {
    name: 'an accepted list only',
    props: { acceptedAnswers: [['read'], ['walk'], ['two']] },
  },
  {
    name: 'marks only',
    props: { marks: ['correct', 'correct', 'correct'] },
  },
  {
    name: 'a short answer',
    props: { answer: [[0], [0, 2]] },
  },
])(
  '[web-item-test/R7-S16] Rows that do not line up are not drawn: $name',
  ({ props }) => {
    const { container } = result(props)
    expect(container.innerHTML).toBe('')
  },
)
