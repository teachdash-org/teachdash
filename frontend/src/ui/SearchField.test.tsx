import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import fieldStyles from './Field.module.css'
import { SearchField } from './SearchField'

afterEach(cleanup)

function Harness({ onSubmit = () => undefined }: { onSubmit?: () => void }) {
  const [value, setValue] = useState('')
  return (
    <SearchField
      label={en.adminTeachers.search.label}
      value={value}
      onChange={setValue}
      onSubmit={onSubmit}
    />
  )
}

test('[web-admin-teachers/R6-S1] The search field is labelled and has an icon', () => {
  render(<Harness />)
  const landmark = screen.getByRole('search')
  const field = screen.getByRole<HTMLInputElement>('searchbox', {
    name: 'Search teachers by name or email',
  })
  expect(landmark.contains(field)).toBe(true)
  expect(field.type).toBe('search')
  expect(field.maxLength).toBe(200)
  expect(field.hasAttribute('placeholder')).toBe(false)
  // the label is a visible <label> for the field, not an aria-label
  const label = landmark.querySelector('label')!
  expect(label.textContent).toBe('Search teachers by name or email')
  expect(label.htmlFor).toBe(field.id)
  expect(field.hasAttribute('aria-label')).toBe(false)
  // the icon sits inside the field's box and is decorative
  const icon = field.nextElementSibling!
  expect(icon.getAttribute('aria-hidden')).toBe('true')
  expect(icon.querySelector('svg')).not.toBeNull()
  // the text starts past the icon: the field has the class whose rule is: group padding + icon + inline gap
  expect(field.classList.contains(fieldStyles.selectWithIcon)).toBe(true)
  const css = readFileSync(`${import.meta.dirname}/Field.module.css`, 'utf8')
  const rule = /\.selectWithIcon\s*\{([^}]*)\}/
    .exec(css)![1]
    .replace(/\s+/g, ' ')
  expect(rule).toContain(
    'padding-inline-start: calc( var(--space-group) + var(--icon-size) + var(--space-inline) )',
  )
})

test('Enter submits without a reload; typing reports the text', () => {
  const onSubmit = vi.fn()
  render(<Harness onSubmit={onSubmit} />)
  const field = screen.getByRole<HTMLInputElement>('searchbox')
  fireEvent.change(field, { target: { value: 'ann' } })
  expect(field.value).toBe('ann')
  const submit = new Event('submit', { bubbles: true, cancelable: true })
  field.form!.dispatchEvent(submit)
  expect(submit.defaultPrevented).toBe(true)
  expect(onSubmit).toHaveBeenCalledTimes(1)
})
