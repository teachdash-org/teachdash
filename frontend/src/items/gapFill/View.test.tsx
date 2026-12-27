import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import type { FunctionComponent } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import type { ViewProps } from '../registry'
import { gapFillEntry, type GapFillContent } from './entry'

// The gap-fill View, the "How students see it" box (web-content-items R11-S1, R11-S2, R11-S3,
// R11-S5, R30-S9), over the application's registry on the lesson page with `fetch` stubs. The computed
// sizes of R11-S1 and R11-S4 are in `e2e/itemGapFill.spec.ts`.

const fetchMock = vi.fn()

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
type Seg = Record<string, unknown>
const text = (value: string): Seg => ({ type: 'text', text: value })
const gap = (...answers: string[]): Seg => ({ type: 'gap', answers })

function itemOf(id: string, segments: unknown[], position = 1) {
  return {
    id,
    type: 'gap-fill',
    title: null,
    payload: { segments },
    position,
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

function backend(
  items: unknown[],
  targetLanguage: string | null = null,
  extra: Record<string, () => Response> = {},
) {
  const all: Record<string, () => Response> = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    [`GET ${itemsPath}`]: () => json(items),
    ...extra,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const handler = all[key]
    return Promise.resolve(
      handler
        ? handler()
        : new Response(JSON.stringify({ status: 404, code: 'NOT_FOUND' }), {
            status: 404,
            headers: { 'Content-Type': 'application/problem+json' },
          }),
    )
  })
}

const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][]).filter(
    ([, init]) => init?.method && init.method !== 'GET',
  )

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const bundle = () => (i18next.language === 'ru' ? ru : en)
const textArea = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.gapFill.label,
  }) as HTMLTextAreaElement
const gapLabel = (n: number) =>
  bundle().items.gapFill.gapLabel.replace('{{number}}', String(n))
const gapInput = (n: number) =>
  within(pane()).getByRole('textbox', {
    name: gapLabel(n),
  }) as HTMLInputElement
const gapInputs = () =>
  (within(pane()).queryAllByRole('textbox') as HTMLInputElement[]).filter(
    (box) => box.tagName === 'INPUT' && box.closest('form') === null,
  )
const box = () => gapInput(1).closest('p')!.parentElement as HTMLElement
const note = () =>
  within(pane())
    .getByRole('button', { name: bundle().items.editor.save })
    .closest('footer')!.lastElementChild as HTMLElement

async function openSaved(
  segments: unknown[],
  targetLanguage: string | null = null,
) {
  backend([itemOf('g1', segments)], targetLanguage)
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=g1']}>
      <App />
    </MemoryRouter>,
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: bundle().items.gapFill.label })
}

const dogs = [
  text('I have a '),
  gap('kitty', 'cat'),
  text(' and a '),
  gap('dog'),
  text('.'),
]
const type = (value: string) =>
  fireEvent.change(textArea(), { target: { value } })
const typeInto = (n: number, value: string) =>
  fireEvent.change(gapInput(n), { target: { value } })

