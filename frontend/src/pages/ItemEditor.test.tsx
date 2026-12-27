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
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
  type ItemTypeEntry,
  type PayloadErrors,
  type ViewProps,
} from '../items/registry'
import { theoryEntry } from '../items/theory/entry'
import { waitForFocus } from '../test-focus'
import { setWide } from '../test-viewport'

// The item editor of the lesson page (web-content-items R7, R8): the page with the backend
// answered by `fetch` stubs, and a test registry where a scenario names a `stub` entry.

const fetchMock = vi.fn()

beforeAll(() => {
  i18next.addResources('en', 'translation', {
    'test.stub.short': 'Stub',
    'test.stub.full': 'Stub exercise',
    'test.stub.description': 'A test type.',
    'test.stubReady.short': 'Ready',
    'test.stubReady.full': 'Stub ready',
    'test.stubReady.description': 'Starts with a payload.',
    'test.stubDraft.short': 'Draft',
    'test.stubDraft.full': 'Stub draft',
    'test.stubDraft.description': 'Starts with no payload.',
    'test.stubA.short': 'A',
    'test.stubA.full': 'Stub A',
    'test.stubA.description': 'The first test type.',
    'test.stubB.short': 'B',
    'test.stubB.full': 'Stub B',
    'test.stubB.description': 'The second test type.',
  })
})

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
  editorCalls.length = 0
  viewCalls.length = 0
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'NOT_FOUND') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const teacher = {
  id: '1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

type Course = { instructionLanguage: string; targetLanguage: string | null }

function item(
  id: string,
  type: string,
  payload: unknown,
  overrides: {
    title?: string | null
    position?: number
    version?: number
  } = {},
) {
  return {
    id,
    type,
    title: overrides.title ?? null,
    payload,
    position: overrides.position ?? 1,
    version: overrides.version ?? 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'

type Route = (init?: RequestInit) => Response | Promise<Response>

// Answers by "METHOD path": the lesson "Greetings" with the part "Vocabulary" holding `items`.
function backend(
  items: unknown[],
  course: Course = { instructionLanguage: 'en', targetLanguage: null },
  routes: Record<string, Route> = {},
) {
  const all: Record<string, Route> = {
    'GET me': () => json(teacher),
    'GET teacher/courses/c1': () =>
      json({ id: 'c1', title: 'English B1', ...course }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    [`GET ${itemsPath}`]: () => json(items),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const handler = all[key]
    return Promise.resolve(handler ? handler(init) : problem(404))
  })
}

// The requests sent with a method other than GET, as "METHOD path".
function writes() {
  return (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .map(([url, init]) => [
      init?.method ?? 'GET',
      String(url).replace('/api/', ''),
    ])
    .filter(([method]) => method !== 'GET')
    .map(([method, path]) => `${method} ${path}`)
}

function open(query: string, registry?: readonly AnyItemTypeEntry[]) {
  const page = (
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
    </MemoryRouter>
  )
  const wrapped: ReactNode = registry ? (
    <ItemTypesContext value={registry}>{page}</ItemTypesContext>
  ) : (
    page
  )
  return render(wrapped)
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const rows = async () =>
  within(
    await screen.findByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
const titleField = () =>
  within(pane()).getByRole('textbox', {
    name: new RegExp(
      `^(${escape(en.items.editor.titleLabel)}|${escape(ru.items.editor.titleLabel)})$`,
    ),
  }) as HTMLInputElement
const textArea = () =>
  within(pane()).getByRole('textbox', {
    name: new RegExp(
      `^(${en.items.theory.textLabel}|${ru.items.theory.textLabel})$`,
    ),
  }) as HTMLTextAreaElement
const saveButton = () =>
  within(pane()).getByRole('button', {
    name: new RegExp(`^(${en.items.editor.save}|${ru.items.editor.save})$`),
  }) as HTMLButtonElement
const discardButton = () =>
  within(pane()).getByRole('button', {
    name: new RegExp(
      `^(${en.items.editor.discard}|${ru.items.editor.discard})$`,
    ),
  }) as HTMLButtonElement
// The status note: the last paragraph of the form's footer.
const note = () =>
  saveButton().closest('footer')!.lastElementChild as HTMLElement

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// The `stub` entry of R7-S4 and R7-S5: its Editor records the props of every render and
// offers "Change", "Start upload" and "End upload".
type StubPayload = { value: number }
const editorCalls: EditorProps<StubPayload>[] = []
function StubEditor(props: EditorProps<StubPayload>) {
  useLayoutEffect(() => {
    editorCalls.push(props)
  })
  return (
    <div>
      <button type="button" onClick={() => props.onChange({ value: 2 })}>
        Change
      </button>
      <button type="button" onClick={() => props.onBusy(true)}>
        Start upload
      </button>
      <button type="button" onClick={() => props.onBusy(false)}>
        End upload
      </button>
    </div>
  )
}
// The `stub` entry's View of R7-S4 and R7-S7: it records the props of every render, shows the
// content it is given and offers "Pick", which changes only its own state.
const viewCalls: Record<string, unknown>[] = []
function StubView(props: ViewProps<unknown, unknown>) {
  const [picked, setPicked] = useState(false)
  useLayoutEffect(() => {
    viewCalls.push({ ...props })
  })
  return (
    <div>
      <p>{`Shown ${JSON.stringify(props.content)}`}</p>
      <button type="button" onClick={() => setPicked(true)}>
        Pick
      </button>
      {picked ? <p>Picked</p> : null}
    </div>
  )
}
const stubEntry: ItemTypeEntry<StubPayload> = {
  code: 'stub',
  names: {
    short: 'test.stub.short',
    full: 'test.stub.full',
    description: 'test.stub.description',
  },
  icon: 'tTheory',
  initialPayload: () => ({ value: 1 }),
  outlineText: (payload) => `Value ${payload.value}`,
  Editor: StubEditor,
  project: (payload) => payload,
  View: StubView,
}
const stubRegistry: readonly AnyItemTypeEntry[] = [stubEntry, theoryEntry]
const lastEditorCall = () => editorCalls[editorCalls.length - 1]

test("[web-content-items/R7-S1] The picker lists the registered types in order, and a pick sends the entry's code and its initialPayload for the content language", async () => {
  // given a test registry of "Stub A" and "Stub B", in a course whose target language is `ru`
  type Starting = { lang: string; from: string }
  const entryOf = (
    letter: 'A' | 'B',
    icon: 'tImage' | 'tPick',
  ): ItemTypeEntry<Starting> => ({
    code: `stub-${letter.toLowerCase()}`,
    names: {
      short: `test.stub${letter}.short`,
      full: `test.stub${letter}.full`,
      description: `test.stub${letter}.description`,
    },
    icon,
    initialPayload: (lang) => ({ lang, from: letter }),
    outlineText: (payload) => payload.from,
    Editor: () => null,
    project: (payload) => payload,
    View: () => null,
  })
  const created = item('n1', 'stub-b', { lang: 'ru', from: 'B' })
  const posted: unknown[] = []
  backend(
    [],
    { instructionLanguage: 'en', targetLanguage: 'ru' },
    {
      [`POST ${itemsPath}`]: (init) => {
        posted.push(JSON.parse(String(init?.body)))
        return json(created, 201)
      },
    },
  )
  open('', [entryOf('A', 'tImage'), entryOf('B', 'tPick')])

  // when the teacher opens the picker
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))

  // then it shows the two entries in the registry's order, each with its icon, its full name
  // and its description
  const entries = within(
    screen.getByRole('list', { name: en.items.picker.label }),
  ).getAllByRole('button')
  expect(entries.map((entry) => entry.textContent)).toEqual([
    'Stub AThe first test type.',
    'Stub BThe second test type.',
  ])
  for (const entry of entries) expect(entry.querySelector('svg')).not.toBeNull()
  // under no group label (the two stub types are in no catalogue group)
  expect(
    screen
      .getByRole('list', { name: en.items.picker.label })
      .querySelector('p'),
  ).toBeNull()
  expect(entries[0].querySelector('svg')!.innerHTML).not.toBe(
    entries[1].querySelector('svg')!.innerHTML,
  )

  // and picking "Stub B" sends one POST with its code and its initialPayload("ru")
  fireEvent.click(entries[1])
  await waitFor(() => expect(posted).toHaveLength(1))
  expect(posted[0]).toEqual({
    type: 'stub-b',
    payload: { lang: 'ru', from: 'B' },
  })
  expect(writes()).toEqual([`POST ${itemsPath}`])

  // and in a second run the application's registry as a course with no target language gives it the twenty entries "Theory", "Image", "Audio", "Video", "Link", "Embed", "Term list", "Gap fill", "List choice", "Gap fill with a word box", "Multiple choice", "True or false", "Number answer", "Written answer", "Matching", "Ordering", "Sorting into columns", "Picture labels", "Voice recording" and "Photo answer"
  cleanup()
  backend([])
  open('')
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  const registered = within(
    screen.getByRole('list', { name: en.items.picker.label }),
  ).getAllByRole('button')
  // under the groups "Material", "Gaps", "Questions", "Order and match" and "Recorded answers"
  const picker = screen.getByRole('list', { name: en.items.picker.label })
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.material })
      .contains(registered[0]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.material })
      .contains(registered[1]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.material })
      .contains(registered[2]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.material })
      .contains(registered[3]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.material })
      .contains(registered[4]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.material })
      .contains(registered[5]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.material })
      .contains(registered[6]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.gaps })
      .contains(registered[7]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.gaps })
      .contains(registered[8]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.gaps })
      .contains(registered[9]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.questions })
      .contains(registered[10]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.questions })
      .contains(registered[11]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.questions })
      .contains(registered[12]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.questions })
      .contains(registered[13]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.orderMatch })
      .contains(registered[14]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.orderMatch })
      .contains(registered[15]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.orderMatch })
      .contains(registered[16]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.orderMatch })
      .contains(registered[17]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.recorded })
      .contains(registered[18]),
  ).toBe(true)
  expect(
    within(picker)
      .getByRole('list', { name: en.items.groups.recorded })
      .contains(registered[19]),
  ).toBe(true)
  expect(registered.map((entry) => entry.textContent)).toEqual([
    `${en.items.types.theory.full}${en.items.types.theory.description}`,
    `${en.items.types.image.full}${en.items.types.image.description}`,
    `${en.items.types.audio.full}${en.items.types.audio.description}`,
    `${en.items.types.video.full}${en.items.types.video.description}`,
    `${en.items.types.link.full}${en.items.types.link.description}`,
    `${en.items.types.embed.full}${en.items.types.embed.description}`,
    `${en.items.types.termList.full}${en.items.types.termList.description}`,
    `${en.items.types.gapFill.full}${en.items.types.gapFill.description}`,
    `${en.items.types.dropdown.full}${en.items.types.dropdown.description}`,
    `${en.items.types.gapFillWordBox.full}${en.items.types.gapFillWordBox.description}`,
    `${en.items.types.test.full}${en.items.types.test.description}`,
    `${en.items.types.trueFalse.full}${en.items.types.trueFalse.description}`,
    `${en.items.types.numeric.full}${en.items.types.numeric.description}`,
    `${en.items.types.freeText.full}${en.items.types.freeText.description}`,
    `${en.items.types.matching.full}${en.items.types.matching.description}`,
    `${en.items.types.reorder.full}${en.items.types.reorder.description}`,
    `${en.items.types.sort.full}${en.items.types.sort.description}`,
    `${en.items.types.labelPictures.full}${en.items.types.labelPictures.description}`,
    `${en.items.types.voiceRecording.full}${en.items.types.voiceRecording.description}`,
    `${en.items.types.photoAnswer.full}${en.items.types.photoAnswer.description}`,
  ])
})

test('[web-content-items/R12-S8] An item of a catalogue type with no registry entry still reads "Other"', async () => {
  for (const [language, texts, photoAnswer] of [
    ['en', en, 'Photo answer'],
    ['ru', ru, 'Ответ фотографией'],
  ] as const) {
    // given an item of the type `photo-answer`, which the catalogue names but the registry has no
    // entry for, with the payload {"text": "Pairs"}
    await i18next.changeLanguage(language)
    backend([item('g1', 'photo-answer', { text: 'Pairs' })])
    open('?item=g1', [theoryEntry])

    // when its row is shown and chosen
    const [row] = within(
      await screen.findByRole('list', {
        name: i18next.t('items.listLabel', { title: 'Vocabulary' }),
      }),
    ).getAllByRole('button')
    await within(pane()).findByRole('heading', { level: 2 })

    // then the row has an empty icon slot, the short name "Other" and the text "Pairs"
    expect(row.querySelector('svg')).toBeNull()
    expect(row.textContent).toBe(`${texts.items.types.other.short}Pairs`)
    // and the pane shows the head "Other item" alone
    expect(within(pane()).getByRole('heading', { level: 2 }).textContent).toBe(
      texts.items.types.other.full,
    )
    expect(within(pane()).getAllByRole('heading')).toHaveLength(1)
    // and the catalogue's name of the type is shown nowhere for it
    expect(document.body.textContent).not.toContain(photoAnswer)
    cleanup()
  }
})

