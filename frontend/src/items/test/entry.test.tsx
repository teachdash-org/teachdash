import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { ITEM_TYPES } from '../registry'
import { testEntry, type TestContent } from './entry'

// The test entry and its View (web-item-test R1-S1, R3-S1, R3-S2, R3-S4, R3-S8 and R4-S3) over
// the application's registry (`ITEM_TYPES`). The look and
// the layout of R3-S5 and R3-S6 are computed styles, which are in `e2e/itemTest.spec.ts`.

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  vi.restoreAllMocks()
})

const View = testEntry.View
const registry = ITEM_TYPES

const content = (
  ...questions: {
    text: string
    multiple?: boolean
    options: string[]
  }[]
): TestContent =>
  ({
    questions: questions.map((question) => ({
      text: question.text,
      ...(question.multiple === undefined
        ? {}
        : { multiple: question.multiple }),
      options: question.options.map((text) => ({ text })),
    })),
  }) as TestContent
const R1 = content(
  {
    text: 'Which word is a verb?',
    multiple: false,
    options: ['run', 'table', 'blue'],
  },
  { text: 'Pick the colours', multiple: true, options: ['red', 'dog', 'blue'] },
  { text: 'Say hello', options: ['hi', 'bye'] },
)

const fieldsets = () =>
  Array.from(document.querySelectorAll('fieldset')) as HTMLFieldSetElement[]
const inputsOf = (fieldset: HTMLElement) =>
  Array.from(fieldset.querySelectorAll('input')) as HTMLInputElement[]
const checkedTexts = (fieldset: HTMLElement) =>
  inputsOf(fieldset)
    .filter((input) => input.checked)
    .map((input) => input.closest('label')!.textContent)

test.each([
  {
    ui: 'en',
    names: [
      'Test',
      'Multiple choice',
      'Questions with one or more right options.',
    ],
  },
  {
    ui: 'ru',
    names: [
      'Тест',
      'Тест с вариантами',
      'Вопросы с одним или несколькими верными вариантами.',
    ],
  },
])(
  '[web-item-test/R1-S1] The test entry, UI language $ui',
  async ({ ui, names }) => {
    // given a registry with the entry after Theory, gap fill, the list choice and Matching
    await i18next.changeLanguage(ui)

    // when the entry of the code `test` is read
    const entry = registry.find((e) => e.code === 'test')!

    // then it is the fifth entry, with the catalogue's names and the icon tTest
    expect(registry.indexOf(entry)).toBe(4)
    expect(registry.slice(0, 4).map((e) => e.code)).toEqual([
      'theory',
      'gap-fill',
      'dropdown',
      'matching',
    ])
    expect(entry.names).toEqual({
      short: 'items.types.test.short',
      full: 'items.types.test.full',
      description: 'items.types.test.description',
    })
    expect([
      i18next.t(entry.names.short),
      i18next.t(entry.names.full),
      i18next.t(entry.names.description),
    ]).toEqual(names)
    expect(entry.icon).toBe('tTest')

    // and the starting payload is null and the draft one has one question of two empty
    // options, a new object on each call, for either language
    const blank = {
      questions: [
        {
          text: '',
          multiple: false,
          options: [
            { text: '', correct: false },
            { text: '', correct: false },
          ],
        },
      ],
      unchecked: false,
    }
    expect(entry.initialPayload('en')).toBeNull()
    expect(entry.initialPayload('ru')).toBeNull()
    expect(entry.draftPayload?.('en')).toEqual(blank)
    expect(entry.draftPayload?.('ru')).toEqual(blank)
    expect(entry.draftPayload?.('en')).not.toBe(entry.draftPayload?.('en'))

    // and the answer frame takes the default body and sends with no client check: no
    // `answerBody` and no `check` and an `AnswerResult`
    expect(entry.answerBody).toBeUndefined()
    expect(entry.check).toBeUndefined()
    expect(typeof entry.AnswerResult).toBe('function')
  },
)

