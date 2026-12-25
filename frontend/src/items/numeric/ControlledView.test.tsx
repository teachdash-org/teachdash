import { cleanup, fireEvent, render } from '@testing-library/react'
import i18next from 'i18next'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { numericEntry, type NumericContent } from './entry'

// The numeric View in controlled mode and the entry's check (web-item-numeric R5-S1 to R5-S4
// and the component part of R5-S7), over its entry.

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const View = numericEntry.View
const check = numericEntry.check!

const three: NumericContent = {
  questions: [
    { text: 'A train covers 120 km in 2 hours. How fast is it?', unit: 'km/h' },
    { text: 'Freezing point of the solution?' },
    { text: 'How many wheels does a car have?' },
  ],
}

const inputs = () =>
  Array.from(document.querySelectorAll('input')) as HTMLInputElement[]
const values = () => inputs().map((input) => input.value)

// The frame's side: holds the answer and passes it back.
function Harness({
  content,
  start,
  report,
}: {
  content: NumericContent
  start: (string | null)[]
  report: (value: (string | null)[]) => void
}) {
  const [answer, setAnswer] = useState(start)
  return (
    <View
      content={content}
      lang="en"
      answer={answer}
      onAnswer={(value) => {
        report(value)
        setAnswer(value)
      }}
    />
  )
}

test.each(['en', 'ru'])(
  '[web-item-numeric/R5-S1] The controlled View shows the answer by stored index and reports the fitted array, UI language %s',
  async (ui) => {
    await i18next.changeLanguage(ui)
    const onAnswer = vi.fn()
    const view = (
      content: NumericContent,
      answer: unknown,
    ): React.ReactElement => (
      <View
        content={content}
        lang="en"
        answer={answer as (string | null)[]}
        onAnswer={onAnswer}
      />
    )

    // undefined: empty inputs and one report of the fitted array on mount
    const first = render(view(three, undefined))
    expect(values()).toEqual(['', '', ''])
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenCalledWith([null, null, null])

    // a fitting answer: shown as given (the comma kept), nothing reported
    onAnswer.mockClear()
    first.rerender(view(three, ['58', '-0,5', null]))
    expect(values()).toEqual(['58', '-0,5', ''])
    expect(onAnswer).not.toHaveBeenCalled()

    // a misfit answer is fitted once, on mount; a rerender with a misfit calls nothing
    first.unmount()
    const misfit = ['58', 7, 'x', 'y']
    const second = render(view(three, misfit))
    expect(values()).toEqual(['58', '', 'x'])
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenCalledWith(['58', null, 'x'])
    onAnswer.mockClear()
    second.rerender(view(three, [...misfit]))
    expect(onAnswer).not.toHaveBeenCalled()
    second.unmount()

    // a content of two questions, then of four: the answer is fitted to the new count, once
    onAnswer.mockClear()
    const two: NumericContent = { questions: three.questions.slice(0, 2) }
    const four: NumericContent = {
      questions: [...three.questions, { text: 'And a fourth?' }],
    }
    const counted = render(view(two, ['1', '2']))
    expect(onAnswer).not.toHaveBeenCalled()
    counted.rerender(view(four, ['1', '2']))
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenCalledWith(['1', '2', null, null])
    counted.rerender(view(four, ['1', '2']))
    expect(onAnswer).toHaveBeenCalledTimes(1)
    counted.unmount()

    // an answer that is not an array is read as no texts
    for (const bad of ['58', { 0: '1' }, 7, null]) {
      onAnswer.mockClear()
      const mounted = render(view(three, bad))
      expect(values()).toEqual(['', '', ''])
      expect(onAnswer).toHaveBeenCalledTimes(1)
      expect(onAnswer).toHaveBeenCalledWith([null, null, null])
      mounted.unmount()
    }
  },
)

test('[web-item-numeric/R5-S1] The View keeps no text of its own while onAnswer is given', () => {
  const onAnswer = vi.fn()
  render(
    <View
      content={three}
      lang="en"
      answer={['1', '2', '3']}
      onAnswer={onAnswer}
    />,
  )
  fireEvent.change(inputs()[0], { target: { value: '9' } })
  expect(onAnswer).toHaveBeenCalledWith(['9', '2', '3'])
  // the parent has not changed `answer`, so the input still shows it
  expect(values()).toEqual(['1', '2', '3'])
})

