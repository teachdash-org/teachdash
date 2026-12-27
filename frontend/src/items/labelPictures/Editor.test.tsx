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
import { labelPicturesErrors } from './messages'

// The picture labels Editor on the lesson page with the backend answered by `fetch` stubs and
// the uploads by a fake XHR (web-item-label-pictures R1). The images are not resized in jsdom.
vi.mock('../../media/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../media/prepareImage')>()),
  prepareImage: async (file: File) => file,
}))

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
      kind: 'IMAGE',
      contentType: 'image/png',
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
const patch = `PATCH ${itemsPath}/l`
type Picture = { mediaId?: string; label: string; alt?: string }

const picture = (name: string): Picture => ({
  mediaId: `m-${name}`,
  label: name,
  alt: `alt ${name}`,
})
const A = picture('A')
const B = picture('B')
const C = picture('C')

function itemOf(payload: unknown, version = 1) {
  return {
    id: 'l',
    type: 'label-pictures',
    title: null,
    payload,
    position: 1,
    version,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}
const stored = (pictures: Picture[], extra: Record<string, unknown> = {}) =>
  itemOf({ mode: 'type', pictures, ...extra })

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
        audio: { maxBytes: 1, types: ['audio/mpeg'] },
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
const patchBody = () =>
  JSON.parse(
    String(
      (fetchMock.mock.calls as [string, RequestInit | undefined][]).find(
        ([, init]) => init?.method === 'PATCH',
      )![1]!.body,
    ),
  ).payload

function open(query: string) {
  return render(
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
    </MemoryRouter>,
  )
}

const bundle = () => (i18next.language === 'ru' ? ru : en)
const copy = () => bundle().items.labelPictures
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const group = () => within(pane()).getByRole('group', { name: copy().label })
const rows = () =>
  Array.from(group().querySelectorAll('ol > li')) as HTMLElement[]
const rowName = (number: number) =>
  i18next.t('items.labelPictures.rowName', { number })
const row = (number: number) => rows()[number - 1]
const labelInput = (number: number) =>
  within(row(number)).getByRole('textbox', {
    name: copy().pictureLabel,
  }) as HTMLInputElement
const altInput = (number: number) =>
  within(row(number)).getByRole('textbox', {
    name: copy().alt,
  }) as HTMLInputElement
const values = () =>
  rows().map((_, at) => [labelInput(at + 1).value, altInput(at + 1).value])
const images = () =>
  rows().map((item) => item.querySelector('img')?.getAttribute('src') ?? null)
const inRow = (number: number, name: string) =>
  within(row(number)).getByRole('button', { name }) as HTMLButtonElement
const queryInRow = (number: number, name: string) =>
  within(row(number)).queryByRole('button', { name })
const choose = (number: number) => inRow(number, bundle().media.upload.choose)
const button = (name: string) =>
  within(pane()).getByRole('button', { name }) as HTMLButtonElement
const saveButton = () => button(bundle().items.editor.save)
const footer = () => saveButton().closest('footer')!.textContent
const statuses = () =>
  screen.getAllByRole('status').map((element) => element.textContent)
const uploadedText = (number: number) =>
  i18next.t('items.labelPictures.uploaded', { number })
const uploadStatus = () =>
  statuses().find((text) => text?.startsWith(uploadedText(2)))

// Picks a file in the upload control of a row.
function pick(number: number) {
  const input = row(number).querySelector<HTMLInputElement>('input[type=file]')!
  fireEvent.change(input, {
    target: { files: [new File(['abc'], 'a.png', { type: 'image/png' })] },
  })
}
// Ends the last started upload with the id.
async function succeed(id: string) {
  await waitFor(() => expect(FakeXhr.instances.length).toBeGreaterThan(0))
  await act(async () => FakeXhr.instances.at(-1)!.answer(id))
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
  ).findByRole('group', { name: copy().label })
}

async function openDraft(uiLanguage = 'en') {
  await i18next.changeLanguage(uiLanguage)
  backend([])
  open('')
  fireEvent.click(
    (await screen.findAllByRole('button', { name: bundle().items.add }))[0],
  )
  const before = calls().length
  fireEvent.click(
    within(
      screen.getByRole('list', { name: bundle().items.picker.label }),
    ).getByRole('button', {
      name: new RegExp(bundle().items.types.labelPictures.full),
    }),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: copy().label })
  return before
}

const otherItem = () =>
  screen.findByRole('button', {
    name: new RegExp(`^${bundle().items.types.theory.short}, Read me`),
  })

const follows = (before: Node, after: Node) =>
  Boolean(
    before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING,
  )

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R1-S2] A pick opens a draft with two empty rows, UI language %s',
  async (ui) => {
    const before = await openDraft(ui)
    await waitFor(() =>
      expect(calls().slice(before)).toContain('GET teacher/media/limits'),
    )
    expect(
      calls()
        .slice(before)
        .filter((call) => call !== 'GET teacher/media/limits'),
    ).toEqual([])

    const title = within(pane()).getByRole('textbox', {
      name: bundle().items.editor.titleLabel,
    })
    const modes = within(pane()).getByRole('group', {
      name: copy().mode.legend,
    })
    expect(
      (
        within(modes).getByRole('radio', {
          name: copy().mode.type,
        }) as HTMLInputElement
      ).checked,
    ).toBe(true)
    expect(follows(title, modes)).toBe(true)
    expect(follows(modes, group())).toBe(true)
    const hint = document.getElementById(
      group().getAttribute('aria-describedby')!,
    )!
    expect(hint.textContent).toBe(copy().hintType)
    expect(hint.textContent).toBe(
      ui === 'ru'
        ? 'Добавьте от 2 до 12\u00a0картинок.'
        : 'Add 2 to 12 pictures.',
    )
    expect(rows()).toHaveLength(2)
    expect(rows().map((item) => item.querySelector('h3')!.textContent)).toEqual(
      [rowName(1), rowName(2)],
    )
    const counter = i18next.t('items.labelPictures.counter', {
      count: 2,
      max: 12,
    })
    expect(group().textContent).toContain(counter)
    expect(button(copy().add).disabled).toBe(false)

    for (const number of [1, 2]) {
      const heading = rowName(number)
      const up = inRow(number, `${bundle().items.move.up}: ${heading}`)
      const down = inRow(number, `${bundle().items.move.down}: ${heading}`)
      const remove = inRow(
        number,
        i18next.t('items.labelPictures.removeFor', { number }),
      )
      expect(remove.disabled).toBe(true)
      expect(remove.textContent).toBe(copy().remove)
      expect(up.disabled).toBe(number === 1)
      expect(down.disabled).toBe(number === 2)
      expect(row(number).querySelector('img')).toBeNull()
      const icon = row(number).querySelector('svg')!
      expect(labelInput(number).value).toBe('')
      expect(altInput(number).value).toBe('')
      expect(labelInput(number).lang).toBe('en')
      expect(altInput(number).lang).toBe('en')
      expect(
        document.getElementById(
          altInput(number).getAttribute('aria-describedby')!,
        )!.textContent,
      ).toBe(copy().altHint)
      const upload = within(row(number)).getByRole('group', {
        name: copy().file,
      })
      const caption = within(row(number)).getByRole('textbox', {
        name: copy().caption,
      }) as HTMLTextAreaElement
      expect(caption.value).toBe('')
      expect(caption.lang).toBe('en')
      const addAnswer = inRow(
        number,
        i18next.t('items.labelPictures.answers.addFor', { number }),
      )
      expect(addAnswer.textContent).toBe(copy().answers.add)
      const order = [
        up,
        down,
        remove,
        icon,
        labelInput(number),
        addAnswer,
        caption,
      ]
      order.push(altInput(number), upload as HTMLInputElement)
      order.slice(1).forEach((element, at) => {
        expect(follows(order[at], element)).toBe(true)
      })
    }
    expect(within(pane()).getByText(bundle().items.draft.preview)).toBeTruthy()

    fireEvent.click(await otherItem())
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() =>
      expect(
        within(pane()).queryByRole('group', { name: copy().label }),
      ).toBeNull(),
    )
    expect(writes()).toEqual([])
  },
)

