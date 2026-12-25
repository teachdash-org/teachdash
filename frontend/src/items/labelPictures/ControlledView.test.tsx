import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import type { Answer } from './answer'
import type { LabelPicturesContent } from './project'
import { LabelPicturesView } from './View'

// The View of the type and pick modes in controlled mode (web-item-label-pictures R5-S1,
// R5-S3 to R5-S7, the component parts), with a parent that keeps what the View reports as the
// answer frame does.

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const pictures = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ url: `/api/media/m${at + 1}` }))
const typeOf = (count = 3): LabelPicturesContent => ({
  mode: 'type',
  pictures: pictures(count),
})
const pickOf = (
  labels = ['dog', 'bird', 'Fox', 'cat'],
  count = 3,
): LabelPicturesContent => ({ mode: 'pick', pictures: pictures(count), labels })

type Errors = Readonly<Record<number, readonly string[]>>

// With `answer` static: the View reports and shows what it is given.
function show(
  content: LabelPicturesContent,
  answer: Answer | undefined,
  more: { disabled?: boolean; errors?: Errors } = {},
) {
  const onAnswer = vi.fn()
  const view = (props: {
    content: LabelPicturesContent
    answer: Answer | undefined
    disabled?: boolean
    errors?: Errors
  }) => (
    <LabelPicturesView
      content={props.content}
      lang="en"
      answer={props.answer}
      onAnswer={onAnswer}
      disabled={props.disabled ?? false}
      errors={props.errors ?? {}}
    />
  )
  const result = render(view({ content, answer, ...more }))
  return {
    onAnswer,
    again: (next: {
      content?: LabelPicturesContent
      answer?: Answer | undefined
      disabled?: boolean
      errors?: Errors
    }) =>
      result.rerender(
        view({ content, answer, ...more, ...next } as Parameters<
          typeof view
        >[0]),
      ),
  }
}

// A parent that keeps the answer, and the errors it is given, as the frame does.
function Parent({
  content,
  start,
  errors,
  onAnswer,
}: {
  content: LabelPicturesContent
  start?: Answer
  errors?: Errors
  onAnswer?: (value: Answer) => void
}) {
  const [answer, setAnswer] = useState<Answer | undefined>(start)
  return (
    <LabelPicturesView
      content={content}
      lang="en"
      answer={answer}
      onAnswer={(value) => {
        onAnswer?.(value)
        setAnswer(value)
      }}
      disabled={false}
      errors={errors}
    />
  )
}

const boxes = () => screen.getAllByRole('textbox') as HTMLInputElement[]
const selects = () => screen.getAllByRole('combobox') as HTMLSelectElement[]
const chosen = (select: HTMLSelectElement) =>
  select.selectedOptions[0]?.textContent
const choose = (select: HTMLSelectElement, text: string) =>
  fireEvent.change(select, {
    target: {
      value: Array.from(select.options).find(
        (option) => option.textContent === text,
      )!.value,
    },
  })
const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } })

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-label-pictures/R5-S1] The controlled View shows the answer by text and reports one array, pick, $ui',
  async ({ ui, bundle }) => {
    await i18next.changeLanguage(ui)
    const choice = bundle.items.labelPictures.view.choose
    const { onAnswer } = show(pickOf(), ['cat', null, 'Fox'])
    expect(selects().map(chosen)).toEqual(['cat', choice, 'Fox'])
    // the stored answer already fits: nothing is reported when it mounts
    expect(onAnswer).not.toHaveBeenCalled()

    choose(selects()[1], 'dog')
    expect(onAnswer).toHaveBeenLastCalledWith(['cat', 'dog', 'Fox'])
    // the View keeps no copy: `answer` is static, so it still shows the old one
    expect(selects().map(chosen)).toEqual(['cat', choice, 'Fox'])
    choose(selects()[0], choice)
    expect(onAnswer).toHaveBeenLastCalledWith([null, null, 'Fox'])
    expect(onAnswer).toHaveBeenCalledTimes(2)
  },
)

