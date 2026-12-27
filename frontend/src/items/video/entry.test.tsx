import {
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
import rowStyles from '../../ui/ItemRows.module.css'
import { TVideoIcon } from '../../ui/icons'
import { ITEM_TYPES, entryFor } from '../registry'
import { videoEntry } from './entry'

// The video entry, its preview box and its outline rows (web-item-video R1-S1, R4-S1, R4-S5).

const ID = 'dQw4w9WgXcQ'
const OTHER = 'jNQXAC9IVRw'

beforeEach(async () => {
  await i18next.changeLanguage('en')
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await i18next.changeLanguage('en')
})

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
  })
const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
const itemOf = (id: string, payload: unknown, position = 1) => ({
  id,
  type: 'video',
  title: null,
  payload,
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

const writes: string[] = []

function openPage(items: unknown[], query = '') {
  writes.length = 0
  const routes: Record<string, unknown> = {
    me: {
      id: '1',
      name: 'Anna Smith',
      email: 'anna@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
    },
    'teacher/courses/c1': {
      id: 'c1',
      title: 'English B1',
      instructionLanguage: 'en',
      targetLanguage: null,
    },
    'teacher/courses/c1/lessons': [
      { id: 'l1', title: 'Greetings', position: 1 },
    ],
    'teacher/courses/c1/lessons/l1/parts': [
      { id: 'p1', title: 'Vocabulary', position: 1 },
    ],
    [itemsPath]: items,
  }
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '')
    if (init?.method && init.method !== 'GET') {
      writes.push(`${init.method} ${path}`)
      const { payload } = JSON.parse(String(init.body))
      return Promise.resolve(json(itemOf('v9', payload)))
    }
    return Promise.resolve(
      path in routes ? json(routes[path]) : new Response('{}', { status: 404 }),
    )
  })
  render(
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
    </MemoryRouter>,
  )
}

const addPick = async () => {
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  return screen.getByRole('list', { name: en.items.picker.label })
}
const address = () =>
  screen.findByRole('textbox', { name: en.items.video.urlLabel })
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const pane = () => screen.getByRole('region', { name: 'Item' })
const preview = () =>
  within(pane()).getByRole('heading', {
    name: en.items.editor.preview.heading,
  }).parentElement!.parentElement!
const frameSrc = () => preview().querySelector('iframe')?.getAttribute('src')
const linkHref = () => preview().querySelector('a')?.getAttribute('href')