test.each([
  { ui: 'en', start: 'control' },
  { ui: 'ru', start: 'body' },
])(
  '[web-item-label-pictures/R1-S3] A successful upload shows the thumbnail and moves the focus to "Replace picture" ($ui, focus on $start)',
  async ({ ui, start }) => {
    await openDraft(ui)
    if (start === 'control') choose(1).focus()
    pick(1)
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
    if (start === 'body') (document.activeElement as HTMLElement).blur()
    await succeed('F1')
    expect(
      within(row(1)).queryByRole('group', { name: copy().file }),
    ).toBeNull()
    expect(images()).toEqual(['/api/media/F1', null])
    const replace = inRow(1, copy().replace)
    await waitFor(() => expect(document.activeElement).toBe(replace))
    expect(statuses()).toContain(uploadedText(1))
    // unsaved: leaving the draft now asks
    fireEvent.click(await otherItem())
    expect(
      await screen.findByRole('dialog', {
        name: bundle().items.discard.title,
      }),
    ).toBeTruthy()
  },
)

test('[web-item-label-pictures/R1-S4] Focus elsewhere stays where it is after an upload', async () => {
  await openDraft()
  choose(1).focus()
  pick(1)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  const input = labelInput(2)
  input.focus()
  fireEvent.change(input, { target: { value: 'dog' } })
  input.setSelectionRange(1, 1)
  await succeed('F1')
  expect(images()[0]).toBe('/api/media/F1')
  expect(document.activeElement).toBe(input)
  expect(input.selectionStart).toBe(1)
  expect(statuses()).toContain(uploadedText(1))
})

test('[web-item-label-pictures/R1-S6] A stored item opens with its pictures and no upload control', async () => {
  await openStored(stored([A, B, C]))
  expect(images()).toEqual([
    '/api/media/m-A',
    '/api/media/m-B',
    '/api/media/m-C',
  ])
  expect(values()).toEqual([
    ['A', 'alt A'],
    ['B', 'alt B'],
    ['C', 'alt C'],
  ])
  for (const number of [1, 2, 3]) {
    expect(inRow(number, copy().replace)).toBeTruthy()
  }
  expect(pane().querySelector('input[type=file]')).toBeNull()
  expect(calls()).not.toContain('GET teacher/media/limits')
  expect(footer()).toContain(bundle().items.editor.note.saved)
  cleanup()

  const variants = [
    { mode: 'type', extraLabels: [] },
    { mode: 'drag', extraLabels: ['x'] },
    { mode: 'type' },
  ]
  for (const variant of variants) {
    await openStored(stored([A, B], variant))
    const input = labelInput(1)
    expect(rows()).toHaveLength(2)
    expect(footer()).toContain(bundle().items.editor.note.saved)
    input.focus()
    fireEvent.change(input, { target: { value: 'Ax' } })
    input.setSelectionRange(1, 1)
    expect(labelInput(1)).toBe(input)
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(1)
    expect(footer()).toContain(bundle().items.editor.note.unsaved)
    cleanup()
  }
})

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R1-S7] "Replace picture" opens the control and "Keep the current picture" closes it, UI language %s',
  async (ui) => {
    await openStored(stored([A, B, C]), {}, ui)
    const replace = inRow(2, copy().replace)
    replace.focus()
    fireEvent.click(replace)
    expect(queryInRow(2, copy().replace)).toBeNull()
    expect(inRow(2, copy().keep)).toBeTruthy()
    expect(images()[1]).toBe('/api/media/m-B')
    await waitFor(() => expect(document.activeElement).toBe(choose(2)))
    fireEvent.click(inRow(2, copy().keep))
    expect(
      within(row(2)).queryByRole('group', { name: copy().file }),
    ).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(inRow(2, copy().replace)),
    )
    expect(footer()).toContain(bundle().items.editor.note.saved)
    expect(writes()).toEqual([])
  },
)

test('[web-item-label-pictures/R1-S8] A successful replacement changes only the picture', async () => {
  await openStored(stored([A, B, C]), { [patch]: savesAs })
  fireEvent.click(inRow(2, copy().replace))
  pick(2)
  await succeed('F9')
  expect(queryInRow(2, copy().keep)).toBeNull()
  expect(images()[1]).toBe('/api/media/F9')
  const first = uploadStatus()
  expect(first).toBe(uploadedText(2))
  expect(values()[1]).toEqual(['B', 'alt B'])
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(footer()).toContain(bundle().items.editor.note.saved),
  )
  expect(patchBody().pictures).toEqual([A, { ...B, mediaId: 'F9' }, C])

  fireEvent.click(inRow(2, copy().replace))
  pick(2)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(2))
  await succeed('F10')
  expect(images()[1]).toBe('/api/media/F10')
  expect(uploadStatus()).toBeDefined()
  expect(uploadStatus()).not.toBe(first)
})

test('[web-item-label-pictures/R1-S9] "Add picture" adds a row up to 12', async () => {
  const eleven = Array.from({ length: 11 }, (_, at) => picture(`p${at}`))
  await openStored(stored(eleven))
  const add = button(copy().add)
  add.focus()
  fireEvent.click(add)
  expect(rows()).toHaveLength(12)
  expect(row(12).querySelector('h3')!.textContent).toBe(rowName(12))
  expect(labelInput(12).value).toBe('')
  expect(altInput(12).value).toBe('')
  expect(row(12).querySelector('img')).toBeNull()
  expect(document.activeElement).toBe(choose(12))
  expect(within(group()).getByText('Pictures: 12 of 12')).toBeTruthy()
  expect(button(copy().add).disabled).toBe(true)
})

test('[web-item-label-pictures/R1-S10] "Up" and "Down" move a whole row', async () => {
  await openStored(stored([A, B, C]), { [patch]: savesAs })
  const press = (direction: 'up' | 'down', number: number) => {
    const target = inRow(
      number,
      `${bundle().items.move[direction]}: ${rowName(number)}`,
    )
    target.focus()
    fireEvent.click(target)
  }
  const focused = async (direction: 'up' | 'down', number: number) =>
    waitFor(() =>
      expect(document.activeElement).toBe(
        inRow(number, `${bundle().items.move[direction]}: ${rowName(number)}`),
      ),
    )
  press('down', 1)
  await focused('down', 2)
  expect(values().map(([label]) => label)).toEqual(['B', 'A', 'C'])
  expect(values()[1]).toEqual(['A', 'alt A'])
  expect(images()).toEqual([
    '/api/media/m-B',
    '/api/media/m-A',
    '/api/media/m-C',
  ])
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(patchBody().pictures).toEqual([B, A, C])

  press('up', 2)
  await focused('down', 1)
  press('down', 2)
  await focused('up', 3)
})

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R1-S11] "Remove picture" asks first, UI language %s',
  async (ui) => {
    await openStored(stored([A, B, C]), {}, ui)
    const removeFor = (number: number) =>
      i18next.t('items.labelPictures.removeFor', { number })
    const dialogName = i18next.t('items.labelPictures.removeDialog.title', {
      number: 2,
    })
    const opener = inRow(2, removeFor(2))
    opener.focus()
    fireEvent.click(opener)
    const dialog = screen.getByRole('dialog', { name: dialogName })
    expect(dialog.textContent).toContain(
      i18next.t('items.labelPictures.removeDialog.body', { number: 2 }),
    )
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: copy().removeDialog.cancel,
      }),
    )
    expect(rows()).toHaveLength(3)
    expect(document.activeElement).toBe(opener)

    fireEvent.click(opener)
    fireEvent.click(
      within(screen.getByRole('dialog', { name: dialogName })).getByRole(
        'button',
        { name: copy().removeDialog.confirm },
      ),
    )
    expect(values().map(([label]) => label)).toEqual(['A', 'C'])
    expect(rows().map((item) => item.querySelector('h3')!.textContent)).toEqual(
      [rowName(1), rowName(2)],
    )
    await waitFor(() => expect(document.activeElement).toBe(labelInput(2)))
    expect(group().textContent).toContain(
      i18next.t('items.labelPictures.counter', { count: 2, max: 12 }),
    )
    expect(inRow(1, removeFor(1)).disabled).toBe(true)
    expect(inRow(2, removeFor(2)).disabled).toBe(true)
  },
)