// Group 2 of #119; task 5.1 added "no question" when leaving.
test('[web-content-items/R7-S3] A type with no entry keeps the "Other" row and its pane shows the head alone', async () => {
  for (const payload of [{ text: 'Fill in' }, {}]) {
    // given an item of the type `unregistered-type`, with a text and in a second run with none
    backend([
      item('g1', 'unregistered-type', payload),
      item('t1', 'theory', { text: 'Hello' }, { position: 2 }),
    ])
    open('?item=g1')

    // when its row is shown and chosen
    const [row] = await rows()
    await within(pane()).findByRole('heading', { level: 2 })

    // then the row has an empty icon slot, the short name "Other" and the text line or none
    expect(row.querySelector('svg')).toBeNull()
    expect(row.textContent).toBe(
      'text' in payload
        ? `${en.items.types.other.short}Fill in`
        : en.items.types.other.short,
    )
    // and the pane shows the head alone: no Title field, editor, footer or preview
    expect(within(pane()).getByRole('heading', { level: 2 }).textContent).toBe(
      en.items.types.other.full,
    )
    expect(pane().querySelector('form, textarea, footer')).toBeNull()
    // the head's checkbox (web-content-items R23) is the only input
    expect(
      Array.from(
        pane().querySelectorAll('input'),
        (input) => input.closest('label')?.textContent,
      ),
    ).toEqual([en.items.hidden.label])
    expect(
      within(pane()).queryByRole('button', { name: en.items.editor.save }),
    ).toBeNull()
    expect(
      within(pane()).queryByRole('button', { name: en.items.editor.discard }),
    ).toBeNull()
    expect(within(pane()).queryByText(en.items.editor.preview.heading)).toBe(
      null,
    )
    expect(within(pane()).getAllByRole('heading')).toHaveLength(1)
    // and nothing sends a PATCH
    expect(writes()).toEqual([])

    // and closing or reloading the tab, "Add item" and choosing another item ask nothing
    const unload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unload)
    expect(unload.defaultPrevented).toBe(false)
    const add = screen.getByRole('button', { name: en.items.add })
    fireEvent.click(add)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(add.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(add)
    fireEvent.click((await rows())[1])
    await waitFor(() => expect(textArea().value).toBe('Hello'))
    expect(screen.queryByRole('dialog')).toBeNull()
    // and so does leaving the page through the rail
    fireEvent.click((await rows())[0])
    await within(pane()).findByRole('heading', {
      level: 2,
      name: en.items.types.other.full,
    })
    fireEvent.click(screen.getByRole('link', { name: en.rail.courses }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Item' })).toBeNull(),
    )
    cleanup()
  }
})

// Group 2 of #119; task 6.1 added the View in the preview and the PATCH of "Save".
test("[web-content-items/R7-S4] The pane renders the entry's Editor with the contract props, follows its onChange in the preview and saves its payload", async () => {
  // given a selected untitled `stub` item with the payload {"value": 1} and the version 4, in a
  // course whose target language is `en`
  const patched: unknown[] = []
  backend(
    [item('s1', 'stub', { value: 1 }, { version: 4 })],
    { instructionLanguage: 'ru', targetLanguage: 'en' },
    {
      [`PATCH ${itemsPath}/s1`]: (init) => {
        patched.push(JSON.parse(String(init?.body)))
        return json(item('s1', 'stub', { value: 2 }, { version: 5 }))
      },
    },
  )
  open('?item=s1', stubRegistry)

  // when the pane is shown
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'button',
    { name: 'Change' },
  )

  // then the Editor first receives the payload, no errors, the content language and onBusy
  await waitFor(() => expect(editorCalls.length).toBeGreaterThan(0))
  const first = editorCalls[0]
  expect(first.payload).toEqual({ value: 1 })
  expect(first.errors).toEqual({})
  expect(first.lang).toBe('en')
  expect(typeof first.onBusy).toBe('function')
  expect(typeof first.registerCheck).toBe('function')
  expect(typeof first.onChange).toBe('function')
  expect(note().textContent).toBe(en.items.editor.note.saved)

  // and the "How students see it" box shows the View over project({"value": 1})
  expect(within(pane()).getByText('Shown {"value":1}')).toBeTruthy()

  // and after "Change" it receives {"value": 2} and the note reads "Unsaved changes"
  fireEvent.click(within(pane()).getByRole('button', { name: 'Change' }))
  await waitFor(() => expect(lastEditorCall().payload).toEqual({ value: 2 }))
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  // and the box shows the View over project({"value": 2}) once the preview delay has passed
  expect(within(pane()).getByText('Shown {"value":1}')).toBeTruthy()
  await within(pane()).findByText('Shown {"value":2}')
  await waitFor(() =>
    expect(viewCalls[viewCalls.length - 1]).toMatchObject({
      content: { value: 2 },
      lang: 'en',
    }),
  )

  // and "Save" sends one PATCH with the version, no title and the payload
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(writes()).toEqual([`PATCH ${itemsPath}/s1`])
  expect(patched).toEqual([{ version: 4, title: null, payload: { value: 2 } }])
})

test('[web-content-items/R7-S7] The preview gives the View the projected content and the content language and no answer props, and its own state sends nothing', async () => {
  // given the `stub` entry whose project returns {"shown": 1} for the payload {"value": 1}
  const projecting: ItemTypeEntry<StubPayload> = {
    ...stubEntry,
    project: (payload) => ({ shown: payload.value }),
  }
  backend([item('s1', 'stub', { value: 1 }, { version: 4 })], {
    instructionLanguage: 'en',
    targetLanguage: 'ru',
  })
  open('?item=s1', [projecting, theoryEntry])

  // when the "How students see it" box is shown
  await within(await screen.findByRole('region', { name: 'Item' })).findByText(
    'Shown {"shown":1}',
  )

  // then the View receives the projected content and the content language, and no onAnswer,
  // answer, disabled or errors prop
  await waitFor(() => expect(viewCalls.length).toBeGreaterThan(0))
  for (const props of viewCalls) {
    expect(props).toEqual({ content: { shown: 1 }, lang: 'ru' })
    expect(
      'onAnswer' in props ||
        'answer' in props ||
        'disabled' in props ||
        'errors' in props,
    ).toBe(false)
  }
  const requestsBefore = fetchMock.mock.calls.length

  // when the teacher presses "Pick"
  fireEvent.click(within(pane()).getByRole('button', { name: 'Pick' }))

  // then only the View's own state changes: no request, no result or mark, the draft and the
  // note as they were
  expect(await within(pane()).findByText('Picked')).toBeTruthy()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(fetchMock.mock.calls.length).toBe(requestsBefore)
  expect(writes()).toEqual([])
  await waitFor(() => expect(editorCalls.length).toBeGreaterThan(0))
  expect(lastEditorCall().payload).toEqual({ value: 1 })
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
})

