import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
  type PayloadErrors,
} from '../registry'
import { PhotoAnswerEditor } from './Editor'
import type { PhotoAnswerPayload } from './project'
import { photoAnswerEntry } from './entry'

// The Photo answer Editor (web-item-photo-answer R1-S3 to R1-S6; web-content-items R7-S20
// and R2-S33) over the application's registry through `ItemTypesContext`, with the
// backend answered by `fetch` stubs. The Editor is wrapped in a spy so the payload, the
// registered check and `onBusy` can be read.

const fetchMock = vi.fn()
const emitted: PhotoAnswerPayload[] = []
const checks: (PayloadErrors | null | undefined)[] = []
const busy = vi.fn()

function SpiedEditor(props: EditorProps<PhotoAnswerPayload>) {
  return (
    <PhotoAnswerEditor
      {...props}
      onBusy={(value) => {
        busy(value)
        props.onBusy(value)
      }}
      onChange={(payload) => {
        emitted.push(payload)
        props.onChange(payload)
      }}
      registerCheck={(check) =>
        props.registerCheck(
          check
            ? () => {
                const found = check()
                checks.push(found)
                return found
              }
            : null,
        )
      }
    />
  )
}

const spied: AnyItemTypeEntry = {
  ...photoAnswerEntry,
  Editor: SpiedEditor,
} as AnyItemTypeEntry
const spiedRegistry = ITEM_TYPES.map((type) =>
  type.code === spied.code ? spied : type,
)

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
  emitted.length = 0
  checks.length = 0
  busy.mockReset()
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
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const invalid = (errors: { field: string; code: string }[]) =>
  new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
const NBSP = '\u00a0'

function itemOf(payload: unknown, version = 1, id = 'v1') {
  return {
    id,
    type: 'photo-answer',
    title: null,
    payload,
    position: 1,
    version,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

type Route = (init?: RequestInit) => Response | Promise<Response>
const bodies: unknown[] = []

function backend(
  items: unknown[],
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
  const all: Record<string, Route> = {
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
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (init?.method && init.method !== 'GET' && init.body) {
      bodies.push(JSON.parse(String(init.body)))
    }
    const handler = all[key]
    return Promise.resolve(handler ? handler(init) : problem(404, 'NOT_FOUND'))
  })
  bodies.length = 0
}

// A Save that succeeds with the payload it was sent.
const savesAs: Route = (init) =>
  json(itemOf(JSON.parse(String(init?.body)).payload, 2))
const patch = `PATCH ${itemsPath}/v1`

const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .map(
      ([url, init]) =>
        `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`,
    )
    .filter((call) => !call.startsWith('GET '))
const sentPayload = (at = 0) => (bodies[at] as { payload: unknown }).payload

function open(
  query: string,
  registry: readonly AnyItemTypeEntry[] = spiedRegistry,
) {
  return render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const bundle = () => (i18next.language === 'ru' ? ru : en)
const tr = (key: string, values?: Record<string, unknown>) =>
  i18next.t(`items.photoAnswer.${key}`, values) as string
const field = (name: string) =>
  within(pane()).getByRole('textbox', { name }) as
    HTMLInputElement | HTMLTextAreaElement
const task = () => field(tr('promptLabel')) as HTMLTextAreaElement
const button = (name: string) =>
  within(pane()).getByRole('button', { name }) as HTMLButtonElement
const saveButton = () => button(bundle().items.editor.save)
const title = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.editor.titleLabel,
  }) as HTMLInputElement
const type = (target: HTMLElement, value: string) =>
  fireEvent.change(target, { target: { value } })
const touch = () => fireEvent.change(title(), { target: { value: 'Words' } })
const sent = (at = -1) => emitted.at(at) as Record<string, unknown>
const banner = () => within(pane()).queryByRole('alert')

async function press() {
  saveButton().focus()
  fireEvent.click(saveButton())
}