test('[web-item-label-pictures/R1-S11] Removing the last row focuses the label of the row before', async () => {
  await openStored(stored([A, B, C]))
  fireEvent.click(inRow(3, 'Remove picture 3'))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: copy().removeDialog.confirm,
    }),
  )
  await waitFor(() => expect(document.activeElement).toBe(labelInput(2)))
  expect(labelInput(2).value).toBe('B')
})

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R1-S13] A thumbnail that cannot be loaded keeps its frame, UI language %s',
  async (ui) => {
    await openStored(stored([A, { mediaId: 'm-B', label: 'B' }, C]), {}, ui)
    const first = row(1).querySelector('img')!
    const second = row(2).querySelector('img')!
    expect(first.getAttribute('alt')).toBe('alt A')
    expect(second.getAttribute('alt')).toBe(
      i18next.t('items.labelPictures.view.pictureName', { number: 2 }),
    )
    const frame = second.parentElement!
    const frameClass = frame.className
    fireEvent.error(second)
    expect(row(2).querySelector('img')).toBeNull()
    expect(frame.className).toBe(frameClass)
    expect(frame.querySelector('svg')).not.toBeNull()
    expect(frame.textContent).toBe(copy().view.loadFailed)
    // the picture keeps its name; the failure text is not inside it, so it is still read out
    const name = i18next.t('items.labelPictures.view.pictureName', {
      number: 2,
    })
    const named = within(frame).getByRole('img', { name })
    expect(named.textContent).toBe('')
    expect(within(row(1)).getAllByRole('img')).toEqual([first])
    expect(frame.querySelector('button')).toBeNull()
    fireEvent.click(inRow(2, copy().replace))
    expect(
      within(row(2)).getByRole('group', { name: copy().file }),
    ).toBeTruthy()
  },
)

test('[web-item-label-pictures/R1-S15] "Discard changes" sets the rows back', async () => {
  await openStored(stored([A, B, C]))
  fireEvent.change(labelInput(1), { target: { value: 'changed' } })
  fireEvent.click(inRow(3, 'Remove picture 3'))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: copy().removeDialog.confirm,
    }),
  )
  fireEvent.click(inRow(2, copy().replace))
  pick(2)
  await succeed('F9')
  fireEvent.click(inRow(1, copy().replace))
  fireEvent.click(button(bundle().items.editor.discard))
  fireEvent.click(
    await screen.findByRole('button', {
      name: bundle().items.discard.confirm,
    }),
  )
  await waitFor(() =>
    expect(values()).toEqual([
      ['A', 'alt A'],
      ['B', 'alt B'],
      ['C', 'alt C'],
    ]),
  )
  expect(images()).toEqual([
    '/api/media/m-A',
    '/api/media/m-B',
    '/api/media/m-C',
  ])
  expect(pane().querySelector('input[type=file]')).toBeNull()
  expect(pane().querySelector('[aria-invalid]')).toBeNull()
  expect(footer()).toContain(bundle().items.editor.note.saved)
})

test('[web-item-label-pictures/R1-S15] "Load saved version" shows the server pictures', async () => {
  const theirs = [picture('X'), picture('Y')]
  let saved = false
  await openStored(stored([A, B]), {
    [patch]: () => problem(409, 'VERSION_CONFLICT'),
    [`GET ${itemsPath}`]: () => {
      const answer = saved
        ? itemOf({ mode: 'type', pictures: theirs }, 4)
        : stored([A, B])
      saved = true
      return json([answer])
    },
  })
  fireEvent.change(labelInput(1), { target: { value: 'changed' } })
  fireEvent.click(inRow(2, copy().replace))
  fireEvent.click(saveButton())
  fireEvent.click(
    await screen.findByRole('button', {
      name: bundle().items.editor.conflict.load,
    }),
  )
  fireEvent.click(
    await screen.findByRole('button', {
      name: bundle().items.discard.confirm,
    }),
  )
  await waitFor(() =>
    expect(values()).toEqual([
      ['X', 'alt X'],
      ['Y', 'alt Y'],
    ]),
  )
  expect(images()).toEqual(['/api/media/m-X', '/api/media/m-Y'])
  expect(pane().querySelector('input[type=file]')).toBeNull()
  expect(pane().querySelector('[aria-invalid]')).toBeNull()
  expect(footer()).toContain(bundle().items.editor.note.saved)
})

// R2: modes, extra labels, uploads and Save.

const radio = (mode: 'type' | 'pick' | 'drag') =>
  within(pane()).getByRole('radio', {
    name: copy().mode[mode],
  }) as HTMLInputElement
const modeGroup = () =>
  within(pane()).getByRole('group', { name: copy().mode.legend })
const extrasGroup = () =>
  within(pane()).queryByRole('group', { name: copy().extra.label })
const extraName = (number: number) =>
  i18next.t('items.labelPictures.extra.item', { number })
const extraInputs = () => {
  const found = extrasGroup()
  return found
    ? (within(found).queryAllByRole('textbox') as HTMLInputElement[])
    : []
}
const extras = () => extraInputs().map((input) => input.value)
const removeExtra = (context: string) =>
  button(`${copy().extra.remove}: ${context}`)
const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } })
const press = async (element: HTMLElement) => {
  element.focus()
  await act(async () => {
    fireEvent.click(element)
  })
}
const save = () => press(saveButton())
const uploadArea = (number: number) =>
  within(row(number)).getByRole('group', {
    name: `${rowName(number)} ${copy().file}`,
  })
const describedText = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
const message = (element: Element) =>
  element.getAttribute('aria-invalid') === 'true'
    ? describedText(element).trim()
    : null
const areaMessage = (number: number) => message(uploadArea(number))
const banner = () => within(pane()).queryByRole('alert')
const pickStored = (
  pictures: Picture[] = [A, B],
  extraLabels = ['a ferry', 'a tram'],
) => stored(pictures, { mode: 'pick', extraLabels })
const refused = (errors: { field: string; code: string }[]) => () =>
  new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
const failing = async () => {
  await waitFor(() => expect(FakeXhr.instances.length).toBeGreaterThan(0))
  await act(async () => FakeXhr.instances.at(-1)!.fail())
}
const switchLanguage = (language: string) =>
  act(async () => {
    await i18next.changeLanguage(language)
  })
