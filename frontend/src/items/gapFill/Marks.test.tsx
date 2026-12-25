import { cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, expect, test } from 'vitest'
import '../../i18n'
import type { ViewProps } from '../registry'
import { gapFillEntry, type GapFillContent } from './entry'

// The marks the gap-fill View draws at its gaps (web-student-content R5-S2 to R5-S4, R5-S8,
// R5-S16); the page's states are in `pages/StudentLessonPage.test.tsx`, the computed look in
// `e2e/studentLesson.spec.ts`.

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const View = gapFillEntry.View
const content: GapFillContent = {
  segments: [
    { type: 'text', text: 'A ' },
    { type: 'gap' },
    { type: 'text', text: ' and ' },
    { type: 'gap' },
    { type: 'text', text: ' here.' },
  ],
}

type Checked = {
  answer?: unknown
  marks?: unknown
  acceptedAnswers?: unknown
}

function show({
  lang = 'en',
  value,
  answer = ['cat', 'dog'],
  marks = ['correct', 'wrong'],
  acceptedAnswers = [
    ['cat', 'kitty'],
    ['mat', 'rug'],
  ],
}: Checked & { lang?: string; value?: string[] } = {}) {
  const props = {
    content,
    lang,
    answer: value ?? (Array.isArray(answer) ? answer : ['cat', 'dog']),
    onAnswer: () => {},
    checked: { answer, marks, acceptedAnswers },
  } as ViewProps<GapFillContent, string[]>
  return render(<View {...props} />)
}

