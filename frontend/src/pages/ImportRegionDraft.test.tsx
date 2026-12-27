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
const scrollIntoView = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  HTMLElement.prototype.scrollIntoView = scrollIntoView
  HTMLElement.prototype.setPointerCapture = vi.fn()
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  scrollIntoView.mockReset()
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
  instructionLanguage: 'en',
  targetLanguage,
})
const english = course('c1', 'English B1', 'en')
const russian = course('c2', 'Russian A2', 'ru')

const entry = (id: string, title: string) => ({ id, title, position: 1 })
const L1 = entry('l1', 'Lesson one')
const L2 = entry('l2', 'Lesson two')
const P1 = entry('p1', 'Part one')
const P2 = entry('p2', 'Part two')
const P3 = entry('p3', 'Part three')

const detail = {
  id: 'i1',
  status: 'ready',
  pageCount: 3,
  pages: [1, 2, 3].map((n) => ({ n, width: 1000, height: 2000 })),
  createdAt: '2026-03-01T10:00:00Z',
  expiresAt: '2026-03-31T10:00:00Z',
}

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
  let reject!: (error: Error) => void
  const promise = new Promise<Response>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

type Answer = Response | Promise<Response>

const theory = { text: 'A house by the river.' }

type Backend = {
  types?: string[]
  courses?: unknown[]
  draftType?: string
  payload?: unknown
  answerSource?: string | null
  // Left out of the answer when undefined.
  answerTitle?: unknown
  // Answers the crop of the region and the read of the part's items.
  image?: boolean
  extract?: () => Answer
  lessons?: (courseId: string) => Answer
  parts?: (lessonId: string) => Answer
  create?: () => Answer
  page?: () => Answer
}

const created = () =>
  json({ id: 'i9', type: 'theory', position: 1, payload: theory }, 201)

function backend({
  types = ['theory', 'gap-fill'],
  courses = [english, russian],
  draftType = 'theory',
  payload = theory,
  answerSource = null,
  answerTitle,
  image = false,
  extract,
  lessons = () => json([L1]),
  parts = () => json([P1]),
  create = created,
  page = () => json(detail),
}: Backend = {}) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') return Promise.resolve(json(teacher))
    if (/^teacher\/imports\/[^/]+\/drafts$/.test(path)) {
      return Promise.resolve(json({ drafts: [], draftedPages: [] }))
    }
    if (path === 'teacher/imports/extractors') {
      return Promise.resolve(json({ types }))
    }
    if (path === 'teacher/courses') {
      return Promise.resolve(
        json({ items: courses, total: (courses as unknown[]).length }),
      )
    }
    if (path.endsWith('/extract')) {
      return Promise.resolve(
        extract?.() ??
          json({
            type: draftType,
            payload,
            title: answerTitle,
            answerSource,
          }),
      )
    }
    const items =
      /^teacher\/courses\/[^/]+\/lessons\/[^/]+\/parts\/[^/]+\/items$/
    if (image && path.endsWith('/crop')) {
      return Promise.resolve(
        json({ id: '6a1f0c52-0d5b-4a4e-9d0a-000000000001' }, 201),
      )
    }
    if (image && items.test(path) && init?.method !== 'POST') {
      return Promise.resolve(json([]))
    }
    if (items.test(path) && init?.method === 'POST') {
      return Promise.resolve(create())
    }
    const partList = /^teacher\/courses\/[^/]+\/lessons\/([^/]+)\/parts$/.exec(
      path,
    )
    if (partList) return Promise.resolve(parts(partList[1]))
    const lessonList = /^teacher\/courses\/([^/]+)\/lessons$/.exec(path)
    if (lessonList) return Promise.resolve(lessons(lessonList[1]))
    if (/^teacher\/imports\/[^/]+$/.test(path)) return Promise.resolve(page())
    return Promise.resolve(problem(404))
  })
}

const calls = (pattern: RegExp, method = 'GET') =>
  fetchMock.mock.calls.filter(
    ([url, init]) =>
      pattern.test(String(url).split('?')[0]) &&
      ((init as RequestInit | undefined)?.method ?? 'GET') === method,
  )
const creations = () => calls(/\/items$/, 'POST')
const sentBody = (index: number) =>
  JSON.parse(String((creations()[index][1] as RequestInit).body))

const image = () =>
  screen.getByRole<HTMLImageElement>('img', { name: /^Page \d+ of \d+$/ })
const surface = () => screen.getByRole('application')
const button = (name: string | RegExp) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string | RegExp) =>
  screen.queryByRole('button', { name })
const save = () => button(en.items.editor.save)
const discard = () => button(en.items.editor.discard)
const combo = (name: string) =>
  screen.getByRole<HTMLSelectElement>('combobox', { name })
const queryCombo = (name: string) => screen.queryByRole('combobox', { name })
const lessonSelect = () => combo(en.items.moveTo.lesson)
const partSelect = () => combo(en.items.moveTo.part)
const chosen = (select: HTMLSelectElement) =>
  select.selectedOptions[0]?.textContent
const choose = (select: HTMLSelectElement, value: string) =>
  fireEvent.change(select, { target: { value } })
const editor = () => screen.getByRole('region', { name: en.items.editor.label })
const queryEditor = () =>
  screen.queryByRole('region', { name: en.items.editor.label })
const title = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: en.items.editor.titleLabel,
  })
const text = () =>
  screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.theory.textLabel,
  })
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const outline = () => document.querySelector('svg rect')
const description = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')
const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

async function open(path = '/teacher/imports/i1') {
  window.history.pushState({}, '', path)
  const view = render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  fireEvent.load(await screen.findByRole('img'))
  return view
}