test('[web-item-video/R1-S1] The video entry', async () => {
  // given the registry, when the entry is read
  const entry = entryFor('video')!
  expect(entry).toBe(videoEntry)
  expect(ITEM_TYPES).toHaveLength(20)
  expect(ITEM_TYPES[11]).toBe(entry)
  expect(ITEM_TYPES[10].code).toBe('gap-fill-word-box')

  // then its names and icon are the catalogue's
  expect(entry.names).toEqual({
    short: 'items.types.video.short',
    full: 'items.types.video.full',
    description: 'items.types.video.description',
  })
  expect(Object.values(entry.names).map((key) => i18next.t(key))).toEqual([
    'Video',
    'Video',
    'A YouTube video.',
  ])
  expect([
    ru.items.types.video.short,
    ru.items.types.video.full,
    ru.items.types.video.description,
  ]).toEqual(['Видео', 'Видео', 'Видео с YouTube.'])
  expect(entry.icon).toBe('tVideo')

  // and a pick has no payload: a new draft object each time
  for (const lang of ['en', 'ru']) {
    expect(entry.initialPayload(lang)).toBeNull()
    const first = entry.draftPayload!(lang)
    expect(first).toEqual({ url: '' })
    expect(entry.draftPayload!(lang)).toEqual({ url: '' })
    expect(entry.draftPayload!(lang)).not.toBe(first)
  }
  expect('AnswerResult' in entry).toBe(false)
  expect('check' in entry).toBe(false)
  expect('answerBody' in entry).toBe(false)

  // and the picker lists it in "Material" after "Theory"
  openPage([])
  const list = await addPick()
  const material = within(list).getByText('Material').closest('li')!
  expect(
    within(material)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual([
    expect.stringMatching(/^Theory/),
    expect.stringMatching(/^Image/),
    expect.stringMatching(/^Audio/),
    expect.stringMatching(/^Video/),
    expect.stringMatching(/^Link/),
    expect.stringMatching(/^Embed/),
    expect.stringMatching(/^Term list/),
  ])
})

test('[web-item-video/R4-S1] The preview box of a saved video follows the typed address', async () => {
  openPage([itemOf('v1', { url: `https://youtu.be/${ID}` })], '?item=v1')
  const field = await address()
  const embed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`
  const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`

  // the frame and the link of the saved address
  expect(frameSrc()).toBe(embed(ID))
  expect(linkHref()).toBe(watch(ID))

  // then those of the new one
  type(field, `https://youtu.be/${OTHER}`)
  await waitFor(() => expect(frameSrc()).toBe(embed(OTHER)))
  expect(linkHref()).toBe(watch(OTHER))

  // then the title above the frame
  type(
    screen.getByRole('textbox', { name: en.items.video.titleLabel }),
    'Past simple',
  )
  await waitFor(() =>
    expect(within(preview()).queryByText('Past simple')).not.toBeNull(),
  )
  expect(
    within(preview())
      .getByText('Past simple')
      .compareDocumentPosition(preview().querySelector('iframe')!),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

  // then only the muted line
  type(field, 'https://vimeo.com/1')
  await waitFor(() =>
    expect(
      within(preview()).queryByText(en.items.video.previewEmpty),
    ).not.toBeNull(),
  )
  expect(frameSrc()).toBeUndefined()
  expect(linkHref()).toBeUndefined()
  expect(within(preview()).queryByText('Past simple')).toBeNull()
  expect(writes).toEqual([])
})

test('[web-item-video/R4-S1] A video draft keeps the shared line until its first Save', async () => {
  openPage([])
  fireEvent.click(
    within(await addPick()).getByRole('button', { name: /^Video/ }),
  )
  type(await address(), `https://youtu.be/${ID}`)
  await new Promise((done) => setTimeout(done, 400))
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(pane().querySelector('iframe')).toBeNull()
  expect(screen.queryByText(en.items.video.previewEmpty)).toBeNull()

  fireEvent.click(
    within(pane()).getByRole('button', { name: en.items.editor.save }),
  )
  await waitFor(() =>
    expect(frameSrc()).toBe(`https://www.youtube-nocookie.com/embed/${ID}`),
  )
  expect(linkHref()).toBe(`https://www.youtube.com/watch?v=${ID}`)
  expect(writes).toEqual([`POST ${itemsPath}`])
})

test('[web-item-video/R4-S5] The outline row', async () => {
  const icon = render(<TVideoIcon />).container.innerHTML
  cleanup()
  openPage([
    itemOf('v1', { url: `https://youtu.be/${ID}`, title: 'Past simple' }),
    itemOf('v2', { url: `https://youtu.be/${ID}` }, 2),
  ])
  const titled = await screen.findByRole('button', {
    name: 'Video, Past simple',
  })
  const untitled = screen.getByRole('button', { name: 'Video, YouTube video' })
  for (const row of [titled, untitled]) {
    expect(row.querySelector('svg')!.outerHTML).toBe(icon)
    expect(within(row).getByText('Video')).toBeTruthy()
  }

  await i18next.changeLanguage('ru')
  await waitFor(() =>
    expect(untitled.textContent).toContain('Видео на\u00a0YouTube'),
  )
  expect(within(untitled).getByText('Видео')).toBeTruthy()
  const text = within(untitled).getByText('Видео на\u00a0YouTube', {
    normalizer: (value) => value,
  })
  expect(rowStyles.draftText).toBeTruthy()
  expect(text.closest(`.${rowStyles.draftText}`)).toBeNull()
  expect(ru.items.video.outline).toBe('Видео на\u00a0YouTube')
})
