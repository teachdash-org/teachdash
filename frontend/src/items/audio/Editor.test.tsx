import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import i18next from 'i18next'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { AudioEditor } from './Editor'

// The Audio Editor on the lesson page with the backend answered by `fetch` stubs and the
// uploads by a fake XHR (web-item-audio R1). jsdom plays no media: the tests read attributes.

class FakeXhr {
  static instances: FakeXhr[] = []
  aborted = false
  status = 0
  responseText = ''
  upload = { onprogress: null as ((event: unknown) => void) | null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onloadend: (() => void) | null = null
  constructor() {
    FakeXhr.instances.push(this)
  }
  open() {}
  setRequestHeader() {}
  getResponseHeader() {
    return null
  }
  send() {}
  abort() {
    this.aborted = true
  }
  fail() {
    this.onerror?.()
    this.onloadend?.()
  }
  answer(id: string) {
    this.status = 201
    this.responseText = JSON.stringify({
      id,
      kind: 'AUDIO',
      contentType: 'audio/mpeg',
      sizeBytes: 3,
    })
    this.onload?.()
    this.onloadend?.()
  }
}

const fetchMock = vi.fn()

beforeEach(async () => {
  FakeXhr.instances = []
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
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
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

const parts = 'teacher/courses/c1/lessons/l1/parts'
const itemsPath = `${parts}/p1/items`

const F1 = 'f1111111-1111-4111-8111-111111111111'
const F2 = 'f2222222-2222-4222-8222-222222222222'
const F9 = 'f9999999-9999-4999-8999-999999999999'
type Payload = {
  mediaId?: string
  script?: string
  scriptHidden?: boolean
}

function itemOf(payload: unknown, version = 1) {
  return {
    id: 'l',
    type: 'audio',
    title: null,
    payload,
    position: 1,
    version,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}
const stored = (payload: Payload = {}, version = 1) =>
  itemOf(
    { mediaId: F1, script: 'Old script', scriptHidden: true, ...payload },
    version,
  )

type Route = (init?: RequestInit) => Response | Promise<Response>
const savesAs: Route = (init) =>
  json(itemOf(JSON.parse(String(init?.body)).payload, 2))

function backend(items: unknown[], routes: Record<string, Route> = {}) {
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
        targetLanguage: null,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    [`GET ${parts}`]: () =>
      json([
        { id: 'p1', title: 'Vocabulary', position: 1 },
        { id: 'p2', title: 'Grammar', position: 2 },
      ]),
    [`GET ${itemsPath}`]: () => json(items),
    [`GET ${parts}/p2/items`]: () =>
      json([
        {
          ...itemOf({ text: 'Read me.' }),
          id: 't',
          type: 'theory',
        },
      ]),
    'GET teacher/media/limits': () =>
      json({
        image: { maxBytes: 10485760, types: ['image/png'] },
        audio: { maxBytes: 31457280, types: ['audio/mpeg', 'audio/mp4'] },
        usedBytes: 0,
        quotaBytes: 1073741824,
      }),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const handler = all[key]
    return Promise.resolve(handler ? handler(init) : problem(404, 'NOT_FOUND'))
  })
}

const calls = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][]).map(
    ([url, init]) =>
      `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`,
  )
const writes = () => calls().filter((call) => !call.startsWith('GET '))
const bodyOf = (method: string) =>
  JSON.parse(
    String(
      (fetchMock.mock.calls as [string, RequestInit | undefined][]).find(
        ([, init]) => init?.method === method,
      )![1]!.body,
    ),
  )

function open(query: string) {
  return render(
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
    </MemoryRouter>,
  )
}

const bundle = () => (i18next.language === 'ru' ? ru : en)
const copy = () => bundle().items.audio
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const areas = () =>
  within(pane()).getAllByRole('group', {
    name: bundle().media.upload.labelAudio,
  }) as HTMLElement[]
// the wrapper around the control or "Replace audio": the outer group of the two
const area = () => areas()[0]
const button = (name: string) =>
  within(pane()).getByRole('button', { name }) as HTMLButtonElement
const queryButton = (name: string) =>
  within(pane()).queryByRole('button', { name })
const choose = () => button(bundle().media.upload.choose)
const replace = () => button(copy().replace)
const keep = () => button(copy().keep)
const saveButton = () => button(bundle().items.editor.save)
const footer = () => saveButton().closest('footer')!.textContent
const statuses = () =>
  screen.getAllByRole('status').map((element) => element.textContent)
const script = () =>
  within(pane()).getByRole('textbox', {
    name: copy().script,
  }) as HTMLTextAreaElement
const checkbox = () =>
  within(pane()).getByRole('checkbox', {
    name: copy().hide,
  }) as HTMLInputElement