// The message under a field: the described-by element that carries the alert icon.
const messageOf = (target: HTMLElement) => {
  const ids = (target.getAttribute('aria-describedby') ?? '').split(' ')
  const found = ids
    .map((id) => document.getElementById(id))
    .find((element) => element?.querySelector('svg'))
  return found ? found.textContent : null
}
const hintOf = (target: HTMLElement) => {
  const ids = (target.getAttribute('aria-describedby') ?? '').split(' ')
  return ids
    .map((id) => document.getElementById(id))
    .find((element) => element && !element.querySelector('svg'))?.textContent
}
const count = () =>
  within(pane()).getByRole('combobox', {
    name: tr('maxPhotosLabel'),
  }) as HTMLSelectElement
// The fields marked invalid, by name, in document order.
const marked = () =>
  (
    [
      ['prompt', task()],
      ['maxPhotos', count()],
    ] as const
  )
    .filter(([, element]) => element.getAttribute('aria-invalid') === 'true')
    .map(([name]) => name)

async function openSaved(
  payload: unknown,
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
  backend([itemOf(payload)], routes, targetLanguage)
  open('?item=v1')
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: tr('promptLabel') })
}

const SAVED = { prompt: 'Photograph it.', maxPhotos: 1 }
const rangeText = (ui: 'en' | 'ru') =>
  ui === 'ru'
    ? 'Выберите количество фотографий от 1 до 5.'
    : 'Choose a number of photos from 1 to 5.'
const optionsOf = (select: HTMLSelectElement) =>
  Array.from(select.options).map((option) => option.value)

// ---- R1-S3: the fields ---------------------------------------------------------------------

