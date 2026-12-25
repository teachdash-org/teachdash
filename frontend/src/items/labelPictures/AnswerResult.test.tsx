import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { LabelPicturesAnswerResult as Result } from './AnswerResult'
import { project } from './project'

// The per-picture rows (web-item-label-pictures R7-S1 to R7-S4): the component alone over the
// props of the lesson page and the teacher's results page.

beforeEach(async () => {
  await setUiLanguage('en')
})

afterEach(async () => {
  cleanup()
  await setUiLanguage('en')
})

const pictures = [
  { mediaId: 'm1', label: 'cat' },
  { mediaId: 'm2', label: 'dog', alt: 'A small dog' },
  { mediaId: 'm3', label: 'Fox' },
]
const pick = project({ mode: 'pick', pictures, extraLabels: ['bird'] })
const type = project({ mode: 'type', pictures })

function show(props: {
  answer: unknown
  marks: unknown
  acceptedAnswers: unknown
  content?: ReturnType<typeof project>
  lang?: string
}) {
  return render(
    <Result
      content={props.content ?? pick}
      answer={props.answer as never}
      marks={props.marks}
      acceptedAnswers={props.acceptedAnswers}
      lang={props.lang ?? 'en'}
    />,
  )
}

const rowsOf = () =>
  within(
    screen.getByRole('list', { name: /Result per picture|Результат по/ }),
  ).getAllByRole('listitem')
const accepted = [['cat'], ['dog'], ['Fox']]

test.each([
  { ui: 'en', bundle: en, hidden: 'Correct' },
  { ui: 'ru', bundle: ru, hidden: 'Верно' },
])(
  '[web-item-label-pictures/R7-S1] A correct result has a row for every picture, $ui',
  async ({ ui, bundle, hidden }) => {
    await setUiLanguage(ui)
    show({
      answer: ['cat', 'dog', 'Fox'],
      marks: ['correct', 'correct', 'correct'],
      acceptedAnswers: accepted,
    })
    const rows = rowsOf()
    expect(
      screen.getByRole('list', {
        name: bundle.items.labelPictures.result.perPicture,
      }),
    ).toBeTruthy()
    expect(rows).toHaveLength(3)
    const name = (n: number) =>
      bundle.items.labelPictures.view.pictureName.replace('{{number}}', `${n}`)
    const sent = bundle.items.labelPictures.result.yourLabel
    rows.forEach((row, at) => {
      const text = ['cat', 'dog', 'Fox'][at]
      expect(row.textContent).toBe(
        `${hidden}${name(at + 1)}${sent.replace('{{label}}', text)}`,
      )
      const icon = row.querySelector('svg:not(img svg)')!
      expect(icon.getAttribute('aria-hidden')).toBe('true')
      const label = [...row.querySelectorAll('span[lang]')].find(
        (span) => span.textContent === text,
      )!
      expect(label.getAttribute('lang')).toBe('en')
      // a correct row has no right-answer line, and nothing in it is a tab stop
      expect(row.textContent).not.toContain(
        bundle.items.labelPictures.result.rightAnswer.split(':')[0],
      )
      expect(row.querySelectorAll('button, a, [tabindex]')).toHaveLength(0)
      expect(row.querySelector('img')!.getAttribute('src')).toBe(
        `/api/media/m${at + 1}`,
      )
      // the thumbnail is named by the alt text or "Picture n", never by the label
      expect(row.querySelector('img')!.getAttribute('alt')).toBe(
        at === 1 ? 'A small dog' : name(at + 1),
      )
    })
    // the result word of the item is the frame's: the rows add none that is visible
    expect(
      screen.queryAllByText(hidden).every((node) => node.closest('ol')),
    ).toBe(true)
  },
)

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-label-pictures/R7-S2] A wrong result marks each picture and gives the right label under a wrong one, $ui',
  async ({ ui, bundle }) => {
    await setUiLanguage(ui)
    const text = bundle.items.labelPictures.result
    const wrong = bundle.studentLesson.result.wrong
    const right = bundle.studentLesson.result.correct
    const given = (label: string) => text.yourLabel.replace('{{label}}', label)
    const accept = (label: string) =>
      text.rightAnswer.replace('{{answer}}', label)
    const name = (n: number) =>
      bundle.items.labelPictures.view.pictureName.replace('{{number}}', `${n}`)

    // a pick item with a stored null
    const { unmount } = show({
      answer: ['cat', null, 'bird'],
      marks: ['correct', 'wrong', 'wrong'],
      acceptedAnswers: accepted,
    })
    expect(rowsOf().map((row) => row.textContent)).toEqual([
      `${right}${name(1)}${given('cat')}`,
      `${wrong}${name(2)}${text.noLabel}${accept('dog')}`,
      `${wrong}${name(3)}${given('bird')}${accept('Fox')}`,
    ])
    const none = within(rowsOf()[1]).getByText(text.noLabel)
    expect(none.className).toContain('none')
    unmount()

    // a type item: the text as stored, a blank text is no label
    show({
      content: type,
      answer: ['  CAT ', 'zebra', ''],
      marks: ['correct', 'wrong', 'wrong'],
      acceptedAnswers: accepted,
    })
    const rows = rowsOf()
    expect(rows[0].textContent).toBe(`${right}${name(1)}${given('  CAT ')}`)
    expect(rows[1].textContent).toBe(
      `${wrong}${name(2)}${given('zebra')}${accept('dog')}`,
    )
    expect(rows[2].textContent).toBe(
      `${wrong}${name(3)}${text.noLabel}${accept('Fox')}`,
    )
    // the stored text and the right label are spans with the content language
    for (const span of rows[1].querySelectorAll('span[lang]')) {
      expect(span.getAttribute('lang')).toBe('en')
    }
  },
)