test.each([
  {
    ui: 'en',
    target: null,
    segments: dogs,
    plain: 'I have a  and a .',
    lang: 'en',
  },
  {
    ui: 'ru',
    target: 'ru',
    segments: [text('У меня есть '), gap('котёнок'), text('.')],
    plain: 'У меня есть .',
    lang: 'ru',
  },
])(
  '[web-content-items/R11-S1] The preview shows the text with one answer input per gap, UI language $ui',
  async ({ ui, target, segments, plain, lang }) => {
    // given a selected gap-fill item, in a Russian course and UI in the second run
    await i18next.changeLanguage(ui)
    await openSaved(segments, target)
    await waitFor(() => expect(gapInputs().length).toBeGreaterThan(0))

    // when the box is shown and the teacher types into the inputs
    const inputs = gapInputs()
    expect(inputs).toHaveLength(segments.filter((s) => s.type === 'gap').length)
    typeInto(1, 'puppy')
    if (inputs.length > 1) typeInto(2, 'x')
    const note0 = note().textContent

    // then the box holds the text and native text inputs "Gap n" with the attributes
    expect(box().textContent).toBe(plain)
    expect(box().getAttribute('lang')).toBe(lang)
    inputs.forEach((input, index) => {
      expect(input.type).toBe('text')
      expect(input.getAttribute('aria-label')).toBe(gapLabel(index + 1))
      expect(input.autocomplete).toBe('off')
      expect(input.getAttribute('autocapitalize')).toBe('off')
      expect(input.getAttribute('autocorrect')).toBe('off')
      expect(input.getAttribute('spellcheck')).toBe('false')
    })

    // and no accepted answer appears anywhere in the box
    const answers = segments.flatMap((s) => (s.answers as string[]) ?? [])
    for (const answer of answers) {
      expect(box().innerHTML).not.toContain(answer)
    }

    // and the typed values stay, nothing is sent, no result, no check button, no draft change
    expect(gapInput(1).value).toBe('puppy')
    if (inputs.length > 1) expect(gapInput(2).value).toBe('x')
    expect(within(box()).queryByRole('button')).toBeNull()
    expect(within(box()).queryByRole('alert')).toBeNull()
    expect(writes()).toEqual([])
    expect(note().textContent).toBe(note0)

    // and Enter in an input does nothing
    fireEvent.keyDown(gapInput(1), { key: 'Enter' })
    expect(writes()).toEqual([])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(gapInput(1).value).toBe('puppy')
  },
)

test('[web-content-items/R11-S1] The text keeps its line breaks and spaces and the box has no answer props', async () => {
  const view = vi.spyOn(
    gapFillEntry as {
      View: FunctionComponent<ViewProps<GapFillContent, string[]>>
    },
    'View',
  )
  await openSaved([text('Line one\n  Line two '), gap('a'), text('\nEnd')])
  await waitFor(() => expect(gapInputs()).toHaveLength(1))
  expect(box().textContent).toBe('Line one\n  Line two \nEnd')
  expect(gapInput(1).disabled).toBe(false)

  expect(view).toHaveBeenCalled()
  for (const [props] of view.mock.calls) {
    expect(Object.keys(props).sort()).toEqual(['content', 'lang'])
    expect(props.lang).toBe('en')
    expect(props.content).toEqual({
      segments: [
        { type: 'text', text: 'Line one\n  Line two ' },
        { type: 'gap' },
        { type: 'text', text: '\nEnd' },
      ],
    })
  }
})

test('[web-content-items/R11-S2] An item with no segments shows the muted line, a text with no gap shows no input', async () => {
  // given a saved item of {segments: []}
  await openSaved([])
  // when the preview is shown
  // then the box holds the muted line and no input
  await waitFor(() =>
    expect(
      within(pane()).getByText(en.items.editor.preview.empty),
    ).toBeTruthy(),
  )
  expect(gapInputs()).toHaveLength(0)

  // and in a second run a text with no gap shows the text and no input
  cleanup()
  await openSaved([text('Only text')])
  await waitFor(() =>
    expect(
      within(pane())
        .getAllByText('Only text')
        // the text segment stands in a span of its own inside the paragraph
        .some((el) => el.closest('p')?.textContent === 'Only text'),
    ).toBe(true),
  )
  expect(gapInputs()).toHaveLength(0)
  expect(within(pane()).queryByText(en.items.editor.preview.empty)).toBeNull()
})

test('[web-content-items/R11-S2] The preview of a draft shows the muted line of R15-S2 and no box, whatever is typed', async () => {
  backend([])
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
      <App />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
      'button',
      {
        name: new RegExp(
          `${en.items.types.gapFill.description}|${ru.items.types.gapFill.description}`,
        ),
      },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: en.items.gapFill.label })
  type('I have a [kitty].')
  await new Promise((resolve) => setTimeout(resolve, 400))
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(gapInputs()).toHaveLength(0)
})

