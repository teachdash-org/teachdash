import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { useLayoutEffect } from 'react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { setWide } from '../test-viewport'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  ITEM_TYPES,
} from '../items/registry'
import { catalogueRowOf } from '../items/catalogue'
import { ItemPicker, useItemPicker } from './ItemPicker'

// Two parts, each with "Add item" and its picker, a row outside them and a control after the
// pickers, like the lesson page. `api` hands the hook's seams (busy, fail, finish) to a test.
let api: ReturnType<typeof useItemPicker>
const picked = vi.fn<(type: string, partId: string) => void>()

function Harness() {
  const pickers = useItemPicker()
  useLayoutEffect(() => {
    api = pickers
  })
  return (
    <div>
      <button type="button">Row</button>
      {['p1', 'p2'].map((partId) => (
        <section key={partId} aria-label={partId}>
          <ItemPicker
            {...pickers.propsFor(partId)}
            onPick={(type) => picked(type, partId)}
          />
        </section>
      ))}
      <button type="button">Next</button>
    </div>
  )
}

// jsdom lays nothing out: the rectangles are the ones a test says. The panel is 320 x 65,
// the button of the first part is `anchor`, any other element has no size.
const anchor = { left: 100, top: 200, right: 220, bottom: 240 }
let box = { ...anchor }
const PANEL = { width: 320, height: 65 }

beforeEach(async () => {
  await i18next.changeLanguage('en')
  picked.mockReset()
  box = { ...anchor }
  // jsdom has no scrollIntoView
  Element.prototype.scrollIntoView = vi.fn()
  const root = document.documentElement
  root.style.setProperty('--space-inline', '0.5rem')
  root.style.setProperty('--space-adjacent', '0.25rem')
  Object.defineProperty(root, 'clientWidth', {
    configurable: true,
    value: 1280,
  })
  Object.defineProperty(root, 'clientHeight', {
    configurable: true,
    value: 800,
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const isPanel = this.getAttribute('data-floating') !== null
      const trigger =
        this.tagName === 'BUTTON' && this.textContent === en.items.add
      const first =
        trigger && this.closest('section')?.getAttribute('aria-label') === 'p1'
      const rect = isPanel
        ? {
            left: 0,
            top: 0,
            right: PANEL.width,
            bottom: PANEL.height,
            width: PANEL.width,
            height: PANEL.height,
          }
        : first
          ? {
              ...box,
              width: box.right - box.left,
              height: box.bottom - box.top,
            }
          : trigger
            ? {
                left: 100,
                top: 300,
                right: 220,
                bottom: 340,
                width: 120,
                height: 40,
              }
            : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
      return { ...rect, x: rect.left, y: rect.top, toJSON: () => rect }
    },
  )
})

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  document.documentElement.removeAttribute('style')
  await i18next.changeLanguage('en')
})

const add = (part: string) =>
  within(screen.getByRole('region', { name: part })).getByRole('button', {
    name: en.items.add,
  })
const panel = () => screen.queryByRole('list', { name: en.items.picker.label })
// The first entry, "Theory" (the picker has two); busy, its name reads "Adding…".
const entries = () => within(panel()!).getAllByRole('button')
const entry = () => entries()[0]

function open(part = 'p1') {
  fireEvent.click(add(part))
}

function scrollBy(dy: number) {
  box = { ...box, top: box.top - dy, bottom: box.bottom - dy }
  act(() => {
    window.dispatchEvent(new Event('scroll'))
  })
}

test('[web-content-items/R2-S1] The closed picker is the quiet "Add item" with aria-expanded false and the panel it names, and no panel is rendered', () => {
  render(<Harness />)
  const button = add('p1')
  expect(button.getAttribute('aria-expanded')).toBe('false')
  expect(button.getAttribute('aria-controls')).toBeTruthy()
  expect(button.querySelector('svg')).not.toBeNull()
  expect(panel()).toBeNull()
  expect(
    document.getElementById(button.getAttribute('aria-controls')!),
  ).toBeNull()
})

