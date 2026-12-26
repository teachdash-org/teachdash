import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { onCaughtError } from '../caughtError'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import i18n from '../i18n'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  type ItemTypeEntry,
} from '../items/registry'
import { freeTextEntry } from '../items/free-text/entry'
import { gapFillEntry } from '../items/gapFill/entry'
import { matchingEntry } from '../items/matching/entry'
import { testEntry } from '../items/test/entry'
import { trueFalseEntry } from '../items/true-false/entry'
import { AnswerResultItem } from './AnswerResultItem'

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('en')
})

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
  View: () => null,
} as const

const projectThrows: ItemTypeEntry = {
  ...base,
  code: 'projectThrows',
  project: boom,
  AnswerResult: () => <p>never shown</p>,
}
const resultThrows: ItemTypeEntry = {
  ...base,
  code: 'resultThrows',
  project: (payload) => payload,
  AnswerResult: boom,
}
const noResult: ItemTypeEntry = {
  ...base,
  code: 'noResult',
  project: (payload) => payload,
}
const registry: readonly AnyItemTypeEntry[] = [
  gapFillEntry,
  freeTextEntry,
  testEntry,
  trueFalseEntry,
  projectThrows,
  resultThrows,
  noResult,
]

const payload = {
  segments: [
    { type: 'text', text: 'The ' },
    { type: 'gap', answers: ['cat', 'kitty'] },
    { type: 'text', text: ' and the ' },
    { type: 'gap', answers: ['mat'] },
  ],
}

type Item = Partial<React.ComponentProps<typeof AnswerResultItem>>

function show(items: Item[]) {
  return render(
    <ItemTypesContext value={registry}>
      {items.map((item, at) => (
        <AnswerResultItem
          key={at}
          type="gap-fill"
          title="Cats"
          payload={payload}
          result="wrong"
          answer={['kitty', 'dog']}
          marks={['correct', 'wrong']}
          acceptedAnswers={[[], ['mat']]}
          lang="en"
          {...item}
        />
      ))}
    </ItemTypesContext>,
    { onCaughtError },
  )
}

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => logged.mockRestore())

function noExtras(heading: string, result: string) {
  const section = screen.getByRole('heading', { level: 2, name: heading })
    .parentElement as HTMLElement
  expect(screen.queryByRole('list', { name: 'Result per gap' })).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(en.studentLesson.unsupported)).toBeNull()
  expect(section.textContent).toBe(`${heading}${result}`)
}

test('[web-course-students/R6-S1] A wrong gap-fill item shows the heading, the result line and the per-gap rows', () => {
  // given a wrong gap-fill item titled "Cats", one gap right and one wrong
  show([{}])

  // then the h2, the result line and the list "Result per gap" are shown
  expect(screen.getByRole('heading', { level: 2, name: 'Cats' })).toBeTruthy()
  // (the result line, then the hidden word of the wrong row)
  expect(screen.getAllByText('Not correct')).toHaveLength(2)
  const rows = screen
    .getByRole('list', { name: 'Result per gap' })
    .querySelectorAll('li')
  expect(rows).toHaveLength(2)
  expect(rows[0].textContent).toContain('kitty')
  expect(rows[1].textContent).toContain('dog')
  expect(rows[1].textContent).toContain('Right answer: mat')
  // and the sentence around the gaps is not shown, nor a control
  expect(screen.queryByText(/and the/)).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
})

test('[web-course-students/R6-S1] The three result lines show their words', () => {
  // given one item per result
  show([
    { title: 'A', result: 'correct', type: 'noResult' },
    { title: 'B', result: 'wrong', type: 'noResult' },
    { title: 'C', result: 'unchecked', type: 'noResult' },
  ])

  // then each has its word
  expect(screen.getByText('Correct')).toBeTruthy()
  expect(screen.getByText('Not correct')).toBeTruthy()
  expect(screen.getByText('Waiting for the teacher')).toBeTruthy()
})

test('[web-course-students/R6-S2] An entry with no AnswerResult shows the heading and the result line only', () => {
  // given a stub entry with no AnswerResult
  show([{ type: 'noResult', title: 'Describe your room', result: 'unchecked' }])

  // then the heading and the result line are all there is
  noExtras('Describe your room', 'Waiting for the teacher')
})

test('[web-course-students/R6-S2] An unknown type shows the heading and the result line only', () => {
  show([{ type: 'x-unknown', title: 'Odd', result: 'unchecked' }])
  noExtras('Odd', 'Waiting for the teacher')
})