test.each([
  { ui: 'en' as const, width: 'wide' },
  { ui: 'ru' as const, width: 'wide' },
  { ui: 'en' as const, width: 'narrow' },
])(
  '[web-item-photo-answer/R1-S3] The Editor is a task area and a number-of-photos select, named and in order, UI language $ui, $width',
  async ({ ui, width }) => {
    await i18next.changeLanguage(ui)
    setWide(width === 'wide')
    await openSaved({ prompt: 'Photograph it.', maxPhotos: 3 }, {}, ui)
    expect(tr('promptLabel')).toBe(ui === 'ru' ? 'Задание' : 'Task')
    expect(tr('maxPhotosLabel')).toBe(
      ui === 'ru' ? 'Количество фотографий' : 'Number of photos',
    )
    // a native text area of six rows and a native select of 1 to 5 with the payload's number
    expect(task().tagName).toBe('TEXTAREA')
    expect(task().rows).toBe(6)
    expect(task().value).toBe('Photograph it.')
    expect(count().tagName).toBe('SELECT')
    expect(optionsOf(count())).toEqual(['1', '2', '3', '4', '5'])
    expect(count().value).toBe('3')
    // the hint describes the select
    expect(hintOf(count())).toBe(
      ui === 'ru'
        ? 'Наибольшее число фотографий, которое ученик может отправить, от 1 до 5.'
        : 'The most photos a student can send, from 1 to 5.',
    )
    // the order after the Title field: Task, Number of photos, then Save and Discard
    const controls = Array.from(
      pane().querySelectorAll<HTMLElement>('input, textarea, select, button'),
    ).filter((element) => !element.hasAttribute('disabled'))
    const order = [title(), task(), count(), saveButton()].map((element) =>
      controls.indexOf(element),
    )
    expect(order.every((at) => at >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(
      saveButton().compareDocumentPosition(
        button(bundle().items.editor.discard),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // no upload control, no `onBusy`, Enter in the text area is not stopped, nothing emitted
    expect(pane().querySelector('input[type="file"]')).toBeNull()
    expect(fireEvent.keyDown(task(), { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(task(), { key: 'Tab' })).toBe(true)
    expect(busy).not.toHaveBeenCalled()
    expect(emitted).toEqual([])
  },
)

// ---- R1-S4: the payload emitted -------------------------------------------------------------

function Resync({
  payload,
  onChange,
}: {
  payload: PhotoAnswerPayload
  onChange: (payload: PhotoAnswerPayload) => void
}) {
  return (
    <PhotoAnswerEditor
      payload={payload}
      onChange={onChange}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
}

test('[web-item-photo-answer/R1-S4] Choosing a number emits the payload as chosen, mounting emits nothing', async () => {
  await openSaved(SAVED)
  expect(emitted).toEqual([])

  type(task(), 'Photograph it. now')
  expect(sent()).toEqual({ prompt: 'Photograph it. now', maxPhotos: 1 })
  // the task as typed, never trimmed
  type(task(), '  Photograph it.  ')
  expect(sent().prompt).toBe('  Photograph it.  ')
  // the number is a JSON number, not the string "3"
  type(count(), '3')
  expect(sent()).toEqual({ prompt: '  Photograph it.  ', maxPhotos: 3 })
  expect(sent().maxPhotos).toBe(3)
  expect(count().value).toBe('3')
  expect(writes()).toEqual([])
})

test('[web-item-photo-answer/R1-S4] A payload that equals the fields keeps them as typed, one that differs is shown, a value no select shows is an empty option', () => {
  const onChange = vi.fn()
  const view = render(
    <Resync payload={{ prompt: 'A', maxPhotos: 2 }} onChange={onChange} />,
  )
  const area = () =>
    screen.getByRole('textbox', {
      name: tr('promptLabel'),
    }) as HTMLTextAreaElement
  const select = () =>
    screen.getByRole('combobox', {
      name: tr('maxPhotosLabel'),
    }) as HTMLSelectElement
  type(area(), 'A  ')
  expect(onChange).toHaveBeenLastCalledWith({ prompt: 'A  ', maxPhotos: 2 })
  // the payload as it was emitted: the same, so the field keeps what was typed
  view.rerender(
    <Resync payload={{ prompt: 'A  ', maxPhotos: 2 }} onChange={onChange} />,
  )
  expect(area().value).toBe('A  ')
  // another payload: the fields are rewritten
  view.rerender(
    <Resync payload={{ prompt: 'Other', maxPhotos: 5 }} onChange={onChange} />,
  )
  expect(area().value).toBe('Other')
  expect(select().value).toBe('5')
  expect(optionsOf(select())).toEqual(['1', '2', '3', '4', '5'])
  // no integer from 1 to 5: a leading empty option is chosen, never a number the payload lacks
  for (const maxPhotos of [undefined, null, 0, 6, 2.5, '3', true]) {
    view.rerender(
      <Resync payload={{ prompt: 'x', maxPhotos }} onChange={onChange} />,
    )
    expect(select().value, String(maxPhotos)).toBe('')
    expect(optionsOf(select())).toEqual(['', '1', '2', '3', '4', '5'])
  }
  // a payload of another shape settles on an empty task and does not loop
  view.rerender(<Resync payload={{ prompt: 5 }} onChange={onChange} />)
  expect(area().value).toBe('')
})

test('[web-item-photo-answer/R1-S4] A task typed over a payload with no valid number emits the number as held', () => {
  const onChange = vi.fn()
  render(<Resync payload={{ prompt: 'A', maxPhotos: 6 }} onChange={onChange} />)
  type(screen.getByRole('textbox', { name: tr('promptLabel') }), 'AB')
  expect(onChange).toHaveBeenLastCalledWith({ prompt: 'AB', maxPhotos: 6 })
})

test('[web-item-photo-answer/R1-S4] Discard shows the saved payload again', async () => {
  await openSaved(SAVED)
  type(task(), '')
  type(count(), '4')
  fireEvent.click(button(bundle().items.editor.discard))
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(task().value).toBe('Photograph it.'))
  expect(count().value).toBe('1')
})

// ---- R1-S5: the check ----------------------------------------------------------------------

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-photo-answer/R1-S5] A blank task stops the Save, the Task field is marked and focused, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved(SAVED)
    type(task(), ' \n ')
    await press()
    await waitFor(() => expect(marked()).toEqual(['prompt']))
    expect(checks.at(-1)).toEqual({ 'payload.prompt': ['REQUIRED'] })
    expect(writes()).toEqual([])
    expect(messageOf(task())).toBe(
      ui === 'ru' ? 'Введите задание.' : 'Enter the task.',
    )
    expect(task().getAttribute('aria-describedby')).not.toBeNull()
    expect(banner()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(task()))
    expect(saveButton().textContent).toBe(bundle().items.editor.save)
    expect((saveButton() as HTMLButtonElement).disabled).toBe(false)
    // the message stays while the teacher types
    type(task(), 'Photograph it.')
    expect(messageOf(task())).not.toBeNull()
    expect(task().getAttribute('aria-invalid')).toBe('true')
  },
)

test.each([
  { value: undefined, code: 'REQUIRED' },
  { value: null, code: 'REQUIRED' },
  { value: 0, code: 'INVALID_FORMAT' },
  { value: 6, code: 'INVALID_FORMAT' },
  { value: 2.5, code: 'INVALID_TYPE' },
  { value: '3', code: 'INVALID_TYPE' },
  { value: true, code: 'INVALID_TYPE' },
])(
  '[web-item-photo-answer/R1-S5] The number $value is refused with $code, the select is marked, focus on it, no request',
  async ({ value, code }) => {
    for (const ui of ['en', 'ru'] as const) {
      await i18next.changeLanguage(ui)
      await openSaved(
        value === undefined
          ? { prompt: 'Photograph it.' }
          : { prompt: 'Photograph it.', maxPhotos: value },
        { [patch]: savesAs },
      )
      type(task(), 'Photograph it. now')
      await press()
      await waitFor(() => expect(marked()).toEqual(['maxPhotos']))
      expect(checks.at(-1)).toEqual({ 'payload.maxPhotos': [code] })
      expect(messageOf(count())).toBe(
        code === 'REQUIRED'
          ? ui === 'ru'
            ? 'Выберите количество фотографий.'
            : 'Choose the number of photos.'
          : rangeText(ui),
      )
      await waitFor(() => expect(document.activeElement).toBe(count()))
      expect(writes()).toEqual([])
      cleanup()
    }
  },
)

test('[web-item-photo-answer/R1-S5] Both fields are marked at once and focus is on the topmost, a valid payload is sent, a long task is not checked', async () => {
  await openSaved({ prompt: 'x', maxPhotos: 6 })
  type(task(), '')
  await press()
  await waitFor(() => expect(marked()).toEqual(['prompt', 'maxPhotos']))
  expect(checks.at(-1)).toEqual({
    'payload.prompt': ['REQUIRED'],
    'payload.maxPhotos': ['INVALID_FORMAT'],
  })
  await waitFor(() => expect(document.activeElement).toBe(task()))
  cleanup()

  await openSaved(SAVED, { [patch]: savesAs })
  type(task(), 'x'.repeat(20001))
  type(count(), '5')
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(checks.at(-1)).toBeNull()
  expect(sentPayload()).toEqual({ prompt: 'x'.repeat(20001), maxPhotos: 5 })
  expect(marked()).toEqual([])
})

// ---- R1-S6: a backend 400 -------------------------------------------------------------------

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-photo-answer/R1-S6] A 400 at the task and the number marks both, no banner, focus on the task, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved(SAVED, {
      [patch]: () =>
        invalid([
          { field: 'payload.prompt', code: 'TOO_LONG' },
          { field: 'payload.maxPhotos', code: 'INVALID_FORMAT' },
        ]),
    })
    touch()
    await press()
    await waitFor(() => expect(marked()).toEqual(['prompt', 'maxPhotos']))
    const number = ui === 'ru' ? `20${NBSP}000` : '20,000'
    expect(messageOf(task())).toBe(
      ui === 'ru'
        ? `Задание длиннее ${number}${NBSP}символов. Сократите его.`
        : `The task is longer than ${number} characters. Shorten it.`,
    )
    expect(messageOf(count())).toBe(rangeText(ui))
    expect(banner()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(task()))
  },
)