test('[web-item-test/R3-S1] The View shows a fieldset per question with the legend, the hint and the option rows', () => {
  // given the content of three questions, no `answer`, `onAnswer`, `disabled` or `errors`
  const { container } = render(<View content={R1} lang="en" />)

  // when the View is shown
  const sets = fieldsets()

  // then three fieldsets stand in the stored order, each legend holding the question text in
  // the content language, with no question number
  expect(sets).toHaveLength(3)
  expect(sets.map((s) => s.querySelector('legend')!.textContent)).toEqual([
    'Which word is a verb?',
    'Pick the colours',
    'Say hello',
  ])
  expect(sets[0].querySelector('legend [lang]')!.getAttribute('lang')).toBe(
    'en',
  )
  expect(container.textContent).not.toMatch(/Question \d|^1\.?/)

  // and the muted hint carries the UI language and describes the fieldset
  const hints = sets.map((s) =>
    document.getElementById(s.getAttribute('aria-describedby')!)!,
  )
  expect(hints.map((h) => h.textContent)).toEqual([
    'Choose one.',
    'Choose all that apply.',
    'Choose one.',
  ])
  expect(hints[0].getAttribute('lang')).toBe('en')
  expect(hints[0].tagName).toBe('P')
  expect(hints[0].getAttribute('aria-live')).toBeNull()

  // and the options are label rows of unchecked native radios (questions 1 and 3) or
  // checkboxes (question 2), in the stored order, with no key handler
  expect(inputsOf(sets[0]).map((i) => i.type)).toEqual([
    'radio',
    'radio',
    'radio',
  ])
  expect(inputsOf(sets[1]).map((i) => i.type)).toEqual([
    'checkbox',
    'checkbox',
    'checkbox',
  ])
  expect(inputsOf(sets[2]).map((i) => i.type)).toEqual(['radio', 'radio'])
  expect(sets.flatMap(inputsOf).some((i) => i.checked)).toBe(false)
  expect(
    sets.map((s) =>
      Array.from(s.querySelectorAll('li > label')).map((l) => l.textContent),
    ),
  ).toEqual([
    ['run', 'table', 'blue'],
    ['red', 'dog', 'blue'],
    ['hi', 'bye'],
  ])
  expect(container.querySelector('[tabindex]')).toBeNull()

  // and the DOM holds no `correct` flag, no data attribute and no live region
  expect(container.innerHTML).not.toMatch(/correct|data-/i)
  expect(
    container.querySelector('[aria-live],[role="status"],[role="alert"]'),
  ).toBeNull()
})

test('[web-item-test/R3-S1] The hint is in Russian under the Russian UI, with the content language on the texts', async () => {
  // given the UI language ru and a Russian content
  await i18next.changeLanguage('ru')
  render(
    <View
      content={content({
        text: 'Выберите глагол',
        multiple: false,
        options: ['бежать', 'стол'],
      })}
      lang="ru"
    />,
  )

  // when the View is shown
  const set = fieldsets()[0]

  // then the hint reads in Russian with the UI language and the texts carry the content one
  const hint = document.getElementById(set.getAttribute('aria-describedby')!)!
  expect(hint.textContent).toBe('Выберите один вариант.')
  expect(hint.getAttribute('lang')).toBe('ru')
  expect(set.querySelector('legend')!.textContent).toBe('Выберите глагол')
  expect(
    screen
      .getByLabelText('бежать')
      .closest('label')!
      .querySelector('[lang]')!
      .getAttribute('lang'),
  ).toBe('ru')
})

test('[web-item-test/R3-S1] The texts are shown literally and a question of two lines keeps its break', () => {
  // given the texts that Markdown, a formula or a link would turn into markup, and two lines
  const { container } = render(
    <View
      content={content(
        { text: '<b>x</b>', options: ['**a**', '$$a$$', '[l](u)'] },
        { text: 'line one\nline two', options: ['a', 'b'] },
      )}
      lang="en"
    />,
  )

  // when the View is shown
  // then each text is a text node of the characters and the markup holds nothing made from them
  const sets = fieldsets()
  expect(sets[0].querySelector('legend')!.textContent).toBe('<b>x</b>')
  expect(
    Array.from(sets[0].querySelectorAll('li > label')).map(
      (l) => l.textContent,
    ),
  ).toEqual(['**a**', '$$a$$', '[l](u)'])
  expect(container.querySelector('b, strong, a, math, .katex')).toBeNull()

  // and the legend keeps the line break of the text
  expect(sets[1].querySelector('legend')!.textContent).toBe(
    'line one\nline two',
  )
})

