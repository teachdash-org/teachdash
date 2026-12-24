import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Button } from './Button'
import { icons, type IconName } from './icons'

afterEach(cleanup)

test('[web-client/R27-S8] icon is rendered before the label, hidden from assistive tech, and the button is icon-led', () => {
  render(<Button icon="plus">Add teacher</Button>)
  const button = screen.getByRole('button', { name: 'Add teacher' })
  const svg = button.querySelector('svg')
  expect(svg).not.toBeNull()
  expect(svg?.getAttribute('aria-hidden')).toBe('true')
  expect(svg?.getAttribute('focusable')).toBe('false')
  expect(button.firstElementChild).toBe(svg)
  expect(button.className).toContain('withIcon')
})

test('[web-client/R27-S8] every icon of the shared set can lead a button, each with its own path', () => {
  const paths = new Set<string>()
  for (const name of Object.keys(icons) as IconName[]) {
    const { unmount } = render(<Button icon={name}>Label</Button>)
    const button = screen.getByRole('button', { name: 'Label' })
    const svg = button.querySelector('svg')
    expect(svg, name).not.toBeNull()
    expect(button.firstElementChild).toBe(svg)
    paths.add(svg!.innerHTML)
    unmount()
  }
  expect(paths.size).toBe(Object.keys(icons).length)
})

test('[web-client/R27-S8] button without icon renders no svg and no icon-led class', () => {
  render(<Button>Create teacher</Button>)
  const button = screen.getByRole('button', { name: 'Create teacher' })
  expect(button.querySelector('svg')).toBeNull()
  expect(button.className).not.toContain('withIcon')
})

test('[web-client/R27-S5] quiet, dangerText and muted each carry their own variant class and the label', () => {
  for (const variant of ['quiet', 'dangerText', 'muted'] as const) {
    const { unmount } = render(
      <Button variant={variant}>{variant} label</Button>,
    )
    const button = screen.getByRole('button', { name: `${variant} label` })
    expect(button.className).toContain(variant)
    for (const other of [
      'primary',
      'secondary',
      'danger',
      'quiet',
      'dangerText',
      'muted',
    ]) {
      if (other === variant) continue
      expect(button.className.split(' ')).not.toContain(other)
    }
    unmount()
  }
})

test('[web-client/R27-S9] fullWidth adds the full-width class, and none by default', () => {
  render(
    <>
      <Button fullWidth>Wide</Button>
      <Button>Narrow</Button>
    </>,
  )
  expect(screen.getByRole('button', { name: 'Wide' }).className).toContain(
    'fullWidth',
  )
  expect(
    screen.getByRole('button', { name: 'Narrow' }).className,
  ).not.toContain('fullWidth')
})

test('[web-client/R27-S5] ariaLabel and ariaPressed pass through to the button', () => {
  render(
    <Button variant="secondary" ariaLabel="Show password" ariaPressed={false}>
      Show
    </Button>,
  )
  const button = screen.getByRole('button', { name: 'Show password' })
  expect(button.getAttribute('aria-pressed')).toBe('false')
})

test('[web-client/R29-S1] idle, a button is found by its idle label, enabled and not busy', () => {
  render(<Button busyLabel="Saving…">Save</Button>)
  const button = screen.getByRole('button', { name: 'Save' })
  expect((button as HTMLButtonElement).disabled).toBe(false)
  expect(button.getAttribute('aria-busy')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Saving…' })).toBeNull()
  expect(button.textContent).toBe('Save')
  // the busy label is reserved as hidden generated text, so it is in neither
  const reserve = button.querySelector('[data-label]')
  expect(reserve?.getAttribute('data-label')).toBe('Saving…')
  expect(reserve?.getAttribute('aria-hidden')).toBe('true')
  expect(reserve?.className).toContain('reserve')
  expect(button.hasAttribute('style')).toBe(false)
  const css = readFileSync(`${import.meta.dirname}/Button.module.css`, 'utf8')
  expect(css).toMatch(/\.reserve\s*\{[^}]*grid-area:\s*1\s*\/\s*1/)
  expect(css).toMatch(/\.reserve\s*\{[^}]*visibility:\s*hidden/)
  expect(css).toMatch(/\.reserve::before\s*\{[^}]*content: attr\(data-label\)/)
})

test('[web-client/R29-S1] busy, it is found by its busy label, disabled and aria-busy, and the idle label is hidden from its name', () => {
  const onClick = vi.fn()
  render(
    <Button busy busyLabel="Saving…" onClick={onClick}>
      Save
    </Button>,
  )
  const button = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Saving…',
  })
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  const idle = [...button.querySelectorAll('span')].find(
    (span) => span.textContent === 'Save',
  )
  expect(idle?.getAttribute('aria-hidden')).toBe('true')
  expect(button.querySelector('svg')).toBeNull()
  expect(button.hasAttribute('style')).toBe(false)
  fireEvent.click(button)
  expect(onClick).not.toHaveBeenCalled()
})

test('[web-client/R29-S1] the same button element goes idle to busy and back, and a button without a busy label renders as before', () => {
  const ariaLabel = 'Save profile'
  const { rerender } = render(
    <Button busyLabel="Saving…" ariaLabel={ariaLabel}>
      Save
    </Button>,
  )
  const button = screen.getByRole('button', { name: ariaLabel })
  rerender(
    <Button busy busyLabel="Saving…" ariaLabel={ariaLabel}>
      Save
    </Button>,
  )
  expect(screen.getByRole('button', { name: 'Saving…' })).toBe(button)
  expect(button.textContent).toBe('SaveSaving…')
  rerender(
    <Button busyLabel="Saving…" ariaLabel={ariaLabel}>
      Save
    </Button>,
  )
  expect(screen.getByRole('button', { name: ariaLabel })).toBe(button)
  expect(button.textContent).toBe('Save')
  expect(button.getAttribute('aria-busy')).toBeNull()
  cleanup()
  render(<Button>Plain</Button>)
  expect(screen.getByRole('button', { name: 'Plain' }).children).toHaveLength(0)
})

