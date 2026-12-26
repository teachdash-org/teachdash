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
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../App'
import '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'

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

function problem(status: number, code = 'X', errors?: unknown[]) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function held() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const lost = () => Promise.reject(new TypeError('Failed to fetch'))
const full = () => problem(409, 'ITEM_LIMIT_REACHED')

type Answer = Response | Promise<Response>
type Stored = {
  id: string
  type: string
  position: number
  payload: unknown
}

const filler = (count: number): Stored[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `f${index}`,
    type: 'theory',
    position: index + 1,
    payload: theory,
  }))

// A server that keeps what is created. Each queue answers the next request of its kind;
// `add` stores the item and answers 201.
function server() {
  const state = {
    lessons: {
      c1: [L1, L2],
      c2: [entry('l9', 'Lektion eins')],
    } as Record<string, ReturnType<typeof entry>[]>,
    parts: {
      l1: [entry('p2', 'Practice'), entry('p1', 'Warm-up')],
      l2: [entry('p3', 'Homework')],
      l9: [entry('p9', 'Start')],
    } as Record<string, ReturnType<typeof entry>[]>,
    items: {} as Record<string, Stored[]>,
    draftType: 'theory',
    payload: theory as unknown,
    answerSource: null as string | null,
    crop: [] as (() => Answer)[],
    read: [] as (() => Answer)[],
    image: [] as ((add: () => Response) => Answer)[],
    exercise: [] as ((add: () => Response) => Answer)[],
    lessonReads: [] as (() => Answer)[],
    log: [] as string[],
    bodies: [] as Record<string, unknown>[],
  }
  let crops = 0
  let created = 0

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
      const items = [
        course('c1', 'English B1', 'en'),
        course('c2', 'German A2', 'de'),
      ]
      return Promise.resolve(json({ items, total: 2 }))
    }
    if (path.endsWith('/extract')) {
      return Promise.resolve(
        json({
          type: state.draftType,
          payload: state.payload,
          answerSource: state.answerSource,
        }),
      )
    }
    if (path.endsWith('/crop')) {
      const page = /pages\/(\d+)\/crop/.exec(path)![1]
      state.log.push(`crop ${page}`)
      state.bodies.push(JSON.parse(String(init!.body)))
      return Promise.resolve(
        state.crop.shift()?.() ?? json({ id: media(++crops) }, 201),
      )
    }
    const parts = /\/parts\/([^/]+)\/items$/.exec(path)
    if (parts) {
      const partId = parts[1]
      const stored = (state.items[partId] ??= [])
      if (!post) {
        state.log.push(`read ${partId}`)
        return Promise.resolve(state.read.shift()?.() ?? json(stored))
      }
      const body = JSON.parse(String(init!.body))
      const isImage = body.type === 'image'
      state.log.push(`${isImage ? 'image' : 'exercise'} ${partId}`)
      state.bodies.push(body)
      const add = () => {
        const item = {
          id: `${isImage ? 'img' : 'ex'}${++created}`,
          type: body.type,
          position: stored.length + 1,
          payload: body.payload,
        }
        stored.push(item)
        return json(item, 201)
      }
      const queue = isImage ? state.image : state.exercise
      return Promise.resolve(queue.shift()?.(add) ?? add())
    }
    const partList = /^teacher\/courses\/[^/]+\/lessons\/([^/]+)\/parts$/.exec(
      path,
    )
    if (partList) return Promise.resolve(json(state.parts[partList[1]]))
    const lessonList = /^teacher\/courses\/([^/]+)\/lessons$/.exec(path)
    if (lessonList) {
      return Promise.resolve(
        state.lessonReads.shift()?.() ?? json(state.lessons[lessonList[1]]),
      )
    }
    if (path === 'teacher/imports/i1') return Promise.resolve(json(detail))
    return Promise.resolve(problem(404))
  })

  return state
}

type Server = ReturnType<typeof server>

// The requests since the last call.
const sent = (state: Server) => state.log.splice(0)
const creationsOf = (state: Server, type: string) =>
  state.bodies.filter((body) => body.type === type)
const mediaIdOf = (body: Record<string, unknown>) =>
  (body.payload as { mediaId: string }).mediaId
const imageIds = (state: Server) => creationsOf(state, 'image').map(mediaIdOf)

const surface = () => screen.getByRole('application')
const button = (name: string | RegExp) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const save = () => button(en.items.editor.save)
const saveImage = () => button(en.imports.region.image.save)
const asImage = () => button(en.imports.region.image.asImage)
const combo = (name: string) =>
  screen.getByRole<HTMLSelectElement>('combobox', { name })