test('[web-item-test/R3-S2] A radio question takes one pick, a checkbox question any number', () => {
  // given the View of R3-S1
  render(<View content={R1} lang="en" />)
  const sets = fieldsets()
  const press = (text: string, set: HTMLElement) =>
    fireEvent.click(
      Array.from(set.querySelectorAll('li > label span')).find(
        (span) => span.textContent === text,
      )!,
    )

  // when the teacher presses the row "table", then "run" (the text, not the input)
  press('table', sets[0])
  expect(checkedTexts(sets[0])).toEqual(['table'])
  press('run', sets[0])

  // then only "run" is checked and the other questions are unchanged
  expect(checkedTexts(sets[0])).toEqual(['run'])
  expect(checkedTexts(sets[1])).toEqual([])
  expect(checkedTexts(sets[2])).toEqual([])

  // and in question 2 "red" and "blue" are both checked, and after "red" again only "blue"
  press('red', sets[1])
  press('blue', sets[1])
  expect(checkedTexts(sets[1])).toEqual(['red', 'blue'])
  press('red', sets[1])
  expect(checkedTexts(sets[1])).toEqual(['blue'])

  // and nothing but the native inputs is shown: no button, result or check
  expect(screen.queryAllByRole('button')).toHaveLength(0)
})

test('[web-item-test/R3-S1] In each fieldset the hint stands after the legend and before the options', () => {
  // given the content of R3-S1
  render(<View content={R1} lang="en" />)

  // then each fieldset holds its legend, then its hint, then its list of options
  expect(fieldsets()).toHaveLength(3)
  for (const fieldset of fieldsets()) {
    const hint = document.getElementById(
      fieldset.getAttribute('aria-describedby')!,
    )!
    expect(Array.from(fieldset.children).slice(0, 3)).toEqual([
      fieldset.querySelector('legend'),
      hint,
      fieldset.querySelector('ul'),
    ])
  }
})

test('[web-item-test/R3-S2] A press on the text of a row changes its native input once', () => {
  // given a View whose input change events are counted
  render(<View content={R1} lang="en" />)
  const changes = vi.fn()
  const sets = fieldsets()
  sets[1].addEventListener('change', changes)

  // when the text of the row "red" is pressed
  fireEvent.click(sets[1].querySelector('li > label span')!)

  // then the input changed once and is checked
  expect(changes).toHaveBeenCalledTimes(1)
  expect(checkedTexts(sets[1])).toEqual(['red'])
})

test('[web-item-test/R3-S3] Radio groups of one View and of two Views have their own names, which hold no hint', () => {
  // given two Views of two radio questions each
  const two = (a: string, b: string, c: string) =>
    content(
      { text: 'Q1', options: [a, b] },
      { text: 'Q2', options: [c, 'other'] },
    )
  const { rerender } = render(
    <>
      <View content={two('run', 'walk', 'table')} lang="en" />
      <View content={two('go', 'walk', 'chair')} lang="en" />
    </>,
  )
  const sets = fieldsets()
  const names = () => sets.map((s) => inputsOf(s)[0].name)

  // when "run" is picked in the first, then "walk" in the second, then "table" in Q2 of the first
  fireEvent.click(screen.getAllByLabelText('run')[0])
  fireEvent.click(screen.getAllByLabelText('walk')[1])
  fireEvent.click(screen.getByLabelText('table'))

  // then the four groups have four different names, every pick stays in its own group
  expect(new Set(names()).size).toBe(4)
  expect(checkedTexts(sets[0])).toEqual(['run'])
  expect(checkedTexts(sets[1])).toEqual(['table'])
  expect(checkedTexts(sets[2])).toEqual(['walk'])
  expect(checkedTexts(sets[3])).toEqual([])

  // and the names carry no word of the content, and a re-render does not change them
  const before = names()
  expect(before.join(' ')).not.toMatch(/run|walk|table|correct/)
  rerender(
    <>
      <View content={two('run', 'walk', 'table')} lang="en" />
      <View content={two('go', 'walk', 'chair')} lang="en" />
    </>,
  )
  expect(names()).toEqual(before)
})

const payloadR1 = {
  questions: [
    {
      text: 'Which word is a verb?',
      multiple: false,
      options: [
        { text: 'run', correct: true },
        { text: 'table', correct: false },
        { text: 'blue', correct: false },
      ],
    },
    {
      text: 'Pick the colours',
      multiple: true,
      options: [
        { text: 'red', correct: true },
        { text: 'dog', correct: false },
        { text: 'blue', correct: true },
      ],
    },
  ],
}
const stored = (...questions: unknown[]) => ({ questions })

