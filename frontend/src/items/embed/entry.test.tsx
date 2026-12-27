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
import { TEmbedIcon } from '../../ui/icons'
import { ITEM_TYPES, entryFor } from '../registry'
import { embedEntry } from './entry'
import {
  ACCEPTED,
  APPS,
  HEX,
  OUTER_SPACE,
  REFUSED,
  STUDENT_VIEW,
  WORDWALL,
} from './testUrls'

// The embed entry, its preview box and its outline rows (web-item-embed R1-S1, R3-S6, R3-S7,
// R4-S1, R4-S4, R4-S5).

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
  type: 'embed',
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
  screen.findByRole('textbox', { name: en.items.embed.urlLabel })
const activityTitle = () =>
  screen.getByRole('textbox', { name: en.items.embed.titleLabel })
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const pane = () => screen.getByRole('region', { name: 'Item' })
const preview = () =>
  within(pane()).getByRole('heading', {
    name: en.items.editor.preview.heading,
  }).parentElement!.parentElement!
const frame = () => preview().querySelector('iframe')
const frameSrc = () => frame()?.getAttribute('src')
const linkHref = () => preview().querySelector('a')?.getAttribute('href')
const APPS_SRC = 'https://learningapps.org/watch?app=pn9r7abc5'

test('[web-item-embed/R1-S1] The embed entry', async () => {
  // given the registry, when the entry is read
  const entry = entryFor('embed')!
  expect(entry).toBe(embedEntry)
  expect(ITEM_TYPES).toHaveLength(20)
  expect(ITEM_TYPES[13]).toBe(entry)
  expect(ITEM_TYPES[11].code).toBe('video')
  expect(ITEM_TYPES[12].code).toBe('link')

  // then its names and icon are the catalogue's
  expect(entry.names).toEqual({
    short: 'items.types.embed.short',
    full: 'items.types.embed.full',
    description: 'items.types.embed.description',
  })
  expect(Object.values(entry.names).map((key) => i18next.t(key))).toEqual([
    'Embed',
    'Embed',
    'A Wordwall game or a LearningApps app inside the lesson.',
  ])
  expect([
    ru.items.types.embed.short,
    ru.items.types.embed.full,
    ru.items.types.embed.description,
  ]).toEqual([
    'Вставка',
    'Вставка',
    'Игра Wordwall или приложение LearningApps внутри урока.',
  ])
  expect(entry.icon).toBe('tEmbed')

  // and a pick has no payload: a new draft object each time
  for (const lang of ['en', 'ru']) {
    expect(entry.initialPayload(lang)).toBeNull()
    const first = entry.draftPayload!(lang)
    expect(first).toEqual({ url: '', title: '' })
    expect(entry.draftPayload!(lang)).toEqual({ url: '', title: '' })
    expect(entry.draftPayload!(lang)).not.toBe(first)
  }
  expect('AnswerResult' in entry).toBe(false)
  expect('check' in entry).toBe(false)
  expect('answerBody' in entry).toBe(false)

  // and the picker lists it in "Material" after "Link"
  openPage([])
  const material = within(await addPick())
    .getByText('Material')
    .closest('li')!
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

test("[web-item-embed/R3-S6] `project` follows the backend's student view for every accepted url", () => {
  const titles = ['Board', 'Board', 'Board', 'Board', '  Урок «Ё»  ', 'Board']
  const cases = [
    ...STUDENT_VIEW.map((each, at) => [...each, titles[at]] as const),
    // item-embed/R1-S9
    [`${WORDWALL}?themeId=1`, 'wordwall', HEX, 'Past simple'] as const,
    [APPS, 'learningapps', 'pn9r7abc5', 'Падежи'] as const,
    ...ACCEPTED.map((each) => [...each, 'Ok'] as const),
  ]
  for (const [url, provider, embedId, title] of cases) {
    // `toStrictEqual`: the three keys and no `url`
    expect(embedEntry.project!({ url, title }), url).toStrictEqual({
      provider,
      embedId,
      title,
    })
  }
})

test('[web-item-embed/R3-S7] `project` gives no game for what the backend refuses and never throws', () => {
  const project = (payload: unknown) =>
    embedEntry.project!(payload as { url: string; title: string })
  const long = [`${WORDWALL}?x=`, `${APPS}&x=`].map((url) =>
    url.padEnd(2001, 'a'),
  )
  // 2000 characters is still a game, so the long ones fail by their length alone
  for (const url of long) {
    expect(project({ url: url.slice(0, 2000), title: 'Ok' })).toHaveProperty(
      'embedId',
    )
  }
  for (const url of [...REFUSED, ...OUTER_SPACE, ...long, '']) {
    expect(project({ url, title: 'Ok' }), url).toStrictEqual({ title: 'Ok' })
  }
  for (const payload of [{}, null, [], { url: 5 }]) {
    expect(project(payload)).toStrictEqual({})
  }
  // and a blank or non-string title gives no `title` key
  for (const title of ['', '   ', null, 5]) {
    expect(project({ url: APPS, title }), String(title)).toStrictEqual({
      provider: 'learningapps',
      embedId: 'pn9r7abc5',
    })
  }
})

test('[web-item-embed/R4-S1] The preview box of a saved item follows the typed address', async () => {
  openPage([itemOf('v1', { url: WORDWALL, title: 'Past simple' })], '?item=v1')
  const field = await address()
  const shown = () => ({
    title: preview().querySelector('p')?.textContent,
    src: frameSrc(),
    href: linkHref(),
  })

  // the title, the frame and the link of the saved address
  expect(shown()).toEqual({
    title: 'Past simple',
    src: WORDWALL,
    href: WORDWALL,
  })

  // then those of the new one
  type(field, APPS)
  await waitFor(() => expect(frameSrc()).toBe(APPS_SRC))
  expect(shown()).toEqual({
    title: 'Past simple',
    src: APPS_SRC,
    href: APPS_SRC,
  })

  // then the new title, above the frame
  type(activityTitle(), 'Cases')
  await waitFor(() => expect(frame()!.getAttribute('title')).toBe('Cases'))
  expect(shown().title).toBe('Cases')
  expect(preview().querySelector('p')!.compareDocumentPosition(frame()!)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )

  // then only the muted line
  type(field, 'https://miro.com/1')
  await waitFor(() =>
    expect(
      within(preview()).queryByText(en.items.embed.previewEmpty),
    ).not.toBeNull(),
  )
  expect(frame()).toBeNull()
  expect(linkHref()).toBeUndefined()
  expect(within(preview()).queryByText('Cases')).toBeNull()
  expect(writes).toEqual([])
})

test('[web-item-embed/R4-S1] A draft keeps the shared line until its first Save', async () => {
  openPage([])
  fireEvent.click(
    within(await addPick()).getByRole('button', { name: /^Embed/ }),
  )
  type(await address(), APPS)
  type(activityTitle(), 'Cases')
  await new Promise((done) => setTimeout(done, 400))
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(pane().querySelector('iframe')).toBeNull()
  expect(screen.queryByText(en.items.embed.previewEmpty)).toBeNull()
  expect(writes).toEqual([])

  fireEvent.click(
    within(pane()).getByRole('button', { name: en.items.editor.save }),
  )
  await waitFor(() => expect(frameSrc()).toBe(APPS_SRC))
  expect(linkHref()).toBe(APPS_SRC)
  expect(writes).toEqual([`POST ${itemsPath}`])
})

test.each(['en', 'ru'])(
  '[web-item-embed/R4-S4] `outlineText` gives the title and the provider, UI language %s',
  async (ui) => {
    await i18next.changeLanguage(ui)
    const text = (payload: unknown) =>
      embedEntry.outlineText(payload as { url: string; title: string })
    const cases: Array<[unknown, string]> = [
      [{ url: WORDWALL, title: 'Past simple' }, 'Past simple (Wordwall)'],
      [{ url: WORDWALL, title: '\n\nsecond line' }, 'second line (Wordwall)'],
      [{ url: WORDWALL, title: '' }, 'Wordwall'],
      [{ url: WORDWALL, title: '   ' }, 'Wordwall'],
      [{ url: WORDWALL, title: 5 }, 'Wordwall'],
      [{ url: APPS, title: 'Падежи' }, 'Падежи (LearningApps)'],
      [{ url: 'https://miro.com/1', title: 'Past simple' }, 'Past simple'],
      [{ url: '', title: '' }, ''],
      [{}, ''],
      [null, ''],
    ]
    for (const [payload, expected] of cases) {
      expect(text(payload), JSON.stringify(payload)).toBe(expected)
    }
  },
)

test('[web-item-embed/R4-S5] The outline row', async () => {
  const icon = render(<TEmbedIcon />).container.innerHTML
  cleanup()
  openPage([
    // the item's own title is not read
    {
      ...itemOf('v1', { url: WORDWALL, title: 'Past simple' }),
      title: 'Own title',
    },
    itemOf('v2', { url: APPS, title: '' }, 2),
    itemOf('v3', { url: 'https://miro.com/1', title: 'A board' }, 3),
    itemOf('v4', { url: '', title: '' }, 4),
  ])
  const names = (short: string) => [
    `${short}, Past simple (Wordwall)`,
    `${short}, LearningApps`,
    `${short}, A board`,
    short,
  ]
  const check = async (short: string) => {
    for (const name of names(short)) {
      const row = await screen.findByRole('button', { name })
      expect(row.querySelector('svg')!.outerHTML).toBe(icon)
      expect(within(row).getByText(short)).toBeTruthy()
      expect(row.querySelector(`.${rowStyles.draftText}`)).toBeNull()
    }
  }
  expect(rowStyles.draftText).toBeTruthy()
  await check('Embed')
  await i18next.changeLanguage('ru')
  await check('Вставка')
})