test('[web-item-label-pictures/R5-S1] The controlled View shows the answer by text and reports one array, type', () => {
  const { onAnswer } = show(typeOf(), ['cat', null, '  fox'])
  expect(boxes().map((box) => box.value)).toEqual(['cat', '', '  fox'])
  expect(onAnswer).not.toHaveBeenCalled()
  type(boxes()[1], 'x')
  expect(onAnswer).toHaveBeenLastCalledWith(['cat', 'x', '  fox'])
  type(boxes()[0], '')
  expect(onAnswer).toHaveBeenLastCalledWith([null, null, '  fox'])
  expect(boxes().map((box) => box.value)).toEqual(['cat', '', '  fox'])
})

test.each([
  { answer: undefined, fitted: [null, null, null] },
  { answer: [], fitted: [null, null, null] },
  { answer: ['cat'], fitted: ['cat', null, null] },
  { answer: ['cat', null, 'Fox', 'x'], fitted: ['cat', null, 'Fox'] },
])(
  '[web-item-label-pictures/R5-S1] A stored answer that does not fit is fitted and reported once when the View mounts, pick $fitted',
  ({ answer, fitted }) => {
    const { onAnswer } = show(pickOf(), answer as Answer | undefined)
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenCalledWith(fitted)
  },
)

test('[web-item-label-pictures/R5-S1] A text that is not a label of the pool, or not a string, leaves the select at "Choose" and is fitted; the type mode keeps any string', () => {
  const { onAnswer } = show(pickOf(), ['zebra', 'CAT', 5 as unknown as string])
  expect(selects().map(chosen)).toEqual(['Choose', 'Choose', 'Choose'])
  expect(onAnswer).toHaveBeenCalledWith([null, null, null])
  cleanup()
  const typed = show(typeOf(), ['zebra', 'CAT', 'x'])
  expect(boxes().map((box) => box.value)).toEqual(['zebra', 'CAT', 'x'])
  expect(typed.onAnswer).not.toHaveBeenCalled()
})

test('[web-item-label-pictures/R5-S1] A changed picture count or pool of texts is reported once, a reordered pool is not', () => {
  const view = show(pickOf(), ['cat', 'dog', 'Fox'])
  expect(view.onAnswer).not.toHaveBeenCalled()
  // a reorder of the same texts
  view.again({ content: pickOf(['cat', 'Fox', 'bird', 'dog']) })
  expect(view.onAnswer).not.toHaveBeenCalled()
  // "dog" renamed "pup": picture 2 shows "Choose" and the fitted array is reported once
  view.again({ content: pickOf(['pup', 'bird', 'Fox', 'cat']) })
  expect(selects().map(chosen)).toEqual(['cat', 'Choose', 'Fox'])
  expect(view.onAnswer).toHaveBeenCalledTimes(1)
  expect(view.onAnswer).toHaveBeenLastCalledWith(['cat', null, 'Fox'])
  // a picture added: the stored answer is shorter than the count
  view.again({ content: pickOf(['dog', 'bird', 'Fox', 'cat'], 4) })
  expect(view.onAnswer).toHaveBeenCalledTimes(2)
  expect(view.onAnswer).toHaveBeenLastCalledWith(['cat', 'dog', 'Fox', null])
})

test.each([
  { mode: 'type', content: (count: number) => typeOf(count) },
  { mode: 'pick', content: (count: number) => pickOf(undefined, count) },
])(
  '[web-item-label-pictures/R5-S1] A re-read that removes the focused picture moves focus to the last remaining one, $mode',
  ({ mode, content }) => {
    const control = () => (mode === 'type' ? boxes() : selects())
    const view = show(content(3), ['cat', 'dog', 'Fox'])
    control()[2].focus()
    expect(document.activeElement).toBe(control()[2])
    view.again({ content: content(2), answer: ['cat', 'dog'] })
    expect(control()).toHaveLength(2)
    expect(document.activeElement).toBe(control()[1])
    expect(control().every((one) => !one.disabled)).toBe(true)

    // a control that stays keeps focus and nothing moves
    control()[0].focus()
    view.again({ content: content(1), answer: ['cat'] })
    expect(document.activeElement).toBe(control()[0])
  },
)

