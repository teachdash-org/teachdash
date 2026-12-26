import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { StrictMode } from 'react'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../App'
import '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  HTMLElement.prototype.scrollIntoView = vi.fn()
  HTMLElement.prototype.setPointerCapture = vi.fn()
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.pushState({}, '', '/')
})

const teacher = {
  id: '1',
  name: 'Tina Teacher',
  email: 'tina@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

const course = (id: string, title: string, targetLanguage: string) => ({
  id,
  title,
  instructionLanguage: 'ru',
  targetLanguage,
})

const entry = (id: string, title: string) => ({ id, title, position: 1 })
const L1 = entry('l1', 'Lesson one')
const L2 = entry('l2', 'Lesson two')

const detail = {
  id: 'i1',
  status: 'ready',
  pageCount: 3,
  pages: [1, 2, 3].map((n) => ({ n, width: 1000, height: 2000 })),
  createdAt: '2026-03-01T10:00:00Z',
  expiresAt: '2026-03-31T10:00:00Z',
}

const media = (n: number) => `6a1f0c52-0d5b-4a4e-9d0a-00000000000${n}`
const theory = { text: 'A house by the river.' }

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(
  status: number,
  code = 'X',
  extra: Record<string, unknown> = {},
) {
  return new Response(JSON.stringify({ status, code, ...extra }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const refused = (field: string, code = 'X') =>
  problem(400, 'VALIDATION', { errors: [{ field, code }] })

function held() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const lost = () => Promise.reject(new TypeError('Failed to fetch'))

type Answer = Response | Promise<Response>
type Queue = (() => Answer)[]

// A server with a queue of answers for each kind of request; an empty queue answers well.
function server() {
  const state = {
    courses: [
      course('c1', 'English B1', 'en'),
      course('c2', 'German A2', 'de'),
    ],
    lessons: [L1, L2],
    parts: {
      l1: [entry('p2', 'Practice'), entry('p1', 'Warm-up')],
      l2: [entry('p3', 'Homework')],
    } as Record<string, ReturnType<typeof entry>[]>,
    extract: [] as Queue,
    importRead: [] as Queue,
    courseReads: [] as Queue,
    lessonReads: [] as Queue,
    read: [] as Queue,
    crop: [] as Queue,
    image: [] as Queue,
    exercise: [] as Queue,
    log: [] as string[],
    bodies: [] as Record<string, unknown>[],
    extracts: 0,
    importReads: 0,
  }
  let crops = 0
  let created = 0
  const next = (queue: Queue, answer: () => Response) =>
    Promise.resolve(queue.shift()?.() ?? answer())

  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '').split('?')[0]
    const post = init?.method === 'POST'
    if (path === 'me') return Promise.resolve(json(teacher))
    if (/^teacher\/imports\/[^/]+\/drafts$/.test(path)) {
      return Promise.resolve(json({ drafts: [], draftedPages: [] }))
    }
    if (path === 'csrf') return Promise.resolve(json({}))
    if (path === 'teacher/imports/extractors') {
      return Promise.resolve(json({ types: ['theory', 'gap-fill'] }))
    }
    if (path === 'teacher/courses') {
      return next(state.courseReads, () =>
        json({ items: state.courses, total: state.courses.length }),
      )
    }
    if (path.endsWith('/extract')) {
      state.extracts += 1
      return next(state.extract, () =>
        json({ type: 'theory', payload: theory, answerSource: null }),
      )
    }
    if (path.endsWith('/crop')) {
      state.log.push(`crop ${/pages\/(\d+)\/crop/.exec(path)![1]}`)
      state.bodies.push(JSON.parse(String(init!.body)))
      return next(state.crop, () => json({ id: media(++crops) }, 201))
    }
    const items = /\/parts\/([^/]+)\/items$/.exec(path)
    if (items) {
      if (!post) {
        state.log.push(`read ${items[1]}`)
        return next(state.read, () => json([]))
      }
      const body = JSON.parse(String(init!.body))
      const kind = body.type === 'image' ? 'image' : 'exercise'
      state.log.push(`${kind} ${items[1]}`)
      state.bodies.push(body)
      return next(state[kind], () =>
        json({ id: `${kind}${++created}`, ...body, position: 1 }, 201),
      )
    }
    const parts = /\/lessons\/([^/]+)\/parts$/.exec(path)
    if (parts) return Promise.resolve(json(state.parts[parts[1]]))
    if (/^teacher\/courses\/[^/]+\/lessons$/.test(path)) {
      return next(state.lessonReads, () => json(state.lessons))
    }
    if (path === 'teacher/imports/i1') {
      state.importReads += 1
      return next(state.importRead, () => json(detail))
    }
    return Promise.resolve(problem(404))
  })

  return state
}

type Server = ReturnType<typeof server>

// The requests of a save since the last call.
const sent = (state: Server) => state.log.splice(0)

const copy = en.imports.region.image
const surface = () => screen.getByRole('application')
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const save = () => button(en.items.editor.save)
const saveImage = () => button(copy.save)
const instead = () => button(copy.instead)
const combo = (name: string) =>
  screen.getByRole<HTMLSelectElement>('combobox', { name })
const courseSelect = () => combo(en.imports.region.course)
const lessonSelect = () => combo(en.items.moveTo.lesson)
const partSelect = () => combo(en.items.moveTo.part)
const checkbox = () =>
  screen.getByRole<HTMLInputElement>('checkbox', { name: copy.also })
const captionField = () =>
  screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.image.caption,
  })
const titleField = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: en.items.editor.titleLabel,
  })
const choose = (select: HTMLSelectElement, value: string) =>
  fireEvent.change(select, { target: { value } })
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const alert = () => screen.queryByRole('alert')
const alertText = () => alert()?.textContent ?? ''
// The box that takes the focus, around the alert.
const alertBox = () => alert()!.closest('[tabindex="-1"]')
// The texts that describe an element, in the order of its `aria-describedby`.
const description = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

async function press(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element)
  })
  await settle()
  await settle()
}

async function answer(request: ReturnType<typeof held>, response: Response) {
  await act(async () => request.resolve(response))
  await settle()
  await settle()
}

const PATH = '/teacher/imports/i1'

