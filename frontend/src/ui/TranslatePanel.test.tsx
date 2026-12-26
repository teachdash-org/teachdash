import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '../api/client'
import { translateStudentItem } from '../api/translate'
import i18n from '../i18n'
import type { AnyItemTypeEntry } from '../items/registry'
import { dropdownEntry } from '../items/dropdown/entry'
import { gapFillEntry } from '../items/gapFill/entry'
import { theoryEntry } from '../items/theory/entry'
import { wordBoxEntry } from '../items/wordBox/entry'
import { HomeworkBar } from './HomeworkBar'
import { LessonItemView } from './LessonItemView'
import { TranslateProvider, type Translation } from './TranslateProvider'
import {
  collapse,
  fakeTranslation,
  restoreLayout,
  select,
  settle,
  stubLayout,
} from './translateTestSupport'
import { BOTTOM_BAR_ATTRIBUTE, reserveBottomBars } from './useReservedBottomBar'
import { SETTLE_DELAY } from './useTranslateSelection'

beforeEach(stubLayout)

afterEach(async () => {
  cleanup()
  restoreLayout()
  await i18n.changeLanguage('en')
})

const THEORY = 'I like green apples.'

const View = (theoryEntry as unknown as AnyItemTypeEntry)
  .View as unknown as React.ComponentType<Record<string, unknown>>

const theory = (text: string, id = 'i1', read = 0) => (
  <LessonItemView
    key={`${id}-${read}`}
    itemId={id}
    type="theory"
    title={null}
    lang="en"
    source={{ content: { text } }}
    frame={() => <View content={{ text }} lang="en" />}
  />
)

// `Promise.withResolvers` is newer than the libraries the project compiles against.
function deferred() {
  let resolve!: (value?: unknown) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<unknown>((done, failed) => {
    resolve = done
    reject = failed
  })
  return { promise, resolve, reject }
}

// A translation whose requests the test answers one by one.
function held(languages: Partial<Translation> = {}) {
  const requests: ReturnType<typeof deferred>[] = []
  const translation = Object.assign(fakeTranslation(), languages)
  translation.translate.mockImplementation(() => {
    requests.push(deferred())
    return requests[requests.length - 1].promise
  })
  return { translation, requests }
}

function page(children: ReactNode, translation: Translation) {
  return (
    <TranslateProvider translation={translation}>{children}</TranslateProvider>
  )
}

function show(children: ReactNode = theory(THEORY), languages = {}) {
  const { translation, requests } = held(languages)
  const view = render(page(children, translation), { reactStrictMode: true })
  const answer = async (value: unknown, at = requests.length - 1) =>
    act(async () => requests[at].resolve(value))
  const fail = async (error: unknown, at = requests.length - 1) => {
    await act(async () => requests[at].reject(error))
    // The alert of a repeated failure is put back after a render.
    act(() => vi.advanceTimersByTime(1))
  }
  return { ...view, translation, answer, fail }
}

const button = () => screen.queryByRole('button', { name: 'Translate' })
const dialog = () => screen.queryByRole('dialog')
const close = () => screen.getByRole('button', { name: 'Close translation' })
const retry = () => screen.queryByRole('button', { name: 'Try again' })
const signal = (translation: ReturnType<typeof fakeTranslation>, at = 0) =>
  translation.translate.mock.calls[at][3]

function open(root: Node, words = 'green apples') {
  select(root, words)
  act(() => button()!.focus())
  fireEvent.click(button()!)
  settle()
}

const press = (key: string, shiftKey = false) =>
  fireEvent.keyDown(document.activeElement!, { key, shiftKey })

const problem = (status: number, code?: string) =>
  new ApiError({ message: 'raw', status, code })
const offline = () => new ApiError({ message: 'raw' })

const answered = {
  translation: 'зелёные яблоки',
  sourceLanguage: 'en',
  targetLanguage: 'ru',
}

