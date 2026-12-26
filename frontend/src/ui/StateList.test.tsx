import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { StateList } from './StateList'
import styles from './StateList.module.css'

afterEach(cleanup)

const items = [{ key: '1', name: 'Анна', state: 'Connected' }]

test('A state list is a tab stop with its own scroll box', () => {
  render(<StateList label="Students" items={items} />)
  const list = screen.getByRole('list', { name: 'Students' })

  expect(list.getAttribute('tabindex')).toBe('0')
  expect(styles.unbounded).toBeTruthy()
  expect(list.classList).not.toContain(styles.unbounded)
})

test('A state list without its own scroll is no tab stop and is not bounded', () => {
  render(<StateList label="Students" items={items} ownScroll={false} />)
  const list = screen.getByRole('list', { name: 'Students' })

  expect(list.hasAttribute('tabindex')).toBe(false)
  expect(list.classList).toContain(styles.list)
  expect(list.classList).toContain(styles.unbounded)
})