const confirmRemove = (number: number) => {
  fireEvent.click(
    inRow(
      number,
      i18next.t('items.labelPictures.removeFor', { number }) as string,
    ),
  )
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: copy().removeDialog.confirm,
    }),
  )
}
async function discard() {
  await press(button(bundle().items.editor.discard))
  await press(
    await screen.findByRole('button', {
      name: bundle().items.discard.confirm,
    }),
  )
}

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R2-S1] The mode group and its hint, UI language %s',
  async (ui) => {
    await openStored(stored([A, B]), {}, ui)
    expect(
      within(modeGroup())
        .getAllByRole('radio')
        .map((input) => input.parentElement!.textContent),
    ).toEqual([copy().mode.type, copy().mode.pick, copy().mode.drag])
    for (const mode of ['pick', 'drag', 'type'] as const) {
      fireEvent.click(radio(mode))
      expect(radio(mode).checked).toBe(true)
      for (const other of ['type', 'pick', 'drag'] as const) {
        expect(
          within(pane()).queryByText(copy().mode.hint[other]) !== null,
        ).toBe(other === mode)
      }
      const found = extrasGroup()
      if (mode === 'type') {
        expect(found).toBeNull()
        continue
      }
      expect(follows(group(), found!)).toBe(true)
      expect(
        within(found!).getByRole('button', { name: copy().extra.add }),
      ).toBeTruthy()
      expect(found!.textContent).toContain(
        i18next.t('items.labelPictures.extra.counter', { count: 0, max: 5 }),
      )
    }
  },
)

test('[web-item-label-pictures/R2-S2] Extra labels are added and removed', async () => {
  await openStored(pickStored([A, B], []))
  const add = button(copy().extra.add)
  for (let number = 1; number <= 5; number += 1) {
    await press(add)
    const input = extraInputs()[number - 1]
    expect(
      within(extrasGroup()!).getByRole('textbox', { name: extraName(number) }),
    ).toBe(input)
    expect(document.activeElement).toBe(input)
    expect(input.lang).toBe('en')
  }
  expect(add.disabled).toBe(true)
  expect(extrasGroup()!.textContent).toContain('Extra labels: 5 of 5')
  type(extraInputs()[0], 'a ferry')
  for (const [at, value] of ['b', 'c', 'd'].entries()) {
    type(extraInputs()[at + 1], value)
  }
  // the input that took its place
  await press(removeExtra('a ferry'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(extras()).toEqual(['b', 'c', 'd', ''])
  expect(document.activeElement).toBe(extraInputs()[0])
  // the last one: the one before
  await press(removeExtra(extraName(4)))
  expect(extras()).toEqual(['b', 'c', 'd'])
  expect(document.activeElement).toBe(extraInputs()[2])
  await press(removeExtra('c'))
  expect(document.activeElement).toBe(extraInputs()[1])
  await press(removeExtra('b'))
  await press(removeExtra('d'))
  expect(extras()).toEqual([])
  expect(document.activeElement).toBe(button(copy().extra.add))
})

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R2-S3] The mode group warns before extra labels are removed, UI language %s',
  async (ui) => {
    await openStored(pickStored([A, B], []), {}, ui)
    for (const mode of ['pick', 'drag'] as const) {
      fireEvent.click(radio(mode))
      const warning = () => within(pane()).queryByText(copy().extra.willRemove)
      expect(warning()).toBeNull()
      expect(modeGroup().hasAttribute('aria-describedby')).toBe(false)
      await press(button(copy().extra.add))
      expect(describedText(modeGroup())).toBe(copy().extra.willRemove)
      expect(warning()).not.toBeNull()
      await press(removeExtra(extraName(1)))
      expect(warning()).toBeNull()
      expect(modeGroup().hasAttribute('aria-describedby')).toBe(false)
    }
  },
)

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R2-S4] The typing mode removes the extra labels and switching back restores them, UI language %s',
  async (ui) => {
    await openStored(pickStored(), {}, ui)
    const note = () =>
      Array.from(pane().querySelectorAll('p')).find(
        (element) => element.textContent === copy().extra.cleared,
      )
    fireEvent.click(radio('type'))
    expect(extrasGroup()).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(note()!.querySelector('svg')).not.toBeNull()
    expect(statuses()).toContain(copy().extra.cleared)
    fireEvent.click(radio('pick'))
    expect(note()).toBeUndefined()
    expect(statuses()).not.toContain(copy().extra.cleared)
    expect(extras()).toEqual(['a ferry', 'a tram'])
    expect(footer()).toContain(bundle().items.editor.note.saved)
    fireEvent.click(radio('drag'))
    fireEvent.click(radio('pick'))
    expect(note()).toBeUndefined()
    expect(extras()).toEqual(['a ferry', 'a tram'])
  },
)

test('[web-item-label-pictures/R2-S5] A Save in the type mode sends no extra labels, and what is kept after it', async () => {
  const saved = () =>
    waitFor(() => expect(footer()).toContain(bundle().items.editor.note.saved))
  // kept after the Save
  await openStored(pickStored(), { [patch]: savesAs })
  fireEvent.click(radio('type'))
  await save()
  await saved()
  expect(patchBody().mode).toBe('type')
  expect(patchBody()).not.toHaveProperty('extraLabels')
  fireEvent.click(radio('pick'))
  expect(extras()).toEqual(['a ferry', 'a tram'])
  expect(footer()).toContain(bundle().items.editor.note.unsaved)
  cleanup()

  // dropped by a Discard after the Save
  fetchMock.mockClear()
  await openStored(pickStored(), { [patch]: savesAs })
  fireEvent.click(radio('type'))
  await save()
  await saved()
  type(labelInput(1), 'changed')
  await discard()
  await saved()
  fireEvent.click(radio('pick'))
  expect(extras()).toEqual([])
  cleanup()

  // Discard right after the switch
  await openStored(pickStored())
  fireEvent.click(radio('type'))
  await discard()
  await saved()
  expect(radio('pick').checked).toBe(true)
  expect(extras()).toEqual(['a ferry', 'a tram'])
})

test('[web-item-label-pictures/R2-S6] The payload omits a blank alt and empty extra labels', async () => {
  await openStored(
    stored(
      [
        { mediaId: 'm-A', label: 'A' },
        { mediaId: 'm-B', label: 'B', alt: '   ' },
        { mediaId: 'm-C', label: 'C', alt: '\u00a0' },
      ],
      { mode: 'pick' },
    ),
    { [patch]: savesAs },
  )
  expect(altInput(2).value).toBe('')
  type(altInput(2), '   ')
  type(labelInput(1), '  Spaced  ')
  type(labelInput(2), '<b>Ёж</b>')
  type(labelInput(3), 'Еж')
  await save()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(patchBody()).toEqual({
    mode: 'pick',
    pictures: [
      { mediaId: 'm-A', label: '  Spaced  ' },
      { mediaId: 'm-B', label: '<b>Ёж</b>' },
      { mediaId: 'm-C', label: 'Еж', alt: '\u00a0' },
    ],
  })
  expect(Object.keys(patchBody())).toEqual(['mode', 'pictures'])
  expect(labelInput(1).value).toBe('  Spaced  ')
  expect(altInput(2).value).toBe('   ')
})

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R2-S7] Save of the empty draft shows the messages and sends nothing, UI language %s',
  async (ui) => {
    await openDraft(ui)
    await save()
    expect(writes()).toEqual([])
    const errors = copy().errors
    for (const number of [1, 2]) {
      expect(message(labelInput(number))).toBe(errors.label.REQUIRED)
      expect(areaMessage(number)).toBe(errors.media.REQUIRED)
      // under the control
      const control = within(row(number)).getByRole('group', {
        name: copy().file,
      })
      expect(
        follows(
          control,
          within(uploadArea(number)).getByText(errors.media.REQUIRED),
        ),
      ).toBe(true)
    }
    expect(document.activeElement).toBe(labelInput(1))

    type(labelInput(1), 'cat')
    await save()
    expect(document.activeElement).toBe(uploadArea(1))
    expect(uploadArea(1).getAttribute('aria-invalid')).toBe('true')

    pick(2)
    await succeed('F2')
    expect(areaMessage(2)).toBeNull()
    expect(within(row(2)).queryByText(errors.media.REQUIRED)).toBeNull()
    expect(message(labelInput(2))).toBe(errors.label.REQUIRED)
    expect(areaMessage(1)).toBe(errors.media.REQUIRED)
    expect(writes()).toEqual([])
  },
)