const player = () => pane().querySelector('audio') as HTMLAudioElement | null
const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } })

// Picks a file in the upload control.
function pick(name = 'a.mp3', mime = 'audio/mpeg') {
  const input = pane().querySelector<HTMLInputElement>('input[type=file]')!
  fireEvent.change(input, {
    target: { files: [new File(['abc'], name, { type: mime })] },
  })
}
async function succeed(id: string) {
  await waitFor(() => expect(FakeXhr.instances.length).toBeGreaterThan(0))
  await act(async () => FakeXhr.instances.at(-1)!.answer(id))
}
const press = (element: HTMLElement) =>
  act(async () => {
    fireEvent.click(element)
  })
async function discard() {
  await press(button(bundle().items.editor.discard))
  await press(
    await screen.findByRole('button', { name: bundle().items.discard.confirm }),
  )
}

async function openStored(
  item: unknown,
  routes: Record<string, Route> = {},
  uiLanguage = 'en',
) {
  await i18next.changeLanguage(uiLanguage)
  backend([item], routes)
  open('?item=l')
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findAllByRole('group', { name: bundle().media.upload.labelAudio })
}

async function openDraft(
  uiLanguage = 'en',
  routes: Record<string, Route> = {},
) {
  await i18next.changeLanguage(uiLanguage)
  backend([], routes)
  open('')
  fireEvent.click(
    (await screen.findAllByRole('button', { name: bundle().items.add }))[0],
  )
  const before = calls().length
  fireEvent.click(
    within(
      screen.getByRole('list', { name: bundle().items.picker.label }),
    ).getByRole('button', {
      name: new RegExp(`^${bundle().items.types.audio.full}`),
    }),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findAllByRole('group', { name: bundle().media.upload.labelAudio })
  return before
}

const follows = (before: Node, after: Node) =>
  Boolean(
    before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING,
  )

test.each(['en', 'ru'])(
  '[web-item-audio/R1-S2] A pick opens a draft with the upload control first and focus on the Title, UI language %s',
  async (ui) => {
    // given the lesson page with the picker open, when "Audio" is activated
    const before = await openDraft(ui)

    // then no create request is sent, only the limits request of the control
    await waitFor(() =>
      expect(calls().slice(before)).toContain('GET teacher/media/limits'),
    )
    expect(
      calls()
        .slice(before)
        .filter((call) => call !== 'GET teacher/media/limits'),
    ).toEqual([])

    // and the pane shows, in order: Title, the control with its hint and formats, the script,
    // the checkbox, the footer
    const title = within(pane()).getByRole('textbox', {
      name: bundle().items.editor.titleLabel,
    })
    expect(areas()).toHaveLength(2)
    expect(follows(title, area())).toBe(true)
    expect(follows(area(), script())).toBe(true)
    expect(follows(script(), checkbox())).toBe(true)
    expect(follows(checkbox(), saveButton())).toBe(true)
    expect(area().textContent).toContain(bundle().media.upload.hintAudio)
    // the formats line carries the 30 MB limit once the limits arrive
    await waitFor(() =>
      expect(area().textContent).toMatch(
        new RegExp(`${bundle().media.upload.formatsAudio}.*30`),
      ),
    )
    expect(script().value).toBe('')
    expect(checkbox().checked).toBe(true)
    expect(button(bundle().items.editor.discard)).toBeTruthy()
    expect(footer()).toContain(bundle().items.draft.notSaved)

    // and no player is shown, and the preview shows the draft line
    expect(player()).toBeNull()
    expect(within(pane()).getByText(bundle().items.draft.preview)).toBeTruthy()

    // and focus is on the Title field, with the tab order Title, "Choose file", the script, the
    // checkbox, "Save", "Discard"
    expect(document.activeElement).toBe(title)
    expect(
      [
        title,
        choose(),
        script(),
        checkbox(),
        saveButton(),
        button(bundle().items.editor.discard),
      ].every((element, at, all) =>
        at === 0 ? true : follows(all[at - 1], element),
      ),
    ).toBe(true)

    // and a paste of an audio file starts nothing
    const file = new File(['abc'], 'a.mp3', { type: 'audio/mpeg' })
    const event = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', {
      value: { items: [], files: [file], types: ['Files'] },
    })
    document.body.focus()
    await act(async () => {
      document.body.dispatchEvent(event)
    })
    expect(FakeXhr.instances).toHaveLength(0)
  },
)

