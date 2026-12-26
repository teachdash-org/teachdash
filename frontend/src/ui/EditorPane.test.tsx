import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import type { Item } from '../api/items'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { EditorPane, type EditorDraft, type EditorView } from './EditorPane'
import type { EditorSettings } from './ItemSettingsForm'

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  await i18next.changeLanguage('en')
})

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'i2',
    type: 'theory',
    title: null,
    payload: { text: 'Hello, my name is Anna.' },
    position: 2,
    version: 1,
    teacherOnly: false,
    hint: null,
    maxAttempts: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

// The draft of an item with no unsaved changes, as the page gives it.
function draftOf(shownItem: Item): EditorDraft {
  return {
    title: shownItem.title ?? '',
    payload: shownItem.payload,
    unsaved: false,
    setTitle: () => undefined,
    setPayload: () => undefined,
  }
}

function shown(
  overrides: Partial<Extract<EditorView, { kind: 'item' }>> = {},
): EditorView {
  const shownItem = overrides.item ?? item()
  return {
    kind: 'item',
    item: shownItem,
    partTitle: 'Vocabulary',
    position: 2,
    total: 3,
    lang: 'en',
    draft: draftOf(shownItem),
    settings: settingsOf(shownItem),
    ...overrides,
  } as EditorView
}

// The settings of an item with nothing typed, as the page gives them.
function settingsOf(shownItem: Item): EditorSettings {
  return {
    maxAttempts: shownItem.maxAttempts,
    hint: shownItem.hint ?? '',
    storedMaxAttempts: shownItem.maxAttempts,
    onMaxAttempts: () => undefined,
    onHint: () => undefined,
    saving: false,
    errors: {},
    limitRef: { current: null },
    hintRef: { current: null },
  }
}

const pane = () => screen.getByRole('region', { name: en.items.editor.label })
// The head's word buttons, not the form's.
const headButtons = () =>
  within(pane())
    .getAllByRole('button')
    .filter((button) => !button.closest('form'))

test('[web-content-items/R1-S18] With no selection the pane is a region with the muted prompt and no head', () => {
  render(<EditorPane view={{ kind: 'prompt' }} />)
  const text = within(pane()).getByText(en.items.editor.empty)
  expect(text.tagName).toBe('P')
  expect(within(pane()).queryByRole('heading')).toBeNull()
})