test('[web-translate/R2-S1] While the request runs the panel is busy', () => {
  const { container } = show()

  open(container)

  const panel = screen.getByRole('dialog', { name: 'Translation' })
  expect(within(panel).getByText('green apples')).not.toBeNull()
  const busy = within(panel).getByRole('button', { name: 'Translating…' })
  expect((busy as HTMLButtonElement).disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(close()).not.toBeNull()
  expect(panel.getAttribute('aria-modal')).toBeNull()
  expect(document.querySelector('[inert]')).toBeNull()
  // Nothing else is laid over the page.
  expect(panel.parentElement).toBe(document.body)
  expect(panel.previousElementSibling).toBe(container)
})

test.each([
  {
    native: 'ru',
    course: 'en',
    words: 'green apples',
    text: 'зелёные яблоки',
    pair: 'English – Russian',
  },
  {
    native: 'en',
    course: 'ru',
    words: 'зелёные яблоки',
    text: 'green apples',
    pair: 'Russian – English',
  },
  {
    native: 'ru',
    course: 'en',
    words: 'green apples',
    text: '**x** $x$ <img src="x"> https://example.com',
    pair: 'English – Russian',
  },
])(
  '[web-translate/R2-S2] The translation and the language pair are shown: $text',
  async ({ native, course, words, text, pair }) => {
    const { container, answer } = show(theory(words), {
      nativeLanguage: native,
      courseLanguage: course,
    })

    open(container, words)
    await answer({ translation: text })

    const panel = dialog()!
    expect(screen.queryByRole('button', { name: 'Translating…' })).toBeNull()
    expect(within(panel).getByText(words).getAttribute('lang')).toBe(course)
    const translated =
      within(panel).getAllByRole('status')[0].firstElementChild!
    expect(translated.textContent).toBe(text)
    expect(translated.getAttribute('lang')).toBe(native)
    expect(translated.children).toHaveLength(0)
    expect(panel.querySelector('img, a, strong, .katex')).toBeNull()
    expect(within(panel).getByText(pair)).not.toBeNull()
  },
)

const LIMIT =
  'You have used all translations for today. The limit resets at midnight UTC.'
const UNAVAILABLE = 'Translation is not available right now.'
const REFUSED =
  'These words could not be translated. Select other words. If the lesson has changed, reload the page.'

const refusal = (field: string, code: string) =>
  new ApiError({
    message: 'raw',
    status: 400,
    code: 'VALIDATION_FAILED',
    fieldErrors: [{ field, code }],
  })

async function expectAlert(error: unknown, text: string, repeats: boolean) {
  const { container, fail, unmount } = show()
  open(container)
  await fail(error)
  const panel = dialog()!
  expect(within(panel).getByRole('alert').textContent).toBe(text)
  expect(retry() !== null).toBe(repeats)
  expect(panel.textContent).not.toContain('raw')
  unmount()
}

test.each(['TRANSLATION_LIMIT_REACHED', 'LLM_LIMIT_REACHED'])(
  '[web-translate/R2-S3] The daily limit: %s',
  async (code) => {
    await expectAlert(problem(429, code), LIMIT, false)
  },
)

test.each([
  [503, 'LLM_UNAVAILABLE'],
  [503, 'LLM_BUDGET_EXHAUSTED'],
  [504, 'LLM_TIMEOUT'],
  [502, 'LLM_PROVIDER_ERROR'],
  [502, 'LLM_BAD_ANSWER'],
  [500, undefined],
  [403, 'CSRF_INVALID'],
])(
  '[web-translate/R2-S4] Translation is unavailable: %i %s',
  async (status, code) => {
    await expectAlert(problem(status, code), UNAVAILABLE, true)
  },
)

test('[web-translate/R2-S4] An answer with no translation text is a failure', async () => {
  const { container, answer } = show()

  open(container)
  await answer({ translation: 7 })

  expect(screen.getByRole('alert').textContent).toBe(UNAVAILABLE)
  expect(retry()).not.toBeNull()
})

const NETWORK =
  'No connection to the server. Check your internet and try again.'

test('[web-translate/R2-S5] A network error and a retry', async () => {
  const { container, translation, answer, fail } = show()

  open(container)
  await fail(offline())
  expect(screen.getByRole('alert').textContent).toBe(NETWORK)

  const again = retry()!
  act(() => again.focus())
  fireEvent.click(again)
  fireEvent.click(again)

  expect(translation.translate).toHaveBeenCalledTimes(2)
  expect(translation.translate.mock.calls[1].slice(0, 3)).toEqual(
    translation.translate.mock.calls[0].slice(0, 3),
  )
  expect(retry()).toBe(again)
  expect(again.getAttribute('aria-disabled')).toBe('true')
  expect((again as HTMLButtonElement).disabled).toBe(false)
  expect(document.activeElement).toBe(again)

  await answer(answered)

  expect(screen.getByText('зелёные яблоки')).not.toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(dialog())
})

test('[web-translate/R2-S5] A retry that fails the same way announces the error again', async () => {
  const { container, fail } = show()

  open(container)
  await fail(offline())
  const alert = screen.getByRole('alert')
  const again = retry()!
  act(() => again.focus())
  fireEvent.click(again)
  await fail(offline())

  const repeated = screen.getByRole('alert')
  expect(repeated.textContent).toBe(NETWORK)
  expect(repeated).not.toBe(alert)
  expect(retry()).toBe(again)
  expect(again.getAttribute('aria-disabled')).toBeNull()
  expect(document.activeElement).toBe(again)

  // A retry that ends in an error no repeat can help: focus stays in the panel.
  fireEvent.click(again)
  await fail(problem(429, 'LLM_LIMIT_REACHED'))
  expect(retry()).toBeNull()
  expect(document.activeElement).toBe(dialog())
})

test("[web-client/R51-S11] A page's own failure text stays", async () => {
  // given the panel with the real translate request, which is never answered
  const fetchMock = vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason),
        )
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  const { container, translation } = show()
  translation.translate.mockImplementation(
    (itemId, selection, context, signal) =>
      translateStudentItem('c1', 'l1', itemId, { selection, context }, signal),
  )
  // `open` sends the request and then lets the selection delay pass
  open(container)
  await act(() => vi.advanceTimersByTimeAsync(150_000 - SETTLE_DELAY - 1))
  expect(retry()).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()

  // when 150 seconds pass
  await act(() => vi.advanceTimersByTimeAsync(1))

  // then the panel shows its own text with "Try again"
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('alert').textContent).toContain(
    'No connection to the server. Check your internet and try again.',
  )
  expect(retry()).not.toBeNull()
  expect(document.body.textContent).not.toContain(
    'The server did not answer in time.',
  )
})

test('[web-translate/R2-S6] The course has no translation any more', async () => {
  await expectAlert(
    problem(409, 'TRANSLATION_NOT_APPLICABLE'),
    'Translation is not available for this course.',
    false,
  )
})

test.each([
  ['context', 'NOT_IN_ITEM'],
  ['selection', 'NOT_IN_ITEM'],
  ['context', 'TOO_LONG'],
])(
  '[web-translate/R2-S7] The words are refused: %s %s',
  async (field, code) => {
    await expectAlert(refusal(field, code), REFUSED, false)
  },
)

test('[web-translate/R2-S8] The item is gone', async () => {
  await expectAlert(
    problem(404, 'NOT_FOUND'),
    'This item is no longer available.',
    false,
  )
})

test('[web-translate/R2-S10] A late answer of a closed panel is dropped', async () => {
  const { container, translation, answer } = show()

  open(container)
  fireEvent.click(close())
  const focused = document.activeElement
  expect(signal(translation).aborted).toBe(true)

  await answer(answered)

  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(focused)
  expect(screen.queryByText('зелёные яблоки')).toBeNull()
})

test('[web-translate/R2-S10] A late answer of a replaced panel is dropped', async () => {
  const { container, translation, answer } = show()

  open(container)
  open(container, 'like')
  expect(signal(translation).aborted).toBe(true)
  expect(signal(translation, 1).aborted).toBe(false)

  await answer(answered, 0)

  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(screen.queryByText('зелёные яблоки')).toBeNull()
  expect(screen.getByRole('button', { name: 'Translating…' })).not.toBeNull()
})

test('[web-translate/R2-S10] Leaving the page aborts the request', async () => {
  const { container, translation, answer, unmount } = show()

  open(container)
  unmount()
  expect(signal(translation).aborted).toBe(true)

  await answer(answered)
  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(document.body)
})

