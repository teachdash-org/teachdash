import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { useLayoutEffect, useRef, useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { trueFalseEntry, type TrueFalseContent } from './entry'

// The true-false View in controlled mode and the entry's check (web-item-true-false R5-S1,
// R5-S2, R5-S4 and R5-S6, the component parts), over its entry.

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const View = trueFalseEntry.View
const check = trueFalseEntry.check!

const content = (count: number, allowNotStated = true): TrueFalseContent => ({
  allowNotStated,
  statements: Array.from({ length: count }, (_, at) => ({
    text: `Statement ${at + 1}.`,
  })),
})

const fieldsets = () =>
  Array.from(document.querySelectorAll('fieldset')) as HTMLFieldSetElement[]
const checkedWords = (fieldset: HTMLElement) =>
  (Array.from(fieldset.querySelectorAll('input')) as HTMLInputElement[])
    .filter((input) => input.checked)
    .map((input) => input.closest('label')!.textContent)
const press = (fieldset: HTMLElement, word: string) =>
  fireEvent.click(
    Array.from(fieldset.querySelectorAll('label span')).find(
      (span) => span.textContent === word,
    )!,
  )
const shown = () => fieldsets().map(checkedWords)

type Answer = (string | null)[] | undefined
const view = (
  onAnswer: (value: (string | null)[]) => void,
  body: TrueFalseContent,
  answer: Answer,
  disabled = false,
) => (
  <View
    content={body}
    lang="en"
    answer={answer}
    onAnswer={onAnswer}
    disabled={disabled}
    errors={undefined}
  />
)

test.each([
  { ui: 'en', words: ['True', 'Not stated'] },
  { ui: 'ru', words: ['Верно', 'Не указано'] },
])(
  '[web-item-true-false/R5-S1] The controlled View shows the answer by statement and reports the fitted array, UI language $ui',
  async ({ ui, words }) => {
    await i18next.changeLanguage(ui)
    const onAnswer = vi.fn()

    // with `undefined` nothing is checked and the fitted array is reported once, on mount
    const { rerender, unmount } = render(view(onAnswer, content(3), undefined))
    expect(shown()).toEqual([[], [], []])
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenLastCalledWith([null, null, null])

    // a fitting answer is shown and reports nothing
    onAnswer.mockClear()
    rerender(view(onAnswer, content(3), ['true', null, 'not-stated']))
    expect(shown()).toEqual([[words[0]], [], [words[1]]])
    expect(onAnswer).not.toHaveBeenCalled()

    // a misfit answer shows its offered codes and is not reported again on a rerender
    rerender(
      view(onAnswer, content(3), [
        'false',
        'maybe',
        5,
        'true',
        'false',
      ] as never),
    )
    expect(shown()[0]).toHaveLength(1)
    expect(shown()[1]).toEqual([])
    expect(shown()[2]).toEqual([])
    expect(onAnswer).not.toHaveBeenCalled()
    unmount()

    // on a fresh mount the misfit answer is fitted and reported once
    render(
      view(onAnswer, content(3), [
        'false',
        'maybe',
        5,
        'true',
        'false',
      ] as never),
    )
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenLastCalledWith(['false', null, null])
    cleanup()

    // a stored "not-stated" with the setting off is no pick
    onAnswer.mockClear()
    render(view(onAnswer, content(3, false), ['not-stated', null, null]))
    expect(shown()).toEqual([[], [], []])
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenLastCalledWith([null, null, null])
    cleanup()

    // a fitting answer on a fresh mount reports nothing; a content of four statements does
    onAnswer.mockClear()
    const two = render(view(onAnswer, content(2), ['true', null]))
    expect(onAnswer).not.toHaveBeenCalled()
    two.rerender(view(onAnswer, content(4), ['true', null]))
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenLastCalledWith(['true', null, null, null])
    two.rerender(view(onAnswer, content(4), ['true', null, null, null]))
    expect(onAnswer).toHaveBeenCalledTimes(1)
  },
)

test('[web-item-true-false/R5-S1] A press before the report effect is not overwritten by the old answer', () => {
  const onAnswer = vi.fn()
  const stored = ['true', null]
  const { rerender } = render(view(onAnswer, content(2), stored))
  expect(onAnswer).not.toHaveBeenCalled()
  press(fieldsets()[1], 'False')
  expect(onAnswer).toHaveBeenLastCalledWith(['true', 'false'])
  // the parent still passes the old answer; the effect of the count change fits the press
  rerender(view(onAnswer, content(4), stored))
  expect(onAnswer).toHaveBeenCalledTimes(2)
  expect(onAnswer).toHaveBeenLastCalledWith(['true', 'false', null, null])
})

test('[web-item-true-false/R5-S1] Turning the setting off reports a stored "not-stated" once, as no pick', () => {
  const onAnswer = vi.fn()
  const stored = ['not-stated', null, null]
  const { rerender } = render(view(onAnswer, content(3), stored))
  expect(onAnswer).not.toHaveBeenCalled()
  rerender(view(onAnswer, content(3, false), stored))
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(onAnswer).toHaveBeenLastCalledWith([null, null, null])
  rerender(view(onAnswer, content(3, false), [null, null, null]))
  expect(onAnswer).toHaveBeenCalledTimes(1)
})

test('[web-item-true-false/R5-S2] A press reports the whole array and a statement holds one pick', () => {
  const onAnswer = vi.fn()
  render(view(onAnswer, content(3), [null, null, null]))

  press(fieldsets()[0], 'False')
  press(fieldsets()[0], 'True')
  press(fieldsets()[2], 'Not stated')

  // the whole array each time, codes and not words, the other statements untouched
  expect(onAnswer.mock.calls).toEqual([
    [['false', null, null]],
    [['true', null, null]],
    [[null, null, 'not-stated']],
  ])
  // the View keeps no pick of its own: `answer` is unchanged, so nothing shows as checked
  expect(shown()).toEqual([[], [], []])
  // a radio group holds one name per statement
  const names = fieldsets().map(
    (fieldset) =>
      new Set(Array.from(fieldset.querySelectorAll('input')).map((i) => i.name))
        .size,
  )
  expect(names).toEqual([1, 1, 1])
})

test('[web-item-true-false/R5-S4] `check` marks every statement with no offered code and nothing else', () => {
  const three = content(3)
  expect(check(['true', 'false', 'not-stated'], three)).toBeUndefined()
  expect(check([null, 'false', null], three)).toEqual({
    0: ['REQUIRED'],
    2: ['REQUIRED'],
  })
  expect(check([null, null, null], three)).toEqual({
    0: ['REQUIRED'],
    1: ['REQUIRED'],
    2: ['REQUIRED'],
  })
  // a code that is not offered, a stored "not-stated" with the setting off and a short array
  expect(check(['maybe', 'not-stated'] as never, content(3, false))).toEqual({
    0: ['REQUIRED'],
    1: ['REQUIRED'],
    2: ['REQUIRED'],
  })
})

test('[web-item-true-false/R5-S6] While disabled every statement is a natively disabled fieldset and the checked look stays', () => {
  const onAnswer = vi.fn()
  const { rerender } = render(view(onAnswer, content(2), ['true', null], false))
  expect(fieldsets().map((fieldset) => fieldset.disabled)).toEqual([
    false,
    false,
  ])

  rerender(view(onAnswer, content(2), ['true', null], true))
  expect(fieldsets().map((fieldset) => fieldset.disabled)).toEqual([true, true])
  for (const input of Array.from(document.querySelectorAll('input'))) {
    expect(input.matches(':disabled')).toBe(true)
  }
  expect(shown()).toEqual([['True'], []])
})

type Errors = Readonly<Record<number, readonly string[]>> | undefined

// A stand-in for the frame: it holds the answer and gives the View `errors`.
function Harness({
  start,
  errors,
  body = content(3),
}: {
  start: (string | null)[]
  errors: Errors
  body?: TrueFalseContent
}) {
  const [answer, setAnswer] = useState(start)
  return (
    <View
      content={body}
      lang="en"
      answer={answer}
      onAnswer={setAnswer}
      disabled={false}
      errors={errors}
    />
  )
}

// Counts the marked fieldsets in each commit that applies a new `errors` (as the frame's focus
// effect would read them).
let found: number[] = []
function Probed(props: { start: (string | null)[]; errors: Errors }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    found.push(ref.current!.querySelectorAll('[aria-invalid="true"]').length)
  }, [props.errors])
  return (
    <div ref={ref}>
      <Harness {...props} />
    </div>
  )
}