test('[web-content-items/R1-S19] A selected item shows the icon, the h2 and the position line, then the empty Title field, the textarea with the text, the footer and "How students see it" over the box', () => {
  const { container } = render(<EditorPane view={shown()} />)
  const heading = within(pane()).getByRole('heading', { level: 2 })
  expect(heading.textContent).toBe('Theory')
  expect(heading.getAttribute('tabindex')).toBe('-1')
  const position = within(pane()).getByText('Item 2 of 3 in “Vocabulary”')
  // the muted type icon sits in the head, hidden from the accessibility tree
  expect(container.querySelector('svg')).not.toBeNull()
  expect(heading.closest('div')!.parentElement!.querySelector('svg')).not.toBe(
    null,
  )
  // below the head, in this order: the empty field "Title (optional)", the Theory editor's
  // textarea "Text" holding the text, and the footer with "Save", "Discard" and "Saved"
  const title = within(pane()).getByRole('textbox', {
    name: en.items.editor.titleLabel,
  }) as HTMLInputElement
  expect(title.tagName).toBe('INPUT')
  expect(title.value).toBe('')
  const text = within(pane()).getByRole('textbox', {
    name: en.items.theory.textLabel,
  }) as HTMLTextAreaElement
  expect(text.tagName).toBe('TEXTAREA')
  expect(text.value).toBe('Hello, my name is Anna.')
  const save = within(pane()).getByRole('button', {
    name: en.items.editor.save,
  })
  const discard = within(pane()).getByRole('button', {
    name: en.items.editor.discard,
  })
  const note = within(pane()).getByText(en.items.editor.note.saved)
  // and then the heading "How students see it" (h3) over the box that shows the text through
  // the shared renderer, in the content language
  const previewHeading = within(pane()).getByRole('heading', {
    level: 3,
    name: en.items.editor.preview.heading,
  })
  const shownText = within(pane()).getByText('Hello, my name is Anna.', {
    selector: 'p',
  })
  const box = shownText.closest('[lang]')!.parentElement!
  expect(box.getAttribute('lang')).toBe('en')
  expect(shownText.closest('[lang]')!.getAttribute('lang')).toBe('en')
  const order = [
    position,
    title,
    text,
    save,
    discard,
    note,
    previewHeading,
    shownText,
  ]
  for (const [index, element] of order.slice(1).entries()) {
    expect(
      order[index].compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  }
  // the head, the form and the preview share one column; the box is outside the form, holds no
  // field and is not a live region
  const column = heading.closest('section > div')!
  const form = title.closest('form')!
  expect(column.contains(form)).toBe(true)
  expect(column.contains(box)).toBe(true)
  expect(form.contains(previewHeading)).toBe(false)
  expect(box.querySelector('input, textarea, select, button')).toBeNull()
  expect(box.closest('[aria-live], [role="status"], [role="alert"]')).toBeNull()
  // the headings of the pane: the item's h2 and the preview's h3
  expect(
    within(pane())
      .getAllByRole('heading')
      .map((h) => h.tagName),
  ).toEqual(['H2', 'H3', 'H3'])
})

test('[web-content-items/R1-S19] The Russian position line reads as in the spec', async () => {
  await i18next.changeLanguage('ru')
  render(<EditorPane view={shown({ partTitle: 'Лексика' })} />)
  expect(screen.getByText('Элемент 2 из 3 в части «Лексика»')).toBeTruthy()
  expect(
    screen.getByRole('region', { name: ru.items.editor.label }),
  ).toBeTruthy()
})

test('[web-content-items/R1-S20] An item with no title is headed by its type name, in en and ru, an unknown type as "Other item"', async () => {
  const { rerender } = render(<EditorPane view={shown()} />)
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Theory')
  rerender(
    <EditorPane
      view={shown({ item: item({ type: 'unregistered-type', payload: {} }) })}
    />,
  )
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
    'Other item',
  )
  await i18next.changeLanguage('ru')
  rerender(<EditorPane view={shown()} />)
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Теория')
  rerender(
    <EditorPane view={shown({ item: item({ title: 'Приветствие' }) })} />,
  )
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
    'Приветствие',
  )
})

test('[web-content-items/R1-S21] A 200-letter title and a long word are in the heading whole, with the position line after it', () => {
  const long = 'ы'.repeat(200)
  render(<EditorPane view={shown({ item: item({ title: long }) })} />)
  const heading = screen.getByRole('heading', { level: 2 })
  expect(heading.textContent).toBe(long)
  expect(heading.nextElementSibling!.textContent).toBe(
    'Item 2 of 3 in “Vocabulary”',
  )
})

test('[web-content-items/R1-S22] The Title field, the textarea and the preview box carry the content language, the labels and the footer the UI language', () => {
  render(
    <EditorPane
      view={shown({
        lang: 'ru',
        item: item({
          title: 'Приветствие',
          payload: { text: '**bold** and <script>x</script> $x^2$' },
        }),
      })}
    />,
  )
  const title = within(pane()).getByRole('textbox', {
    name: en.items.editor.titleLabel,
  })
  const text = within(pane()).getByRole('textbox', {
    name: en.items.theory.textLabel,
  }) as HTMLTextAreaElement
  expect(title.getAttribute('lang')).toBe('ru')
  expect(text.getAttribute('lang')).toBe('ru')
  // the text is edited as written: nothing in it is rendered or run
  expect(text.value).toBe('**bold** and <script>x</script> $x^2$')
  const form = text.closest('form')!
  expect(form.querySelector('strong, script, .katex')).toBeNull()
  // the root of the "How students see it" box carries the content language, and so does the
  // View's renderer, which draws the text as safe content: bold, the formula, no script
  const heading = within(pane()).getByRole('heading', {
    level: 3,
    name: en.items.editor.preview.heading,
  })
  const box = heading.parentElement!.nextElementSibling as HTMLElement
  expect(box.getAttribute('lang')).toBe('ru')
  const rendered = box.firstElementChild as HTMLElement
  expect(rendered.getAttribute('lang')).toBe('ru')
  expect(box.querySelector('strong')!.textContent).toBe('bold')
  expect(box.querySelector('.katex')).not.toBeNull()
  expect(box.querySelector('script')).toBeNull()
  expect(box.textContent).toContain('<script>x</script>')
  expect(box.querySelector('input, textarea, select')).toBeNull()
  // nothing else in the pane carries a language of its own: the labels, the footer and the
  // preview heading carry the UI language of the page
  const hint = within(pane()).getByRole('textbox', {
    name: en.items.answering.hint,
  })
  expect([...pane().querySelectorAll('[lang]')]).toEqual([
    title,
    text,
    hint,
    box,
    rendered,
  ])
})