test.each(['type', 'pick'] as const)(
  '[web-item-label-pictures/R5-S1] While the frame has the View disabled a re-read moves no focus in it, %s',
  (mode) => {
    const content = (count: number) =>
      mode === 'type' ? typeOf(count) : pickOf(undefined, count)
    const view = show(content(3), ['cat', 'dog', 'Fox'])
    const control = () => (mode === 'type' ? boxes() : selects())
    control()[2].focus()
    view.again({
      content: content(2),
      answer: ['cat', 'dog'],
      disabled: true,
    })
    // the focused control is gone and the View moved nothing: the frame restores it later
    expect(control().some((one) => one === document.activeElement)).toBe(false)
    expect(control().every((one) => one.disabled)).toBe(true)
    // and no move comes when it is enabled again
    view.again({ content: content(2), answer: ['cat', 'dog'], disabled: false })
    expect(control().some((one) => one === document.activeElement)).toBe(false)
  },
)

test('[web-item-label-pictures/R5-S1] Without onAnswer the View keeps its own state and reports nothing', () => {
  render(
    <LabelPicturesView
      content={pickOf()}
      lang="en"
      answer={['cat', 'dog', 'Fox']}
      disabled
      errors={{ 0: ['REQUIRED'] }}
    />,
  )
  expect(selects().map(chosen)).toEqual(['Choose', 'Choose', 'Choose'])
  expect(selects().every((select) => !select.disabled)).toBe(true)
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  choose(selects()[0], 'dog')
  expect(chosen(selects()[0])).toBe('dog')
})

const invalid = () =>
  Array.from(document.querySelectorAll('[aria-invalid="true"]'))
const messageOf = (control: Element) =>
  control
    .getAttribute('aria-describedby')
    ?.split(' ')
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-label-pictures/R5-S3] Unlabelled pictures are marked with the message beside each, $ui',
  async ({ ui, bundle }) => {
    await i18next.changeLanguage(ui)
    const text = bundle.items.labelPictures.unitErrors.REQUIRED
    const errors = { 1: ['REQUIRED'], 2: ['REQUIRED'] }
    for (const content of [typeOf(), pickOf()]) {
      cleanup()
      show(content, ['cat', null, null], { errors })
      const controls = content.mode === 'type' ? boxes() : selects()
      expect(controls[0].getAttribute('aria-invalid')).toBeNull()
      expect(controls[0].getAttribute('aria-describedby')).toBeNull()
      expect(invalid()).toEqual([controls[1], controls[2]])
      expect(messageOf(controls[1])).toBe(text)
      expect(messageOf(controls[2])).toBe(text)
      expect(document.querySelector('[role="alert"]')).toBeNull()
      // the typed text and the choices stay
      expect(
        content.mode === 'type' ? boxes()[0].value : chosen(selects()[0]),
      ).toBe('cat')
    }
  },
)

test('[web-item-label-pictures/R5-S3] A stored text outside the pool shows "Choose" and is marked like an empty picture', () => {
  show(pickOf(), ['cat', 'zebra', 'Fox'], { errors: { 1: ['REQUIRED'] } })
  expect(chosen(selects()[1])).toBe('Choose')
  expect(invalid()).toEqual([selects()[1]])
})