test('[web-item-label-pictures/R7-S2] Texts that look like markup are literal text nodes, and the keys are the type own', () => {
  const odd = ['<b>x</b>', '**a**', '$$a$$', '[l](u)']
  show({
    content: project({
      mode: 'type',
      pictures: odd.map((label, at) => ({ mediaId: `m${at}`, label })),
    }),
    answer: odd,
    marks: odd.map(() => 'wrong'),
    acceptedAnswers: odd.map((label) => [label]),
  })
  const rows = rowsOf()
  odd.forEach((text, at) => {
    expect(rows[at].textContent).toContain(`Your label: ${text}`)
    expect(rows[at].textContent).toContain(`Right answer: ${text}`)
    expect(rows[at].querySelector('b, strong, a, math, .katex')).toBeNull()
  })
  // the result copy is under items.labelPictures.result, not another type's keys
  expect(Object.keys(en.items.labelPictures.result).sort()).toEqual([
    'noLabel',
    'perPicture',
    'rightAnswer',
    'yourLabel',
  ])
})

test('[web-item-label-pictures/R7-S2] An empty content language draws no lang attribute on the label spans', () => {
  show({
    answer: ['cat', 'dog', 'Fox'],
    marks: ['correct', 'correct', 'correct'],
    acceptedAnswers: accepted,
    lang: '',
  })
  for (const row of rowsOf()) {
    expect(row.querySelectorAll('span[lang]')).toHaveLength(0)
  }
})

const three = {
  answer: ['cat', 'dog', 'Fox'],
  marks: ['correct', 'wrong', 'correct'],
  acceptedAnswers: accepted,
}

test.each([
  ['marks null', { marks: null }],
  ['marks of two', { marks: ['correct', 'wrong'] }],
  ['accepted of four', { acceptedAnswers: [['a'], ['b'], ['c'], ['d']] }],
  ['answer of two', { answer: ['cat', 'dog'] }],
  ['marks not an array', { marks: 'correct' }],
  ['a mark that is a number', { marks: ['correct', 5, 'wrong'] }],
  [
    'an accepted entry that is a text',
    { acceptedAnswers: [['a'], 'b', ['c']] },
  ],
  ['answer null', { answer: null }],
  ['all null', { answer: null, marks: null, acceptedAnswers: null }],
])(
  '[web-item-label-pictures/R7-S3] Rows that do not line up are not drawn: %s',
  (_, change) => {
    const { container } = show({ ...three, ...change })
    expect(container.innerHTML).toBe('')
  },
)

test('[web-item-label-pictures/R7-S3] Rows that line up are drawn, and a null, blank or non-string answer reads "No label"', () => {
  const { container } = show({
    answer: [null, '   ', 7],
    marks: ['wrong', 'wrong', 'wrong'],
    acceptedAnswers: accepted,
  })
  expect(container.querySelectorAll('ol > li')).toHaveLength(3)
  const rows = rowsOf()
  expect(rows.map((row) => row.textContent)).toEqual([
    'Not correctPicture 1No labelRight answer: cat',
    'Not correctPicture 2No labelRight answer: dog',
    'Not correctPicture 3No labelRight answer: Fox',
  ])
  // content with no picture at all never throws
  cleanup()
  const none = show({
    content: undefined as never,
    answer: [],
    marks: [],
    acceptedAnswers: [],
  })
  expect(none.container.querySelectorAll('li')).toHaveLength(0)
})

test('[web-item-label-pictures/R7-S4] A held picture keeps its frame, a failed one still reads, and a loaded one is the image', () => {
  show({ ...three, marks: ['correct', 'correct', 'correct'] })
  const frames = rowsOf().map((row) => row.querySelector('img')!.parentElement!)
  // held: the muted icon in the frame, the image lazy and not yet shown
  const [held, failed, loaded] = frames
  expect(held.querySelector('svg')).not.toBeNull()
  expect(held.querySelector('img')!.getAttribute('loading')).toBe('lazy')
  const heldBefore = held.className

  fireEvent.error(failed.querySelector('img')!)
  expect(
    within(rowsOf()[1]).getByText(en.items.labelPictures.view.loadFailed),
  ).toBeTruthy()
  // the failed row still reads with its mark, "Picture n" and the lines
  expect(rowsOf()[1].textContent).toBe(
    'CorrectPicture 2' +
      en.items.labelPictures.view.loadFailed +
      'Your label: dog',
  )

  fireEvent.load(held.querySelector('img')!)
  expect(held.querySelector('svg')).toBeNull()
  expect(held.className).toBe(heldBefore)
  expect(loaded.querySelector('img')).not.toBeNull()
})

test('[web-item-label-pictures/R7-S4] The thumbnail is in the shared media line, between the label and the sent line', () => {
  show(three)
  const body = rowsOf()[1].children[1]
  const lines = [...body.children].slice(1)
  const texts = lines.map((line) =>
    line.querySelector('img') ? '[thumbnail]' : line.textContent,
  )
  expect(texts).toEqual([
    'Picture 2',
    '[thumbnail]',
    'Your label: dog',
    'Right answer: dog',
  ])
})