const itemFrame = (root: Element) =>
  root.querySelector('[data-translate-item="i1"]')

// The words selected in the page, to set the same range again.
function selectedRange(root: Node) {
  select(root, 'green apples')
  return document.getSelection()!.getRangeAt(0).cloneRange()
}

// The same range set again, with the settle delay still to run.
function reselect(range: Range) {
  const selection = document.getSelection()!
  selection.removeAllRanges()
  selection.addRange(range)
  fireEvent(document, new Event('selectionchange'))
}

const dismiss = (way: string) => {
  if (way === 'close') fireEvent.click(close())
  else press('Escape')
}

test.each(['Escape', 'close'])(
  '[web-translate/R4-S4] Focus on open, then %s removes the dialog and the button',
  async (way) => {
    const { container, fail } = show()
    const range = selectedRange(container)

    open(container)
    expect(document.activeElement).toBe(dialog())
    await fail(offline())
    expect(within(dialog()!).getAllByRole('button')).toEqual([close(), retry()])
    // jsdom moved the selection into the focused panel; a browser leaves it on the words.
    reselect(range)

    dismiss(way)

    expect(dialog()).toBeNull()
    expect(button()).toBeNull()
    expect(document.activeElement).toBe(itemFrame(container))

    // The same range again, with no other selection settled between.
    reselect(range)
    settle()
    expect(button()).toBeNull()
    // And a later press that leaves it selected.
    fireEvent.pointerUp(document.body, { pointerType: 'mouse' })
    settle()
    expect(button()).toBeNull()
  },
)

test.each(['Escape', 'close'])(
  '[web-translate/R4-S4] With the selection collapsed at the press, %s removes the button too',
  (way) => {
    const { container } = show()

    open(container)
    collapse()
    expect(button()).not.toBeNull()

    dismiss(way)

    expect(dialog()).toBeNull()
    expect(button()).toBeNull()
    expect(document.activeElement).toBe(itemFrame(container))
  },
)

test.each(['Escape', 'close'])(
  '[web-translate/R4-S13] The word selected again after %s offers the button',
  (way) => {
    const { container } = show()
    const range = selectedRange(container)

    open(container)
    collapse()
    dismiss(way)
    expect(button()).toBeNull()

    // Before the selection left after it has rested.
    reselect(range)
    settle()

    expect(button()).not.toBeNull()
  },
)

test('[web-translate/R4-S5] Tab out with a collapsed selection: the button stays while its panel is open and while it has focus', () => {
  const { container } = show()

  select(container, 'green apples')
  const trigger = button()!
  fireEvent.pointerDown(trigger, { pointerType: 'mouse' })
  collapse()
  fireEvent.pointerUp(trigger, { pointerType: 'mouse' })
  fireEvent.click(trigger)
  // jsdom moved the selection into the focused panel; a browser leaves it collapsed.
  collapse()
  expect(dialog()).not.toBeNull()
  expect(button()).toBe(trigger)

  press('Tab', true)
  collapse()
  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(trigger)
  expect(button()).toBe(trigger)

  act(() => trigger.blur())
  // jsdom, unlike a browser, moves the selection into a focused element.
  document.getSelection()!.removeAllRanges()
  settle()
  expect(button()).toBeNull()
})

test.each([
  { name: 'Tab on the last control', from: retry, shiftKey: false },
  { name: 'Shift+Tab on the dialog', from: dialog, shiftKey: true },
  { name: 'Shift+Tab on the first control', from: close, shiftKey: true },
])('[web-translate/R4-S5] Tab out closes the panel: $name', async (run) => {
  const { container, fail } = show()

  open(container)
  await fail(offline())
  // Inside the panel Tab is the browser's.
  act(() => close().focus())
  expect(press('Tab')).toBe(true)
  expect(dialog()).not.toBeNull()

  act(() => run.from()!.focus())
  expect(press('Tab', run.shiftKey)).toBe(false)

  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(button())
})

const touch = { pointerType: 'touch' }

test('[web-translate/R4-S6] A press outside closes and keeps the focus there', () => {
  const { container, translation } = show(
    <>
      {theory(THEORY)}
      <input aria-label="Answer" />
    </>,
  )

  open(container)
  const input = screen.getByRole('textbox', { name: 'Answer' })
  fireEvent.pointerDown(input, { pointerType: 'mouse' })
  // What the browser does on the press.
  act(() => input.focus())
  collapse()
  fireEvent.pointerUp(input, { pointerType: 'mouse' })
  settle()

  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(input)
  expect(signal(translation).aborted).toBe(true)
  expect(button()).toBeNull()
})

test('[web-translate/R4-S6] A press and a selection inside the panel keep it open', () => {
  const { container, translation } = show()

  open(container)
  const words = within(dialog()!).getByText('green apples')
  fireEvent.pointerDown(words, { pointerType: 'mouse' })
  select(words, 'green')
  fireEvent.pointerUp(words, { pointerType: 'mouse' })
  settle()

  expect(within(dialog()!).getByText('green apples')).toBe(words)
  expect(signal(translation).aborted).toBe(false)
  expect(screen.getAllByRole('button', { name: 'Translate' })).toHaveLength(1)
})

// The page is read again: the item's elements are replaced.
function rereadPage() {
  const view = show()
  const reread = () =>
    view.rerender(page(theory(THEORY, 'i1', 1), view.translation))
  const frame = () => view.container.querySelector('[data-translate-item="i1"]')
  return { ...view, reread, frame }
}

test('[web-translate/R4-S7] With the button gone Escape puts focus on the item', () => {
  const { container, reread, frame } = rereadPage()

  open(container)
  const trigger = button()!
  reread()
  settle()
  expect(trigger.isConnected).toBe(false)

  press('Escape')

  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(frame())
  act(() => (frame() as HTMLElement).blur())
  expect(frame()!.hasAttribute('tabindex')).toBe(false)
})

test('[web-translate/R4-S5] Tab out with the button gone puts focus on the item', () => {
  const { container, reread, frame } = rereadPage()

  open(container)
  const trigger = button()!
  reread()
  settle()
  expect(trigger.isConnected).toBe(false)

  expect(press('Tab', true)).toBe(false)

  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(frame())
})