test('[web-item-label-pictures/R2-S8] Blank and repeated labels are found at the later one, by exact match', async () => {
  const snapshot = (labels: string[], extraLabels: string[]) => ({
    mode: 'pick' as const,
    pictures: labels.map((label, id) => ({
      id,
      mediaId: 'm',
      label,
      notReplaced: false,
    })),
    extraLabels: extraLabels.map((text, id) => ({ id, text })),
  })
  const long = 'x'.repeat(101)
  expect(labelPicturesErrors(snapshot([long, long], [long]))).toBeNull()
  expect(labelPicturesErrors(snapshot(['cat'], []))).toEqual({
    'payload.pictures': ['TOO_SHORT'],
  })

  await openStored(pickStored([A, B, C], ['fish', 'cat', 'fish', ' ']), {
    [patch]: savesAs,
  })
  for (const number of [1, 2, 3]) type(labelInput(number), 'cat')
  await save()
  expect(writes()).toEqual([])
  const { label, extra } = copy().errors
  expect([1, 2, 3].map((number) => message(labelInput(number)))).toEqual([
    null,
    label.INVALID_FORMAT,
    label.INVALID_FORMAT,
  ])
  expect(extraInputs().map(message)).toEqual([
    null,
    extra.INVALID_FORMAT,
    extra.INVALID_FORMAT,
    extra.REQUIRED,
  ])
  cleanup()

  fetchMock.mockClear()
  await openStored(pickStored([A, B, C], ['CAT', 'Ёлка', 'елка']), {
    [patch]: savesAs,
  })
  for (const [at, text] of ['Cat', 'cat', ' cat'].entries()) {
    type(labelInput(at + 1), text)
  }
  await save()
  await waitFor(() => expect(writes()).toEqual([patch]))
})

test('[web-item-label-pictures/R2-S9] Messages stay with their rows, and a file message goes with a new file', async () => {
  const { label, media } = copy().errors
  await openDraft()
  await press(button(copy().add))
  await save()
  type(labelInput(1), 'first')
  // the message stays while typing and moves with the row
  expect(message(labelInput(1))).toBe(label.REQUIRED)
  await press(inRow(1, `${bundle().items.move.down}: ${rowName(1)}`))
  expect(labelInput(2).value).toBe('first')
  expect(message(labelInput(2))).toBe(label.REQUIRED)
  expect(areaMessage(2)).toBe(media.REQUIRED)
  // the third row goes with its messages
  confirmRemove(3)
  expect(rows()).toHaveLength(2)
  pick(2)
  await succeed('F1')
  expect(areaMessage(2)).toBeNull()
  expect(message(labelInput(2))).toBe(label.REQUIRED)
  expect(areaMessage(1)).toBe(media.REQUIRED)
  await save()
  // built anew
  expect(message(labelInput(2))).toBeNull()
  expect(message(labelInput(1))).toBe(label.REQUIRED)
  expect(areaMessage(1)).toBe(media.REQUIRED)
  cleanup()

  // Discard and "Load saved version" remove them
  let lists = 0
  await openStored(pickStored(), {
    [patch]: () => problem(409, 'VERSION_CONFLICT'),
    [`GET ${itemsPath}`]: () => {
      lists += 1
      return json([
        lists === 1 ? pickStored() : { ...pickStored(), version: 5 },
      ])
    },
  })
  type(labelInput(1), '')
  await save()
  expect(message(labelInput(1))).toBe(label.REQUIRED)
  await discard()
  await waitFor(() => expect(labelInput(1).value).toBe('A'))
  expect(pane().querySelector('[aria-invalid]')).toBeNull()
  type(labelInput(1), 'other')
  await save()
  const load = await screen.findByRole('button', {
    name: bundle().items.editor.conflict.load,
  })
  type(labelInput(2), '')
  await save()
  expect(message(labelInput(2))).toBe(label.REQUIRED)
  await press(load)
  await press(
    await screen.findByRole('button', {
      name: bundle().items.discard.confirm,
    }),
  )
  await waitFor(() => expect(labelInput(2).value).toBe('B'))
  expect(pane().querySelector('[aria-invalid]')).toBeNull()
})

test('[web-item-label-pictures/R2-S10] A running upload holds Save', async () => {
  await openStored(stored([A, B]), { [patch]: savesAs })
  type(labelInput(1), 'changed')
  fireEvent.click(inRow(2, copy().replace))
  pick(2)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  expect(saveButton().disabled).toBe(true)
  expect(footer()).toContain(bundle().items.editor.note.busy)
  await save()
  await act(async () => {
    fireEvent.submit(labelInput(1).closest('form')!)
  })
  expect(writes()).toEqual([])
  expect(labelInput(1).disabled).toBe(false)
  expect(labelInput(1).readOnly).toBe(false)
  expect(inRow(1, `${bundle().items.move.down}: ${rowName(1)}`).disabled).toBe(
    false,
  )
  expect(pane().querySelector('[aria-invalid]')).toBeNull()
  expect(within(row(2)).getByRole('progressbar')).toBeTruthy()
})

test('[web-item-label-pictures/R2-S11] Two uploads at once', async () => {
  await openDraft()
  pick(1)
  pick(2)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(2))
  await act(async () => FakeXhr.instances[0].answer('F1'))
  expect(saveButton().disabled).toBe(true)
  await act(async () => FakeXhr.instances[1].answer('F2'))
  expect(saveButton().disabled).toBe(false)
})

test('[web-item-label-pictures/R2-S12] A row removed during its upload', async () => {
  await openStored(stored([A, B, C]), { [patch]: savesAs })
  fireEvent.click(inRow(3, copy().replace))
  pick(3)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  confirmRemove(3)
  expect(FakeXhr.instances[0].aborted).toBe(true)
  await waitFor(() => expect(saveButton().disabled).toBe(false))
  const before = statuses()
  await act(async () => FakeXhr.instances[0].answer('F9'))
  expect(images()).toEqual(['/api/media/m-A', '/api/media/m-B'])
  expect(statuses()).toEqual(before)
  await save()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(patchBody().pictures).toEqual([A, B])
})

