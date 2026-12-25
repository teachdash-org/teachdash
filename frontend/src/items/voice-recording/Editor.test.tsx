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
import { useState } from 'react'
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
import {
  VoiceRecordingEditor,
  type VoiceRecordingEditorPayload,
} from './Editor'
import { voiceRecordingEntry } from './entry'

// The Voice recording Editor (web-item-voice-recording R1-S3 to R1-S6, R1-S9; web-content-items
// R7-S19 and R2-S32) over the application's registry through `ItemTypesContext`, with the
// backend answered by `fetch` stubs. The Editor is wrapped in a spy so the payload, the
// registered check and `onBusy` can be read.

const fetchMock = vi.fn()
const emitted: VoiceRecordingEditorPayload[] = []
const checks: (PayloadErrors | null | undefined)[] = []
const busy = vi.fn()

function SpiedEditor(props: EditorProps<VoiceRecordingEditorPayload>) {
  return (
    <VoiceRecordingEditor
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
  ...voiceRecordingEntry,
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
    type: 'voice-recording',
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
  i18next.t(`items.voiceRecording.${key}`, values) as string
const field = (name: string) =>
  within(pane()).getByRole('textbox', { name }) as
    HTMLInputElement | HTMLTextAreaElement
const task = () => field(tr('promptLabel')) as HTMLTextAreaElement
const reading = () => field(tr('textLabel')) as HTMLTextAreaElement
const limit = () => field(tr('limitLabel')) as HTMLInputElement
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
// The fields marked invalid, by name, in document order.
const marked = () =>
  (
    [
      ['prompt', task()],
      ['text', reading()],
      ['limit', limit()],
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

const room = 'Describe your room.'
const SAVED = { prompt: 'Read.', text: 'The cat sat.', timeLimitSeconds: 60 }
const rangeText = (ui: 'en' | 'ru') =>
  ui === 'ru'
    ? 'Введите целое число секунд от 1 до 180.'
    : 'Enter a whole number of seconds from 1 to 180.'

// ---- R1-S3: the fields ---------------------------------------------------------------------

test.each([
  { ui: 'en' as const, width: 'wide' },
  { ui: 'ru' as const, width: 'wide' },
  { ui: 'en' as const, width: 'narrow' },
])(
  '[web-item-voice-recording/R1-S3] The Editor is a task area, a text area and a time-limit input, named and in order, UI language $ui, $width',
  async ({ ui, width }) => {
    await i18next.changeLanguage(ui)
    setWide(width === 'wide')
    await openSaved(SAVED, {}, ui)
    // the names
    expect(tr('promptLabel')).toBe(ui === 'ru' ? 'Задание' : 'Task')
    expect(tr('textLabel')).toBe(
      ui === 'ru'
        ? 'Текст для чтения вслух (необязательно)'
        : 'Text to read aloud (optional)',
    )
    expect(tr('limitLabel')).toBe(
      ui === 'ru' ? 'Лимит времени в секундах' : 'Time limit in seconds',
    )
    // two native text areas of six rows, a text input with a numeric keyboard
    expect(task().tagName).toBe('TEXTAREA')
    expect(reading().tagName).toBe('TEXTAREA')
    expect(task().rows).toBe(6)
    expect(reading().rows).toBe(6)
    expect(task().value).toBe('Read.')
    expect(reading().value).toBe('The cat sat.')
    expect(limit().tagName).toBe('INPUT')
    expect(limit().getAttribute('type')).toBe('text')
    expect(limit().getAttribute('inputmode')).toBe('numeric')
    expect(limit().value).toBe('60')
    // the hint describes the input
    expect(hintOf(limit())).toBe(
      ui === 'ru'
        ? `Целое число от 1 до 180 (до 3${NBSP}минут).`
        : 'A whole number from 1 to 180 (up to 3 minutes).',
    )
    // the order after the Title field: Task, Text, Time limit, then Save and Discard
    const controls = Array.from(
      pane().querySelectorAll<HTMLElement>('input, textarea, button'),
    ).filter(
      (element) => !element.hasAttribute('disabled') || element === limit(),
    )
    const names = controls.map(
      (element) => element.getAttribute('aria-label') ?? element.id,
    )
    const order = [title(), task(), reading(), limit(), saveButton()].map(
      (element) => controls.indexOf(element),
    )
    expect(
      order.every((at) => at >= 0),
      names.join(),
    ).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    const discard = button(bundle().items.editor.discard)
    expect(
      saveButton().compareDocumentPosition(discard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // no upload control, no `onBusy`, Enter in a text area is not stopped, nothing emitted
    expect(pane().querySelector('input[type="file"]')).toBeNull()
    expect(fireEvent.keyDown(task(), { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(reading(), { key: 'Tab' })).toBe(true)
    expect(busy).not.toHaveBeenCalled()
    expect(emitted).toEqual([])
  },
)

// ---- R1-S4: the payload emitted -------------------------------------------------------------

test('[web-item-voice-recording/R1-S4] Typing emits the payload as typed, mounting emits nothing', async () => {
  await openSaved(SAVED)
  expect(emitted).toEqual([])

  type(task(), 'Read. more')
  expect(sent()).toEqual({
    prompt: 'Read. more',
    text: 'The cat sat.',
    timeLimitSeconds: 60,
  })
  // the task as typed, never trimmed
  type(task(), '  Read.  ')
  expect(sent().prompt).toBe('  Read.  ')
  // a blank text leaves no key; a non-blank one goes as typed
  type(reading(), '')
  expect('text' in sent()).toBe(false)
  type(reading(), ' \n ')
  expect('text' in sent()).toBe(false)
  type(reading(), ' The dog. ')
  expect(sent().text).toBe(' The dog. ')
  // `007` is the number 7 and stays as typed in the field
  type(limit(), '007')
  expect(sent().timeLimitSeconds).toBe(7)
  expect(limit().value).toBe('007')
  // other text goes out as typed
  type(limit(), '7x')
  expect(sent().timeLimitSeconds).toBe('7x')
  expect(limit().value).toBe('7x')
  // blank leaves no key
  type(limit(), '')
  expect('timeLimitSeconds' in sent()).toBe(false)
  expect(writes()).toEqual([])
})

function Resync({
  payload,
  onChange,
}: {
  payload: VoiceRecordingEditorPayload
  onChange: (payload: VoiceRecordingEditorPayload) => void
}) {
  return (
    <VoiceRecordingEditor
      payload={payload}
      onChange={onChange}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
}

test('[web-item-voice-recording/R1-S4] A payload that equals the fields by their emitted form keeps them as typed, one that differs is shown', () => {
  const onChange = vi.fn()
  const view = render(
    <Resync
      payload={{ prompt: room, timeLimitSeconds: 7 }}
      onChange={onChange}
    />,
  )
  const seconds = () =>
    screen.getByRole('textbox', { name: tr('limitLabel') }) as HTMLInputElement
  const area = screen.getByRole('textbox', {
    name: tr('promptLabel'),
  }) as HTMLTextAreaElement
  type(seconds(), '007')
  expect(onChange).toHaveBeenLastCalledWith({
    prompt: room,
    timeLimitSeconds: 7,
  })
  // the payload as it was sent: `007` and 7 are the same, so the field keeps what was typed
  view.rerender(
    <Resync
      payload={{ prompt: room, timeLimitSeconds: 7 }}
      onChange={onChange}
    />,
  )
  expect(seconds().value).toBe('007')
  // another payload: the fields are rewritten, the inputs stay mounted
  view.rerender(
    <Resync
      payload={{ prompt: 'Other', text: 'T', timeLimitSeconds: 9 }}
      onChange={onChange}
    />,
  )
  expect(area.value).toBe('Other')
  expect(seconds().value).toBe('9')
  // a payload of another shape settles on empty fields and does not loop
  view.rerender(
    <Resync
      payload={{ prompt: 5, text: null, timeLimitSeconds: {} }}
      onChange={onChange}
    />,
  )
  expect(area.value).toBe('')
  expect(seconds().value).toBe('')
})

function Held() {
  const [payload, setPayload] = useState<VoiceRecordingEditorPayload>({
    prompt: room,
    timeLimitSeconds: 60,
  })
  return <Resync payload={payload} onChange={setPayload} />
}

test('[web-item-voice-recording/R1-S4] A very long digit string, whose payload value is Infinity, stays as typed', () => {
  render(<Held />)
  const seconds = screen.getByRole('textbox', {
    name: tr('limitLabel'),
  }) as HTMLInputElement
  const long = '9'.repeat(400)
  type(seconds, long)
  expect(seconds.value).toBe(long)
  type(seconds, '1' + '0'.repeat(30))
  expect(seconds.value).toBe('1' + '0'.repeat(30))
})

test('[web-item-voice-recording/R1-S4] Discard shows the saved payload again', async () => {
  await openSaved(SAVED)
  type(task(), '')
  type(limit(), 'abc')
  fireEvent.click(button(bundle().items.editor.discard))
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(task().value).toBe('Read.'))
  expect(limit().value).toBe('60')
})

// ---- R1-S5: the check ----------------------------------------------------------------------

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-voice-recording/R1-S5] A blank task and a limit of 181 stop the Save and both fields are marked at once, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved(SAVED)
    type(task(), ' \n ')
    type(limit(), '181')
    await press()
    await waitFor(() => expect(marked()).toEqual(['prompt', 'limit']))
    expect(checks.at(-1)).toEqual({
      'payload.prompt': ['REQUIRED'],
      'payload.timeLimitSeconds': ['INVALID_FORMAT'],
    })
    expect(writes()).toEqual([])
    expect(messageOf(task())).toBe(
      ui === 'ru' ? 'Введите задание.' : 'Enter the task.',
    )
    expect(messageOf(limit())).toBe(rangeText(ui))
    expect(banner()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(task()))
    expect(saveButton().textContent).toBe(bundle().items.editor.save)
    // the messages stay while the teacher types
    type(task(), 'Read.')
    expect(messageOf(task())).not.toBeNull()
    expect(task().getAttribute('aria-invalid')).toBe('true')
  },
)

test('[web-item-voice-recording/R1-S5] A blank limit is REQUIRED and "1.5" is INVALID_TYPE, and a blank text is not sent', async () => {
  await openSaved(SAVED, { [patch]: savesAs })
  type(limit(), '')
  await press()
  await waitFor(() => expect(marked()).toEqual(['limit']))
  expect(checks.at(-1)).toEqual({ 'payload.timeLimitSeconds': ['REQUIRED'] })
  expect(messageOf(limit())).toBe('Enter the time limit.')
  await waitFor(() => expect(document.activeElement).toBe(limit()))
  cleanup()

  await openSaved(SAVED)
  type(limit(), '1.5')
  await press()
  await waitFor(() => expect(marked()).toEqual(['limit']))
  expect(checks.at(-1)).toEqual({
    'payload.timeLimitSeconds': ['INVALID_TYPE'],
  })
  expect(messageOf(limit())).toBe(rangeText('en'))
  cleanup()

  await i18next.changeLanguage('ru')
  await openSaved(SAVED)
  type(limit(), '')
  await press()
  await waitFor(() => expect(marked()).toEqual(['limit']))
  expect(messageOf(limit())).toBe('Введите лимит времени.')
  cleanup()

  await i18next.changeLanguage('en')
  await openSaved(SAVED, { [patch]: savesAs })
  type(reading(), '  ')
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(checks.at(-1)).toBeNull()
  expect(sentPayload()).toEqual({ prompt: 'Read.', timeLimitSeconds: 60 })
  expect('text' in (sentPayload() as object)).toBe(false)
})

test('[web-item-voice-recording/R1-S5] The client checks no length: a very long task and text are sent', async () => {
  await openSaved(SAVED, { [patch]: savesAs })
  type(task(), 'x'.repeat(20001))
  type(reading(), 'y'.repeat(20001))
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(marked()).toEqual([])
})

// ---- R1-S6: a backend 400 -------------------------------------------------------------------

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-voice-recording/R1-S6] A 400 at the task and the text marks both, no banner, focus on the task, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved(SAVED, {
      [patch]: () =>
        invalid([
          { field: 'payload.prompt', code: 'TOO_LONG' },
          { field: 'payload.text', code: 'TOO_LONG' },
        ]),
    })
    touch()
    await press()
    await waitFor(() => expect(marked()).toEqual(['prompt', 'text']))
    const number = ui === 'ru' ? `20${NBSP}000` : '20,000'
    expect(messageOf(task())).toBe(
      ui === 'ru'
        ? `Задание длиннее ${number}${NBSP}символов. Сократите его.`
        : `The task is longer than ${number} characters. Shorten it.`,
    )
    expect(messageOf(reading())).toBe(
      ui === 'ru'
        ? `Текст для чтения вслух длиннее ${number}${NBSP}символов. Сократите его.`
        : `The text to read aloud is longer than ${number} characters. Shorten it.`,
    )
    expect(banner()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(task()))
  },
)

const generic = (code: string) => i18next.t(`fieldErrors.${code}`) as string

test.each([
  { path: 'prompt', code: 'REQUIRED', ui: 'en' as const },
  { path: 'timeLimitSeconds', code: 'INVALID_FORMAT', ui: 'en' as const },
  { path: 'timeLimitSeconds', code: 'INVALID_TYPE', ui: 'en' as const },
  { path: 'timeLimitSeconds', code: 'INVALID_TYPE', ui: 'ru' as const },
  { path: 'text', code: 'REQUIRED', ui: 'en' as const },
  { path: 'prompt', code: 'INVALID_TYPE', ui: 'en' as const },
])(
  '[web-item-voice-recording/R1-S6] A 400 with $code at $path is shown at its field, UI language $ui',
  async ({ path, code, ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved(SAVED, {
      [patch]: () => invalid([{ field: `payload.${path}`, code }]),
    })
    touch()
    await press()
    await waitFor(() => expect(marked()).toHaveLength(1))
    const target = {
      prompt: task(),
      text: reading(),
      timeLimitSeconds: limit(),
    }[path as 'prompt' | 'text' | 'timeLimitSeconds']
    const expected =
      path === 'timeLimitSeconds'
        ? rangeText(ui)
        : code === 'REQUIRED' && path === 'prompt'
          ? 'Enter the task.'
          : generic(code)
    expect(messageOf(target)).toBe(expected)
    expect(banner()).toBeNull()
  },
)

test('[web-item-voice-recording/R1-S6] The path payload adds the banner with focus on Save, a mixed case adds it to the marks', async () => {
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

// ---- R1-S9: the reading rule ----------------------------------------------------------------

test.each([
  ['0', 'INVALID_FORMAT'],
  ['181', 'INVALID_FORMAT'],
  ['99999999999999999999', 'INVALID_FORMAT'],
  ['9'.repeat(400), 'INVALID_FORMAT'],
  ['60 ', 'INVALID_TYPE'],
  [' 60', 'INVALID_TYPE'],
  ['-5', 'INVALID_TYPE'],
  ['1.5', 'INVALID_TYPE'],
  ['1e2', 'INVALID_TYPE'],
  ['６０', 'INVALID_TYPE'],
  ['٦٠', 'INVALID_TYPE'],
])(
  '[web-item-voice-recording/R1-S9] The limit "%s" is refused with %s, the range message in both languages and no request',
  async (value, code) => {
    for (const ui of ['en', 'ru'] as const) {
      await i18next.changeLanguage(ui)
      await openSaved(SAVED, { [patch]: savesAs })
      type(limit(), value)
      await press()
      await waitFor(() => expect(marked()).toEqual(['limit']))
      expect(checks.at(-1)).toEqual({ 'payload.timeLimitSeconds': [code] })
      expect(messageOf(limit())).toBe(rangeText(ui))
      expect(writes()).toEqual([])
      cleanup()
    }
  },
)

test.each([
  { value: '1', sent: 1 },
  { value: '180', sent: 180 },
  { value: '007', sent: 7 },
])(
  '[web-item-voice-recording/R1-S9] The limit "$value" is accepted and sent as $sent',
  async ({ value, sent: expected }) => {
    await openSaved(SAVED, { [patch]: savesAs })
    type(limit(), value)
    await press()
    await waitFor(() => expect(writes()).toEqual([patch]))
    expect(checks.at(-1)).toBeNull()
    expect((sentPayload() as Record<string, unknown>).timeLimitSeconds).toBe(
      expected,
    )
  },
)

test('[web-item-voice-recording/R1-S9] A digit is any of [0-9] only, never a Unicode digit, and reading a long string never throws', () => {
  const read = (value: string) => {
    const onChange = vi.fn()
    const view = render(
      <Resync
        payload={{ prompt: room, timeLimitSeconds: 90 }}
        onChange={onChange}
      />,
    )
    type(screen.getByRole('textbox', { name: tr('limitLabel') }), value)
    view.unmount()
    return onChange.mock.calls.at(-1)![0].timeLimitSeconds
  }
  expect(read('６０')).toBe('６０')
  expect(read('٦٠')).toBe('٦٠')
  expect(read('60')).toBe(60)
  expect(read('9'.repeat(400))).toBe(Infinity)
})

// ---- web-content-items R7-S19: the errors at the three payload paths ------------------------

test('[web-content-items/R7-S19] The Editor receives the errors at its three payload paths', async () => {
  await openSaved(SAVED, {
    [patch]: () =>
      invalid([
        { field: 'payload.timeLimitSeconds', code: 'INVALID_FORMAT' },
        { field: 'payload.prompt', code: 'TOO_LONG' },
      ]),
  })
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['prompt', 'limit']))
  expect(messageOf(task())).toContain('The task is longer than')
  expect(messageOf(limit())).toBe(rangeText('en'))
  await waitFor(() => expect(document.activeElement).toBe(task()))
  expect(banner()).toBeNull()
  cleanup()

  await openSaved(SAVED, {
    [patch]: () =>
      invalid([
        { field: 'payload.text', code: 'TOO_LONG' },
        { field: 'payload.extra', code: 'UNKNOWN_FIELD' },
      ]),
  })
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['text']))
  expect(messageOf(reading())).toContain(
    'The text to read aloud is longer than',
  )
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  await waitFor(() => expect(document.activeElement).toBe(reading()))
})

// ---- web-content-items R2-S32: the pick -----------------------------------------------------

test.each([
  {
    ui: 'en' as const,
    name: 'Voice recording',
    prompt: 'Describe what students should record.',
  },
  {
    ui: 'ru' as const,
    name: 'Запись голоса',
    prompt: 'Опишите, что ученикам нужно записать.',
  },
])(
  '[web-content-items/R2-S32] Picking Voice recording creates the item at once with its starting payload, UI language $ui',
  async ({ ui, name, prompt }) => {
    await i18next.changeLanguage(ui)
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const created = itemOf({ prompt, timeLimitSeconds: 60 }, 1, 'n1')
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
    const entry = within(
      screen.getByRole('list', { name: bundle().items.picker.label }),
    )
      .getAllByRole('button')
      .at(-2)!
    expect(entry.textContent).toContain(name)
    fireEvent.click(entry)
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      type: 'voice-recording',
      payload: { prompt, timeLimitSeconds: 60 },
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
