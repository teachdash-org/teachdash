import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { useLayoutEffect, useRef, useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { wordBoxEntry, type WordBoxContent } from './entry'

// The word-box View in controlled mode (web-item-word-box R5-S1 to R5-S3), over its entry.

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const View = wordBoxEntry.View
type Value = (string | null)[]

const content = (words: string[], gaps: number): WordBoxContent => ({
  segments: Array.from({ length: gaps }, () => [
    { type: 'text' as const, text: ' a ' },
    { type: 'gap' as const },
  ]).flat(),
  wordBox: words,
})
const two = content(['dog', 'bird', 'cat'], 2)
const three = content(['go', 'went', 'go'], 3)

const boxButtons = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('ul button'))
const gapButtons = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('p button'))
const startAgain = () =>
  screen.getByRole('button', {
    name: /^(Start again|Начать заново)$/,
  }) as HTMLButtonElement
const press = (button: HTMLButtonElement) => {
  act(() => button.focus())
  fireEvent.click(button)
}
const pick = (slot: number) => press(boxButtons()[slot])
const gap = (at: number) => press(gapButtons()[at])
const words = () =>
  gapButtons().map((button) =>
    button.textContent!.replace(
      /^(Gap \d+(: |, empty)|Пропуск \d+(: |, пусто))/,
      '',
    ),
  )
const used = () => boxButtons().map((button) => button.disabled)
const status = () =>
  screen.getByRole('status').textContent!.replace(/\u00a0/g, ' ')

// A parent that passes each report back as `answer`, as the answer frame does.
function Parent({
  content: shown,
  initial,
  report,
}: {
  content: WordBoxContent
  initial?: unknown
  report?: (value: Value) => void
}) {
  const [value, setValue] = useState(initial as Value | undefined)
  return (
    <View
      content={shown}
      lang="en"
      answer={value}
      onAnswer={(next) => {
        report?.(next)
        setValue(next)
      }}
      disabled={false}
      errors={{}}
    />
  )
}

test.each(['en', 'ru'])(
  '[web-item-word-box/R5-S1] The controlled View shows the words of the answer and reports each change, UI language %s',
  async (ui) => {
    // given answer ["cat", null] that the parent never changes
    await i18next.changeLanguage(ui)
    const onAnswer = vi.fn()
    const view = (disabled: boolean) => (
      <View
        content={two}
        lang="en"
        answer={['cat', null]}
        onAnswer={onAnswer}
        disabled={disabled}
        errors={{}}
      />
    )
    const { rerender } = render(view(false))

    // then the answer alone fills the first gap and marks "cat" as used
    expect(words()).toEqual(['cat', ''])
    expect(used()).toEqual([false, false, true])
    expect(onAnswer).not.toHaveBeenCalled()

    // and a pick alone reports nothing
    pick(0)
    expect(onAnswer).not.toHaveBeenCalled()

    // and each action reports a word or null per gap, while the View keeps showing `answer`
    gap(1)
    expect(onAnswer.mock.lastCall![0]).toEqual(['cat', 'dog'])
    expect(words()).toEqual(['cat', ''])
    gap(0)
    expect(onAnswer.mock.lastCall![0]).toEqual([null, null])
    expect(words()).toEqual(['cat', ''])
    press(startAgain())
    expect(onAnswer.mock.lastCall![0]).toEqual([null, null])
    expect(onAnswer).toHaveBeenCalledTimes(3)

    // and `disabled` disables every control
    rerender(view(true))
    expect(
      [...boxButtons(), ...gapButtons(), startAgain()].every((b) => b.disabled),
    ).toBe(true)
  },
)

test('[web-item-word-box/R5-S1] With the reports passed back the placements, focus and status are those of R3', () => {
  render(<Parent content={two} />)

  pick(0)
  gap(0)
  expect(words()).toEqual(['dog', ''])
  expect(used()).toEqual([true, false, false])
  expect(document.activeElement).toBe(boxButtons()[1])
  expect(status()).toBe('“dog” put in gap 1. Gaps filled: 1 of 2.')

  gap(0)
  expect(words()).toEqual(['', ''])
  expect(document.activeElement).toBe(gapButtons()[0])
  expect(status()).toBe('Gap 1 emptied. “dog” is back in the box.')

  // a pending pick survives emptying a gap
  pick(0)
  gap(0)
  pick(1)
  gap(0)
  expect(words()).toEqual(['', ''])
  expect(boxButtons()[1].getAttribute('aria-pressed')).toBe('true')
  pick(1)

  pick(2)
  gap(1)
  pick(0)
  gap(0)
  expect(status()).toContain('All gaps are filled.')
  // the word left in the box takes focus
  expect(document.activeElement).toBe(boxButtons()[1])
  press(startAgain())
  expect(status()).toBe('Started again. Gaps filled: 0 of 2.')
  expect(words()).toEqual(['', ''])
  expect(used()).toEqual([false, false, false])
  expect(document.activeElement).toBe(boxButtons()[0])

  // with no word left, focus stays on the last filled gap
  cleanup()
  render(<Parent content={three} />)
  for (const at of [0, 1, 2]) {
    pick(at)
    gap(at)
  }
  expect(document.activeElement).toBe(gapButtons()[2])
})