// Draws the surface one CSS pixel to a page pixel and marks a region on it.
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

// From the mode, started or not, to a request for a draft of a region.
async function request(courseId = 'c1', itemType = 'theory') {
  const start = queryButton(en.imports.region.start)
  if (start) fireEvent.click(start)
  await screen.findByRole('combobox', { name: en.imports.region.course })
  mark()
  choose(combo(en.imports.region.type), itemType)
  choose(combo(en.imports.region.course), courseId)
  fireEvent.click(button(en.imports.region.get))
}

// An open draft, its lists read.
async function draft(courseId = 'c1', itemType = 'theory') {
  await request(courseId, itemType)
  await screen.findByRole('region', { name: en.items.editor.label })
  await settle()
  await settle()
}

// A browser takes the focus off a control that a running save disables; jsdom does not.
function loseFocus() {
  const spot = document.createElement('input')
  document.body.append(spot)
  spot.focus()
  spot.remove()
}

async function pressAndLoseFocus(element: HTMLElement) {
  element.focus()
  fireEvent.click(element)
  loseFocus()
  await settle()
  await settle()
}

async function press(element: HTMLElement) {
  element.focus()
  fireEvent.click(element)
  await settle()
  await settle()
}

describe('the draft', () => {
  test.each([
    ['en', en],
    ['ru', ru],
  ])(
    '[web-import/R6-S1] the answer opens as an unsaved draft in the editor (%s)',
    async (language, words) => {
      const answer = held()
      backend({ extract: () => answer.promise, lessons: () => json([L1, L2]) })
      await i18next.changeLanguage(language)
      setWide(true)
      await open('/teacher/imports/i1?n=2')
      fireEvent.click(button(words.imports.region.start))
      await screen.findByRole('combobox', { name: words.imports.region.course })
      mark()
      choose(combo(words.imports.region.type), 'theory')
      choose(combo(words.imports.region.course), 'c2')
      fireEvent.click(button(words.imports.region.get))

      await act(async () =>
        answer.resolve(
          json({
            type: 'theory',
            payload: { text: 'Мой дом стоит у реки.' },
            answerSource: null,
            title: null,
          }),
        ),
      )

      const section = await screen.findByRole('region', {
        name: words.items.editor.label,
      })
      const inside = within(section)
      await inside.findByRole('combobox', { name: words.items.moveTo.lesson })
      await inside.findByRole('combobox', { name: words.items.moveTo.part })
      const field = inside.getByRole<HTMLTextAreaElement>('textbox', {
        name: words.items.theory.textLabel,
      })
      expect(field.value).toBe('Мой дом стоит у реки.')
      expect(field.lang).toBe('ru')
      expect(
        inside.getByRole<HTMLInputElement>('textbox', {
          name: words.items.editor.titleLabel,
        }).value,
      ).toBe('')
      expect(button(words.items.editor.save).disabled).toBe(false)
      expect(button(words.items.editor.discard).disabled).toBe(false)
      expect(inside.getByText(words.items.draft.notSaved)).toBeTruthy()
      expect(screen.queryByText(words.imports.region.suggested)).toBeNull()
      expect(statusTexts()).toContain(words.imports.region.ready)

      const head = inside.getByRole('heading', { level: 2 })
      expect(document.activeElement).toBe(head)
      // No position line: the titles hold the heading alone.
      expect(head.parentElement!.textContent).toBe(head.textContent)
      expect(scrollIntoView.mock.contexts).toContain(section)
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' })

      expect(outline()!.getAttribute('width')).toBe('40%')
      expect(document.querySelector('[data-handle]')).toBeNull()
      expect(screen.queryByRole('application')).toBeNull()
      for (const name of [words.items.moveTo.lesson, words.items.moveTo.part]) {
        const select = inside.getByRole('combobox', { name })
        expect(select.closest('form')).toBeNull()
      }

      expect(queryButton(/^Page \d+$|^Страница \d+$/)).toBeNull()
      expect(queryButton(words.adminTeachers.pager.next)).toBeNull()
      expect(queryButton(words.imports.region.done)).toBeNull()
      expect(queryCombo(words.imports.region.type)).toBeNull()
      expect(queryCombo(words.imports.region.course)).toBeNull()
      for (const target of [field, head, screen.getByRole('img')]) {
        for (const key of ['ArrowRight', 'ArrowLeft']) {
          fireEvent.keyDown(target, { key })
          expect(window.location.search).toBe('?n=2')
        }
      }
    },
  )

  test('[web-import/R6-S2] proposed answers are flagged until the save succeeds', async () => {
    const refused = [problem(409, 'ITEM_LIMIT_REACHED')]
    backend({
      draftType: 'gap-fill',
      payload: { segments: [{ type: 'text', text: 'A house.' }] },
      answerSource: 'suggested',
      lessons: () => json([L1, L2]),
      create: () => refused.shift() ?? created(),
    })
    await open('/teacher/imports/i1?lessonId=l1')
    await draft('c1', 'gap-fill')
    const banner = () => screen.queryByText(en.imports.region.suggested)

    expect(banner()).toBeTruthy()
    expect(statusTexts()).toContain(
      `${en.imports.region.ready} ${en.imports.region.suggested}`,
    )
    type(title(), 'Rivers')
    choose(lessonSelect(), 'l2')
    await settle()
    expect(banner()).toBeTruthy()

    await press(save())
    expect(banner()).toBeTruthy()
    await press(save())

    expect(queryEditor()).toBeNull()
    expect(banner()).toBeNull()
  })

  test('[web-import/R6-S2] an answer taken from the page has no banner', async () => {
    backend({
      draftType: 'gap-fill',
      payload: { segments: [{ type: 'text', text: 'A house.' }] },
      answerSource: 'page',
    })
    await open()
    await draft('c1', 'gap-fill')

    expect(screen.queryByText(en.imports.region.suggested)).toBeNull()
    expect(statusTexts()).toContain(en.imports.region.ready)
  })
})