const courseSelect = () => combo(en.imports.region.course)
const lessonSelect = () => combo(en.items.moveTo.lesson)
const partSelect = () => combo(en.items.moveTo.part)
const checkbox = () =>
  screen.getByRole<HTMLInputElement>('checkbox', {
    name: en.imports.region.image.also,
  })
const queryCheckbox = () =>
  screen.queryByRole('checkbox', { name: en.imports.region.image.also })
const captionField = () =>
  screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.image.caption,
  })
const title = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: en.items.editor.titleLabel,
  })
const choose = (select: HTMLSelectElement, value: string) =>
  fireEvent.change(select, { target: { value } })
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const dialog = () => screen.queryByRole('dialog')
const footer = () => screen.queryByRole('alert')?.textContent ?? ''
const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

const inPart = (text: string, part = 'Warm-up') =>
  text.replace('{{part}}', part)
const already = inPart(en.imports.region.image.already)
const limit = inPart(en.items.moveTo.limit)
// The draft's status line: the same words are announced by a status region.
const statusLine = () =>
  screen
    .queryAllByText(already)
    .find((element) => !element.closest('[role="status"]'))
const announced = (text: string) =>
  statusTexts().filter((status) => status === text)
const savedLink = () =>
  screen
    .queryAllByRole('link', { name: en.imports.region.open })
    .map((link) => link.getAttribute('href'))

async function press(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element)
  })
  await settle()
  await settle()
}

async function choosePlace(lessonId: string | undefined, partId: string) {
  if (lessonId) {
    choose(lessonSelect(), lessonId)
    await settle()
  }
  choose(partSelect(), partId)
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

function mark(left = 100, top = 200, right = 500, bottom = 600) {
  vi.spyOn(surface(), 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 1000,
    height: 2000,
  } as DOMRect)
  fireEvent.click(surface(), { clientX: left, clientY: top })
  fireEvent.click(surface(), { clientX: right, clientY: bottom })
}

async function startMode() {
  fireEvent.click(button(en.imports.region.start))
  await settle()
  await settle()
}

async function getDraft(courseId = 'c1', draftType = 'theory') {
  choose(combo(en.imports.region.type), draftType)
  choose(courseSelect(), courseId)
  await press(button(en.imports.region.get))
}

// An open draft of the marked region with "Warm-up" chosen.
async function draft({
  checked = true,
  draftType = 'theory',
  chooseWarmUp = true,
} = {}) {
  await startMode()
  mark()
  await getDraft('c1', draftType)
  if (chooseWarmUp) await choosePlace('l1', 'p1')
  if (checked) fireEvent.click(checkbox())
}

// The open form of "Save as image" with "Warm-up" chosen.
async function form(caption = '') {
  await press(asImage())
  choose(courseSelect(), 'c1')
  await settle()
  await settle()
  await choosePlace('l1', 'p1')
  if (caption) type(captionField(), caption)
}

async function markedForm(caption = '') {
  await startMode()
  mark()
  await form(caption)
}

async function discard() {
  await press(button(en.items.editor.discard))
  await press(button(en.items.discard.confirm))
}

// A draft whose image is saved in "Warm-up" and whose exercise is refused.
async function imageOnly(state: Server) {
  state.exercise.push(full)
  await draft()
  await press(save())
  sent(state)
}

