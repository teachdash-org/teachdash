import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, expect, test } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import { ResultRow, ResultRows } from './ResultRows'
import styles from './ResultRows.module.css'

afterEach(cleanup)

test('A line row holds the label and the sent value inline', () => {
  render(
    <ResultRows label="Units" layout="line">
      <ResultRow mark="correct" label="Gap 1" sent={<span>was</span>} />
    </ResultRows>,
  )

  const list = screen.getByRole('list', { name: 'Units' })
  expect(list.className).toBe(styles.line)
  expect(list.querySelector('p')).toBeNull()
  expect(screen.getByRole('listitem').textContent).toBe(
    `${en.studentLesson.result.correct}Gap 1 was`,
  )
})

test('A stacked row holds the label and the sent value in paragraphs', () => {
  render(
    <ResultRows label="Units" layout="stacked">
      <ResultRow mark="correct" label="apple" sent="Not paired" />
    </ResultRows>,
  )

  expect(screen.getByRole('list').className).toBe(styles.stacked)
  expect(screen.getByText('apple').tagName).toBe('P')
  expect(screen.getByText('Not paired').tagName).toBe('P')
})

test('A row with no sent value and no right answer is the label alone', () => {
  render(
    <ResultRows label="Units" layout="line">
      <ResultRow mark="correct" label="Gap 1" />
    </ResultRows>,
  )

  expect(screen.getByRole('listitem').textContent).toBe(
    `${en.studentLesson.result.correct}Gap 1`,
  )
  expect(
    screen.getByRole('listitem').querySelector(`.${styles.rightAnswer}`),
  ).toBeNull()
})

test('The right answer is in a div, and the mark is a box with a hidden word', () => {
  render(
    <ResultRows label="Units" layout="line">
      <ResultRow mark="wrong" label="Gap 1" rightAnswer={<p>Right: was</p>} />
    </ResultRows>,
  )

  const row = screen.getByRole('listitem')
  expect(screen.getByText('Right: was').parentElement?.tagName).toBe('DIV')
  expect(screen.getByText(en.studentLesson.result.wrong).className).toBe(
    styles.visuallyHidden,
  )
  const mark = row.firstElementChild!
  expect(mark.className).toBe(`${styles.mark} ${styles.wrongMark}`)
  expect(mark.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
})

test('[web-item-label-pictures/R7-S4] A row with media draws it as its own line between the label and the sent line', () => {
  render(
    <ResultRows label="Units" layout="stacked">
      <ResultRow
        mark="wrong"
        label="Picture 1"
        media={<img alt="thumb" src="/x.png" />}
        sent="Your label: cat"
        rightAnswer={<p>Right answer: dog</p>}
      />
    </ResultRows>,
  )

  const body = screen.getByRole('listitem').children[1]
  const lines = [...body.children].map((line) => line.textContent || 'IMG')
  expect(lines).toEqual([
    en.studentLesson.result.wrong,
    'Picture 1',
    'IMG',
    'Your label: cat',
    'Right answer: dog',
  ])
  const media = screen.getByAltText('thumb').parentElement!
  expect(media.className).toBe(styles.media)
  expect(media.parentElement).toBe(body)
})

test('[web-item-label-pictures/R7-S4] A row without media has the same DOM and classes as before, and the list has no containment', () => {
  const { container } = render(
    <ResultRows label="Units" layout="stacked">
      <ResultRow mark="wrong" label="apple" sent="Not paired" />
    </ResultRows>,
  )

  expect(container.innerHTML).toBe(
    '<ol class="' +
      styles.stacked +
      '" aria-label="Units"><li class="' +
      styles.row +
      '"><span class="' +
      styles.mark +
      ' ' +
      styles.wrongMark +
      '">' +
      container.querySelector('svg')!.outerHTML +
      '</span><div class="' +
      styles.body +
      '"><span class="' +
      styles.visuallyHidden +
      '">' +
      en.studentLesson.result.wrong +
      '</span><p class="' +
      styles.label +
      '">apple</p><p class="' +
      styles.sent +
      '">Not paired</p></div></li></ol>',
  )
  expect(container.querySelector(`.${styles.media}`)).toBeNull()
  const css = readFileSync(
    `${import.meta.dirname}/ResultRows.module.css`,
    'utf8',
  )
  expect(css).not.toMatch(
    /container-type|container-name|container:|@container|@media/,
  )
  expect(css).toMatch(
    /\.media \{[^}]*width: var\(--thumbnail-width\);[^}]*max-width: 100%;/,
  )
})