describe('the title of the answer', () => {
  const english3 = {
    ...course('c3', 'Baking', 'en'),
    targetLanguage: null,
  }
  const russianRun = {
    name: 'ru, proposed answers',
    courseId: 'c2',
    lang: 'ru',
    draftType: 'gap-fill',
    payload: { segments: [{ type: 'text', text: 'Дом у реки.' }] },
    answerSource: 'suggested',
    returned: 'Вставьте **пропущенные** слова: *он*, `она`, $x^2$.',
    edited: 'Вставьте слова о пекарне.',
  }
  const englishRun = {
    name: 'en, no target language',
    courseId: 'c3',
    lang: 'en',
    draftType: 'theory',
    payload: theory,
    answerSource: null,
    returned: 'Complete the sentences about the bakery.',
    edited: 'Sentences about bread.',
  }

  // Waits for what follows each request, however late it answers.
  const listsRead = () =>
    waitFor(() => expect(chosen(partSelect())).toBe('Part one'))
  async function opened(courseId = 'c1', itemType = 'theory') {
    await request(courseId, itemType)
    await screen.findByRole('region', { name: en.items.editor.label })
    await listsRead()
  }
  async function saved() {
    fireEvent.click(save())
    await waitFor(() => expect(queryEditor()).toBeNull())
  }

  test.each(
    [russianRun, englishRun].flatMap((run) => [
      { ...run, change: false, how: 'unedited' },
      { ...run, change: true, how: 'edited' },
    ]),
  )(
    '[web-import/R14-S1] the returned title is in the field and is saved ($name, $how)',
    async (run) => {
      backend({
        courses: [russian, english3],
        draftType: run.draftType,
        payload: run.payload,
        answerSource: run.answerSource,
        answerTitle: run.returned,
      })
      await open()
      await opened(run.courseId, run.draftType)

      expect(title().value).toBe(run.returned)
      expect(title().lang).toBe(run.lang)
      expect(document.activeElement).toBe(
        within(editor()).getByRole('heading', { level: 2 }),
      )
      const banner = run.answerSource === 'suggested'
      expect(screen.queryByText(en.imports.region.suggested) !== null).toBe(
        banner,
      )
      await waitFor(() =>
        expect(statusTexts()).toContain(
          banner
            ? `${en.imports.region.ready} ${en.imports.region.suggested}`
            : en.imports.region.ready,
        ),
      )
      // No mark on the title: its field holds the label and the input only.
      expect(title().getAttribute('aria-describedby')).toBeNull()
      expect(title().parentElement!.parentElement!.textContent).toBe(
        en.items.editor.titleLabel,
      )

      fireEvent.click(discard())
      expect(screen.getByRole('dialog').textContent).toContain(
        en.items.discard.title,
      )
      fireEvent.click(button(en.items.discard.cancel))

      if (run.change) type(title(), run.edited)
      const held = run.change ? run.edited : run.returned
      expect(title().value).toBe(held)
      await saved()

      expect(creations()).toHaveLength(1)
      expect(sentBody(0).title).toBe(held)
    },
  )

  test('[web-import/R14-S1] the image saved with the exercise gets no title', async () => {
    backend({ answerTitle: englishRun.returned, image: true })
    await open()
    await opened()

    fireEvent.click(
      screen.getByRole('checkbox', { name: en.imports.region.image.also }),
    )
    await saved()

    expect(creations()).toHaveLength(2)

    expect(sentBody(0).type).toBe('image')
    expect(sentBody(0)).not.toHaveProperty('title')
    expect(sentBody(1).type).toBe('theory')
    expect(sentBody(1).title).toBe(englishRun.returned)
  })

  test('[web-import/R14-S1] a title of 201 UTF-16 units is shown whole and sent as it is', async () => {
    const long = ` ${'я'.repeat(197)}𝔸 `
    expect(long).toHaveLength(201)
    backend({ answerTitle: long })
    await open()
    await opened()

    expect(title().value).toBe(long)
    await saved()
    expect(sentBody(0).title).toBe(long)
  })

  test.each([
    ['null', null],
    ['missing', undefined],
    ['a number', 7],
    ['an object', { text: 'Read the text.' }],
    ['an array', ['Read the text.']],
    ['a boolean', true],
  ])(
    '[web-import/R14-S2] no usable title (%s) opens an empty field',
    async (_name, answerTitle) => {
      backend({ answerTitle })
      await open()
      await opened()

      expect(text().value).toBe(theory.text)
      expect(title().value).toBe('')
    },
  )

  test('[web-import/R14-S3] a cleared title stays cleared, also after a failed save', async () => {
    const refused = [problem(409, 'ITEM_LIMIT_REACHED')]
    backend({
      answerTitle: englishRun.returned,
      create: () => refused.shift() ?? created(),
    })
    await open()
    await opened()
    expect(title().value).toBe(englishRun.returned)

    type(title(), '')
    fireEvent.click(save())
    await screen.findByRole('alert')
    expect(title().value).toBe('')
    await saved()

    expect(creations()).toHaveLength(2)
    expect(sentBody(0)).not.toHaveProperty('title')
    expect(sentBody(1)).not.toHaveProperty('title')
  })

  test.each([
    ['discard', 'another title', 'Read the recipe.'],
    ['discard', 'title null', null],
    ['save', 'another title', 'Read the recipe.'],
    ['save', 'title null', null],
  ])(
    '[web-import/R14-S4] the next draft has its own title (after %s, %s)',
    async (end, _name, next) => {
      const titles = [englishRun.returned, next]
      backend({
        extract: () =>
          json({
            type: 'theory',
            payload: theory,
            title: titles.shift(),
            answerSource: null,
          }),
      })
      await open()
      await opened()
      expect(title().value).toBe(englishRun.returned)
      type(title(), 'My own title')

      if (end === 'save') {
        await saved()
        await opened()
      } else {
        fireEvent.click(discard())
        fireEvent.click(button(en.items.discard.confirm))
        expect(queryEditor()).toBeNull()
        fireEvent.click(button(en.imports.region.get))
        await screen.findByRole('region', { name: en.items.editor.label })
      }

      expect(title().value).toBe(next ?? '')
    },
  )
})