test('[web-client/R29-S2] the CSS puts both labels in one grid cell, idle and busy, and hides the inactive one', () => {
  const css = readFileSync(`${import.meta.dirname}/Button.module.css`, 'utf8')
  expect(css).toMatch(/\.labels\s*\{[^}]*display:\s*grid/)
  expect(css).toMatch(/\.label,\s*\.inactive\s*\{[^}]*grid-area:\s*1\s*\/\s*1/)
  expect(css).toMatch(/\.inactive\s*\{[^}]*visibility:\s*hidden/)
})

test('[web-client/R29-S8] the shared label grid centres its labels', () => {
  const css = readFileSync(`${import.meta.dirname}/Button.module.css`, 'utf8')
  expect(css).toMatch(/^\.labels\s*\{[^}]*align-items:\s*center/m)
})

test('[web-client/R45-S4] the reserve option holds both labels in one cell, the other one hidden, and a plain button renders as before', () => {
  render(
    <Button reserveLabel="Hide" ariaLabel="Show password">
      Show
    </Button>,
  )
  const button = screen.getByRole('button', { name: 'Show password' })
  const reserve = button.querySelector('[data-label]')
  expect(reserve?.getAttribute('data-label')).toBe('Hide')
  expect(reserve?.getAttribute('aria-hidden')).toBe('true')
  expect(reserve?.className).toContain('reserve')
  expect(button.textContent).toBe('Show')
  expect(button.querySelector('span > span')?.textContent).toBe('Show')
  cleanup()
  render(<Button reserveLabel="Hide">Show</Button>)
  expect(screen.getByRole('button', { name: 'Show' })).toBeTruthy()
  cleanup()
  render(<Button>Show</Button>)
  expect(screen.getByRole('button', { name: 'Show' }).children).toHaveLength(0)
  const css = readFileSync(`${import.meta.dirname}/Button.module.css`, 'utf8')
  expect(css).toMatch(/\.reserve\s*\{[^}]*visibility: hidden;/)
  expect(css).toMatch(/\.reserve::before\s*\{[^}]*content: attr\(data-label\)/)
})

test('[web-client/R45-S4] with the option and a busy label the busy grid is the only one rendered', () => {
  render(
    <Button busy busyLabel="Saving…" reserveLabel="Hide">
      Save
    </Button>,
  )
  const button = screen.getByRole('button', { name: 'Saving…' })
  expect(button.querySelector('[data-label]')).toBeNull()
  expect(button.textContent).toBe('SaveSaving…')
})

test('[web-client/R45-S4] with the option and busy but no busy label the reserve grid stays and the button is disabled', () => {
  render(
    <Button busy reserveLabel="Hide" ariaLabel="Show password">
      Show
    </Button>,
  )
  const button = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Show password',
  })
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(button.querySelector('[data-label="Hide"]')).not.toBeNull()
})

test('[web-client/R45-S4] with the option and rowAction the rowAction branch wins', () => {
  render(
    <Button rowAction reserveLabel="Hide">
      Show
    </Button>,
  )
  const button = screen.getByRole('button', { name: 'Show' })
  expect(button.querySelector('[data-label="Hide"]')).toBeNull()
  expect(button.className).toContain('rowAction')
})

test('[web-course-students/R3-S6] with ariaDisabled the rowAction and reserveLabel labels are dimmed, and without it they are not', () => {
  const cases = [
    { rowAction: true },
    { reserveLabel: 'Close' },
    { rowAction: true, reserveLabel: 'Close' },
  ]
  for (const extra of cases) {
    const { unmount } = render(
      <Button variant="muted" ariaDisabled {...extra}>
        Open
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Open' })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect((button as HTMLButtonElement).disabled).toBe(false)
    const label = [...button.querySelectorAll('span')]
      .reverse()
      .find((span) => span.textContent === 'Open')
    expect(label?.className).toContain('dimmed')
    unmount()
    render(
      <Button variant="muted" {...extra}>
        Open
      </Button>,
    )
    const idle = screen.getByRole('button', { name: 'Open' })
    expect(idle.getAttribute('aria-disabled')).toBeNull()
    expect(idle.querySelector('.dimmed, [class*="dimmed"]')).toBeNull()
    cleanup()
  }
})

test('[web-item-voice-recording/R3-S6] A marked button carries aria-invalid and the id of its message; an unmarked one carries neither', () => {
  render(
    <>
      <Button ariaInvalid ariaDescribedBy="why">
        Marked
      </Button>
      <Button>Plain</Button>
    </>,
  )
  const marked = screen.getByRole('button', { name: 'Marked' })
  expect(marked.getAttribute('aria-invalid')).toBe('true')
  expect(marked.getAttribute('aria-describedby')).toBe('why')
  const plain = screen.getByRole('button', { name: 'Plain' })
  expect(plain.hasAttribute('aria-invalid')).toBe(false)
  expect(plain.hasAttribute('aria-describedby')).toBe(false)
})

test('ariaDescribedBy names the text that describes the button', () => {
  render(
    <>
      <Button disabled ariaDescribedBy="why">
        Remove
      </Button>
      <p id="why">The last one stays.</p>
      <Button>Save</Button>
    </>,
  )
  expect(
    screen
      .getByRole('button', { name: 'Remove' })
      .getAttribute('aria-describedby'),
  ).toBe('why')
  expect(
    screen
      .getByRole('button', { name: 'Save' })
      .hasAttribute('aria-describedby'),
  ).toBe(false)
})