const marked = (fieldset: HTMLElement) => ({
  invalid: fieldset.getAttribute('aria-invalid'),
  tabindex: fieldset.getAttribute('tabindex'),
  describedby: fieldset.getAttribute('aria-describedby'),
})

test.each([
  {
    ui: 'en',
    text: 'Choose an answer.',
  },
  { ui: 'ru', text: 'Выберите ответ.' },
])(
  '[web-item-true-false/R5-S4] A statement with REQUIRED is marked and its message stands under its boxes, UI language $ui',
  async ({ ui, text }) => {
    await i18next.changeLanguage(ui)
    render(
      <Harness
        start={[null, 'false', null]}
        errors={{ 0: ['REQUIRED'], 2: ['REQUIRED'] }}
      />,
    )
    const [first, second, third] = fieldsets()

    for (const fieldset of [first, third]) {
      const state = marked(fieldset)
      expect(state.invalid).toBe('true')
      expect(state.tabindex).toBe('-1')
      const message = document.getElementById(state.describedby!)!
      expect(message.textContent).toBe(text)
      // inside the fieldset, after the boxes, not an alert
      expect(fieldset.contains(message)).toBe(true)
      expect(
        fieldset.querySelector('label')!.compareDocumentPosition(message) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(message.closest('[role="alert"]')).toBeNull()
    }
    expect(marked(second)).toEqual({
      invalid: null,
      tabindex: null,
      describedby: null,
    })
    // the picks stay and no box is changed
    expect(shown()).toEqual([[], [ui === 'en' ? 'False' : 'Неверно'], []])
  },
)

test('[web-item-true-false/R5-S5] A pick clears the mark of its statement only and a new `errors` marks again', () => {
  found = []
  const first = { 0: ['REQUIRED'], 2: ['REQUIRED'] }
  const { rerender } = render(
    <Probed start={[null, 'false', null]} errors={first} />,
  )
  expect(fieldsets().map((f) => f.getAttribute('aria-invalid'))).toEqual([
    'true',
    null,
    'true',
  ])

  press(fieldsets()[0], 'True')
  expect(marked(fieldsets()[0])).toEqual({
    invalid: null,
    tabindex: null,
    describedby: null,
  })
  expect(screen.getAllByText('Choose an answer.')).toHaveLength(1)
  expect(fieldsets()[2].getAttribute('aria-invalid')).toBe('true')

  // the same `errors` object again marks nothing new; a new object marks the unanswered again
  rerender(<Probed start={[null, 'false', null]} errors={first} />)
  expect(fieldsets()[0].getAttribute('aria-invalid')).toBeNull()
  rerender(
    <Probed start={[null, 'false', null]} errors={{ 2: ['REQUIRED'] }} />,
  )
  expect(fieldsets().map((f) => f.getAttribute('aria-invalid'))).toEqual([
    null,
    null,
    'true',
  ])
  // a new object that names the changed statement again marks it, in the commit that applies it
  rerender(
    <Probed
      start={[null, 'false', null]}
      errors={{ 0: ['REQUIRED'], 2: ['REQUIRED'] }}
    />,
  )
  expect(fieldsets().map((f) => f.getAttribute('aria-invalid'))).toEqual([
    'true',
    null,
    'true',
  ])
  expect(found).toEqual([2, 1, 2])
  press(fieldsets()[2], 'False')
  expect(fieldsets()[2].getAttribute('aria-invalid')).toBeNull()
  expect(screen.getAllByText('Choose an answer.')).toHaveLength(1)
})

test.each([
  {
    ui: 'en',
    text: 'This answer is no longer available. Reload the lesson and choose again.',
  },
  {
    ui: 'ru',
    text: 'Этот ответ больше недоступен. Загрузите урок заново и выберите ответ снова.',
  },
])(
  '[web-item-true-false/R5-S7] Every code at a statement reads the no-longer-available text and a pick clears it, UI language $ui',
  async ({ ui, text }) => {
    await i18next.changeLanguage(ui)
    for (const code of ['INVALID_TYPE', 'INVALID_FORMAT', 'SOMETHING_ELSE']) {
      const { unmount } = render(
        <Harness
          start={['true', 'not-stated', 'false']}
          errors={{ 1: [code] }}
        />,
      )
      expect(fieldsets().map((f) => f.getAttribute('aria-invalid'))).toEqual([
        null,
        'true',
        null,
      ])
      const state = marked(fieldsets()[1])
      expect(state.tabindex).toBe('-1')
      expect(document.getElementById(state.describedby!)!.textContent).toBe(
        text,
      )
      expect(document.querySelectorAll('[role="alert"]')).toHaveLength(0)
      unmount()
    }
    // an index with no statement marks nothing and draws nothing
    render(
      <Harness
        start={['true', 'false', 'false']}
        errors={{ 5: ['INVALID_FORMAT'] }}
      />,
    )
    expect(document.querySelectorAll('[aria-invalid]')).toHaveLength(0)
    expect(document.body.textContent).not.toContain(text)
  },
)

test('[web-item-true-false/R5-S8] A View with no unit errors marks nothing and draws no message', () => {
  for (const errors of [undefined, {}] as Errors[]) {
    const { unmount } = render(
      <Harness start={['true', 'false', 'not-stated']} errors={errors} />,
    )
    expect(document.querySelectorAll('[aria-invalid]')).toHaveLength(0)
    expect(document.querySelectorAll('[tabindex]')).toHaveLength(0)
    expect(document.querySelectorAll('[aria-describedby]')).toHaveLength(0)
    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(0)
    unmount()
  }
})

test('[web-item-true-false/R6-S5] The View marks nothing for a result that does not line up', () => {
  const answer = ['true', 'true', 'true']
  const fine = {
    answer,
    marks: ['correct', 'wrong', 'correct'],
    acceptedAnswers: [['true'], ['false'], ['true']],
  }
  const shown = (checked: typeof fine) =>
    render(
      <View
        content={content(3)}
        lang="en"
        answer={answer}
        onAnswer={() => {}}
        checked={checked}
      />,
    )
  const count = () =>
    document.querySelectorAll('[aria-hidden="true"] > svg').length
  for (const bad of [
    { marks: ['correct', 'wrong'] },
    { acceptedAnswers: [[], []] },
    { answer: ['true', 'true'] },
    { answer: 'true' },
    { marks: ['correct', 'no', 'correct'] },
    { acceptedAnswers: [['true'], 'false', ['true']] },
  ]) {
    shown({ ...fine, ...bad } as typeof fine)
    expect(count()).toBe(0)
    cleanup()
  }
  shown(fine)
  expect(count()).toBe(3)
})