async function open(path = PATH) {
  window.history.pushState({}, '', path)
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  fireEvent.load(await screen.findByRole('img'))
}

function mark() {
  vi.spyOn(surface(), 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 1000,
    height: 2000,
  } as DOMRect)
  fireEvent.click(surface(), { clientX: 100, clientY: 200 })
  fireEvent.click(surface(), { clientX: 500, clientY: 600 })
}

async function startMode() {
  fireEvent.click(button(en.imports.region.start))
  await settle()
  await settle()
}

async function marked() {
  await startMode()
  mark()
  await settle()
}

async function getDraft() {
  choose(combo(en.imports.region.type), 'theory')
  choose(courseSelect(), 'c1')
  await press(button(en.imports.region.get))
}

async function choosePart(partId = 'p1', lessonId?: string) {
  if (lessonId) {
    choose(lessonSelect(), lessonId)
    await settle()
  }
  choose(partSelect(), partId)
  await settle()
}

// The open form with "Warm-up" chosen.
async function form(caption = '') {
  await marked()
  choose(courseSelect(), 'c1')
  await press(button(copy.asImage))
  await choosePart('p1', 'l1')
  if (caption) type(captionField(), caption)
}

// An open draft with the box checked and "Warm-up" chosen.
async function draft() {
  await marked()
  await getDraft()
  await choosePart('p1', 'l1')
  fireEvent.click(checkbox())
}

// The image's own "Try again", which reads the import.
async function reloadImport() {
  fireEvent.error(screen.getByRole('img'))
  await press(button(en.ui.tryAgain))
}

const flows = [
  { flow: 'form', ready: () => form(), pressed: saveImage },
  { flow: 'draft', ready: draft, pressed: save },
]

const offering: [string, () => Answer, boolean][] = [
  ['NOTHING_RECOGNISED', () => problem(422, 'NOTHING_RECOGNISED'), false],
  ['NOT_THIS_TYPE', () => problem(422, 'NOT_THIS_TYPE'), false],
  ['EXTRACTION_INVALID', () => problem(422, 'EXTRACTION_INVALID'), true],
  ['LLM_UNAVAILABLE', () => problem(503, 'LLM_UNAVAILABLE'), true],
  ['LLM_LIMIT_REACHED', () => problem(429, 'LLM_LIMIT_REACHED'), false],
  ['LLM_BUDGET_EXHAUSTED', () => problem(429, 'LLM_BUDGET_EXHAUSTED'), false],
  ['RATE_LIMITED', () => problem(429, 'RATE_LIMITED'), true],
  ['LLM_TIMEOUT', () => problem(504, 'LLM_TIMEOUT'), true],
  ['a 500', () => problem(500), true],
  ['a network error', lost, true],
  ['a refused type', () => refused('type'), false],
]

describe('a failed draft offers the image', () => {
  test.each(offering)(
    '[web-import/R13-S1] after %s the alert offers it and opens the form',
    async (_name, failure, retry) => {
      const state = server()
      state.extract.push(failure)
      await open()
      await marked()
      await getDraft()

      const row = instead().parentElement!
      expect(alertBox()!.contains(instead())).toBe(true)
      expect(instead().className).toContain('secondary')
      expect(queryButton(copy.asImage)).toBeNull()
      expect(queryButton(en.ui.tryAgain) !== null).toBe(retry)
      expect(row.children).toHaveLength(retry ? 2 : 1)

      await press(instead())

      expect(alert()).toBeNull()
      await waitForFocus(courseSelect())
      expect(state.extracts).toBe(1)

      await press(button(en.imports.region.cancel))
      expect(alert()).toBeNull()
      await press(button(copy.asImage))
      await choosePart('p1', 'l1')
      await press(saveImage())

      expect(sent(state)).toEqual(['read p1', 'crop 1', 'image p1'])
      expect(state.bodies[1]).toEqual({
        type: 'image',
        payload: { mediaId: media(1) },
      })
      expect(state.extracts).toBe(1)
    },
  )

  test('[web-import/R13-S1] with the region removed the alert stays', async () => {
    const state = server()
    state.extract.push(() => problem(422, 'NOTHING_RECOGNISED'))
    await open()
    await marked()
    await getDraft()
    fireEvent.keyDown(surface(), { key: 'Escape' })

    await press(instead())

    expect(screen.getByText(en.imports.region.needRegion)).toBeTruthy()
    await waitForFocus(surface())
    expect(alertText()).toBe(en.imports.region.errors.NOTHING_RECOGNISED)
    expect(queryButton(copy.save)).toBeNull()
  })

  test.each([
    {
      name: 'an unreadable page',
      arrange: (state: Server) =>
        state.extract.push(() => problem(422, 'PAGE_UNREADABLE')),
      shown: en.imports.region.errors.PAGE_UNREADABLE,
    },
    {
      name: 'a refused rect',
      arrange: (state: Server) =>
        state.extract.push(() => refused('rect.width')),
      shown: en.imports.region.tooSmall,
    },
    {
      name: 'an import that is not ready yet',
      arrange: (state: Server) =>
        state.extract.push(() => problem(409, 'IMPORT_NOT_READY')),
      shown: en.imports.region.errors.notReady,
    },
    {
      name: 'a course that is gone',
      arrange: (state: Server) =>
        state.extract.push(() => {
          state.courses = [course('c2', 'German A2', 'de')]
          return problem(404)
        }),
      shown: en.coursePicker.gone.replace('{{course}}', 'English B1'),
    },
  ])(
    '[web-import/R13-S2] $name does not offer it',
    async ({ arrange, shown }) => {
      const state = server()
      arrange(state)
      await open()
      await marked()

      await getDraft()

      expect(screen.getByText(shown, { exact: false })).toBeTruthy()
      expect(queryButton(copy.instead)).toBeNull()
      expect(button(copy.asImage)).toBeTruthy()
    },
  )

  test('[web-import/R13-S2] an import that is gone does not offer it', async () => {
    const state = server()
    state.extract.push(() => problem(404))
    await open()
    await marked()
    state.importRead.push(() => problem(404))

    await getDraft()

    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(queryButton(copy.instead)).toBeNull()
  })
})