// Group 2 of #119, with the PATCH of the second press from task 3.1 and the "Discard
// changes?" of the second run from task 5.1.
test('[web-content-items/R7-S5] onBusy holds Save until the Editor is ready, and ends with the item', async () => {
  // given the `stub` item with unsaved changes
  const patched: unknown[] = []
  backend(
    [
      item('s1', 'stub', { value: 1 }, { version: 4 }),
      item('t1', 'theory', { text: 'Hello' }, { position: 2 }),
    ],
    undefined,
    {
      [`PATCH ${itemsPath}/s1`]: (init) => {
        patched.push(JSON.parse(String(init?.body)))
        return json(item('s1', 'stub', { value: 2 }, { version: 5 }))
      },
    },
  )
  open('?item=s1', stubRegistry)
  fireEvent.click(
    await within(
      await screen.findByRole('region', { name: 'Item' }),
    ).findByRole('button', { name: 'Change' }),
  )
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.unsaved),
  )

  // when the teacher presses "Start upload"
  fireEvent.click(within(pane()).getByRole('button', { name: 'Start upload' }))

  // then "Save" is natively disabled and the note reads "Wait for the upload to finish"
  await waitFor(() => expect(saveButton().disabled).toBe(true))
  expect(note().textContent).toBe(en.items.editor.note.busy)
  expect(note().querySelector('svg')).toBeNull()
  await act(() => i18next.changeLanguage('ru'))
  expect(note().textContent).toBe(ru.items.editor.note.busy)
  await act(() => i18next.changeLanguage('en'))
  // and the fields stay editable and "Discard" stays enabled
  expect(titleField().disabled || titleField().readOnly).toBe(false)
  expect(
    (
      within(pane()).getByRole('button', {
        name: 'Change',
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false)
  expect(discardButton().disabled).toBe(false)
  // and a press of "Save" sends nothing
  fireEvent.click(saveButton())
  fireEvent.submit(saveButton().closest('form')!)
  expect(writes()).toEqual([])

  // when the teacher presses "End upload"
  fireEvent.click(within(pane()).getByRole('button', { name: 'End upload' }))

  // then "Save" is enabled and the note reads "Unsaved changes"
  await waitFor(() => expect(saveButton().disabled).toBe(false))
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  expect(writes()).toEqual([])

  // and the second press of "Save" sends one PATCH
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(writes()).toEqual([`PATCH ${itemsPath}/s1`])
  expect(patched).toEqual([{ version: 4, title: null, payload: { value: 2 } }])
  cleanup()

  // and in a second run the busy state ends with the item, and late calls change nothing
  editorCalls.length = 0
  backend([
    item('s1', 'stub', { value: 1 }, { version: 4 }),
    item('t1', 'theory', { text: 'Hello' }, { position: 2 }),
  ])
  open('?item=s1', stubRegistry)
  fireEvent.click(
    await within(
      await screen.findByRole('region', { name: 'Item' }),
    ).findByRole('button', { name: 'Change' }),
  )
  fireEvent.click(within(pane()).getByRole('button', { name: 'Start upload' }))
  await waitFor(() => expect(saveButton().disabled).toBe(true))
  await waitFor(() => expect(editorCalls.length).toBeGreaterThan(0))
  const kept = lastEditorCall()
  // the teacher chooses the theory item and confirms "Discard changes" (R8-S22)
  fireEvent.click((await rows())[1])
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
  await waitFor(() => expect(textArea().value).toBe('Hello'))
  expect(screen.queryByRole('dialog')).toBeNull()
  act(() => {
    kept.onBusy(true)
    kept.onChange({ value: 3 })
  })
  expect(saveButton().disabled).toBe(false)
  expect(note().textContent).toBe(en.items.editor.note.saved)
  // and choosing the `stub` item again shows its saved payload with "Save" enabled
  const callsBefore = editorCalls.length
  fireEvent.click((await rows())[0])
  await waitFor(() => expect(editorCalls.length).toBeGreaterThan(callsBefore))
  expect(lastEditorCall().payload).toEqual({ value: 1 })
  expect(saveButton().disabled).toBe(false)
  expect(note().textContent).toBe(en.items.editor.note.saved)
})

// Group 2 of #119; task 3.1 covers Enter in the Title field with the e2e test of the same ID
// in `e2e/items.spec.ts` (jsdom has no implicit submission).
test('[web-content-items/R7-S12] The Title field above the editor holds the saved title, and typing in it keeps the head', async () => {
  const runs = [
    { title: 'Greetings', language: 'en', heading: 'Greetings' },
    { title: null, language: 'en', heading: en.items.types.theory.full },
    { title: 'Greetings', language: 'ru', heading: 'Greetings' },
  ]
  for (const run of runs) {
    // given a selected theory item, titled or not, in the UI language of the run
    await i18next.changeLanguage(run.language)
    const bundle = run.language === 'ru' ? ru : en
    backend([item('t1', 'theory', { text: 'Hello' }, { title: run.title })])
    open('?item=t1')
    await within(
      await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
    ).findByRole('heading', { level: 2 })

    // when the editor is shown
    const title = titleField()

    // then above the type's editor a single-line field "Title (optional)" holds the title,
    // with no maxlength and no placeholder in place of the label
    expect(within(pane()).getByLabelText(bundle.items.editor.titleLabel)).toBe(
      title,
    )
    expect(title.tagName).toBe('INPUT')
    expect(title.type).toBe('text')
    expect(title.value).toBe(run.title ?? '')
    expect(title.hasAttribute('maxlength')).toBe(false)
    expect(title.hasAttribute('placeholder')).toBe(false)
    expect(
      title.compareDocumentPosition(textArea()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // and after typing "!" at its end the note reads "Unsaved changes" and the heading keeps
    // the saved title, or the type's full name
    fireEvent.change(title, { target: { value: `${run.title ?? ''}!` } })
    expect(titleField().value).toBe(`${run.title ?? ''}!`)
    expect(note().textContent).toBe(bundle.items.editor.note.unsaved)
    expect(within(pane()).getByRole('heading', { level: 2 }).textContent).toBe(
      run.heading,
    )
    cleanup()
  }
})

test('[web-content-items/R8-S2] Typing makes the changes unsaved while the head and the row keep the saved state', async () => {
  const runs: {
    change: () => void
    unsaved: boolean
  }[] = [
    // the teacher types "!" at the end of the text
    {
      change: () =>
        fireEvent.change(textArea(), { target: { value: 'Hello!' } }),
      unsaved: true,
    },
    // the teacher changes the title to "Hi"
    {
      change: () => fireEvent.change(titleField(), { target: { value: 'Hi' } }),
      unsaved: true,
    },
    // the teacher types "!" and deletes it again
    {
      change: () => {
        fireEvent.change(textArea(), { target: { value: 'Hello!' } })
        fireEvent.change(textArea(), { target: { value: 'Hello' } })
      },
      unsaved: false,
    },
  ]
  for (const run of runs) {
    // given a theory item saved with the title "Greetings" and the text "Hello"
    backend([item('t1', 'theory', { text: 'Hello' }, { title: 'Greetings' })])
    open('?item=t1')
    await within(
      await screen.findByRole('region', { name: 'Item' }),
    ).findByRole('heading', { level: 2 })
    expect(discardButton().disabled).toBe(true)

    // when the teacher changes the draft
    run.change()

    // then the note and "Discard" say whether there are unsaved changes
    if (run.unsaved) {
      expect(note().textContent).toBe(en.items.editor.note.unsaved)
      expect(note().querySelector('svg')).toBeNull()
      expect(discardButton().disabled).toBe(false)
      await act(() => i18next.changeLanguage('ru'))
      expect(note().textContent).toBe(ru.items.editor.note.unsaved)
      await act(() => i18next.changeLanguage('en'))
    } else {
      expect(note().textContent).toBe(en.items.editor.note.saved)
      expect(note().querySelector('svg')).not.toBeNull()
      expect(discardButton().disabled).toBe(true)
    }
    // and the head and the row show the saved state
    expect(within(pane()).getByRole('heading', { level: 2 }).textContent).toBe(
      'Greetings',
    )
    expect((await rows())[0].textContent).toBe(
      `${en.items.types.theory.short}Hello`,
    )
    cleanup()
  }

  // and an emptied Title field equals a saved title that is null
  backend([item('t1', 'theory', { text: 'Hello' })])
  open('?item=t1')
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'heading',
    { level: 2 },
  )
  fireEvent.change(titleField(), { target: { value: 'a' } })
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  fireEvent.change(titleField(), { target: { value: '' } })
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)
})

// ---- Save errors at payload paths (task 3.2 of #119) ----

// A 400 `VALIDATION_FAILED` answer with the field errors given.
function invalid(errors: { field: string; code: string }[]) {
  return new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    {
      status: 400,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  )
}

// A promise that opens when `release()` is called: a held PATCH answers after it.
function gate() {
  let release!: () => void
  const opened = new Promise<void>((resolve) => (release = resolve))
  return { opened, release }
}

// The `stub` entry of R7-S6 and R7-S13: a list of texts whose Editor renders one input per
// path of `paths` ("Text 1", "Text 2", …), marks an input invalid when its path is a key of
// `errors`, and records the `errors` of every render.
type ListPayload = { items: { text: string }[] }
const listErrors: PayloadErrors[] = []
function listEntry(paths: readonly string[]): ItemTypeEntry<ListPayload> {
  function ListEditor({ payload, onChange, errors }: EditorProps<ListPayload>) {
    useLayoutEffect(() => {
      listErrors.push(errors)
    })
    return (
      <div>
        {paths.map((path, index) => (
          <label key={path}>
            {`Text ${index + 1}`}
            <input
              value={payload.items[index]?.text ?? ''}
              aria-invalid={errors[path] ? true : undefined}
              onChange={(event) =>
                onChange({
                  items: payload.items.map((entry, at) =>
                    at === index ? { text: event.target.value } : entry,
                  ),
                })
              }
            />
          </label>
        ))}
      </div>
    )
  }
  return {
    code: 'stub',
    names: {
      short: 'test.stub.short',
      full: 'test.stub.full',
      description: 'test.stub.description',
    },
    icon: 'tTheory',
    initialPayload: () => ({ items: [{ text: '' }] }),
    outlineText: (payload) => payload.items[0]?.text ?? '',
    Editor: ListEditor,
    project: (payload) => payload,
    View: () => null,
  }
}
const lastListErrors = () => listErrors[listErrors.length - 1]
const textInput = (index: number) =>
  within(pane()).getByRole('textbox', {
    name: `Text ${index}`,
  }) as HTMLInputElement

test('[web-content-items/R7-S6] The Editor receives the errors at its payload paths, focus goes to its first invalid control, and the next Save clears them', async () => {
  // given the `stub` entry with two texts, and the PATCH answered 400 VALIDATION_FAILED at
  // `payload.items.0.text` and `payload.items.1.text`; the second PATCH held
  listErrors.length = 0
  const held = gate()
  let patches = 0
  backend(
    [
      item(
        's1',
        'stub',
        { items: [{ text: 'one' }, { text: 'two' }] },
        { version: 2 },
      ),
    ],
    undefined,
    {
      [`PATCH ${itemsPath}/s1`]: async () => {
        patches++
        if (patches === 1) {
          return invalid([
            { field: 'payload.items.0.text', code: 'REQUIRED' },
            { field: 'payload.items.1.text', code: 'TOO_LONG' },
          ])
        }
        await held.opened
        return json(
          item(
            's1',
            'stub',
            { items: [{ text: '' }, { text: 'two' }] },
            { version: 3 },
          ),
        )
      },
    },
  )
  open('?item=s1', [
    listEntry(['payload.items.0.text', 'payload.items.1.text']),
  ])
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Text 2' },
  )
  fireEvent.change(textInput(1), { target: { value: '' } })
  saveButton().focus()

  // when the teacher presses "Save"
  fireEvent.click(saveButton())

  // then the Editor receives the errors keyed by the backend field path, indexes as numbers
  await waitFor(() =>
    expect(lastListErrors()).toEqual({
      'payload.items.0.text': ['REQUIRED'],
      'payload.items.1.text': ['TOO_LONG'],
    }),
  )
  // and focus is on the first control in document order that the Editor marks invalid
  expect(textInput(1).getAttribute('aria-invalid')).toBe('true')
  expect(textInput(2).getAttribute('aria-invalid')).toBe('true')
  await waitFor(() => expect(document.activeElement).toBe(textInput(1)))
  // and no banner is shown in the footer and the Title field is not marked invalid
  expect(within(pane()).queryByRole('alert')).toBeNull()
  expect(titleField().getAttribute('aria-invalid')).toBeNull()
  expect(saveButton().disabled).toBe(false)
  // and focus stays there after the request has ended
  await act(() => Promise.resolve())
  expect(document.activeElement).toBe(textInput(1))

  // and when the next Save starts the Editor receives `errors` {} again
  fireEvent.click(saveButton())
  await waitFor(() => expect(patches).toBe(2))
  await waitFor(() => expect(lastListErrors()).toEqual({}))
  expect(textInput(1).getAttribute('aria-invalid')).toBeNull()
  expect(textInput(2).getAttribute('aria-invalid')).toBeNull()
  held.release()
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(writes()).toEqual([`PATCH ${itemsPath}/s1`, `PATCH ${itemsPath}/s1`])
})

test('[web-content-items/R7-S13] A payload error the Editor shows at no control falls back to the footer banner with focus on "Save"', async () => {
  // given the `stub` entry with a control only for `payload.items.0.text`, unsaved changes,
  // focus on "Save" and the PATCH answered 400 VALIDATION_FAILED at `payload.items.5.text`
  listErrors.length = 0
  backend(
    [item('s1', 'stub', { items: [{ text: 'one' }] }, { version: 2 })],
    undefined,
    {
      [`PATCH ${itemsPath}/s1`]: () =>
        invalid([{ field: 'payload.items.5.text', code: 'REQUIRED' }]),
    },
  )
  open('?item=s1', [listEntry(['payload.items.0.text'])])
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Text 1' },
  )
  fireEvent.change(textInput(1), { target: { value: 'one!' } })
  saveButton().focus()

  // when the teacher presses "Save"
  fireEvent.click(saveButton())

  // then the Editor receives the error at its path
  await waitFor(() =>
    expect(lastListErrors()).toEqual({ 'payload.items.5.text': ['REQUIRED'] }),
  )
  // and, no control being marked invalid, the footer banner reads "Some of the entered values
  // are not valid." with role="alert"
  const banner = await within(pane()).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(saveButton().closest('footer')!.contains(banner)).toBe(true)
  expect(pane().querySelector('form [aria-invalid="true"]')).toBeNull()
  // and focus is on "Save", not on <body>
  await waitFor(() => expect(document.activeElement).toBe(saveButton()))
  expect(saveButton().disabled).toBe(false)
  // and the typed payload stays and the note reads "Unsaved changes"
  expect(textInput(1).value).toBe('one!')
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  // and the banner follows the UI language
  await act(() => i18next.changeLanguage('ru'))
  expect(within(pane()).getByRole('alert').textContent).toBe(
    ru.errors.VALIDATION_FAILED,
  )
  expect(writes()).toEqual([`PATCH ${itemsPath}/s1`])
})

test('[web-content-items/R7-S14] A payload error shown by some controls and not by others adds the footer banner, and the normal case adds none', async () => {
  // given the `stub` entry with controls for `payload.items.0.text` and `payload.items.1.text`,
  // unsaved changes, focus on "Save" and the PATCH answered 400 at `payload.items.0.text` and
  // `payload.items.5.text`
  listErrors.length = 0
  let answer = [
    { field: 'payload.items.0.text', code: 'REQUIRED' },
    { field: 'payload.items.5.text', code: 'REQUIRED' },
  ]
  backend(
    [
      item(
        's1',
        'stub',
        { items: [{ text: 'one' }, { text: 'two' }] },
        { version: 2 },
      ),
    ],
    undefined,
    { [`PATCH ${itemsPath}/s1`]: () => invalid(answer) },
  )
  open('?item=s1', [
    listEntry(['payload.items.0.text', 'payload.items.1.text']),
  ])
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Text 2' },
  )
  fireEvent.change(textInput(1), { target: { value: 'one!' } })
  saveButton().focus()

  // when the teacher presses "Save"
  fireEvent.click(saveButton())

  // then the Editor receives both keys and marks one control, and the footer banner is added
  // to that mark
  await waitFor(() =>
    expect(lastListErrors()).toEqual({
      'payload.items.0.text': ['REQUIRED'],
      'payload.items.5.text': ['REQUIRED'],
    }),
  )
  const banner = await within(pane()).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(saveButton().closest('footer')!.contains(banner)).toBe(true)
  expect(textInput(1).getAttribute('aria-invalid')).toBe('true')
  expect(textInput(2).getAttribute('aria-invalid')).toBeNull()
  // and focus is on the first marked control, not on the banner; the values and the note stay
  await act(() => Promise.resolve())
  expect(document.activeElement).toBe(textInput(1))
  expect(textInput(1).value).toBe('one!')
  expect(note().textContent).toBe(en.items.editor.note.unsaved)

  // when both controls are marked (the third run), no banner is shown
  answer = [
    { field: 'payload.items.0.text', code: 'REQUIRED' },
    { field: 'payload.items.1.text', code: 'TOO_LONG' },
  ]
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(textInput(2).getAttribute('aria-invalid')).toBe('true'),
  )
  expect(textInput(1).getAttribute('aria-invalid')).toBe('true')
  expect(within(pane()).queryByRole('alert')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(textInput(1)))

  // when the Title field is marked and one payload key is shown at no control (the fourth
  // run's rule, over a PATCH), the marked Title field does not hide the banner
  answer = [
    { field: 'title', code: 'TOO_LONG' },
    { field: 'payload.items.5.text', code: 'REQUIRED' },
  ]
  saveButton().focus()
  fireEvent.click(saveButton())
  const mixed = await within(pane()).findByRole('alert')
  expect(mixed.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(titleField().getAttribute('aria-invalid')).toBe('true')
  expect(textInput(1).getAttribute('aria-invalid')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  expect(writes()).toEqual([
    `PATCH ${itemsPath}/s1`,
    `PATCH ${itemsPath}/s1`,
    `PATCH ${itemsPath}/s1`,
  ])
})

