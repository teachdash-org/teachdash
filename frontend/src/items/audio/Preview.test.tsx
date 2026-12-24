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
import { TAudioIcon } from '../../ui/icons'

// The preview box and the outline rows of the audio item on the lesson page (web-item-audio
// R4-S3, R4-S4). The box shows the View over `project(payload)`; a payload with no usable
// file is the one muted line.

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

const F1 = '2f6c1c1e-6b0e-4a3b-9d8e-0a1b2c3d4e5f'
const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
  })
const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
const itemOf = (id: string, payload: unknown, position = 1) => ({
  id,
  type: 'audio',
  title: null,
  payload,
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

function openPage(items: unknown[], query = '', course = 'en') {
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
      instructionLanguage: course,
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
  vi.stubGlobal('fetch', (url: string) => {
    const path = String(url).replace('/api/', '')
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

const pane = () => screen.getByRole('region', { name: 'Item' })
const preview = () =>
  within(pane()).getByRole('heading', { name: en.items.editor.preview.heading })
    .parentElement!.parentElement!

test.each([
  { name: '{}', payload: {} },
  {
    name: 'a malformed id',
    payload: { mediaId: 'not-an-id', script: 'Hello' },
  },
  {
    name: 'an upper-case id',
    payload: { mediaId: F1.toUpperCase(), script: 'Hello' },
  },
  { name: 'an id with a slash', payload: { mediaId: `${F1}/../x` } },
])(
  '[web-item-audio/R4-S3] A payload with no usable file shows one muted line in the box, $name',
  async ({ payload }) => {
    for (const ui of ['en', 'ru'] as const) {
      // given a saved item with no usable file
      await i18next.changeLanguage(ui)
      openPage([itemOf('i1', payload)], '?item=i1')
      const heading = await screen.findByRole('heading', {
        name: (ui === 'en' ? en : ru).items.editor.preview.heading,
      })

      // then the box has the muted line in the UI language, no player and no transcript
      const box = within(heading.parentElement!.parentElement!)
      const line = box.getByText(
        (ui === 'en' ? en : ru).items.audio.previewEmpty,
      )
      expect(line.tagName).toBe('P')
      expect(line.getAttribute('lang')).toBe(ui)
      expect(line.className).toMatch(/empty/)
      expect(
        line.parentElement!.querySelector('audio, details, summary, button'),
      ).toBeNull()
      cleanup()
    }
  },
)

test('[web-item-audio/R4-S3] The box of an item with a file shows the player and the closed transcript', async () => {
  // given a saved item with a file and a script
  openPage([itemOf('i1', { mediaId: F1, script: 'Hello there' })], '?item=i1')
  await screen.findByRole('region', { name: 'Item' })
  await waitFor(() => expect(preview().querySelector('audio')).not.toBeNull())

  // then the box has the player on the file and the transcript row, closed
  const view = within(preview())
  expect(preview().querySelector('audio')?.getAttribute('src')).toBe(
    `/api/media/${F1}`,
  )
  const details = preview().querySelector('details')!
  expect(details.open).toBe(false)
  expect(view.getByText(en.items.audio.transcript).tagName).toBe('SUMMARY')
  expect(view.queryByText(en.items.audio.previewEmpty)).toBeNull()
})

const LONG = `${'long line '.repeat(30)}end`

test.each([
  { ui: 'en', type: 'Audio' },
  { ui: 'ru', type: 'Аудио' },
])(
  '[web-item-audio/R4-S4] The outline row shows the first script line, else the type name alone, UI $ui',
  async ({ ui, type }) => {
    // given stored items with a script with a leading blank line, a hidden script, a blank
    // script, no script and a long first line
    await i18next.changeLanguage(ui)
    openPage([
      itemOf(
        'i1',
        { mediaId: F1, script: '\n**Clerk:** Good morning.\nSecond line' },
        1,
      ),
      itemOf(
        'i2',
        { mediaId: F1, script: 'Secret line', scriptHidden: true },
        2,
      ),
      itemOf('i3', { mediaId: F1, script: '  \n ' }, 3),
      itemOf('i4', { mediaId: F1 }, 4),
      itemOf('i5', { mediaId: F1, script: LONG }, 5),
    ])

    // then each row's name is the type, a comma and the text, or the type alone
    const names = [
      `${type}, **Clerk:** Good morning.`,
      `${type}, Secret line`,
      type,
      type,
      `${type}, ${LONG}`,
    ]
    await screen.findByRole('button', { name: names[0] })
    const rows = [0, 1, 2, 3, 4].map((at) =>
      document.querySelector<HTMLElement>(`[data-item-id="i${at + 1}"]`)!,
    )
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual(names)

    // and each row has the icon, and its text is not the draft style
    const icon = render(<TAudioIcon />).container.innerHTML
    for (const row of rows) {
      expect(row.querySelector('svg')!.outerHTML).toBe(icon)
      expect(within(row).getByText(type)).toBeTruthy()
    }
    expect(rowStyles.draftText).toBeTruthy()
    for (const [at, text] of [
      [0, '**Clerk:** Good morning.'],
      [1, 'Secret line'],
      [4, LONG],
    ] as const) {
      const shown = within(rows[at]).getByText(text)
      expect(shown.closest(`.${rowStyles.draftText}`)).toBeNull()
    }
    // the rows with no text show no text element besides the type name
    expect(rows[2].textContent).toBe(type)
    expect(rows[3].textContent).toBe(type)
  },
)

test('[web-item-audio/R4-S4] The draft row reads the type and "Not saved yet"', async () => {
  openPage([])
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
      'button',
      { name: /^Audio/ },
    ),
  )
  const row = await screen.findByRole('button', {
    name: `Audio, ${en.items.draft.notSaved}`,
  })
  expect(within(row).getByText('Audio')).toBeTruthy()
  expect(row.textContent).toBe(`Audio${en.items.draft.notSaved}`)
})
