import { cleanup, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'
import '../../i18n'
import { dropdownEntry, type DropdownContent } from './entry'

// The dropdown AnswerResult (web-item-dropdown R6-S1, R6-S2, R6-S4, R6-S8 component part).

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const AnswerResult = dropdownEntry.AnswerResult!
const two: DropdownContent = {
  segments: [
    { type: 'text', text: 'A ' },
    { type: 'gap', options: ['is', 'was', 'are'] },
    { type: 'text', text: ' and ' },
    { type: 'gap', options: ['dog', 'cat'] },
  ],
}
const three: DropdownContent = {
  segments: [
    ...two.segments,
    { type: 'text', text: ' and ' },
    { type: 'gap', options: ['was', 'were'] },
  ],
}

type Props = {
  content?: DropdownContent
  answer?: unknown
  marks?: unknown
  acceptedAnswers?: unknown
  lang?: string
}

function show({
  content = two,
  answer = [1, 0],
  marks = ['correct', 'correct'],
  acceptedAnswers = [['was'], ['dog']],
  lang = 'en',
}: Props = {}) {
  return render(
    <AnswerResult
      content={content}
      answer={answer as (number | null)[]}
      marks={marks}
      acceptedAnswers={acceptedAnswers}
      lang={lang}
    />,
  )
}

test.each([
  { ui: 'en', name: 'Result per gap', ok: 'Correct' },
  { ui: 'ru', name: 'Результат по пропускам', ok: 'Верно' },
])(
  '[web-item-dropdown/R6-S1] A correct result has a row for every gap, UI language $ui',
  async ({ ui, name, ok }) => {
    await i18next.changeLanguage(ui)
    show()
    const list = screen.getByRole('list', { name })
    expect(list.tagName).toBe('OL')
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    const gap = (n: number) => (ui === 'en' ? `Gap ${n}` : `Пропуск ${n}`)
    expect(rows[0].textContent).toBe(`${ok}${gap(1)} was`)
    expect(rows[1].textContent).toBe(`${ok}${gap(2)} dog`)
    for (const row of rows) {
      expect(row.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
      expect(row.textContent).not.toMatch(/Right answer|Правильный ответ/)
    }
    expect(rows[0].querySelector('span[lang]')?.getAttribute('lang')).toBe('en')
    expect(rows[0].querySelector('span[lang]')?.textContent).toBe('was')
    expect(list.querySelectorAll('a, button, input, [tabindex]')).toHaveLength(
      0,
    )
  },
)

test.each([
  {
    ui: 'en',
    name: 'Result per gap',
    wrong: 'Not correct',
    right: 'Right answer: ',
  },
  {
    ui: 'ru',
    name: 'Результат по пропускам',
    wrong: 'Неверно',
    right: 'Правильный ответ: ',
  },
])(
  '[web-item-dropdown/R6-S2] A wrong result marks each gap and gives the right answer under a wrong gap, UI language $ui',
  async ({ ui, name, wrong, right }) => {
    await i18next.changeLanguage(ui)
    show({
      content: three,
      answer: [0, null, 1],
      marks: ['correct', 'wrong', 'wrong'],
      acceptedAnswers: [['is'], ['dog'], ['was']],
    })
    const rows = within(screen.getByRole('list', { name })).getAllByRole(
      'listitem',
    )
    const gap = (n: number) => (ui === 'en' ? `Gap ${n}` : `Пропуск ${n}`)
    expect(rows[0].textContent).toBe(
      `Correct${gap(1)} is`.replace(
        'Correct',
        ui === 'en' ? 'Correct' : 'Верно',
      ),
    )
    expect(rows[1].textContent).toBe(`${wrong}${gap(2)}${right}dog`)
    expect(rows[2].textContent).toBe(`${wrong}${gap(3)} were${right}was`)
    const line = rows[1].querySelector('p')!
    expect(line.querySelector('span')?.getAttribute('lang')).toBe('en')
    expect(rows[1].querySelector('p')?.textContent).toBe(`${right}dog`)
    expect(rows[0].querySelector('p')).toBeNull()
    // no clamp or ellipsis on the right answer
    expect(line.getAttribute('style')).toBeNull()
  },
)

const lined = [
  { name: 'marks null', marks: null },
  { name: 'marks of one element', marks: ['correct'] },
  {
    name: 'acceptedAnswers of three arrays',
    acceptedAnswers: [['a'], ['b'], ['c']],
  },
  { name: 'answer of one element', answer: [0] },
  { name: 'marks not an array', marks: 'correct' },
  { name: 'marks with a number', marks: ['correct', 5] },
  { name: 'acceptedAnswers with a string', acceptedAnswers: [['a'], 'b'] },
  { name: 'answer null', answer: null },
  {
    name: 'all null',
    answer: null,
    marks: null,
    acceptedAnswers: null,
  },
]

const View = dropdownEntry.View

// The View given the same data as its checked result, its reports passed back as `answer`.
function CheckedView({ checked }: { checked: Props }) {
  const [value, setValue] = useState<unknown>(checked.answer)
  return (
    <View
      content={two}
      lang="en"
      answer={value as (number | null)[]}
      onAnswer={setValue}
      checked={{
        answer: checked.answer as (number | null)[],
        marks: checked.marks,
        acceptedAnswers: checked.acceptedAnswers,
      }}
    />
  )
}

const described = () =>
  Array.from(
    document.querySelectorAll('select'),
    (control) =>
      document
        .getElementById(control.getAttribute('aria-describedby') ?? '')
        ?.textContent?.trim() ?? '',
  )

test.each(lined)(
  '[web-item-dropdown/R6-S4] The View marks no gap for data that do not line up: $name',
  (props) => {
    render(
      <CheckedView
        checked={{
          answer: [0, 1],
          marks: ['correct', 'wrong'],
          acceptedAnswers: [['is'], ['dog']],
          ...props,
        }}
      />,
    )
    expect(described()).toEqual(['', ''])
    expect(document.querySelector('p [id]')).toBeNull()
  },
)

test('[web-item-dropdown/R6-S4] The View marks the gaps that line up and none that shows "Choose" for a missing option', () => {
  render(
    <CheckedView
      checked={{
        answer: [0, 1],
        marks: ['correct', 'wrong'],
        acceptedAnswers: [['is'], ['dog']],
      }}
    />,
  )
  expect(described()).toEqual(['Correct', 'Not correct Right answer: dog'])
  cleanup()

  for (const answer of [
    [0, 7],
    [0, 1.5],
    [0, '1'],
  ]) {
    render(
      <CheckedView
        checked={{
          answer,
          marks: ['correct', 'wrong'],
          acceptedAnswers: [['is'], ['dog']],
        }}
      />,
    )
    expect(screen.getAllByRole<HTMLSelectElement>('combobox')[1].value).toBe('')
    expect(described()).toEqual(['Correct', ''])
    cleanup()
  }
})

test.each(lined)(
  '[web-item-dropdown/R6-S4] Rows that do not line up render nothing: $name',
  (props) => {
    const { container } = show({
      marks: ['correct', 'wrong'],
      acceptedAnswers: [['is'], ['dog']],
      answer: [0, 1],
      ...props,
    })
    expect(container.innerHTML).toBe('')
  },
)

test('[web-item-dropdown/R6-S4] An answer element with no option shows the label alone, with the right answer when the gap is wrong', () => {
  show({
    answer: [null, 7],
    marks: ['correct', 'wrong'],
    acceptedAnswers: [['is'], ['dog']],
  })
  const rows = screen.getAllByRole('listitem')
  expect(rows[0].textContent).toBe('CorrectGap 1')
  expect(rows[1].textContent).toBe('Not correctGap 2Right answer: dog')
  cleanup()
  show({
    answer: [1.5, '1' as unknown as number],
    marks: ['wrong', 'wrong'],
    acceptedAnswers: [['is'], ['dog']],
  })
  const odd = screen.getAllByRole('listitem')
  expect(odd[0].textContent).toBe('Not correctGap 1Right answer: is')
  expect(odd[1].textContent).toBe('Not correctGap 2Right answer: dog')
})

test('[web-item-dropdown/R6-S8] With no content language no span carries a lang attribute', () => {
  const { container } = show({
    answer: [1, 0],
    marks: ['wrong', 'correct'],
    acceptedAnswers: [['is'], ['dog']],
    lang: '',
  })
  expect(container.querySelectorAll('[lang]')).toHaveLength(0)
  const rows = screen.getAllByRole('listitem')
  expect(rows[0].textContent).toBe('Not correctGap 1 wasRight answer: is')
  expect(rows[1].textContent).toBe('CorrectGap 2 dog')
})