test("[web-content-items/R7-S14] A payload error shown by some controls and not by others adds the footer banner for a draft's first Save (the second and fourth runs)", async () => {
  // given a draft type whose Editor renders controls for `payload.items.0.text` and
  // `payload.items.1.text` only, the draft open, and the first Save's POST answered 400
  listErrors.length = 0
  const draftEntry = {
    ...listEntry(['payload.items.0.text', 'payload.items.1.text']),
    code: 'stub-list-draft',
    initialPayload: () => null,
    draftPayload: () => ({ items: [{ text: '' }, { text: '' }] }),
  } as AnyItemTypeEntry
  let answer = [
    { field: 'payload.items.0.text', code: 'REQUIRED' },
    { field: 'payload.items.5.text', code: 'REQUIRED' },
  ]
  backend([], undefined, { [`POST ${itemsPath}`]: () => invalid(answer) })
  open('', [draftEntry])
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(
      screen.getByRole('list', { name: en.items.picker.label }),
    ).getAllByRole('button')[0],
  )
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Text 2' },
  )
  fireEvent.change(textInput(1), { target: { value: 'one' } })
  saveButton().focus()

  // when the teacher presses "Save" (second run)
  fireEvent.click(saveButton())

  // then the Editor receives both keys, marks one control, and the footer banner is added,
  // with focus on the marked control
  await waitFor(() =>
    expect(lastListErrors()).toEqual({
      'payload.items.0.text': ['REQUIRED'],
      'payload.items.5.text': ['REQUIRED'],
    }),
  )
  const banner = await within(pane()).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(saveButton().closest('footer')!.contains(banner)).toBe(true)
  expect(textInput(1).getAttribute('aria-invalid')).toBe('true')
  expect(textInput(2).getAttribute('aria-invalid')).toBeNull()
  await act(() => Promise.resolve())
  expect(document.activeElement).toBe(textInput(1))
  expect(textInput(1).value).toBe('one')
  expect(note().textContent).toBe(en.items.draft.notSaved)

  // when the Title field is marked and one payload key is shown at no control (fourth run),
  // the marked Title field does not hide the banner, and focus is on the Title field
  answer = [
    { field: 'title', code: 'TOO_LONG' },
    { field: 'payload.items.5.text', code: 'REQUIRED' },
  ]
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(titleField().getAttribute('aria-invalid')).toBe('true'),
  )
  const mixed = await within(pane()).findByRole('alert')
  expect(mixed.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(textInput(1).getAttribute('aria-invalid')).toBeNull()
  expect(textInput(2).getAttribute('aria-invalid')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  expect(writes()).toEqual([`POST ${itemsPath}`, `POST ${itemsPath}`])
})

test("[web-content-items/R2-S29] The pick branches on the entry's initialPayload: a payload creates, null sends nothing and never posts null", async () => {
  // given a registry of "Stub ready" (a payload) and "Stub draft" (null), the picker open
  const entryOf = (
    code: string,
    key: string,
    initial: { value: string } | null,
  ): AnyItemTypeEntry =>
    ({
      code,
      names: {
        short: `test.${key}.short`,
        full: `test.${key}.full`,
        description: `test.${key}.description`,
      },
      icon: 'tTheory',
      initialPayload: () => initial,
      ...(initial === null ? { draftPayload: () => ({ value: '' }) } : {}),
      outlineText: () => '',
      Editor: () => null,
      project: (payload: unknown) => payload,
      View: () => null,
    }) as AnyItemTypeEntry
  const registry = [
    entryOf('stub-ready', 'stubReady', { value: 'x' }),
    entryOf('stub-draft', 'stubDraft', null),
  ]
  const posted: unknown[] = []
  const held = gate()
  backend([], undefined, {
    [`POST ${itemsPath}`]: async (init) => {
      posted.push(JSON.parse(String(init?.body)))
      await held.opened
      return json(item('n1', 'stub-ready', { value: 'x' }), 201)
    },
  })
  open('', registry)
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  const entries = () =>
    within(
      screen.getByRole('list', { name: en.items.picker.label }),
    ).getAllByRole('button')

  // when the teacher activates "Stub ready"
  fireEvent.click(entries()[0])

  // then one POST is sent with the code and the payload and no title, and the entry is busy
  await waitFor(() => expect(posted).toHaveLength(1))
  expect(posted[0]).toEqual({ type: 'stub-ready', payload: { value: 'x' } })
  expect(entries()[0].textContent).toContain(en.items.adding)
  expect(entries()[0].getAttribute('aria-busy')).toBe('true')
  held.release()
  await waitFor(() =>
    expect(
      screen.queryByRole('list', { name: en.items.picker.label }),
    ).toBeNull(),
  )

  // and in a second run "Stub draft" sends no request and shows no busy state (once the
  // created item has taken the focus, which would otherwise close the open panel)
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  fireEvent.click(screen.getByRole('button', { name: en.items.add }))
  const draftEntry = entries()[1]
  fireEvent.click(draftEntry)
  expect(draftEntry.getAttribute('aria-busy')).toBeNull()
  expect(draftEntry.textContent).not.toContain(en.items.adding)
  expect(writes()).toEqual([`POST ${itemsPath}`])
  expect(posted).toHaveLength(1)

  // and the draft opens as R15-S1 says: its row, selected, is last
  const draftRow = await screen.findByRole('button', {
    name: 'Draft, Not saved yet',
  })
  expect(draftRow.getAttribute('aria-current')).toBe('true')
  expect((await rows()).at(-1)).toBe(draftRow)
  expect(writes()).toEqual([`POST ${itemsPath}`])
})

test('[web-content-items/R8-S22] A second press while "Discard changes?" is open asks no second question and keeps the first leave, which runs once the dialog has closed', async () => {
  // given the items A, B and C, B open with unsaved changes
  backend([
    item('a1', 'theory', { text: 'Item A' }),
    item('b1', 'theory', { text: 'Item B' }, { position: 2 }),
    item('c1', 'theory', { text: 'Item C' }, { position: 3 }),
  ])
  open('?item=b1')
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  fireEvent.change(textArea(), { target: { value: 'Item B typed' } })
  const [rowA, , rowC] = await rows()
  const add = screen.getByRole('button', { name: en.items.add })

  // when the teacher presses the row of C, and then, with the dialog open, the row of A and
  // "Add item" (jsdom has no inert page behind a modal dialog)
  fireEvent.click(rowC)
  await screen.findByRole('dialog')
  fireEvent.click(rowA)
  fireEvent.click(add)

  // then one dialog is open, B stays open with its draft, and no picker opened
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(textArea().value).toBe('Item B typed')
  expect(add.getAttribute('aria-expanded')).toBe('false')

  // when the teacher activates "Discard changes"
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the first press's leave runs: C is selected with focus on its row, not A, and the
  // Title field does not take the focus
  await waitFor(() => expect(textArea().value).toBe('Item C'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(rowC.getAttribute('aria-current')).toBe('true')
  expect(rowA.getAttribute('aria-current')).toBeNull()
  await waitForFocus(rowC)
  // and choosing B again shows its saved text
  fireEvent.click(rowA)
  await waitFor(() => expect(textArea().value).toBe('Item A'))
  fireEvent.click((await rows())[1])
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  expect(note().textContent).toBe(en.items.editor.note.saved)
})

// Task 6.1 of #119: the preview is set at once on a confirmed Discard and on opening another
// item, and an update pending from the typing before never reaches the box (design.md
// decision 7).
test('[web-content-items/R8-S30] Within the pause a confirmed Discard or another item shows its text in the box at once, never the typed text', async () => {
  // given the items A and B, A open
  backend([
    item('a1', 'theory', { text: 'Item A' }),
    item('b1', 'theory', { text: 'Item B' }, { position: 2 }),
  ])
  open('?item=a1')
  await waitFor(() => expect(textArea().value).toBe('Item A'))
  const box = () =>
    within(pane()).getByRole('heading', {
      level: 3,
      name: en.items.editor.preview.heading,
    }).parentElement!.nextElementSibling as HTMLElement
  expect(box().textContent).toBe('Item A')

  // when the teacher types, the box follows, the teacher types more and, within the pause,
  // confirms "Discard changes"
  fireEvent.change(textArea(), { target: { value: 'Item A typed' } })
  await waitFor(() => expect(box().textContent).toBe('Item A typed'))
  fireEvent.change(textArea(), { target: { value: 'Item A typed more' } })
  fireEvent.click(discardButton())
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the box shows the saved text at once and keeps it after the pause
  await waitFor(() => expect(textArea().value).toBe('Item A'))
  expect(box().textContent).toBe('Item A')
  await new Promise((resolve) => setTimeout(resolve, 400))
  expect(box().textContent).toBe('Item A')

  // when the teacher types again, the box follows, the teacher types more and, within the
  // pause, chooses B and confirms the leave
  fireEvent.change(textArea(), { target: { value: 'Item A again' } })
  await waitFor(() => expect(box().textContent).toBe('Item A again'))
  fireEvent.change(textArea(), { target: { value: 'Item A again more' } })
  fireEvent.click((await rows())[1])
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the box shows B's text as soon as B is open, and never A's typed text
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  expect(box().textContent).toBe('Item B')
  await new Promise((resolve) => setTimeout(resolve, 400))
  expect(box().textContent).toBe('Item B')
  expect(writes()).toEqual([])
})

test('A confirmed Discard focuses the Title field in the pass of the confirm, before the render that shows the saved text', async () => {
  // given the item A open with unsaved changes, and a record of the box's text whenever the
  // Title field takes the focus
  backend([item('a1', 'theory', { text: 'Item A' })])
  open('?item=a1')
  await waitFor(() => expect(textArea().value).toBe('Item A'))
  const title = titleField()
  fireEvent.change(textArea(), { target: { value: 'Item A typed' } })
  fireEvent.click(discardButton())
  const dialog = await screen.findByRole('dialog')
  const focusedWith: string[] = []
  title.addEventListener('focus', () => focusedWith.push(textArea().value))

  // when the teacher activates "Discard changes"
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.items.discard.confirm }),
  )

  // then the Title field holds the focus once, and took it while the box still held the typed
  // text: the focus does not wait for a later render, where a focus change could precede it
  await waitFor(() => expect(textArea().value).toBe('Item A'))
  await waitFor(() => expect(document.activeElement).toBe(title))
  expect(focusedWith).toEqual(['Item A typed'])
})

// A 409 of the Save of the item A typed, the banner with "Load saved version" shown.
async function openConflict() {
  backend([item('a1', 'theory', { text: 'Item A' })], undefined, {
    [`PATCH ${itemsPath}/a1`]: () => problem(409, 'VERSION_CONFLICT'),
  })
  open('?item=a1')
  await waitFor(() => expect(textArea().value).toBe('Item A'))
  const title = titleField()
  fireEvent.change(textArea(), { target: { value: 'Item A typed' } })
  fireEvent.click(saveButton())
  const load = await screen.findByRole('button', {
    name: en.items.editor.conflict.load,
  })
  const focusedWith: string[] = []
  title.addEventListener('focus', () => focusedWith.push(textArea().value))
  return { title, load, focusedWith }
}

test('A confirmed "Load saved version" focuses the Title field in the pass of the confirm, before the render that shows the saved text', async () => {
  // given a conflict banner over unsaved changes, and a record of the box's text whenever
  // the Title field takes the focus
  const { title, load, focusedWith } = await openConflict()
  fireEvent.click(load)
  const dialog = await screen.findByRole('dialog')

  // when the teacher confirms "Discard changes"
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.items.discard.confirm }),
  )

  // then the Title field holds the focus once, and took it while the box still held the typed
  // text
  await waitFor(() => expect(textArea().value).toBe('Item A'))
  await waitFor(() => expect(document.activeElement).toBe(title))
  expect(focusedWith).toEqual(['Item A typed'])
})

