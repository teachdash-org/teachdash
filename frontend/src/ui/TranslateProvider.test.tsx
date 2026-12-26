import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import type { AnyItemTypeEntry } from '../items/registry'
import { gapFillEntry } from '../items/gapFill/entry'
import { matchingEntry } from '../items/matching/entry'
import { numericEntry } from '../items/numeric/entry'
import { testEntry } from '../items/test/entry'
import { theoryEntry } from '../items/theory/entry'
import { trueFalseEntry } from '../items/true-false/entry'
import { wordlistEntry } from '../items/wordlist/entry'
import { LessonItem } from './LessonItem'
import { LessonItemView } from './LessonItemView'
import { TranslateProvider, type Translation } from './TranslateProvider'
import {
  collapse,
  fakeTranslation,
  find,
  restoreLayout,
  select,
  settle,
  stubLayout,
} from './translateTestSupport'

beforeEach(stubLayout)

afterEach(() => {
  cleanup()
  restoreLayout()
})

const THEORY = 'I like green apples.'

// An item as the student page shows it; `props` are those of the answered view.
function Item({
  id,
  entry,
  content,
  props,
  title = null,
}: {
  id: string
  entry: unknown
  content: unknown
  props?: Record<string, unknown>
  title?: string | null
}) {
  const type = entry as AnyItemTypeEntry
  const View = type.View as unknown as React.ComponentType<
    Record<string, unknown>
  >
  return (
    <LessonItemView
      itemId={id}
      type={type.code}
      title={title}
      lang="en"
      source={{ content }}
      frame={() => (
        <>
          <View content={content} lang="en" {...props} />
          <p>Item hint</p>
        </>
      )}
    />
  )
}

const theory = (text: string, id = 'i1') => (
  <Item id={id} entry={theoryEntry} content={{ text }} />
)

const testContent = (multiple = false) => ({
  questions: [
    {
      text: 'Which is a fruit?',
      multiple,
      options: [{ text: 'A red apple' }, { text: 'A dog' }],
    },
  ],
})

// The answer is held here, as the answer frame holds it.
function TestItem({
  multiple = false,
  disabled = false,
  initial = [],
}: {
  multiple?: boolean
  disabled?: boolean
  initial?: number[]
}) {
  const [answer, setAnswer] = useState<number[][]>([initial])
  return (
    <Item
      id="t1"
      entry={testEntry}
      content={testContent(multiple)}
      props={{ answer, onAnswer: setAnswer, disabled }}
    />
  )
}

function page(
  children: React.ReactNode,
  translation: Translation = fakeTranslation(),
) {
  return (
    <TranslateProvider translation={translation}>{children}</TranslateProvider>
  )
}

function show(children: React.ReactNode) {
  const translation = fakeTranslation()
  const view = render(page(children, translation), { reactStrictMode: true })
  return { ...view, translation }
}

const button = () => screen.queryByRole('button', { name: 'Translate' })

// The element that the button stands right after.
const buttonFollows = () =>
  button()!.closest('[data-translate-ui]')!.parentElement!.previousSibling

test('[web-translate/R1-S1] A selection sends nothing and one press sends one request', () => {
  const { container, translation } = show(
    <form onSubmit={(event) => event.preventDefault()}>{theory(THEORY)}</form>,
  )
  const submit = vi.fn()
  container.querySelector('form')!.addEventListener('submit', submit)

  select(container, 'green apples')
  select(container, 'like')

  expect(translation.translate).not.toHaveBeenCalled()
  expect(button()).not.toBeNull()

  fireEvent.click(button()!)
  fireEvent.click(button()!)

  expect(translation.translate).toHaveBeenCalledTimes(1)
  expect(translation.translate).toHaveBeenCalledWith(
    'i1',
    'like',
    THEORY,
    expect.any(AbortSignal),
  )
  expect(translation.addToDictionary).not.toHaveBeenCalled()
  expect(submit).not.toHaveBeenCalled()
})

test('[web-translate/R1-S9] Titles of the page, chips, the hint, a translation column and a closed item offer nothing', () => {
  const { container, translation } = show(
    <>
      <h2>Lesson title</h2>
      <Item
        id="m1"
        entry={matchingEntry}
        content={{ left: ['cat'], right: ['meows'] }}
      />
      <Item
        id="w1"
        entry={wordlistEntry}
        content={{
          translationLanguage: 'ru',
          words: [{ word: 'apple', translation: 'яблоко' }],
        }}
      />
      <LessonItem title="Closed item">
        <span>Closed text</span>
      </LessonItem>
    </>,
  )

  for (const text of [
    'Lesson',
    'meows',
    'Item hint',
    'яблоко',
    'Closed item',
  ]) {
    select(container, text)
    expect(button(), text).toBeNull()
  }
  // The same page offers the word of the word column.
  select(container, 'apple')
  expect(button()).not.toBeNull()
  expect(translation.translate).not.toHaveBeenCalled()
})