test('[web-content-items/R1-S19] A Markdown heading of the text stays raw in the textarea and is placed in the box from level 4, under the h2 and the preview h3', () => {
  render(
    <EditorPane view={shown({ item: item({ payload: { text: '# Top' } }) })} />,
  )
  expect(
    (
      screen.getByRole('textbox', {
        name: en.items.theory.textLabel,
      }) as HTMLTextAreaElement
    ).value,
  ).toBe('# Top')
  expect(
    screen.getAllByRole('heading').map((h) => [h.tagName, h.textContent]),
  ).toEqual([
    ['H2', 'Theory'],
    ['H3', en.items.answering.headingHint],
    ['H3', en.items.editor.preview.heading],
    ['H4', 'Top'],
  ])
})

test('[web-content-items/R1-S4] An item of an unknown type shows its head alone, with no box', () => {
  render(
    <EditorPane
      view={shown({
        item: item({ type: 'unregistered-type', payload: { text: 'x' } }),
      })}
    />,
  )
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
    'Other item',
  )
  expect(pane().querySelector('[lang]')).toBeNull()
  expect(screen.queryByText('x')).toBeNull()
})

test('[web-content-items/R1-S31] While the id is unresolved the pane shows the muted "Loading…" and no head', () => {
  render(<EditorPane view={{ kind: 'loading' }} />)
  expect(within(pane()).getByText(en.ui.loading)).toBeTruthy()
  expect(within(pane()).queryByRole('heading')).toBeNull()
})

test('[web-content-items/R3-S1] The head holds "Up", "Down", "Delete" and "Move" in that order, named with the title', () => {
  render(<EditorPane view={shown({ item: item({ title: 'Greetings' }) })} />)
  const buttons = headButtons()
  expect(buttons.map((b) => b.textContent)).toEqual([
    'Up',
    'Down',
    'Delete',
    'Move',
  ])
  expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
    'Up: Greetings',
    'Down: Greetings',
    'Delete: Greetings',
    'Move: Greetings',
  ])
  // an item with no title is named by its type name
  cleanup()
  render(<EditorPane view={shown()} />)
  expect(headButtons().map((b) => b.getAttribute('aria-label'))).toEqual([
    'Up: Theory',
    'Down: Theory',
    'Delete: Theory',
    'Move: Theory',
  ])
})

test('[web-content-items/R3-S1] The Russian head reads «Вверх», «Вниз», «Удалить» and «Переместить»', async () => {
  await i18next.changeLanguage('ru')
  const { container } = render(<EditorPane view={shown()} />)
  expect(
    within(container)
      .getAllByRole('button')
      .filter((b) => !b.closest('form'))
      .map((b) => [b.textContent, b.getAttribute('aria-label')]),
  ).toEqual([
    [ru.items.move.up, `${ru.items.move.up}: ${ru.items.types.theory.full}`],
    [
      ru.items.move.down,
      `${ru.items.move.down}: ${ru.items.types.theory.full}`,
    ],
    [
      ru.items.delete.action,
      `${ru.items.delete.action}: ${ru.items.types.theory.full}`,
    ],
    [
      ru.items.move.action,
      `${ru.items.move.action}: ${ru.items.types.theory.full}`,
    ],
  ])
})

test('[web-content-items/R3-S32] Every saved item\'s head shows an enabled "Move": first, last, only and "Other"', () => {
  const saved = [
    { position: 1, total: 3 },
    { position: 3, total: 3 },
    { position: 1, total: 1 },
    { item: item({ type: 'unregistered-type', payload: { text: 'x' } }) },
  ]
  for (const overrides of saved) {
    render(<EditorPane view={shown(overrides)} />)
    const move = within(pane()).getByRole('button', { name: /^Move: / })
    expect(move.textContent).toBe('Move')
    expect((move as HTMLButtonElement).disabled).toBe(false)
    cleanup()
  }
})