const generic = (code: string) => i18next.t(`fieldErrors.${code}`) as string

test.each([
  { path: 'prompt', code: 'REQUIRED', ui: 'en' as const },
  { path: 'maxPhotos', code: 'REQUIRED', ui: 'en' as const },
  { path: 'maxPhotos', code: 'REQUIRED', ui: 'ru' as const },
  { path: 'maxPhotos', code: 'INVALID_TYPE', ui: 'en' as const },
  { path: 'maxPhotos', code: 'INVALID_TYPE', ui: 'ru' as const },
  { path: 'prompt', code: 'INVALID_TYPE', ui: 'en' as const },
])(
  '[web-item-photo-answer/R1-S6] A 400 with $code at $path is shown at its field, UI language $ui',
  async ({ path, code, ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved(SAVED, {
      [patch]: () => invalid([{ field: `payload.${path}`, code }]),
    })
    touch()
    await press()
    await waitFor(() => expect(marked()).toHaveLength(1))
    const target = path === 'prompt' ? task() : count()
    const expected =
      path === 'maxPhotos'
        ? code === 'REQUIRED'
          ? ui === 'ru'
            ? 'Выберите количество фотографий.'
            : 'Choose the number of photos.'
          : rangeText(ui)
        : code === 'REQUIRED'
          ? 'Enter the task.'
          : generic(code)
    expect(messageOf(target)).toBe(expected)
    expect(banner()).toBeNull()
  },
)

test('[web-item-photo-answer/R1-S6] The path payload adds the banner with focus on Save, a mixed case adds it to the marks', async () => {
  await openSaved(SAVED, {
    [patch]: () => invalid([{ field: 'payload', code: 'UNKNOWN_FIELD' }]),
  })
  touch()
  await press()
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(marked()).toEqual([])
  await waitFor(() => expect(document.activeElement).toBe(saveButton()))
  cleanup()

  await openSaved(SAVED, {
    [patch]: () =>
      invalid([
        { field: 'payload.prompt', code: 'TOO_LONG' },
        { field: 'payload.extra', code: 'UNKNOWN_FIELD' },
      ]),
  })
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['prompt']))
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
})