test.each([
  { ui: 'en', start: 'control' },
  { ui: 'ru', start: 'body' },
])(
  '[web-item-audio/R1-S4] A successful upload shows the player and moves the focus to "Replace audio" ($ui, focus on $start)',
  async ({ ui, start }) => {
    await openDraft(ui)
    if (start === 'control') choose().focus()
    pick()
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
    if (start === 'body') (document.activeElement as HTMLElement).blur()
    await succeed(F1)

    // the control is gone, the player shows, "Replace audio" has the focus
    expect(pane().querySelector('input[type=file]')).toBeNull()
    expect(player()!.getAttribute('src')).toBe(`/api/media/${F1}`)
    await waitFor(() => expect(document.activeElement).toBe(replace()))
    // the polite status, Save enabled, the note still "Not saved yet"
    expect(statuses()).toContain(copy().uploaded)
    expect(saveButton().disabled).toBe(false)
    expect(footer()).toContain(bundle().items.draft.notSaved)

    // the player is native, named in the UI language, with no autoplay, loop or controlsList
    const audio = player()!
    expect(audio.controls).toBe(true)
    expect(audio.getAttribute('preload')).toBe('metadata')
    expect(audio.getAttribute('aria-label')).toBe(
      bundle().items.types.audio.full,
    )
    expect(audio.lang).toBe(ui)
    expect(audio.hasAttribute('autoplay')).toBe(false)
    expect(audio.hasAttribute('loop')).toBe(false)
    expect(audio.hasAttribute('controlslist')).toBe(false)
    // no file name is shown anywhere
    expect(pane().textContent).not.toContain('a.mp3')
  },
)

test('[web-item-audio/R1-S4] Focus and caret stay in the script when the upload ends there', async () => {
  await openDraft()
  choose().focus()
  pick()
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  const field = script()
  field.focus()
  type(field, 'Hello')
  field.setSelectionRange(1, 1)
  await succeed(F1)
  expect(player()!.getAttribute('src')).toBe(`/api/media/${F1}`)
  expect(document.activeElement).toBe(field)
  expect(field.selectionStart).toBe(1)
  expect(statuses()).toContain(copy().uploaded)
})

test.each([
  { name: 'empty', text: '', blank: true },
  { name: 'spaces', text: '   ', blank: true },
  { name: 'tab and newline', text: '\n\t', blank: true },
  { name: 'no-break space', text: '\u00a0', blank: false },
])(
  '[web-item-audio/R1-S6] A blank script is left out and the typed text stays ($name)',
  async ({ text, blank }) => {
    await openDraft()
    pick()
    await succeed(F1)
    type(script(), text)
    backend([], {
      'POST teacher/courses/c1/lessons/l1/parts/p1/items': savesAs,
    })
    expect(checkbox().checked).toBe(true)
    await press(saveButton())
    await waitFor(() => expect(writes()).toHaveLength(1))
    const sent = bodyOf('POST').payload
    if (blank) {
      expect(sent).toEqual({ mediaId: F1 })
      expect(Object.keys(sent)).toEqual(['mediaId'])
    } else {
      expect(sent).toEqual({ mediaId: F1, script: text, scriptHidden: true })
    }
    expect(script().value).toBe(text)
    expect(pane().querySelector('[aria-invalid]')).toBeNull()
  },
)

