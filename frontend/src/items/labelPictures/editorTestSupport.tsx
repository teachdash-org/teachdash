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
import { afterEach, beforeEach, expect, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'

// What the tests of the captions and further answers share: the picture labels Editor on the
// lesson page, with the backend answered by `fetch` stubs and the uploads by a fake XHR.

export class FakeXhr {
  static instances: FakeXhr[] = []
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
  abort() {}
  answer(id: string) {
    this.status = 201
    this.responseText = JSON.stringify({
      id,
      kind: 'IMAGE',
      contentType: 'image/png',
      sizeBytes: 3,
    })
    this.onload?.()
    this.onloadend?.()
  }
}

const fetchMock = vi.fn()

export function setUpEditorTests() {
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
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type':
        status < 400 ? 'application/json' : 'application/problem+json',
    },
  })

const items = 'teacher/courses/c1/lessons/l1/parts/p1/items'

export type Picture = {
  mediaId: string
  label: string
  alt?: string
  caption?: string
  otherAnswers?: string[]
}

export const picture = (
  name: string,
  texts: Partial<Picture> = {},
): Picture => ({
  mediaId: `m-${name}`,
  label: name,
  alt: `alt ${name}`,
  ...texts,
})

export type Stored = {
  mode: 'type' | 'pick' | 'drag'
  pictures: Picture[]
  extraLabels?: string[]
}

const itemOf = (payload: unknown, version = 1) => ({
  id: 'l',
  type: 'label-pictures',
  title: null,
  payload,
  position: 1,
  version,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

export const bundle = () => (i18next.language === 'ru' ? ru : en)
export const copy = () => bundle().items.labelPictures
export const pane = () =>
  screen.getByRole('region', { name: /^(Item|Элемент)$/ })
export const group = () =>
  within(pane()).getByRole('group', { name: copy().label })
// The picture rows: the items of the first list, not of the lists inside a row.
export const rows = () =>
  Array.from(group().querySelector('ol')!.children) as HTMLElement[]
export const row = (number: number) => rows()[number - 1]
export const inRow = (number: number, name: string) =>
  within(row(number)).getByRole('button', { name }) as HTMLButtonElement
export const labelInput = (number: number) =>
  within(row(number)).getByRole('textbox', {
    name: copy().pictureLabel,
  }) as HTMLInputElement
// The other accepted answer inputs of a row, by their names.
export const answerName = (number: number) =>
  i18next.t('items.labelPictures.answers.item', { number })
export const answerInput = (row_: number, number: number) =>
  within(row(row_)).getByRole('textbox', {
    name: answerName(number),
  }) as HTMLInputElement
export const answerValues = (number: number) =>
  within(row(number))
    .queryAllByRole('textbox', { name: /accepted answer|допустимый ответ/i })
    .map((input) => (input as HTMLInputElement).value)
export const addAnswer = (number: number) =>
  inRow(
    number,
    i18next.t('items.labelPictures.answers.addFor', { number }),
  ) as HTMLButtonElement
export const modeGroup = () =>
  within(pane()).getByRole('group', { name: copy().mode.legend })
// The radios, the hint, the warning and the note about removed texts.
export const modeArea = () => modeGroup().parentElement!
export const statuses = () =>
  screen
    .getAllByRole('status')
    .map((element) => element.textContent)
    .filter(Boolean)
export async function discard() {
  await act(async () => {
    fireEvent.click(paneButton(bundle().items.editor.discard))
  })
  const confirm = await screen.findByRole('button', {
    name: bundle().items.discard.confirm,
  })
  await act(async () => {
    fireEvent.click(confirm)
  })
}
export const captionInput = (number: number) =>
  within(row(number)).getByRole('textbox', {
    name: copy().caption,
  }) as HTMLTextAreaElement
export const altInput = (number: number) =>
  within(row(number)).getByRole('textbox', {
    name: copy().alt,
  }) as HTMLInputElement
export const type = (
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) => fireEvent.change(input, { target: { value } })
export const radio = (mode: Stored['mode']) =>
  within(pane()).getByRole('radio', { name: copy().mode[mode] })
export const paneButton = (name: string) =>
  within(pane()).getByRole('button', { name }) as HTMLButtonElement
export const saveButton = () => paneButton(bundle().items.editor.save)
export const footer = () => saveButton().closest('footer')!.textContent
export const describedText = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim()

// "How students see it".
export const preview = () =>
  within(pane())
    .getByRole('heading', { name: bundle().items.editor.preview.heading })
    .closest('div')!.nextElementSibling as HTMLElement

// Presses Save by a click; a disabled button takes no press, so that fails the test.
export async function save() {
  expect(saveButton().disabled).toBe(false)
  saveButton().focus()
  await act(async () => {
    fireEvent.click(saveButton())
  })
}

const calls = () => fetchMock.mock.calls as [string, RequestInit | undefined][]
export const writes = () =>
  calls().filter(([, init]) => init?.method && init.method !== 'GET')
// The payload of the last `PATCH`.
export const patchBody = () =>
  JSON.parse(String(writes().at(-1)![1]!.body)).payload

// Opens the stored item on the lesson page. `errors` answers the Save with a 400; `theirs`
// answers it with a version conflict, after which the server holds that payload.
export async function openStored(
  payload: Stored,
  {
    ui = 'en',
    course = 'en',
    errors,
    theirs,
  }: {
    ui?: string
    course?: string
    errors?: { field: string; code: string }[]
    theirs?: Stored
  } = {},
) {
  await i18next.changeLanguage(ui)
  let reads = 0
  const routes: Record<string, (init?: RequestInit) => Response> = {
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
        instructionLanguage: course,
        targetLanguage: null,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    [`GET ${items}`]: () => {
      reads += 1
      return json([
        theirs && reads > 1 ? itemOf(theirs, 4) : itemOf(payload, 1),
      ])
    },
    'GET teacher/media/limits': () =>
      json({
        image: { maxBytes: 10485760, types: ['image/png'] },
        audio: { maxBytes: 1, types: ['audio/mpeg'] },
        usedBytes: 0,
        quotaBytes: 1073741824,
      }),
    [`PATCH ${items}/l`]: (init) =>
      theirs
        ? json({ status: 409, code: 'VERSION_CONFLICT' }, 409)
        : errors
          ? json({ status: 400, code: 'VALIDATION_FAILED', errors }, 400)
          : json({
              ...itemOf(JSON.parse(String(init?.body)).payload, 2),
              title: JSON.parse(String(init?.body)).title ?? null,
            }),
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    return Promise.resolve(
      routes[key]?.(init) ?? json({ status: 404, code: 'NOT_FOUND' }, 404),
    )
  })
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=l']}>
      <App />
    </MemoryRouter>,
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: copy().label })
}

// Picks a file in the upload control of a row and ends that upload with the id.
export async function upload(number: number, id: string) {
  const input = row(number).querySelector<HTMLInputElement>('input[type=file]')!
  fireEvent.change(input, {
    target: { files: [new File(['abc'], 'a.png', { type: 'image/png' })] },
  })
  await waitFor(() => expect(FakeXhr.instances.length).toBeGreaterThan(0))
  await act(async () => FakeXhr.instances.at(-1)!.answer(id))
}
