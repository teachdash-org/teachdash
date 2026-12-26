import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, expect, test } from 'vitest'
import styles from './RowMessage.module.css'
import { RowMessage } from './RowMessage'

afterEach(cleanup)

test('A row message is capped at the width of the link box', () => {
  render(
    <RowMessage>
      <p role="alert">Refused</p>
    </RowMessage>,
  )
  const alert = screen.getByRole('alert')
  expect(alert.parentElement!.classList.contains(styles.message)).toBe(true)
  const css = readFileSync(
    `${import.meta.dirname}/RowMessage.module.css`,
    'utf8',
  )
  expect(/\.message\s*\{([^}]*)\}/.exec(css)![1]).toContain(
    'max-inline-size: var(--content-width);',
  )
})