const inputs = () => screen.getAllByRole('textbox') as HTMLInputElement[]
const text = () => document.querySelector('p')!
const descriptionOf = (input: HTMLInputElement) =>
  (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join('')
    .trim()
const marked = () =>
  inputs().map((input) =>
    /correct|wrong/.exec(input.className.replaceAll('tabular', ''))?.at(0),
  )

test.each([
  { ui: 'en', line: 'Right answer: mat or rug', no: 'Not correct' },
  { ui: 'ru', line: 'Правильный ответ: mat or rug', no: 'Неверно' },
])(
  '[web-student-content/R5-S2] Each gap is marked, the wrong one followed by its right answer ($ui)',
  async ({ ui, line, no }) => {
    await i18next.changeLanguage(ui)
    show()
    expect(marked()).toEqual(['correct', 'wrong'])
    // one hidden icon after each input
    const icons = text().querySelectorAll('svg')
    expect(icons).toHaveLength(2)
    for (const [at, icon] of icons.entries()) {
      expect(icon.closest('[aria-hidden="true"]')).toBeTruthy()
      expect(inputs()[at].parentElement!.contains(icon)).toBe(true)
    }
    // the right answer stands between the second icon and the next word
    expect(text().textContent).toMatch(new RegExp(`and .*${no} ${line} here.`))
    expect(text().textContent!.split(line)).toHaveLength(2)
  },
)

test('[web-student-content/R5-S2] The right answer keeps an end space before a word only', () => {
  const view = show({ marks: ['wrong', 'wrong'] })
  const spaced = () =>
    [...view.container.querySelectorAll('p [id] > span:last-child')].map(
      (answer) => answer.className.includes('spaceAfter'),
    )
  expect(spaced()).toEqual([true, true])
  view.unmount()
  // before a full stop, and at the end of the paragraph
  const punctuated = render(
    <View
      {...({
        content: {
          segments: [
            { type: 'gap' },
            { type: 'text', text: '. ' },
            { type: 'gap' },
          ],
        },
        lang: 'en',
        answer: ['cat', 'dog'],
        onAnswer: () => {},
        checked: {
          answer: ['cat', 'dog'],
          marks: ['wrong', 'wrong'],
          acceptedAnswers: [['kitty'], ['mat']],
        },
      } as ViewProps<GapFillContent, string[]>)}
    />,
  )
  const answers = punctuated.container.querySelectorAll(
    'p [id] > span:last-child',
  )
  expect(answers).toHaveLength(2)
  for (const answer of answers) {
    expect(answer.className).not.toContain('spaceAfter')
  }
})

test('[web-student-content/R5-S2] An empty wrong gap is marked and followed by its right answer', () => {
  show({ answer: ['', ''] })
  expect(marked()).toEqual(['correct', 'wrong'])
  expect(descriptionOf(inputs()[1])).toBe(
    'Not correct Right answer: mat or rug',
  )
})

test('[web-student-content/R5-S3] The right answers of a gap are joined in the content language', () => {
  show({
    lang: 'ru',
    marks: ['wrong', 'correct'],
    acceptedAnswers: [['котёнок', 'кот', 'кошка'], ['dog']],
  })
  const list = screen.getByText('котёнок, кот или кошка')
  expect(list.getAttribute('lang')).toBe('ru')
  expect(list.parentElement!.textContent).toBe(
    'Right answer: котёнок, кот или кошка',
  )
})

test('[web-student-content/R5-S3] One answer is shown alone, plain and whole, and none after a right gap', () => {
  const long = `<b>${'a'.repeat(200)}</b>`
  show({ marks: ['correct', 'wrong'], acceptedAnswers: [['cat'], [long]] })
  expect(screen.getByText(long).children).toHaveLength(0)
  expect(descriptionOf(inputs()[0])).toBe('Correct')
})

test('[web-student-content/R5-S3] A wrong gap with an empty accepted list is marked with no text', () => {
  show({ acceptedAnswers: [['cat'], []] })
  expect(marked()).toEqual(['correct', 'wrong'])
  expect(descriptionOf(inputs()[1])).toBe('Not correct')
  expect(text().textContent).not.toContain('Right answer')
})

test.each([
  ['marks null', { marks: null }],
  ['marks of one element', { marks: ['correct'] }],
  ['acceptedAnswers null', { acceptedAnswers: null }],
  ['acceptedAnswers of three arrays', { acceptedAnswers: [['a'], [], []] }],
  ['answer of one string', { answer: ['cat'] }],
  ['marks not an array', { marks: 'correct' }],
  ['a mark that is a number', { marks: ['correct', 5] }],
  ['an accepted list that is a string', { acceptedAnswers: [['a'], 'b'] }],
  ['answer null', { answer: null }],
  ['all of them null', { answer: null, marks: null, acceptedAnswers: null }],
])(
  '[web-student-content/R5-S4] With %s no gap is marked and nothing throws',
  (_name, over) => {
    show(over)
    expect(inputs()).toHaveLength(2)
    expect(marked()).toEqual([undefined, undefined])
    expect(text().querySelector('svg')).toBeNull()
    expect(text().textContent).not.toContain('Right answer')
  },
)

test('[web-student-content/R5-S4] Units that line up are marked', () => {
  show()
  expect(marked()).toEqual(['correct', 'wrong'])
})

test('[web-student-content/R5-S8] A malformed content language lists in the UI language', () => {
  show({ lang: 'e n', acceptedAnswers: [['a'], ['cat', 'kitty']] })
  expect(screen.getByText('cat or kitty')).toBeTruthy()
})

test.each([
  {
    ui: 'en',
    lang: 'ru',
    names: ['Gap 1', 'Gap 2'],
    correct: 'Correct',
    wrong: 'Not correct',
    line: 'Right answer: mat или rug',
  },
  {
    ui: 'ru',
    lang: 'en',
    names: ['Пропуск 1', 'Пропуск 2'],
    correct: 'Верно',
    wrong: 'Неверно',
    line: 'Правильный ответ: mat or rug',
  },
])(
  '[web-student-content/R5-S16] A screen reader gets the name, the result word and the right answer ($ui)',
  async ({ ui, lang, names, correct, wrong, line }) => {
    await i18next.changeLanguage(ui)
    const view = show({ lang })
    for (const [at, name] of names.entries()) {
      expect(screen.getByRole('textbox', { name })).toBe(inputs()[at])
    }
    expect(inputs().map(descriptionOf)).toEqual([correct, `${wrong} ${line}`])
    expect(
      view.container.querySelector(
        '[aria-invalid], [role="alert"], [role="status"], [aria-live]',
      ),
    ).toBeNull()
    // no tab stop besides the inputs
    expect(
      view.container.querySelectorAll('a, button, [tabindex]'),
    ).toHaveLength(0)
    // the UI words carry the UI language, the answers the content language
    expect(screen.getByText(correct).getAttribute('lang')).toBe(ui)
    expect(screen.getByText(wrong).getAttribute('lang')).toBe(ui)
    const answers = view.container.querySelector(`p [lang="${ui}"] > [lang]`)!
    expect(answers.getAttribute('lang')).toBe(lang)
    expect(answers.parentElement!.textContent).toBe(line)
  },
)