test('[web-item-test/R3-S4] project gives the student shape in the stored order, with no correct flag', () => {
  // given the payload of the questions 1 and 2 of R1-S2 with `correct` flags
  // when project is called twice
  const first = testEntry.project(payloadR1)
  const second = testEntry.project(payloadR1)

  // then the result is the one key `questions` of {text, multiple, options: [{text}]}
  expect(Object.keys(first)).toEqual(['questions'])
  expect(first).toEqual({
    questions: [
      {
        text: 'Which word is a verb?',
        multiple: false,
        options: [{ text: 'run' }, { text: 'table' }, { text: 'blue' }],
      },
      {
        text: 'Pick the colours',
        multiple: true,
        options: [{ text: 'red' }, { text: 'dog' }, { text: 'blue' }],
      },
    ],
  })
  expect(JSON.stringify(first)).not.toContain('correct')
  expect(second).toEqual(first)
})

test('[web-item-test/R3-S4] project leaves out blank, non-text, repeated and unusable parts', () => {
  const opts = (...texts: unknown[]) =>
    texts.map((text) => ({ text, correct: false }))
  const question = (text: unknown, options: unknown[], multiple?: unknown) => ({
    text,
    ...(multiple === undefined ? {} : { multiple }),
    options,
  })
  const project = (...questions: unknown[]) =>
    testEntry.project(stored(...questions) as never).questions

  // a question with a blank text between two good ones is left out
  expect(
    project(
      question('A', opts('x', 'y')),
      question(' \t', opts('x', 'y')),
      question('B', opts('x', 'y')),
    ).map((x) => x.text),
  ).toEqual(['A', 'B'])
  // a blank option is left out, a repeat of an earlier one too
  expect(project(question('A', opts('x', '  ', 'y')))[0].options).toEqual([
    { text: 'x' },
    { text: 'y' },
  ])
  expect(project(question('A', opts('a', 'b', 'a', 'c')))[0].options).toEqual([
    { text: 'a' },
    { text: 'b' },
    { text: 'c' },
  ])
  // `multiple` is a boolean, false when absent
  expect(project(question('A', opts('x', 'y')))[0].multiple).toBe(false)
  expect(project(question('A', opts('x', 'y'), true))[0].multiple).toBe(true)
  expect(project(question('A', opts('x', 'y'), 'true'))[0].multiple).toBe(false)
  // a question with every option blank is left out, one with one option stays
  expect(project(question('A', opts('', ' ')))).toEqual([])
  expect(project(question('A', opts('x', '')))).toHaveLength(1)
  // a null question, a non-string text, a null option and a non-string option text
  expect(
    project(
      null,
      question(5, opts('x', 'y')),
      question('A', [null, { text: 5 }, { text: 'x' }, 'x']),
    ),
  ).toEqual([{ text: 'A', multiple: false, options: [{ text: 'x' }] }])
  // the options are never shuffled or rotated
  expect(
    project(question('A', opts('d', 'c', 'b', 'a')))[0].options.map(
      (o) => o.text,
    ),
  ).toEqual(['d', 'c', 'b', 'a'])
})

test('[web-item-test/R3-S4] project is total over null and unknown data', () => {
  for (const payload of [
    null,
    { questions: 'x' },
    { questions: [] },
    {},
    5,
    'x',
    { questions: [null, 3] },
  ]) {
    expect(testEntry.project(payload as never)).toEqual({ questions: [] })
  }
})

