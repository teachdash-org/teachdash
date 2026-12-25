import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { placements, type Answer } from './answer'
import type { LabelPicturesContent } from './project'
import { LabelPicturesView } from './View'

// The View of the drag mode in controlled mode (web-item-label-pictures R6-S1 to R6-S6, the
// component parts), with a parent that keeps what the View reports as the answer frame does.

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const POOL = ['dog', 'bird', 'Fox', 'cat']
const drag = (labels = POOL, count = 3): LabelPicturesContent => ({
  mode: 'drag',
  pictures: Array.from({ length: count }, (_, at) => ({
    url: `/api/media/m${at + 1}`,
  })),
  labels,
})

type Errors = Readonly<Record<number, readonly string[]>>
type Props = {
  content: LabelPicturesContent
  start?: Answer
  disabled?: boolean
  errors?: Errors
  onAnswer?: (value: Answer) => void
}

// With `answer` static: the View reports and shows what it is given.
function show(
  content: LabelPicturesContent,
  answer: Answer | undefined,
  more: { disabled?: boolean; errors?: Errors } = {},
) {
  const onAnswer = vi.fn()
  const view = (now: {
    content: LabelPicturesContent
    answer: Answer | undefined
    disabled?: boolean
    errors?: Errors
  }) => (
    <LabelPicturesView
      content={now.content}
      lang="en"
      answer={now.answer}
      onAnswer={onAnswer}
      disabled={now.disabled ?? false}
      errors={now.errors ?? {}}
    />
  )
  const result = render(view({ content, answer, ...more }))
  return {
    onAnswer,
    again: (next: Partial<Parameters<typeof view>[0]>) =>
      result.rerender(view({ content, answer, ...more, ...next })),
  }
}

// A parent that keeps the answer, as the frame does.
function Harness({ content, start, disabled, errors, onAnswer }: Props) {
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
      disabled={disabled ?? false}
      errors={errors}
    />
  )
}
function parent(props: Props) {
  const view = render(<Harness {...props} />)
  return {
    again: (next: Partial<Props>) =>
      view.rerender(<Harness {...props} {...next} />),
  }
}

const list = () => screen.getByRole('list', { name: 'Labels' })
const bank = () =>
  screen.queryByRole('list', { name: 'Labels' })
    ? within(list())
        .getAllByRole('button')
        .map((button) => button.textContent)
    : []
const label = (text: string) =>
  within(list()).getByRole<HTMLButtonElement>('button', { name: text })
const putHere = (number: number) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: `Put here: picture ${number}`,
  })
const placedOn = (text: string, number: number) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: `${text}, picture ${number}`,
  })
const group = (number: number) =>
  screen.getByRole('group', { name: `Label for picture ${number}` })
const again = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Start again' })
const status = () => screen.getByRole('status').textContent
const press = (button: HTMLElement) => {
  button.focus()
  fireEvent.click(button)
}
const selectedLabels = () =>
  within(list())
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map((button) => button.textContent)

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-label-pictures/R6-S1] The stored answer places its labels by text, in any pool order, $ui',
  async ({ ui, bundle }) => {
    await i18next.changeLanguage(ui)
    const copy = bundle.items.labelPictures.view
    const name = (key: string, values: Record<string, string>) =>
      Object.entries(values).reduce(
        (text, [from, to]) => text.replace(`{{${from}}}`, to),
        key,
      )
    for (const pool of [POOL, ['cat', 'Fox', 'bird', 'dog']]) {
      cleanup()
      const { onAnswer } = show(drag(pool), ['cat', null, 'Fox'])
      expect(
        screen.getByRole('button', {
          name: name(copy.placedFor, { label: 'cat', number: '1' }),
        }),
      ).toBeTruthy()
      expect(
        screen.getByRole('button', {
          name: name(copy.placedFor, { label: 'Fox', number: '3' }),
        }),
      ).toBeTruthy()
      const empty = screen.getByRole<HTMLButtonElement>('button', {
        name: name(copy.targetFor, { number: '2' }),
      })
      expect(empty.disabled).toBe(true)
      expect(
        within(screen.getByRole('list', { name: copy.bankName }))
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(pool.filter((text) => text === 'dog' || text === 'bird'))
      expect(
        screen
          .getAllByRole('button')
          .some((button) => button.getAttribute('aria-pressed') === 'true'),
      ).toBe(false)
      expect(
        screen.getByRole<HTMLButtonElement>('button', { name: copy.startAgain })
          .disabled,
      ).toBe(false)
      expect(screen.getByRole('status').textContent).toBe('')
      // the stored answer fits: nothing is reported when the View mounts
      expect(onAnswer).not.toHaveBeenCalled()
    }
  },
)