test('[web-content-items/R2-S2] From 64rem the popover opens one space-adjacent right of the button, top aligned, with seventeen entries, Theory having focus', () => {
  setWide(true)
  render(<Harness />)
  open()
  const button = add('p1')
  expect(button.getAttribute('aria-expanded')).toBe('true')
  const list = panel()!
  const floating = list.parentElement!
  expect(floating.id).toBe(button.getAttribute('aria-controls'))
  expect(floating.hasAttribute('data-floating')).toBe(true)
  expect(floating.style.left).toBe('224px')
  expect(floating.style.top).toBe('200px')
  expect(floating.dataset.side).toBe('below')
  const buttons = within(list).getAllByRole('button')
  expect(buttons).toHaveLength(19)
  expect(buttons[0].textContent).toContain(en.items.types.theory.full)
  expect(buttons[0].textContent).toContain(en.items.types.theory.description)
  expect(buttons[0].querySelector('svg')).not.toBeNull()
  expect(buttons[1].textContent).toContain(en.items.types.image.full)
  expect(buttons[1].textContent).toContain(en.items.types.image.description)
  expect(buttons[1].querySelector('svg')).not.toBeNull()
  expect(buttons[2].textContent).toContain(en.items.types.audio.full)
  expect(buttons[2].textContent).toContain(en.items.types.audio.description)
  expect(buttons[2].querySelector('svg')).not.toBeNull()
  expect(buttons[3].textContent).toContain(en.items.types.video.full)
  expect(buttons[3].textContent).toContain(en.items.types.video.description)
  expect(buttons[3].querySelector('svg')).not.toBeNull()
  expect(buttons[4].textContent).toContain(en.items.types.link.full)
  expect(buttons[4].textContent).toContain(en.items.types.link.description)
  expect(buttons[4].querySelector('svg')).not.toBeNull()
  expect(buttons[5].textContent).toContain(en.items.types.embed.full)
  expect(buttons[5].textContent).toContain(en.items.types.embed.description)
  expect(buttons[5].querySelector('svg')).not.toBeNull()
  expect(buttons[6].textContent).toContain(en.items.types.gapFill.full)
  expect(buttons[6].textContent).toContain(en.items.types.gapFill.description)
  expect(buttons[6].querySelector('svg')).not.toBeNull()
  expect(buttons[7].textContent).toContain(en.items.types.dropdown.full)
  expect(buttons[7].textContent).toContain(en.items.types.dropdown.description)
  expect(buttons[7].querySelector('svg')).not.toBeNull()
  expect(buttons[8].textContent).toContain(en.items.types.gapFillWordBox.full)
  expect(buttons[8].textContent).toContain(
    en.items.types.gapFillWordBox.description,
  )
  expect(buttons[8].querySelector('svg')).not.toBeNull()
  expect(buttons[9].textContent).toContain(en.items.types.test.full)
  expect(buttons[9].textContent).toContain(en.items.types.test.description)
  expect(buttons[9].querySelector('svg')).not.toBeNull()
  expect(buttons[10].textContent).toContain(en.items.types.trueFalse.full)
  expect(buttons[10].textContent).toContain(
    en.items.types.trueFalse.description,
  )
  expect(buttons[10].querySelector('svg')).not.toBeNull()
  expect(buttons[11].textContent).toContain(en.items.types.numeric.full)
  expect(buttons[11].textContent).toContain(en.items.types.numeric.description)
  expect(buttons[11].querySelector('svg')).not.toBeNull()
  expect(buttons[12].textContent).toContain(en.items.types.freeText.full)
  expect(buttons[12].textContent).toContain(en.items.types.freeText.description)
  expect(buttons[12].querySelector('svg')).not.toBeNull()
  expect(buttons[13].textContent).toContain(en.items.types.matching.full)
  expect(buttons[13].textContent).toContain(en.items.types.matching.description)
  expect(buttons[13].querySelector('svg')).not.toBeNull()
  expect(buttons[14].textContent).toContain(en.items.types.reorder.full)
  expect(buttons[14].textContent).toContain(en.items.types.reorder.description)
  expect(buttons[14].querySelector('svg')).not.toBeNull()
  expect(buttons[15].textContent).toContain(en.items.types.sort.full)
  expect(buttons[15].textContent).toContain(en.items.types.sort.description)
  expect(buttons[15].querySelector('svg')).not.toBeNull()
  expect(buttons[16].textContent).toContain(en.items.types.labelPictures.full)
  expect(buttons[16].textContent).toContain(
    en.items.types.labelPictures.description,
  )
  expect(buttons[16].querySelector('svg')).not.toBeNull()
  expect(buttons[17].textContent).toContain(en.items.types.voiceRecording.full)
  expect(buttons[17].textContent).toContain(
    en.items.types.voiceRecording.description,
  )
  expect(buttons[17].querySelector('svg')).not.toBeNull()
  expect(document.activeElement).toBe(buttons[0])
  // the entries sit under their group labels, each in a nested list named by its label
  const nested = within(list).getAllByRole('list')
  expect(nested.map((group) => group.getAttribute('aria-label'))).toEqual([
    null,
    null,
    null,
    null,
    null,
  ])
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.material })
      .contains(buttons[0]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.material })
      .contains(buttons[1]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.material })
      .contains(buttons[2]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.material })
      .contains(buttons[3]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.material })
      .contains(buttons[4]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.material })
      .contains(buttons[5]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.gaps })
      .contains(buttons[6]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.gaps })
      .contains(buttons[8]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.questions })
      .contains(buttons[9]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.questions })
      .contains(buttons[10]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.questions })
      .contains(buttons[11]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.questions })
      .contains(buttons[12]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.orderMatch })
      .contains(buttons[13]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.orderMatch })
      .contains(buttons[14]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.orderMatch })
      .contains(buttons[15]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.orderMatch })
      .contains(buttons[16]),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: en.items.groups.recorded })
      .contains(buttons[17]),
  ).toBe(true)
})