const quota = () =>
  problem(409, 'MEDIA_QUOTA_EXCEEDED', { limitBytes: 524288000 })
const quotaText = copy.errors.quota.replace('{{limit}}', '500\u00a0MB')

const cropFailures: [string, () => Answer, string][] = [
  ['a full library', quota, quotaText],
  [
    'a full library of unknown size',
    () => problem(409, 'MEDIA_QUOTA_EXCEEDED'),
    en.media.upload.errorQuotaUnknown,
  ],
  [
    'a 429',
    () => {
      const response = problem(429, 'RATE_LIMITED')
      response.headers.set('Retry-After', '30')
      return response
    },
    copy.errors.busy,
  ],
  [
    'an unreadable page',
    () => problem(422, 'PAGE_UNREADABLE'),
    copy.errors.unreadable,
  ],
  ['a 413', () => problem(413, 'PAYLOAD_TOO_LARGE'), copy.errors.generic],
  ['a 500', () => problem(500), copy.errors.generic],
]

describe('a crop that the server refuses', () => {
  test.each(cropFailures)(
    '[web-import/R13-S3] %s is said above the form',
    async (_name, failure, text) => {
      const state = server()
      state.crop.push(failure)
      await open()
      await form('A caption')

      await press(saveImage())

      expect(alertText()).toBe(text)
      await waitForFocus(alertBox() as HTMLElement)
      expect(sent(state)).toEqual(['read p1', 'crop 1'])
      expect(captionField().value).toBe('A caption')
      expect(screen.queryByText(en.imports.region.needRegion)).toBeNull()

      await press(saveImage())

      expect(sent(state)).toEqual(['read p1', 'crop 1', 'image p1'])
    },
  )

  test('[web-import/R13-S3] the alert does not take focus that was moved', async () => {
    const state = server()
    const crop = held()
    state.crop.push(() => crop.promise)
    await open()
    await form()
    await press(saveImage())
    const link = screen.getAllByRole('link')[0]
    link.focus()

    await answer(crop, problem(500))

    expect(alertText()).toBe(copy.errors.generic)
    expect(document.activeElement).toBe(link)
  })

  test.each([
    ...cropFailures.map(([name, failure, text]) => ({
      name,
      failure,
      text:
        text === copy.errors.unreadable ? copy.errors.draftUnreadable : text,
    })),
    { name: 'a 404', failure: () => problem(404), text: copy.errors.gone },
    {
      name: 'an import that is not ready',
      failure: () => problem(409, 'IMPORT_NOT_READY'),
      text: en.imports.region.errors.notReady,
    },
    {
      name: 'a refused rect',
      failure: () => refused('rect.width'),
      text: copy.errors.generic,
    },
  ])(
    '[web-import/R13-S4] $name under a draft keeps the draft',
    async ({ failure, text }) => {
      const state = server()
      state.crop.push(failure)
      await open(`${PATH}?n=2`)
      await draft()
      type(titleField(), 'My title')
      const reads = state.importReads
      save().focus()

      await press(save())

      expect(alertText()).toBe(text)
      expect(sent(state)).toEqual(['read p1', 'crop 2'])
      expect(state.importReads).toBe(reads)
      expect(titleField().value).toBe('My title')
      await waitForFocus(save())

      fireEvent.click(checkbox())
      await press(save())

      expect(sent(state)).toEqual(['exercise p1'])
    },
  )

  test('[web-import/R13-S4] a draft whose import is gone still sends the crop', async () => {
    const state = server()
    state.crop.push(() => problem(404))
    await open(`${PATH}?n=2`)
    await draft()
    state.importRead.push(() => problem(404))
    await reloadImport()

    await press(save())

    expect(sent(state)).toEqual(['read p1', 'crop 2'])
    expect(state.bodies[0]).toEqual({
      rect: { x: 0.1, y: 0.1, width: 0.4, height: 0.2 },
    })
    expect(alertText()).toBe(copy.errors.gone)
  })
})

const importAs = (status: string) => () =>
  json({ ...detail, status, pages: status === 'ready' ? detail.pages : [] })

describe('a refused region or a gone file in the form', () => {
  test('[web-import/R13-S5] a refused rect is said by the image', async () => {
    const state = server()
    state.crop.push(() => refused('rect.width'))
    await open()
    await form()
    saveImage().focus()

    await press(saveImage())

    expect(screen.getByText(en.imports.region.tooSmall)).toBeTruthy()
    await waitForFocus(surface())
    expect(description(surface())).toContain(en.imports.region.tooSmall)
    expect(alert()).toBeNull()

    fireEvent.keyDown(surface(), { key: 'ArrowRight' })

    expect(screen.queryByText(en.imports.region.tooSmall)).toBeNull()
  })

  test.each([
    {
      crop: 404,
      read: () => problem(404),
      shown: en.imports.viewer.notAvailable,
    },
    {
      crop: 404,
      read: importAs('processing'),
      shown: en.imports.viewer.processing,
    },
    {
      crop: 409,
      read: importAs('processing'),
      shown: en.imports.viewer.processing,
    },
  ])(
    '[web-import/R13-S5] after a $crop the viewer says its own state',
    async ({ crop, read, shown }) => {
      const state = server()
      state.crop.push(() => problem(crop, 'IMPORT_NOT_READY'))
      await open()
      await form()
      state.importRead.push(read)

      await press(saveImage())

      expect(screen.getByText(shown)).toBeTruthy()
      expect(queryButton(copy.save)).toBeNull()
      expect(queryButton(en.imports.region.done)).toBeNull()
      expect(alert()).toBeNull()
    },
  )

  test('[web-import/R13-S5] a crop 404 after the import is found gone adds no alert', async () => {
    const state = server()
    const crop = held()
    state.crop.push(() => crop.promise)
    await open()
    await form()
    await press(saveImage())
    state.importRead.push(
      () => problem(404),
      () => problem(404),
    )
    await reloadImport()

    await answer(crop, problem(404))

    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(alert()).toBeNull()
  })

  test.each([
    { crop: 404, read: importAs('ready'), text: copy.errors.generic },
    {
      crop: 409,
      read: importAs('ready'),
      text: en.imports.region.errors.notReady,
    },
    { crop: 404, read: () => problem(500), text: copy.errors.generic },
    { crop: 409, read: lost, text: en.imports.region.errors.network },
  ])(
    '[web-import/R13-S5] after a $crop the form stays busy while the import is read: $text',
    async ({ crop, read, text }) => {
      const state = server()
      state.crop.push(() => problem(crop, 'IMPORT_NOT_READY'))
      const importRead = held()
      await open()
      await form('A caption')
      state.importRead.push(() => importRead.promise.then(() => read()))
      const reads = state.importReads

      await press(saveImage())

      expect(state.importReads).toBe(reads + 1)
      expect(button(en.items.editor.saving).disabled).toBe(true)
      expect(captionField().disabled).toBe(true)
      expect(button(en.imports.region.done).disabled).toBe(true)

      await answer(importRead, json({}))

      expect(alertText()).toBe(text)
      expect(captionField().value).toBe('A caption')
      expect(captionField().disabled).toBe(false)
      expect(sent(state)).toEqual(['read p1', 'crop 1'])
    },
  )
})