test.each([
  { answer: ['cat', 'cat', 'dog'], placed: ['cat', null, 'dog'] },
  { answer: ['CAT', 'zebra', null], placed: [null, null, null] },
  { answer: undefined, placed: [null, null, null] },
  { answer: [] as Answer, placed: [null, null, null] },
  { answer: ['cat'], placed: ['cat', null, null] },
  { answer: ['cat', null, 'Fox', 'x'], placed: ['cat', null, 'Fox'] },
])(
  '[web-item-label-pictures/R6-S1] A stored answer that does not fit is fitted and reported once, $placed',
  ({ answer, placed }) => {
    const { onAnswer } = show(drag(), answer)
    for (const [at, text] of placed.entries()) {
      const number = at + 1
      if (text === null) expect(putHere(number)).toBeTruthy()
      else expect(placedOn(text, number)).toBeTruthy()
    }
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenCalledWith(placed)
  },
)

test('[web-item-label-pictures/R6-S1] The fitted array is reported when the picture count or the pool texts change, never for a reorder', () => {
  const view = show(drag(), ['cat', 'dog', 'Fox'])
  expect(view.onAnswer).not.toHaveBeenCalled()
  view.again({ content: drag(['cat', 'Fox', 'bird', 'dog']) })
  expect(view.onAnswer).not.toHaveBeenCalled()
  expect(placedOn('dog', 2)).toBeTruthy()
  // "dog" renamed "pup"
  view.again({ content: drag(['pup', 'bird', 'Fox', 'cat']) })
  expect(putHere(2)).toBeTruthy()
  expect(view.onAnswer).toHaveBeenCalledTimes(1)
  expect(view.onAnswer).toHaveBeenLastCalledWith(['cat', null, 'Fox'])
  // a picture added
  view.again({ content: drag(POOL, 4) })
  expect(view.onAnswer).toHaveBeenCalledTimes(2)
  expect(view.onAnswer).toHaveBeenLastCalledWith(['cat', 'dog', 'Fox', null])
})

test('[web-item-label-pictures/R6-S1] Pool texts that repeat are consumed one for each picture, the first unused first', () => {
  expect(placements(['a', 'a', 'a', null], ['b', 'a', 'a'])).toEqual([
    1,
    2,
    null,
    null,
  ])
  show(drag(['a', 'a', 'b'], 3), ['a', 'a', 'a'])
  expect(bank()).toEqual(['b'])
})

test('[web-item-label-pictures/R6-S1] Without onAnswer the View behaves as R4 says, whatever the other props', () => {
  render(
    <LabelPicturesView
      content={drag()}
      lang="en"
      answer={['cat', 'dog', 'Fox']}
      disabled
      errors={{ 1: ['REQUIRED'] }}
    />,
  )
  expect(bank()).toEqual(POOL)
  expect(putHere(1).disabled).toBe(true)
  expect(label('dog').disabled).toBe(false)
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
})

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-item-label-pictures/R6-S2] Placing, taking back and "Start again" report the whole array, $ui',
  async ({ ui, bundle }) => {
    await i18next.changeLanguage(ui)
    const copy = bundle.items.labelPictures.view
    const onAnswer = vi.fn()
    parent({ content: drag(), start: ['cat', null, null], onAnswer })
    const named = (key: string, values: Record<string, string>) =>
      Object.entries(values).reduce(
        (text, [from, to]) => text.replace(`{{${from}}}`, to),
        key,
      )
    const buttonNamed = (key: string, values: Record<string, string>) =>
      screen.getByRole<HTMLButtonElement>('button', {
        name: named(key, values),
      })
    const live = () => screen.getByRole('status').textContent
    const calls = () => onAnswer.mock.calls.map((call) => call[0])

    fireEvent.click(buttonNamed('{{label}}', { label: 'Fox' }))
    expect(calls()).toEqual([])
    expect(live()).toBe(named(copy.live.selected, { label: 'Fox' }))
    fireEvent.click(buttonNamed(copy.targetFor, { number: '3' }))
    // with "dog" selected, "Fox, picture 3" is taken back (R4-S4)
    fireEvent.click(buttonNamed(copy.placedFor, { label: 'cat', number: '1' }))
    fireEvent.click(buttonNamed('{{label}}', { label: 'dog' }))
    fireEvent.click(buttonNamed(copy.placedFor, { label: 'Fox', number: '3' }))
    fireEvent.click(buttonNamed(copy.targetFor, { number: '2' }))
    fireEvent.click(screen.getByRole('button', { name: copy.startAgain }))
    expect(calls()).toEqual([
      ['cat', null, 'Fox'],
      [null, null, 'Fox'],
      [null, null, null],
      [null, 'dog', null],
      [null, null, null],
    ])
    expect(live()).toBe(copy.live.reset)
  },
)