test('"Load saved version" with nothing unsaved asks nothing and focuses the Title field', async () => {
  // given a conflict banner and the text typed back to the saved one
  const { title, load } = await openConflict()
  fireEvent.change(textArea(), { target: { value: 'Item A' } })

  // when the teacher presses "Load saved version"
  fireEvent.click(load)

  // then no question is asked and the Title field holds the focus
  await waitFor(() => expect(document.activeElement).toBe(title))
  expect(screen.queryByRole('dialog')).toBeNull()
})

// The F1 to F3 fixes of the bug-hunting pass (M27, M33): the open item is gone for a list
// answer, a Save that answered 404 after a leave, and the note of the gone state.
const twoItems = () => [
  item('a1', 'theory', { text: 'Item A' }),
  item('b1', 'theory', { text: 'Item B' }, { position: 2 }),
]
// The note of the footer, which has no "Save" to find it by in the gone state.
const goneNote = () => pane().querySelector('footer')!.lastElementChild!
const goneBanner = () => within(pane()).getByRole('alert')

test('[web-content-items/R8-S19] A "Try again" of the list after a move whose list answer no longer holds the open item with unsaved changes shows the gone state with the typed text, not a silent drop', async () => {
  // given B open, moved up, the reload failing (the alert with "Try again" stays), then more
  // typed, and B deleted in another tab
  let lists = 0
  backend(twoItems(), undefined, {
    [`GET ${itemsPath}`]: () => {
      lists++
      if (lists === 1) return json(twoItems())
      return lists === 2
        ? problem(500, 'INTERNAL_ERROR')
        : json([item('a1', 'theory', { text: 'Item A' })])
    },
    [`PATCH ${itemsPath}/b1/position`]: () =>
      json(item('b1', 'theory', { text: 'Item B' })),
  })
  open('?item=b1')
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  fireEvent.click(within(pane()).getByRole('button', { name: /^Up:/ }))
  const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
  fireEvent.change(textArea(), { target: { value: 'Item B typed' } })

  // when the teacher presses "Try again" and the list answers without B
  fireEvent.click(retry)

  // then the editor shows the gone state with the typed text and "Close item", no "Save"
  await waitFor(() =>
    expect(goneBanner().textContent).toContain(en.items.editor.gone.message),
  )
  expect(textArea().value).toBe('Item B typed')
  expect(
    within(pane()).getByRole('button', { name: en.items.editor.gone.close }),
  ).toBeTruthy()
  expect(
    within(pane()).queryByRole('button', { name: en.items.editor.save }),
  ).toBeNull()
  expect(goneNote().textContent).toBe(en.items.editor.note.unsaved)
})

test('[web-content-items/R1-S17] The same list answer with no unsaved changes still drops the id and shows the prompt', async () => {
  // given B open with no typed text, moved up, the reload failing, and B then deleted
  let lists = 0
  backend(twoItems(), undefined, {
    [`GET ${itemsPath}`]: () => {
      lists++
      if (lists === 1) return json(twoItems())
      return lists === 2
        ? problem(500, 'INTERNAL_ERROR')
        : json([item('a1', 'theory', { text: 'Item A' })])
    },
    [`PATCH ${itemsPath}/b1/position`]: () =>
      json(item('b1', 'theory', { text: 'Item B' })),
  })
  open('?item=b1')
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  fireEvent.click(within(pane()).getByRole('button', { name: /^Up:/ }))

  // when "Try again" answers without B
  fireEvent.click(await screen.findByRole('button', { name: en.ui.tryAgain }))

  // then the prompt shows
  expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
})

// B with unsaved changes, its Save answering 404 (the item deleted elsewhere).
let deleted = false
async function typedBThenSave(answer: () => Response | Promise<Response>) {
  deleted = false
  backend(twoItems(), undefined, {
    [`GET ${itemsPath}`]: () =>
      json(deleted ? twoItems().slice(0, 1) : twoItems()),
    [`PATCH ${itemsPath}/b1`]: answer,
  })
  open('?item=b1')
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  fireEvent.change(textArea(), { target: { value: 'Item B typed' } })
  fireEvent.click(saveButton())
}

test('[web-content-items/R8-S19] A gone state entered with its row kept removes the row when another item is chosen', async () => {
  // given B in the gone state after a Save answered 404, its row still listed, the backend
  // no longer holding B
  await typedBThenSave(() => {
    deleted = true
    return problem(404)
  })
  await waitFor(() => expect(goneBanner()).toBeTruthy())
  expect(await rows()).toHaveLength(2)

  // when the teacher chooses A and confirms "Discard changes"
  fireEvent.click((await rows())[0])
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
  await waitFor(() => expect(textArea().value).toBe('Item A'))

  // then the list is requested again and the row of B is gone
  await waitFor(async () => expect(await rows()).toHaveLength(1))
})

test('[web-content-items/R8-S19] After a confirmed "Add item" discard from the gone state the note still reads "Unsaved changes"', async () => {
  // given B in the gone state after a Save answered 404
  await typedBThenSave(() => problem(404))
  await waitFor(() => expect(goneBanner()).toBeTruthy())

  // when the teacher presses "Add item" and confirms "Discard changes"
  fireEvent.click(screen.getByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the gone state stays and its note is not "Saved"
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', { name: en.items.add })
        .getAttribute('aria-expanded'),
    ).toBe('true'),
  )
  expect(goneBanner()).toBeTruthy()
  expect(goneNote().textContent).toBe(en.items.editor.note.unsaved)
})

// The `stub` entry of R7-S15 and R7-S16: its Editor registers one check, which returns
// `{"payload.value": ["BAD"]}` while the value is "x" and `{}` otherwise, marks its input
// invalid for each key it receives, and records the `errors` of every render.
type CheckPayload = { value: string }
const checkErrors: PayloadErrors[] = []
let checkCalls = 0
function CheckEditor({
  payload,
  onChange,
  errors,
  registerCheck,
}: EditorProps<CheckPayload>) {
  const latest = useRef(payload)
  useEffect(() => {
    latest.current = payload
  })
  useEffect(() => {
    registerCheck(() => {
      checkCalls++
      const found: PayloadErrors =
        latest.current.value === 'x' ? { 'payload.value': ['BAD'] } : {}
      return found
    })
    return () => registerCheck(null)
  }, [registerCheck])
  useLayoutEffect(() => {
    checkErrors.push(errors)
  })
  return (
    <div>
      <label>
        Value
        <input
          value={payload.value}
          aria-invalid={errors['payload.value'] ? true : undefined}
          onChange={(event) => onChange({ value: event.target.value })}
        />
      </label>
      <button type="button" onClick={() => registerCheck(null)}>
        Remove check
      </button>
    </div>
  )
}
const checkEntry: ItemTypeEntry<CheckPayload> = {
  code: 'stub',
  names: {
    short: 'test.stub.short',
    full: 'test.stub.full',
    description: 'test.stub.description',
  },
  icon: 'tTheory',
  initialPayload: () => ({ value: 'a' }),
  outlineText: (payload) => payload.value,
  Editor: CheckEditor,
  project: (payload) => payload,
  View: () => null,
}
const valueInput = () =>
  within(pane()).getByRole('textbox', { name: 'Value' }) as HTMLInputElement
const lastCheckErrors = () => checkErrors[checkErrors.length - 1]

async function openCheckItem(routes: Record<string, Route> = {}) {
  checkErrors.length = 0
  checkCalls = 0
  backend([item('s1', 'stub', { value: 'a' }, { version: 2 })], undefined, {
    [`PATCH ${itemsPath}/s1`]: () =>
      json(item('s1', 'stub', { value: 'y' }, { version: 3 })),
    ...routes,
  })
  open('?item=s1', [checkEntry, theoryEntry])
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Value' },
  )
}

// What a stopped Save leaves: no request, the errors at the Editor's input with focus on it,
// no banner, "Save" idle and enabled, the typed value and the note unchanged.
function expectStopped(note_: string) {
  expect(lastCheckErrors()).toEqual({ 'payload.value': ['BAD'] })
  expect(valueInput().getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(valueInput())
  expect(within(pane()).queryByRole('alert')).toBeNull()
  expect(saveButton().disabled).toBe(false)
  expect(saveButton().textContent).toBe(en.items.editor.save)
  expect(saveButton().getAttribute('aria-busy')).toBeNull()
  expect(valueInput().value).toBe('x')
  expect(note().textContent).toBe(note_)
}

test('[web-content-items/R7-S15] A check the Editor registers stops the Save of a saved item before any request, and the next Save clears the errors and sends once the check finds nothing', async () => {
  // given a saved `stub` item with the value "x" typed
  await openCheckItem()
  fireEvent.change(valueInput(), { target: { value: 'x' } })
  saveButton().focus()

  // when the teacher presses "Save"
  fireEvent.click(saveButton())

  // then the check ran, no PATCH was sent and the Editor has the errors
  await waitFor(() =>
    expect(valueInput().getAttribute('aria-invalid')).toBe('true'),
  )
  await waitFor(() => expect(document.activeElement).toBe(valueInput()))
  expect(checkCalls).toBe(1)
  expect(writes()).toEqual([])
  expectStopped(en.items.editor.note.unsaved)

  // and the next Save with a value the check accepts starts with the errors cleared, then
  // sends once, as R8-S3 says
  fireEvent.change(valueInput(), { target: { value: 'y' } })
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(checkCalls).toBe(2)
  expect(lastCheckErrors()).toEqual({})
  expect(valueInput().getAttribute('aria-invalid')).toBeNull()
  expect(writes()).toEqual([`PATCH ${itemsPath}/s1`])
})

test('[web-content-items/R7-S15] The first Save of a draft is stopped the same way, and "Not saved yet" stays', async () => {
  // given a `stub` draft (null initial payload) with the value "x" typed
  checkErrors.length = 0
  checkCalls = 0
  const draftEntry = {
    ...checkEntry,
    initialPayload: () => null,
    draftPayload: () => ({ value: '' }),
  } as AnyItemTypeEntry
  backend([], undefined, {
    [`POST ${itemsPath}`]: () => json(item('s1', 'stub', { value: 'y' }), 201),
  })
  open('', [draftEntry])
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(
      screen.getByRole('list', { name: en.items.picker.label }),
    ).getAllByRole('button')[0],
  )
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Value' },
  )
  fireEvent.change(valueInput(), { target: { value: 'x' } })
  saveButton().focus()

  // when the teacher presses "Save"
  fireEvent.click(saveButton())

  // then no POST is sent, and the Editor has the errors
  await waitFor(() => expect(document.activeElement).toBe(valueInput()))
  expect(writes()).toEqual([])
  expectStopped(en.items.draft.notSaved)

  // and once the check finds nothing the POST is sent once
  fireEvent.change(valueInput(), { target: { value: 'y' } })
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([`POST ${itemsPath}`]))
  expect(lastCheckErrors()).toEqual({})
})

test('[web-content-items/R7-S15] Enter in the Title field runs the check too', async () => {
  // given a saved `stub` item with the value "x" typed
  await openCheckItem()
  fireEvent.change(valueInput(), { target: { value: 'x' } })
  titleField().focus()

  // when the teacher presses Enter in the Title field
  fireEvent.submit(titleField().form!)

  // then the check stopped the Save: no PATCH, errors at the Editor's input
  await waitFor(() => expect(document.activeElement).toBe(valueInput()))
  expect(checkCalls).toBe(1)
  expect(writes()).toEqual([])
  expectStopped(en.items.editor.note.unsaved)
})

