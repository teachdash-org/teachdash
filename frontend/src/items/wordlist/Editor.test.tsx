import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { WordlistEditor, type WordlistPayload } from './Editor'

// The word list Editor alone (web-item-wordlist R1-S4 to R1-S6), with the languages answered
// by a `fetch` stub. The page runs are in `Page.test.tsx`.

const fetchMock = vi.fn()
const onChange = vi.fn()

const CODES = ['de', 'en', 'es', 'fr', 'it', 'pl', 'pt', 'ru', 'uk']
const languages = () =>
  new Response(JSON.stringify(CODES.map((code) => ({ code, content: true }))), {
    headers: { 'Content-Type': 'application/json' },
  })

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(() => Promise.resolve(languages()))
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  onChange.mockReset()
  vi.unstubAllGlobals()
})

type Word = { word: string; translation: string }
const word = (text: string, translation = ''): Word => ({
  word: text,
  translation,
})

function Harness({ words }: { words: Word[] }) {
  const [payload, setPayload] = useState<WordlistPayload>({
    translationLanguage: '',
    words,
  })
  return (
    <WordlistEditor
      payload={payload}
      onChange={(next) => {
        onChange(next)
        setPayload(next)
      }}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
}

const input = (name: string) =>
  screen.getByRole('textbox', { name }) as HTMLInputElement
const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement
const select = (name = en.items.wordlist.language) =>
  screen.getByRole('combobox', { name }) as HTMLSelectElement
const shownWords = (count: number) =>
  Array.from(
    { length: count },
    (_, at) => input(`Word ${at + 1}`).value,
  ) as string[]

test('[web-item-wordlist/R1-S4] "Add word" and "Remove word" move the rows, the focus and the counter', () => {
  // given three rows
  render(<Harness words={[word('apple'), word('dog'), word('house')]} />)
  const group = screen.getByRole('group', { name: 'Words' })
  expect(
    within(group).getByText(
      'Up to 50 words. A word is up to 100 characters, a translation up to 200.',
    ),
  ).toBeTruthy()
  expect(within(group).getByText('Words: 3 of 50')).toBeTruthy()
  // mounting emits nothing
  expect(onChange).not.toHaveBeenCalled()

  // when "Add word" is pressed: an empty row, its word input focused
  fireEvent.click(button('Add word'))
  expect(within(group).getByText('Words: 4 of 50')).toBeTruthy()
  expect(shownWords(4)).toEqual(['apple', 'dog', 'house', ''])
  expect(document.activeElement).toBe(input('Word 4'))

  // and "Remove word" of "dog": the row that took its place is focused, nothing is asked
  fireEvent.click(button('Remove word 2'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(shownWords(3)).toEqual(['apple', 'house', ''])
  expect(document.activeElement).toBe(input('Word 2'))
  expect(input('Word 2').value).toBe('house')

  // and of the last row: the row before it is focused
  fireEvent.click(button('Remove word 3'))
  expect(document.activeElement).toBe(input('Word 2'))
  expect(within(group).getByText('Words: 2 of 50')).toBeTruthy()

  // and each change emits every row in order, as typed
  fireEvent.change(input('Translation 1'), { target: { value: ' яблоко ' } })
  expect(onChange).toHaveBeenLastCalledWith({
    translationLanguage: '',
    words: [word('apple', ' яблоко '), word('house')],
  })
  expect(onChange).toHaveBeenCalledTimes(4)
  // the requests are the language list alone
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('[web-item-wordlist/R1-S4] One row keeps its "Remove word" disabled, 50 rows disable "Add word"', () => {
  render(<Harness words={[word('apple')]} />)
  expect(button('Remove word 1').disabled).toBe(true)
  expect(button('Add word').disabled).toBe(false)
  cleanup()

  render(<Harness words={Array.from({ length: 50 }, () => word('a'))} />)
  expect(button('Add word').disabled).toBe(true)
  expect(button('Remove word 50').disabled).toBe(false)
})

test.each([
  { ui: 'en', texts: en },
  { ui: 'ru', texts: ru },
])(
  '[web-item-wordlist/R1-S5] The language select lists every language by name, UI language $ui',
  async ({ ui, texts }) => {
    await i18next.changeLanguage(ui)
    render(<Harness words={[word('')]} />)

    // then every answered code, the course's own included, by name and sorted, after the
    // placeholder, with no default
    const names = CODES.map(
      (code) => texts.languages[code as 'en'] as string,
    ).sort((a, b) => a.localeCompare(b, ui))
    const field = select(texts.items.wordlist.language)
    await waitFor(() =>
      expect(Array.from(field.options).map((each) => each.text)).toEqual([
        texts.languages.choose,
        ...names,
      ]),
    )
    expect(field.value).toBe('')
    expect(onChange).not.toHaveBeenCalled()
  },
)

test.each([
  { ui: 'en', texts: en },
  { ui: 'ru', texts: ru },
])(
  '[web-item-wordlist/R1-S5] A failed list offers "Try again" and then focuses the select, UI language $ui',
  async ({ ui, texts }) => {
    await i18next.changeLanguage(ui)
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(new Response('{}', { status: 500 })),
    )
    render(<Harness words={[word('')]} />)

    // then the alert stands with "Try again" and the rows stay editable
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(texts.languages.loadFailed)
    const first = input(ui === 'en' ? 'Word 1' : 'Слово 1')
    fireEvent.change(first, { target: { value: 'apple' } })
    expect(first.value).toBe('apple')

    // when "Try again" is pressed after the backend recovers
    const retry = button(texts.ui.tryAgain)
    retry.focus()
    fireEvent.click(retry)

    // then the options are there and focus is on the select
    const field = select(texts.items.wordlist.language)
    await waitFor(() => expect(field.options).toHaveLength(CODES.length + 1))
    await waitFor(() => expect(document.activeElement).toBe(field))
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

// The counter that describes an input, with whether it has the alert icon.
function counterOf(name: string) {
  const ids = input(name).getAttribute('aria-describedby')
  if (!ids) return null
  const element = document.getElementById(ids)!
  return {
    text: element.textContent,
    alert: element.querySelector('svg') !== null,
  }
}

test.each([
  { field: 'Word 1', max: 100, lengths: [79, 80, 100, 101] },
  { field: 'Translation 1', max: 200, lengths: [159, 160, 200, 201] },
])(
  '[web-item-wordlist/R1-S6] The counter of "$field" appears near the limit and marks an overrun',
  ({ field, max, lengths: [below, from, at, over] }) => {
    render(<Harness words={[word('')]} />)
    const fill = (length: number) =>
      fireEvent.change(input(field), { target: { value: 'a'.repeat(length) } })
    const counter = (length: number) => `Characters: ${length} of ${max}`

    fill(below)
    expect(counterOf(field)).toBeNull()
    expect(screen.queryByText(/^Characters:/)).toBeNull()
    for (const length of [from, at]) {
      fill(length)
      expect(counterOf(field)).toEqual({ text: counter(length), alert: false })
    }
    fill(over)
    expect(counterOf(field)).toEqual({ text: counter(over), alert: true })
    expect(input(field).hasAttribute('maxlength')).toBe(false)
    expect(input(field).hasAttribute('aria-invalid')).toBe(false)
  },
)

test('[web-item-wordlist/R1-S6] The counter counts UTF-16 units, in en and ru', async () => {
  render(<Harness words={[word('')]} />)
  const fill = (name: string, value: string) =>
    fireEvent.change(input(name), { target: { value } })
  fill('Word 1', '😀'.repeat(40))
  expect(counterOf('Word 1')?.text).toBe('Characters: 80 of 100')
  fill('Word 1', '😀'.repeat(51))
  expect(counterOf('Word 1')).toEqual({
    text: 'Characters: 102 of 100',
    alert: true,
  })
  cleanup()

  await i18next.changeLanguage('ru')
  render(<Harness words={[word('a'.repeat(80))]} />)
  expect(counterOf('Слово 1')?.text).toBe('Символов: 80 из 100')
})

test('[web-item-wordlist/R1-S8] A payload that changes from outside replaces the select and the rows', () => {
  // given the Editor kept mounted, as after a reload of the list with nothing unsaved
  const editor = (payload: WordlistPayload) => (
    <WordlistEditor
      payload={payload}
      onChange={onChange}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
  const view = render(
    editor({ translationLanguage: 'ru', words: [word('apple'), word('dog')] }),
  )

  // when the saved payload is another one
  view.rerender(
    editor({ translationLanguage: 'en', words: [word('cat', 'кошка')] }),
  )

  // then no earlier row is left
  expect(input('Word 1').value).toBe('cat')
  expect(input('Translation 1').value).toBe('кошка')
  expect(screen.queryByRole('textbox', { name: 'Word 2' })).toBeNull()
  expect(select().value).toBe('en')
  expect(onChange).not.toHaveBeenCalled()
})