test('[web-item-label-pictures/R6-S2] A press never reports twice and a selection alone reports nothing', () => {
  const onAnswer = vi.fn()
  parent({ content: drag(), start: [null, null, null], onAnswer })
  press(label('dog'))
  press(label('bird'))
  press(label('bird'))
  expect(onAnswer).not.toHaveBeenCalled()
  press(label('dog'))
  press(putHere(1))
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(onAnswer).toHaveBeenCalledWith(['dog', null, null])
  expect(status()).toContain('put on picture 1')
  press(placedOn('dog', 1))
  expect(onAnswer).toHaveBeenCalledTimes(2)
  expect(status()).toContain('taken back from picture 1')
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
  '[web-item-label-pictures/R6-S3] Unplaced pictures are marked on their cell group, with the message under the button, $ui',
  async ({ ui, bundle }) => {
    await i18next.changeLanguage(ui)
    const text = bundle.items.labelPictures.unitErrors.REQUIRED
    const copy = bundle.items.labelPictures.view
    const groupOf = (number: number) =>
      screen.getByRole('group', {
        name: copy.answer.replace('{{number}}', String(number)),
      })
    for (const selected of [false, true]) {
      cleanup()
      show(drag(), ['cat', null, null], {
        errors: { 1: ['REQUIRED'], 2: ['REQUIRED'] },
      })
      if (selected) {
        fireEvent.click(screen.getByRole('button', { name: 'dog' }))
      }
      for (const number of [1, 2, 3]) {
        const cell = groupOf(number)
        expect(cell.tagName).toBe('DIV')
        expect(cell.getAttribute('tabindex')).toBe('-1')
        expect(cell.closest('li')).not.toBeNull()
        expect(cell.querySelectorAll('button')).toHaveLength(1)
      }
      expect(groupOf(1).hasAttribute('aria-invalid')).toBe(false)
      expect(groupOf(1).hasAttribute('aria-describedby')).toBe(false)
      expect(invalid()).toEqual([groupOf(2), groupOf(3)])
      for (const number of [2, 3]) {
        const cell = groupOf(number)
        expect(messageOf(cell)).toBe(text)
        const message = document.getElementById(
          cell.getAttribute('aria-describedby')!,
        )!
        // under the button, outside the group, and not a live region
        expect(message.closest('[role="group"]')).toBeNull()
        expect(
          cell.compareDocumentPosition(message) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        expect(message.getAttribute('role')).toBeNull()
        // empty "Put here" is disabled with nothing selected, enabled when "dog" is
        expect(cell.querySelector<HTMLButtonElement>('button')!.disabled).toBe(
          !selected,
        )
      }
      // one listitem per picture in the pictures list, the list "Labels" aside
      expect(
        screen
          .getAllByRole('listitem')
          .filter((item) => item.closest('[class*="pictures"]')),
      ).toHaveLength(3)
      expect(document.querySelector('[role="alert"]')).toBeNull()
      // the status is written by the student's own actions only, not by a mark
      if (!selected) expect(screen.getByRole('status').textContent).toBe('')
    }
  },
)

test('[web-item-label-pictures/R6-S3] A cell group takes focus by script marked or not, and is no tab stop', () => {
  show(drag(), ['cat', null, null], { errors: { 1: ['REQUIRED'] } })
  for (const number of [1, 2, 3]) {
    group(number).focus()
    expect(document.activeElement).toBe(group(number))
    expect(group(number).tabIndex).toBe(-1)
  }
})

test('[web-item-label-pictures/R6-S4] A placement clears the mark of its picture only, a take-back and "Start again" clear what they empty', () => {
  const onAnswer = vi.fn()
  const marked: Errors = { 1: ['REQUIRED'], 2: ['REQUIRED'] }
  const view = parent({
    content: drag(),
    start: ['cat', null, null],
    errors: marked,
    onAnswer,
  })
  const cells = () =>
    screen.getAllByRole('group').filter((cell) => cell.tagName === 'DIV')
  expect(invalid()).toEqual([cells()[1], cells()[2]])
  press(label('dog'))
  press(cells()[1].querySelector('button')!)
  // only picture 2 loses its mark
  expect(invalid()).toEqual([cells()[2]])
  expect(cells()[1].hasAttribute('aria-describedby')).toBe(false)
  // taken back and changed back: the mark does not come back before a new `errors`
  press(cells()[1].querySelector('button')!)
  expect(invalid()).toEqual([cells()[2]])
  // a new `errors` object marks the empty pictures again
  view.again({ errors: { 1: ['REQUIRED'], 2: ['REQUIRED'] } })
  expect(invalid()).toEqual([cells()[1], cells()[2]])
  // "Start again" removes the marks of the pictures it empties (picture 1) and keeps
  // those of pictures that were already empty
  view.again({ errors: { 0: ['INVALID_FORMAT'], 2: ['REQUIRED'] } })
  expect(invalid()).toEqual([cells()[0], cells()[2]])
  expect(messageOf(cells()[0])).toBe(
    i18next.t('items.labelPictures.unitErrors.invalid'),
  )
  press(again())
  expect(invalid()).toEqual([cells()[2]])
})

test('[web-item-label-pictures/R6-S4] An index at or past the picture count marks nothing', () => {
  show(drag(), ['cat', 'dog', 'Fox'], { errors: { 7: ['INVALID_FORMAT'] } })
  expect(invalid()).toEqual([])
})

test('[web-item-label-pictures/R6-S5] While the frame disables the View every control is natively disabled and the selection is kept', () => {
  const view = show(drag(), ['cat', null, 'Fox'])
  fireEvent.click(label('dog'))
  expect(selectedLabels()).toEqual(['dog'])
  view.again({ disabled: true })
  const buttons = screen.getAllByRole<HTMLButtonElement>('button')
  expect(buttons.every((button) => button.disabled)).toBe(true)
  expect(selectedLabels()).toEqual(['dog'])
  expect(placedOn('cat', 1).disabled).toBe(true)
  expect(placedOn('Fox', 3).disabled).toBe(true)
  expect(putHere(2).disabled).toBe(true)
  expect(again().disabled).toBe(true)
  // no key handler: a click on a disabled button does nothing
  fireEvent.click(placedOn('cat', 1))
  expect(view.onAnswer).not.toHaveBeenCalled()
  expect(screen.getByRole('status').textContent).toContain('selected')
  // enabled again with the same placements and selection, and the View moved no focus
  view.again({ disabled: false })
  expect(document.activeElement).toBe(document.body)
  expect(placedOn('cat', 1).disabled).toBe(false)
  expect(putHere(2).disabled).toBe(false)
  expect(selectedLabels()).toEqual(['dog'])
  expect(placedOn('Fox', 3)).toBeTruthy()
})

// R6-S6: one case at a time over the focus table.

const setup = (start: Answer = [null, null, null]) => {
  const onAnswer = vi.fn()
  const view = parent({ content: drag(), start, onAnswer })
  return { onAnswer, ...view }
}

test('[web-item-label-pictures/R6-S6] Selecting "dog" leaves focus on "dog"', () => {
  setup()
  press(label('dog'))
  expect(document.activeElement).toBe(label('dog'))
  expect(selectedLabels()).toEqual(['dog'])
})

test('[web-item-label-pictures/R6-S6] Pressing "dog" again drops the selection and leaves focus on "dog" with every "Put here" disabled', () => {
  setup()
  press(label('dog'))
  press(label('dog'))
  expect(document.activeElement).toBe(label('dog'))
  expect(selectedLabels()).toEqual([])
  for (const number of [1, 2, 3]) expect(putHere(number).disabled).toBe(true)
})

test('[web-item-label-pictures/R6-S6] Pressing "bird" while "dog" is selected leaves focus on "bird"', () => {
  setup()
  press(label('dog'))
  press(label('bird'))
  expect(document.activeElement).toBe(label('bird'))
  expect(selectedLabels()).toEqual(['bird'])
})

test('[web-item-label-pictures/R6-S6] Putting "dog" moves focus to the label that took its place in the list', () => {
  setup()
  press(label('dog'))
  press(putHere(1))
  expect(document.activeElement).toBe(label('bird'))
  expect(selectedLabels()).toEqual([])
})

test('[web-item-label-pictures/R6-S6] Putting the last label of the list moves focus to the one before', () => {
  setup()
  press(label('cat'))
  press(putHere(1))
  expect(document.activeElement).toBe(label('Fox'))
})

test('[web-item-label-pictures/R6-S6] Putting the only label left moves focus to the filled button of that picture', () => {
  const view = parent({
    content: drag(['dog', 'cat'], 2),
    start: ['dog', null],
  })
  void view
  press(label('cat'))
  press(putHere(2))
  expect(bank()).toEqual([])
  expect(document.activeElement).toBe(placedOn('cat', 2))
})

test('[web-item-label-pictures/R6-S6] Taking "dog" back with nothing selected moves focus to the returned "dog"', () => {
  setup(['dog', null, null])
  press(placedOn('dog', 1))
  expect(document.activeElement).toBe(label('dog'))
  expect(putHere(1).disabled).toBe(true)
})

test('[web-item-label-pictures/R6-S6] Taking "dog" back with "bird" selected leaves focus on picture 1 and "bird" selected', () => {
  setup(['dog', null, null])
  press(label('bird'))
  press(placedOn('dog', 1))
  expect(document.activeElement).toBe(putHere(1))
  expect(selectedLabels()).toEqual(['bird'])
})

test('[web-item-label-pictures/R6-S6] "Start again" moves focus to the first label and is disabled afterwards', () => {
  setup(['dog', null, 'Fox'])
  press(again())
  expect(document.activeElement).toBe(label('dog'))
  expect(again().disabled).toBe(true)
})

test('[web-item-label-pictures/R6-S6] A new list that disables the focused "Put here" moves focus to the first label of the new list', () => {
  const view = setup()
  press(label('bird'))
  putHere(3).focus()
  expect(document.activeElement).toBe(putHere(3))
  view.again({ content: drag(['cat', 'Fox', 'bird', 'dog', 'pup']) })
  // the selection is cleared by the new list, so "Put here" is disabled
  expect(putHere(3).disabled).toBe(true)
  expect(selectedLabels()).toEqual([])
  expect(document.activeElement).toBe(label('cat'))
})

test('[web-item-label-pictures/R6-S6] A placed button whose label left the pool moves focus to the first label', () => {
  const view = setup([null, 'dog', null])
  placedOn('dog', 2).focus()
  view.again({ content: drag(['pup', 'bird', 'Fox', 'cat']) })
  expect(putHere(2).disabled).toBe(true)
  expect(document.activeElement).toBe(label('pup'))
})

test('[web-item-label-pictures/R6-S6] A focused label whose text left the pool moves focus to the first label', () => {
  const view = setup()
  label('bird').focus()
  view.again({ content: drag(['dog', 'Fox', 'cat', 'pup']) })
  expect(bank()).toEqual(['dog', 'Fox', 'cat', 'pup'])
  expect(document.activeElement).toBe(label('dog'))
})

test('[web-item-label-pictures/R6-S6] A focused label keeps focus when a re-read only reorders the pool', () => {
  const view = setup()
  label('bird').focus()
  const node = label('bird')
  view.again({ content: drag(['cat', 'Fox', 'bird', 'dog']) })
  expect(bank()).toEqual(['cat', 'Fox', 'bird', 'dog'])
  expect(label('bird')).toBe(node)
  expect(document.activeElement).toBe(node)
})

test('[web-item-label-pictures/R6-S6] A "Start again" disabled by a re-read moves focus to the first label', () => {
  const view = setup([null, 'dog', null])
  again().focus()
  expect(document.activeElement).toBe(again())
  view.again({ content: drag(['pup', 'bird', 'Fox', 'cat']) })
  expect(again().disabled).toBe(true)
  expect(document.activeElement).toBe(label('pup'))
})

test('[web-item-label-pictures/R6-S6] A control of a removed picture moves focus to the first label, else to the group of the first picture', () => {
  const view = setup(['cat', 'dog', 'Fox'])
  placedOn('Fox', 3).focus()
  view.again({ content: drag(POOL, 2) })
  expect(screen.queryByRole('button', { name: /picture 3$/ })).toBeNull()
  expect(document.activeElement).toBe(label('bird'))
  cleanup()
  // the list is empty after the re-read: no label to go to
  const second = parent({
    content: drag(['cat', 'dog', 'Fox']),
    start: ['cat', 'dog', 'Fox'],
  })
  placedOn('Fox', 3).focus()
  second.again({ content: drag(['cat', 'dog'], 2) })
  expect(bank()).toEqual([])
  expect(document.activeElement).toBe(group(1))
})

test("[web-item-label-pictures/R6-S6] With the list empty the focus goes to the group of the control's own picture when it stays", () => {
  const view = parent({
    content: drag(['cat', 'dog', 'Fox']),
    start: ['cat', 'dog', 'Fox'],
  })
  placedOn('dog', 2).focus()
  // "dog" leaves the pool and no other label is left over: the button is now a disabled "Put here"
  view.again({ content: drag(['cat', 'Fox']) })
  expect(bank()).toEqual([])
  expect(putHere(2).disabled).toBe(true)
  expect(document.activeElement).toBe(group(2))
})

test('[web-item-label-pictures/R6-S6] A control that stays enabled keeps focus and nothing else moves', () => {
  const view = setup(['cat', null, null])
  placedOn('cat', 1).focus()
  view.again({ content: drag(['dog', 'bird', 'Fox', 'cat', 'pup']) })
  expect(document.activeElement).toBe(placedOn('cat', 1))
})

const during = [
  {
    run: 'a "Put here" disabled by the cleared selection',
    select: 'bird',
    focus: () => putHere(3),
    next: { content: drag(['cat', 'Fox', 'bird', 'dog', 'pup']) },
  },
  {
    run: 'a placed button whose label left the pool',
    focus: () => placedOn('dog', 2),
    next: { content: drag(['pup', 'bird', 'Fox', 'cat']) },
  },
  {
    run: 'a label that left the pool',
    focus: () => label('bird'),
    next: { content: drag(['dog', 'Fox', 'cat', 'pup']) },
  },
  {
    run: '"Start again" disabled',
    start: [null, 'dog', null],
    focus: () => again(),
    next: { content: drag(['pup', 'bird', 'Fox', 'cat']) },
  },
  {
    run: 'a removed picture',
    start: ['cat', 'dog', 'Fox'],
    focus: () => placedOn('Fox', 3),
    next: { content: drag(POOL, 2), answer: ['cat', 'dog'] },
  },
]

test.each(during)(
  '[web-item-label-pictures/R6-S6] While a PUT runs a re-read moves no focus in the View: $run',
  ({ run, select, start, focus, next }) => {
    const view = show(
      drag(),
      (start as Answer | undefined) ?? [null, 'dog', null],
    )
    void run
    if (select) press(label(select))
    const control = focus()
    control.focus()
    expect(document.activeElement).toBe(control)
    const calls = vi.spyOn(HTMLElement.prototype, 'focus')
    view.again({ ...next, disabled: true })
    // the View moved nothing: not to the first label, not to a cell group
    const first = within(list()).getAllByRole('button')[0]
    expect(document.activeElement).not.toBe(first)
    expect(document.activeElement?.getAttribute('role')).not.toBe('group')
    // and none comes when the frame enables it again
    view.again({ ...next, disabled: false })
    expect(document.activeElement).not.toBe(first)
    expect(document.activeElement?.getAttribute('role')).not.toBe('group')
    // no focus call at all came from the View
    expect(calls).not.toHaveBeenCalled()
    calls.mockRestore()
  },
)

test('[web-item-label-pictures/R6-S6] A selection survives a new answer and is cleared only by a new list of labels', async () => {
  const view = setup()
  press(label('dog'))
  expect(selectedLabels()).toEqual(['dog'])
  view.again({ content: drag(POOL, 3) })
  expect(selectedLabels()).toEqual(['dog'])
  await act(async () => {})
  view.again({ content: drag(['dog', 'bird', 'Fox', 'cow']) })
  expect(selectedLabels()).toEqual([])
})
