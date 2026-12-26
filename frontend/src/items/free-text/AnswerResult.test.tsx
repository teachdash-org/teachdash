import { readFileSync } from 'node:fs'
import { cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import { freeTextEntry, type FreeTextContent } from './entry'

// The `AnswerResult` of the free-text entry (web-item-free-text R6-S1 to R6-S3, R6-S8).

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const Result = freeTextEntry.AnswerResult!
const content: FreeTextContent = { prompt: 'Describe.' }

function show(answer: unknown, lang = 'en', marks: unknown = null) {
  return render(
    <Result
      content={content}
      answer={answer}
      marks={marks}
      acceptedAnswers={marks}
      lang={lang}
    />,
  )
}
const group = () =>
  screen.getByRole('group', { name: en.items.freeText.result.sent })

test('[web-item-free-text/R6-S1] The result is a group named by its visible label over the box', () => {
  const { container } = show('First line\n\nSecond line')
  const label = screen.getByText('Sent answer')
  expect(group().getAttribute('aria-labelledby')).toBe(label.id)
  expect(label.getAttribute('lang')).toBe('en')
  const box = group().lastElementChild as HTMLElement
  expect(box.textContent).toBe('First line\n\nSecond line')
  // nothing of the entry is announced
  expect(container.querySelector('[role="status"], [aria-live]')).toBeNull()
})

test('[web-item-free-text/R6-S2] The box shows the text literally and keeps its whitespace', () => {
  const texts = [
    '  indented\n\nthree lines\n    and spaces',
    '<b>bold</b> & <script>x</script> **not strong** # not a heading',
    'W'.repeat(60),
    'z'.repeat(10000),
  ]
  for (const text of texts) {
    const view = show(text)
    const box = group().lastElementChild as HTMLElement
    expect(box.textContent).toBe(text)
    // plain text: no element is made from the text
    expect(box.children).toHaveLength(0)
    expect(group().querySelector('b, script, strong, h1, br, p')).toBeNull()
    view.unmount()
  }
})

test('[web-item-free-text/R6-S2] The content language is the lang of the group and the box, none when empty', () => {
  const view = show('text', 'ru')
  expect(group().getAttribute('lang')).toBe('ru')
  expect((group().lastElementChild as HTMLElement).getAttribute('lang')).toBe(
    'ru',
  )
  // the label is UI text
  expect(screen.getByText('Sent answer').getAttribute('lang')).toBe('en')
  view.unmount()

  show('text', '')
  expect(group().hasAttribute('lang')).toBe(false)
  expect(group().querySelector('[lang=""]')).toBeNull()
})

test.each([
  ['undefined', undefined],
  ['null', null],
  ['a number', 5],
  ['true', true],
  ['an array', ['x']],
  ['an object', { a: 1 }],
])(
  '[web-item-free-text/R6-S3] %s draws nothing, whatever the marks are',
  (_name, answer) => {
    for (const marks of [null, ['correct'], { garbage: 1 }]) {
      const { container } = show(answer, 'en', marks)
      expect(container.innerHTML).toBe('')
    }
  },
)

test.each([[''], ['   ']])(
  '[web-item-free-text/R6-S3] The blank string %j draws the label and the box holding it exactly',
  (text) => {
    show(text)
    expect((group().lastElementChild as HTMLElement).textContent).toBe(text)
  },
)

test('[web-item-free-text/R6-S8] The CSS caps the sent text at 50ch with the end padding of the box, after the padding', () => {
  // jsdom lays nothing out, so the rule is read as text (the browser test measures it)
  const css = readFileSync(`${import.meta.dirname}/entry.module.css`, 'utf8')
  const box = /^\.sentBox\s*\{([^}]*)\}/m.exec(
    css.replace(/\/\*[\s\S]*?\*\//g, ''),
  )![1]
  const declarations = box.split(';').map((one) => one.trim())
  const cap = declarations.indexOf(
    'padding-inline-end: max(var(--space-group), 100% - 50ch - var(--space-group))',
  )
  expect(cap).toBeGreaterThan(-1)
  expect(cap).toBeGreaterThan(
    declarations.indexOf('padding: var(--space-group)'),
  )
})