test('[web-content-items/R7-S15] "Save again" of the conflict banner runs the check first and the conflict banner stays', async () => {
  // given a conflict (409) of a saved item whose list answer holds the item at the version 4,
  // and the value then changed to "x"
  let patches = 0
  await openCheckItem({
    [`PATCH ${itemsPath}/s1`]: () => {
      patches++
      return patches === 1
        ? problem(409, 'VERSION_CONFLICT')
        : json(item('s1', 'stub', { value: 'y' }, { version: 5 }))
    },
    [`GET ${itemsPath}`]: () =>
      json([item('s1', 'stub', { value: 'other' }, { version: 4 })]),
  })
  fireEvent.change(valueInput(), { target: { value: 'z' } })
  fireEvent.click(saveButton())
  const again = await screen.findByRole('button', {
    name: en.items.editor.conflict.saveAgain,
  })
  expect(patches).toBe(1)
  fireEvent.change(valueInput(), { target: { value: 'x' } })

  // when the teacher presses "Save again"
  fireEvent.click(again)

  // then the check stopped it: no second PATCH, the errors at the input, and the conflict
  // banner with "Save again" and "Load saved version" stays
  await waitFor(() =>
    expect(valueInput().getAttribute('aria-invalid')).toBe('true'),
  )
  expect(patches).toBe(1)
  expect(within(pane()).getByRole('alert').textContent).toContain(
    en.items.editor.conflict.message,
  )
  expect(
    within(pane()).getByRole('button', {
      name: en.items.editor.conflict.saveAgain,
    }),
  ).toBeTruthy()
  expect(
    within(pane()).getByRole('button', { name: en.items.editor.conflict.load }),
  ).toBeTruthy()
  expect(saveButton().textContent).toBe(en.items.editor.save)
})

test('[web-content-items/R7-S15] The in-flight guard is tested first: while a move is held a press of "Save" runs no check', async () => {
  // given the `stub` item in second place with the value "x", and its move up held
  const held = gate()
  checkErrors.length = 0
  checkCalls = 0
  backend(
    [
      item('t1', 'theory', { text: 'One' }),
      item('s1', 'stub', { value: 'a' }, { position: 2, version: 2 }),
    ],
    undefined,
    {
      [`PATCH ${itemsPath}/s1/position`]: async () => {
        await held.opened
        return json(item('s1', 'stub', { value: 'a' }, { version: 2 }))
      },
    },
  )
  open('?item=s1', [checkEntry, theoryEntry])
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Value' },
  )
  fireEvent.change(valueInput(), { target: { value: 'x' } })
  fireEvent.click(within(pane()).getByRole('button', { name: /^Up:/ }))
  await waitFor(() =>
    expect(writes()).toEqual([`PATCH ${itemsPath}/s1/position`]),
  )

  // when the teacher presses "Save"
  fireEvent.click(saveButton())

  // then it is ignored: the check did not run, nothing is marked and nothing was sent
  expect(checkCalls).toBe(0)
  expect(valueInput().getAttribute('aria-invalid')).toBeNull()
  expect(writes()).toEqual([`PATCH ${itemsPath}/s1/position`])
  held.release()
  await act(() => Promise.resolve())
})

test('[web-content-items/R7-S16] A registered check belongs to its Editor: the theory item saves with no check, and registerCheck(null) removes one', async () => {
  // given the `stub` item with a failing check open with the value "x", and a theory item
  checkErrors.length = 0
  checkCalls = 0
  backend(
    [
      item('s1', 'stub', { value: 'a' }, { version: 2 }),
      item('t1', 'theory', { text: 'Theory' }, { position: 2 }),
    ],
    undefined,
    {
      [`PATCH ${itemsPath}/t1`]: () =>
        json(
          item(
            't1',
            'theory',
            { text: 'Theory!' },
            { position: 2, version: 2 },
          ),
        ),
    },
  )
  open('?item=s1', [checkEntry, theoryEntry])
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Value' },
  )
  fireEvent.change(valueInput(), { target: { value: 'x' } })

  // when the teacher chooses the theory item, confirms "Discard changes" and presses "Save"
  const [, theoryRow] = await rows()
  fireEvent.click(theoryRow)
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
  await waitFor(() => expect(textArea().value).toBe('Theory'))
  fireEvent.change(textArea(), { target: { value: 'Theory!' } })
  fireEvent.click(saveButton())

  // then the check of the `stub` Editor is not called and the theory PATCH is sent once
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(checkCalls).toBe(0)
  expect(writes()).toEqual([`PATCH ${itemsPath}/t1`])
})

test('[web-content-items/R7-S16] registerCheck(null) removes the check, and the Save is sent', async () => {
  // given the `stub` item with the value "x" typed and a check that would stop it
  await openCheckItem()
  fireEvent.change(valueInput(), { target: { value: 'x' } })

  // when the Editor removes its check and the teacher presses "Save"
  fireEvent.click(within(pane()).getByRole('button', { name: 'Remove check' }))
  fireEvent.click(saveButton())

  // then the check is not called and the PATCH is sent once
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(checkCalls).toBe(0)
  expect(writes()).toEqual([`PATCH ${itemsPath}/s1`])
})

// "Close item" after a list answer removed the open row or its part (R1-S43): the parts
// "Vocabulary", "Words" and "Dialogues" with B of A, B, C, D open in "Words". "Quiz" is only
// there to be deleted: the list request that follows fails and leaves the alert of R12-S8.
const threeParts = [
  { id: 'p1', title: 'Vocabulary', position: 1 },
  { id: 'p2', title: 'Words', position: 2 },
  { id: 'p3', title: 'Dialogues', position: 3 },
]
const wordsItems = (...letters: string[]) =>
  letters.map((letter, index) =>
    item(
      letter.toLowerCase(),
      'theory',
      { text: `Item ${letter}` },
      { position: index + 1 },
    ),
  )
const wordsPath = 'teacher/courses/c1/lessons/l1/parts/p2/items'
const listed = { search: '' }
function SearchProbe() {
  const { search } = useLocation()
  useLayoutEffect(() => {
    listed.search = search
  })
  return null
}

async function openWords(after: {
  words?: ReturnType<typeof wordsItems> | 'notFound'
  parts?: string[]
}) {
  const sent = { words: 0, parts: 0 }
  const other = (part: string) => ({
    [`GET teacher/courses/c1/lessons/l1/parts/${part}/items`]: () => json([]),
  })
  backend([], undefined, {
    'GET teacher/courses/c1/lessons/l1/parts': () => {
      sent.parts++
      if (sent.parts === 1) {
        return json([...threeParts, { id: 'p4', title: 'Quiz', position: 4 }])
      }
      if (sent.parts === 2) return problem(500, 'INTERNAL_ERROR')
      return json(threeParts.filter((part) => after.parts?.includes(part.id)))
    },
    'DELETE teacher/courses/c1/lessons/l1/parts/p4': () =>
      new Response(null, { status: 204 }),
    'GET teacher/courses/c1/lessons/l1/parts/p4/delete-impact': () =>
      json({ affectedStudents: 0 }),
    ...other('p1'),
    ...other('p3'),
    ...other('p4'),
    // the first answer, then the failed reload after the move, then the "Try again"
    [`GET ${wordsPath}`]: () => {
      sent.words++
      if (sent.words === 1) return json(wordsItems('A', 'B', 'C', 'D'))
      if (sent.words === 2) return problem(500, 'INTERNAL_ERROR')
      return after.words === 'notFound' ? problem(404) : json(after.words ?? [])
    },
    [`PATCH ${wordsPath}/b/position`]: () => json(wordsItems('B')[0]),
    [`PATCH ${wordsPath}/b`]: () => problem(404),
  })
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=b']}>
      <App />
      <SearchProbe />
    </MemoryRouter>,
  )
  await waitFor(() => expect(textArea().value).toBe('Item B'))
}

const partHead = (name: string) =>
  screen.getByRole('heading', { level: 2, name })
const rowOf = (letter: string) =>
  within(screen.getByRole('list', { name: 'Items in “Words”' })).getByRole(
    'button',
    { name: new RegExp(`Item ${letter}$`) },
  )
const addItemOfWords = () =>
  within(partHead('Words').closest('li')!).getByRole('button', {
    name: en.items.add,
  })
const closeItemButton = () =>
  screen.getByRole('button', { name: en.items.editor.gone.close })
const gonePartAlert = () => screen.queryByText(en.parts.errors.gone)

async function failItemList() {
  fireEvent.click(within(pane()).getByRole('button', { name: /^Up:/ }))
  await screen.findByText(en.items.loadFailed)
}

async function failPartList() {
  fireEvent.click(
    within(partHead('Quiz').closest('li')!).getByRole('button', {
      name: 'Delete: Quiz',
    }),
  )
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: en.parts.delete.confirm,
    }),
  )
  await screen.findByText(en.parts.loadFailed)
}

async function saveGone() {
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(goneBanner().textContent).toContain(en.items.editor.gone.message),
  )
}

async function retryList() {
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull(),
  )
  await waitFor(() => expect(closeItemButton()).toBeTruthy())
}

async function closeAndExpectFocus(target: () => HTMLElement) {
  fireEvent.click(closeItemButton())
  await waitFor(() => expect(document.activeElement).toBe(target()))
  await waitFor(() => expect(listed.search).toBe(''))
  expect(
    screen.queryByRole('button', { name: en.items.editor.gone.close }),
  ).toBeNull()
}

test.each([
  ['the next row', ['A', 'C', 'D'], () => rowOf('C'), false],
  ['several rows gone', ['A', 'D'], () => rowOf('D'), false],
  ['the previous row', ['A'], () => rowOf('A'), false],
  ['no row left', [], addItemOfWords, false],
  ['a phone width', ['A', 'C', 'D'], () => rowOf('C'), true],
])(
  '[web-content-items/R1-S43] "Close item" after a list answer removed the row focuses the nearest one left: %s',
  async (_run, left, target, phone) => {
    // given B typed under the alert of a failed list request, then deleted elsewhere
    await openWords({ words: wordsItems(...left) })
    await failItemList()
    fireEvent.change(textArea(), { target: { value: 'Item B typed' } })
    await retryList()
    if (phone) act(() => setWide(false))
    const sent = fetchMock.mock.calls.length

    // when the teacher presses "Close item"
    // then the selection goes, the focus is on the nearest row left and no request is sent
    await closeAndExpectFocus(target)
    expect(fetchMock.mock.calls.length).toBe(sent)
  },
)

test('[web-content-items/R1-S43] After a Save answered 404 and a list answer without the row, "Close item" focuses the next row, not the first', async () => {
  // given B in the gone state after a Save, its row kept, and a list answer that drops it
  await openWords({ words: wordsItems('A', 'C', 'D') })
  await failItemList()
  fireEvent.change(textArea(), { target: { value: 'Item B typed' } })
  await saveGone()
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() =>
    expect(screen.queryByText(en.items.loadFailed)).toBeNull(),
  )

  // when the teacher presses "Close item"
  // then it acts as R8-S20, with the focus on the row of C
  await closeAndExpectFocus(() => rowOf('C'))
  expect(await screen.findByText(en.items.errors.gone)).toBeTruthy()
})

test.each([
  ['the next part', ['p1', 'p3'], () => partHead('Dialogues')],
  ['the next part gone too', ['p1'], () => partHead('Vocabulary')],
  [
    'no part left',
    [],
    () => screen.getByRole('button', { name: en.parts.add }),
  ],
])(
  '[web-content-items/R1-S43] "Close item" after a list answer removed the part focuses the nearest one left: %s',
  async (_run, left, target) => {
    // given B typed under the alert of a failed parts list, "Words" then deleted elsewhere
    await openWords({ parts: left })
    fireEvent.change(textArea(), { target: { value: 'Item B typed' } })
    await failPartList()
    await retryList()
    const sent = fetchMock.mock.calls.length

    // when the teacher presses "Close item"
    // then the focus is on the nearest part left and no request is sent
    await closeAndExpectFocus(target)
    expect(fetchMock.mock.calls.length).toBe(sent)
  },
)

test('[web-content-items/R1-S43] After a Save answered 404 and a parts answer without the part, "Close item" sends nothing and focuses the next head', async () => {
  // given B in the gone state after a Save, and a parts answer that drops "Words"
  await openWords({ parts: ['p1', 'p3'] })
  fireEvent.change(textArea(), { target: { value: 'Item B typed' } })
  await failPartList()
  await saveGone()
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() =>
    expect(screen.queryByText(en.parts.loadFailed)).toBeNull(),
  )
  const sent = fetchMock.mock.calls.length

  // when the teacher presses "Close item"
  // then the focus is on "Dialogues", with no request and no alert about the part
  await closeAndExpectFocus(() => partHead('Dialogues'))
  expect(fetchMock.mock.calls.length).toBe(sent)
  expect(gonePartAlert()).toBeNull()
})