test.each([true, false])(
  '[web-translate/R4-S7] Escape hides a button with no panel, focused: %s',
  (focused) => {
    const { container, frame } = rereadPage()

    select(container, 'green apples')
    if (focused) act(() => button()!.focus())
    press('Escape')
    settle()
    // The words stay selected: a later pointer release brings nothing back.
    fireEvent.pointerUp(document.body, touch)
    settle()

    expect(button()).toBeNull()
    expect(document.activeElement).toBe(focused ? frame() : document.body)
    // Another selection is offered again.
    select(container, 'like')
    expect(button()).not.toBeNull()
  },
)

test('[web-translate/R4-S7] The popover keeps its last position and is not hidden on scroll', () => {
  vi.stubGlobal(
    'matchMedia',
    () =>
      ({
        matches: true,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  )
  const root = document.documentElement
  Object.defineProperty(root, 'clientWidth', {
    configurable: true,
    value: 1280,
  })
  Object.defineProperty(root, 'clientHeight', {
    configurable: true,
    value: 800,
  })
  root.style.setProperty('--space-inline', '0.5rem')
  root.style.fontSize = '16px'
  // Two lines: the panel stands by the end of the last one.
  let words = new DOMRect(100, 200, 80, 40)
  let last = new DOMRect(100, 220, 40, 20)
  Range.prototype.getBoundingClientRect = () => words
  Range.prototype.getClientRects = () =>
    (words.width
      ? [new DOMRect(100, 200, 80, 20), last]
      : []) as unknown as DOMRectList
  try {
    const { container } = show()
    open(container)
    const panel = dialog()!
    const at = () => [panel.style.left, panel.style.top]
    expect(at()).toEqual(['140px', '240px'])

    words = new DOMRect()
    fireEvent.scroll(window)
    expect(at()).toEqual(['140px', '240px'])

    words = new DOMRect(100, -500, 80, 20)
    last = words
    fireEvent.scroll(window)
    expect(dialog()).toBe(panel)
    expect(at()).toEqual(['180px', '8px'])
  } finally {
    Reflect.deleteProperty(root, 'clientWidth')
    Reflect.deleteProperty(root, 'clientHeight')
    root.removeAttribute('style')
  }
})

test.each([
  {
    name: 'below the button under the words',
    line: 220,
    buttonAt: 244,
    top: '284px',
  },
  {
    name: 'above the button that stands above the words',
    line: 760,
    buttonAt: 716,
    top: '616px',
  },
  {
    name: 'below the words with the button above them',
    line: 220,
    buttonAt: 180,
    top: '240px',
  },
])(
  '[web-translate/R4-S1] The popover does not cover its button: $name',
  ({ line, buttonAt, top }) => {
    vi.stubGlobal(
      'matchMedia',
      () =>
        ({
          matches: true,
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    )
    const root = document.documentElement
    Object.defineProperty(root, 'clientWidth', {
      configurable: true,
      value: 1280,
    })
    Object.defineProperty(root, 'clientHeight', {
      configurable: true,
      value: 800,
    })
    root.style.setProperty('--space-inline', '0.5rem')
    root.style.fontSize = '16px'
    const words = new DOMRect(100, line, 80, 20)
    Range.prototype.getBoundingClientRect = () => words
    Range.prototype.getClientRects = () => [words] as unknown as DOMRectList
    const rects = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.getAttribute('role') === 'dialog') {
          return new DOMRect(0, 0, 0, 100)
        }
        return this.textContent === 'Translate' && this.tagName === 'BUTTON'
          ? new DOMRect(90, buttonAt, 90, 40)
          : new DOMRect()
      })
    try {
      const { container } = show()
      open(container)
      expect(dialog()!.style.top).toBe(top)
    } finally {
      rects.mockRestore()
      Reflect.deleteProperty(root, 'clientWidth')
      Reflect.deleteProperty(root, 'clientHeight')
      root.removeAttribute('style')
    }
  },
)

test('[web-translate/R4-S8] One panel at a time', () => {
  const { container } = show()

  open(container)
  expect(screen.getAllByRole('dialog')).toHaveLength(1)

  select(container, 'like')
  expect(screen.queryAllByRole('dialog')).toHaveLength(0)
  // Focus was in the closed panel: it goes to the button, not to the page.
  expect(document.activeElement).toBe(button())

  fireEvent.click(button()!)
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(within(dialog()!).getByText('like')).not.toBeNull()
})

test('[web-translate/R4-S8] With the button gone new words put focus on the item', () => {
  const { container, reread, frame } = rereadPage()

  open(container)
  const trigger = button()!
  reread()
  settle()
  expect(trigger.isConnected).toBe(false)

  select(container, 'like')

  expect(dialog()).toBeNull()
  expect(document.activeElement).toBe(frame())
})

test('[web-translate/R4-S9] The result is announced in its language', async () => {
  const { container, translation, answer } = show()
  translation.addToDictionary.mockResolvedValue(undefined)
  const live = () =>
    document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')
  select(container, 'green apples')
  expect(live()).toHaveLength(0)

  open(container)
  const region = within(dialog()!).getAllByRole('status')[0]
  expect(region.textContent).toBe('')
  const dictionary = within(dialog()!).getAllByRole('status')[1]
  expect(dictionary.textContent).toBe('')
  await answer(answered)

  expect(within(dialog()!).getAllByRole('status')[0]).toBe(region)
  expect(region.textContent).toBe('зелёные яблоки')
  expect(region.firstElementChild!.getAttribute('lang')).toBe('ru')
  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: 'Add to dictionary' })),
  )
  expect(within(dialog()!).getAllByRole('status')[1]).toBe(dictionary)
  expect(dictionary.textContent).toBe('In your dictionary')
})