test('[web-content-items/R3-S32] A draft\'s head and the loading pane show no "Move"', () => {
  // the control: the same item, saved, has it
  const { rerender } = render(<EditorPane view={shown()} />)
  expect(within(pane()).queryByRole('button', { name: /^Move/ })).not.toBeNull()

  rerender(<EditorPane view={shown({ draftNumber: 1 })} />)
  expect(within(pane()).queryByRole('button', { name: /^Move/ })).toBeNull()

  rerender(<EditorPane view={{ kind: 'loading' }} />)
  expect(within(pane()).queryByRole('button', { name: /^Move/ })).toBeNull()
  expect(within(pane()).queryByRole('heading')).toBeNull()
})

test('[web-content-items/R3-S5] "Up" is disabled on the first item, "Down" on the last, both on the only one', () => {
  const state = (position: number, total: number) => {
    cleanup()
    render(<EditorPane view={shown({ position, total })} />)
    return headButtons().map((b) => (b as HTMLButtonElement).disabled)
  }
  expect(state(1, 3)).toEqual([true, false, false, false])
  expect(state(2, 3)).toEqual([false, false, false, false])
  expect(state(3, 3)).toEqual([false, true, false, false])
  expect(state(1, 1)).toEqual([true, true, false, false])
})

// The "How students see it" box of the pane: what follows its h3.
const previewBox = () =>
  within(screen.getByRole('region')).getByRole('heading', {
    level: 3,
    name: /^(How students see it|Как это увидят ученики)$/,
  }).parentElement!.nextElementSibling as HTMLElement

// A view of the item `i2` whose draft holds `text`.
function typed(text: string, overrides: Partial<Item> = {}, resets = 0) {
  const shownItem = item(overrides)
  return shown({
    item: shownItem,
    draft: { ...draftOf(shownItem), payload: { text }, unsaved: true },
    resets,
  })
}

test('[web-content-items/R6-S10] The preview box of the item editor carries the sunken host marker', () => {
  render(<EditorPane view={typed('A paragraph with `code` in it.')} />)
  // the box that holds the rendered text, not the pane around it
  const box = previewBox()
  expect(box.getAttribute('data-surface')).toBe('sunken')
  expect(box.querySelector('code')).not.toBeNull()
})

test('[web-content-items/R8-S30] The box follows the draft after the pause, and never shows the text of the item before a switch or a reset', () => {
  vi.useFakeTimers()
  // given the pane of "Hello"
  const { rerender } = render(<EditorPane view={typed('Hello')} />)
  expect(previewBox().textContent).toBe('Hello')

  // when the draft changes key by key, 50 ms apart
  for (const text of ['Hello ', 'Hello *', 'Hello **b**']) {
    rerender(<EditorPane view={typed(text)} />)
    act(() => vi.advanceTimersByTime(50))
  }
  // then the box keeps "Hello" while the keys come
  expect(previewBox().textContent).toBe('Hello')
  // and shows the last draft 300 ms after the last change
  act(() => vi.advanceTimersByTime(249))
  expect(previewBox().textContent).toBe('Hello')
  act(() => vi.advanceTimersByTime(1))
  expect(previewBox().querySelector('strong')!.textContent).toBe('b')

  // and when another item is opened within the pause, its text shows at once, and the pending
  // update of the item before never reaches the box
  rerender(<EditorPane view={typed('Hello **b**!')} />)
  act(() => vi.advanceTimersByTime(100))
  rerender(<EditorPane view={typed('Goodbye', { id: 'i3', title: 'Other' })} />)
  expect(previewBox().textContent).toBe('Goodbye')
  act(() => vi.advanceTimersByTime(1000))
  expect(previewBox().textContent).toBe('Goodbye')

  // and when the draft is set back to the saved version within the pause (a confirmed Discard
  // or "Load saved version"), the saved text shows at once and the typed one never does
  rerender(
    <EditorPane view={typed('Goodbye, all', { id: 'i3', title: 'Other' })} />,
  )
  act(() => vi.advanceTimersByTime(100))
  rerender(
    <EditorPane view={typed('Goodbye', { id: 'i3', title: 'Other' }, 1)} />,
  )
  expect(previewBox().textContent).toBe('Goodbye')
  act(() => vi.advanceTimersByTime(1000))
  expect(previewBox().textContent).toBe('Goodbye')

  // and when the pane closes within the pause, nothing is left to update
  rerender(
    <EditorPane view={typed('Goodbye!', { id: 'i3', title: 'Other' }, 1)} />,
  )
  rerender(<EditorPane view={{ kind: 'prompt' }} />)
  act(() => vi.advanceTimersByTime(1000))
  expect(within(screen.getByRole('region')).queryByRole('heading')).toBeNull()
})

