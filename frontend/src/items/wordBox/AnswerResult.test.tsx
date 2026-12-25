import { cleanup, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'
import '../../i18n'
import { AnswerResultItem } from '../../ui/AnswerResultItem'
import { wordBoxEntry, type WordBoxContent } from './entry'

// The word-box AnswerResult (web-item-word-box R6-S1, R6-S2, R6-S4, R6-S8, component parts).

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const AnswerResult = wordBoxEntry.AnswerResult!
const contentOf = (gaps: number, wordBox: string[]): WordBoxContent => ({
  segments: Array.from({ length: gaps }, () => [
    { type: 'text' as const, text: 'A ' },
    { type: 'gap' as const },
  ]).flat(),
  wordBox,
})

type Props = {
  content?: WordBoxContent
  answer?: unknown
  marks?: unknown
  acceptedAnswers?: unknown
  lang?: string
}

function show({
  content = contentOf(2, ['ran', 'go']),
  answer = ['go', 'ran'],
  marks = ['correct', 'correct'],
  acceptedAnswers = [['go'], ['ran']],
  lang = 'en',
}: Props = {}) {
  return render(
    <AnswerResult
      content={content}
      answer={answer as (string | null)[]}
      marks={marks}
      acceptedAnswers={acceptedAnswers}
      lang={lang}
    />,
  )
}

const rowsOf = (name: string) =>
  within(screen.getByRole('list', { name })).getAllByRole('listitem')

test.each([
  {
    ui: 'en',
    name: 'Result per gap',
    ok: 'Correct',
    gap: (n: number) => `Gap ${n}`,
  },
  {
    ui: 'ru',
    name: 'Результат по пропускам',
    ok: 'Верно',
    gap: (n: number) => `Пропуск ${n}`,
  },
])(
  '[web-item-word-box/R6-S1] A correct result has a row for every gap, UI language $ui',
  async ({ ui, name, ok, gap }) => {
    await i18next.changeLanguage(ui)
    show()

    const list = screen.getByRole('list', { name })
    expect(list.tagName).toBe('OL')
    const rows = rowsOf(name)
    expect(rows.map((row) => row.textContent)).toEqual([
      `${ok}${gap(1)} go`,
      `${ok}${gap(2)} ran`,
    ])
    for (const row of rows) {
      expect(row.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
      expect(row.querySelector('p')).toBeNull()
      expect(row.querySelector('span[lang]')?.getAttribute('lang')).toBe('en')
    }
    expect(list.querySelectorAll('a, button, input, [tabindex]')).toHaveLength(
      0,
    )
  },
)

test.each([
  {
    ui: 'en',
    name: 'Result per gap',
    ok: 'Correct',
    wrong: 'Not correct',
    gap: (n: number) => `Gap ${n}`,
    right: 'Right answer: ',
  },
  {
    ui: 'ru',
    name: 'Результат по пропускам',
    ok: 'Верно',
    wrong: 'Неверно',
    gap: (n: number) => `Пропуск ${n}`,
    right: 'Правильный ответ: ',
  },
])(
  '[web-item-word-box/R6-S2] A wrong result marks each gap and gives the right answer under a wrong gap, UI language $ui',
  async ({ ui, name, ok, wrong, gap, right }) => {
    await i18next.changeLanguage(ui)
    show({
      content: contentOf(4, ['go', 'go', 'go', 'ran', '**swim**']),
      answer: ['go', 'go', null, '  '],
      marks: ['correct', 'wrong', 'wrong', 'wrong'],
      acceptedAnswers: [['go'], ['ran'], ['go'], ['**swim**']],
    })

    const rows = rowsOf(name)
    expect(rows.map((row) => row.textContent)).toEqual([
      `${ok}${gap(1)} go`,
      `${wrong}${gap(2)} go${right}ran`,
      `${wrong}${gap(3)}${right}go`,
      `${wrong}${gap(4)}${right}**swim**`,
    ])
    expect(rows[0].querySelector('p')).toBeNull()
    expect(document.querySelector('strong, b, a')).toBeNull()
    const spans = Array.from(rows[1].querySelectorAll('span[lang]'))
    expect(spans.map((span) => span.textContent)).toEqual(['go', 'ran'])
    for (const span of spans) {
      expect(span.getAttribute('lang')).toBe('en')
      expect(span.getAttribute('style')).toBeNull()
    }
  },
)

const unlined = [
  { name: 'marks null', marks: null },
  { name: 'marks of one element', marks: ['correct'] },
  { name: 'marks with a number', marks: ['correct', 5] },
  {
    name: 'acceptedAnswers of three arrays',
    acceptedAnswers: [['a'], ['b'], ['c']],
  },
  { name: 'acceptedAnswers with a string', acceptedAnswers: [['a'], 'b'] },
  { name: 'answer of one element', answer: ['go'] },
  { name: 'answer null', answer: null },
  { name: 'all null', answer: null, marks: null, acceptedAnswers: null },
]

const View = wordBoxEntry.View

// The View given the same data as its checked result, its reports passed back as `answer`.
function CheckedView({ checked }: { checked: Props }) {
  const [value, setValue] = useState<unknown>(checked.answer)
  return (
    <View
      content={contentOf(2, ['ran', 'go'])}
      lang="en"
      answer={value as (string | null)[]}
      onAnswer={setValue}
      checked={{
        answer: checked.answer as (string | null)[],
        marks: checked.marks,
        acceptedAnswers: checked.acceptedAnswers,
      }}
    />
  )
}

const described = () =>
  Array.from(
    document.querySelectorAll('p button'),
    (control) =>
      document
        .getElementById(control.getAttribute('aria-describedby') ?? '')
        ?.textContent?.trim() ?? '',
  )

const lined = {
  answer: ['go', 'ran'],
  marks: ['correct', 'wrong'],
  acceptedAnswers: [['go'], ['go']],
}

test.each(unlined)(
  '[web-item-word-box/R6-S4] The View marks no gap for data that do not line up: $name',
  (props) => {
    render(<CheckedView checked={{ ...lined, ...props }} />)
    expect(document.querySelectorAll('p button')).toHaveLength(2)
    expect(described()).toEqual(['', ''])
    expect(document.querySelector('p [id]')).toBeNull()
  },
)

test('[web-item-word-box/R6-S4] The View marks the gaps that line up', () => {
  render(<CheckedView checked={lined} />)
  expect(described()).toEqual(['Correct', 'Not correct Right answer: go'])
})

test.each(unlined)(
  '[web-item-word-box/R6-S4] Rows that do not line up are not drawn: $name',
  (props) => {
    const { container } = show(props)
    expect(container.innerHTML).toBe('')
  },
)

test('[web-item-word-box/R6-S4] With lists that line up an answer element that is not a string shows the label alone', () => {
  show({
    answer: [5, 'ran'],
    marks: ['wrong', 'correct'],
  })
  expect(rowsOf('Result per gap').map((row) => row.textContent)).toEqual([
    'Not correctGap 1Right answer: go',
    'CorrectGap 2 ran',
  ])
})

test.each([
  { lang: '', spans: [] },
  { lang: 'en', spans: ['en', 'en', 'en', 'en'] },
])(
  '[web-item-word-box/R6-S8] The teacher’s results page shows the same rows, content language "$lang"',
  ({ lang, spans }) => {
    const { container } = render(
      <AnswerResultItem
        type="gap-fill-word-box"
        title={null}
        payload={{
          segments: [
            { type: 'gap', answer: 'go' },
            { type: 'text', text: ' and ' },
            { type: 'gap', answer: 'ran' },
          ],
          extraWords: [],
        }}
        result="wrong"
        answer={['ran', 'go']}
        marks={['wrong', 'wrong']}
        acceptedAnswers={[['go'], ['ran']]}
        lang={lang}
      />,
    )

    expect(screen.getByText('Not correct', { selector: 'p *, p' })).toBeTruthy()
    expect(rowsOf('Result per gap').map((row) => row.textContent)).toEqual([
      'Not correctGap 1 ranRight answer: go',
      'Not correctGap 2 goRight answer: ran',
    ])
    expect(container.querySelector('button')).toBeNull()
    expect(
      Array.from(container.querySelectorAll('[lang]'), (node) =>
        node.getAttribute('lang'),
      ),
    ).toEqual(spans)
  },
)