test('[web-item-label-pictures/R2-S13] Rows replaced by Discard or "Load saved version" during an upload', async () => {
  const held = async () => {
    fireEvent.click(inRow(1, copy().replace))
    pick(1)
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  }
  const dropped = async () => {
    await waitFor(() => expect(FakeXhr.instances[0].aborted).toBe(true))
    await act(async () => FakeXhr.instances[0].answer('F9'))
    expect(pane().querySelector('input[type=file]')).toBeNull()
    expect(saveButton().disabled).toBe(false)
    expect(images()).toEqual(['/api/media/m-A', '/api/media/m-B'])
  }
  // Discard
  await openStored(stored([A, B]), { [patch]: savesAs })
  type(labelInput(1), 'changed')
  await held()
  await discard()
  await dropped()
  expect(labelInput(1).value).toBe('A')
  await save()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(patchBody().pictures).toEqual([A, B])
  cleanup()

  // "Load saved version"
  FakeXhr.instances = []
  await openStored(stored([A, B]), {
    [patch]: () => problem(409, 'VERSION_CONFLICT'),
  })
  type(labelInput(1), 'changed')
  await save()
  const load = await screen.findByRole('button', {
    name: bundle().items.editor.conflict.load,
  })
  await held()
  await press(load)
  await press(
    await screen.findByRole('button', {
      name: bundle().items.discard.confirm,
    }),
  )
  await waitFor(() => expect(labelInput(1).value).toBe('A'))
  await dropped()
  cleanup()

  // only the Title changed
  FakeXhr.instances = []
  await openStored(stored([A, B]))
  const title = () =>
    within(pane()).getByRole('textbox', {
      name: bundle().items.editor.titleLabel,
    }) as HTMLInputElement
  type(title(), 'changed')
  await held()
  await discard()
  await dropped()
  expect(title().value).toBe('')
  expect(footer()).toContain(bundle().items.editor.note.saved)
})

test('[web-item-label-pictures/R2-S14] An upload follows its row through "Up" and "Down"', async () => {
  await openStored(stored([{ ...A, label: 'cat' }, B, C]))
  fireEvent.click(inRow(1, copy().replace))
  pick(1)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  for (const number of [1, 2]) {
    await press(
      inRow(number, `${bundle().items.move.down}: ${rowName(number)}`),
    )
  }
  expect(labelInput(3).value).toBe('cat')
  expect(within(row(3)).getByRole('progressbar')).toBeTruthy()
  await succeed('F9')
  expect(images()).toEqual([
    '/api/media/m-B',
    '/api/media/m-C',
    '/api/media/F9',
  ])
  expect(statuses()).toContain(uploadedText(3))
})

test.each(['fails', 'is canceled'])(
  '[web-item-label-pictures/R2-S15] A first upload that %s',
  async (run) => {
    const { media } = copy().errors
    await openDraft()
    pick(1)
    if (run === 'fails') await failing()
    else {
      await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
      await press(inRow(1, bundle().media.upload.cancel))
    }
    expect(row(1).textContent).toContain(
      run === 'fails'
        ? bundle().media.upload.errorNetwork
        : bundle().media.upload.canceled,
    )
    expect(images()[0]).toBeNull()
    expect(saveButton().disabled).toBe(false)
    await save()
    expect(writes()).toEqual([])
    expect(areaMessage(1)).toBe(media.REQUIRED)
    pick(1)
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(2))
    await succeed('F1')
    expect(areaMessage(1)).toBeNull()
  },
)

test.each([
  { ui: 'en', run: 'fails', then: 'keep' },
  { ui: 'en', run: 'is canceled', then: 'upload' },
  { ui: 'ru', run: 'fails', then: 'upload' },
  { ui: 'ru', run: 'is canceled', then: 'keep' },
])(
  '[web-item-label-pictures/R2-S16] A replacement that $run blocks Save while it is open, then $then ($ui)',
  async ({ ui, run, then }) => {
    await openStored(stored([A, B]), { [patch]: savesAs }, ui)
    // open with no upload tried: does not block
    fireEvent.click(inRow(1, copy().replace))
    fireEvent.click(inRow(2, copy().replace))
    type(labelInput(1), 'changed')
    pick(2)
    if (run === 'fails') await failing()
    else {
      await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
      await press(inRow(2, bundle().media.upload.cancel))
    }
    expect(images()[1]).toBe('/api/media/m-B')
    await save()
    expect(writes()).toEqual([])
    expect(areaMessage(2)).toBe(copy().errors.media.notReplaced)
    expect(areaMessage(1)).toBeNull()
    expect(document.activeElement).toBe(uploadArea(2))
    if (then === 'keep') {
      await press(inRow(2, copy().keep))
    } else {
      pick(2)
      await waitFor(() => expect(FakeXhr.instances).toHaveLength(2))
      await succeed('F9')
    }
    expect(areaMessage(2)).toBeNull()
    await save()
    await waitFor(() => expect(writes()).toEqual([patch]))
    expect(patchBody().pictures[1].mediaId).toBe(then === 'keep' ? 'm-B' : 'F9')
  },
)

test('[web-item-label-pictures/R2-S17] "Keep the current picture" during an upload', async () => {
  await openStored(stored([A, B]), { [patch]: savesAs })
  fireEvent.click(inRow(2, copy().replace))
  pick(2)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  await press(inRow(2, copy().keep))
  expect(FakeXhr.instances[0].aborted).toBe(true)
  await waitFor(() =>
    expect(document.activeElement).toBe(inRow(2, copy().replace)),
  )
  await act(async () => FakeXhr.instances[0].answer('F9'))
  expect(images()[1]).toBe('/api/media/m-B')
  expect(saveButton().disabled).toBe(false)
  await save()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(patchBody().pictures).toEqual([A, B])
})

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R2-S18] A refused file is named at its picture, UI language %s',
  async (ui) => {
    const route = {
      [patch]: refused([
        { field: 'payload.pictures[1].mediaId', code: 'INVALID_FORMAT' },
      ]),
    }
    const other = ui === 'en' ? 'ru' : 'en'
    for (const run of ['replace', 'keep', 'replace then fail']) {
      cleanup()
      FakeXhr.instances = []
      await openStored(stored([A, B]), route, ui)
      const text = copy().errors.media.INVALID_FORMAT
      await save()
      await waitFor(() => expect(areaMessage(2)).toBe(text))
      expect(document.activeElement).toBe(uploadArea(2))
      expect(banner()).toBeNull()
      fireEvent.click(inRow(2, copy().replace))
      if (run === 'keep') await press(inRow(2, copy().keep))
      else {
        pick(2)
        await succeed('F9')
      }
      expect(areaMessage(2)).toBeNull()
      expect(within(row(2)).queryByText(text)).toBeNull()
      await switchLanguage(other)
      expect(pane().querySelector('[aria-invalid]')).toBeNull()
      await switchLanguage(ui)
      expect(pane().querySelector('[aria-invalid]')).toBeNull()
      if (run !== 'replace then fail') continue
      fireEvent.click(inRow(2, copy().replace))
      pick(2)
      await waitFor(() => expect(FakeXhr.instances).toHaveLength(2))
      await failing()
      expect(row(2).textContent).toContain(bundle().media.upload.errorNetwork)
      expect(pane().querySelector('[aria-invalid]')).toBeNull()
    }
  },
)

test('[web-item-label-pictures/R2-S16] A settled file message does not come back when the window crosses 64rem', async () => {
  await openStored(stored([A, B, { label: 'C' }]))
  const media = copy().errors.media
  type(labelInput(1), '')
  fireEvent.click(inRow(2, copy().replace))
  pick(2)
  await failing()
  await save()
  expect(areaMessage(2)).toBe(media.notReplaced)
  expect(areaMessage(3)).toBe(media.REQUIRED)
  await press(inRow(2, copy().keep))
  pick(3)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(2))
  await succeed('F3')
  expect(areaMessage(2)).toBeNull()
  expect(areaMessage(3)).toBeNull()

  act(() => setWide(false))
  await waitFor(() => expect(images()[2]).toBe('/api/media/F3'))
  expect(areaMessage(2)).toBeNull()
  expect(areaMessage(3)).toBeNull()
  // a text message stays until the next Save
  expect(message(labelInput(1))).toContain(copy().errors.label.REQUIRED)
})