test('[web-translate/R1-S14] Two blocks, two items or unmarked text offer nothing', () => {
  const { container, translation } = show(
    <>
      {theory('First paragraph.\n\nSecond one.')}
      <Item
        id="g1"
        entry={gapFillEntry}
        content={{
          segments: [
            { type: 'text', text: 'I like ' },
            { type: 'gap' },
            { type: 'text', text: ' every day.' },
          ],
        }}
      />
      <Item
        id="f1"
        entry={trueFalseEntry}
        content={{
          allowNotStated: false,
          statements: [{ text: 'Apples grow on trees.' }],
        }}
      />
      {theory('Another item.', 'i2')}
    </>,
  )
  const gapItem = container.querySelector('[data-translate-item="g1"]')!
  const across: [string, string, Node?][] = [
    ['paragraph', 'Second'],
    ['Second', 'Another'],
    ['like', 'every'],
    ['every', 'Item hint', gapItem],
    ['trees', 'True'],
  ]

  for (const [from, to, toRoot = container] of across) {
    select(container, 'First')
    expect(button()).not.toBeNull()
    select(container, from, toRoot, to)
    expect(button(), `${from} to ${to}`).toBeNull()
  }
  expect(translation.translate).not.toHaveBeenCalled()
})

const letters = (count: number) => 'a'.repeat(count)
const tenWords = 'one two three four five six seven eight nine ten'

test.each([
  { name: '10 words', text: tenWords, hint: null },
  { name: '100 units', text: letters(100), hint: null },
  {
    name: '11 words',
    text: `${tenWords} eleven`,
    hint: 'Select 10 words or fewer.',
  },
  {
    name: '101 units',
    text: letters(101),
    hint: 'Select a shorter passage.',
  },
])(
  '[web-translate/R1-S16] The limits of a selection: $name',
  ({ text, hint }) => {
    const { container, translation } = show(theory(text))

    select(container, text)
    const press = button()!
    press.focus()
    fireEvent.click(press)

    // A sent press moves focus into its panel; a refused one leaves it on the button.
    expect(document.activeElement).toBe(
      hint === null ? screen.getByRole('dialog') : press,
    )
    expect((press as HTMLButtonElement).disabled).toBe(false)
    if (hint === null) {
      expect(press.getAttribute('aria-disabled')).toBeNull()
      expect(translation.translate).toHaveBeenCalledTimes(1)
    } else {
      expect(press.getAttribute('aria-disabled')).toBe('true')
      expect(
        document.getElementById(press.getAttribute('aria-describedby')!)!
          .textContent,
      ).toBe(hint)
      expect(translation.translate).not.toHaveBeenCalled()
    }
  },
)

const mouse = { pointerType: 'mouse' }

function clickBy(element: Element, pointer: object, detail = 1) {
  fireEvent.pointerDown(element, pointer)
  fireEvent.pointerUp(element, pointer)
  fireEvent.click(element, { detail })
}

const optionText = () => screen.getByText('A red apple')
const radio = () => screen.getByRole('radio', { name: 'A red apple' })
const checked = (input: HTMLElement) => (input as HTMLInputElement).checked

test('[web-translate/R1-S18] A mouse drag over an option does not pick it', () => {
  show(<TestItem />)

  select(optionText(), 'red')
  clickBy(optionText(), mouse)

  expect(checked(radio())).toBe(false)
  expect(button()).not.toBeNull()
  expect(buttonFollows()).toBe(optionText().closest('label'))

  collapse()
  clickBy(optionText(), mouse)
  expect(checked(radio())).toBe(true)
})

test('[web-translate/R1-S18] A click on the control itself is not a drag over the text', () => {
  show(<TestItem />)

  select(optionText(), 'red')
  clickBy(radio(), mouse)

  expect(checked(radio())).toBe(true)
})

test('[web-translate/R1-S18] A mouse drag over the question of a numeric item does not focus its input', () => {
  show(
    <Item
      id="n1"
      entry={numericEntry}
      content={{ questions: [{ text: 'How fast is the train?' }] }}
    />,
  )
  const label = screen.getByText('How fast is the train?')

  select(label, 'fast')
  fireEvent.pointerDown(label, mouse)
  const allowed = fireEvent.click(label, { detail: 1 })

  expect(allowed).toBe(false)
  expect(document.activeElement).not.toBe(screen.getByRole('textbox'))
  expect(buttonFollows()).toBe(label.closest('label'))
})