test('[web-content-items/R2-S3] The popover flips up when there is no room below: its bottom edge is level with the button and it is inside the viewport', () => {
  setWide(true)
  box = { left: 100, top: 740, right: 220, bottom: 780 }
  render(<Harness />)
  open()
  const floating = panel()!.parentElement!
  expect(floating.dataset.side).toBe('above')
  expect(floating.style.left).toBe('224px')
  const top = parseFloat(floating.style.top)
  expect(top + PANEL.height).toBe(780)
  expect(top).toBeGreaterThanOrEqual(8)
})

test('[web-content-items/R2-S6] The idle popover closes when "Add item" scrolls out, focus on "Add item"', () => {
  setWide(true)
  render(<Harness />)
  open()
  scrollBy(500)
  expect(panel()).toBeNull()
  expect(add('p1').getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(add('p1'))
})

test('[web-content-items/R2-S7] Below 64rem the picker is an inline panel right after the button, not floating, with focus on its entry', () => {
  render(<Harness />)
  open()
  const floating = panel()!.parentElement!
  expect(floating.hasAttribute('data-floating')).toBe(false)
  expect(floating.style.left).toBe('')
  expect(floating.style.top).toBe('')
  // the panel follows the button in the DOM, in the same block
  expect(add('p1').nextElementSibling).toBe(floating)
  expect(document.activeElement).toBe(entry())
})

test.each([true, false])(
  '[web-content-items/R2-S8] Escape closes the picker and returns focus to "Add item" (wide: %s)',
  (wide) => {
    setWide(wide)
    render(<Harness />)
    open()
    fireEvent.keyDown(entry(), { key: 'Escape' })
    expect(panel()).toBeNull()
    expect(add('p1').getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(add('p1'))
  },
)

test('[web-content-items/R2-S9] Tab out of the picker closes it and focus goes on to the next control; Shift+Tab ends on "Add item"', () => {
  render(<Harness />)
  open()
  // what the key does natively: it moves focus, and the panel sees it leave
  act(() => screen.getByRole('button', { name: 'Next' }).focus())
  expect(panel()).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Next' }),
  )
  open()
  act(() => add('p1').focus())
  expect(panel()).toBeNull()
  expect(add('p1').getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(add('p1'))
})

test('[web-content-items/R2-S13] A pointer press on an entry is no Tab out: where the press moves focus to the page (Safari), the panel stays open until the click picks', () => {
  render(<Harness />)
  open()
  // a press inside the panel: the browser takes focus from the entry before the click
  fireEvent.pointerDown(entry())
  act(() => screen.getByRole('button', { name: 'Next' }).focus())
  expect(panel()).not.toBeNull()
  fireEvent.pointerUp(entry())
  fireEvent.click(entry())
  expect(picked).toHaveBeenCalledTimes(1)
  expect(picked).toHaveBeenCalledWith('theory', 'p1')
})

test('[web-content-items/R2-S10] A press outside the picker closes it, sends nothing and is not consumed', () => {
  setWide(true)
  render(<Harness />)
  for (const target of [
    screen.getByRole('button', { name: 'Row' }),
    document.body,
  ]) {
    open()
    const seen = vi.fn()
    target.addEventListener('pointerdown', seen, { once: true })
    const press = new Event('pointerdown', { bubbles: true, cancelable: true })
    act(() => {
      target.dispatchEvent(press)
    })
    expect(panel()).toBeNull()
    expect(add('p1').getAttribute('aria-expanded')).toBe('false')
    expect(press.defaultPrevented).toBe(false)
    expect(seen).toHaveBeenCalledTimes(1)
  }
  expect(picked).not.toHaveBeenCalled()
})

test('[web-content-items/R2-S10] Below 64rem the inline panel stays through the pointerdown and closes on the click, which is not consumed', () => {
  setWide(false)
  render(<Harness />)
  for (const target of [
    screen.getByRole('button', { name: 'Row' }),
    document.body,
  ]) {
    open()
    fireEvent.pointerDown(target)
    // the tapped control takes focus from the entry: the panel is not closed by that
    fireEvent.blur(entry(), { relatedTarget: target })
    expect(panel()).not.toBeNull()
    const seen = vi.fn()
    target.addEventListener('click', seen, { once: true })
    const click = new Event('click', { bubbles: true, cancelable: true })
    act(() => {
      target.dispatchEvent(click)
    })
    expect(panel()).toBeNull()
    expect(add('p1').getAttribute('aria-expanded')).toBe('false')
    expect(click.defaultPrevented).toBe(false)
    expect(seen).toHaveBeenCalledTimes(1)
  }
  expect(picked).not.toHaveBeenCalled()
})

test('[web-content-items/R2-S11] Pressing "Add item" again closes the picker and focus stays on it', () => {
  render(<Harness />)
  open()
  // a press: the button takes focus first, then the click comes
  fireEvent.pointerDown(add('p1'))
  act(() => add('p1').focus())
  expect(panel()).not.toBeNull()
  fireEvent.pointerUp(add('p1'))
  fireEvent.click(add('p1'))
  expect(panel()).toBeNull()
  expect(add('p1').getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(add('p1'))
})

test("[web-content-items/R2-S12] Opening the picker of another part closes the first, and focus is on the second panel's entry", () => {
  render(<Harness />)
  open('p1')
  open('p2')
  expect(add('p1').getAttribute('aria-expanded')).toBe('false')
  expect(add('p2').getAttribute('aria-expanded')).toBe('true')
  expect(
    screen.getAllByRole('list', { name: en.items.picker.label }),
  ).toHaveLength(1)
  expect(
    within(screen.getByRole('region', { name: 'p2' })).getByRole('list', {
      name: en.items.picker.label,
    }),
  ).toBe(panel())
  expect(document.activeElement).toBe(entry())
})

test('[web-content-items/R2-S20] The panel follows its button in the DOM, so Tab goes from the button to the entry and on; no key handler but Escape', () => {
  render(<Harness />)
  open()
  const controls = Array.from(document.querySelectorAll('button')).map(
    (button) => button.textContent,
  )
  expect(controls.slice(0, 19)).toEqual([
    'Row',
    en.items.add,
    expect.stringContaining(en.items.types.theory.full),
    expect.stringContaining(en.items.types.image.full),
    expect.stringContaining(en.items.types.audio.full),
    expect.stringContaining(en.items.types.video.full),
    expect.stringContaining(en.items.types.link.full),
    expect.stringContaining(en.items.types.embed.full),
    expect.stringContaining(en.items.types.gapFill.full),
    expect.stringContaining(en.items.types.dropdown.full),
    expect.stringContaining(en.items.types.gapFillWordBox.full),
    expect.stringContaining(en.items.types.test.full),
    expect.stringContaining(en.items.types.trueFalse.full),
    expect.stringContaining(en.items.types.numeric.full),
    expect.stringContaining(en.items.types.freeText.full),
    expect.stringContaining(en.items.types.matching.full),
    expect.stringContaining(en.items.types.reorder.full),
    expect.stringContaining(en.items.types.sort.full),
    expect.stringContaining(en.items.types.labelPictures.full),
  ])
  expect(controls.at(-1)).toBe('Next')
  // Enter and Space are the native button's: only a click picks, a key down alone does not
  fireEvent.keyDown(entry(), { key: 'Enter' })
  fireEvent.keyDown(entry(), { key: ' ' })
  expect(picked).not.toHaveBeenCalled()
  fireEvent.click(entry())
  expect(picked).toHaveBeenCalledWith('theory', 'p1')
})

test('[web-content-items/R2-S22] The popover follows its button while the page scrolls, and closes only when the button leaves the visible area', () => {
  setWide(true)
  render(<Harness />)
  open()
  const floating = panel()!.parentElement!
  scrollBy(40)
  expect(panel()).not.toBeNull()
  expect(floating.style.top).toBe('160px')
  expect(floating.style.left).toBe('224px')
  // the window is resized: the panel is placed again
  box = { left: 100, top: 160, right: 300, bottom: 200 }
  act(() => {
    window.dispatchEvent(new Event('resize'))
  })
  expect(floating.style.left).toBe('304px')
  scrollBy(1000)
  expect(panel()).toBeNull()
})

test('[web-content-items/R2-S23] While a create runs the panel is locked: Escape, a press outside, "Add item", Tab, the button scrolling out and crossing 64rem keep it open', () => {
  setWide(true)
  render(<Harness />)
  open()
  act(() => api.begin('theory'))
  const pressed = entry()
  expect(pressed.getAttribute('aria-busy')).toBe('true')
  expect(pressed.textContent).toContain(en.items.adding)
  expect((pressed as HTMLButtonElement).disabled).toBe(true)

  const stillOpen = () => {
    expect(panel()).not.toBeNull()
    expect(add('p1').getAttribute('aria-expanded')).toBe('true')
  }
  fireEvent.keyDown(pressed, { key: 'Escape' })
  stillOpen()
  act(() => {
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  })
  stillOpen()
  fireEvent.click(add('p1'))
  stillOpen()
  act(() => screen.getByRole('button', { name: 'Next' }).focus())
  stillOpen()
  scrollBy(1000)
  stillOpen()
  // a locked picker also takes no change of the page's other pickers
  fireEvent.click(add('p2'))
  stillOpen()
  expect(add('p2').getAttribute('aria-expanded')).toBe('false')
  // crossing 64rem: the panel takes the placement of the new width and stays busy
  act(() => setWide(false))
  stillOpen()
  const floating = panel()!.parentElement!
  expect(floating.hasAttribute('data-floating')).toBe(false)
  expect(entry().getAttribute('aria-busy')).toBe('true')
  expect(picked).not.toHaveBeenCalled()

  // it fails: the panel stays with the banner, the entries are enabled again
  act(() => api.fail(en.errors.ITEM_LIMIT_REACHED))
  expect(screen.getByRole('alert').textContent).toBe(
    en.errors.ITEM_LIMIT_REACHED,
  )
  expect((entry() as HTMLButtonElement).disabled).toBe(false)
  // it succeeds: the panel closes
  act(() => api.finish())
  expect(panel()).toBeNull()
})

test('[web-content-items/R2-S24] A panel reopened after a failure has no banner and every entry is idle', () => {
  render(<Harness />)
  open()
  act(() => api.begin('theory'))
  act(() => api.fail(en.errors.ITEM_LIMIT_REACHED))
  expect(screen.getByRole('alert')).not.toBeNull()
  fireEvent.keyDown(entry(), { key: 'Escape' })
  expect(panel()).toBeNull()
  open()
  expect(screen.queryByRole('alert')).toBeNull()
  expect((entry() as HTMLButtonElement).disabled).toBe(false)
  expect(entry().getAttribute('aria-busy')).toBeNull()
  expect(entry().textContent).toContain(en.items.types.theory.full)
  expect(document.activeElement).toBe(entry())
})

test('[web-content-items/R2-S25] Crossing 64rem with an idle panel open closes it, in both directions, focus on "Add item"', () => {
  setWide(true)
  render(<Harness />)
  open()
  act(() => setWide(false))
  expect(panel()).toBeNull()
  expect(add('p1').getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(add('p1'))
  open()
  expect(panel()).not.toBeNull()
  act(() => setWide(true))
  expect(panel()).toBeNull()
  expect(document.activeElement).toBe(add('p1'))
})

test('[web-content-items/R2-S26] While a create runs, the press on another part\'s "Add item" is ignored and nothing is requested', () => {
  render(<Harness />)
  open()
  act(() => api.begin('theory'))
  fireEvent.click(add('p2'))
  expect(add('p2').getAttribute('aria-expanded')).toBe('false')
  expect(add('p1').getAttribute('aria-expanded')).toBe('true')
  expect(picked).not.toHaveBeenCalled()
})

test('The picker names and describes its types in Russian', async () => {
  await i18next.changeLanguage('ru')
  render(<Harness />)
  fireEvent.click(
    within(screen.getByRole('region', { name: 'p1' })).getByRole('button', {
      name: ru.items.add,
    }),
  )
  const list = screen.getByRole('list', { name: ru.items.picker.label })
  const [
    theory,
    image,
    audio,
    video,
    link,
    embed,
    gapFill,
    dropdown,
    wordBox,
    test,
    trueFalse,
    numeric,
    freeText,
    matching,
    reorder,
    sort,
    labelPictures,
  ] = within(list).getAllByRole('button')
  expect(theory.textContent).toContain(ru.items.types.theory.description)
  expect(image.textContent).toContain(ru.items.types.image.full)
  expect(image.textContent).toContain(ru.items.types.image.description)
  expect(audio.textContent).toContain(ru.items.types.audio.full)
  expect(audio.textContent).toContain(ru.items.types.audio.description)
  expect(video.textContent).toContain(ru.items.types.video.full)
  expect(video.textContent).toContain(ru.items.types.video.description)
  expect(link.textContent).toContain(ru.items.types.link.full)
  expect(link.textContent).toContain(ru.items.types.link.description)
  expect(embed.textContent).toContain(ru.items.types.embed.full)
  expect(embed.textContent).toContain(ru.items.types.embed.description)
  expect(gapFill.textContent).toContain(ru.items.types.gapFill.description)
  expect(dropdown.textContent).toContain(ru.items.types.dropdown.description)
  expect(wordBox.textContent).toContain(ru.items.types.gapFillWordBox.full)
  expect(wordBox.textContent).toContain(
    ru.items.types.gapFillWordBox.description,
  )
  expect(test.textContent).toContain(ru.items.types.test.full)
  expect(test.textContent).toContain(ru.items.types.test.description)
  expect(trueFalse.textContent).toContain(ru.items.types.trueFalse.full)
  expect(trueFalse.textContent).toContain(ru.items.types.trueFalse.description)
  expect(numeric.textContent).toContain(ru.items.types.numeric.full)
  expect(numeric.textContent).toContain(ru.items.types.numeric.description)
  expect(freeText.textContent).toContain(ru.items.types.freeText.full)
  expect(freeText.textContent).toContain(ru.items.types.freeText.description)
  expect(matching.textContent).toContain(ru.items.types.matching.full)
  expect(matching.textContent).toContain(ru.items.types.matching.description)
  expect(reorder.textContent).toContain(ru.items.types.reorder.full)
  expect(reorder.textContent).toContain(ru.items.types.reorder.description)
  expect(sort.textContent).toContain(ru.items.types.sort.full)
  expect(sort.textContent).toContain(ru.items.types.sort.description)
  expect(labelPictures.textContent).toContain(ru.items.types.labelPictures.full)
  expect(labelPictures.textContent).toContain(
    ru.items.types.labelPictures.description,
  )
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.material })
      .contains(theory),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.material })
      .contains(video),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.material })
      .contains(link),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.material })
      .contains(embed),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.gaps })
      .contains(gapFill),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.gaps })
      .contains(dropdown),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.gaps })
      .contains(wordBox),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.questions })
      .contains(test),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.questions })
      .contains(trueFalse),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.questions })
      .contains(numeric),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.questions })
      .contains(freeText),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.orderMatch })
      .contains(matching),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.orderMatch })
      .contains(reorder),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.orderMatch })
      .contains(sort),
  ).toBe(true)
  expect(
    within(list)
      .getByRole('list', { name: ru.items.groups.orderMatch })
      .contains(labelPictures),
  ).toBe(true)
})