describe('a refused region with focus moved away', () => {
  test('[web-import/R13-S5] it is announced and focus stays', async () => {
    const state = server()
    const crop = held()
    state.crop.push(() => crop.promise)
    await open()
    await form()
    await press(saveImage())
    const link = screen.getAllByRole('link')[0]
    link.focus()

    await answer(crop, refused('rect.width'))

    expect(statusTexts()).toContain(en.imports.region.tooSmall)
    expect(document.activeElement).toBe(link)
  })
})

describe('the network and a failed item read', () => {
  const failures = [
    {
      name: 'a read with a network error',
      queue: 'read' as const,
      failure: lost,
      text: en.imports.region.errors.network,
      requests: ['read p1'],
    },
    {
      name: 'a read with a 500',
      queue: 'read' as const,
      failure: () => problem(500),
      text: copy.errors.generic,
      requests: ['read p1'],
    },
    {
      name: 'a crop with a network error',
      queue: 'crop' as const,
      failure: lost,
      text: en.imports.region.errors.network,
      requests: ['read p1', 'crop 1'],
    },
  ]

  test.each(
    flows.flatMap((entry) =>
      failures.map((failure) => ({ ...entry, ...failure })),
    ),
  )(
    '[web-import/R13-S6] $name from the $flow',
    async ({ ready, pressed, queue, failure, text, requests }) => {
      const state = server()
      state[queue].push(failure)
      await open()
      await ready()

      await press(pressed())

      expect(alertText()).toBe(text)
      expect(sent(state)).toEqual(requests)
    },
  )
})

describe('an image create refused for its content', () => {
  test('[web-import/R13-S7] a gone file is cropped again', async () => {
    const state = server()
    state.image.push(() => refused('payload.mediaId'))
    await open()
    await form()

    await press(saveImage())

    expect(alertText()).toBe(copy.errors.generic)
    sent(state)
    await press(saveImage())
    expect(sent(state)).toEqual(['read p1', 'crop 1', 'image p1'])
  })

  test('[web-import/R13-S7] a long caption is said at the caption', async () => {
    const state = server()
    state.image.push(() => refused('payload.caption', 'TOO_LONG'))
    await open()
    await form('A caption')
    saveImage().focus()

    await press(saveImage())

    const message = en.items.image.errors.caption.TOO_LONG.replace(
      '{{max}}',
      '1000',
    )
    expect(description(captionField())).toContain(message)
    expect(captionField().getAttribute('aria-invalid')).toBe('true')
    await waitForFocus(captionField())
    expect(alertText()).not.toContain(copy.errors.generic)
    sent(state)

    type(captionField(), 'Shorter')

    expect(screen.queryByText(message)).toBeNull()
    await press(saveImage())
    expect(sent(state)).toEqual(['read p1', 'image p1'])
  })

  test('[web-import/R13-S7] another 400 keeps the file', async () => {
    const state = server()
    state.image.push(() => refused('payload.alt'))
    await open()
    await form()

    await press(saveImage())

    expect(alertText()).toBe(copy.errors.generic)
    sent(state)
    await press(saveImage())
    expect(sent(state)).toEqual(['read p1', 'image p1'])
  })
})

const gone = en.items.moveTo.targetGone
const courseGoneText = en.coursePicker.gone.replace('{{course}}', 'English B1')