test.each(['type', 'pick'] as const)(
  '[web-item-label-pictures/R5-S4] A change of a picture clears its mark only, and a new errors object marks again, %s',
  (mode) => {
    const content = mode === 'type' ? typeOf() : pickOf()
    const controls = () => (mode === 'type' ? boxes() : selects())
    const change = (at: number, value: string) =>
      mode === 'type'
        ? type(boxes()[at], value)
        : choose(selects()[at], value === '' ? 'Choose' : value)
    const marked: Errors = { 1: ['REQUIRED'], 2: ['REQUIRED'] }
    const onAnswer = vi.fn()
    const view = render(
      <Parent
        content={content}
        start={['cat', null, null]}
        errors={marked}
        onAnswer={onAnswer}
      />,
    )
    expect(invalid()).toHaveLength(2)
    controls()[1].focus()
    change(1, 'dog')
    // only picture 2 loses its mark, focus stays on the changed control
    expect(invalid()).toEqual([controls()[2]])
    expect(controls()[1].getAttribute('aria-describedby')).toBeNull()
    expect(messageOf(controls()[2])).toBe(
      en.items.labelPictures.unitErrors.REQUIRED,
    )
    expect(document.activeElement).toBe(controls()[1])
    // changed back without a send: the mark does not come back
    change(1, '')
    expect(invalid()).toEqual([controls()[2]])
    // a new errors object, though with the same codes, marks the blank picture again
    view.rerender(
      <Parent
        content={content}
        start={['cat', null, null]}
        errors={{ 1: ['REQUIRED'], 2: ['REQUIRED'] }}
        onAnswer={onAnswer}
      />,
    )
    expect(invalid()).toEqual([controls()[1], controls()[2]])
  },
)

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-label-pictures/R5-S5] A text over 100 characters is marked with a message that says how to fix it and is kept, $ui',
  async ({ ui, bundle }) => {
    await i18next.changeLanguage(ui)
    const onAnswer = vi.fn()
    const long = 'a'.repeat(101)
    render(
      <Parent
        content={typeOf(2)}
        start={[null, 'b'.repeat(100)]}
        errors={{ 0: ['TOO_LONG'] }}
        onAnswer={onAnswer}
      />,
    )
    // no `maxLength`: a longer paste is kept, not cut
    expect(boxes()[0].getAttribute('maxlength')).toBeNull()
    type(boxes()[0], long)
    expect(onAnswer).toHaveBeenLastCalledWith([long, 'b'.repeat(100)])
    expect(boxes()[0].value).toBe(long)
    cleanup()
    show(typeOf(2), [long, 'b'.repeat(100)], { errors: { 0: ['TOO_LONG'] } })
    expect(invalid()).toEqual([boxes()[0]])
    const message = messageOf(boxes()[0])!
    expect(message.replaceAll('\u00a0', ' ')).toBe(
      bundle.items.labelPictures.unitErrors.TOO_LONG.replace(
        '{{max, number}}',
        '100',
      ).replaceAll('\u00a0', ' '),
    )
    if (ui === 'ru') expect(message).toContain('100\u00a0символов')
  },
)

test.each([
  ['INVALID_FORMAT', 'invalid'],
  ['INVALID_TYPE', 'invalid'],
  ['NO_SUCH_CODE', 'invalid'],
])(
  '[web-item-label-pictures/R5-S6] A code %s at a picture shows its text at that picture, never the raw key',
  (code, key) => {
    const text = (en.items.labelPictures.unitErrors as Record<string, string>)[
      key
    ]
    for (const content of [typeOf(), pickOf()]) {
      cleanup()
      show(content, ['cat', 'dog', 'Fox'], { errors: { 0: [code], 2: [code] } })
      const controls = content.mode === 'type' ? boxes() : selects()
      expect(invalid()).toEqual([controls[0], controls[2]])
      expect(messageOf(controls[0])).toBe(text)
      expect(document.body.textContent).not.toContain(code)
    }
  },
)

test('[web-item-label-pictures/R5-S6] TOO_LONG at a picture shows the TOO_LONG text, and an index past the picture count marks nothing', () => {
  show(typeOf(), ['cat', 'dog', 'Fox'], { errors: { 1: ['TOO_LONG'] } })
  expect(messageOf(boxes()[1])).toBe(
    'The label is longer than 100 characters. Shorten it.',
  )
  cleanup()
  show(typeOf(), ['cat', 'dog', 'Fox'], { errors: { 3: ['INVALID_FORMAT'] } })
  expect(invalid()).toEqual([])
})

test.each(['type', 'pick'] as const)(
  '[web-item-label-pictures/R5-S7] While the frame disables the View every control is natively disabled, keeps its value and the View moves no focus, %s',
  (mode) => {
    const content = mode === 'type' ? typeOf() : pickOf()
    const view = show(content, ['cat', 'dog', 'Fox'], { disabled: true })
    const controls = () => (mode === 'type' ? boxes() : selects())
    expect(controls().every((control) => control.disabled)).toBe(true)
    expect(
      mode === 'type' ? boxes().map((box) => box.value) : selects().map(chosen),
    ).toEqual(['cat', 'dog', 'Fox'])
    expect(document.activeElement).toBe(document.body)
    view.again({ disabled: false })
    expect(controls().every((control) => !control.disabled)).toBe(true)
    expect(document.activeElement).toBe(document.body)
  },
)

test('[web-item-label-pictures/R5-S1] The report effect never reports while an answer fits across renders', async () => {
  const onAnswer = vi.fn()
  render(
    <Parent
      content={pickOf()}
      start={['cat', 'dog', 'Fox']}
      onAnswer={onAnswer}
    />,
  )
  await act(async () => {})
  expect(onAnswer).not.toHaveBeenCalled()
})