test.each([
  { name: 'a tap', pointer: { pointerType: 'touch' }, detail: 1 },
  { name: 'a click from no pointer', pointer: mouse, detail: 0 },
])(
  '[web-translate/R1-S19] Touch and keyboard picks are not suppressed: $name',
  ({ pointer, detail }) => {
    show(<TestItem />)

    select(optionText(), 'red')
    clickBy(optionText(), pointer, detail)

    expect(checked(radio())).toBe(true)
  },
)

test('[web-translate/R1-S19] Space on the focused control checks the option', () => {
  show(<TestItem />)

  // Focus first: jsdom moves the selection into a focused input.
  radio().focus()
  // A drag that was let go outside the label: no click came for it.
  fireEvent.pointerDown(optionText(), mouse)
  select(optionText(), 'red')
  fireEvent.pointerUp(document.body, mouse)
  // What a browser dispatches for Space on a radio.
  fireEvent.click(radio(), { detail: 0 })

  expect(checked(radio())).toBe(true)
})

test('[web-translate/R1-S20] The press uses what was selected although the selection collapsed', () => {
  const { container, translation } = show(theory(THEORY))

  select(container, 'green apples')
  const press = button()!
  fireEvent.pointerDown(press, { pointerType: 'touch' })
  collapse()
  expect(button()).toBe(press)
  fireEvent.pointerUp(press, { pointerType: 'touch' })
  fireEvent.click(press)
  settle()

  expect(translation.translate).toHaveBeenCalledWith(
    'i1',
    'green apples',
    THEORY,
    expect.any(AbortSignal),
  )
  expect(button()).toBe(press)
})

test('[web-translate/R1-S20] A re-render of the item keeps the button and what it captured', () => {
  const translation = fakeTranslation()
  const view = render(page(theory(THEORY), translation))

  select(view.container, 'green apples')
  const press = button()!
  view.rerender(page(theory(THEORY), translation))
  settle()

  expect(button()).toBe(press)
  // The press collapses the selection: only what was captured is left to send.
  fireEvent.pointerDown(press, { pointerType: 'touch' })
  collapse()
  fireEvent.pointerUp(press, { pointerType: 'touch' })
  fireEvent.click(press)
  expect(translation.translate).toHaveBeenCalledWith(
    'i1',
    'green apples',
    THEORY,
    expect.any(AbortSignal),
  )
})

test.each([
  {
    name: 'test',
    item: <TestItem disabled />,
    word: 'red',
  },
  {
    name: 'true or false',
    item: (
      <Item
        id="f1"
        entry={trueFalseEntry}
        content={{
          allowNotStated: false,
          statements: [{ text: 'A red apple grows.' }],
        }}
        props={{ answer: [null], onAnswer: () => {}, disabled: true }}
      />
    ),
    word: 'red',
  },
])(
  '[web-translate/R1-S21] A locked item still offers a working button: $name',
  ({ item, word }) => {
    const { container, translation } = show(item)

    select(container, word)
    const press = button()!

    expect(press.closest('fieldset')).toBeNull()
    expect(buttonFollows()).toBe(container.querySelector('fieldset'))
    expect((press as HTMLButtonElement).matches(':disabled')).toBe(false)
    fireEvent.click(press)
    expect(translation.translate).toHaveBeenCalledTimes(1)
  },
)

test('[web-translate/R1-S23] A double click on a word in an option acts as one click: radios', () => {
  show(<TestItem initial={[1]} />)

  clickBy(optionText(), mouse)
  expect(checked(radio())).toBe(true)

  select(optionText(), 'red')
  clickBy(optionText(), mouse, 2)

  expect(checked(radio())).toBe(true)
  expect(button()).not.toBeNull()
})

test.each([
  { name: 'ticks', initial: [], after: true },
  { name: 'unticks', initial: [0], after: false },
])(
  '[web-translate/R1-S23] A double click on a word in an option acts as one click: a checkbox it $name',
  ({ initial, after }) => {
    show(<TestItem multiple initial={initial} />)
    const box = () => screen.getByRole('checkbox', { name: 'A red apple' })

    clickBy(optionText(), mouse)
    expect(checked(box())).toBe(after)

    select(optionText(), 'red')
    clickBy(optionText(), mouse, 2)

    expect(checked(box())).toBe(after)
    expect(button()).not.toBeNull()
  },
)

