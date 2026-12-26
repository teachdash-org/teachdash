import { cleanup, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useRef } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { setWide } from '../test-viewport'
import { HomeworkBar } from '../ui/HomeworkBar'
import { useReservedBottomBar } from '../ui/useReservedBottomBar'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const squash = (text: string) =>
  text.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')
const css = (name: string) =>
  squash(
    readFileSync(
      join(import.meta.dirname, '..', 'ui', `${name}.module.css`),
      'utf8',
    ),
  )

function OtherBar() {
  const bar = useRef<HTMLDivElement>(null)
  useReservedBottomBar(bar)
  return <div ref={bar} data-other="" />
}

test('[web-live-lesson/R4-S20] The bars stack, and what is reserved is their sum', () => {
  // given a homework bar 80px high and a second bar 60px high
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.hasAttribute('data-other') ? 60 : 80
    },
  )
  const reserved = () => document.documentElement.style.scrollPaddingBottom
  const bars = (second: boolean) => (
    <>
      <HomeworkBar send="Send to Anna" onSend={() => {}} />
      {second ? <OtherBar /> : null}
    </>
  )

  for (const wide of [false, true]) {
    setWide(wide)
    const tabBar = (height: string) =>
      wide ? height : `calc(${height} + var(--tabbar-occupied-height))`
    const view = render(bars(false))

    // when the second bar appears, then both are reserved
    view.rerender(bars(true))
    expect(reserved()).toBe(tabBar('140px'))

    // when it goes, then only the homework bar is, and nothing after that one goes
    view.rerender(bars(false))
    expect(reserved()).toBe(tabBar('80px'))
    view.unmount()
    expect(reserved()).toBe('')
  }

  // and the homework bar and both rules of its panel stand above the live bar
  const bar = css('HomeworkBar')
  expect(bar).toContain('inset-block-end: var(--live-bar-height);')
  expect(bar).toContain(
    'inset-block-end: calc(var(--tabbar-occupied-height) + var(--live-bar-height));',
  )
  const panel = css('HomeworkLayout')
  expect(panel).toContain(
    'max-block-size: calc(100dvh - var(--live-bar-height));',
  )
  expect(panel).toContain(
    'max-block-size: calc(100dvh - var(--tabbar-occupied-height) - var(--live-bar-height));',
  )
})