test.each([{ answer: undefined }, { answer: [] }])(
  '[web-item-word-box/R5-S1] An answer of $answer shows empty gaps and is reported as one null per gap, again when the gaps change',
  ({ answer }) => {
    const report = vi.fn()
    const view = (shown: WordBoxContent) => (
      <Parent content={shown} initial={answer} report={report} />
    )
    const { rerender } = render(view(two))

    expect(words()).toEqual(['', ''])
    expect(report.mock.calls).toEqual([[[null, null]]])
    // the report writes no status and moves no focus
    expect(status()).toBe('')
    expect(document.activeElement).toBe(document.body)

    rerender(view(content(['dog', 'bird', 'cat'], 3)))
    expect(report.mock.lastCall![0]).toEqual([null, null, null])
  },
)

test('[web-item-word-box/R5-S1] A press made before the mount report has run is not reported over', () => {
  // The student empties a gap in the commit that draws it, before the View's mount effect has
  // run: that effect must keep the press and not report the old answer over it.
  const report = vi.fn()
  function Frame() {
    const box = useRef<HTMLDivElement>(null)
    useLayoutEffect(() => {
      box.current!.querySelector<HTMLButtonElement>('p button')!.click()
    }, [])
    return (
      <div ref={box}>
        <Parent content={two} initial={['dog']} report={report} />
      </div>
    )
  }
  render(<Frame />)

  expect(report.mock.calls).toEqual([[[null, null]]])
  expect(words()).toEqual(['', ''])
})

test('[web-item-word-box/R5-S1] Without `onAnswer` the View keeps its own state, whatever the other props', () => {
  render(
    <View
      content={two}
      lang="en"
      answer={['cat', null]}
      disabled
      errors={{ 0: ['REQUIRED'] }}
    />,
  )
  expect(words()).toEqual(['', ''])
  pick(0)
  gap(1)
  expect(words()).toEqual(['', 'dog'])
  expect(document.querySelector('[aria-invalid]')).toBeNull()
})

test('[web-item-word-box/R5-S2] A pressed slot stays the used one among equal words', () => {
  const report = vi.fn()
  render(<Parent content={three} report={report} />)

  // the third word goes to gap 1
  pick(2)
  gap(0)
  expect(report.mock.lastCall![0]).toEqual(['go', null, null])
  expect(used()).toEqual([false, false, true])
  expect(document.activeElement).toBe(boxButtons()[1])

  // the first word goes to gap 2
  pick(0)
  gap(1)
  expect(used()).toEqual([true, false, true])
  expect(document.activeElement).toBe(boxButtons()[1])

  // gap 2 is emptied: the first "go" returns, the third stays used
  gap(1)
  expect(used()).toEqual([false, false, true])
  expect(document.activeElement).toBe(gapButtons()[1])
})

test.each([
  { answer: ['go', null, null], shown: ['go', '', ''], marked: [0] },
  { answer: ['go', 'went', 'go'], shown: ['go', 'went', 'go'], marked: [0, 1] },
])(
  '[web-item-word-box/R5-S2] Words from outside take the first unused equal slot: $answer',
  ({ answer, shown, marked }) => {
    render(<Parent content={three} initial={answer} />)
    expect(words()).toEqual(shown)
    const expected = answer[2] === 'go' ? [...marked, 2] : marked
    expect(used()).toEqual([0, 1, 2].map((slot) => expected.includes(slot)))
  },
)

test.each([
  {
    answer: ['go', 'go', 'swim'],
    shown: ['go', '', ''],
    reported: ['go', null, null],
  },
  {
    answer: ['Go', ' went', 5],
    shown: ['', '', ''],
    reported: [null, null, null],
  },
  {
    answer: ['went'],
    shown: ['went', '', ''],
    reported: ['went', null, null],
  },
  {
    answer: ['go', null, 'went', 'go'],
    shown: ['go', '', 'went'],
    reported: ['go', null, 'went'],
  },
])(
  '[web-item-word-box/R5-S3] A word the box cannot give shows an empty gap and is reported as null: $answer',
  ({ answer, shown, reported }) => {
    const report = vi.fn()
    render(
      <Parent
        content={content(['go', 'went'], 3)}
        initial={answer}
        report={report}
      />,
    )
    expect(words()).toEqual(shown)
    expect(report.mock.calls).toEqual([[reported]])
  },
)

test('[web-item-word-box/R5-S3] A word that left the box is dropped from the value', () => {
  const report = vi.fn()
  const view = (box: string[]) => (
    <Parent
      content={content(box, 3)}
      initial={['go', null, 'went']}
      report={report}
    />
  )
  const { rerender } = render(view(['go', 'went', 'to']))
  pick(2)
  expect(report).not.toHaveBeenCalled()

  rerender(view(['go', 'ran', 'to']))

  expect(words()).toEqual(['go', '', ''])
  expect(
    boxButtons().map((button) => button.getAttribute('aria-pressed')),
  ).toEqual(['false', 'false', 'false'])
  expect(report.mock.calls).toEqual([[['go', null, null]]])
})