test('[web-item-label-pictures/R2-S18] A file replaced while Save runs is not reported as refused', async () => {
  let answer = () => {}
  const refusal = refused([
    { field: 'payload.pictures[1].mediaId', code: 'INVALID_FORMAT' },
  ])
  await openStored(stored([A, B]), {
    [patch]: () =>
      new Promise<Response>((resolve) => {
        answer = () => resolve(refusal())
      }),
  })
  type(labelInput(1), 'changed')
  await save()
  await waitFor(() => expect(writes()).toEqual([patch]))
  fireEvent.click(inRow(2, copy().replace))
  pick(2)
  await succeed('F9')
  await act(async () => answer())
  // the banner says that the Save was refused; the new file has no message
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(areaMessage(2)).toBeNull()
  expect(pane().querySelector('[aria-invalid]')).toBeNull()
})

type Errors = typeof en.items.labelPictures.errors
type Case = {
  field: string
  code: string
  // where the message stands; `null` for an unknown path
  at: (() => Element) | 'list' | 'extraList' | null
  text: (errors: Errors) => string
  banner: boolean
}
const marked = (
  field: string,
  code: string,
  at: () => Element,
  text: (errors: Errors) => string,
): Case => ({ field, code, at, text, banner: false })
const picture1 = () => labelInput(1)
const extra1 = () => extraInputs()[0]
const CASES: Case[] = [
  ...(['REQUIRED', 'TOO_LONG', 'INVALID_FORMAT'] as const).flatMap((code) => [
    marked('payload.pictures[0].label', code, picture1, (e) =>
      e.label[code].replace('{{max}}', '100'),
    ),
    marked('payload.extraLabels[0]', code, extra1, (e) =>
      e.extra[code].replace('{{max}}', '100'),
    ),
  ]),
  marked(
    'payload.pictures[0].alt',
    'TOO_LONG',
    () => altInput(1),
    (e) => e.alt.TOO_LONG.replace('{{max}}', '300'),
  ),
  marked(
    'payload.pictures[1].mediaId',
    'REQUIRED',
    () => uploadArea(2),
    (e) => e.media.REQUIRED,
  ),
  ...(['REQUIRED', 'INVALID_FORMAT'] as const).map((code) =>
    marked(
      'payload.mode',
      code,
      () => radio('pick'),
      (e) => e.mode[code],
    ),
  ),
  {
    field: 'payload.extraLabels',
    code: 'TOO_LONG',
    at: 'extraList',
    text: (e) => e.extra.tooMany.replace('{{max}}', '5'),
    banner: true,
  },
  {
    field: 'payload.pictures',
    code: 'TOO_SHORT',
    at: 'list',
    text: (e) => e.pictures.tooFew.replace('{{min}}', '2'),
    banner: true,
  },
  {
    field: 'payload.pictures',
    code: 'TOO_LONG',
    at: 'list',
    text: (e) => e.pictures.tooMany.replace('{{max}}', '12'),
    banner: true,
  },
  {
    field: 'payload.unknown',
    code: 'REQUIRED',
    at: null,
    text: () => '',
    banner: true,
  },
]

test.each(CASES)(
  '[web-item-label-pictures/R2-S19] Another server error: $field $code',
  async ({ field, code, at, text, banner: shownBanner }) => {
    await openStored(pickStored([A, B], ['a ferry']), {
      [patch]: refused([{ field, code }]),
    })
    await save()
    await waitFor(() => expect(writes()).toEqual([patch]))
    const expected = text(copy().errors)
    if (typeof at === 'function') {
      // the alt input is described by its hint too
      await waitFor(() => expect(message(at())).toContain(expected))
      expect(document.activeElement).toBe(at())
    } else if (at !== null) {
      const container = at === 'list' ? group() : extrasGroup()!
      expect(await within(container).findByText(expected)).toBeTruthy()
    }
    if (shownBanner) await waitFor(() => expect(banner()).not.toBeNull())
    else expect(banner()).toBeNull()
  },
)

test('[web-item-label-pictures/R2-S20] Leaving the item during an upload', async () => {
  await openStored(stored([A, B]))
  fireEvent.click(inRow(1, copy().replace))
  pick(1)
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
  await press(await otherItem())
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(FakeXhr.instances[0].aborted).toBe(true))
  expect(within(pane()).queryByRole('group', { name: copy().label })).toBeNull()
  expect(saveButton().disabled).toBe(false)
})

test('[web-item-label-pictures/R2-S18] A refused file message also goes with "Discard changes" and the row', async () => {
  const route = {
    [patch]: refused([
      { field: 'payload.pictures[1].mediaId', code: 'INVALID_FORMAT' },
    ]),
  }
  for (const run of ['discard', 'remove']) {
    cleanup()
    await openStored(stored([A, B, C]), route)
    type(labelInput(1), 'changed')
    await save()
    const text = copy().errors.media.INVALID_FORMAT
    await waitFor(() => expect(areaMessage(2)).toBe(text))
    if (run === 'discard') await discard()
    else confirmRemove(2)
    await waitFor(() => expect(within(pane()).queryByText(text)).toBeNull())
    expect(pane().querySelector('[aria-invalid]')).toBeNull()
  }
})

// "How students see it" (web-item-label-pictures R3).

const course = (language: string) => () =>
  json({
    id: 'c1',
    title: 'English B1',
    instructionLanguage: language,
    targetLanguage: null,
  })
const inCourse = (language: string) => ({
  'GET teacher/courses/c1': course(language),
})
const box = () =>
  within(pane())
    .getByRole('heading', { name: bundle().items.editor.preview.heading })
    .closest('div')!.nextElementSibling as HTMLElement
const view = () => within(box())
const viewCopy = () => copy().view
const answerName = (number: number) =>
  i18next.t('items.labelPictures.view.answer', { number })
const typed = (number: number) =>
  view().getByRole('textbox', {
    name: answerName(number),
  }) as HTMLInputElement
const picked = (number: number) =>
  view().getByRole('combobox', {
    name: answerName(number),
  }) as HTMLSelectElement
const pictures = () =>
  Array.from(box().querySelectorAll('img')).map((image) =>
    image.getAttribute('src'),
  )
const optionsOf = (select: HTMLSelectElement) =>
  Array.from(select.options).map((option) => option.text)
// The index value of the option that shows the label.
const optionOf = (select: HTMLSelectElement, label: string) =>
  Array.from(select.options).find((option) => option.text === label)!.value
const pickLabel = (number: number, label: string) =>
  fireEvent.change(picked(number), {
    target: { value: optionOf(picked(number), label) },
  })
const shownLabel = (number: number) =>
  picked(number).options[picked(number).selectedIndex].text
const langOf = (element: Element) =>
  element.closest('[lang]')?.getAttribute('lang')

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R3-S2] The type mode view, %s course',
  async (language) => {
    await openStored(stored([A, B, C]), inCourse(language))
    await waitFor(() => expect(pictures()).toHaveLength(3))
    expect(pictures()).toEqual([
      '/api/media/m-A',
      '/api/media/m-B',
      '/api/media/m-C',
    ])
    for (const number of [1, 2, 3]) {
      const input = typed(number)
      expect(input.autocomplete).toBe('off')
      expect(input.lang).toBe(language)
      expect(langOf(input.labels![0])).toBe('en')
      expect(input.closest('li')!.querySelector('img')!.src).toContain(
        `m-${'ABC'[number - 1]}`,
      )
    }
    const before = calls().length
    fireEvent.change(typed(2), { target: { value: 'typed answer' } })
    expect(typed(2).value).toBe('typed answer')
    expect(typed(1).value).toBe('')
    expect(calls().slice(before)).toEqual([])
    expect(view().queryByRole('button')).toBeNull()
  },
)