test('[web-translate/R4-S10] Russian interface', async () => {
  await i18n.changeLanguage('ru')
  const eleven = 'one two three four five six seven eight nine ten eleven'
  const long = 'a'.repeat(101)
  const { container, answer, fail } = show(
    <>
      {theory(THEORY)}
      {theory(eleven, 'i2')}
      {theory(long, 'i3')}
    </>,
  )
  const action = () => screen.getByRole('button', { name: 'Перевести' })

  select(container, eleven)
  expect(screen.getByText('Выделите не больше 10 слов.')).not.toBeNull()
  select(container, long)
  expect(screen.getByText('Выделите фрагмент короче.')).not.toBeNull()

  const translate = () => {
    select(container, 'green apples')
    fireEvent.click(action())
    return screen.getByRole('dialog', { name: 'Перевод' })
  }
  const shut = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть перевод' }))
    collapse()
    act(() => (document.activeElement as HTMLElement).blur())
    settle()
  }

  let panel = translate()
  expect(within(panel).getByRole('button', { name: 'Перевод…' })).not.toBeNull()
  await answer(answered)
  expect(within(panel).getByText('Английский – Русский')).not.toBeNull()
  shut()

  const errors: [unknown, string][] = [
    [
      problem(429, 'LLM_LIMIT_REACHED'),
      'Переводы на сегодня закончились. Лимит обновится в полночь по UTC.',
    ],
    [problem(503, 'LLM_UNAVAILABLE'), 'Перевод сейчас недоступен.'],
    [
      offline(),
      'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.',
    ],
    [
      problem(409, 'TRANSLATION_NOT_APPLICABLE'),
      'Для этого курса перевод недоступен.',
    ],
    [
      problem(400, 'VALIDATION_FAILED'),
      'Не удалось перевести эти слова. Выделите другие слова. Если урок изменился, обновите страницу.',
    ],
    [problem(404, 'NOT_FOUND'), 'Этот элемент больше недоступен.'],
  ]
  for (const [error, text] of errors) {
    panel = translate()
    await fail(error)
    expect(within(panel).getByRole('alert').textContent).toBe(text)
    if (text === 'Перевод сейчас недоступен.') {
      expect(
        within(panel).getByRole('button', { name: 'Повторить попытку' }),
      ).not.toBeNull()
    }
    shut()
  }
})

test.each([
  {
    name: 'a finger scroll ends the press with pointercancel',
    gesture: () => {
      fireEvent.pointerDown(document.body, touch)
      fireEvent.pointerCancel(document.body, touch)
      // A release with no press of its own, as of another finger.
      fireEvent.pointerUp(document.body, touch)
    },
  },
  {
    name: 'the page scrolls before the pointer is up',
    gesture: () => {
      fireEvent.pointerDown(document.body, touch)
      fireEvent.scroll(document)
      fireEvent.pointerUp(document.body, touch)
    },
  },
  {
    name: 'a press completed on Translate',
    gesture: () => {
      fireEvent.pointerDown(button()!, touch)
      fireEvent.pointerUp(button()!, touch)
      fireEvent.click(button()!)
    },
  },
])(
  '[web-translate/R4-S11] A scroll that starts outside does not close the panel: $name',
  ({ gesture }) => {
    const { container, translation } = show()
    open(container)
    const panel = dialog()

    gesture()
    settle()

    expect(dialog()).toBe(panel)
    expect(signal(translation).aborted).toBe(false)
    expect(translation.translate).toHaveBeenCalledTimes(1)
  },
)

// The panel with a translation, and add requests that the test answers one by one.
async function translated(languages: Partial<Translation> = {}) {
  const shown = show(theory(THEORY), languages)
  const adds: ReturnType<typeof deferred>[] = []
  shown.translation.addToDictionary.mockImplementation(() => {
    adds.push(deferred())
    return adds[adds.length - 1].promise
  })
  open(shown.container)
  await shown.answer(answered)
  const settleAdd = async (error?: unknown) => {
    const request = adds[adds.length - 1]
    await act(async () =>
      error ? request.reject(error) : request.resolve(undefined),
    )
    // The alert of a repeated failure is put back after a render.
    act(() => vi.advanceTimersByTime(1))
  }
  return { ...shown, settleAdd }
}

const addButton = () =>
  screen.queryByRole('button', { name: /^(Add to dictionary|Adding…)$/ })
const pressAdd = () => fireEvent.click(addButton()!)
const inDictionary = () => screen.queryByText('In your dictionary')
const ADD_FAILED = 'Could not add to your dictionary. Try again.'
const entry = {
  itemId: 'i1',
  text: 'green apples',
  translation: 'зелёные яблоки',
  context: THEORY,
}

test('[web-translate/R3-S1] No add button while loading or after an error', async () => {
  const { container, fail, answer } = show()
  open(container)
  expect(addButton()).toBeNull()
  await fail(offline())
  expect(addButton()).toBeNull()
  fireEvent.click(retry()!)
  await answer(answered)
  expect(addButton()).not.toBeNull()
})

test('[web-translate/R3-S1] Without an add function there is no add button', async () => {
  const { container, answer } = show(theory(THEORY), {
    addToDictionary: undefined,
  })
  open(container)
  await answer(answered)
  expect(screen.getByText('зелёные яблоки')).not.toBeNull()
  expect(addButton()).toBeNull()
  expect(within(dialog()!).getAllByRole('status')).toHaveLength(1)
})

test('[web-translate/R3-S3] Adding and then added', async () => {
  const { translation, settleAdd } = await translated()
  const region = within(dialog()!).getAllByRole('status')[1]
  const add = addButton() as HTMLButtonElement
  act(() => add.focus())
  let focusedWhenDisabled: Element | null = null
  const seen = new MutationObserver(() => {
    focusedWhenDisabled ??= document.activeElement
  })
  seen.observe(add, { attributeFilter: ['disabled'] })

  pressAdd()
  await act(async () => {})
  seen.disconnect()

  expect(focusedWhenDisabled).toBe(dialog())
  expect(document.activeElement).toBe(dialog())
  expect(add.disabled).toBe(true)
  expect(add.getAttribute('aria-busy')).toBe('true')
  expect(screen.getByRole('button', { name: 'Adding…' })).toBe(add)
  // Both labels share a cell, so the width stays.
  expect(add.textContent).toContain('Add to dictionary')
  pressAdd()
  expect(translation.addToDictionary).toHaveBeenCalledTimes(1)
  expect(translation.addToDictionary).toHaveBeenCalledWith(entry)

  await settleAdd()
  const done = inDictionary()!
  expect(addButton()).toBeNull()
  expect(region.contains(done)).toBe(true)
  expect(done.closest('[lang]')?.getAttribute('lang')).not.toBe('ru')
  expect(done.querySelector('svg')).not.toBeNull()
  expect(done.getAttribute('tabindex')).toBe('-1')
  expect(document.activeElement).toBe(done)
  // Nothing follows it: Tab leaves the panel as from the last control.
  press('Tab')
  expect(dialog()).toBeNull()
})