// A test entry made from the catalogue's row of `code`, the way a registry entry is.
function entryOf(code: string): AnyItemTypeEntry {
  const row = catalogueRowOf(code)
  return {
    code,
    names: row.names,
    icon: row.icon,
    initialPayload: () => ({}),
    outlineText: () => '',
    Editor: () => null,
    project: (payload: unknown) => payload,
    View: () => null,
  }
}

const stubEntry: AnyItemTypeEntry = {
  ...entryOf('theory'),
  code: 'stub-x',
  names: {
    short: 'items.types.theory.short',
    full: 'items.types.theory.full',
    description: 'items.types.theory.description',
  },
}

function renderWith(types: readonly AnyItemTypeEntry[]) {
  return render(
    <ItemTypesContext value={types}>
      <Harness />
    </ItemTypesContext>,
  )
}

const four = ['photo-answer', 'gap-fill', 'theory', 'test'].map(entryOf)

test.each([
  ['en', en],
  ['ru', ru],
])(
  '[web-content-items/R2-S30] The picker lists the registered types under their group labels in catalogue order (%s)',
  async (language, texts) => {
    await i18next.changeLanguage(language)
    setWide(true)
    renderWith(four)
    fireEvent.click(
      within(screen.getByRole('region', { name: 'p1' })).getByRole('button', {
        name: texts.items.add,
      }),
    )
    const outer = screen.getByRole('list', { name: texts.items.picker.label })
    const groups = Array.from(outer.children).filter(
      (child) => child.tagName === 'LI',
    )
    expect(groups).toHaveLength(4)
    const expected = [
      [texts.items.groups.material, [texts.items.types.theory]],
      [texts.items.groups.gaps, [texts.items.types.gapFill]],
      [texts.items.groups.questions, [texts.items.types.test]],
      [texts.items.groups.recorded, [texts.items.types.photoAnswer]],
    ] as const
    expected.forEach(([label, types], index) => {
      const group = within(groups[index] as HTMLElement)
      const nested = group.getByRole('list', { name: label })
      expect(groups[index].firstElementChild?.textContent).toBe(label)
      expect(group.queryByRole('heading')).toBeNull()
      expect(
        within(nested)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(types.map((type) => `${type.full}${type.description}`))
      expect(
        groups[index].firstElementChild?.getAttribute('tabindex'),
      ).toBeNull()
    })
    expect(screen.queryByText(texts.items.groups.orderMatch)).toBeNull()
    expect(document.activeElement).toBe(within(outer).getAllByRole('button')[0])
    expect(document.activeElement?.textContent).toContain(
      texts.items.types.theory.full,
    )
  },
)

test.each(['busy', 'failed'])(
  '[web-content-items/R2-S31] The group labels stay while a create runs and after a failure (%s)',
  (run) => {
    setWide(true)
    renderWith(four)
    open()
    act(() => api.begin('theory'))
    const labels = [
      en.items.groups.material,
      en.items.groups.gaps,
      en.items.groups.questions,
      en.items.groups.recorded,
    ]
    const check = () => {
      for (const label of labels) {
        const element = screen.getByText(label)
        expect(element.tagName).not.toBe('BUTTON')
        expect(element.hasAttribute('disabled')).toBe(false)
        expect(element.hasAttribute('aria-busy')).toBe(false)
        expect(screen.getByRole('list', { name: label })).toBeTruthy()
      }
    }
    check()
    const buttons = within(panel()!).getAllByRole('button')
    expect(buttons[0].textContent).toContain(en.items.adding)
    expect(buttons.every((button) => button.hasAttribute('disabled'))).toBe(
      true,
    )
    if (run === 'failed') {
      act(() => api.fail('Could not add'))
      check()
      // and the entries are enabled again, as in R2-S30
      expect(
        within(panel()!)
          .getAllByRole('button')
          .every((button) => !button.hasAttribute('disabled')),
      ).toBe(true)
      const banner = screen.getByText('Could not add')
      const last = screen.getByRole('list', { name: en.items.groups.recorded })
      expect(
        last.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }
  },
)

test('[web-content-items/R7-S17] An entry whose code is in no catalogue group is listed after the groups, under no label', () => {
  setWide(true)
  renderWith([stubEntry, entryOf('gap-fill'), entryOf('theory')])
  open()
  const outer = panel()!
  const items = Array.from(outer.children)
  expect(items).toHaveLength(3)
  const stub = items[2] as HTMLElement
  expect(stub.querySelector('p')).toBeNull()
  const nested = within(stub).getByRole('list')
  expect(nested.hasAttribute('aria-labelledby')).toBe(false)
  expect(within(nested).getAllByRole('button')).toHaveLength(1)
  expect(
    within(items[0] as HTMLElement).getByRole('list', {
      name: en.items.groups.material,
    }),
  ).toBeTruthy()
  expect(
    within(items[1] as HTMLElement).getByRole('list', {
      name: en.items.groups.gaps,
    }),
  ).toBeTruthy()
  expect(ITEM_TYPES.map((entry) => entry.code)).toEqual([
    'theory',
    'gap-fill',
    'dropdown',
    'matching',
    'test',
    'numeric',
    'free-text',
    'true-false',
    'reorder',
    'sort',
    'gap-fill-word-box',
    'video',
    'link',
    'embed',
    'label-pictures',
    'image',
    'audio',
    'voice-recording',
    'photo-answer',
    'wordlist',
  ])
})

test.each(['en', 'ru'])(
  '[web-content-items/R12-S7] The picker shows the five group names in the catalogue order, each naming its list (%s)',
  async (language) => {
    await i18next.changeLanguage(language)
    const texts = language === 'en' ? en : ru
    setWide(true)
    const codes = ['theory', 'gap-fill', 'test', 'matching', 'photo-answer']
    renderWith(codes.map(entryOf))
    fireEvent.click(
      within(screen.getByRole('region', { name: 'p1' })).getByRole('button', {
        name: texts.items.add,
      }),
    )
    const outer = screen.getByRole('list', { name: texts.items.picker.label })
    const labels = Array.from(outer.children).map(
      (group) => group.firstElementChild?.textContent,
    )
    expect(labels).toEqual([
      texts.items.groups.material,
      texts.items.groups.gaps,
      texts.items.groups.questions,
      texts.items.groups.orderMatch,
      texts.items.groups.recorded,
    ])
    expect(labels).toEqual(
      language === 'en'
        ? [
            'Material',
            'Gaps',
            'Questions',
            'Order and match',
            'Recorded answers',
          ]
        : [
            'Материал',
            'Пропуски',
            'Вопросы',
            'Порядок и соответствие',
            'Ответ записью',
          ],
    )
    for (const label of labels) {
      expect(
        within(outer).getByRole('list', { name: label as string }),
      ).toBeTruthy()
    }
    for (const [index, button] of within(outer)
      .getAllByRole('button')
      .entries()) {
      const row = catalogueRowOf(codes[index])
      expect(button.querySelector('svg')).not.toBeNull()
      expect(button.textContent).toContain(i18next.t(row.names.full))
      expect(button.textContent).toContain(i18next.t(row.names.description))
    }
  },
)

test('[web-content-items/R12-S9] A later type issue only adds its registry entry', () => {
  setWide(true)
  renderWith([entryOf('theory'), entryOf('gap-fill')])
  open()
  const text = () =>
    Array.from(panel()!.children).map((group) => group.textContent)
  expect(text()).toEqual([
    `${en.items.groups.material}${en.items.types.theory.full}${en.items.types.theory.description}`,
    `${en.items.groups.gaps}${en.items.types.gapFill.full}${en.items.types.gapFill.description}`,
  ])
  cleanup()
  // the registry order does not matter: Video, registered first, follows Theory in "Material"
  renderWith([entryOf('video'), entryOf('theory'), entryOf('gap-fill')])
  open()
  const material = within(panel()!).getByRole('list', {
    name: en.items.groups.material,
  })
  expect(
    within(material)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual([
    `${en.items.types.theory.full}${en.items.types.theory.description}`,
    `${en.items.types.video.full}${en.items.types.video.description}`,
  ])
  expect(
    within(material).getAllByRole('button')[1].querySelector('svg'),
  ).not.toBeNull()
  expect(ITEM_TYPES.map((entry) => entry.code)).toEqual([
    'theory',
    'gap-fill',
    'dropdown',
    'matching',
    'test',
    'numeric',
    'free-text',
    'true-false',
    'reorder',
    'sort',
    'gap-fill-word-box',
    'video',
    'link',
    'embed',
    'label-pictures',
    'image',
    'audio',
    'voice-recording',
    'photo-answer',
    'wordlist',
  ])
})

test('[web-content-items/R2-S23] Focus that returns to the panel scrolls "Add item" into view, but a tap on an entry and focus moving inside the panel leave the page where it is', () => {
  render(<Harness />)
  open()
  const scroll = vi.mocked(Element.prototype.scrollIntoView)
  scroll.mockClear()
  // the button has scrolled out of the visible area
  box = { left: 100, top: -500, right: 220, bottom: -460 }
  const second = entries()[1]

  // a press inside the panel focuses the entry on pointerdown: no scroll before the click
  // (the focus was outside the panel before the press, as after a tap on the banner text)
  act(() => (document.activeElement as HTMLElement).blur())
  fireEvent.pointerDown(second)
  act(() => second.focus())
  expect(scroll).not.toHaveBeenCalled()
  fireEvent.pointerUp(second)

  // focus moving from one entry to another stays inside the panel
  act(() => entries()[2].focus())
  expect(scroll).not.toHaveBeenCalled()

  // a script focus from outside the panel still brings the button back
  fireEvent.focusIn(second, {
    relatedTarget: screen.getByRole('button', { name: 'Next' }),
  })
  expect(scroll).toHaveBeenCalledTimes(1)
})

test('[web-content-items/R2-S23] A press that starts in the panel and is released outside it does not leave the scroll-back off', () => {
  render(<Harness />)
  open()
  const scroll = vi.mocked(Element.prototype.scrollIntoView)
  scroll.mockClear()
  box = { left: 100, top: -500, right: 220, bottom: -460 }
  const second = entries()[1]

  // press inside, drag out, release on the page
  act(() => (document.activeElement as HTMLElement).blur())
  fireEvent.pointerDown(second)
  fireEvent.pointerUp(document.body)

  // focus coming back from outside scrolls "Add item" into view again
  fireEvent.focusIn(second, {
    relatedTarget: screen.getByRole('button', { name: 'Next' }),
  })
  expect(scroll).toHaveBeenCalledTimes(1)
})
