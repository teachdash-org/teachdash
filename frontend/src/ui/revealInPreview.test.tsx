import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { revealInPreview } from './revealInPreview'

// A pane of 800 with a padding of 20, scrolled to `scrollTop`; its form column and preview
// share the grid row that starts at `row` and ends at `row + 1500`; the preview is 900 tall
// and stuck or released as `top` says. `at` is the control's offset inside the preview.
function setup({
  top,
  at,
  row = -700,
  position = 'sticky',
  height = 20,
}: {
  top: number
  at: number
  row?: number
  position?: 'sticky' | 'static'
  height?: number
}) {
  vi.stubGlobal('innerHeight', 800)
  render(
    <section data-testid="pane">
      <div data-testid="grid">
        <div data-testid="form" />
        <div data-testid="preview" {...revealInPreview}>
          <input data-testid="control" />
        </div>
      </div>
    </section>,
  )
  screen.getByTestId('pane').style.paddingTop = '20px'
  screen.getByTestId('preview').style.position = position
  const box = (id: string, y: number, height: number) => {
    vi.spyOn(screen.getByTestId(id), 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, y, 100, height),
    )
  }
  box('pane', 0, 800)
  box('grid', row, 1500)
  box('form', row, 1500)
  box('preview', top, 900)
  box('control', top + at, height)
  const pane = screen.getByTestId('pane')
  Object.defineProperty(pane, 'clientHeight', { value: 800 })
  pane.scrollTop = 700
  const control = screen.getByTestId('control')
  return { pane, control, focus: () => act(() => control.focus()) }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('[web-item-true-false/R4-S5] A keyboard focus in a tall sticky preview', () => {
  it('releases the preview until a control below the pane is in view', () => {
    // the control ends at 870; it must end at 780, so the preview's top goes to -70, and
    // the grid's bottom (800) less the height (900) is -100 after the scroll of -30
    const { pane, focus } = setup({ top: 20, at: 830 })
    focus()
    expect(pane.scrollTop).toBe(700 + (800 - 900 - -70))
  })

  it('brings the preview back down for a control above the pane (Shift+Tab)', () => {
    // released at -300, the control at -270 must stand at 20, so the preview's top at -10
    const { pane, focus } = setup({ top: -300, at: 30, row: -1100 })
    focus()
    expect(pane.scrollTop).toBe(700 + (400 - 900 - -10))
  })

  it('scrolls back to the natural place for a control at the top of the preview', () => {
    // the control at 0 of the preview needs its top at 20: the row's top goes to 20
    const { pane, focus } = setup({ top: -100, at: 0 })
    focus()
    expect(pane.scrollTop).toBe(700 - 700 - 20)
  })

  it('keeps the top of a control too tall for the pane in view', () => {
    // the control of 800 from 50 ends at 850; its top, not its bottom, decides: the preview's
    // top goes to -10, where the control starts at 20
    const { pane, focus } = setup({ top: 20, at: 30, height: 800 })
    focus()
    expect(pane.scrollTop).toBe(700 + (800 - 900 - -10))
  })

  it('does not scroll when the control is in view', () => {
    const { pane, focus } = setup({ top: 20, at: 100 })
    focus()
    expect(pane.scrollTop).toBe(700)
  })

  it('does not scroll where the preview is not sticky (one column, phones)', () => {
    const { pane, focus } = setup({ top: 20, at: 830, position: 'static' })
    focus()
    expect(pane.scrollTop).toBe(700)
  })

  it('does not scroll on a pointer press, nor on the click that ends it, and does after', () => {
    vi.useFakeTimers()
    const { pane, control, focus } = setup({ top: 20, at: 830 })
    fireEvent.pointerDown(control)
    focus()
    expect(pane.scrollTop).toBe(700)

    // a label focuses its control after `pointerup`, in the same task
    act(() => control.blur())
    fireEvent.pointerUp(control)
    focus()
    expect(pane.scrollTop).toBe(700)

    act(() => control.blur())
    act(() => vi.runAllTimers())
    focus()
    expect(pane.scrollTop).not.toBe(700)
  })

  it.each([
    [
      'a cancelled pointer (a touch scroll)',
      (control: HTMLElement) => {
        fireEvent.pointerCancel(control)
        act(() => vi.runAllTimers())
      },
    ],
    [
      'a key, when the end of the press never came (a context menu)',
      (control: HTMLElement) => {
        fireEvent.keyDown(control, { key: 'Tab' })
      },
    ],
  ])('scrolls again after %s', (_name, end) => {
    vi.useFakeTimers()
    const { pane, control, focus } = setup({ top: 20, at: 830 })
    fireEvent.pointerDown(control)
    end(control)
    focus()
    expect(pane.scrollTop).not.toBe(700)
  })

  it('does not scroll when the window gives the focus back', () => {
    const { pane, control, focus } = setup({ top: 20, at: 830 })
    focus()
    pane.scrollTop = 700
    // a blur of the window leaves the control the active element
    fireEvent.focusOut(control)
    fireEvent.focusIn(control)
    expect(pane.scrollTop).toBe(700)
  })
})