test('[web-translate/R3-S3] A focus the student moved stays where it is', async () => {
  const { settleAdd } = await translated()
  pressAdd()
  act(() => close().focus())
  await settleAdd()
  expect(inDictionary()).not.toBeNull()
  expect(document.activeElement).toBe(close())
})

test('[web-translate/R3-S4] A word that is already there counts as added', async () => {
  const { settleAdd } = await translated()
  pressAdd()
  await settleAdd(problem(409, 'DUPLICATE_ENTRY'))
  expect(inDictionary()).not.toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-translate/R3-S5] A full dictionary has no retry', async () => {
  const { settleAdd } = await translated()
  pressAdd()
  await settleAdd(problem(409, 'VOCABULARY_LIMIT_REACHED'))
  expect(screen.getByRole('alert').textContent).toBe(
    'The dictionary is full. Delete words you no longer need, then try again.',
  )
  expect(screen.getByText('зелёные яблоки')).not.toBeNull()
  expect(addButton()).toBeNull()
  expect(retry()).toBeNull()
  expect(dialog()!.contains(document.activeElement)).toBe(true)
})

test('[web-translate/R3-S5] A full dictionary on a retry keeps focus in the panel', async () => {
  const { settleAdd } = await translated()
  pressAdd()
  await settleAdd(offline())
  fireEvent.click(retry()!)
  await settleAdd(problem(409, 'VOCABULARY_LIMIT_REACHED'))
  expect(retry()).toBeNull()
  expect(document.activeElement).toBe(dialog())
})

test.each([
  ['a network error', offline()],
  ['a 500', problem(500)],
  ['a 404', problem(404, 'NOT_FOUND')],
])(
  '[web-translate/R3-S6] Another failure can be retried: %s',
  async (_name, error) => {
    const { translation, settleAdd } = await translated()
    pressAdd()
    await settleAdd(error)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(ADD_FAILED)
    expect(screen.getByText('зелёные яблоки')).not.toBeNull()
    expect(addButton()).toBeNull()
    expect(document.activeElement).toBe(retry())

    const button = retry()!
    fireEvent.click(button)
    expect(retry()).toBe(button)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button)
    expect(translation.addToDictionary).toHaveBeenCalledTimes(2)
    expect(translation.addToDictionary).toHaveBeenLastCalledWith(entry)

    await settleAdd()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(inDictionary())
  },
)

test('[web-translate/R3-S6] A repeated failure is announced again', async () => {
  const { settleAdd } = await translated()
  pressAdd()
  await settleAdd(offline())
  const first = screen.getByRole('alert')
  const button = retry()!
  fireEvent.click(button)
  await settleAdd(offline())
  const second = screen.getByRole('alert')
  expect(second).not.toBe(first)
  expect(second.textContent).toBe(ADD_FAILED)
  expect(retry()).toBe(button)
  expect(document.activeElement).toBe(button)
})

test('[web-translate/R3-S6] A failure does not take a focus the student moved', async () => {
  const { settleAdd } = await translated()
  pressAdd()
  act(() => close().focus())
  await settleAdd(offline())
  expect(retry()).not.toBeNull()
  expect(document.activeElement).toBe(close())
})

test('[web-translate/R3-S7] Closing does not cancel the add', async () => {
  const { container, translation, answer, settleAdd } = await translated()
  pressAdd()
  fireEvent.click(close())
  open(container, 'like')
  await answer({ ...answered, translation: 'нравятся' })
  const focused = document.activeElement

  await settleAdd()

  // The add takes no signal, so nothing can have aborted it.
  expect(translation.addToDictionary.mock.calls[0]).toHaveLength(1)
  expect(addButton()).not.toBeNull()
  expect(inDictionary()).toBeNull()
  expect(document.activeElement).toBe(focused)
})