test('[web-item-numeric/R5-S1] A keystroke before the report effect is kept when the parent has not handed it back', () => {
  const onAnswer = vi.fn()
  const stored = ['1', '2']
  const view = (content: NumericContent) => (
    <View content={content} lang="en" answer={stored} onAnswer={onAnswer} />
  )
  const two: NumericContent = { questions: three.questions.slice(0, 2) }
  const four: NumericContent = {
    questions: [...three.questions, { text: 'And a fourth?' }],
  }
  const { rerender } = render(view(two))
  expect(onAnswer).not.toHaveBeenCalled()
  fireEvent.change(inputs()[0], { target: { value: 'x' } })
  expect(onAnswer).toHaveBeenLastCalledWith(['x', '2'])
  // the parent still passes the old answer; the effect of the count change fits the keystroke
  rerender(view(four))
  expect(onAnswer).toHaveBeenCalledTimes(2)
  expect(onAnswer).toHaveBeenLastCalledWith(['x', '2', null, null])
})

test('[web-item-numeric/R5-S2] Typing reports the whole array as typed', () => {
  const report = vi.fn()
  render(<Harness content={three} start={[null, null, null]} report={report} />)
  fireEvent.change(inputs()[0], { target: { value: '58' } })
  fireEvent.change(inputs()[1], { target: { value: ' -0,5 ' } })
  fireEvent.change(inputs()[0], { target: { value: '' } })
  fireEvent.change(inputs()[2], { target: { value: '1,000' } })
  expect(report.mock.calls.map(([value]) => value)).toEqual([
    ['58', null, null],
    ['58', ' -0,5 ', null],
    ['', ' -0,5 ', null],
    ['', ' -0,5 ', '1,000'],
  ])
  expect(values()).toEqual(['', ' -0,5 ', '1,000'])

  // no key handler, the text input keeps its hints, no "comma or dot" line
  for (const input of inputs()) {
    expect(input.type).toBe('text')
    expect(input.getAttribute('inputmode')).toBe('text')
    expect(input.getAttribute('autocorrect')).toBe('off')
  }
  expect(document.body.textContent).not.toMatch(/comma|dot/i)
})

test('[web-item-numeric/R5-S3] The answer is keyed by the stored index, so a left-out question cannot shift an answer', () => {
  const payload = {
    questions: [
      { text: 'A', answer: '1', tolerance: '0' },
      { text: '  ', answer: '2', tolerance: '0' },
      { text: 'C', answer: '4', tolerance: '0' },
    ],
  }
  const content = numericEntry.project(payload)
  expect(content.questions.map((question) => question.at)).toEqual([0, 2])
  expect(content.count).toBe(3)

  const report = vi.fn()
  render(
    <Harness content={content} start={['58', null, '4']} report={report} />,
  )
  expect(values()).toEqual(['58', '4'])
  fireEvent.change(inputs()[1], { target: { value: '7' } })
  expect(report).toHaveBeenLastCalledWith(['58', null, '7'])

  // check ignores the slot of the question left out
  expect(check(['58', null, '4'], content)).toBeUndefined()
  expect(check(['58', 'abc', '4'], content)).toBeUndefined()
  expect(check([null, null, null], content)).toEqual({
    0: ['REQUIRED'],
    2: ['REQUIRED'],
  })

  // the backend's own shape has no `at` and no `count`: the position and the length are used
  cleanup()
  const own: NumericContent = { questions: [{ text: 'A' }, { text: 'B' }] }
  const reported = vi.fn()
  render(<Harness content={own} start={['1', '2']} report={reported} />)
  expect(values()).toEqual(['1', '2'])
  fireEvent.change(inputs()[1], { target: { value: '7' } })
  expect(reported).toHaveBeenLastCalledWith(['1', '7'])
  expect(check(['1', null], own)).toEqual({ 1: ['REQUIRED'] })
})