const after = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('saving the image with its exercise', () => {
  test.each([
    ['en', en],
    ['ru', ru],
  ])(
    '[web-import/R12-S1] the checkbox is unchecked and changes nothing (%s)',
    async (language, words) => {
      const state = server()
      state.answerSource = 'suggested'
      await open()
      await startMode()
      mark()
      await act(() => i18next.changeLanguage(language))
      choose(combo(words.imports.region.type), 'theory')
      choose(combo(words.imports.region.course), 'c1')
      await press(button(words.imports.region.get))
      choose(combo(words.items.moveTo.lesson), 'l1')
      await settle()

      const box = screen.getByRole<HTMLInputElement>('checkbox', {
        name: words.imports.region.image.also,
      })
      expect(box.checked).toBe(false)
      expect(after(combo(words.items.moveTo.part), box)).toBe(true)
      expect(after(box, screen.getByText(words.imports.region.suggested))).toBe(
        true,
      )
      expect(queryButton(words.imports.region.image.asImage)).toBeNull()

      await press(button(words.items.editor.save))
      expect(sent(state)).toEqual(['exercise p1'])
    },
  )

  test('[web-import/R12-S1] the next draft opens unchecked again', async () => {
    const state = server()
    await open()
    await draft()
    await press(save())
    mark()
    await getDraft()

    expect(checkbox().checked).toBe(false)
    expect(sent(state)).toEqual([
      'read p1',
      'crop 1',
      'image p1',
      'exercise p1',
    ])
  })

  test('[web-import/R12-S2] one Save makes the image and then the exercise', async () => {
    const state = server()
    const read = held()
    const crop = held()
    const image = held()
    const exercise = held()
    let addImage!: () => Response
    let addExercise!: () => Response
    state.read.push(() => read.promise)
    state.crop.push(() => crop.promise)
    state.image.push((add) => ((addImage = add), image.promise))
    state.exercise.push((add) => ((addExercise = add), exercise.promise))
    await open()
    await draft()

    const busy = () => {
      expect(
        button(en.items.editor.saving).disabled ||
          button(en.items.editor.saving).getAttribute('aria-disabled') ===
            'true',
      ).toBe(true)
      expect(checkbox().disabled).toBe(true)
      expect(button(en.items.editor.discard).disabled).toBe(true)
      expect(lessonSelect().disabled).toBe(true)
      expect(partSelect().disabled).toBe(true)
      expect(title().closest('[inert]')).not.toBeNull()
    }

    const pressed = save()
    await act(async () => {
      fireEvent.click(pressed)
      fireEvent.click(pressed)
    })
    await settle()
    expect(state.log).toEqual(['read p1'])
    busy()
    await act(async () => read.resolve(json([])))
    await settle()
    expect(state.log).toEqual(['read p1', 'crop 1'])
    busy()
    await act(async () => crop.resolve(json({ id: media(1) }, 201)))
    await settle()
    expect(state.log).toEqual(['read p1', 'crop 1', 'image p1'])
    busy()
    await act(async () => image.resolve(addImage()))
    await settle()
    busy()
    await act(async () => exercise.resolve(addExercise()))
    await settle()

    expect(sent(state)).toEqual([
      'read p1',
      'crop 1',
      'image p1',
      'exercise p1',
    ])
    expect(state.bodies[0]).toEqual({
      rect: { x: 0.1, y: 0.1, width: 0.4, height: 0.2 },
    })
    expect(state.bodies[1]).toEqual({
      type: 'image',
      payload: { mediaId: media(1) },
    })
    expect(statusTexts().join()).toContain(en.imports.region.image.bothSaved)
    expect(savedLink()).toEqual(['/teacher/courses/c1/lessons/l1?item=ex2'])
    expect(document.querySelector('svg rect')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    await waitForFocus(surface)
  })

  test('[web-import/R12-S3] with 48 items both are saved', async () => {
    const state = server()
    state.items.p1 = filler(48)
    await open()
    await draft()
    await press(save())

    expect(sent(state)).toEqual([
      'read p1',
      'crop 1',
      'image p1',
      'exercise p1',
    ])
  })

  test('[web-import/R12-S3] one free place is not enough for both', async () => {
    const state = server()
    state.items.p1 = filler(49)
    await open()
    await draft()
    await press(save())

    expect(footer()).toContain(inPart(en.imports.region.image.needsTwo))
    expect(sent(state)).toEqual(['read p1'])
    await waitForFocus(save)

    fireEvent.click(checkbox())
    await press(save())
    expect(sent(state)).toEqual(['exercise p1'])
  })

  test('[web-import/R12-S3] a full part takes neither', async () => {
    const state = server()
    state.items.p1 = filler(50)
    await open()
    await draft()
    await press(save())

    expect(footer()).toContain(limit)
    expect(sent(state)).toEqual(['read p1'])
  })

  test.each([
    [50, ['read p1']],
    [49, ['read p1', 'crop 1', 'image p1']],
  ])(
    '[web-import/R12-S3] the form with a part of %i items',
    async (count, requests) => {
      const state = server()
      state.items.p1 = filler(count)
      await open()
      await markedForm()
      await press(saveImage())

      expect(sent(state)).toEqual(requests)
      if (count === 50) expect(footer()).toBe(limit)
      else {
        expect(statusTexts().join()).toContain(en.imports.region.image.saved)
      }
    },
  )

  test.each([
    [
      'a field error',
      () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'title', code: 'TOO_LONG' },
        ]),
    ],
    ['a full part', full],
  ])(
    '[web-import/R12-S4] the image is saved and the exercise gets %s',
    async (name, refusal) => {
      const state = server()
      state.exercise.push(refusal)
      await open()
      await draft()
      await press(save())

      expect(queryCheckbox()).toBeNull()
      expect(statusLine()).toBeTruthy()
      expect(announced(already)).toHaveLength(1)
      const link = within(statusLine()!).getByRole('link')
      expect(link.getAttribute('href')).toBe(
        '/teacher/courses/c1/lessons/l1?item=img1',
      )
      expect(link.getAttribute('target')).toBe('_blank')
      if (name === 'a full part') {
        expect(footer()).toContain(en.errors.ITEM_LIMIT_REACHED)
      } else {
        expect(title().getAttribute('aria-invalid')).toBe('true')
      }
      sent(state)

      type(title(), 'Rivers')
      await choosePlace(undefined, 'p2')
      await press(save())

      expect(sent(state)).toEqual(['read p2', 'exercise p2'])
      expect(statusTexts().join()).toContain(
        `${already} ${en.imports.region.saved}`,
      )
      expect(savedLink()).toEqual(['/teacher/courses/c1/lessons/l1?item=ex2'])
    },
  )

  test('[web-import/R12-S5] the exercise create has no answer', async () => {
    const state = server()
    state.exercise.push(lost)
    await open()
    await draft()
    await press(save())

    expect(footer()).toContain(en.imports.region.maybeSaved)
    expect(
      screen.getByRole('link', {
        name: new RegExp(en.imports.region.openLesson),
      }),
    ).toBeTruthy()
    expect(statusLine()).toBeTruthy()
    sent(state)
    await settle()
    expect(sent(state)).toEqual([])

    await press(save())
    expect(sent(state)).toEqual(['read p1', 'exercise p1'])
  })

  test.each(['form', 'draft'])(
    '[web-import/R12-S6] a refused image create keeps the cropped file (%s)',
    async (flow) => {
      const state = server()
      state.image.push(full)
      await open()
      if (flow === 'form') await markedForm()
      else await draft()
      const saveButton = flow === 'form' ? saveImage : save
      await press(saveButton())

      expect(footer()).toContain(limit)
      expect(sent(state)).toEqual(['read p1', 'crop 1', 'image p1'])

      await choosePlace('l2', 'p3')
      await press(saveButton())

      expect(sent(state)).toEqual([
        'read p3',
        'image p3',
        ...(flow === 'form' ? [] : ['exercise p3']),
      ])
      expect(imageIds(state)).toEqual([media(1), media(1)])
    },
  )

  const unanswered: [string, () => Answer][] = [
    ['a network error', lost],
    ['a 500', () => problem(500)],
    ['a 201 that is no item', () => json({}, 201)],
  ]
  const runs = unanswered.flatMap(([name, answer]) =>
    ['form', 'draft'].flatMap((flow) =>
      ['p1', 'p2'].map((partId) => [name, flow, partId, answer] as const),
    ),
  )

  test.each(runs)(
    '[web-import/R12-S7] the image was saved despite %s (%s, then %s)',
    async (_name, flow, partId, answer) => {
      const state = server()
      state.image.push((add) => (add(), answer()))
      await open()
      if (flow === 'form') await markedForm('Page 14')
      else await draft()
      const saveButton = flow === 'form' ? saveImage : save
      await press(saveButton())

      expect(footer()).toContain(en.imports.region.image.maybeSaved)
      expect(sent(state)).toEqual(['read p1', 'crop 1', 'image p1'])

      if (partId === 'p2') await choosePlace(undefined, 'p2')
      await press(saveButton())

      if (flow === 'form' && partId === 'p1') {
        expect(sent(state)).toEqual(['read p1'])
        expect(statusTexts().join()).toContain(en.imports.region.image.saved)
        expect(document.querySelector('svg rect')).toBeNull()
      } else if (flow === 'form') {
        expect(sent(state)).toEqual(['read p1'])
        expect(statusTexts().join()).toContain(already)
        expect(captionField().value).toBe('Page 14')
        expect(document.querySelector('svg rect')).not.toBeNull()

        await press(saveImage())
        expect(sent(state)).toEqual(['read p2', 'image p2'])
        expect(imageIds(state)).toEqual([media(1), media(1)])
      } else if (partId === 'p1') {
        expect(sent(state)).toEqual(['read p1', 'exercise p1'])
        expect(statusTexts().join()).toContain(
          en.imports.region.image.bothSaved,
        )
      } else {
        expect(sent(state)).toEqual(['read p1', 'read p2', 'exercise p2'])
        expect(statusTexts().join()).toContain(
          `${already} ${en.imports.region.saved}`,
        )
      }
    },
  )

  test.each([
    ['form', 'p1'],
    ['form', 'p2'],
    ['draft', 'p1'],
    ['draft', 'p2'],
  ])(
    '[web-import/R12-S8] an unanswered create that saved nothing (%s, then %s)',
    async (flow, partId) => {
      const state = server()
      state.image.push(lost)
      await open()
      if (flow === 'form') await markedForm()
      else await draft()
      const saveButton = flow === 'form' ? saveImage : save
      await press(saveButton())
      sent(state)

      if (partId === 'p2') {
        await choosePlace(undefined, 'p2')
        state.read.push(() => problem(404))
      }
      await press(saveButton())

      expect(sent(state)).toEqual([
        'read p1',
        ...(partId === 'p2' ? ['read p2'] : []),
        `image ${partId}`,
        ...(flow === 'form' ? [] : [`exercise ${partId}`]),
      ])
      expect(imageIds(state)).toEqual([media(1), media(1)])
    },
  )

  test.each(['form', 'draft'])(
    '[web-import/R12-S9] a crop with no answer is sent again only when asked (%s)',
    async (flow) => {
      const state = server()
      state.crop.push(lost)
      await open()
      if (flow === 'form') await markedForm()
      else await draft()
      const saveButton = flow === 'form' ? saveImage : save
      await press(saveButton())

      expect(footer()).toContain(en.imports.region.errors.network)
      expect(sent(state)).toEqual(['read p1', 'crop 1'])
      await settle()
      expect(sent(state)).toEqual([])

      await press(saveButton())
      expect(sent(state)).toEqual([
        'read p1',
        'crop 1',
        'image p1',
        ...(flow === 'form' ? [] : ['exercise p1']),
      ])
      expect(creationsOf(state, 'image')).toHaveLength(1)
    },
  )

  test('[web-import/R12-S10] a draft reuses the file the form cropped', async () => {
    const state = server()
    state.image.push(() => problem(409))
    await open()
    await markedForm()
    await press(saveImage())
    await press(button(en.imports.region.cancel))
    sent(state)
    await getDraft()
    await choosePlace('l1', 'p1')
    fireEvent.click(checkbox())
    await press(save())

    expect(sent(state)).toEqual(['read p1', 'image p1', 'exercise p1'])
    expect(imageIds(state)).toEqual([media(1), media(1)])
  })

  test('[web-import/R12-S10] the form reuses the file a draft cropped', async () => {
    const state = server()
    state.image.push(() => problem(409))
    await open()
    await draft()
    await press(save())
    await discard()
    sent(state)
    await form()
    await press(saveImage())

    expect(sent(state)).toEqual(['read p1', 'image p1'])
    expect(imageIds(state)).toEqual([media(1), media(1)])
  })

  test.each([
    ['refused', () => problem(409), 'region'],
    ['unanswered', lost, 'region'],
    ['refused', () => problem(409), 'page'],
    ['unanswered', lost, 'page'],
  ] as const)(
    '[web-import/R12-S11] after a %s create a changed %s is cropped anew',
    async (_name, answer, change) => {
      const state = server()
      state.image.push(answer)
      await open()
      await markedForm()
      await press(saveImage())
      sent(state)

      if (change === 'page') {
        await press(button('Page 2'))
        fireEvent.load(screen.getByRole('img', { name: 'Page 2 of 3' }))
        mark()
      } else {
        fireEvent.keyDown(surface(), { key: 'ArrowRight' })
      }
      await settle()
      await choosePlace(undefined, 'p2')
      await press(saveImage())

      const page = change === 'page' ? 2 : 1
      expect(sent(state)).toEqual(['read p2', `crop ${page}`, 'image p2'])
      const rect = (state.bodies.at(-2) as { rect: { x: number } }).rect
      if (change === 'region') expect(rect.x).toBeGreaterThan(0.1)
      expect(imageIds(state)).toEqual([media(1), media(2)])
    },
  )

  test('[web-import/R12-S12] a later draft shows that the image is saved', async () => {
    const state = server()
    await open()
    await imageOnly(state)

    await press(button(en.items.editor.discard))
    expect(dialog()!.textContent).toContain(
      en.imports.region.image.discardAfter,
    )
    await press(button(en.items.discard.confirm))
    await getDraft()
    await choosePlace('l1', 'p1')

    expect(queryCheckbox()).toBeNull()
    expect(statusLine()).toBeTruthy()
    expect(announced(`${en.imports.region.ready} ${already}`)).toHaveLength(1)
    await press(save())
    expect(sent(state)).toEqual(['read p1', 'exercise p1'])
  })

  test.each([
    ['the part that holds it', 'p1', false, ['read p1']],
    ['another part', 'p2', false, ['read p2', 'image p2']],
    ['the part it was deleted from', 'p1', true, ['read p1', 'image p1']],
  ])(
    '[web-import/R12-S12] the form saves a saved image into %s',
    async (_name, partId, deleted, requests) => {
      const state = server()
      await open()
      await imageOnly(state)
      await discard()
      if (deleted) state.items.p1 = []
      await form()
      await choosePlace(undefined, partId)
      await press(saveImage())

      expect(sent(state)).toEqual(requests)
      expect(new Set(imageIds(state))).toEqual(new Set([media(1)]))
      expect(document.querySelector('svg rect')).toBeNull()
      expect(statusTexts().join()).toContain(
        requests.length === 1 ? already : en.imports.region.image.saved,
      )
      await waitForFocus(surface)
    },
  )

  test('[web-import/R12-S12] an image deleted since is not said to be saved', async () => {
    const state = server()
    await open()
    await imageOnly(state)
    state.items.p1 = []

    await press(save())

    expect(sent(state)).toEqual(['read p1', 'exercise p1'])
    expect(statusTexts().join()).toContain(en.imports.region.saved)
    expect(statusTexts().join()).not.toContain(
      en.imports.region.image.bothSaved,
    )
  })

  test.each([49, 50])(
    '[web-import/R12-S13] with the image saved, a part of %i items',
    async (count) => {
      const state = server()
      await open()
      await imageOnly(state)
      state.items.p1 = [...state.items.p1, ...filler(count - 1)]
      await press(save())

      if (count === 49) {
        expect(sent(state)).toEqual(['read p1', 'exercise p1'])
      } else {
        expect(sent(state)).toEqual(['read p1'])
        expect(footer()).toContain(limit)
      }
    },
  )

  const stops = ['form', 'draft'].flatMap((flow) =>
    (['read', 'crop', 'image'] as const).map((at) => [flow, at] as const),
  )

  test.each(stops)(
    '[web-import/R12-S14] leaving the %s held at the %s request stops the chain',
    async (flow, at) => {
      setWide(true)
      const state = server()
      const answer = held()
      let add!: () => Response
      if (at === 'image') {
        state.image.push((store) => ((add = store), answer.promise))
      } else {
        state[at].push(() => answer.promise)
      }
      await open()
      if (flow === 'form') await markedForm()
      else await draft()
      await press(flow === 'form' ? saveImage() : save())
      const before = [...state.log]

      await press(screen.getByRole('link', { name: en.imports.backToList }))
      await press(button(en.items.discard.confirm))
      await waitFor(() => expect(window.location.pathname).not.toBe(PATH))
      await act(async () =>
        answer.resolve(
          at === 'read'
            ? json([])
            : at === 'crop'
              ? json({ id: media(1) }, 201)
              : add(),
        ),
      )
      await settle()
      await settle()

      expect(state.log).toEqual(before)
      expect(screen.queryByText(en.imports.region.image.saved)).toBeNull()
      expect(
        screen.queryByText(en.imports.region.image.errors.generic),
      ).toBeNull()
    },
  )

  async function leavingAsks(body: string) {
    await press(screen.getByRole('link', { name: en.imports.backToList }))
    expect(within(dialog()!).getByText(body)).toBeTruthy()
  }

  test('[web-import/R12-S15] an unsaved draft asks as before', async () => {
    setWide(true)
    server()
    await open()
    await draft()

    await leavingAsks(en.imports.region.discardBody)
  })

  test('[web-import/R12-S15] a save of both says so', async () => {
    setWide(true)
    const state = server()
    state.crop.push(() => held().promise)
    await open()
    await draft()
    await press(save())

    await leavingAsks(en.imports.region.image.savingBothBody)
  })

  test('[web-import/R12-S15] a save of the exercise after the image is one item', async () => {
    setWide(true)
    const state = server()
    await open()
    await imageOnly(state)
    state.exercise.push(() => held().promise)
    await press(save())

    expect(statusLine()).toBeTruthy()
    await leavingAsks(en.imports.region.leaveSavingBody)
  })

  test('[web-import/R12-S16] the editor refuses before anything is sent', async () => {
    const state = server()
    state.draftType = 'gap-fill'
    state.payload = { segments: [{ type: 'text', text: 'A house.' }] }
    await open()
    await draft({ draftType: 'gap-fill' })
    const markup = () =>
      within(screen.getByRole('region', { name: en.items.editor.label }))
        .getAllByRole<HTMLTextAreaElement>('textbox')
        .find((field) => field !== (title() as HTMLElement))!
    type(markup(), 'A [house.')
    await press(save())

    expect(markup().getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(markup())
    expect(sent(state)).toEqual([])
  })

  test('[web-import/R12-S16] a missing part comes before anything is sent', async () => {
    const state = server()
    await open()
    await draft({ chooseWarmUp: false })
    await press(save())

    expect(screen.getByText(en.items.moveTo.lessonRequired)).toBeTruthy()
    expect(document.activeElement).toBe(lessonSelect())
    expect(sent(state)).toEqual([])
  })

  const unreadable: [string, () => Answer, string][] = [
    ['a network error', lost, en.imports.region.errors.network],
    ['a 500', () => problem(500), en.imports.region.image.errors.generic],
  ]

  test.each(
    ['form', 'draft'].flatMap((flow) =>
      unreadable.map(([name, answer, text]) => [flow, name, answer, text]),
    ) as [string, string, () => Answer, string][],
  )(
    '[web-import/R12-S17] the %s cannot read the first part for %s',
    async (flow, _name, answer, text) => {
      const state = server()
      state.image.push(lost)
      await open()
      if (flow === 'form') await markedForm()
      else await draft()
      const saveButton = flow === 'form' ? saveImage : save
      await press(saveButton())
      await choosePlace(undefined, 'p2')
      sent(state)
      state.read.push(answer)
      await press(saveButton())

      expect(sent(state)).toEqual(['read p1'])
      expect(footer()).toContain(text)

      await press(saveButton())
      expect(sent(state)).toEqual([
        'read p1',
        'read p2',
        'image p2',
        ...(flow === 'form' ? [] : ['exercise p2']),
      ])
    },
  )

  test.each(['form', 'draft'])(
    '[web-import/R12-S18] the unanswered create took the last place (%s)',
    async (flow) => {
      const state = server()
      state.items.p1 = filler(flow === 'form' ? 49 : 48)
      state.image.push((add) => (add(), lost()))
      await open()
      if (flow === 'form') await markedForm()
      else await draft()
      const saveButton = flow === 'form' ? saveImage : save
      await press(saveButton())
      // Another tab took the place left for the exercise.
      state.items.p1 = [
        ...state.items.p1,
        ...filler(50 - state.items.p1.length),
      ]
      sent(state)
      await press(saveButton())

      expect(sent(state)).toEqual(['read p1'])
      if (flow === 'form') {
        expect(statusTexts().join()).toContain(en.imports.region.image.saved)
        return
      }
      expect(statusLine()).toBeTruthy()
      expect(footer()).toContain(limit)
      await choosePlace(undefined, 'p2')
      await press(save())
      expect(sent(state)).toEqual(['read p2', 'exercise p2'])
    },
  )

  // The image is in "Warm-up": saved by a draft, or by a create that had no answer.
  async function stored(run: 'draft' | 'unanswered') {
    const state = server()
    await open()
    if (run === 'draft') {
      await imageOnly(state)
      await discard()
      await form()
    } else {
      state.image.push((add) => (add(), lost()))
      await markedForm('A')
      await press(saveImage())
      sent(state)
    }
    return state
  }

  test.each(['draft', 'unanswered'] as const)(
    '[web-import/R12-S19] another caption is not added (%s)',
    async (run) => {
      setWide(true)
      const state = await stored(run)
      type(captionField(), 'B')
      await press(saveImage())

      expect(sent(state)).toEqual(['read p1'])
      const note = inPart(en.imports.region.image.captionNotAdded)
      expect(statusTexts().join()).toContain(note)
      expect(captionField().value).toBe('B')
      expect(document.querySelector('svg rect')).not.toBeNull()
      await waitForFocus(saveImage)
      expect(
        screen
          .getByRole('link', { name: /Open the item/ })
          .getAttribute('target'),
      ).toBe('_blank')
      await act(() => i18next.changeLanguage('ru'))
      expect(statusTexts().join()).toContain(
        inPart(ru.imports.region.image.captionNotAdded),
      )
      await press(screen.getByRole('link', { name: ru.imports.backToList }))
      expect(dialog()!.textContent).toContain(
        ru.imports.region.image.discardCaptionBody,
      )
      await act(() => i18next.changeLanguage('en'))
    },
  )

  test.each([
    ['draft', '', already],
    ['unanswered', 'A', en.imports.region.image.saved],
    ['unanswered', '  ', en.imports.region.image.saved],
  ] as const)(
    '[web-import/R12-S19] after a %s save the caption "%s" ends as a save',
    async (run, caption, message) => {
      const state = await stored(run)
      type(captionField(), caption)
      await press(saveImage())

      expect(sent(state)).toEqual(['read p1'])
      expect(statusTexts().join()).toContain(message)
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(document.querySelector('svg rect')).toBeNull()
    },
  )

  test.each([
    ['a changed region', () => fireEvent.keyDown(surface(), { key: 'Escape' })],
    ['a thumbnail', () => fireEvent.click(button('Page 2'))],
    ['"Cancel"', () => fireEvent.click(button(en.imports.region.cancel))],
    ['"Done"', () => fireEvent.click(button(en.imports.region.done))],
    ['the next "Save image"', () => fireEvent.click(saveImage())],
  ])('[web-import/R12-S19] the message goes with %s', async (name, way) => {
    const state = await stored('draft')
    type(captionField(), 'B')
    await press(saveImage())
    const note = inPart(en.imports.region.image.captionNotAdded)
    expect(statusTexts().join()).toContain(note)
    state.read.push(() => held().promise)

    await act(async () => void way())
    await settle()

    expect(statusTexts().join(), name).not.toContain(note)
    // A form opened again says nothing either.
    if (name === '"Done"') {
      await startMode()
      mark()
    }
    if (name === '"Cancel"' || name === '"Done"') {
      await press(asImage())
      expect(captionField()).toBeTruthy()
      expect(statusTexts().join(), name).not.toContain(note)
    }
  })

  test.each([
    ['en', en],
    ['ru', ru],
  ])(
    '[web-import/R12-S20] printed answers are pointed out (%s)',
    async (language, words) => {
      const state = server()
      state.answerSource = 'page'
      await open()
      await draft({ checked: false })
      await act(() => i18next.changeLanguage(language))

      const box = screen.getByRole<HTMLInputElement>('checkbox', {
        name: words.imports.region.image.also,
      })
      expect(box.checked).toBe(false)
      const hint = document.getElementById(
        box.getAttribute('aria-describedby') ?? '',
      )
      expect(hint?.textContent).toBe(words.imports.region.image.answersPrinted)
      fireEvent.click(box)
      await press(button(words.items.editor.save))
      expect(sent(state)).toEqual([
        'read p1',
        'crop 1',
        'image p1',
        'exercise p1',
      ])

      mark()
      await press(button(words.imports.region.image.asImage))
      expect(
        screen.queryByText(words.imports.region.image.answersPrinted),
      ).toBeNull()
    },
  )

  test.each(['suggested', null])(
    '[web-import/R12-S20] no hint with the answer source %s',
    async (source) => {
      const state = server()
      state.answerSource = source
      await open()
      await draft({ checked: false })

      expect(checkbox().getAttribute('aria-describedby')).toBeNull()
      expect(
        screen.queryByText(en.imports.region.image.answersPrinted),
      ).toBeNull()
    },
  )

  const gone: [string, boolean, boolean][] = [
    ['part', false, false],
    ['part', true, false],
    ['lesson', false, false],
    ['lesson', true, false],
    // The box was never checked: the image was saved under an earlier draft.
    ['part', false, true],
  ]

  test.each(gone)(
    '[web-import/R12-S21] the %s of the image is gone (by "Try again": %s, later draft: %s)',
    async (what, byTryAgain, later) => {
      const state = server()
      await open()
      if (later) {
        await imageOnly(state)
        await discard()
        await getDraft()
        await choosePlace('l1', 'p1')
      } else {
        await draft()
      }
      state.exercise.push(() => {
        if (what === 'part') state.parts.l1 = [entry('p2', 'Practice')]
        else state.lessons.c1 = [L2]
        if (byTryAgain) state.lessonReads.push(() => problem(500))
        return problem(404)
      })
      await press(save())
      sent(state)

      if (byTryAgain) {
        expect(statusLine()).toBeTruthy()
        await press(button(en.ui.tryAgain))
      }
      expect(statusLine()).toBeUndefined()
      expect(announced(already)).toHaveLength(0)
      expect(checkbox().checked).toBe(true)

      const partId = what === 'part' ? 'p2' : 'p3'
      await choosePlace(what === 'part' ? undefined : 'l2', partId)
      await press(save())

      expect(sent(state)).toEqual([
        `read ${partId}`,
        `image ${partId}`,
        `exercise ${partId}`,
      ])
      expect(imageIds(state)).toEqual([media(1), media(1)])
    },
  )

  test('[web-import/R12-S22] a draft of another course has its own checkbox', async () => {
    const state = server()
    await open()
    await imageOnly(state)
    await discard()
    await getDraft('c2')
    choose(partSelect(), 'p9')

    expect(statusLine()).toBeUndefined()
    expect(checkbox().checked).toBe(false)
    fireEvent.click(checkbox())
    await press(save())

    expect(sent(state)).toEqual(['read p9', 'image p9', 'exercise p9'])
    expect(imageIds(state)).toEqual([media(1), media(1)])
  })
})