test('[web-content-items/R1-S43] After a Save answered 404 and the part found gone by the items "Try again", "Close item" sends nothing and focuses the next head', async () => {
  // given B in the gone state after a Save, and "Words" found gone by its "Try again"
  await openWords({ words: 'notFound', parts: ['p1', 'p3'] })
  fireEvent.change(textArea(), { target: { value: 'Item B typed' } })
  await failPartList()
  await failItemList()
  await saveGone()
  fireEvent.click(
    within(partHead('Words').closest('li')!).getByRole('button', {
      name: en.ui.tryAgain,
    }),
  )
  await waitFor(() => expect(gonePartAlert()).toBeTruthy())
  await drain()
  const sent = fetchMock.mock.calls.length

  // when the teacher presses "Close item"
  // then the focus is on "Dialogues" and no request is sent
  await closeAndExpectFocus(() => partHead('Dialogues'))
  await drain()
  expect(fetchMock.mock.calls.length).toBe(sent)
})

// A Save left while it runs that then answers 404 (R8-S35, R8-S38, R8-S39): B of
// "Vocabulary" was deleted elsewhere. Every `PATCH` of B answers 404 once released.
const theoryRows = (...letters: string[]) =>
  letters.map((letter, index) =>
    item(
      letter.toLowerCase(),
      'theory',
      { text: `Item ${letter}` },
      { position: index + 1 },
    ),
  )
const gapRow = (id: string, position: number) =>
  item(
    id,
    'gap-fill',
    {
      segments: [
        { type: 'text', text: `Gap ${id.toUpperCase()} ` },
        { type: 'gap', answers: ['cat'] },
      ],
    },
    { position },
  )
const statusLines = () =>
  screen.queryAllByRole('status').map((status) => status.textContent)
const vocabularyRow = (name: RegExp) =>
  within(screen.getByRole('list', { name: 'Items in “Vocabulary”' })).getByRole(
    'button',
    { name },
  )
const reads = () => fetchMock.mock.calls.length
const drain = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

async function holdSave(
  items: unknown[],
  query: string,
  routes: Record<string, Route> = {},
) {
  const held = gate()
  backend(items, undefined, {
    ...routes,
    [`PATCH ${itemsPath}/b`]: async () => {
      await held.opened
      return problem(404)
    },
  })
  open(query)
  if (!query) fireEvent.click(vocabularyRow(/Item B$/))
  await waitFor(() => expect(titleField()).toBeTruthy())
  fireEvent.change(titleField(), { target: { value: 'typed' } })
  fireEvent.click(saveButton())
  return async () => {
    held.release()
    await drain()
  }
}

function confirmDiscard() {
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
}

test.each([
  ['the next row', ['A', 'B', 'C'], /Item C$/],
  ['the previous row', ['A', 'B'], /Item A$/],
  ['the only item', ['B'], undefined],
])(
  '[web-content-items/R8-S38] A late 404 that removes the focused row on a phone moves focus: %s',
  async (_run, letters, target) => {
    // given the outline after the back button and "Discard changes", focus on the row of B
    setWide(false)
    const release = await holdSaveOnPhone(theoryRows(...letters))
    const statuses = statusLines()
    const sent = reads()

    // when the PATCH answers 404
    await release()

    // then the row of B leaves, the count follows and focus is on the neighbour, with no
    // banner, no announcement and no request
    expect(screen.queryByRole('button', { name: /Item B$/ })).toBeNull()
    const left = letters.length - 1
    expect(
      screen.getByText(`${left} ${left === 1 ? 'item' : 'items'}`),
    ).toBeTruthy()
    await waitForFocus(() =>
      target
        ? vocabularyRow(target)
        : screen.getByRole('button', { name: en.items.add }),
    )
    if (!target) expect(screen.getByText(en.items.empty)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(statusLines()).toEqual(statuses)
    expect(reads()).toBe(sent)
    await waitFor(() => expect(listed.search).toBe(''))
  },
)

async function holdSaveOnPhone(items: unknown[]) {
  const held = gate()
  backend(items, undefined, {
    [`PATCH ${itemsPath}/b`]: async () => {
      await held.opened
      return problem(404)
    },
  })
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
      <App />
      <SearchProbe />
    </MemoryRouter>,
  )
  await rows()
  fireEvent.click(vocabularyRow(/Item B$/))
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  fireEvent.change(titleField(), { target: { value: 'typed' } })
  fireEvent.click(saveButton())
  fireEvent.click(screen.getByRole('button', { name: 'Back: Greetings' }))
  confirmDiscard()
  await waitForFocus(() => vocabularyRow(/Item B$/))
  return async () => {
    held.release()
    await drain()
  }
}

test('[web-content-items/R8-S38] A late 404 that removes the focused row from 80rem moves focus to the next row and keeps the selection', async () => {
  // given C chosen over the held Save of B, then focus moved back to the row of B
  const release = await holdSave(theoryRows('A', 'B', 'C'), '?item=b')
  fireEvent.click(vocabularyRow(/Item C$/))
  confirmDiscard()
  await waitFor(() => expect(textArea().value).toBe('Item C'))
  act(() => vocabularyRow(/Item B$/).focus())
  const statuses = statusLines()
  const sent = reads()

  // when the PATCH answers 404
  await release()

  // then
  expect(screen.queryByRole('button', { name: /Item B$/ })).toBeNull()
  expect(screen.getByText('2 items')).toBeTruthy()
  await waitForFocus(() => vocabularyRow(/Item C$/))
  expect(vocabularyRow(/Item C$/).getAttribute('aria-current')).toBe('true')
  expect(textArea().value).toBe('Item C')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(statusLines()).toEqual(statuses)
  expect(reads()).toBe(sent)
})

test('[web-content-items/R8-S35] A late 404 of a left Save removes the row and moves no focus that is elsewhere', async () => {
  // given C chosen over the held Save of B, with focus on the row of C
  const release = await holdSave(theoryRows('A', 'B', 'C'), '?item=b')
  fireEvent.click(vocabularyRow(/Item C$/))
  confirmDiscard()
  await waitFor(() => expect(textArea().value).toBe('Item C'))
  act(() => vocabularyRow(/Item C$/).focus())
  const statuses = statusLines()
  const sent = reads()

  // when
  await release()

  // then
  expect(screen.queryByRole('button', { name: /Item B$/ })).toBeNull()
  expect(screen.getByText('2 items')).toBeTruthy()
  expect(document.activeElement).toBe(vocabularyRow(/Item C$/))
  expect(textArea().value).toBe('Item C')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(statusLines()).toEqual(statuses)
  expect(reads()).toBe(sent)
})

test.each([
  [
    'the next enabled checkbox, past a disabled one',
    [gapRow('a', 1), gapRow('b', 2), theoryRows('C')[0], gapRow('d', 4)],
    /Gap D/,
  ],
  [
    'the previous enabled checkbox',
    [gapRow('a', 1), gapRow('b', 2), theoryRows('C')[0]],
    /Gap A/,
  ],
  [
    '"Cancel selection"',
    [theoryRows('A')[0], gapRow('b', 2), theoryRows('C')[0]],
    undefined,
  ],
])(
  '[web-content-items/R8-S38] A late 404 that removes the focused checkbox in select mode moves focus to %s',
  async (_run, items, target) => {
    // given "Select" pressed over the held Save of B, B ticked with focus on its checkbox;
    // the item of a second part keeps the lesson from having nothing to select (web-homework R1)
    const release = await holdSave(items, '?item=b', {
      'GET teacher/courses/c1/lessons/l1/parts': () =>
        json([
          { id: 'p1', title: 'Vocabulary', position: 1 },
          { id: 'p2', title: 'Dialogues', position: 2 },
        ]),
      [`GET ${listsOfP2}`]: () => json([gapRow('x', 1)]),
    })
    await screen.findByRole('button', { name: /Gap X/ })
    fireEvent.click(
      screen.getByRole('button', { name: en.homeworkSelect.start }),
    )
    confirmDiscard()
    const box = await screen.findByRole('checkbox', { name: /Gap B/ })
    fireEvent.click(box)
    act(() => box.focus())
    expect(
      screen.getByText('Selected: 1', { selector: 'p, span' }),
    ).toBeTruthy()
    const others = () =>
      statusLines().filter((line) => !line?.startsWith('Selected:'))
    const statuses = others()
    const sent = reads()

    // when the PATCH answers 404
    await release()

    // then
    expect(screen.queryByRole('checkbox', { name: /Gap B/ })).toBeNull()
    await waitForFocus(() =>
      target
        ? screen.getByRole('checkbox', { name: target })
        : screen.getByRole('button', { name: en.homeworkSelect.cancel }),
    )
    expect(
      screen.getByText('Selected: 0', { selector: 'p, span' }),
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(others()).toEqual(statuses)
    expect(reads()).toBe(sent)
  },
)

test('[web-content-items/R8-S39] A late 404 changes nothing when the same item is open again', async () => {
  // given C chosen over the held Save of B, then B again
  const release = await holdSave(theoryRows('A', 'B', 'C'), '?item=b')
  fireEvent.click(vocabularyRow(/Item C$/))
  confirmDiscard()
  await waitFor(() => expect(textArea().value).toBe('Item C'))
  fireEvent.click(vocabularyRow(/Item B$/))
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  act(() => vocabularyRow(/Item B$/).focus())
  const statuses = statusLines()
  const sent = reads()

  // when the PATCH of the left Save answers 404
  await release()

  // then nothing changes
  expect(screen.getByText('3 items')).toBeTruthy()
  expect(vocabularyRow(/Item B$/).getAttribute('aria-current')).toBe('true')
  expect(document.activeElement).toBe(vocabularyRow(/Item B$/))
  expect(textArea().value).toBe('Item B')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(statusLines()).toEqual(statuses)
  expect(reads()).toBe(sent)

  // and the next Save of B answers 404 and shows the gone state
  fireEvent.change(titleField(), { target: { value: 'again' } })
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(goneBanner().textContent).toContain(en.items.editor.gone.message),
  )
})

// The alert "This item no longer exists" above the rows of "Vocabulary" (R3-S13): the move of
// B answers 404 and the list that follows is without B. `dialogues` adds the second part.
const listsOfP2 = 'teacher/courses/c1/lessons/l1/parts/p2/items'
async function goneAlert(
  routes: Record<string, Route> = {},
  {
    dialogues = false,
    registry = undefined as AnyItemTypeEntry[] | undefined,
  } = {},
) {
  let lists = 0
  backend(theoryRows('A', 'B', 'C'), undefined, {
    [`GET ${itemsPath}`]: () =>
      json(++lists === 1 ? theoryRows('A', 'B', 'C') : theoryRows('A', 'C')),
    [`PATCH ${itemsPath}/b/position`]: () => problem(404),
    ...(dialogues
      ? {
          'GET teacher/courses/c1/lessons/l1/parts': () =>
            json([
              { id: 'p1', title: 'Vocabulary', position: 1 },
              { id: 'p2', title: 'Dialogues', position: 2 },
            ]),
          [`GET ${listsOfP2}`]: () =>
            json(theoryRows('X', 'Y').map((row) => ({ ...row }))),
        }
      : {}),
    ...routes,
  })
  open('?item=b', registry)
  await waitFor(() => expect(textArea().value).toBe('Item B'))
  fireEvent.click(within(pane()).getByRole('button', { name: /^Up:/ }))
  await screen.findByText(en.items.errors.gone)
  await drain()
}
const goneNotice = () => screen.queryByText(en.items.errors.gone)
const partOf = (name: string) =>
  within(screen.getByRole('heading', { level: 2, name }).closest('li')!)
const pickIn = (part: string, entry: RegExp) => {
  fireEvent.click(partOf(part).getByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
      'button',
      { name: entry },
    ),
  )
}
const theoryName = new RegExp(`^${escape(en.items.types.theory.full)}`)

test('[web-content-items/R1-S44] A create in the part takes the alert "This item no longer exists" away', async () => {
  // given the alert above the rows of "Vocabulary"
  const created = item('n', 'theory', { text: 'New' }, { position: 3 })
  await goneAlert({ [`POST ${itemsPath}`]: () => json(created, 201) })

  // when "Theory" is picked and the create answers 201
  pickIn('Vocabulary', theoryName)

  // then the alert is gone, the new item is the last row and selected, with only "Item added."
  await waitFor(() => expect(screen.getByText(en.items.created)).toBeTruthy())
  await waitFor(() => expect(goneNotice()).toBeNull())
  const listedRows = await rows()
  expect(listedRows).toHaveLength(3)
  await waitFor(() =>
    expect(listedRows[2].getAttribute('aria-current')).toBe('true'),
  )
  await waitForFocus(titleField)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(statusLines().filter(Boolean)).toEqual([en.items.created])
})

