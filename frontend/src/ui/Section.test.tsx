import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { Section } from './Section'
import styles from './Section.module.css'

afterEach(cleanup)

const sectionOf = (name: string) =>
  screen.getByRole('heading', { name }).parentElement as HTMLElement

test('A section heading is an h2 unless another level is given', () => {
  render(<Section title="Plain" />)

  expect(screen.getByRole('heading', { name: 'Plain' }).tagName).toBe('H2')
  expect(sectionOf('Plain').className).toBe(styles.section)
})

test('A section takes the heading level given, with a class of that level', () => {
  render(
    <>
      <Section level={3} title="Part" />
      <Section level={4} title="Entry" />
    </>,
  )

  expect(screen.getByRole('heading', { name: 'Part' }).tagName).toBe('H3')
  expect(screen.getByRole('heading', { name: 'Entry' }).tagName).toBe('H4')
  expect(styles.level3).toBeTruthy()
  expect(styles.level4).toBeTruthy()
  expect(sectionOf('Part').classList).toContain(styles.level3)
  expect(sectionOf('Entry').classList).toContain(styles.level4)
})
