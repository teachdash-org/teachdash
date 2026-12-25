import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { useLayoutEffect, useRef, useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { testEntry, type TestAnswer, type TestContent } from './entry'

// The test View in controlled mode (web-item-test R5-S1, R5-S2, R5-S4, R5-S6 and R5-S10), over its
// entry.

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const View = testEntry.View
const questionsOf = (
  ...specs: { text: string; multiple: boolean; options: string[] }[]
): TestContent => ({
  questions: specs.map((spec) => ({
    ...spec,
    options: spec.options.map((text) => ({ text })),
  })),
})
const three = questionsOf(
  { text: 'Q1', multiple: false, options: ['a1', 'b1', 'c1'] },
  { text: 'Q2', multiple: true, options: ['a2', 'b2', 'c2'] },
  { text: 'Q3', multiple: false, options: ['a3', 'b3'] },
)

const sets = () =>
  Array.from(document.querySelectorAll('fieldset')) as HTMLFieldSetElement[]
const inputsOf = (fieldset: HTMLElement) =>
  Array.from(fieldset.querySelectorAll('input')) as HTMLInputElement[]
const checkedTexts = (fieldset: HTMLElement) =>
  inputsOf(fieldset)
    .filter((input) => input.checked)
    .map((input) => input.closest('label')!.textContent)
const press = (text: string) => fireEvent.click(screen.getByLabelText(text))

test.each(['en', 'ru'])(
  '[web-item-test/R5-S1] The controlled View shows the answer by option index and reports the fitted array, UI language %s',
  async (ui) => {
    await i18next.changeLanguage(ui)
    const onAnswer = vi.fn()
    const at = (answer: unknown, content = three) => (
      <View
        content={content}
        lang="en"
        answer={answer as TestAnswer}
        onAnswer={onAnswer}
      />
    )
    // with `undefined` nothing is checked and the fitted array is reported once, on mount
    const { rerender } = render(at(undefined))
    expect(
      sets()
        .flatMap(inputsOf)
        .some((i) => i.checked),
    ).toBe(false)
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenLastCalledWith([[], [], []])

    // an answer that fits is shown and causes no call
    onAnswer.mockClear()
    rerender(at([[1], [0, 2], []]))
    expect(checkedTexts(sets()[0])).toEqual(['b1'])
    expect(checkedTexts(sets()[1])).toEqual(['a2', 'c2'])
    expect(checkedTexts(sets()[2])).toEqual([])
    expect(onAnswer).not.toHaveBeenCalled()

    // an answer that does not fit is shown fitted and reported once
    rerender(at([[5], [0, 0, 7, 2], [0, 1]]))
    expect(checkedTexts(sets()[0])).toEqual([])
    expect(checkedTexts(sets()[1])).toEqual(['a2', 'c2'])
    expect(checkedTexts(sets()[2])).toEqual(['b3'])
    expect(onAnswer).toHaveBeenCalledTimes(0)

    // an index equal to the option count does not exist either (3, 3 and 2 options)
    rerender(at([[3], [3], [2]]))
    expect(
      sets()
        .flatMap(inputsOf)
        .some((i) => i.checked),
    ).toBe(false)
    expect(onAnswer).toHaveBeenCalledTimes(0)

    // the report is for the mount and a changed question count
    onAnswer.mockClear()
    const two = questionsOf(
      { text: 'Q1', multiple: false, options: ['a1', 'b1', 'c1'] },
      { text: 'Q2', multiple: true, options: ['a2', 'b2', 'c2'] },
    )
    rerender(at([[1]], two))
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenLastCalledWith([[1], []])
    onAnswer.mockClear()
    const four = questionsOf(
      ...three.questions.map((question) => ({
        ...question,
        options: question.options.map((option) => option.text),
      })),
      { text: 'Q4', multiple: true, options: ['a4', 'b4'] },
    )
    rerender(at([[1], [0, 2], [], []], four))
    expect(onAnswer).not.toHaveBeenCalled()
    rerender(at([[1], [0, 2], [], []], two))
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenLastCalledWith([[1], [0, 2]])
    onAnswer.mockClear()
    rerender(at([[1], [0, 2]], four))
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenLastCalledWith([[1], [0, 2], [], []])
  },
)

test('[web-item-test/R5-S1] A fresh mount with a misfitting answer reports the fitted array once, and the View keeps no picks of its own', () => {
  const onAnswer = vi.fn()
  render(
    <View
      content={three}
      lang="en"
      answer={[[5], [0, 0, 7, 2], [0, 1]]}
      onAnswer={onAnswer}
    />,
  )
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(onAnswer).toHaveBeenCalledWith([[], [0, 2], [1]])
  // the answer prop is not replaced by the parent: a press changes nothing on screen
  press('b1')
  expect(checkedTexts(sets()[0])).toEqual([])
})

test('[web-item-test/R5-S1] A press made before the report effect is not overwritten by the old answer', () => {
  const onAnswer = vi.fn()
  function Host() {
    const [answer, setAnswer] = useState<TestAnswer | undefined>(undefined)
    return (
      <View
        content={three}
        lang="en"
        answer={answer}
        onAnswer={(value) => {
          onAnswer(value)
          setAnswer(value)
        }}
      />
    )
  }
  render(<Host />)
  expect(onAnswer).toHaveBeenLastCalledWith([[], [], []])
  act(() => press('b1'))
  expect(onAnswer).toHaveBeenLastCalledWith([[1], [], []])
  expect(checkedTexts(sets()[0])).toEqual(['b1'])
})

test('[web-item-test/R5-S1] A press before the report effect is kept when the parent has not handed it back', () => {
  const onAnswer = vi.fn()
  const stored: TestAnswer = [[1], [0, 2], []]
  const view = (content: TestContent) => (
    <View content={content} lang="en" answer={stored} onAnswer={onAnswer} />
  )
  const four = questionsOf(
    ...three.questions.map((question) => ({
      ...question,
      options: question.options.map((option) => option.text),
    })),
    { text: 'Q4', multiple: true, options: ['a4', 'b4'] },
  )
  const { rerender } = render(view(three))
  expect(onAnswer).not.toHaveBeenCalled()
  press('a1')
  expect(onAnswer).toHaveBeenLastCalledWith([[0], [0, 2], []])
  // the parent still passes the old answer; the effect of the count change fits the press
  rerender(view(four))
  expect(onAnswer).toHaveBeenCalledTimes(2)
  expect(onAnswer).toHaveBeenLastCalledWith([[0], [0, 2], [], []])
})

test('[web-item-test/R5-S2] A press reports the picks by question in ascending option order', () => {
  const onAnswer = vi.fn()
  function Host() {
    const [answer, setAnswer] = useState<TestAnswer>([[], [], []])
    return (
      <View
        content={three}
        lang="en"
        answer={answer}
        onAnswer={(value) => {
          onAnswer(value)
          setAnswer(value)
        }}
      />
    )
  }
  render(<Host />)
  const reported = (text: string) => {
    press(text)
    return onAnswer.mock.lastCall![0]
  }
  expect(reported('c1')).toEqual([[2], [], []])
  expect(reported('a1')).toEqual([[0], [], []])
  expect(reported('c2')).toEqual([[0], [2], []])
  expect(reported('a2')).toEqual([[0], [0, 2], []])
  expect(reported('b2')).toEqual([[0], [0, 1, 2], []])
  expect(reported('a2')).toEqual([[0], [1, 2], []])
  expect(onAnswer).toHaveBeenCalledTimes(6)
  // a radio holds one pick
  expect(checkedTexts(sets()[0])).toEqual(['a1'])
})

test('[web-item-test/R5-S4] A disabled View has every fieldset natively disabled, "Clear choice" with it', () => {
  const props = { content: three, lang: 'en' as const, onAnswer: vi.fn() }
  const { rerender } = render(
    <View {...props} answer={[[1], [], []]} disabled />,
  )
  expect(sets()).toHaveLength(3)
  expect(sets().every((set) => set.disabled)).toBe(true)
  const clear = screen.getAllByRole('button', { name: 'Clear choice' })
  expect(clear).toHaveLength(2)
  // the rows' dimmed look is in CSS; natively, the controls inside are unreachable
  expect(clear.every((button) => button.matches(':disabled'))).toBe(true)
  expect(screen.getByLabelText('b1').matches(':disabled')).toBe(true)
  rerender(<View {...props} answer={[[1], [], []]} />)
  expect(sets().some((set) => set.disabled)).toBe(false)
  expect(screen.getByLabelText('b1').matches(':disabled')).toBe(false)
})

test.each([
  { ui: 'en', clear: 'Clear choice' },
  { ui: 'ru', clear: 'Сбросить выбор' },
])(
  '[web-item-test/R5-S10] "Clear choice" clears a single-choice question in the answer form and nowhere else, UI language $ui',
  async ({ ui, clear }) => {
    await i18next.changeLanguage(ui)
    const onAnswer = vi.fn()
    function Host() {
      const [answer, setAnswer] = useState<TestAnswer>([[], [], []])
      return (
        <View
          content={three}
          lang="en"
          answer={answer}
          onAnswer={(value) => {
            onAnswer(value)
            setAnswer(value)
          }}
        />
      )
    }
    render(<Host />)

    // nothing picked: a native button under each radio question, none under the checkbox one,
    // natively disabled
    const buttons = screen.getAllByRole('button', { name: clear })
    expect(buttons).toHaveLength(2)
    expect(
      buttons.every((button) => button.getAttribute('type') === 'button'),
    ).toBe(true)
    expect(
      buttons.every((button) => (button as HTMLButtonElement).disabled),
    ).toBe(true)
    expect(sets()[0].contains(buttons[0])).toBe(true)
    expect(sets()[1].querySelector('button')).toBeNull()
    expect(sets()[2].contains(buttons[1])).toBe(true)
    // it stands after the options of its question
    expect(
      sets()[0].querySelector('ul')!.compareDocumentPosition(buttons[0]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // a pick enables it, and a press reports `[]` for that question only
    press('b1')
    press('c2')
    press('a3')
    expect(onAnswer).toHaveBeenCalledTimes(3)
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(false)
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(buttons[0])
    expect(onAnswer).toHaveBeenCalledTimes(4)
    expect(onAnswer).toHaveBeenLastCalledWith([[], [2], [0]])
    expect(checkedTexts(sets()[0])).toEqual([])
    expect(checkedTexts(sets()[1])).toEqual(['c2'])
    expect(checkedTexts(sets()[2])).toEqual(['a3'])
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(true)
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(false)
  },
)

test('[web-item-test/R5-S10] After "Clear choice" focus is on the first radio of the question, and the View without onAnswer has no button', () => {
  function Host() {
    const [answer, setAnswer] = useState<TestAnswer>([[1], [], []])
    return (
      <View content={three} lang="en" answer={answer} onAnswer={setAnswer} />
    )
  }
  const { unmount } = render(<Host />)
  const button = screen.getAllByRole('button', { name: 'Clear choice' })[0]
  button.focus()
  fireEvent.click(button)
  expect(document.activeElement).toBe(screen.getByLabelText('a1'))
  expect(document.activeElement).not.toBe(document.body)
  unmount()

  // the previews: no Clear choice at all
  render(<View content={three} lang="en" />)
  expect(screen.queryByRole('button')).toBeNull()
})

test.each([
  {
    ui: 'en',
    invalid:
      'This answer is not valid. Reload the lesson and answer this question again.',
  },
  {
    ui: 'ru',
    invalid:
      'Этот ответ недопустим. Загрузите урок заново и снова ответьте на этот вопрос.',
  },
])(
  '[web-item-test/R5-S6] A message clears when its question picks change, UI language $ui',
  async ({ ui, invalid }) => {
    await i18next.changeLanguage(ui)
    // the frame's layout effect reads the marked fieldsets in the commit that applies `errors`
    const found: number[] = []
    function Frame({
      errors,
      answer,
      onAnswer,
    }: {
      errors: Record<number, string[]>
      answer: TestAnswer
      onAnswer: (value: TestAnswer) => void
    }) {
      const ref = useRef<HTMLDivElement>(null)
      useLayoutEffect(() => {
        found.push(
          ref.current!.querySelectorAll('[aria-invalid="true"]').length,
        )
      }, [errors])
      return (
        <div ref={ref}>
          <View
            content={three}
            lang="en"
            answer={answer}
            onAnswer={onAnswer}
            errors={errors}
          />
        </div>
      )
    }
    function Host({ errors }: { errors: Record<number, string[]> }) {
      const [answer, setAnswer] = useState<TestAnswer>([[0], [0, 1], [1]])
      return <Frame errors={errors} answer={answer} onAnswer={setAnswer} />
    }
    const first = { 1: ['INVALID_FORMAT'], 2: ['INVALID_TYPE'] }
    const { rerender } = render(<Host errors={first} />)

    // questions 2 and 3 are marked, each with its message and a description of hint and message
    expect(found).toEqual([2])
    const marked = () =>
      Array.from(document.querySelectorAll('fieldset[aria-invalid="true"]'))
    expect(marked()).toEqual([sets()[1], sets()[2]])
    expect(sets()[0].hasAttribute('aria-invalid')).toBe(false)
    for (const at of [1, 2]) {
      expect(sets()[at].getAttribute('tabindex')).toBe('-1')
      const message = within(sets()[at]).getByText(invalid)
      const hint = sets()[at].querySelector('p')!
      expect(sets()[at].getAttribute('aria-describedby')).toBe(
        `${hint.id} ${message.closest('[id]')!.id}`,
      )
    }
    expect(screen.getAllByText(invalid)).toHaveLength(2)
    expect(document.querySelector('[role="alert"]')).toBeNull()

    // a change of question 2 clears its mark and message, its description names the hint only
    press('c2')
    expect(sets()[1].hasAttribute('aria-invalid')).toBe(false)
    expect(sets()[1].hasAttribute('tabindex')).toBe(false)
    expect(within(sets()[1]).queryByText(invalid)).toBeNull()
    expect(sets()[1].getAttribute('aria-describedby')).toBe(
      sets()[1].querySelector('p')!.id,
    )
    expect(marked()).toEqual([sets()[2]])

    // "Clear choice" is a change of its question too
    fireEvent.click(screen.getAllByRole('button', { name: /./ })[1])
    expect(marked()).toEqual([])

    // a new `errors` object with the same codes marks both again, in the same commit
    rerender(<Host errors={{ ...first }} />)
    expect(marked()).toEqual([sets()[1], sets()[2]])
    expect(found).toEqual([2, 2])
  },
)

test('[web-item-test/R5-S7] A 400 at the answer gives the View no unit error: nothing is marked, whatever the picks', () => {
  const { rerender } = render(
    <View content={three} lang="en" answer={[[], [], []]} onAnswer={vi.fn()} />,
  )
  expect(document.querySelector('[aria-invalid]')).toBeNull()
  rerender(
    <View
      content={three}
      lang="en"
      answer={[[], [], []]}
      onAnswer={vi.fn()}
      errors={{}}
    />,
  )
  expect(document.querySelector('[aria-invalid]')).toBeNull()
  rerender(
    <View content={three} lang="en" errors={{ 0: ['INVALID_FORMAT'] }} />,
  )
  expect(document.querySelector('[aria-invalid]')).toBeNull()
  expect(document.querySelector('[id*="-m"]')).toBeNull()
})

test('[web-item-test/R6-S5] The View marks nothing for a result that does not line up', () => {
  const answer: TestAnswer = [[0], [0], [0]]
  const fine = {
    answer,
    marks: ['correct', 'wrong', 'correct'],
    acceptedAnswers: [['a1'], ['b2'], []],
  }
  const shown = (checked: typeof fine) =>
    render(
      <View
        content={three}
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
    { answer: [[0], [0]] },
    { marks: ['correct', 'no', 'correct'] },
    { acceptedAnswers: [['a1'], 'b2', []] },
  ]) {
    shown({ ...fine, ...bad } as typeof fine)
    expect(count()).toBe(0)
    cleanup()
  }
  shown(fine)
  expect(count()).toBe(3)
})