test('[web-translate/R4-S10] The add states in Russian', async () => {
  await i18n.changeLanguage('ru')
  const shown = show()
  const adds: ReturnType<typeof deferred>[] = []
  shown.translation.addToDictionary.mockImplementation(() => {
    adds.push(deferred())
    return adds[adds.length - 1].promise
  })
  const translate = async () => {
    select(shown.container, 'green apples')
    fireEvent.click(screen.getByRole('button', { name: 'Перевести' }))
    await shown.answer(answered)
    fireEvent.click(screen.getByRole('button', { name: 'Добавить в словарь' }))
  }
  const reject = async (error: unknown) =>
    act(async () => adds[adds.length - 1].reject(error))

  await translate()
  expect(screen.getByRole('button', { name: 'Добавление…' })).not.toBeNull()
  await reject(offline())
  expect(screen.getByRole('alert').textContent).toBe(
    'Не удалось добавить в словарь. Попробуйте ещё раз.',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Повторить попытку' }))
  await reject(problem(409, 'VOCABULARY_LIMIT_REACHED'))
  expect(screen.getByRole('alert').textContent).toBe(
    'Словарь заполнен. Удалите ненужные слова и повторите попытку.',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Закрыть перевод' }))
  collapse()
  act(() => (document.activeElement as HTMLElement).blur())
  settle()

  await translate()
  await act(async () => adds[adds.length - 1].resolve(undefined))
  expect(screen.getByText('В вашем словаре')).not.toBeNull()
})

// A wide window of 1280x800 with the words in one line at `line`; `rect` gives the boxes of
// the elements. `phone` is a window of 360x640 with a tab bar of 64px. Returns the undo.
function layOut(
  words: DOMRect,
  rect: (element: HTMLElement) => DOMRect,
  phone = false,
) {
  vi.stubGlobal(
    'matchMedia',
    () =>
      ({
        matches: !phone,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  )
  const root = document.documentElement
  Object.defineProperty(root, 'clientWidth', {
    configurable: true,
    value: phone ? 360 : 1280,
  })
  Object.defineProperty(root, 'clientHeight', {
    configurable: true,
    value: phone ? 640 : 800,
  })
  root.style.setProperty('--space-inline', '0.5rem')
  root.style.fontSize = '16px'
  if (phone) root.style.setProperty('--tabbar-occupied-height', '64px')
  Range.prototype.getBoundingClientRect = () => words
  Range.prototype.getClientRects = () => [words] as unknown as DOMRectList
  const rects = vi
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: Element) {
      return rect(this as HTMLElement)
    })
  return () => {
    rects.mockRestore()
    Reflect.deleteProperty(root, 'clientWidth')
    Reflect.deleteProperty(root, 'clientHeight')
    root.removeAttribute('style')
  }
}

const floatOfButton = () =>
  button()!.closest<HTMLElement>('[data-translate-ui]')!
const at = (element: HTMLElement) => [element.style.left, element.style.top]

test('[web-translate/R4-S1] The origin of a containing block is taken off the popover', () => {
  // The panel stands 30px right of and 20px below the place it is given.
  const undo = layOut(new DOMRect(100, 220, 80, 20), (element) =>
    element.getAttribute('role') === 'dialog'
      ? new DOMRect(
          (parseFloat(element.style.left) || 0) + 30,
          (parseFloat(element.style.top) || 0) + 20,
          100,
          100,
        )
      : new DOMRect(),
  )
  try {
    const { container } = show()
    open(container)
    expect(at(dialog()!)).toEqual(['50px', '220px'])
    fireEvent.scroll(window)
    expect(at(dialog()!)).toEqual(['50px', '220px'])
  } finally {
    undo()
  }
})

test('[web-translate/R1-S22] The button, not its hint, stands by the end of the selection', () => {
  const eleven = 'one two three four five six seven eight nine ten eleven'
  const undo = layOut(new DOMRect(360, 200, 114, 20), (element) => {
    if (element.hasAttribute('data-translate-lead')) {
      return new DOMRect(0, 0, 100, 40)
    }
    return element.querySelector('[data-translate-lead]')
      ? new DOMRect(0, 0, 300, 40)
      : new DOMRect()
  })
  try {
    const { container } = show(theory(eleven))
    select(container, eleven)
    expect(floatOfButton().style.left).toBe('374px')
  } finally {
    undo()
  }
})

test('[web-translate/R1-S22] At 1280 the button stays clear of the homework bar while the words are behind it', () => {
  // The words are at 700, under the bar's top at 672: without the bar the button would stand
  // right above them, at 660.
  const undo = layOut(new DOMRect(100, 700, 80, 20), (element) => {
    if (element.hasAttribute('data-bottom-bar')) {
      return new DOMRect(0, 672, 640, 64)
    }
    return element.querySelector(':scope > [data-translate-lead]')
      ? new DOMRect(0, 0, 100, 40)
      : new DOMRect()
  })
  try {
    const { container } = show(
      <>
        {theory(THEORY)}
        <HomeworkBar send="Send to Anna" onSend={() => {}} />
      </>,
    )
    select(container, 'green apples')
    expect(floatOfButton().dataset.side).toBe('above')
    expect(floatOfButton().style.top).toBe('632px')
  } finally {
    undo()
  }
})

test('[web-live-lesson/R4-S21] The button stands above the highest of the bottom bars', () => {
  // given the live bar at the window's bottom and the homework bar above it, the lower one
  // first in the document, so that the first bar is not the highest
  const undo = layOut(new DOMRect(100, 700, 80, 20), (element) => {
    if (element.hasAttribute('data-live')) {
      return new DOMRect(0, 736, 640, 64)
    }
    if (element.hasAttribute('data-bottom-bar')) {
      return new DOMRect(0, 672, 640, 64)
    }
    return element.querySelector(':scope > [data-translate-lead]')
      ? new DOMRect(0, 0, 100, 40)
      : new DOMRect()
  })
  try {
    const { container } = show(
      <>
        <div data-bottom-bar="" data-live="" />
        {theory(THEORY)}
        <HomeworkBar send="Send to Anna" onSend={() => {}} />
      </>,
    )

    // when words behind the homework bar are selected
    select(container, 'green apples')

    // then the button stands above the selection, clear of both bars
    expect(floatOfButton().dataset.side).toBe('above')
    expect(floatOfButton().style.top).toBe('632px')
  } finally {
    undo()
  }
})

const sideAndTop = () => [
  floatOfButton().dataset.side,
  floatOfButton().style.top,
]
// The button is 100x40 and the popover 100x100, each where its styles put it; `bar` is the box
// of the bars.
const boxes = (bar: () => DOMRect) => (element: HTMLElement) => {
  if (element.hasAttribute(BOTTOM_BAR_ATTRIBUTE)) return bar()
  const height =
    element.getAttribute('role') === 'dialog'
      ? 100
      : element.querySelector(':scope > [data-translate-lead]')
        ? 40
        : 0
  if (!height) return new DOMRect()
  const [left, top] = at(element).map((value) => parseFloat(value) || 0)
  return new DOMRect(left, top, 100, height)
}

test('[web-translate/R1-S28] The docked button is not shown while the words are out of the window', () => {
  const words = new DOMRect(100, 220, 80, 20)
  const undo = layOut(
    words,
    boxes(() => new DOMRect()),
    true,
  )
  try {
    const { container } = show()
    select(container, 'green apples')
    expect(sideAndTop()).toEqual(['docked', '536px'])
    expect(floatOfButton().style.left).toBe('252px')

    words.y = -500
    fireEvent.scroll(window)
    expect(floatOfButton().dataset.side).toBeUndefined()

    words.y = 220
    fireEvent.scroll(window)
    expect(sideAndTop()).toEqual(['docked', '536px'])
  } finally {
    undo()
  }
})

// A bar that the test adds, resizes and removes as `useReservedBottomBar` does it: the
// attribute, then the root's `scroll-padding-bottom`.
function liveBar(wide: boolean) {
  const bar = document.createElement('div')
  bar.setAttribute(BOTTOM_BAR_ATTRIBUTE, '')
  let height = 0
  Object.defineProperty(bar, 'offsetHeight', { get: () => height })
  const change = async (action: () => void) =>
    act(async () => {
      action()
      reserveBottomBars(wide)
    })
  return {
    height: () => height,
    show: (next: number) =>
      change(() => {
        height = next
        document.body.append(bar)
      }),
    hide: () => change(() => bar.remove()),
  }
}

test.each([
  {
    name: 'docked at a phone width',
    phone: true,
    words: 220,
    // Above the tab bar, above a bar of 64px, above one of 100px.
    tops: ['536px', '472px', '436px'],
    side: 'docked',
  },
  {
    name: 'by the selection at 1280',
    phone: false,
    words: 790,
    tops: ['750px', '696px', '660px'],
    side: 'above',
  },
])(
  '[web-translate/R1-S29] A bar that appears, grows and goes places the button again: $name',
  async ({ phone, words, tops, side }) => {
    const bar = liveBar(!phone)
    const floor = phone ? 576 : 800
    const undo = layOut(
      new DOMRect(100, words, 80, 20),
      boxes(() => new DOMRect(0, floor - bar.height(), 1280, bar.height())),
      phone,
    )
    try {
      const { container } = show()
      select(container, 'green apples')
      expect(sideAndTop()).toEqual([side, tops[0]])

      await bar.show(64)
      expect(sideAndTop()).toEqual([side, tops[1]])
      await bar.show(100)
      expect(sideAndTop()).toEqual([side, tops[2]])
      await bar.hide()
      expect(sideAndTop()).toEqual([side, tops[0]])
    } finally {
      await bar.hide()
      undo()
    }
  },
)

test('[web-translate/R1-S29] A bar that appears places the open popover again', async () => {
  const bar = liveBar(true)
  const undo = layOut(
    new DOMRect(100, 220, 80, 20),
    boxes(() => new DOMRect(0, 300, 1280, bar.height())),
  )
  try {
    const { container } = show()
    open(container)
    expect(dialog()!.style.top).toBe('240px')

    // Below would cover the bar: the popover goes above the words.
    await bar.show(64)
    expect(dialog()!.style.top).toBe('120px')
    await bar.hide()
    expect(dialog()!.style.top).toBe('240px')
  } finally {
    await bar.hide()
    undo()
  }
})

test('[web-translate/R1-S29] A bar that moves the button places the open popover beyond its new place', async () => {
  const bar = liveBar(true)
  const other = boxes(() => new DOMRect(0, 800 - bar.height(), 1280, 150))
  const undo = layOut(new DOMRect(100, 700, 80, 20), (element) => {
    if (element.hasAttribute(BOTTOM_BAR_ATTRIBUTE) && !bar.height()) {
      return new DOMRect()
    }
    // The button itself stands where its box is placed.
    if (element.tagName === 'BUTTON' && element.textContent === 'Translate') {
      const [left, top] = at(element.closest('[data-translate-ui]')!).map(
        (value) => parseFloat(value) || 0,
      )
      return new DOMRect(left, top, 100, 40)
    }
    return other(element)
  })
  try {
    const { container } = show()
    open(container)
    // The button above the words, the popover above the button.
    expect([floatOfButton().style.top, dialog()!.style.top]).toEqual([
      '660px',
      '560px',
    ])

    // One change of the root's style, the button placed first.
    await bar.show(150)
    expect([floatOfButton().style.top, dialog()!.style.top]).toEqual([
      '610px',
      '510px',
    ])
  } finally {
    await bar.hide()
    undo()
  }
})

const sentence = {
  segments: [
    { type: 'text', text: 'I like ' },
    { type: 'gap', options: ['green', 'red'] },
    { type: 'text', text: ' apples.' },
  ],
  wordBox: ['green', 'red'],
}

test.each(
  [
    { name: 'gap fill', entry: gapFillEntry, answer: [''], field: 'input' },
    { name: 'dropdown', entry: dropdownEntry, answer: [null], field: 'select' },
    { name: 'word box', entry: wordBoxEntry, answer: [null], field: 'button' },
  ].flatMap((item) => [
    // The words at 220: the field from 210 to 250. The button above them ends at the field.
    {
      ...item,
      words: 220,
      at: 210,
      button: ['above', '170px'],
      panel: '250px',
    },
    // The words in the first line: the button goes below the field.
    { ...item, words: 20, at: 10, button: ['below', '50px'], panel: '50px' },
  ]),
)(
  '[web-translate/R1-S30] The gap is kept from the fields of the line: $name, words at $words',
  ({ entry, answer, field, words, at: fieldTop, button: placed, panel }) => {
    const type = entry as unknown as AnyItemTypeEntry
    const Sentence = type.View as unknown as React.ComponentType<
      Record<string, unknown>
    >
    const other = boxes(() => new DOMRect())
    const undo = layOut(new DOMRect(100, words, 80, 20), (element) => {
      // Our own button stands in the same paragraph: it is no field.
      if (
        element.closest('[data-translate-ui]') &&
        element.tagName === 'BUTTON'
      )
        return new DOMRect(0, fieldTop - 10, 90, 45)
      if (element.matches('p > * ' + field + ', p > ' + field))
        return new DOMRect(200, fieldTop, 80, 40)
      return other(element)
    })
    try {
      const { container } = show(
        <LessonItemView
          itemId="i1"
          type={type.code}
          title={null}
          lang="en"
          source={{ content: sentence }}
          frame={() => (
            <Sentence
              content={sentence}
              lang="en"
              answer={answer}
              onAnswer={() => {}}
            />
          )}
        />,
      )
      select(container, 'like')
      expect(sideAndTop()).toEqual(placed)
      // The field is at the right of the words: it moves nothing sideways.
      expect(floatOfButton().style.left).toBe('80px')

      act(() => button()!.focus())
      fireEvent.click(button()!)
      expect(dialog()!.style.top).toBe(panel)
      expect(dialog()!.style.left).toBe('80px')
    } finally {
      undo()
    }
  },
)