test('[web-content-items/R8-S30] A blank text shows the muted line in the UI language, in en and ru', async () => {
  for (const [language, line] of [
    ['en', en.items.editor.preview.empty],
    ['ru', ru.items.editor.preview.empty],
  ] as const) {
    await i18next.changeLanguage(language)
    for (const text of ['', '  \n\t ']) {
      cleanup()
      render(<EditorPane view={shown({ item: item({ payload: { text } }) })} />)
      const box = previewBox()
      const muted = within(box).getByText(line)
      expect(muted.tagName).toBe('P')
      expect(muted.getAttribute('lang')).toBe(language)
      expect(box.getAttribute('lang')).toBe('en')
      expect(box.querySelector('input, textarea, button')).toBeNull()
    }
  }
})

test('[web-content-items/R8-S33] The phone editor view shows the type name on a muted line above "How students see it"; the pane from 64rem does not', async () => {
  for (const [language, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await i18next.changeLanguage(language)
    cleanup()
    render(<EditorPane view={shown()} phone />)
    const heading = within(screen.getByRole('region')).getByRole('heading', {
      level: 3,
      name: bundle.items.editor.preview.heading,
    })
    const line = heading.previousElementSibling as HTMLElement
    expect(line.tagName).toBe('P')
    expect(line.textContent).toBe(bundle.items.types.theory.full)
    expect(line.getAttribute('tabindex')).toBeNull()
    // after the footer, in one column
    const footer = within(screen.getByRole('region'))
      .getByRole('button', { name: bundle.items.editor.save })
      .closest('footer')!
    expect(
      footer.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    cleanup()
    render(<EditorPane view={shown()} />)
    expect(
      within(screen.getByRole('region')).queryByText(
        bundle.items.types.theory.full,
        {
          selector: 'p',
        },
      ),
    ).toBeNull()
  }
})

test('[web-content-items/R8-S19] In the gone state the note reads "Unsaved changes" although the draft equals the saved version, with no check icon', () => {
  // given the gone state of an item whose draft was set back to the saved version (a confirmed
  // "Add item" discard) or never changed (a clean Save answered 404)
  render(<EditorPane view={shown({ gone: true })} />)

  // then the note is "Unsaved changes", not "Saved"
  expect(within(pane()).getByText(en.items.editor.note.unsaved)).toBeTruthy()
  expect(within(pane()).queryByText(en.items.editor.note.saved)).toBeNull()
})

test('[web-content-items/R10-S9] On the phone editor view a field that takes the focus is scrolled once, to the nearest edge; a button leaves the page alone', () => {
  const scroll = vi.fn()
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  try {
    // given the phone editor view
    render(<EditorPane view={shown()} phone />)
    const text = within(pane()).getByRole('textbox', { name: /text/i })

    // when a text field takes the focus
    act(() => text.focus())

    // then it is scrolled once to the nearest edge, which honours the tab bar and footer reserve
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(scroll.mock.contexts[0]).toBe(text)
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })

    // and a button taking the focus scrolls nothing
    scroll.mockClear()
    act(() =>
      within(pane())
        .getByRole('button', { name: en.items.editor.save })
        .focus(),
    )
    expect(scroll).not.toHaveBeenCalled()
  } finally {
    Element.prototype.scrollIntoView = original
  }
})

test('[web-content-items/R10-S9] A radio of a true/false item reveals its whole row: the label is scrolled, not the box', () => {
  const scroll = vi.fn()
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  try {
    const statements = item({
      type: 'true-false',
      payload: {
        allowNotStated: false,
        statements: [{ text: 'The sky is blue.', answer: 'true' }],
      },
    })
    render(<EditorPane view={shown({ item: statements })} phone />)
    const radio = within(pane()).getAllByRole('radio')[0]
    const row = radio.closest('label')
    expect(row).not.toBeNull()

    act(() => radio.focus())

    expect(scroll).toHaveBeenCalledTimes(1)
    expect(scroll.mock.contexts[0]).toBe(row)
  } finally {
    Element.prototype.scrollIntoView = original
  }
})