test('[web-translate/R1-S24] The button leaves a fieldset that is disabled later', async () => {
  const translation = fakeTranslation()
  const view = render(page(<TestItem />, translation))

  select(optionText(), 'red')
  const press = button()!
  press.focus()
  expect(buttonFollows()).toBe(optionText().closest('label'))

  view.rerender(page(<TestItem disabled />, translation))
  await act(async () => {})

  expect(buttonFollows()).toBe(view.container.querySelector('fieldset'))
  expect(press.matches(':disabled')).toBe(false)
  expect(document.activeElement).toBe(press)
  fireEvent.click(press)
  expect(translation.translate).toHaveBeenCalledTimes(1)
})

test('[web-translate/R1-S25] A touch selection that ends in pointercancel offers the button', () => {
  const { container } = show(theory(THEORY))
  const [text] = find(container, THEORY)

  fireEvent.pointerDown(text.parentElement!, { pointerType: 'touch' })
  select(container, 'green')
  expect(button()).toBeNull()

  fireEvent.pointerCancel(text.parentElement!, { pointerType: 'touch' })
  settle()

  expect(button()).not.toBeNull()
})

// The item on a page as the app has it: in `main`, a link before it and an input after it.
function showInMain(
  item: React.ReactNode = theory(THEORY),
  onKeyDown?: (event: React.KeyboardEvent) => void,
) {
  return show(
    <main tabIndex={-1} onKeyDown={onKeyDown}>
      <a href="#before">Before</a>
      {item}
      <input aria-label="After" />
    </main>,
  )
}

const main = () => screen.getByRole('main')