describe('the lesson or part is gone', () => {
  test.each(
    flows.flatMap((entry) =>
      (['read', 'image'] as const).map((queue) => ({ ...entry, queue })),
    ),
  )(
    '[web-import/R13-S8] a 404 of the $queue from the $flow reads the lists again',
    async ({ flow, ready, pressed, queue }) => {
      const state = server()
      await open()
      await ready()
      state[queue].push(() => {
        state.parts.l1 = [entry('p2', 'Practice')]
        return problem(404)
      })
      pressed().focus()

      await press(pressed())

      expect(screen.getByText(gone)).toBeTruthy()
      expect(partSelect().value).toBe('')
      expect(alertText()).toBe(gone)
      await waitForFocus(pressed())
      expect(sent(state)).toEqual(
        queue === 'read' ? ['read p1'] : ['read p1', 'crop 1', 'image p1'],
      )

      await choosePart('p2')
      await press(pressed())

      expect(sent(state)).toEqual(
        [
          'read p2',
          queue === 'read' ? 'crop 1' : undefined,
          'image p2',
          flow === 'draft' ? 'exercise p2' : undefined,
        ].filter(Boolean),
      )
    },
  )

  test.each(flows)(
    '[web-import/R13-S8] the $flow stays busy while the lists are read',
    async ({ ready, pressed }) => {
      const state = server()
      const lists = held()
      await open()
      await ready()
      state.read.push(() => problem(404))
      state.lessonReads.push(() => lists.promise)

      await press(pressed())

      expect(button(en.items.editor.saving).disabled).toBe(true)
      // As a browser may leave it, on <body>: the failure takes it back to the button.
      const link = screen.getAllByRole('link')[0]
      link.focus()
      link.blur()
      await answer(lists, json(state.lessons))
      expect(pressed().disabled).toBe(false)
      await waitForFocus(pressed())
    },
  )

  test('[web-import/R13-S8] a course gone from the form leaves "Course" focused', async () => {
    const state = server()
    await open()
    await form()
    state.read.push(() => problem(404))
    state.lessonReads.push(() => problem(404))
    saveImage().focus()

    await press(saveImage())

    expect(alertText()).toBe(courseGoneText)
    await waitForFocus(courseSelect())
    sent(state)

    await press(saveImage())

    expect(sent(state)).toEqual([])
    await press(button(en.imports.region.cancel))
    expect(queryButton(copy.save)).toBeNull()
  })

  test.each([
    { name: 'the selection', page: 1, target: surface },
    {
      name: 'the page area before the image has loaded',
      page: 2,
      target: () =>
        screen.getByRole('img').closest<HTMLElement>('[role="group"]')!,
    },
  ])(
    '[web-import/R13-S8] "Cancel" with no course left gives focus to $name',
    async ({ page, target }) => {
      const state = server()
      state.courses = [state.courses[0]]
      await open()
      await form()
      state.read.push(() => problem(404))
      state.lessonReads.push(() => problem(404))
      await press(saveImage())
      if (page > 1) await press(button(en.adminTeachers.pager.next))

      await press(button(en.imports.region.cancel))

      expect(queryButton(copy.asImage)).toBeNull()
      await waitForFocus(target)
    },
  )

  test('[web-import/R13-S8] "Try again" that finds the course gone focuses "Course"', async () => {
    const state = server()
    await open()
    await form()
    state.read.push(() => problem(404))
    state.lessonReads.push(
      () => problem(500),
      () => problem(404),
    )
    await press(saveImage())
    button(en.ui.tryAgain).focus()

    await press(button(en.ui.tryAgain))

    expect(alertText()).toBe(courseGoneText)
    await waitForFocus(courseSelect())
  })

  test('[web-import/R13-S8] "Check again" that finds the course gone focuses "Course"', async () => {
    const state = server()
    state.lessons = []
    await open()
    await marked()
    choose(courseSelect(), 'c1')
    await press(button(copy.asImage))
    state.lessonReads.push(() => problem(404))

    await press(button(en.imports.region.checkAgain))

    expect(alertText()).toBe(courseGoneText)
    await waitForFocus(courseSelect())
  })

  test('[web-import/R13-S8] a course gone under a draft leaves it to discard', async () => {
    const state = server()
    await open()
    await draft()
    state.read.push(() => problem(404))
    state.lessonReads.push(() => problem(404))
    save().focus()

    await press(save())

    expect(alertText()).toBe(courseGoneText)
    await waitForFocus(save())
    sent(state)
    await press(save())
    expect(sent(state)).toEqual([])
    await press(button(en.items.editor.discard))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('a list that answers after the page is left', () => {
  test.each(['save', 'choice'] as const)(
    '[web-import/R12-S14] no parts are read after the %s asked for the lessons',
    async (by) => {
      const state = server()
      const lessons = held()
      window.history.pushState({}, '', PATH)
      render(
        <StrictMode>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </StrictMode>,
      )
      fireEvent.load(await screen.findByRole('img'))
      if (by === 'save') {
        await draft()
        state.read.push(() => problem(404))
        state.lessonReads.push(() => lessons.promise)
        await press(save())
      } else {
        await marked()
        state.lessonReads.push(() => lessons.promise)
        choose(courseSelect(), 'c1')
        await press(button(copy.asImage))
        // With one lesson it is chosen by itself, and its parts are read.
        state.lessons = [L1]
      }
      const partReads = () =>
        fetchMock.mock.calls.filter(([url]) => /\/parts$/.test(String(url)))
          .length
      const before = partReads()

      // Browser "Back" leaves without a question.
      await act(async () => {
        window.history.pushState({}, '', '/teacher/imports')
        fireEvent.popState(window)
      })
      expect(window.location.pathname).not.toBe(PATH)
      await answer(lessons, json(state.lessons))

      expect(partReads()).toBe(before)
    },
  )
})

describe('the words and the life of a failure', () => {
  test('[web-import/R13-S9] the failures read in Russian and follow the language', async () => {
    await i18next.changeLanguage('ru')
    const state = server()
    state.crop.push(quota, () => problem(429, 'RATE_LIMITED'))
    window.history.pushState({}, '', PATH)
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>,
    )
    fireEvent.load(await screen.findByRole('img'))
    fireEvent.click(button(ru.imports.region.start))
    await settle()
    await settle()
    mark()
    await settle()
    choose(combo(ru.imports.region.course), 'c1')
    await press(button(ru.imports.region.image.asImage))
    choose(combo(ru.items.moveTo.lesson), 'l1')
    await settle()
    choose(combo(ru.items.moveTo.part), 'p1')
    await settle()

    await press(button(ru.imports.region.image.save))

    expect(alertText()).toBe(
      'Библиотека заполнена: лимит 500\u00a0МБ. Удалите элементы с ненужными файлами; место освободится позже, не сразу.',
    )
    await act(() => i18next.changeLanguage('en'))
    expect(alertText()).toBe(quotaText)
    await act(() => i18next.changeLanguage('ru'))

    await press(button(ru.imports.region.image.save))

    expect(alertText()).toBe(ru.imports.region.image.errors.busy)
    await act(() => i18next.changeLanguage('en'))
    expect(alertText()).toBe(copy.errors.busy)
  })

  test('[web-import/R13-S9] the quota under a draft follows the language', async () => {
    const state = server()
    state.crop.push(quota)
    await open()
    await draft()
    await press(save())

    await act(() => i18next.changeLanguage('ru'))

    expect(alertText()).toContain('лимит 500\u00a0МБ')
  })

  test.each([
    {
      way: '"Save image"',
      leave: async (state: Server) => {
        const read = held()
        state.read.push(() => read.promise)
        await press(saveImage())
      },
    },
    {
      way: 'a thumbnail',
      leave: () => press(button('Page 2')),
    },
    {
      way: '"Cancel"',
      leave: () => press(button(en.imports.region.cancel)),
      reopen: async () => press(button(copy.asImage)),
    },
    {
      way: '"Done"',
      leave: () => press(button(en.imports.region.done)),
      reopen: async () => {
        await marked()
        await press(button(copy.asImage))
      },
    },
  ])(
    '[web-import/R13-S10] the alert goes with $way',
    async ({ leave, reopen }) => {
      const state = server()
      state.crop.push(() => problem(500))
      await open()
      await form()
      await press(saveImage())
      expect(alertText()).toBe(copy.errors.generic)

      await leave(state)

      expect(alert()).toBeNull()
      if (reopen) {
        await reopen()
        expect(saveImage()).toBeTruthy()
        expect(alert()).toBeNull()
      }
    },
  )
})

// Clarification 39: what a save said is not lost with the mode.
describe('a save that ends after the import turned not ready', () => {
  test('[web-import/R11-S9] the image is still said to be saved', async () => {
    const state = server()
    const create = held()
    state.image.push(() => create.promise)
    await open()
    await form()
    await press(saveImage())
    state.importRead.push(importAs('processing'))
    await reloadImport()

    await answer(
      create,
      json({ id: 'img1', type: 'image', position: 1, payload: {} }, 201),
    )

    expect(screen.getByText(en.imports.viewer.processing)).toBeTruthy()
    expect(screen.getByText(copy.saved, { exact: false })).toBeTruthy()
    expect(
      screen.getByRole('link', { name: en.imports.region.open }),
    ).toBeTruthy()
  })
})

describe('a save that fails after the import is gone', () => {
  test.each([
    {
      name: 'an unknown create',
      queue: 'image' as const,
      response: () => problem(500),
      text: copy.closedMaybeSaved,
    },
    {
      name: 'a create 404',
      queue: 'image' as const,
      response: () => problem(404),
      text: copy.closedFailed,
    },
    {
      name: 'an items read 404',
      queue: 'read' as const,
      response: () => problem(404),
      text: copy.closedFailed,
    },
    {
      name: 'a refused rect',
      queue: 'crop' as const,
      response: () => refused('rect.width'),
      text: copy.closedFailed,
    },
    {
      name: 'a refused caption',
      queue: 'image' as const,
      response: () => refused('payload.caption', 'TOO_LONG'),
      text: copy.closedFailed,
    },
    {
      name: 'a full library with its limit',
      queue: 'crop' as const,
      response: quota,
      text: quotaText,
    },
    {
      name: 'a full library of unknown size',
      queue: 'crop' as const,
      response: () => problem(409, 'MEDIA_QUOTA_EXCEEDED'),
      text: en.media.upload.errorQuotaUnknown,
    },
    {
      name: 'an unreadable page',
      queue: 'crop' as const,
      response: () => problem(422, 'PAGE_UNREADABLE'),
      text: copy.errors.unreadable,
    },
  ])(
    '[web-import/R11-S9] $name is still said',
    async ({ queue, response, text }) => {
      const state = server()
      const request = held()
      state[queue].push(() => request.promise)
      await open()
      await form()
      await press(saveImage())
      state.importRead.push(() => problem(404))
      await reloadImport()

      await answer(request, response())

      expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
      expect(alertText()).toBe(text)
    },
  )

  test.each([
    { name: 'a 500', failure: () => problem(500) },
    { name: 'a network error', failure: lost },
  ])(
    '[web-import/R11-S9] $name on the look for an unanswered create may have saved it',
    async ({ failure }) => {
      const state = server()
      const read = held()
      state.image.push(lost)
      await open()
      await form()
      await press(saveImage())
      state.read.push(() => read.promise.then(failure))
      await press(saveImage())
      state.importRead.push(() => problem(404))
      await reloadImport()

      await answer(read, json([]))

      expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
      expect(alertText()).toBe(copy.closedMaybeSaved)
    },
  )

  test('[web-import/R11-S9] a caption left out is still said', async () => {
    const state = server()
    const read = held()
    state.image.push(lost)
    await open()
    await form('A caption')
    await press(saveImage())
    state.read.push(() => read.promise)
    await press(saveImage())
    state.importRead.push(() => problem(404))
    await reloadImport()

    await answer(
      read,
      json([
        {
          id: 'img1',
          type: 'image',
          position: 1,
          payload: { mediaId: media(1) },
        },
      ]),
    )

    expect(
      screen.getByText(copy.captionNotAdded.replace('{{part}}', 'Warm-up'), {
        exact: false,
      }),
    ).toBeTruthy()
    expect(
      screen.getByRole('link', { name: new RegExp(en.imports.region.open) }),
    ).toBeTruthy()
  })
})

describe('a draft saved after the import turned not ready', () => {
  test('[web-import/R11-S9] the exercise is still said to be saved', async () => {
    const state = server()
    const create = held()
    await open()
    await draft()
    fireEvent.click(checkbox())
    state.exercise.push(() => create.promise)
    await press(save())
    state.importRead.push(importAs('processing'))
    await reloadImport()

    await answer(
      create,
      json({ id: 'ex1', type: 'theory', position: 1, payload: theory }, 201),
    )

    expect(screen.getByText(en.imports.viewer.processing)).toBeTruthy()
    expect(
      screen.getByText(en.imports.region.saved, { exact: false }),
    ).toBeTruthy()
  })
})

// The helpers below wait for the answers themselves, so that they hold when bodies are late.
let parsing = 0

// The API client reads an answer as JSON and a problem as text.
function watchAnswers() {
  parsing = 0
  for (const method of ['json', 'text'] as const) {
    const read: (this: Response) => Promise<unknown> =
      Response.prototype[method]
    vi.spyOn(
      Response.prototype as unknown as Record<typeof method, typeof read>,
      method,
    ).mockImplementation(function (this: Response) {
      parsing += 1
      return read.call(this).finally(() => {
        parsing -= 1
      })
    })
  }
}

// Until every answer that has arrived is read and handled.
async function handled() {
  do {
    await new Promise((done) => setTimeout(done, 0))
  } while (parsing > 0)
}

const idle = () => act(handled)

async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element)
  })
  await idle()
}