// ---- web-content-items R7-S20: the errors at the two payload paths --------------------------

test('[web-content-items/R7-S20] The Photo answer Editor receives the errors at its two payload paths', async () => {
  await openSaved(SAVED, {
    [patch]: () =>
      invalid([
        { field: 'payload.maxPhotos', code: 'INVALID_FORMAT' },
        { field: 'payload.prompt', code: 'TOO_LONG' },
      ]),
  })
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['prompt', 'maxPhotos']))
  expect(messageOf(task())).toContain('The task is longer than')
  expect(messageOf(count())).toBe(rangeText('en'))
  await waitFor(() => expect(document.activeElement).toBe(task()))
  expect(banner()).toBeNull()
  cleanup()

  await openSaved(SAVED, {
    [patch]: () =>
      invalid([
        { field: 'payload.prompt', code: 'REQUIRED' },
        { field: 'payload.extra', code: 'UNKNOWN_FIELD' },
      ]),
  })
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['prompt']))
  expect(messageOf(task())).toBe('Enter the task.')
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  await waitFor(() => expect(document.activeElement).toBe(task()))
})

// ---- web-content-items R2-S33: the pick -----------------------------------------------------

test.each([
  {
    ui: 'en' as const,
    name: 'Photo answer',
    prompt: 'Describe what students should photograph.',
  },
  {
    ui: 'ru' as const,
    name: 'Ответ фотографией',
    prompt: 'Опишите, что ученикам нужно сфотографировать.',
  },
])(
  '[web-content-items/R2-S33] Picking Photo answer creates the item at once with its starting payload, UI language $ui',
  async ({ ui, name, prompt }) => {
    await i18next.changeLanguage(ui)
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const created = itemOf({ prompt, maxPhotos: 1 }, 1, 'n1')
    backend([], {
      [`POST ${itemsPath}`]: async () => {
        await held
        return json(created, 201)
      },
    })
    open('', ITEM_TYPES)
    fireEvent.click(
      await screen.findByRole('button', { name: bundle().items.add }),
    )
    const buttons = within(
      screen.getByRole('list', { name: bundle().items.picker.label }),
    ).getAllByRole('button')
    // the last button of the picker, after "Voice recording"
    const entry = buttons.at(-1)!
    expect(entry.textContent).toContain(name)
    fireEvent.click(entry)
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      type: 'photo-answer',
      payload: { prompt, maxPhotos: 1 },
    })
    expect(entry.getAttribute('aria-busy')).toBe('true')
    expect(entry.textContent).toContain(bundle().items.adding)
    await act(async () => release())
    // the item is selected with the Title focused, and no draft opens
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(pane()).getByRole('textbox', {
          name: bundle().items.editor.titleLabel,
        }),
      ),
    )
    expect(screen.queryByText(bundle().items.draft.notSaved)).toBeNull()
    expect(writes()).toEqual([`POST ${itemsPath}`])
  },
)