describe('lesson and part', () => {
  const lessons = () => json([L1, L2])
  const parts = (lessonId: string) =>
    json(lessonId === 'l1' ? [P1] : [P1, P2, P3])

  test('[web-import/R6-S3] the lesson and part of the address are chosen', async () => {
    backend({ lessons, parts })
    await open('/teacher/imports/i1?lessonId=l2&partId=p2')
    await draft('c2')

    expect(chosen(lessonSelect())).toBe('Lesson two')
    expect(chosen(partSelect())).toBe('Part two')
    expect(
      [...lessonSelect().options, ...partSelect().options]
        .filter((option) => option.value !== '')
        .map((option) => option.lang),
    ).toEqual(['ru', 'ru', 'ru', 'ru', 'ru'])
    expect(within(editor()).getByText('New item in “Part two”')).toBeTruthy()
  })

  test.each(['', '?lessonId=nope&partId=nope'])(
    '[web-import/R6-S3] with the address "%s" no lesson is chosen, and a chosen one takes its last part',
    async (search) => {
      backend({ lessons, parts })
      await open(`/teacher/imports/i1${search}`)
      await draft()

      expect(chosen(lessonSelect())).toBe(en.items.moveTo.chooseLesson)
      expect(partSelect().disabled).toBe(true)
      choose(lessonSelect(), 'l2')
      await settle()

      expect(chosen(partSelect())).toBe('Part three')
    },
  )

  test('[web-import/R6-S3] an only lesson is chosen, with its only part', async () => {
    backend()
    await open()
    await draft()

    expect(chosen(lessonSelect())).toBe('Lesson one')
    expect(chosen(partSelect())).toBe('Part one')
  })

  test('[web-import/R6-S3] a late answer of the lesson left behind changes nothing', async () => {
    const late = held()
    backend({
      lessons,
      parts: (lessonId) => (lessonId === 'l1' ? late.promise : json([P2])),
    })
    await open()
    await draft()
    choose(lessonSelect(), 'l1')
    choose(lessonSelect(), 'l2')
    await settle()

    await act(async () => late.resolve(json([P1])))
    await settle()

    expect(chosen(partSelect())).toBe('Part two')
    expect(
      [...partSelect().options].map((option) => option.value),
    ).not.toContain('p1')
  })

  test.each(['lessons', 'parts'] as const)(
    '[web-import/R6-S3] a failed read of the %s offers "Try again", and focus goes to the select that appears',
    async (which) => {
      let fails = true
      const list = (body: unknown) => () => (fails ? problem(500) : json(body))
      backend({
        lessons: which === 'lessons' ? list([L1]) : () => json([L1]),
        parts: which === 'parts' ? list([P1]) : () => json([P1]),
      })
      await open()
      await draft()

      expect(screen.getByText(en.items.moveTo.loadFailed)).toBeTruthy()
      expect(text().value).toBe(theory.text)
      fails = false
      await press(button(en.ui.tryAgain))

      expect(screen.queryByText(en.items.moveTo.loadFailed)).toBeNull()
      await waitForFocus(which === 'lessons' ? lessonSelect : partSelect)
    },
  )

  test('[web-import/R6-S3] a retry leaves focus that was moved elsewhere', async () => {
    const again = held()
    let answer: Answer = problem(500)
    backend({ lessons: () => answer })
    await open()
    await draft()
    answer = again.promise

    await press(button(en.ui.tryAgain))
    title().focus()
    await act(async () => again.resolve(json([L1])))
    await settle()

    expect(lessonSelect()).toBeTruthy()
    expect(document.activeElement).toBe(title())
  })

  const heading = () => within(editor()).getByRole('heading', { level: 2 })

  test.each([
    [
      'an empty list',
      () => json([]),
      () => button(en.imports.region.checkAgain),
    ],
    ['a course that is gone', () => problem(404), heading],
  ])(
    '[web-import/R6-S3] a "Try again" that finds %s leaves focus on a named target',
    async (_name, found, target) => {
      let answer: () => Response = () => problem(500)
      backend({ lessons: () => answer() })
      await open()
      await draft()
      answer = found

      await press(button(en.ui.tryAgain))

      expect(queryButton(en.ui.tryAgain)).toBeNull()
      await waitForFocus(target)
    },
  )

  test('[web-import/R6-S4] a "Check again" whose read fails puts focus on "Try again"', async () => {
    let answer: () => Response = () => json([])
    backend({ parts: () => answer() })
    await open()
    await draft()
    answer = () => problem(500)

    await press(button(en.imports.region.checkAgain))

    expect(queryButton(en.imports.region.checkAgain)).toBeNull()
    await waitForFocus(() => button(en.ui.tryAgain))
  })

  test.each([
    [
      'a lesson with no part',
      en.imports.region.noPart,
      en.imports.region.addPart,
      '/teacher/courses/c1/lessons/l1',
      'parts',
    ],
    [
      'a course with no lesson',
      en.items.moveTo.noLessons,
      en.imports.region.addLesson,
      '/teacher/courses/c1',
      'lessons',
    ],
  ])(
    '[web-import/R6-S4] %s says so with a link in a new tab and "Check again"',
    async (_name, message, link, href, which) => {
      let added = false
      backend({
        lessons: () => json(which === 'lessons' && !added ? [] : [L1]),
        parts: () => json(which === 'parts' && !added ? [] : [P1]),
      })
      await open()
      await draft()
      type(title(), 'Rivers')

      expect(screen.getByText(message)).toBeTruthy()
      const way = screen.getByRole<HTMLAnchorElement>('link', {
        name: `${link} ${en.content.opensInNewTab}`,
      })
      expect(way.getAttribute('href')).toBe(href)
      expect(way.target).toBe('_blank')
      expect(way.rel).toBe('noopener')

      // Nothing added yet: focus stays on the button.
      await press(button(en.imports.region.checkAgain))
      expect(document.activeElement).toBe(button(en.imports.region.checkAgain))

      added = true
      await press(button(en.imports.region.checkAgain))

      expect(screen.queryByText(message)).toBeNull()
      await waitForFocus(which === 'lessons' ? lessonSelect : partSelect)
      expect(chosen(partSelect())).toBe('Part one')
      expect(title().value).toBe('Rivers')
      expect(text().value).toBe(theory.text)
    },
  )

  test('[web-import/R6-S4] "Check again" does not move focus that was moved elsewhere', async () => {
    const again = held()
    let answer: Answer = json([])
    backend({ parts: () => answer })
    await open()
    await draft()
    answer = again.promise

    await press(button(en.imports.region.checkAgain))
    title().focus()
    await act(async () => again.resolve(json([P1])))
    await settle()

    expect(partSelect()).toBeTruthy()
    expect(document.activeElement).toBe(title())
  })
})