test('[web-content-items/R10-S9] A field that gets the focus back with the window is not scrolled again, and one that gets it later is', () => {
  const scroll = vi.fn()
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  try {
    render(<EditorPane view={shown()} phone />)
    const text = within(pane()).getByRole('textbox', { name: /text/i })
    act(() => text.focus())
    expect(scroll).toHaveBeenCalledTimes(1)
    scroll.mockClear()

    // the window loses the focus (the field still holds it), then the field is focused again
    act(() => {
      window.dispatchEvent(new Event('blur'))
      text.blur()
    })
    act(() => text.focus())
    expect(scroll).not.toHaveBeenCalled()

    // an ordinary blur and focus scrolls as before
    act(() => text.blur())
    act(() => text.focus())
    expect(scroll).toHaveBeenCalledTimes(1)

    // a press on the field after the window came back is not the window returning: it scrolls
    scroll.mockClear()
    act(() => {
      window.dispatchEvent(new Event('blur'))
      text.blur()
    })
    fireEvent.pointerDown(text)
    fireEvent.pointerUp(text)
    act(() => text.focus())
    expect(scroll).toHaveBeenCalledTimes(1)
  } finally {
    Element.prototype.scrollIntoView = original
  }
})

test('[web-content-items/R10-S9] A tab that is hidden counts as the window losing the focus: the field is not scrolled when it comes back', () => {
  const scroll = vi.fn()
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  const hidden = vi
    .spyOn(document, 'visibilityState', 'get')
    .mockReturnValue('hidden')
  const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  try {
    render(<EditorPane view={shown()} phone />)
    const text = within(pane()).getByRole('textbox', { name: /text/i })
    act(() => text.focus())
    scroll.mockClear()

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      text.blur()
    })
    act(() => text.focus())
    expect(scroll).not.toHaveBeenCalled()
  } finally {
    hidden.mockRestore()
    hasFocus.mockRestore()
    Element.prototype.scrollIntoView = original
  }
})

test('[web-content-items/R10-S9] A field that takes the focus on a pointer press is not scrolled before the click; after the release and for a key it is', () => {
  const scroll = vi.fn()
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  try {
    const statements = item({
      type: 'true-false',
      payload: {
        allowNotStated: false,
        statements: [{ text: 'The sky is blue.', answer: 'true' }],
      },
    })
    render(<EditorPane view={shown({ item: statements })} phone />)
    const radios = within(pane()).getAllByRole('radio')

    fireEvent.pointerDown(radios[0])
    act(() => radios[0].focus())
    expect(scroll).not.toHaveBeenCalled()
    // released outside the pane: the press is over
    fireEvent.pointerUp(document.body)

    act(() => radios[1].focus())
    expect(scroll).toHaveBeenCalledTimes(1)
    scroll.mockClear()

    // a cancelled press ends too
    fireEvent.pointerDown(radios[0])
    fireEvent.pointerCancel(document.body)
    act(() => radios[0].focus())
    expect(scroll).toHaveBeenCalledTimes(1)
  } finally {
    Element.prototype.scrollIntoView = original
  }
})

test('[web-content-items/R8-S41] From 64rem a focused field of the form column is scrolled to the nearest edge: the text and the hint', () => {
  const scroll = vi.fn()
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  try {
    // given the pane from 64rem
    render(<EditorPane view={shown()} />)
    for (const name of [/^text/i, /hint for students/i]) {
      const field = within(pane()).getByRole('textbox', { name })
      scroll.mockClear()

      // when the field takes the focus
      act(() => field.focus())

      // then it is scrolled once, to the nearest edge
      expect(scroll).toHaveBeenCalledTimes(1)
      expect(scroll.mock.contexts[0]).toBe(field)
      expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })
    }
  } finally {
    Element.prototype.scrollIntoView = original
  }
})