test('[web-course-students/R6-S4] An empty or null title takes the catalogue name, else "Other item"', () => {
  // given titles that are null, empty, and a title that is not
  show([
    { type: 'video', title: null, result: 'unchecked' },
    { type: 'free-text', title: '', result: 'unchecked', answer: 'A text' },
    { type: 'x-unknown', title: null, result: 'unchecked' },
    { type: 'x-unknown', title: 'Kept as is', result: 'unchecked' },
  ])

  // then the headings are the names, in the order given
  expect(
    screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
  ).toEqual(['Video', 'Written answer', 'Other item', 'Kept as is'])
  // and the written answer, a string, shows the label and the box (the others show neither)
  expect(
    screen.getByRole('group', { name: en.items.freeText.result.sent })
      .textContent,
  ).toBe(`${en.items.freeText.result.sent}A text`)
  expect(screen.getAllByRole('group')).toHaveLength(1)
})

test('[web-course-students/R6-S4] The untitled headings read in Russian', async () => {
  // given the UI language ru
  await i18n.changeLanguage('ru')
  show([
    { type: 'video', title: null, result: 'unchecked' },
    { type: 'free-text', title: '', result: 'unchecked', answer: 'A text' },
    { type: 'x-unknown', title: null, result: 'unchecked' },
  ])

  // then the headings are the Russian names
  expect(
    screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
  ).toEqual([
    ru.items.types.video.full,
    ru.items.types.freeText.full,
    ru.items.types.other.full,
  ])
  // and the label of the box
  expect(
    screen.getByRole('group', { name: ru.items.freeText.result.sent }),
  ).toBeTruthy()
})

test.each([
  ['en', 'Photo answer', 'Waiting for the teacher'],
  ['ru', 'Ответ фотографией', 'Ждёт проверки учителем'],
])(
  '[web-course-students/R6-S4] An untitled item of a catalogue type with no registry entry reads its catalogue name, UI language %s',
  async (language, heading, result) => {
    // given a stub registry with no `photo-answer` entry and an untitled item of that type
    await i18n.changeLanguage(language)
    show([{ type: 'photo-answer', title: '', result: 'unchecked' }])

    // then the heading is the catalogue name, followed by the result line only
    noExtras(heading, result)
  },
)

const failing: [string, Item][] = [
  ['a throwing project', { type: 'projectThrows' }],
  ['a throwing AnswerResult', { type: 'resultThrows' }],
  ['marks null', { marks: null }],
  ['marks of another length', { marks: ['correct'] }],
  ['an answer that is not a list', { answer: 'kitty' }],
  ['an answer with a non-string', { answer: ['kitty', 3] }],
]

test.each(failing)(
  '[web-course-students/R6-S7] %s leaves the heading and the result line',
  (_name, item) => {
    // given a failing item between two normal ones
    show([{ title: 'First' }, { title: 'Broken', ...item }, { title: 'Last' }])

    // then the broken item keeps its h2 and its result line, with no list, text or alert
    const section = screen.getByRole('heading', { name: 'Broken' })
      .parentElement as HTMLElement
    expect(section.textContent).toBe('BrokenNot correct')
    expect(section.querySelector('ol')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.body.textContent).not.toContain(SECRET)
    // and the two normal items show their rows
    expect(
      screen.getAllByRole('list', { name: 'Result per gap' }),
    ).toHaveLength(2)
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
    ).toEqual(['First', 'Broken', 'Last'])
  },
)