test('[web-content-items/R1-S44] The first Save of a draft takes the alert away', async () => {
  // given the alert above the rows and a draft of "Vocabulary" open
  const draftEntry = {
    ...theoryEntry,
    initialPayload: () => null,
    draftPayload: () => ({ text: '' }),
  }
  const created = item('n', 'theory', { text: 'New' }, { position: 3 })
  await goneAlert(
    { [`POST ${itemsPath}`]: () => json(created, 201) },
    { registry: [draftEntry as AnyItemTypeEntry] },
  )
  pickIn('Vocabulary', theoryName)
  fireEvent.change(textArea(), { target: { value: 'New' } })
  expect(goneNotice()).toBeTruthy()

  // when "Save" is pressed and answers 201
  fireEvent.click(saveButton())

  // then
  await waitFor(() => expect(screen.getByText(en.items.created)).toBeTruthy())
  await waitFor(() => expect(goneNotice()).toBeNull())
})

test('[web-content-items/R1-S44] A failed create and a create in another part leave the alert', async () => {
  // given the alert above the rows of "Vocabulary", two parts
  await goneAlert(
    {
      [`POST ${itemsPath}`]: () => problem(500, 'INTERNAL_ERROR'),
      [`POST ${listsOfP2}`]: () =>
        json(item('n', 'theory', { text: 'New' }, { position: 3 }), 201),
    },
    { dialogues: true },
  )

  // when the create in "Vocabulary" answers 500
  pickIn('Vocabulary', theoryName)

  // then the picker shows its banner and the alert stays
  await waitFor(() => expect(screen.getByText(en.errors.generic)).toBeTruthy())
  expect(goneNotice()).toBeTruthy()

  // and a create in "Dialogues" leaves it where it is
  pickIn('Dialogues', theoryName)
  await waitFor(() => expect(screen.getByText(en.items.created)).toBeTruthy())
  expect(goneNotice()).toBeTruthy()
})

test.each([
  ['answers 200', 200],
  ['fails with 500', 500],
])(
  '[web-content-items/R1-S45] The next items list of the part, which %s, takes the alert away',
  async (_run, status) => {
    // given the alert shown after its list answer
    let lists = 0
    await goneAlert({
      [`GET ${itemsPath}`]: () => {
        lists++
        if (lists === 1) return json(theoryRows('A', 'B', 'C'))
        if (lists === 2) return json(theoryRows('A', 'C'))
        return status === 200
          ? json(theoryRows('C', 'A'))
          : problem(500, 'INTERNAL_ERROR')
      },
      [`PATCH ${itemsPath}/c/position`]: () =>
        json(item('c', 'theory', { text: 'Item C' })),
    })
    fireEvent.click(vocabularyRow(/Item C$/))
    await waitFor(() => expect(textArea().value).toBe('Item C'))
    const statuses = statusLines()

    // when "Up" is pressed and the move and the list after it answer
    fireEvent.click(within(pane()).getByRole('button', { name: /^Up:/ }))
    await waitFor(() => expect(lists).toBe(3))
    await drain()

    // then the alert is gone, and on a failure the reload alert replaces it
    expect(goneNotice()).toBeNull()
    if (status === 500) {
      expect(screen.getByRole('alert').textContent).toContain(
        en.items.loadFailed,
      )
      expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
    } else {
      expect(screen.queryByRole('alert')).toBeNull()
      // only the move speaks: nothing is announced for the alert that left
      expect(statusLines().filter((line) => !statuses.includes(line))).toEqual([
        'Item moved to position 1 of 2.',
      ])
    }
  },
)

test('[web-content-items/R1-S45] An items list answer of another part leaves the alert', async () => {
  // given the alert above the rows of "Vocabulary", two parts
  await goneAlert(
    {
      [`PATCH ${listsOfP2}/y/position`]: () =>
        json(item('y', 'theory', { text: 'Item Y' })),
    },
    { dialogues: true },
  )
  fireEvent.click(partOf('Dialogues').getByRole('button', { name: /Item Y$/ }))
  await waitFor(() => expect(textArea().value).toBe('Item Y'))
  const sent = reads()

  // when an item of "Dialogues" is moved and its list answers
  fireEvent.click(within(pane()).getByRole('button', { name: /^Up:/ }))
  await waitFor(() => expect(reads()).toBe(sent + 2))
  await drain()

  // then the alert of "Vocabulary" stays
  expect(goneNotice()).toBeTruthy()
})

// Focus when the window crosses 64rem (R1-S46 to R1-S49): the editor is unmounted and mounted
// again, in the pane from 64rem and as the editor view below it.
const theoryOf = (id: string, position: number) =>
  item(id, 'theory', { text: `Hello, ${id}` }, { position })
const threeTheory = () => [
  theoryOf('i1', 1),
  theoryOf('i2', 2),
  theoryOf('i3', 3),
]

async function openAt(
  wideStart: boolean,
  items: unknown[] = threeTheory(),
  routes: Record<string, Route> = {},
) {
  setWide(wideStart)
  backend(items, undefined, routes)
  open('?item=i2')
  await waitFor(() => expect(titleField()).toBeTruthy())
}

const cross = () =>
  act(() => setWide(!window.matchMedia('(min-width: 64rem)').matches))

const headButton = (word: RegExp) =>
  within(pane()).getByRole('button', { name: word }) as HTMLButtonElement

const starts = [
  ['narrowed', true],
  ['widened', false],
] as const

test.each(starts)(
  '[web-content-items/R1-S46] The editor keeps focus and the caret when the window is %s across 64rem: the Title field',
  async (_run, wideStart) => {
    // given focus in the Title field with the caret in the middle of the typed text
    await openAt(wideStart)
    fireEvent.change(titleField(), { target: { value: 'Typed title' } })
    titleField().focus()
    titleField().setSelectionRange(3, 3)
    const sent = fetchMock.mock.calls.length

    // when the window crosses 64rem
    cross()

    // then the same field holds the focus, the text and the caret, with no request or dialog
    expect(document.activeElement).toBe(titleField())
    expect(titleField().value).toBe('Typed title')
    expect(titleField().selectionStart).toBe(3)
    expect(titleField().selectionEnd).toBe(3)
    expect(fetchMock.mock.calls.length).toBe(sent)
    expect(screen.queryByRole('dialog')).toBeNull()
  },
)

test.each(starts)(
  '[web-content-items/R1-S46] The textarea "Text" keeps the focus and the selected range when %s',
  async (_run, wideStart) => {
    // given a text range selected in "Text"
    await openAt(wideStart)
    textArea().focus()
    textArea().setSelectionRange(1, 4, 'backward')

    // when the window crosses 64rem
    cross()

    // then
    expect(document.activeElement).toBe(textArea())
    expect([
      textArea().selectionStart,
      textArea().selectionEnd,
      textArea().selectionDirection,
    ]).toEqual([1, 4, 'backward'])
  },
)

test.each(starts)(
  '[web-content-items/R1-S46] The "Left" field of the second pair keeps the focus, not the first, when %s',
  async (_run, wideStart) => {
    // given a matching item of two pairs
    await openAt(wideStart, [
      theoryOf('i1', 1),
      item(
        'i2',
        'matching',
        {
          pairs: [
            { left: 'cat', right: 'кот' },
            { left: 'dog', right: 'пёс' },
          ],
        },
        { position: 2 },
      ),
    ])
    const lefts = () =>
      within(pane())
        .getAllByRole('textbox')
        .filter((field) =>
          ['cat', 'dog'].includes((field as HTMLInputElement).value),
        )
    lefts()[1].focus()

    // when the window crosses 64rem
    cross()

    // then
    expect(document.activeElement).toBe(lefts()[1])
  },
)

test.each(
  starts.flatMap(([run, wideStart]) =>
    (['Up', 'Delete', 'heading'] as const).map(
      (control) => [control, run, wideStart] as const,
    ),
  ),
)(
  '[web-content-items/R1-S46] The head keeps the focus on %s when %s',
  async (control, _run, wideStart) => {
    // given focus in the editor's head
    await openAt(wideStart)
    const target = () =>
      control === 'heading'
        ? within(pane()).getByRole('heading', { level: 2 })
        : headButton(new RegExp(`^${control}:`))
    target().focus()

    // when the window crosses 64rem
    cross()

    // then
    expect(document.activeElement).toBe(target())
  },
)

test.each(starts)(
  '[web-content-items/R1-S46] "Close item" of the gone state keeps the focus when %s',
  async (_run, wideStart) => {
    // given a Save answered 404, with focus on "Close item"
    await openAt(wideStart, threeTheory(), {
      [`PATCH ${itemsPath}/i2`]: () => problem(404),
    })
    fireEvent.change(textArea(), { target: { value: 'Typed' } })
    await saveGone()
    closeItemButton().focus()

    // when the window crosses 64rem
    cross()

    // then
    expect(document.activeElement).toBe(closeItemButton())
  },
)

test('[web-content-items/R1-S47] "Keep the current audio" goes with the switch and the Title field takes the focus', async () => {
  // given an audio item with "Replace" pressed and focus on "Keep the current audio"
  await openAt(true, [
    theoryOf('i1', 1),
    item(
      'i2',
      'audio',
      { mediaId: '11111111-1111-1111-1111-111111111111' },
      { position: 2 },
    ),
  ])
  fireEvent.click(within(pane()).getByRole('button', { name: /^Replace/ }))
  within(pane()).getByRole('button', { name: en.items.audio.keep }).focus()

  // when the window is narrowed
  cross()

  // then the button is gone and the focus is on the Title field
  expect(
    within(pane()).queryByRole('button', { name: en.items.audio.keep }),
  ).toBeNull()
  expect(document.activeElement).toBe(titleField())
})

test('[web-content-items/R1-S47] The "Remove question 2?" dialog goes with the switch, both questions stay and the Title field takes the focus', async () => {
  // given a numeric item with the removal dialog open, focus on "Keep question"
  await openAt(true, [
    theoryOf('i1', 1),
    item(
      'i2',
      'numeric',
      {
        questions: [
          { text: 'Two plus two', answer: '4' },
          { text: 'Three plus three', answer: '6' },
        ],
      },
      { position: 2 },
    ),
  ])
  fireEvent.click(
    within(pane()).getByRole('button', { name: 'Remove question 2' }),
  )
  const keep = await screen.findByRole('button', { name: 'Keep question' })
  await waitFor(() => expect(document.activeElement).toBe(keep))

  // when the window is narrowed
  cross()

  // then
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(within(pane()).getByDisplayValue('Two plus two')).toBeTruthy()
  expect(within(pane()).getByDisplayValue('Three plus three')).toBeTruthy()
  expect(document.activeElement).toBe(titleField())
})

test.each(starts)(
  '[web-content-items/R1-S48] Focus on the skip link stays there when the window is %s across 64rem',
  async (_run, wideStart) => {
    // given focus on "Skip to main content"
    await openAt(wideStart)
    const skip = () => screen.getByRole('link', { name: en.frame.skipToMain })
    skip().focus()

    // when the window crosses 64rem
    cross()

    // then
    expect(document.activeElement).toBe(skip())
  },
)

test('[web-content-items/R1-S49] "Discard changes?" stays open with its focus across 64rem and closing it places focus as R8-S11 says', async () => {
  // given unsaved changes and the dialog open
  await openAt(true)
  fireEvent.change(textArea(), { target: { value: 'Typed' } })
  fireEvent.click(discardButton())
  const dialog = await screen.findByRole('dialog')
  await waitFor(() =>
    expect(dialog.contains(document.activeElement)).toBe(true),
  )
  const focused = document.activeElement

  // when the window is narrowed
  cross()

  // then the dialog stays with its focus
  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(document.activeElement).toBe(focused)

  // and closing it puts focus on the Title field
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.items.discard.cancel }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(document.activeElement).toBe(titleField())
})

test('An item left on a phone and opened again takes no field the closed editor held', async () => {
  // given the editor view with focus in the Title field, left by the back button
  await openAt(false)
  titleField().focus()
  fireEvent.click(screen.getByRole('button', { name: 'Back: Greetings' }))
  const row = (await rows())[1]
  const focused: Element[] = []
  const record = (event: FocusEvent) => focused.push(event.target as Element)
  document.addEventListener('focusin', record)

  // when the same item is opened again
  fireEvent.click(row)
  await waitFor(() => expect(titleField()).toBeTruthy())
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(pane()).getByRole('heading', { level: 2 }),
    ),
  )
  document.removeEventListener('focusin', record)

  // then the heading takes the focus and no field had it before
  expect(focused).not.toContain(titleField())
})