test('[web-item-test/R3-S8] Picks are local, kept by index, dropped when the option is gone, and the controlled props are ignored', () => {
  // given the View of R3-S1 with "run" picked in question 1 and "red" and "blue" in question 2
  const { rerender } = render(<View content={R1} lang="en" />)
  const sets = () => fieldsets()
  fireEvent.click(screen.getByLabelText('run'))
  fireEvent.click(screen.getAllByLabelText('red')[0])
  fireEvent.click(sets()[1].querySelectorAll('input')[2])
  expect(checkedTexts(sets()[1])).toEqual(['red', 'blue'])

  // when the text of "run" becomes "runs"
  const edited = content(
    {
      text: 'Which word is a verb?',
      multiple: false,
      options: ['runs', 'table', 'blue'],
    },
    {
      text: 'Pick the colours',
      multiple: true,
      options: ['red', 'dog', 'blue'],
    },
    { text: 'Say hello', options: ['hi', 'bye'] },
  )
  rerender(<View content={edited} lang="en" />)

  // then the pick stays on the same index and the option reads "runs"
  expect(checkedTexts(sets()[0])).toEqual(['runs'])

  // and after "blue" of question 2 is removed the pick for it is dropped, the others stay
  const removed = content(
    {
      text: 'Which word is a verb?',
      multiple: false,
      options: ['runs', 'table', 'blue'],
    },
    { text: 'Pick the colours', multiple: true, options: ['red', 'dog'] },
    { text: 'Say hello', options: ['hi', 'bye'] },
  )
  rerender(<View content={removed} lang="en" />)
  expect(checkedTexts(sets()[0])).toEqual(['runs'])
  expect(checkedTexts(sets()[1])).toEqual(['red'])

  // and a "blue" added again at that index is unchecked, the dropped pick does not come back
  rerender(<View content={edited} lang="en" />)
  expect(checkedTexts(sets()[1])).toEqual(['red'])

  // and with the controlled props given but no `onAnswer` the View still works on its own state
  rerender(
    <View
      content={edited}
      lang="en"
      answer={[[1], [], []]}
      disabled
      errors={{ 0: ['REQUIRED'] }}
    />,
  )
  fireEvent.click(screen.getByLabelText('hi'))
  expect(checkedTexts(sets()[2])).toEqual(['hi'])
  expect(checkedTexts(sets()[0])).toEqual(['runs'])
  expect(
    sets()
      .flatMap(inputsOf)
      .some((i) => i.disabled),
  ).toBe(false)
  expect(sets().some((set) => set.disabled)).toBe(false)
  expect(document.querySelector('[aria-invalid]')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()

  // and with `onAnswer` given the View is controlled: the picks shown are `answer`, a press
  // calls `onAnswer`, and `disabled` disables the rows
  const onAnswer = vi.fn()
  rerender(
    <View
      content={edited}
      lang="en"
      answer={[[1], [], []]}
      onAnswer={onAnswer}
      disabled
    />,
  )
  expect(checkedTexts(sets()[0])).toEqual(['table'])
  expect(checkedTexts(sets()[2])).toEqual([])
  expect(sets().every((set) => set.disabled)).toBe(true)
  rerender(
    <View
      content={edited}
      lang="en"
      answer={[[1], [], []]}
      onAnswer={onAnswer}
    />,
  )
  fireEvent.click(screen.getByLabelText('hi'))
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(onAnswer).toHaveBeenCalledWith([[1], [], [0]])
  expect(checkedTexts(sets()[2])).toEqual([])
})

test('[web-item-test/R3-S8] A pick for a question that is gone is dropped and a content with no question shows the muted line', () => {
  // given a pick in the second question
  const { rerender } = render(<View content={R1} lang="en" />)
  fireEvent.click(screen.getAllByLabelText('blue')[1])

  // when the question is removed, and then a question of the same index comes back
  rerender(
    <View content={content({ text: 'Q', options: ['a', 'b'] })} lang="en" />,
  )
  rerender(<View content={R1} lang="en" />)

  // then the pick does not come back
  expect(checkedTexts(fieldsets()[1])).toEqual([])

  // and an empty content shows the muted line and no fieldset
  rerender(<View content={{ questions: [] } as TestContent} lang="en" />)
  expect(
    screen.getByText('The text appears here as students will see it.'),
  ).toBeTruthy()
  expect(fieldsets()).toHaveLength(0)
})

test.each([
  [
    'the first question',
    stored({ text: 'Which word is a verb?' }, { text: 'Pick the colours' }),
    'Which word is a verb?',
  ],
  [
    'a blank first question, nothing from the later ones',
    stored({ text: '   ' }, { text: 'Pick' }),
    '',
  ],
  ['two lines', stored({ text: 'line one\nline two' }), 'line one'],
  [
    'a first line that is empty',
    stored({ text: '\n\nlate line' }),
    'late line',
  ],
  ['no question', stored(), ''],
  ['null', null, ''],
  ['questions that is a text', { questions: 'x' }, ''],
  ['a null question first', stored(null, { text: 'go', options: [] }), 'go'],
  ['a non-text text', stored({ text: 5, options: [] }), ''],
])('[web-item-test/R4-S3] outlineText gives %s', (_name, payload, expected) => {
  // given the payload, when outlineText is called, then it gives the text and never throws
  expect(testEntry.outlineText(payload as never)).toBe(expected)
})

test('[web-item-test/R4-S3] outlineText is never clamped or ended with an ellipsis', () => {
  const long = 'word '.repeat(200).trim()
  const outline = testEntry.outlineText(stored({ text: long }) as never)
  expect(outline).toBe(long)
  expect(outline.endsWith('…')).toBe(false)
})