test('[web-content-items/R8-S41] From 64rem a gap input in "How students see it" that takes the focus scrolls nothing', () => {
  const scroll = vi.fn()
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  try {
    // given the pane from 64rem with a gap-fill item
    const gapFill = item({
      type: 'gap-fill',
      payload: {
        segments: [
          { type: 'text', text: 'My name ' },
          { type: 'gap', answers: ['is'] },
        ],
      },
    })
    render(<EditorPane view={shown({ item: gapFill })} />)
    const gap = within(pane()).getByRole('textbox', { name: 'Gap 1' })

    // when the gap input of the preview takes the focus
    act(() => gap.focus())

    // then nothing is scrolled
    expect(document.activeElement).toBe(gap)
    expect(scroll).not.toHaveBeenCalled()
  } finally {
    Element.prototype.scrollIntoView = original
  }
})

test('[web-content-items/R8-S41] From 64rem a pointer press on a field scrolls nothing when it takes the focus', () => {
  const scroll = vi.fn()
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  try {
    render(<EditorPane view={shown()} />)
    const text = within(pane()).getByRole('textbox', { name: /^text/i })

    // when the field takes the focus of a pointer press
    fireEvent.pointerDown(text)
    act(() => text.focus())

    // then nothing is scrolled
    expect(scroll).not.toHaveBeenCalled()

    // and once the press is released outside the column, the next focus scrolls again
    fireEvent.pointerUp(document.body)
    act(() =>
      within(pane())
        .getByRole('textbox', { name: /hint for students/i })
        .focus(),
    )
    expect(scroll).toHaveBeenCalledTimes(1)
  } finally {
    Element.prototype.scrollIntoView = original
  }
})

test('A held focus whose control is gone from a pane with no Title field goes to the heading', () => {
  // given a held focus on a control the pane does not have; a type with no entry has no form
  const held = {
    current: { itemId: 'i2', control: undefined },
  }

  // when the pane is mounted with focus on the page
  render(
    <EditorPane
      view={shown({ item: item({ type: 'unknown-type' }) })}
      heldFocusRef={held}
    />,
  )

  // then
  expect(document.activeElement).toBe(
    within(pane()).getByRole('heading', { level: 2 }),
  )
})

// The pane leaves the page with focus in its Title field, as when the window crosses 64rem.
function leaveFromTitle() {
  const held = { current: undefined }
  const first = render(<EditorPane view={shown()} heldFocusRef={held} />)
  within(pane())
    .getByRole('textbox', { name: en.items.editor.titleLabel })
    .focus()
  first.unmount()
  return held
}

test('A held focus is not restored in the pane of another item', () => {
  // given a focus held by the pane of the item i2
  const held = leaveFromTitle()

  // when the pane is mounted with another item and focus on the page
  render(
    <EditorPane
      view={shown({ item: item({ id: 'i9' }) })}
      heldFocusRef={held}
    />,
  )

  // then
  expect(document.activeElement).toBe(document.body)
})

test('A held focus is not restored over a focused control outside the pane', () => {
  // given a focus held by the pane, and focus then moved to a control of the page
  const held = leaveFromTitle()
  const outside = document.body.appendChild(document.createElement('button'))
  outside.focus()

  // when the pane is mounted with the same item
  render(<EditorPane view={shown()} heldFocusRef={held} />)

  // then
  expect(document.activeElement).toBe(outside)
  outside.remove()
})

test('A hidden item has a text-only badge under the position line and a line under "How students see it"', () => {
  const hidden = item({ teacherOnly: true })
  // the badge's words, not those of the checkbox's label
  const badgeOnly = { ignore: 'label span' }
  const { rerender } = render(<EditorPane view={shown({ item: hidden })} />)
  const badge = within(pane()).getByText(en.items.hidden.label, badgeOnly)
  const position = within(pane()).getByText('Item 2 of 3 in “Vocabulary”')
  expect(position.nextElementSibling!.contains(badge)).toBe(true)
  expect(position.nextElementSibling!.querySelector('svg')).toBeNull()
  expect(within(pane()).getByText(en.items.hidden.preview)).toBeTruthy()

  // none for an item that is not hidden
  rerender(<EditorPane view={shown()} />)
  expect(
    within(pane()).queryByText(en.items.hidden.label, badgeOnly),
  ).toBeNull()
  expect(within(pane()).queryByText(en.items.hidden.preview)).toBeNull()

  // and none in the gone state
  rerender(<EditorPane view={shown({ item: hidden, gone: true })} />)
  expect(
    within(pane()).queryByText(en.items.hidden.label, badgeOnly),
  ).toBeNull()
  expect(within(pane()).queryByText(en.items.hidden.preview)).toBeNull()
})
