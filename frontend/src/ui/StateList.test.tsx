import { cleanup, render, screen, within } from '@testing-library/react'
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

test('A detail stands as a block of its own in its row, and only where one is given', () => {
  render(
    <StateList
      label="Students"
      items={[
        { ...items[0], detail: 'Answered: 1 of 2' },
        { key: '2', name: 'Борис', state: 'Connected' },
      ]}
    />,
  )
  const [first, without] = screen.getAllByRole('listitem')

  const detail = within(first).getByText('Answered: 1 of 2')
  expect(detail.classList).toContain(styles.detail)
  expect(first.classList).toContain(styles.detailed)
  expect(without.classList).not.toContain(styles.detailed)
  expect(without.children).toHaveLength(2)
})