test('[web-item-label-pictures/R3-S3] The pick mode view', async () => {
  await openStored(
    stored([A, B, { mediaId: 'm-C', label: 'C' }], {
      mode: 'pick',
      extraLabels: ['ferry'],
    }),
    inCourse('ru'),
  )
  await waitFor(() => expect(pictures()).toHaveLength(3))
  for (const number of [1, 2, 3]) {
    const select = picked(number)
    const texts = optionsOf(select)
    expect(texts[0]).toBe(viewCopy().choose)
    expect([...texts.slice(1)].sort()).toEqual(['A', 'B', 'C', 'ferry'])
    expect(texts.slice(1)).not.toEqual(['A', 'B', 'C', 'ferry'])
    expect(langOf(select.options[0])).toBe('en')
    expect(Array.from(select.options).slice(1).map(langOf)).toEqual(
      Array(4).fill('ru'),
    )
    expect(langOf(select.labels![0])).toBe('en')
  }
  const before = calls().length
  pickLabel(1, 'B')
  pickLabel(2, 'B')
  expect([shownLabel(1), shownLabel(2), shownLabel(3)]).toEqual([
    'B',
    'B',
    viewCopy().choose,
  ])
  expect(picked(1).options[0].disabled).toBe(false)
  pickLabel(1, viewCopy().choose)
  expect([shownLabel(1), shownLabel(2)]).toEqual([viewCopy().choose, 'B'])
  expect(calls().slice(before)).toEqual([])
  expect(view().queryByRole('button')).toBeNull()
  // the alt texts carry the course's language, the name "Picture n" the UI language
  const name = i18next.t('items.labelPictures.view.pictureName', { number: 3 })
  expect(
    view()
      .getAllByRole('img')
      .map((image) => [(image as HTMLImageElement).alt, langOf(image)]),
  ).toEqual([
    ['alt A', 'ru'],
    ['alt B', 'ru'],
    [name, 'en'],
  ])
})

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R3-S5] The preview with incomplete rows, UI language %s',
  async (ui) => {
    await openStored(
      stored([A, B], { mode: 'pick' }),
      inCourse(ui === 'en' ? 'ru' : 'en'),
      ui,
    )
    await waitFor(() => expect(pictures()).toHaveLength(2))
    fireEvent.click(button(copy().add))
    type(labelInput(3), 'no file yet')
    type(labelInput(1), '  ')
    await waitFor(() =>
      expect(optionsOf(picked(1)).slice(1).sort()).toEqual([
        'B',
        'no file yet',
      ]),
    )
    expect(pictures()).toEqual(['/api/media/m-A', '/api/media/m-B'])
    expect(view().queryAllByRole('combobox')).toHaveLength(2)
    // the row without a file moved between the two: the pictures are numbered as shown
    fireEvent.click(inRow(3, `${bundle().items.move.up}: ${rowName(3)}`))
    type(altInput(3), '')
    const second = i18next.t('items.labelPictures.view.pictureName', {
      number: 2,
    })
    await waitFor(() =>
      expect(view().getByRole('img', { name: second })).toBeTruthy(),
    )
    expect(picked(2).closest('li')!.querySelector('img')!.alt).toBe(second)

    cleanup()
    await openStored(
      stored(
        [
          { label: 'one', alt: '' },
          { label: 'two', alt: '' },
        ],
        { mode: 'pick' },
      ),
      inCourse(ui === 'en' ? 'ru' : 'en'),
      ui,
    )
    const line = await view().findByText(viewCopy().empty)
    expect(line.getAttribute('lang')).toBe(ui)
    expect(box().querySelector('img, select, input')).toBeNull()
  },
)

test('[web-item-label-pictures/R3-S7] The local state resets when the content changes', async () => {
  // the type mode keeps the typed text over an alt and a label edit
  await openStored(stored([A, B]))
  await waitFor(() => expect(pictures()).toHaveLength(2))
  fireEvent.change(typed(1), { target: { value: 'my answer' } })
  type(labelInput(1), 'relabelled')
  type(altInput(1), 'new alt')
  await waitFor(() =>
    expect(view().getByRole('img', { name: 'new alt' })).toBeTruthy(),
  )
  expect(typed(1).value).toBe('my answer')

  // the pick mode keeps the picks over an alt edit and drops them over a label edit
  cleanup()
  await openStored(stored([A, B], { mode: 'pick' }))
  await waitFor(() => expect(pictures()).toHaveLength(2))
  pickLabel(1, 'B')
  type(altInput(1), 'new alt')
  await waitFor(() =>
    expect(view().getByRole('img', { name: 'new alt' })).toBeTruthy(),
  )
  expect(shownLabel(1)).toBe('B')
  type(labelInput(1), 'relabelled')
  await waitFor(() => expect(optionsOf(picked(1))).toContain('relabelled'))
  expect(shownLabel(1)).toBe(viewCopy().choose)

  // the drag mode keeps a placement over an alt edit and drops it over a label edit
  cleanup()
  await openStored(stored([A, B], { mode: 'drag' }))
  await waitFor(() => expect(pictures()).toHaveLength(2))
  const under = (number: number) =>
    box()
      .querySelectorAll('img')
      [number - 1].closest('li')!
      .querySelector('button')!
  fireEvent.click(view().getByRole('button', { name: 'B' }))
  fireEvent.click(under(1))
  type(altInput(1), 'new alt')
  await waitFor(() =>
    expect(view().getByRole('img', { name: 'new alt' })).toBeTruthy(),
  )
  expect(under(1).textContent).toBe('B')
  type(labelInput(1), 'relabelled')
  await waitFor(() =>
    expect(view().getByRole('button', { name: 'relabelled' })).toBeTruthy(),
  )
  expect(under(1).textContent).toBe(viewCopy().target)

  // a changed mode, there and back
  cleanup()
  await openStored(stored([A, B]))
  await waitFor(() => expect(pictures()).toHaveLength(2))
  fireEvent.change(typed(1), { target: { value: 'my answer' } })
  fireEvent.click(radio('pick'))
  await waitFor(() => expect(picked(1).value).toBe(''))
  fireEvent.click(radio('type'))
  await waitFor(() => expect(typed(1).value).toBe(''))

  // a replaced picture
  fireEvent.change(typed(2), { target: { value: 'my answer' } })
  fireEvent.click(inRow(1, copy().replace))
  pick(1)
  await succeed('m-new')
  await waitFor(() => expect(pictures()[0]).toBe('/api/media/m-new'))
  expect(typed(2).value).toBe('')

  // "Discard" with the pictures and labels unchanged
  cleanup()
  await openStored(stored([A, B], { mode: 'pick' }))
  await waitFor(() => expect(pictures()).toHaveLength(2))
  pickLabel(1, 'B')
  type(altInput(1), 'new alt')
  await waitFor(() =>
    expect(view().getByRole('img', { name: 'new alt' })).toBeTruthy(),
  )
  expect(shownLabel(1)).toBe('B')
  await discard()
  await waitFor(() =>
    expect(view().getByRole('img', { name: 'alt A' })).toBeTruthy(),
  )
  expect(shownLabel(1)).toBe(viewCopy().choose)
}, 20_000) // seven renders of the whole lesson page