async function deliver(resolve: () => void) {
  await act(async () => {
    resolve()
    await handled()
  })
}

async function openPage(path = PATH) {
  watchAnswers()
  await open(path)
  await idle()
}

async function selection() {
  await click(button(en.imports.region.start))
  mark()
  await idle()
}

// The open form with "Warm-up" chosen.
async function openForm(caption = '') {
  await selection()
  choose(courseSelect(), 'c1')
  await click(button(copy.asImage))
  choose(lessonSelect(), 'l1')
  await idle()
  choose(partSelect(), 'p1')
  await idle()
  if (caption) type(captionField(), caption)
}

// An open draft with the box checked and "Warm-up" chosen.
async function openDraft() {
  await selection()
  choose(combo(en.imports.region.type), 'theory')
  choose(courseSelect(), 'c1')
  await click(button(en.imports.region.get))
  choose(lessonSelect(), 'l1')
  await idle()
  choose(partSelect(), 'p1')
  await idle()
  fireEvent.click(checkbox())
}

// The image's own "Try again", which reads the import.
async function readImportOnScreen() {
  fireEvent.error(screen.getByRole('img'))
  await click(button(en.ui.tryAgain))
}

// Both answers land before the screen updates, in the order of the calls.
async function together(first: () => void, second: () => void) {
  await act(async () => {
    first()
    await handled()
    second()
    await handled()
  })
  await idle()
}