test('[web-item-numeric/R5-S4] The client check accepts what the backend accepts and gives each failing field its code', () => {
  const one: NumericContent = { questions: [{ text: 'A' }] }
  const long = `${'1'.repeat(30)},1`
  expect(long.length).toBe(32)
  const accepted = [
    '58',
    '-0,5',
    '4.25',
    ' 7 ',
    '0',
    '-0',
    '007',
    long,
    '1,000',
  ]
  for (const text of accepted) expect(check([text], one)).toBeUndefined()

  const codeOf = (text: unknown) => check([text as string], one)?.[0] ?? 'none'
  for (const text of ['', '   ', null])
    expect(codeOf(text)).toEqual(['REQUIRED'])
  const invalid = [
    'abc',
    '1e5',
    '1.',
    '.5',
    '1,2,3',
    '+5',
    '- 1',
    '1 2',
    '٣',
    '５',
    '--1',
  ]
  for (const text of invalid) expect(codeOf(text)).toEqual(['INVALID_FORMAT'])
  expect(codeOf('1'.repeat(33))).toEqual(['TOO_LONG'])
  // the length is counted before the trim
  expect(codeOf(` ${'1'.repeat(32)}`)).toEqual(['TOO_LONG'])

  // every failing field at once, by stored index
  expect(check(['abc', '', '5'], three)).toEqual({
    0: ['INVALID_FORMAT'],
    1: ['REQUIRED'],
  })

  // a value that is not an array gives REQUIRED for every kept question, without throwing
  for (const bad of [undefined, '5', { 0: '5' }, 5]) {
    expect(check(bad as never, three)).toEqual({
      0: ['REQUIRED'],
      1: ['REQUIRED'],
      2: ['REQUIRED'],
    })
  }

  // a number wrapped in U+FEFF passes the client (trim strips it); the backend refuses it
  expect(codeOf('\uFEFF4\uFEFF')).toBe('none')
  // U+001C to U+001F are stripped by Java and not by trim: the client refuses them
  expect(codeOf('\u001C4')).toEqual(['INVALID_FORMAT'])
  // U+00A0 is stripped by both
  expect(codeOf('\u00A04\u00A0')).toBe('none')
})

test('[web-item-numeric/R5-S7] While disabled every input is natively disabled and the typed texts stay', () => {
  const { rerender } = render(
    <View
      content={three}
      lang="en"
      answer={['1', '2', '3']}
      onAnswer={vi.fn()}
      disabled
    />,
  )
  expect(inputs().map((input) => input.disabled)).toEqual([true, true, true])
  expect(values()).toEqual(['1', '2', '3'])
  expect(document.querySelectorAll('span[id$="-unit-0"]')).toHaveLength(1)
  rerender(
    <View
      content={three}
      lang="en"
      answer={['1', '2', '3']}
      onAnswer={vi.fn()}
      disabled={false}
    />,
  )
  expect(inputs().map((input) => input.disabled)).toEqual([false, false, false])
})

test('[web-item-numeric/R6-S5] The View marks by stored index and marks nothing for a result that does not line up', () => {
  const described = () =>
    inputs().map((input) =>
      (
        document.getElementById(input.getAttribute('aria-describedby') ?? '')
          ?.textContent ?? ''
      ).trim(),
    )
  const good = {
    answer: ['58', '-0,5', '4'],
    marks: ['wrong', 'correct', 'correct'],
    acceptedAnswers: [['60'], ['-0.5'], ['4']],
  }
  const show = (content: NumericContent, checked: typeof good | object) =>
    render(
      <View
        content={content}
        lang="en"
        answer={good.answer}
        onAnswer={() => {}}
        checked={checked as typeof good}
      />,
    )
  const bad = [
    { marks: ['correct', 'correct'] },
    { acceptedAnswers: [['1'], ['2']] },
    { answer: ['1', '2'] },
    { answer: 'not an array' },
    { marks: ['correct', 'maybe', 'correct'] },
    { acceptedAnswers: [['1'], [2], ['3']] },
  ]
  for (const part of bad) {
    const view = show(three, { ...good, ...part })
    expect(described()).toEqual(['', '', ''])
    expect(document.querySelector('svg')).toBeNull()
    view.unmount()
  }

  const full = show(three, good)
  expect(described()).toEqual([
    'Not correct Right answer: 60\u00a0km/h',
    'Correct',
    'Correct',
  ])
  full.unmount()

  // a left-out question: stored indexes 0 and 2 of three
  const kept = numericEntry.project({
    questions: [
      { text: 'Speed?', answer: '60', tolerance: '0.5', unit: 'km/h' },
      { text: '  ', answer: '1', tolerance: '0' },
      { text: 'Wheels?', answer: '4', tolerance: '0' },
    ],
  })
  render(
    <View
      content={kept}
      lang="en"
      answer={['58', null, '4']}
      onAnswer={() => {}}
      checked={{
        answer: ['58', null, '4'],
        marks: ['wrong', 'wrong', 'correct'],
        acceptedAnswers: [['60 ± 0.5'], ['1'], ['4']],
      }}
    />,
  )
  expect(described()).toEqual([
    'Not correct Right answer: 60 ± 0.5\u00a0km/h',
    'Correct',
  ])
  cleanup()

  // no question at all
  show({ questions: [], count: 0 }, { answer: [], marks: [] })
  expect(document.querySelector('svg')).toBeNull()
})
