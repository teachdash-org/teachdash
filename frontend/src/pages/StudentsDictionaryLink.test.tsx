import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'

// The "Dictionary" link of a row on the Students page (web-teacher-students R7).

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
  })

const student = (id: string, name: string) => ({
  id,
  name,
  email: `s${id}@example.com`,
  timeZone: 'Europe/Berlin',
  active: true,
  nativeLanguage: 'en',
})

const names = ['Anna Smith', 'Boris Ivanov']

// Two students; a reset-link request is never answered.
function open() {
  fetchMock.mockImplementation((url: string) => {
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') {
      return Promise.resolve(
        json({
          id: '1',
          name: 'Tina Teacher',
          email: 'tina@example.com',
          role: 'TEACHER',
          timeZone: 'UTC',
        }),
      )
    }
    if (path === 'teacher/students') {
      return Promise.resolve(
        json({
          items: [student('10', names[0]), student('11', names[1])],
          total: 2,
        }),
      )
    }
    if (path === 'teacher/homework/waiting') {
      return Promise.resolve(json({ total: 0, students: [] }))
    }
    return new Promise<Response>(() => {})
  })
  render(
    <MemoryRouter initialEntries={['/teacher/students']}>
      <App />
    </MemoryRouter>,
  )
}

const row = (name: string) =>
  within(screen.getByText(name, { exact: true }).closest('tr')!)

const fill = (copy: string, name: string) => copy.replace('{{name}}', name)

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-teacher-students/R7-S1] The link names the student (%s)',
  async (code, copy) => {
    // given
    await setUiLanguage(code)

    // when
    open()
    await screen.findByText(names[0])

    // then
    expect(copy.students.dictionary.label).toBe(
      code === 'en' ? 'Dictionary' : 'Словарь',
    )
    for (const [index, name] of names.entries()) {
      const link = row(name).getByRole('link', {
        name: `${code === 'en' ? 'Dictionary' : 'Словарь'}: ${name}`,
      })
      const reset = row(name).getByRole('button', {
        name: fill(copy.students.resetLink.aria, name),
      })
      // first among the row's actions, before "Password reset link"
      expect(link.parentElement!.firstElementChild).toBe(link)
      expect(link.nextElementSibling).toBe(reset)
      expect(link.textContent).toBe(copy.students.dictionary.label)
      expect(link.getAttribute('href')).toBe(
        `/teacher/students/1${index}/vocabulary`,
      )
      const icon = link.querySelector('svg')!
      expect(icon.getAttribute('aria-hidden')).toBe('true')
      expect(icon.querySelector('path')!.getAttribute('d')).toMatch(
        /^M10 6v10M10 6C8\.5 4\.8/,
      )
      // the look of the other row actions: their classes and their label wrapping
      for (const className of reset.classList) {
        expect(link.classList.contains(className), className).toBe(true)
      }
      const label = link.querySelector('svg + span > span')!
      const resetLabel = reset.querySelector('svg + span > span')!
      expect(label.textContent).toBe(copy.students.dictionary.label)
      expect(label.className).toBe(resetLabel.className)
      expect(label.parentElement!.className).toBe(
        resetLabel.parentElement!.className,
      )
    }
  },
)

test("[web-teacher-students/R7-S4] It stays enabled while a row's link request runs", async () => {
  // given Anna's request is held
  open()
  await screen.findByText(names[0])
  row(names[0])
    .getByRole('button', {
      name: fill(en.students.resetLink.aria, names[0]),
    })
    .click()

  // when
  await screen.findByRole('button', { name: en.students.resetLink.busy })

  // then every button of the rows is disabled and every link stays usable
  for (const [index, name] of names.entries()) {
    const buttons = row(name).getAllByRole<HTMLButtonElement>('button')
    expect(buttons).toHaveLength(2)
    for (const button of buttons) expect(button.disabled).toBe(true)
    const link = row(name).getByRole('link', {
      name: fill(en.students.dictionary.aria, name),
    })
    expect(link.getAttribute('href')).toBe(
      `/teacher/students/1${index}/vocabulary`,
    )
    expect(link.hasAttribute('aria-disabled')).toBe(false)
    expect(link.tabIndex).toBe(0)
    link.focus()
    expect(document.activeElement).toBe(link)
  }
})
