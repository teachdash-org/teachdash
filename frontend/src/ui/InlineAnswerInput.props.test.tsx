import { readFileSync } from 'node:fs'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { InlineAnswerInput } from './InlineAnswerInput'
import styles from './InlineAnswerInput.module.css'

afterEach(cleanup)

// The additive props `inputMode`, `id`, `labelledBy` and `tabularNumbers`; the existing
// caller's output is checked by InlineAnswerInput.test.tsx, which stays unchanged.

const noop = () => {}

const css = readFileSync('src/ui/InlineAnswerInput.module.css', 'utf8')

test('labelledBy names the input from the elements it points at, in order, and replaces aria-label', () => {
  render(
    <>
      <label id="q">Speed of the train?</label>
      <span id="u">km/h</span>
      <InlineAnswerInput labelledBy="q u" value="" onChange={noop} />
    </>,
  )
  const input = screen.getByRole('textbox', {
    name: 'Speed of the train? km/h',
  })
  expect(input.getAttribute('aria-labelledby')).toBe('q u')
  expect(input.hasAttribute('aria-label')).toBe(false)
})

test('an id lets a label point at the input with htmlFor', () => {
  render(
    <>
      <label id="q" htmlFor="in">
        Question
      </label>
      <InlineAnswerInput id="in" labelledBy="q" value="" onChange={noop} />
    </>,
  )
  const input = screen.getByRole('textbox', { name: 'Question' })
  expect(input.id).toBe('in')
  expect((screen.getByText('Question') as HTMLLabelElement).control).toBe(input)
})

test('inputMode reaches the input and is absent when not given', () => {
  render(
    <>
      <InlineAnswerInput label="A" value="" inputMode="text" onChange={noop} />
      <InlineAnswerInput label="B" value="" onChange={noop} />
    </>,
  )
  expect(screen.getByLabelText('A').getAttribute('inputmode')).toBe('text')
  expect(screen.getByLabelText('B').hasAttribute('inputmode')).toBe(false)
})

test('tabularNumbers adds the class whose rule sets font-variant-numeric to tabular-nums, and only then', () => {
  render(
    <>
      <InlineAnswerInput label="A" value="" tabularNumbers onChange={noop} />
      <InlineAnswerInput label="B" value="" onChange={noop} />
    </>,
  )
  const on = screen.getByLabelText('A')
  expect(on.className).toContain(styles.tabular)
  expect(on.className).toContain(styles.input)
  expect(screen.getByLabelText('B').className).toBe(styles.input)
  expect(css).toMatch(
    /\.tabular\s*\{[^}]*font-variant-numeric:\s*tabular-nums;[^}]*\}/,
  )
})

test('disabled, invalid, describedBy and the off attributes still work with the new props', () => {
  render(
    <InlineAnswerInput
      labelledBy="x"
      id="i"
      inputMode="text"
      tabularNumbers
      disabled
      invalid
      describedBy="m"
      value=""
      onChange={noop}
    />,
  )
  const input = document.getElementById('i') as HTMLInputElement
  expect(input.disabled).toBe(true)
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-describedby')).toBe('m')
  expect(input.className).toContain(styles.invalid)
  expect(input.getAttribute('spellcheck')).toBe('false')
  expect(input.getAttribute('autocorrect')).toBe('off')
  expect(input.getAttribute('autocapitalize')).toBe('off')
  expect(input.getAttribute('autocomplete')).toBe('off')
})

test('[web-content-items/R11-S13] Without field-sizing the input keeps the width --answer-width', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const base = rules.match(/^\.input\s*\{([^}]*)\}/m)![1]
  expect(base).toMatch(/\binline-size:\s*var\(--answer-width\);/)
  const supported = rules.match(
    /@supports \(field-sizing: content\) \{\s*\.input\s*\{([^}]*)\}\s*\}/,
  )!
  expect(supported[1]).toMatch(/field-sizing:\s*content;/)
  expect(supported[1]).toMatch(/\binline-size:\s*auto;/)
  const outside = rules.replace(supported[0], '')
  expect(outside).not.toMatch(/field-sizing|inline-size:\s*auto/)
})