test.each([
  { lang: '', expected: [] as string[] },
  { lang: 'en', expected: ['en', 'en', 'en'] },
])(
  '[web-item-matching/R6-S8] The teacher results page shows the matching rows, content language "$lang"',
  ({ lang, expected }) => {
    const { container } = render(
      <ItemTypesContext value={[matchingEntry as AnyItemTypeEntry]}>
        <AnswerResultItem
          type="matching"
          title="Pairs"
          payload={{
            pairs: [
              { left: 'apple', right: 'яблоко' },
              { left: 'dog', right: 'собака' },
            ],
          }}
          result="wrong"
          answer={['собака', 'яблоко']}
          marks={['wrong', 'wrong']}
          acceptedAnswers={[['яблоко'], ['собака']]}
          lang={lang}
        />
      </ItemTypesContext>,
      { onCaughtError },
    )
    expect(
      screen.getByRole('heading', { level: 2, name: 'Pairs' }),
    ).toBeTruthy()
    const rows = Array.from(
      screen
        .getByRole('list', { name: 'Result per pair' })
        .querySelectorAll('li'),
    )
    expect(rows.map((row) => row.textContent)).toEqual([
      'Not correctappleYour match: собакаRight answer: яблоко',
      'Not correctdogYour match: яблокоRight answer: собака',
    ])
    // the languages of the first row's spans: left, match and right answer
    expect(
      Array.from(rows[0].querySelectorAll('span[lang]')).map((s) =>
        s.getAttribute('lang'),
      ),
    ).toEqual(expected)
    if (lang === '')
      expect(container.querySelectorAll('[lang]')).toHaveLength(0)
    // the item result line says "Not correct" once, outside the rows
    expect(
      screen.getAllByText('Not correct').filter((node) => !node.closest('ol')),
    ).toHaveLength(1)
    // no control, no pair index and no answer key in the document: no data attribute and no
    // attribute value that holds "correct"
    expect(container.querySelector('button, [tabindex]')).toBeNull()
    for (const element of container.querySelectorAll('*')) {
      expect(
        element.getAttributeNames().filter((name) => name.startsWith('data-')),
      ).toEqual([])
      for (const name of element.getAttributeNames()) {
        expect(element.getAttribute(name)!.toLowerCase()).not.toContain(
          'correct',
        )
      }
    }
  },
)

test('[web-item-test/R6-S9] A wrong test item shows the same rows with no content language', () => {
  const view = render(
    <ItemTypesContext value={registry}>
      <AnswerResultItem
        type="test"
        title="Quiz"
        payload={{
          questions: [
            {
              text: 'Which word is a verb?',
              multiple: false,
              options: [
                { text: 'run', correct: true },
                { text: 'table', correct: false },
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
        }}
        result="wrong"
        answer={[[1], []]}
        marks={['wrong', 'wrong']}
        acceptedAnswers={[['run'], ['red', 'blue']]}
        lang=""
      />
    </ItemTypesContext>,
    { onCaughtError },
  )
  const rows = screen
    .getByRole('list', { name: 'Result per question' })
    .querySelectorAll('li')
  expect(rows).toHaveLength(2)
  expect(rows[0].textContent).toBe(
    'Not correctWhich word is a verb?Your answer: tableRight answer: run',
  )
  expect(rows[1].textContent).toBe(
    'Not correctPick the coloursNo answerRight answer: red and blue',
  )
  expect(view.container.querySelectorAll('[lang]')).toHaveLength(0)
})

test.each([
  { lang: '', expected: [] as string[] },
  { lang: 'en', expected: ['en', 'en', 'en'] },
])(
  '[web-item-true-false/R6-S9] The teacher results page shows the true-false rows, content language "$lang"',
  ({ lang, expected }) => {
    const view = render(
      <ItemTypesContext value={registry}>
        <AnswerResultItem
          type="true-false"
          title="Facts"
          payload={{
            allowNotStated: true,
            statements: [
              { text: 'London is the capital of France.', answer: 'false' },
              { text: 'Water boils at 100 degrees.', answer: 'true' },
              { text: 'The guide speaks Italian.', answer: 'not-stated' },
            ],
          }}
          result="wrong"
          answer={['true', 'true', null]}
          marks={['wrong', 'correct', 'wrong']}
          acceptedAnswers={[['false'], ['true'], ['not-stated']]}
          lang={lang}
        />
      </ItemTypesContext>,
      { onCaughtError },
    )
    const rows = screen
      .getByRole('list', { name: 'Result per statement' })
      .querySelectorAll('li')
    expect(Array.from(rows).map((row) => row.textContent)).toEqual([
      'Not correctLondon is the capital of France.Your answer: TrueRight answer: False',
      'CorrectWater boils at 100 degrees.Your answer: True',
      'Not correctThe guide speaks Italian.No answerRight answer: Not stated',
    ])
    expect(
      Array.from(view.container.querySelectorAll('[lang]')).map((node) =>
        node.getAttribute('lang'),
      ),
    ).toEqual(expected)
    // the answer's code words never leak into the content
    expect(view.container.textContent).not.toContain('not-stated')
  },
)

test('The heading of an answered item takes the level given', () => {
  show([{ title: 'Cats' }, { title: 'Dogs', level: 4 }])

  expect(screen.getByRole('heading', { name: 'Cats' }).tagName).toBe('H2')
  expect(screen.getByRole('heading', { name: 'Dogs' }).tagName).toBe('H4')
})