const heading = () => screen.getByRole('heading', { level: 1 })
const closedState = {
  gone: en.imports.viewer.notAvailable,
  processing: en.imports.viewer.processing,
}
type Closed = keyof typeof closedState
const closedAnswer = (to: Closed) =>
  to === 'gone' ? problem(404) : importAs('processing')()

// Holds the read of the import that the image's "Try again" sends.
async function holdImport(state: Server, to: Closed) {
  const read = held()
  state.importRead.push(() => read.promise.then(() => closedAnswer(to)))
  await readImportOnScreen()
  return () => read.resolve(json({}))
}

const inOrder = (
  order: string,
  saveAnswer: () => void,
  importAnswer: () => void,
) =>
  order === 'save'
    ? together(saveAnswer, importAnswer)
    : together(importAnswer, saveAnswer)

const orders = ['save', 'import'] as const

const lateFailures = [
  {
    name: 'a create 500',
    queue: 'image' as const,
    response: () => problem(500),
    text: copy.closedMaybeSaved,
  },
  {
    name: 'a create with no answer',
    queue: 'image' as const,
    response: lost,
    text: copy.closedMaybeSaved,
  },
  {
    name: 'a create 404',
    queue: 'image' as const,
    response: () => problem(404),
    text: copy.closedFailed,
  },
  {
    name: 'a long caption',
    queue: 'image' as const,
    response: () => refused('payload.caption', 'TOO_LONG'),
    text: copy.closedFailed,
  },
  {
    name: 'a full library',
    queue: 'crop' as const,
    response: quota,
    text: quotaText,
  },
  {
    name: 'an unreadable page',
    queue: 'crop' as const,
    response: () => problem(422, 'PAGE_UNREADABLE'),
    text: copy.errors.unreadable,
  },
  {
    name: 'a refused rect',
    queue: 'crop' as const,
    response: () => refused('rect.width'),
    text: copy.closedFailed,
  },
]

// A save held at `queue`, with the form open and "Save image" focused when pressed.
async function heldSave(
  state: Server,
  queue: 'image' | 'crop' | 'read',
  response: () => Answer,
) {
  const request = held()
  state[queue].push(() => request.promise.then(response))
  saveImage().focus()
  await click(saveImage())
  return () => request.resolve(json({}))
}

describe('a failure that lands with the answer of the import', () => {
  test.each(
    orders.flatMap((order) => [
      ...lateFailures.map((row) => ({ ...row, order, to: 'gone' as Closed })),
      ...lateFailures
        .filter(({ name }) => ['a create 500', 'a refused rect'].includes(name))
        .map((row) => ({ ...row, order, to: 'processing' as Closed })),
    ]),
  )(
    '[web-import/R13-S11] $name, the $order answer first, the import $to',
    async ({ queue, response, text, order, to }) => {
      const state = server()
      await openPage()
      await openForm('A caption')
      const saveAnswer = await heldSave(state, queue, response)
      const importAnswer = await holdImport(state, to)

      await inOrder(order, saveAnswer, importAnswer)

      expect(screen.getByText(closedState[to])).toBeTruthy()
      expect(queryButton(copy.save)).toBeNull()
      expect(queryButton(en.imports.region.done)).toBeNull()
      expect(alertText()).toBe(text)
      await waitForFocus(heading())
    },
  )
})

const stored = json.bind(null, [
  { id: 'img1', type: 'image', position: 1, payload: { mediaId: media(1) } },
])

const lateNotes = [
  {
    name: 'an image saved elsewhere',
    part: 'p2',
    caption: '',
    text: copy.already.replace('{{part}}', 'Warm-up'),
  },
  {
    name: 'a caption left out',
    part: 'p1',
    caption: 'A caption',
    text: copy.captionNotAdded.replace('{{part}}', 'Warm-up'),
  },
]

// The second save of an unanswered create, held at the read that finds the image.
async function heldNote(state: Server, part: string, caption: string) {
  state.image.push(lost)
  await openForm(caption)
  await click(saveImage())
  choose(partSelect(), part)
  await idle()
  sent(state)
  return heldSave(state, 'read', () => stored())
}

function expectNote(text: string) {
  expect(statusTexts().join()).toContain(`${text} ${en.imports.region.open}`)
  expect(
    screen
      .getByRole('link', { name: new RegExp(en.imports.region.open) })
      .getAttribute('href'),
  ).toContain('item=img1')
}

describe('a note that lands with the answer of the import', () => {
  test.each(
    orders.flatMap((order) => lateNotes.map((row) => ({ ...row, order }))),
  )(
    '[web-import/R13-S12] $name, the $order answer first',
    async ({ part, caption, text, order }) => {
      const state = server()
      await openPage()
      const saveAnswer = await heldNote(state, part, caption)
      const importAnswer = await holdImport(state, 'gone')

      await inOrder(order, saveAnswer, importAnswer)

      expect(screen.getByText(closedState.gone)).toBeTruthy()
      expectNote(text)
      expect(sent(state)).toEqual(['read p1'])
    },
  )
})