// False when the key's default was prevented.
const pressTab = (modifiers: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', ...modifiers })

function expectTabToFocusButton(modifiers: KeyboardEventInit = {}) {
  const focus = vi.spyOn(button()!, 'focus')

  expect(pressTab(modifiers)).toBe(false)

  expect(document.activeElement).toBe(button())
  expect(focus).toHaveBeenCalledWith({
    preventScroll: true,
    focusVisible: true,
  })
}

function expectNativeTab(modifiers: KeyboardEventInit = {}) {
  const before = document.activeElement

  expect(pressTab(modifiers)).toBe(true)

  expect(document.activeElement).toBe(before)
}

test.each(['main', 'body'])(
  '[web-translate/R4-S3] Tab from the page focuses the button: from %s',
  (from) => {
    const { container } = showInMain()

    select(container, 'green apples')
    if (from === 'main') main().focus()
    expect(document.activeElement).toBe(
      from === 'main' ? main() : document.body,
    )

    expectTabToFocusButton()
  },
)

test('[web-translate/R4-S3] Tab after a mouse drag in an option focuses the button after its label', () => {
  showInMain(<TestItem />)

  fireEvent.pointerDown(optionText(), mouse)
  select(optionText(), 'red')
  fireEvent.pointerUp(optionText(), mouse)
  fireEvent.click(optionText(), { detail: 1 })
  settle()
  main().focus()

  expectTabToFocusButton()
  expect(buttonFollows()).toBe(optionText().closest('label'))
})

test('[web-translate/R4-S3] Option+Tab focuses the button', () => {
  const { container } = showInMain()

  select(container, 'green apples')
  main().focus()

  expectTabToFocusButton({ altKey: true })
})

test.each(['shiftKey', 'ctrlKey', 'metaKey'])(
  '[web-translate/R4-S12] Tab with a modifier stays native: %s',
  (modifier) => {
    const { container } = showInMain()

    select(container, 'green apples')
    main().focus()
    expect(button()).not.toBeNull()

    expectNativeTab({ [modifier]: true })
  },
)

test.each([
  { name: 'a link', control: () => screen.getByRole('link') },
  {
    name: 'an input',
    control: () => screen.getByRole('textbox', { name: 'After' }),
  },
  { name: "the option's radio", control: radio },
])(
  '[web-translate/R4-S12] Tab from a control stays native: $name',
  ({ control }) => {
    showInMain(<TestItem />)

    // Focus first: jsdom moves the selection into a focused input.
    control().focus()
    select(optionText(), 'red')
    expect(document.activeElement).toBe(control())
    expect(button()).not.toBeNull()

    expectNativeTab()
  },
)

test('[web-translate/R4-S12] A button that cannot take focus does not swallow the Tab', () => {
  const { container } = showInMain()

  select(container, 'green apples')
  main().focus()
  const focus = vi.spyOn(button()!, 'focus').mockImplementation(() => {})

  expectNativeTab()
  expect(focus).toHaveBeenCalled()
})

test('[web-translate/R4-S12] With the panel open a Tab from the page stays native', () => {
  const { container } = showInMain()

  select(container, 'green apples')
  fireEvent.click(button()!)
  main().focus()
  expect(screen.getByRole('dialog')).not.toBeNull()
  expect(button()).not.toBeNull()

  expectNativeTab()
})

test('[web-translate/R4-S12] A Tab that another handler has taken does not move focus', () => {
  const { container } = showInMain(theory(THEORY), (event) =>
    event.preventDefault(),
  )

  select(container, 'green apples')
  main().focus()
  expect(button()).not.toBeNull()

  expect(pressTab()).toBe(false)

  expect(document.activeElement).toBe(main())
})

test.each(['nothing selected', 'hidden by Escape'])(
  '[web-translate/R4-S12] With no button a Tab stays native: %s',
  (name) => {
    const { container } = showInMain()
    // An error thrown in a document listener does not reach `fireEvent`.
    const errors = vi.fn()
    window.addEventListener('error', errors)

    if (name === 'hidden by Escape') {
      select(container, 'green apples')
      fireEvent.keyDown(document.body, { key: 'Escape' })
    }
    main().focus()
    expect(button()).toBeNull()

    expectNativeTab()

    window.removeEventListener('error', errors)
    expect(errors).not.toHaveBeenCalled()
  },
)

const LINK = '[More](https://example.com)'

// An inline formula is focusable by a click (`tabindex="-1"`) and is no tab stop.
const formula = () =>
  document.querySelector<HTMLElement>('[data-formula="inline"]')!

test('[web-translate/R4-S3] Tab from a focused formula of the marked text focuses the button', () => {
  const { container } = showInMain(theory(`${THEORY} About $x^2$ each.`))

  // Focus first: jsdom moves the selection into a focused element.
  formula().focus()
  select(container, 'green apples')
  expect(document.activeElement).toBe(formula())
  expect(formula().getAttribute('tabindex')).toBe('-1')

  expectTabToFocusButton()
})

test.each([
  {
    name: 'a heading',
    other: () => screen.getByRole('heading', { name: 'Other' }),
  },
  { name: "a formula of another item's text", other: formula },
])(
  '[web-translate/R4-S12] Tab from a tabindex="-1" element outside the marked text stays native: $name',
  ({ other }) => {
    showInMain(
      <>
        <h2 tabIndex={-1}>Other</h2>
        {theory('About $x^2$ each.', 'i2')}
        <section aria-label="Words">{theory(THEORY)}</section>
      </>,
    )

    other().focus()
    select(screen.getByRole('region', { name: 'Words' }), 'green apples')
    expect(document.activeElement).toBe(other())
    expect(other().getAttribute('tabindex')).toBe('-1')
    expect(button()).not.toBeNull()

    expectNativeTab()
  },
)

test.each([
  {
    name: 'the scroll region of a table',
    text: `| Fruit |\n|---|\n| green apples |\n\n${LINK}`,
    container: () => screen.getByRole('group'),
  },
  {
    name: 'a link',
    text: 'I like [green apples](https://example.com).',
    container: () => screen.getByRole('link', { name: /green apples/ }),
  },
])(
  '[web-translate/R4-S3] Tab from a focused container of the words inside the marked text focuses the button: $name',
  ({ text, container: focused }) => {
    const { container } = showInMain(theory(text))

    // The browser leaves the focus there after a mouse drag over the words.
    focused().focus()
    select(container, 'green apples')
    expect(document.activeElement).toBe(focused())
    expect(focused().closest('[data-translate]')).not.toBeNull()

    expectTabToFocusButton()
  },
)

test('[web-translate/R4-S12] Tab from a link in the marked text that does not contain the words stays native', () => {
  const { container } = showInMain(theory(`${THEORY} ${LINK}`))
  const link = screen.getByRole('link', { name: /More/ })

  link.focus()
  select(container, 'green apples')
  expect(document.activeElement).toBe(link)
  expect(link.closest('[data-translate]')).not.toBeNull()
  expect(button()).not.toBeNull()

  expectNativeTab()
})

test('[web-translate/R4-S12] A Tab after the selected words left the page stays native', () => {
  const { container } = showInMain()

  select(container, 'green apples')
  main().focus()
  // The words go and the button, which stands after them, stays.
  container.querySelector('[data-translate]')!.remove()
  expect(button()).not.toBeNull()

  expectNativeTab()
})
