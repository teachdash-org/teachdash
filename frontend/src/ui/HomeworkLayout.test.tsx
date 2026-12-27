import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import type { ReactElement } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { HomeworkLayout } from './HomeworkLayout'

const original = Element.prototype.scrollIntoView

afterEach(() => {
  cleanup()
  Element.prototype.scrollIntoView = original
})

test('a field focused by key is scrolled into the clear, one focused by a press is not', () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll
  render(
    <HomeworkLayout head={null}>
      <input aria-label="Field" />
    </HomeworkLayout>,
  )
  const field = screen.getByRole('textbox')

  fireEvent.focus(field)
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })

  // a press gives focus before its click
  scroll.mockClear()
  fireEvent.pointerDown(field)
  fireEvent.focus(field)
  expect(scroll).not.toHaveBeenCalled()

  // and the next key ends a press that had no click
  fireEvent.keyDown(document.body, { key: 'Tab' })
  fireEvent.focus(field)
  expect(scroll).toHaveBeenCalledTimes(1)
})

test.each([
  ['the window', () => fireEvent.blur(window)],
  [
    'the tab',
    () => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      fireEvent(document, new Event('visibilitychange'))
      vi.restoreAllMocks()
    },
  ],
])(
  'a field that gets the focus back with %s is not scrolled to',
  (_, leave) => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(
      <HomeworkLayout head={null}>
        <input aria-label="Field" />
      </HomeworkLayout>,
    )
    const field = screen.getByRole('textbox')
    act(() => field.focus())
    scroll.mockClear()

    leave()
    fireEvent.focus(field)
    expect(scroll).not.toHaveBeenCalled()

    // only that return: the next focus reveals the field again
    fireEvent.focus(field)
    expect(scroll).toHaveBeenCalledTimes(1)
  },
)

function renderWithMockScroll(ui: ReactElement) {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll
  render(ui)
  return scroll
}

test.each([
  ['a button', 'Button'],
  ['a link', 'Link'],
  ['a summary', 'Summary'],
  ['a button of the panel', 'Panel button'],
  ['an audio player', 'Audio'],
  ['a video', 'Video'],
  ['a frame', 'Frame'],
  ['an element with tabindex 0', 'Focusable'],
])('%s focused by key is scrolled into the clear', (_, text) => {
  const scroll = renderWithMockScroll(
    <HomeworkLayout
      head={null}
      panel={<button type="button">Panel button</button>}
    >
      <button type="button">Button</button>
      <a href="#target">Link</a>
      <details>
        <summary>Summary</summary>
      </details>
      <audio controls title="Audio">
        <track kind="captions" />
      </audio>
      <video title="Video">
        <track kind="captions" />
      </video>
      <iframe title="Frame" />
      <div role="button" tabIndex={0}>
        Focusable
      </div>
    </HomeworkLayout>,
  )

  fireEvent.focus(screen.queryByTitle(text) ?? screen.getByText(text))
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })
})

test('a field of the panel focused by a press is not scrolled to', () => {
  const scroll = renderWithMockScroll(
    <HomeworkLayout head={null} panel={<input aria-label="Field" />}>
      {null}
    </HomeworkLayout>,
  )
  const field = screen.getByRole('textbox')

  fireEvent.pointerDown(field)
  fireEvent.focus(field)
  expect(scroll).not.toHaveBeenCalled()
})

test.each([
  ['inside the page', () => screen.getByRole('button')],
  ['outside the page', () => document.body],
])(
  'after a press %s a button focused by script is not scrolled to',
  (_, pressed) => {
    const scroll = renderWithMockScroll(
      <HomeworkLayout head={null}>
        <button type="button">Button</button>
      </HomeworkLayout>,
    )
    const button = screen.getByRole('button')

    fireEvent.pointerDown(pressed())
    fireEvent.click(pressed())
    act(() => button.focus())
    expect(scroll).not.toHaveBeenCalled()

    fireEvent.keyDown(document.body, { key: 'Enter' })
    act(() => button.blur())
    act(() => button.focus())
    expect(scroll).toHaveBeenCalledTimes(1)
  },
)

test('an element with tabindex -1 is not scrolled to', () => {
  const scroll = renderWithMockScroll(
    <HomeworkLayout head={null}>
      <p tabIndex={-1}>Status</p>
    </HomeworkLayout>,
  )

  fireEvent.focus(screen.getByText('Status'))
  expect(scroll).not.toHaveBeenCalled()
})

test.each(['sticky', 'fixed'])(
  'a button inside a %s box is not scrolled to',
  (position) => {
    const scroll = renderWithMockScroll(
      <HomeworkLayout head={null}>
        <div>
          <button type="button">Button</button>
        </div>
      </HomeworkLayout>,
    )
    const button = screen.getByRole('button')
    button.parentElement!.style.position = position

    fireEvent.focus(button)
    expect(scroll).not.toHaveBeenCalled()
  },
)

// A module's CSS on one line, without comments: jsdom computes no layout, so the rule text is
// all that can be checked here; the positions are the e2e cases of web-client R52.
const css = (name: string) =>
  readFileSync(`${import.meta.dirname}/${name}.module.css`, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')

// What stands between the braces of each block that `opening` starts.
function blocks(text: string, opening: string) {
  return text
    .split(`${opening} {`)
    .slice(1)
    .map((rest) => {
      let depth = 1
      let end = 0
      while (depth > 0 && end < rest.length) {
        if (rest[end] === '{') depth++
        if (rest[end] === '}') depth--
        end++
      }
      return rest.slice(0, end - 1)
    })
}

test('with the panel beside the text and a window below 64rem, the head has the gutter of the text and is no wider than it', () => {
  const [beside] = blocks(
    css('HomeworkLayout'),
    '@container main (min-width: 59rem)',
  )
  const narrow = blocks(beside, '@media (max-width: 63.999rem)')
  const rule = '.head, .noPanel > .head'

  const [declarations] = narrow.flatMap((block) => blocks(block, rule))
  expect(declarations?.trim()).toBe(
    'margin-inline-end: 0; padding-inline: var(--space-page);',
  )
  // after the no-panel rule, which has the same weight
  expect(beside.indexOf(`${rule} {`)).toBeGreaterThan(
    beside.indexOf('.noPanel > .head, .noPanel > .text {'),
  )
  expect(css('LiveHead')).toContain(
    '.head { max-inline-size: var(--reading-width); }',
  )
})