const openItem = () =>
  screen.queryByRole('link', { name: en.imports.region.open })

describe('Save', () => {
  test('[web-import/R6-S5] nothing is sent without a lesson or a part', async () => {
    let list: unknown[] = []
    backend({
      lessons: () => json([L1, L2]),
      parts: () => json(list),
    })
    await open()
    await draft()

    await press(save())
    expect(screen.getByText(en.items.moveTo.lessonRequired)).toBeTruthy()
    expect(document.activeElement).toBe(lessonSelect())
    expect(description(lessonSelect())).toBe(en.items.moveTo.lessonRequired)

    // Parts are answered late, so a lesson is chosen with no part yet.
    const late = held()
    list = []
    backend({ parts: () => late.promise })
    choose(lessonSelect(), 'l2')
    expect(screen.queryByText(en.items.moveTo.lessonRequired)).toBeNull()
    await press(save())

    expect(screen.getByText(en.items.moveTo.partRequired)).toBeTruthy()
    expect(creations()).toHaveLength(0)

    // The part that is then chosen by itself takes its message with it.
    await act(async () => late.resolve(json([P1])))
    await settle()
    expect(chosen(partSelect())).toBe('Part one')
    expect(screen.queryByText(en.items.moveTo.partRequired)).toBeNull()
    expect(partSelect().getAttribute('aria-invalid')).toBeNull()
  })

  test('[web-import/R6-S5] a lesson chosen by itself after "Save" takes its message with it', async () => {
    const late = held()
    backend({ lessons: () => late.promise })
    await open()
    await draft()
    await press(save())
    expect(screen.getByText(en.items.moveTo.lessonRequired)).toBeTruthy()

    await act(async () => late.resolve(json([L1])))
    await settle()

    expect(chosen(lessonSelect())).toBe('Lesson one')
    expect(screen.queryByText(en.items.moveTo.lessonRequired)).toBeNull()
    expect(lessonSelect().getAttribute('aria-invalid')).toBeNull()
  })

  test('[web-import/R6-S5] a double press creates one item, and the draft is locked while it runs', async () => {
    const answer = held()
    backend({ create: () => answer.promise })
    await open('/teacher/imports/i1?n=2')
    await draft()
    type(title(), 'Rivers')
    type(text(), 'A boat.')

    const submit = save()
    act(() => {
      submit.click()
      submit.click()
    })

    expect(creations()).toHaveLength(1)
    expect(String(creations()[0][0])).toBe(
      '/api/teacher/courses/c1/lessons/l1/parts/p1/items',
    )
    expect(sentBody(0)).toEqual({
      type: 'theory',
      payload: { text: 'A boat.' },
      title: 'Rivers',
    })
    expect(button(en.items.editor.saving).disabled).toBe(true)
    expect(discard().disabled).toBe(true)
    expect(lessonSelect().disabled).toBe(true)
    expect(partSelect().disabled).toBe(true)
    expect(title().closest('[inert]')).not.toBeNull()
    expect(text().closest('[inert]')).not.toBeNull()
    expect(button(en.items.editor.saving).closest('[inert]')).toBeNull()

    await act(async () => answer.resolve(created()))
    await settle()

    expect(statusTexts().join()).toContain(en.imports.region.saved)
    expect(openItem()!.getAttribute('href')).toBe(
      '/teacher/courses/c1/lessons/l1?item=i9',
    )
    expect(queryEditor()).toBeNull()
    expect(outline()).toBeNull()
    expect(chosen(combo(en.imports.region.type))).toBe('Theory')
    expect(chosen(combo(en.imports.region.course))).toBe('English B1')
    expect(button(en.imports.region.done)).toBeTruthy()
    await waitForFocus(surface)
  })

  test.each([
    ['ticked', true],
    ['not ticked', false],
  ])(
    '[web-content-items/R30-S8] the import region draft has the checkbox "Ignore punctuation" (%s)',
    async (_name, tick) => {
      const segments = [{ type: 'text', text: 'A house.' }]
      const answer = held()
      backend({
        draftType: 'gap-fill',
        payload: { segments },
        create: () => answer.promise,
      })
      await open()
      await draft('c1', 'gap-fill')
      const area = () =>
        screen.getByRole('textbox', { name: en.items.gapFill.label })
      const box = () =>
        screen.getByRole<HTMLInputElement>('checkbox', {
          name: en.items.gapFill.ignorePunctuation,
        })

      expect(box().checked).toBe(false)
      expect(description(box())).toBe(en.items.gapFill.ignorePunctuationHint)
      expect(
        area().compareDocumentPosition(box()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      if (tick) fireEvent.click(box())
      await waitFor(() => expect(chosen(partSelect())).toBe('Part one'))

      fireEvent.click(save())
      await waitFor(() => expect(creations()).toHaveLength(1))

      expect(sentBody(0).payload).toStrictEqual(
        tick ? { segments, ignorePunctuation: true } : { segments },
      )
      expect(area().closest('[inert]')).not.toBeNull()
      expect(box().closest('[inert]')).not.toBeNull()
      await act(async () => answer.resolve(created()))
      await waitFor(() => expect(queryEditor()).toBeNull())
    },
  )

  test.each([
    [
      'the next region started',
      () => {
        vi.spyOn(surface(), 'getBoundingClientRect').mockReturnValue({
          left: 0,
          top: 0,
          width: 1000,
          height: 2000,
        } as DOMRect)
        fireEvent.click(surface(), { clientX: 10, clientY: 10 })
      },
    ],
    [
      'a drag started',
      () => {
        vi.spyOn(surface(), 'getBoundingClientRect').mockReturnValue({
          left: 0,
          top: 0,
          width: 1000,
          height: 2000,
        } as DOMRect)
        const at = { pointerId: 1, pointerType: 'mouse', button: 0 }
        fireEvent.pointerDown(surface(), { ...at, clientX: 10, clientY: 10 })
        fireEvent.pointerMove(surface(), { ...at, clientX: 90, clientY: 90 })
      },
    ],
    [
      'a region made by key',
      () => fireEvent.keyDown(surface(), { key: 'ArrowLeft' }),
    ],
    ['a page change', () => fireEvent.click(button('Page 2'))],
    ['"Done"', () => fireEvent.click(button(en.imports.region.done))],
  ])('[web-import/R6-S5] "Item saved." goes with %s', async (_name, goOn) => {
    backend()
    await open()
    await draft()
    await press(save())
    expect(openItem()).not.toBeNull()

    goOn()
    // The mode that "Done" ended is started again: the message is not waiting there.
    const start = queryButton(en.imports.region.start)
    if (start) fireEvent.click(start)

    expect(openItem()).toBeNull()
    expect(screen.queryByText(en.imports.region.saved)).toBeNull()
  })

  test('[web-import/R6-S5] the next draft of the course takes the lesson and part chosen, another course does not', async () => {
    backend({
      lessons: () => json([L1, L2]),
      parts: () => json([P1, P2, P3]),
    })
    await open('/teacher/imports/i1?lessonId=l2&partId=p2')
    await draft()
    choose(lessonSelect(), 'l1')
    await settle()
    choose(partSelect(), 'p1')
    await press(save())

    await draft()
    expect(chosen(lessonSelect())).toBe('Lesson one')
    expect(chosen(partSelect())).toBe('Part one')

    await press(save())
    await draft('c2')
    expect(chosen(lessonSelect())).toBe(en.items.moveTo.chooseLesson)
  })

  test('[web-import/R6-S6] a draft the editor refuses is not sent, and a field error of the server shows at its field', async () => {
    const answers = [
      problem(400, 'VALIDATION_FAILED', [{ field: 'title', code: 'TOO_LONG' }]),
    ]
    backend({
      draftType: 'gap-fill',
      payload: { segments: [{ type: 'text', text: 'A house.' }] },
      create: () => answers.shift() ?? created(),
    })
    await open()
    await draft('c1', 'gap-fill')
    const markup = () =>
      within(editor())
        .getAllByRole<HTMLTextAreaElement>('textbox')
        .find((field) => field !== (title() as HTMLElement))!
    type(markup(), 'A [house.')

    await press(save())

    expect(creations()).toHaveLength(0)
    expect(markup().getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(markup())

    type(markup(), 'A [house].')
    type(title(), 'Long')
    await press(save())

    expect(creations()).toHaveLength(1)
    expect(title().getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(title())

    type(title(), 'Short')
    await press(save())
    expect(creations()).toHaveLength(2)
    expect(sentBody(1).title).toBe('Short')
    expect(queryEditor()).toBeNull()
  })

  test('[web-import/R6-S6] a full part is said in the footer, and focus is on "Save"', async () => {
    const answers = [problem(409, 'ITEM_LIMIT_REACHED')]
    backend({
      parts: () => json([P1, P2]),
      create: () => answers.shift() ?? created(),
    })
    await open()
    await draft()
    type(title(), 'Rivers')

    await pressAndLoseFocus(save())

    expect(screen.getByText(en.errors.ITEM_LIMIT_REACHED)).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Open the lesson/ })).toBeNull()
    await waitForFocus(save)
    expect(title().value).toBe('Rivers')

    choose(partSelect(), 'p1')
    await press(save())

    expect(String(creations()[1][0])).toContain('/parts/p1/')
    expect(sentBody(1).title).toBe('Rivers')
  })

  test('[web-import/R6-S6] focus that was moved elsewhere stays after a failed save', async () => {
    const answer = held()
    backend({ create: () => answer.promise })
    setWide(true)
    await open()
    await draft()
    await press(save())
    const elsewhere = screen.getByRole('link', { name: en.imports.backToList })
    elsewhere.focus()

    await act(async () => answer.resolve(problem(409, 'ITEM_LIMIT_REACHED')))
    await settle()

    expect(document.activeElement).toBe(elsewhere)
  })

  test('[web-import/R6-S7] a lesson that is gone is said, and another is chosen', async () => {
    let listed = [L1, L2]
    const answers = [problem(404)]
    backend({
      lessons: () => json(listed),
      create: () => answers.shift() ?? created(),
    })
    await open('/teacher/imports/i1?lessonId=l1')
    await draft()
    type(title(), 'Rivers')
    listed = [L2, entry('l3', 'Lesson three')]

    await pressAndLoseFocus(save())

    expect(screen.getByText(en.items.moveTo.targetGone)).toBeTruthy()
    expect(chosen(lessonSelect())).toBe(en.items.moveTo.chooseLesson)
    expect(title().value).toBe('Rivers')
    await waitForFocus(save)

    choose(lessonSelect(), 'l2')
    await settle()
    await press(save())
    expect(String(creations()[1][0])).toContain('/lessons/l2/')
    expect(queryEditor()).toBeNull()
  })

  test('[web-import/R6-S7] a part that is gone is not replaced by another', async () => {
    let listed = [P1, P2]
    backend({
      parts: () => json(listed),
      create: () => problem(404),
    })
    await open()
    await draft()
    listed = [P1]

    await press(save())

    expect(screen.getByText(en.items.moveTo.targetGone)).toBeTruthy()
    expect(chosen(partSelect())).toBe(en.items.moveTo.choosePart)
    await waitForFocus(save)
  })

  test('[web-import/R6-S7] a course that is gone leaves only "Discard"', async () => {
    let gone = false
    backend({
      lessons: () => (gone ? problem(404) : json([L1])),
      create: () => problem(404),
    })
    await open()
    await draft()
    gone = true

    await press(save())

    expect(
      screen.getByText(
        '“English B1” no longer exists. The list has been updated.',
      ),
    ).toBeTruthy()
    expect(queryCombo(en.items.moveTo.lesson)).toBeNull()
    await press(save())
    expect(creations()).toHaveLength(1)

    fireEvent.click(discard())
    fireEvent.click(button(en.items.discard.confirm))
    await settle()
    expect(queryEditor()).toBeNull()
    expect(
      [...combo(en.imports.region.course).options].map(
        (option) => option.value,
      ),
    ).not.toContain('c1')
    // The one course left is not chosen for the teacher.
    expect(combo(en.imports.region.course).value).toBe('')
  })

  test('[web-import/R6-S7] the save stays busy while the lists are read, and a failed read offers "Try again"', async () => {
    const read = held()
    let answer: Answer = json([L1])
    backend({ lessons: () => answer, create: () => problem(404) })
    await open()
    await draft()
    answer = read.promise

    await press(save())
    expect(button(en.items.editor.saving).disabled).toBe(true)

    await act(async () => read.resolve(problem(500)))
    await settle()

    expect(screen.getByText(en.items.moveTo.loadFailed)).toBeTruthy()
    expect(button(en.ui.tryAgain)).toBeTruthy()
    expect(save().disabled).toBe(false)
    await waitForFocus(save)

    answer = json([L1])
    await press(button(en.ui.tryAgain))
    expect(screen.queryByText(en.items.moveTo.loadFailed)).toBeNull()
    expect(chosen(partSelect())).toBe('Part one')
    await waitForFocus(lessonSelect)
  })

  test('[web-import/R6-S7] a "Try again" for the parts alone puts focus on the part', async () => {
    let parts: () => Response = () => json([P1])
    backend({ parts: () => parts(), create: () => problem(404) })
    await open()
    await draft()
    parts = () => problem(500)
    await press(save())
    parts = () => json([P2])

    await press(button(en.ui.tryAgain))

    await waitForFocus(partSelect)
  })

  test.each([
    ['a network error', () => Promise.reject(new TypeError('offline'))],
    ['a 500', () => Promise.resolve(problem(500))],
    ['a 201 that is no item', () => Promise.resolve(json({}, 201))],
  ])(
    '[web-import/R6-S8] %s says the item may have been saved, and nothing is sent again unasked',
    async (_name, create) => {
      backend({ lessons: () => json([L1, L2]), create })
      await open('/teacher/imports/i1?lessonId=l1')
      await draft()

      await pressAndLoseFocus(save())

      expect(screen.getByText(en.imports.region.maybeSaved)).toBeTruthy()
      const link = () =>
        screen.getByRole<HTMLAnchorElement>('link', {
          name: `${en.imports.region.openLesson} ${en.content.opensInNewTab}`,
        })
      expect(link().getAttribute('href')).toBe('/teacher/courses/c1/lessons/l1')
      expect(link().target).toBe('_blank')
      expect(text().value).toBe(theory.text)
      await waitForFocus(save)

      choose(lessonSelect(), 'l2')
      await settle()
      expect(link().getAttribute('href')).toBe('/teacher/courses/c1/lessons/l1')
      expect(creations()).toHaveLength(1)

      await press(save())
      expect(creations()).toHaveLength(2)
      expect(link().getAttribute('href')).toBe('/teacher/courses/c1/lessons/l2')
    },
  )
})

describe('the draft is not lost', () => {
  const dialog = () => screen.queryByRole('dialog')

  test('[web-import/R6-S9] "Discard" asks first, and Escape discards nothing', async () => {
    backend({ lessons: () => json([L1, L2]) })
    await open()
    await draft()
    choose(lessonSelect(), 'l2')
    await settle()

    fireEvent.keyDown(text(), { key: 'Escape' })
    expect(queryEditor()).not.toBeNull()
    expect(dialog()).toBeNull()

    fireEvent.click(discard())
    expect(dialog()!.textContent).toContain(en.items.discard.title)
    expect(dialog()!.textContent).toContain(en.imports.region.discardBody)
    fireEvent.click(button(en.items.discard.cancel))
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(discard())

    fireEvent.click(discard())
    fireEvent.click(button(en.items.discard.confirm))

    expect(queryEditor()).toBeNull()
    expect(creations()).toHaveLength(0)
    expect(outline()!.getAttribute('width')).toBe('40%')
    expect(chosen(combo(en.imports.region.type))).toBe('Theory')
    expect(chosen(combo(en.imports.region.course))).toBe('English B1')
    await waitForFocus(() => button(en.imports.region.get))

    fireEvent.click(button(en.imports.region.get))
    await screen.findByRole('region', { name: en.items.editor.label })
    await settle()
    expect(chosen(lessonSelect())).toBe('Lesson two')
  })

  test.each([
    [
      'the link back',
      true,
      () => screen.getByRole('link', { name: en.imports.backToList }),
    ],
    [
      'the phone back button',
      false,
      () =>
        document.querySelector<HTMLButtonElement>('button[data-frame-back]')!,
    ],
    [
      'a rail link',
      true,
      () => screen.getByRole('link', { name: en.rail.courses }),
    ],
  ])(
    '[web-import/R6-S10] %s asks before the page is left',
    async (_name, wide, way) => {
      setWide(wide)
      backend()
      await open()
      await draft()

      fireEvent.click(way())
      await settle()

      expect(dialog()!.textContent).toContain(en.imports.region.discardBody)
      expect(window.location.pathname).toBe('/teacher/imports/i1')
      fireEvent.click(button(en.items.discard.cancel))
      expect(window.location.pathname).toBe('/teacher/imports/i1')
      expect(queryEditor()).not.toBeNull()

      fireEvent.click(way())
      fireEvent.click(button(en.items.discard.confirm))
      await waitFor(() =>
        expect(window.location.pathname).not.toBe('/teacher/imports/i1'),
      )
    },
  )

  test.each([
    ['201', created],
    ['404', () => problem(404)],
  ])(
    '[web-import/R6-S10] leaving while a save runs says the item may be there, and its late %s does nothing',
    async (_status, late) => {
      const answer = held()
      backend({ create: () => answer.promise })
      setWide(true)
      await open()
      await draft()
      await press(save())
      const logged = vi.spyOn(console, 'error')

      fireEvent.click(screen.getByRole('link', { name: en.imports.backToList }))
      expect(dialog()!.textContent).toContain(en.imports.region.leaveSavingBody)
      fireEvent.click(button(en.items.discard.confirm))
      await waitFor(() =>
        expect(window.location.pathname).toBe('/teacher/imports'),
      )

      const reads = calls(/\/lessons$/).length
      await act(async () => answer.resolve(late()))
      await settle()

      expect(window.location.pathname).toBe('/teacher/imports')
      expect(screen.queryByText(en.imports.region.saved)).toBeNull()
      expect(calls(/\/lessons$/)).toHaveLength(reads)
      expect(logged).not.toHaveBeenCalled()
    },
  )

  test('[web-import/R6-S10] the typed text outlives a width change and a 404 of the import', async () => {
    let gone = false
    backend({ page: () => (gone ? problem(404) : json(detail)) })
    setWide(true)
    await open()
    await draft()
    type(title(), 'Rivers')
    type(text(), 'A boat.')

    act(() => setWide(false))
    expect(title().value).toBe('Rivers')
    expect(text().value).toBe('A boat.')
    act(() => setWide(true))

    gone = true
    fireEvent.error(image())
    await press(button(en.ui.tryAgain))

    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(title().value).toBe('Rivers')
    expect(text().value).toBe('A boat.')
    fireEvent.click(screen.getByRole('link', { name: en.imports.backToList }))
    expect(dialog()).not.toBeNull()
    fireEvent.click(button(en.items.discard.cancel))
    await press(save())
    expect(sentBody(0)).toMatchObject({ title: 'Rivers' })
    expect(queryEditor()).toBeNull()
    expect(statusTexts().join()).toContain(en.imports.region.saved)
    expect(openItem()!.getAttribute('href')).toBe(
      '/teacher/courses/c1/lessons/l1?item=i9',
    )
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
  })

  test('[web-import/R6-S10] a tab close is asked about while a draft is open or saving, and not otherwise', async () => {
    const closes = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    const extraction = held()
    const answer = held()
    backend({
      extract: () => extraction.promise,
      create: () => answer.promise,
    })
    await open()
    fireEvent.click(button(en.imports.region.start))
    await screen.findByRole('combobox', { name: en.imports.region.course })
    expect(closes()).toBe(false)
    await request()
    expect(closes()).toBe(false)

    await act(async () =>
      extraction.resolve(
        json({ type: 'theory', payload: theory, answerSource: null }),
      ),
    )
    await settle()
    await settle()
    expect(closes()).toBe(true)

    await press(save())
    expect(closes()).toBe(true)

    await act(async () => answer.resolve(created()))
    await settle()
    expect(closes()).toBe(false)
  })
})
