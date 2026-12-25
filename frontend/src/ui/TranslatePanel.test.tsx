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
import i18n from '../i18n'
import type { AnyItemTypeEntry } from '../items/registry'
import { theoryEntry } from '../items/theory/entry'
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

// A translation whose requests the test answers one by one.
function held(languages: Partial<Translation> = {}) {
  const requests: PromiseWithResolvers<unknown>[] = []
  const translation = { ...fakeTranslation(), ...languages }
  translation.translate.mockImplementation(() => {
    requests.push(Promise.withResolvers())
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
    const translated = within(panel).getByRole('status').firstElementChild!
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

test.each(['Escape', 'close'])(
  '[web-translate/R4-S4] Focus on open, then %s',
  async (way) => {
    const { container, fail } = show()

    open(container)
    expect(document.activeElement).toBe(dialog())
    await fail(offline())
    expect(within(dialog()!).getAllByRole('button')).toEqual([close(), retry()])

    if (way === 'close') fireEvent.click(close())
    else press('Escape')

    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(button())
  },
)

test('[web-translate/R4-S4] The button stays while its panel is open and while it has focus', () => {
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

  press('Escape')
  collapse()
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

test('[web-translate/R4-S9] The result is announced in its language', async () => {
  const { container, answer } = show()
  const live = () =>
    document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')
  select(container, 'green apples')
  expect(live()).toHaveLength(0)

  open(container)
  const region = within(dialog()!).getByRole('status')
  expect(region.textContent).toBe('')
  await answer(answered)

  expect(within(dialog()!).getByRole('status')).toBe(region)
  expect(region.textContent).toBe('зелёные яблоки')
  expect(region.firstElementChild!.getAttribute('lang')).toBe('ru')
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