describe('an import that goes while a failure is explained', () => {
  test('[web-import/R13-S13] while the lists are read again', async () => {
    const state = server()
    const lists = held()
    state.image.push(() => problem(404))
    state.lessonReads.push(() => json(state.lessons))
    await openPage()
    await openForm()
    state.lessonReads.push(() => lists.promise)
    await click(saveImage())
    state.importRead.push(() => problem(404))
    await readImportOnScreen()

    await deliver(() => lists.resolve(json(state.lessons)))

    expect(screen.getByText(closedState.gone)).toBeTruthy()
    expect(alertText()).toBe(copy.closedFailed)
  })

  test('[web-import/R13-S14] a gone part of an unanswered create', async () => {
    const state = server()
    state.image.push(lost)
    await openPage()
    await openForm()
    await click(saveImage())
    const readAnswer = await heldSave(state, 'read', () => problem(404))
    state.importRead.push(() => problem(404))
    await readImportOnScreen()

    await deliver(readAnswer)

    expect(screen.getByText(closedState.gone)).toBeTruthy()
    expect(alertText()).toBe(copy.closedFailed)
  })
})

describe('a message already shown goes with the form', () => {
  const failedSave = async (
    state: Server,
    queue: 'image' | 'crop',
    response: () => Response,
  ) => {
    state[queue].push(response)
    await openForm('A caption')
    await click(saveImage())
  }

  test.each([
    {
      name: 'the alert',
      arrange: async (state: Server) => {
        await failedSave(state, 'crop', () => problem(500))
        expect(alertText()).toBe(copy.errors.generic)
      },
    },
    {
      name: 'the message at the caption',
      arrange: async (state: Server) => {
        await failedSave(state, 'image', () =>
          refused('payload.caption', 'TOO_LONG'),
        )
        expect(captionField().getAttribute('aria-invalid')).toBe('true')
      },
    },
    {
      name: 'the message by the image',
      arrange: async (state: Server) => {
        await failedSave(state, 'crop', () => refused('rect.width'))
        expect(screen.getByText(en.imports.region.tooSmall)).toBeTruthy()
      },
    },
    {
      name: 'the message by the lists',
      arrange: async (state: Server) => {
        await failedSave(state, 'image', () => problem(404))
        expect(alertText()).toBe(gone)
      },
    },
    ...lateNotes.map((row) => ({
      name: `the note of ${row.name}`,
      arrange: async (state: Server) => {
        const saveAnswer = await heldNote(state, row.part, row.caption)
        await deliver(saveAnswer)
        expect(statusTexts().join()).toContain(row.text)
      },
    })),
  ])('[web-import/R13-S15] $name', async ({ arrange }) => {
    const state = server()
    await openPage()
    await arrange(state)
    state.importRead.push(() => problem(404))

    await readImportOnScreen()

    expect(screen.getByText(closedState.gone)).toBeTruthy()
    expect(alert()).toBeNull()
    expect(statusTexts().join()).not.toContain('Warm-up')
    expect(screen.queryByText(en.imports.region.open)).toBeNull()
  })
})

describe('a save on a later page of the file', () => {
  const success = () =>
    json({ id: 'img1', type: 'image', position: 1, payload: {} }, 201)

  test.each([
    ...orders.map((order) => ({ order, to: 'gone' as Closed })),
    { order: 'save', to: 'processing' as Closed },
  ])(
    '[web-import/R13-S16] a failure, the $order answer first, the import $to',
    async ({ order, to }) => {
      const state = server()
      await openPage(`${PATH}?n=2`)
      await openForm()
      const saveAnswer = await heldSave(state, 'image', () => problem(500))
      const importAnswer = await holdImport(state, to)

      await inOrder(order, saveAnswer, importAnswer)

      expect(screen.getByText(closedState[to])).toBeTruthy()
      expect(alertText()).toBe(copy.closedMaybeSaved)
    },
  )

  test('[web-import/R13-S16] a failure after the import is read as gone', async () => {
    const state = server()
    await openPage(`${PATH}?n=2`)
    await openForm()
    const saveAnswer = await heldSave(state, 'image', () => problem(500))
    state.importRead.push(() => problem(404))
    await readImportOnScreen()

    await deliver(saveAnswer)

    expect(alertText()).toBe(copy.closedMaybeSaved)
  })

  test.each([
    ...orders.map((order) => ({
      name: `the ${order} answer first`,
      order,
      to: 'gone' as Closed,
    })),
    {
      name: 'the save answer first, the import processing',
      order: 'save',
      to: 'processing' as Closed,
    },
    {
      name: 'after the import is read as gone',
      order: 'after',
      to: 'gone' as Closed,
    },
  ])('[web-import/R13-S16] a note, $name', async ({ order, to }) => {
    const state = server()
    await openPage(`${PATH}?n=2`)
    const saveAnswer = await heldNote(state, 'p2', '')
    const importAnswer = await holdImport(state, to)

    if (order === 'after') {
      await deliver(importAnswer)
      await deliver(saveAnswer)
    } else {
      await inOrder(order, saveAnswer, importAnswer)
    }

    expect(screen.getByText(closedState[to])).toBeTruthy()
    expectNote(lateNotes[0].text)
  })

  test('[web-import/R13-S16] "Item saved." of a draft stays', async () => {
    const state = server()
    await openPage(`${PATH}?n=2`)
    await openDraft()
    fireEvent.click(checkbox())
    await click(save())
    expect(
      screen.getByText(en.imports.region.saved, { exact: false }),
    ).toBeTruthy()
    state.importRead.push(() => problem(404))

    await readImportOnScreen()

    expect(screen.getByText(closedState.gone)).toBeTruthy()
    expect(statusTexts().join()).toContain(en.imports.region.saved)
  })

  test.each([...orders, 'after'])(
    '[web-import/R13-S16] "Image saved." stays, the %s answer first',
    async (order) => {
      const state = server()
      await openPage(`${PATH}?n=2`)
      await openForm()
      const saveAnswer = await heldSave(state, 'image', success)
      const importAnswer = await holdImport(state, 'gone')

      if (order === 'after') {
        await deliver(importAnswer)
        await deliver(saveAnswer)
      } else {
        await inOrder(order, saveAnswer, importAnswer)
      }

      expect(screen.getByText(closedState.gone)).toBeTruthy()
      expectNote(copy.saved)
    },
  )
})