test('[web-item-audio/R1-S6] A script with spaces and markup is sent as typed, and the box sends true only', async () => {
  await openDraft()
  pick()
  await succeed(F1)
  const text = ' Spaced   line <b>Hi</b> $x^2$ \n\nSecond '
  type(script(), text)
  backend([], { 'POST teacher/courses/c1/lessons/l1/parts/p1/items': savesAs })
  await press(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(bodyOf('POST').payload).toEqual({
    mediaId: F1,
    script: text,
    scriptHidden: true,
  })
})

test('[web-item-audio/R1-S6] A ticked box sends scriptHidden true only with a script that is not blank, and unticking drops the key', async () => {
  await openDraft()
  pick()
  await succeed(F1)
  expect(checkbox().checked).toBe(true)
  backend([], { 'POST teacher/courses/c1/lessons/l1/parts/p1/items': savesAs })
  await press(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(bodyOf('POST').payload).toEqual({ mediaId: F1 })
  await waitFor(() =>
    expect(footer()).toContain(bundle().items.editor.note.saved),
  )

  // with a script the ticked box sends the flag
  const patch = 'PATCH teacher/courses/c1/lessons/l1/parts/p1/items/l'
  backend([], { [patch]: savesAs })
  fetchMock.mockClear()
  type(script(), 'Hello')
  await press(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(bodyOf('PATCH').payload).toEqual({
    mediaId: F1,
    script: 'Hello',
    scriptHidden: true,
  })
  await waitFor(() =>
    expect(footer()).toContain(bundle().items.editor.note.saved),
  )

  // unticked: the key is gone, `false` is never sent
  fireEvent.click(checkbox())
  expect(checkbox().checked).toBe(false)
  fetchMock.mockClear()
  await press(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  const sent = bodyOf('PATCH').payload
  expect(sent).toEqual({ mediaId: F1, script: 'Hello' })
  expect(Object.keys(sent)).toEqual(['mediaId', 'script'])
})

test.each([
  { name: 'with a script', text: 'Old script' },
  { name: 'with a blank script', text: undefined },
])(
  '[web-item-audio/R1-S6] A stored scriptHidden false opens unticked, $name',
  async ({ text }) => {
    await openStored(stored({ script: text, scriptHidden: false }))
    expect(script().value).toBe(text ?? '')
    expect(checkbox().checked).toBe(false)
    expect(footer()).toContain(bundle().items.editor.note.saved)
  },
)

test('[web-item-audio/R1-S7] A stored item opens with its player and no upload control', async () => {
  await openStored(stored(), {
    'PATCH teacher/courses/c1/lessons/l1/parts/p1/items/l': savesAs,
  })
  expect(player()!.getAttribute('src')).toBe(`/api/media/${F1}`)
  expect(replace()).toBeTruthy()
  expect(areas()).toHaveLength(1)
  expect(pane().querySelector('input[type=file]')).toBeNull()
  expect(script().value).toBe('Old script')
  expect(checkbox().checked).toBe(true)
  expect(calls()).not.toContain('GET teacher/media/limits')
  expect(footer()).toContain(bundle().items.editor.note.saved)

  type(script(), 'Old scriptx')
  await press(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(bodyOf('PATCH')).toMatchObject({
    version: 1,
    payload: { mediaId: F1, script: 'Old scriptx', scriptHidden: true },
  })
})

test.each(['en', 'ru'])(
  '[web-item-audio/R1-S8] "Replace audio" opens the control and "Keep the current audio" closes it, UI language %s',
  async (ui) => {
    await openStored(stored(), {}, ui)
    replace().focus()
    await press(replace())
    expect(queryButton(copy().replace)).toBeNull()
    expect(pane().querySelector('input[type=file]')).not.toBeNull()
    expect(keep()).toBeTruthy()
    expect(player()!.getAttribute('src')).toBe(`/api/media/${F1}`)
    await waitFor(() => expect(document.activeElement).toBe(choose()))

    await press(keep())
    expect(pane().querySelector('input[type=file]')).toBeNull()
    expect(queryButton(copy().keep)).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(replace()))
    expect(footer()).toContain(bundle().items.editor.note.saved)
  },
)

test.each(['held', 'canceled', 'failed'])(
  '[web-item-audio/R1-S10] A running upload holds Save, and an open replacement that gives no file changes nothing (%s)',
  async (run) => {
    await openStored(stored(), {
      'PATCH teacher/courses/c1/lessons/l1/parts/p1/items/l': savesAs,
    })
    type(script(), 'Old scriptx')
    await press(replace())
    pick()
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
    expect(saveButton().disabled).toBe(true)
    expect(footer()).toContain(bundle().items.editor.note.busy)
    expect(script().disabled).toBe(false)
    expect(checkbox().disabled).toBe(false)
    expect(button(bundle().items.editor.discard).disabled).toBe(false)
    await act(async () => {
      fireEvent.submit(script().closest('form')!)
    })
    expect(writes()).toEqual([])
    if (run === 'held') return

    if (run === 'canceled') {
      await press(button(bundle().media.upload.cancel))
    } else {
      await act(async () => FakeXhr.instances.at(-1)!.fail())
    }
    await waitFor(() => expect(saveButton().disabled).toBe(false))
    expect(pane().querySelector('input[type=file]')).not.toBeNull()
    // the control keeps its own message
    expect(pane().textContent).toContain(
      run === 'canceled'
        ? bundle().media.upload.canceled
        : bundle().media.upload.errorNetwork,
    )
    await press(saveButton())
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(bodyOf('PATCH').payload.mediaId).toBe(F1)
    await press(keep())
    expect(pane().querySelector('input[type=file]')).toBeNull()
  },
)

test('[web-item-audio/R1-S10] "Keep the current audio" during an upload aborts it and frees Save', async () => {
  await openStored(stored())
  await press(replace())
  pick()
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  await press(keep())
  expect(FakeXhr.instances[0].aborted).toBe(true)
  expect(saveButton().disabled).toBe(false)
  await waitFor(() => expect(document.activeElement).toBe(replace()))
})

test.each(['stored', 'draft'])(
  '[web-item-audio/R1-S11] The Editor never calls onBusy from a mount effect (%s)',
  async (kind) => {
    // given the Editor on its own in StrictMode, when it mounts, no onBusy call is made
    const onBusy = vi.fn()
    backend([])
    render(
      <StrictMode>
        <AudioEditor
          payload={kind === 'stored' ? { mediaId: F1 } : {}}
          onChange={() => undefined}
          errors={{}}
          lang="en"
          onBusy={onBusy}
          registerCheck={() => undefined}
        />
      </StrictMode>,
    )
    expect(onBusy).not.toHaveBeenCalled()
    cleanup()

    // and in the pane, under StrictMode, Save is enabled after the mount and follows the upload
    await i18next.changeLanguage('en')
    backend(kind === 'stored' ? [stored()] : [])
    render(
      <StrictMode>
        <MemoryRouter
          initialEntries={['/teacher/courses/c1/lessons/l1?item=l']}
        >
          <App />
        </MemoryRouter>
      </StrictMode>,
    )
    if (kind === 'draft') {
      fireEvent.click(
        (await screen.findAllByRole('button', { name: bundle().items.add }))[0],
      )
      fireEvent.click(
        within(
          screen.getByRole('list', { name: bundle().items.picker.label }),
        ).getByRole('button', {
          name: new RegExp(`^${bundle().items.types.audio.full}`),
        }),
      )
    }
    await within(
      await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
    ).findAllByRole('group', { name: bundle().media.upload.labelAudio })
    expect(saveButton().disabled).toBe(false)
    expect(footer()).toContain(
      kind === 'stored'
        ? bundle().items.editor.note.saved
        : bundle().items.draft.notSaved,
    )
    if (kind === 'stored') await press(replace())
    pick()
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
    expect(saveButton().disabled).toBe(true)
    await succeed(F2)
    expect(saveButton().disabled).toBe(false)
  },
)

test('[web-item-audio/R1-S12] "Discard changes" sets the file and the fields back', async () => {
  await openStored(stored())
  type(script(), 'changed')
  fireEvent.click(checkbox())
  await press(replace())
  pick()
  await succeed(F9)
  await press(replace())
  // an upload still running when the discard is confirmed
  pick()
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(2))
  await discard()
  await waitFor(() =>
    expect(player()!.getAttribute('src')).toBe(`/api/media/${F1}`),
  )
  expect(FakeXhr.instances[1].aborted).toBe(true)
  await act(async () => FakeXhr.instances[1].answer(F2))
  expect(player()!.getAttribute('src')).toBe(`/api/media/${F1}`)
  expect(script().value).toBe('Old script')
  expect(checkbox().checked).toBe(true)
  expect(pane().querySelector('input[type=file]')).toBeNull()
  expect(pane().querySelector('[aria-invalid]')).toBeNull()
  expect(footer()).toContain(bundle().items.editor.note.saved)
})

test('[web-item-audio/R1-S12] "Load saved version" shows the server file and values', async () => {
  let saved = false
  await openStored(stored(), {
    'PATCH teacher/courses/c1/lessons/l1/parts/p1/items/l': () =>
      problem(409, 'VERSION_CONFLICT'),
    'GET teacher/courses/c1/lessons/l1/parts/p1/items': () => {
      const answer = saved
        ? stored({ mediaId: F2, script: 'Theirs', scriptHidden: false }, 4)
        : stored()
      saved = true
      return json([answer])
    },
  })
  type(script(), 'changed')
  await press(replace())
  pick()
  await succeed(F9)
  await press(saveButton())
  await press(
    await screen.findByRole('button', {
      name: bundle().items.editor.conflict.load,
    }),
  )
  await press(
    await screen.findByRole('button', { name: bundle().items.discard.confirm }),
  )
  await waitFor(() =>
    expect(player()!.getAttribute('src')).toBe(`/api/media/${F2}`),
  )
  expect(script().value).toBe('Theirs')
  expect(checkbox().checked).toBe(false)
  expect(pane().querySelector('input[type=file]')).toBeNull()
  expect(pane().querySelector('[aria-invalid]')).toBeNull()
  expect(footer()).toContain(bundle().items.editor.note.saved)
})

test('[web-item-audio/R1-S14] Every string of the type exists in both languages', () => {
  const NB = '\u00a0'
  const texts = {
    en: {
      replace: 'Replace audio',
      keep: 'Keep the current audio',
      uploaded: 'Audio uploaded.',
      script: 'Script (optional)',
      hide: 'Hide the script from students',
      transcript: 'Show transcript',
      previewEmpty: 'The audio appears here once you upload it.',
      errors: {
        mediaId: {
          REQUIRED: 'Upload an audio file.',
          INVALID_FORMAT: 'Upload the audio again.',
        },
        script: {
          TOO_LONG: 'The script is longer than {{max}} characters. Shorten it.',
        },
      },
    },
    ru: {
      replace: 'Заменить аудио',
      keep: 'Оставить текущее аудио',
      uploaded: 'Аудио загружено.',
      script: 'Текст записи (необязательно)',
      hide: 'Скрыть текст от учеников',
      transcript: 'Показать расшифровку',
      previewEmpty: 'Аудио появится здесь после загрузки.',
      errors: {
        mediaId: {
          REQUIRED: 'Загрузите аудиофайл.',
          INVALID_FORMAT: 'Загрузите аудио ещё раз.',
        },
        script: {
          TOO_LONG: `Текст записи длиннее {{max}}${NB}символов. Сократите его.`,
        },
      },
    },
  }
  expect(en.items.audio).toEqual(texts.en)
  // the unit tests see a plain space after a one-letter word: the raw file has the U+00A0
  const raw = JSON.parse(
    readFileSync(`${import.meta.dirname}/../../i18n/ru.json`, 'utf8'),
  )
  expect(raw.items.audio).toEqual(texts.ru)
  // the group name and the player name reuse existing keys
  expect(en.media.upload.labelAudio).toBe('Audio file')
  expect(raw.media.upload.labelAudio).toBe('Аудиофайл')
  expect(en.items.types.audio.full).toBe('Audio')
  expect(raw.items.types.audio.full).toBe('Аудио')
})

test.each([
  { name: 'no script and no flag', payload: {}, ticked: true },
  {
    name: 'a flag and no script',
    payload: { scriptHidden: true },
    ticked: true,
  },
  {
    name: 'a script and no flag',
    payload: { script: 'Old script' },
    ticked: false,
  },
])(
  '[web-item-audio/R1-S15] A stored item with $name opens unchanged',
  async ({ payload, ticked }) => {
    await openStored(itemOf({ mediaId: F1, ...payload }), {
      [patchPath]: savesAs,
    })
    expect(checkbox().checked).toBe(ticked)
    expect(footer()).toContain(bundle().items.editor.note.saved)
    expect(writes()).toEqual([])

    if (payload.script !== undefined) {
      type(script(), 'Edited')
    } else if (payload.scriptHidden === undefined) {
      type(script(), 'Hello')
    } else {
      type(script(), 'a')
      type(script(), '')
      expect(footer()).toContain(bundle().items.editor.note.unsaved)
    }
    await press(saveButton())
    await waitFor(() => expect(writes()).toHaveLength(1))
    const sent = bodyOf('PATCH').payload
    if (payload.script !== undefined) {
      expect(sent).toEqual({ mediaId: F1, script: 'Edited' })
      expect(Object.keys(sent)).toEqual(['mediaId', 'script'])
    } else if (payload.scriptHidden === undefined) {
      expect(sent).toEqual({
        mediaId: F1,
        script: 'Hello',
        scriptHidden: true,
      })
    } else {
      expect(sent).toEqual({ mediaId: F1 })
      expect(Object.keys(sent)).toEqual(['mediaId'])
    }
  },
)

test.each(['draft', 'stored', 'draft with no file'])(
  '[web-item-audio/R1-S16] Unticking with a blank script is not saved (%s)',
  async (run) => {
    const note =
      run === 'stored' ? en.items.editor.note.saved : en.items.draft.notSaved
    if (run === 'stored') {
      await openStored(itemOf({ mediaId: F1 }))
    } else {
      await openDraft()
      if (run === 'draft') {
        pick()
        await succeed(F1)
      }
    }
    fireEvent.click(checkbox())
    expect(checkbox().checked).toBe(false)
    expect(writes()).toEqual([])
    expect(footer()).toContain(note)

    // a file uploaded next leaves the box unticked
    if (run !== 'draft with no file') await press(replace())
    pick()
    await succeed(F9)
    expect(checkbox().checked).toBe(false)

    type(script(), 'Hello')
    backend([], { [patchPath]: savesAs, [`POST ${itemsPath}`]: savesAs })
    fetchMock.mockClear()
    await press(saveButton())
    await waitFor(() => expect(writes()).toHaveLength(1))
    const sent = bodyOf(run === 'stored' ? 'PATCH' : 'POST').payload
    expect(sent).toEqual({ mediaId: F9, script: 'Hello' })
    expect(Object.keys(sent)).toEqual(['mediaId', 'script'])
  },
)

test('[web-item-audio/R1-S16] A draft saved unticked with a blank script reads ticked when opened again', async () => {
  await openDraft()
  pick()
  await succeed(F1)
  fireEvent.click(checkbox())
  backend([], { [`POST ${itemsPath}`]: savesAs })
  fetchMock.mockClear()
  await press(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  const sent = bodyOf('POST').payload
  expect(sent).toEqual({ mediaId: F1 })
  expect(Object.keys(sent)).toEqual(['mediaId'])
  await waitFor(() =>
    expect(footer()).toContain(bundle().items.editor.note.saved),
  )
  expect(checkbox().checked).toBe(false)

  // another item, and then this one again
  await press(await screen.findByRole('button', { name: /Read me\./ }))
  await waitFor(() =>
    expect(screen.queryByRole('checkbox', { name: copy().hide })).toBeNull(),
  )
  await press(
    screen.getByRole('button', {
      name: new RegExp(`^${bundle().items.types.audio.short}`),
    }),
  )
  await waitFor(() => expect(checkbox().checked).toBe(true))
})

test.each(['untouched', 'unticked'])(
  '[web-item-audio/R1-S17] The box reads ticked after the window crosses 64rem (%s)',
  async (run) => {
    await openDraft()
    pick()
    await succeed(F1)
    if (run === 'unticked') {
      fireEvent.click(checkbox())
      expect(checkbox().checked).toBe(false)
    }

    await act(async () => setWide(false))
    await act(async () => setWide(true))
    await waitFor(() => expect(player()).not.toBeNull())
    expect(checkbox().checked).toBe(true)

    if (run === 'untouched') {
      backend([], { [`POST ${itemsPath}`]: savesAs })
      fetchMock.mockClear()
      type(script(), 'Hello')
      await press(saveButton())
      await waitFor(() => expect(writes()).toHaveLength(1))
      expect(bodyOf('POST').payload).toEqual({
        mediaId: F1,
        script: 'Hello',
        scriptHidden: true,
      })
    }
  },
)

// ---- R2: missing files and server errors ----------------------------------------------------

const patchPath = `PATCH ${itemsPath}/l`
const invalid = (errors: { field: string; code: string }[]) =>
  new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
const nb = (text: string) => text.replace(/(\d) (?=\S)/, '$1\u00a0')
// the message list of a control, by its aria-describedby
const messageOf = (control: HTMLElement) =>
  (control.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id))
    .filter((each) => each?.tagName === 'UL' || each?.id.endsWith('-error'))
    .map((each) => each!.textContent)
    .join('|')
const marked = () =>
  [area(), script(), checkbox()].map(
    (control) => control.getAttribute('aria-invalid') === 'true',
  )
const bannerText = () => bundle().errors.VALIDATION_FAILED
const THREE = [
  { field: 'payload.mediaId', code: 'INVALID_FORMAT' },
  { field: 'payload.script', code: 'TOO_LONG' },
  { field: 'payload.scriptHidden', code: 'INVALID_TYPE' },
]

test.each(['en', 'ru'])(
  '[web-item-audio/R2-S1] Save with no file sends nothing and focuses the upload area, UI language %s',
  async (ui) => {
    // given the draft with the script "Hello" typed and no file
    await openDraft(ui)
    type(script(), 'Hello')
    const before = writes().length

    // when "Save" is pressed
    await press(saveButton())

    // then no request is sent and the message stands under the control in the marked group
    expect(writes()).toHaveLength(before)
    const message = copy().errors.mediaId.REQUIRED
    expect(area().getAttribute('aria-invalid')).toBe('true')
    expect(area().getAttribute('tabindex')).toBe('-1')
    expect(messageOf(area())).toBe(message)
    expect(
      within(area()).getByText(message).closest('li')!.querySelector('svg'),
    ).not.toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(area()))

    // and no banner, the script stays, the note says "Not saved yet"
    expect(within(pane()).queryByText(bannerText())).toBeNull()
    expect(script().value).toBe('Hello')
    expect(footer()).toContain(bundle().items.draft.notSaved)

    // and the message has no alert role, and a second press shows it once
    expect(within(pane()).queryByRole('alert')).toBeNull()
    await press(saveButton())
    expect(within(pane()).getAllByText(message)).toHaveLength(1)
    expect(writes()).toHaveLength(before)
  },
)

test.each(['stored', 'draft'])(
  '[web-item-audio/R2-S2] The file message goes when a file arrives, the field messages stay until the next Save (%s)',
  async (kind) => {
    const second = vi.fn(savesAs)
    if (kind === 'stored') {
      let sent = 0
      await openStored(stored(), {
        [patchPath]: (init) =>
          ++sent === 1 ? invalid(THREE.map((each) => each)) : second(init),
      })
      type(script(), 'Edited')
      await press(saveButton())
      await waitFor(() => expect(marked()).toEqual([true, true, true]))
      await press(replace())
    } else {
      await openDraft('en', { [`POST ${itemsPath}`]: () => json({}, 500) })
      await press(saveButton())
      await waitFor(() => expect(marked()[0]).toBe(true))
    }

    // when a file is uploaded, then the script is typed
    pick()
    await succeed(F2)
    // then the message at the area is gone, the field messages are still shown
    await waitFor(() => expect(marked()[0]).toBe(false))
    expect(messageOf(area())).toBe('')
    type(script(), 'Edited again')
    if (kind === 'stored') {
      expect(marked()).toEqual([false, true, true])
      expect(messageOf(script())).toContain('20,000')
      expect(messageOf(checkbox())).toBe(bundle().fieldErrors.INVALID_TYPE)

      // and a switch of the UI language does not bring the area message back
      await act(async () => {
        await i18next.changeLanguage('ru')
      })
      expect(marked()).toEqual([false, true, true])
      expect(messageOf(script())).toContain(nb('20 000'))
      await act(async () => {
        await i18next.changeLanguage('en')
      })

      // and the next Save removes the field messages and sends again
      await press(saveButton())
      await waitFor(() => expect(second).toHaveBeenCalledTimes(1))
      expect(JSON.parse(String(second.mock.calls[0][0]?.body)).payload).toEqual(
        { mediaId: F2, script: 'Edited again', scriptHidden: true },
      )
      await waitFor(() => expect(marked()).toEqual([false, false, false]))
    } else {
      await act(async () => {
        await i18next.changeLanguage('ru')
      })
      expect(marked()[0]).toBe(false)
      expect(messageOf(area())).toBe('')
    }
  },
)

test.each([
  { ui: 'en', errors: THREE },
  { ui: 'en', errors: THREE.slice(0, 1) },
  { ui: 'ru', errors: THREE },
])(
  '[web-item-audio/R2-S4] payload.mediaId INVALID_FORMAT says to upload the audio again, $ui with $errors.length error(s)',
  async ({ ui, errors }) => {
    // given a stored item whose script was edited and a mocked 400
    await openStored(stored(), { [patchPath]: () => invalid(errors) }, ui)
    type(script(), 'Edited script')

    // when "Save" is pressed
    await press(saveButton())

    // then the upload area shows its message and focus, and the others show at their controls
    await waitFor(() =>
      expect(messageOf(area())).toBe(copy().errors.mediaId.INVALID_FORMAT),
    )
    expect(document.activeElement).toBe(area())
    expect(within(pane()).queryByText(bannerText())).toBeNull()
    if (errors.length === 3) {
      expect(marked()).toEqual([true, true, true])
      expect(messageOf(script())).toBe(
        copy().errors.script.TOO_LONG.replace(
          '{{max}}',
          ui === 'ru' ? nb('20 000') : '20,000',
        ),
      )
      expect(messageOf(checkbox())).toBe(bundle().fieldErrors.INVALID_TYPE)
      expect(checkbox().closest('div')!.querySelector('li svg')).not.toBeNull()
    } else {
      expect(marked()).toEqual([true, false, false])
    }

    // and "Replace audio" is reachable in the marked group and opens the control,
    expect(within(area()).getByRole('button', { name: copy().replace })).toBe(
      replace(),
    )
    await press(replace())
    await waitFor(() => expect(document.activeElement).toBe(choose()))

    // and a file uploaded through it removes the message of the area
    pick()
    await succeed(F2)
    await waitFor(() => expect(marked()[0]).toBe(false))

    // and the typed values are kept and the note reads "Unsaved changes"
    expect(script().value).toBe('Edited script')
    expect(footer()).toContain(bundle().items.editor.note.unsaved)
  },
)

test('[web-item-audio/R2-S5] Other codes use the shared messages', async () => {
  // given the stored item and a mocked 400 with other codes
  await openStored(stored(), {
    [patchPath]: () =>
      invalid([
        { field: 'payload.script', code: 'REQUIRED' },
        { field: 'payload.mediaId', code: 'INVALID_TYPE' },
        { field: 'payload.scriptHidden', code: 'INVALID_TYPE' },
      ]),
  })
  type(script(), 'Edited')

  // when "Save" is pressed, then each control shows its shared message and no banner shows
  await press(saveButton())
  await waitFor(() => expect(marked()).toEqual([true, true, true]))
  expect(messageOf(script())).toBe('Fill this in.')
  expect(messageOf(area())).toBe('This value is not valid. Check it.')
  expect(messageOf(checkbox())).toBe('This value is not valid. Check it.')
  expect(within(pane()).queryByText(bannerText())).toBeNull()
})

test.each([
  { field: 'payload', code: 'UNKNOWN_FIELD' },
  { field: 'payload', code: 'INVALID_FORMAT' },
  { field: 'payload.script', code: 'NO_SUCH_CODE' },
])(
  '[web-item-audio/R2-S5] An error no control shows goes to the footer banner, $field $code',
  async (error) => {
    await openStored(stored(), { [patchPath]: () => invalid([error]) })
    type(script(), 'Edited')
    await press(saveButton())

    expect(await within(pane()).findByText(bannerText())).toBeTruthy()
    expect(marked()).toEqual([false, false, false])
    expect(messageOf(script())).toBe('')
    expect(script().value).toBe('Edited')
  },
)