test('[web-content-items/R11-S3] The preview follows the typed text and keeps the typed answers by gap index', async () => {
  // given the item of R11-S1 with "puppy" typed into the first preview input
  await openSaved(dogs)
  await waitFor(() => expect(gapInputs()).toHaveLength(2))
  typeInto(1, 'puppy')

  // when the teacher adds a gap at the end of the markup
  type('I have a [kitty/cat] and a [dog]. [new]')
  // then after the preview delay three inputs show and "puppy" stays in "Gap 1"
  await waitFor(() => expect(gapInputs()).toHaveLength(3))
  expect(gapInput(1).value).toBe('puppy')
  expect(gapInput(3).value).toBe('')

  // and when a gap is added before the first one, the value stays with its index
  type('[new] I have a [kitty/cat] and a [dog]. [new]')
  await waitFor(() => expect(gapInputs()).toHaveLength(4))
  expect(gapInput(1).value).toBe('puppy')
  expect(gapInput(2).value).toBe('')
})

test('[web-content-items/R11-S3] "Load saved version" clears the typed answers', async () => {
  // given an item whose Save answers 409, with an answer typed and the text edited
  backend([itemOf('g1', dogs)], null, {
    [`PATCH ${itemsPath}/g1`]: () =>
      new Response(JSON.stringify({ status: 409, code: 'VERSION_CONFLICT' }), {
        status: 409,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
  })
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=g1']}>
      <App />
    </MemoryRouter>,
  )
  await waitFor(() => expect(gapInputs()).toHaveLength(2))
  typeInto(1, 'puppy')
  type('I have a [kitty/cat] and a [dog]. Edited')
  expect(gapInput(1).value).toBe('puppy')

  // when the teacher saves, gets the conflict and loads the saved version
  fireEvent.click(
    within(pane()).getByRole('button', { name: en.items.editor.save }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  // then the text is the saved one and the preview inputs are empty
  await waitFor(() =>
    expect(textArea().value).toBe('I have a [kitty/cat] and a [dog].'),
  )
  await waitFor(() => expect(gapInput(1).value).toBe(''))
})

test('[web-content-items/R11-S3] A confirmed Discard and another item clear the typed answers', async () => {
  // given two gap-fill items with an answer typed into the first and the text edited
  backend([
    itemOf('g1', dogs),
    itemOf('g2', [text('Another '), gap('one'), text('.')], 2),
  ])
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=g1']}>
      <App />
    </MemoryRouter>,
  )
  await waitFor(() => expect(gapInputs()).toHaveLength(2))
  typeInto(1, 'puppy')
  type('I have a [kitty/cat] and a [dog]. Edited')
  expect(gapInput(1).value).toBe('puppy')

  // when the teacher discards the changes and confirms
  fireEvent.click(
    within(pane()).getByRole('button', { name: en.items.editor.discard }),
  )
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
  // then the preview inputs are empty again
  await waitFor(() =>
    expect(textArea().value).toBe('I have a [kitty/cat] and a [dog].'),
  )
  await waitFor(() => expect(gapInput(1).value).toBe(''))

  // and opening another item, then the first again, shows empty inputs
  typeInto(2, 'bone')
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  fireEvent.click(rows[1])
  await waitFor(() =>
    expect(gapInput(1).getAttribute('aria-label')).toBe('Gap 1'),
  )
  await waitFor(() => expect(textArea().value).toBe('Another [one].'))
  expect(gapInput(1).value).toBe('')
  typeInto(1, 'two')
  fireEvent.click(rows[0])
  await waitFor(() =>
    expect(textArea().value).toBe('I have a [kitty/cat] and a [dog].'),
  )
  expect(gapInput(1).value).toBe('')
  expect(gapInput(2).value).toBe('')
})

test('[web-content-items/R11-S5] The order is the Title field, the text area, the checkbox, Save, Discard, then the inputs; Escape and Enter in an input do nothing', async () => {
  // given the item of R11-S1 in the editor
  await openSaved(dogs)
  await waitFor(() => expect(gapInputs()).toHaveLength(2))
  // Discard is enabled once the text changes
  type('I have a [kitty/cat] and a [dog]. ')

  // when the tabbable elements of the pane are listed in document order
  const tabbable = Array.from(
    pane().querySelectorAll<HTMLElement>(
      'input, textarea, button, select, [tabindex]',
    ),
  ).filter((el) => !(el as HTMLButtonElement).disabled && el.tabIndex >= 0)
  const attempts = within(pane()).getByRole('combobox', {
    name: en.items.answering.attempts,
  })
  const hint = within(pane()).getByRole('textbox', {
    name: en.items.answering.hint,
  })
  const order = tabbable.map((el) => {
    if (el === textArea()) return 'text'
    if (el === attempts) return 'attempts'
    if (el === hint) return 'hint'
    if (el.getAttribute('aria-label')?.startsWith('Gap')) {
      return el.getAttribute('aria-label')
    }
    if (el.tagName === 'BUTTON') return el.textContent
    // the head's checkbox (web-content-items R23) stands before the Title field, the one of R30
    // after the text area
    if (el.getAttribute('type') === 'checkbox') return 'checkbox'
    return el.tagName === 'INPUT' ? 'title' : el.tagName
  })
  // then it is: Title, the text area, the checkbox, Save, Discard, the number of attempts, the
  // hint and its button, then Gap 1, Gap 2 (no positive tabindex)
  const start = order.indexOf('title')
  expect(order.slice(start)).toEqual([
    'title',
    'text',
    'checkbox',
    en.items.editor.save,
    en.items.editor.discard,
    'attempts',
    'hint',
    en.items.answering.save,
    'Gap 1',
    'Gap 2',
  ])
  expect(tabbable.every((el) => el.tabIndex === 0)).toBe(true)

  // and the preview inputs are outside the form, so Enter cannot submit it
  expect(gapInput(1).form).toBeNull()
  fireEvent.keyDown(gapInput(1), { key: 'Enter' })
  fireEvent.keyDown(gapInput(1), { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(writes()).toEqual([])
})

test('[web-content-items/R30-S9] Toggling "Ignore punctuation" does not change the preview', async () => {
  // given a saved item with two gaps and "puppy" typed into the first preview input
  const view = vi.spyOn(
    gapFillEntry as {
      View: FunctionComponent<ViewProps<GapFillContent, string[]>>
    },
    'View',
  )
  await openSaved(dogs)
  await waitFor(() => expect(gapInputs()).toHaveLength(2))
  typeInto(1, 'puppy')
  const shown = box().innerHTML
  const flag = () =>
    within(pane()).getByRole('checkbox', {
      name: en.items.gapFill.ignorePunctuation,
    }) as HTMLInputElement

  // when the teacher ticks and then unticks, and the preview delay passes each time
  for (const checked of [true, false]) {
    fireEvent.click(flag())
    expect(flag().checked).toBe(checked)
    await new Promise((resolve) => setTimeout(resolve, 400))

    // then the box holds the same text and inputs, with no note about punctuation
    expect(gapInput(1).value).toBe('puppy')
    expect(box().innerHTML).toBe(shown)
    expect(box().parentElement!.textContent).not.toMatch(/punctuation/i)
  }
  expect(writes()).toEqual([])

  // and the View's content, which `project` builds, holds no flag
  for (const [props] of view.mock.calls) {
    expect(props.content).not.toHaveProperty('ignorePunctuation')
  }
  expect(
    gapFillEntry.project!({ segments: dogs, ignorePunctuation: true }),
  ).not.toHaveProperty('ignorePunctuation')
})
