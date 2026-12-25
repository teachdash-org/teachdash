import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import { icons } from '../../ui/icons'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES } from '../registry'
import { labelPicturesEntry as entry } from './entry'

const fetchMock = vi.fn()

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const P = 'teacher/courses/c1/lessons/l1/parts'

function backend(items: unknown[]) {
  const all: Record<string, unknown> = {
    me: {
      id: '1',
      name: 'Tess Teacher',
      email: 't@example.com',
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
    [P]: [{ id: 'p1', title: 'Vocabulary', position: 1 }],
    [`${P}/p1/items`]: items,
  }
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      Response.json(
        all[String(url).replace('/api/', '').split('?')[0]] ?? null,
      ),
    ),
  )
}

function open() {
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
      <App />
    </MemoryRouter>,
  )
}

test('[web-item-label-pictures/R1-S1] The registry entry of the type', async () => {
  expect(ITEM_TYPES.indexOf(entry)).toBe(14)
  expect(ITEM_TYPES).toHaveLength(19)
  expect(entry.code).toBe('label-pictures')
  expect(entry.icon).toBe('tLabelPictures')
  expect(icons[entry.icon]).toBeDefined()
  expect(entry.names).toEqual({
    short: 'items.types.labelPictures.short',
    full: 'items.types.labelPictures.full',
    description: 'items.types.labelPictures.description',
  })
  const texts = () =>
    [entry.names.short, entry.names.full, entry.names.description].map((key) =>
      i18next.t(key),
    )
  expect(texts()).toEqual([
    'Labels',
    'Picture labels',
    'The student gives each picture its label.',
  ])
  await i18next.changeLanguage('ru')
  expect(texts()).toEqual([
    'Подписи',
    'Подписи к картинкам',
    'Ученик подписывает каждую картинку.',
  ])
  await i18next.changeLanguage('en')

  for (const lang of ['en', 'ru']) {
    expect(entry.initialPayload(lang)).toBeNull()
  }
  const draft = entry.draftPayload!('en')
  expect(draft).toEqual({ mode: 'type', pictures: [] })
  const again = entry.draftPayload!('en')
  expect(again).not.toBe(draft)
  expect(again.pictures).not.toBe(draft.pictures)
  expect(entry.answerBody).toBeUndefined()
  expect(entry.check).toBeTypeOf('function')
  expect(entry.AnswerResult).toBeTypeOf('function')

  backend([])
  open()
  fireEvent.click(await screen.findByRole('button', { name: 'Add item' }))
  const picker = screen.getByRole('list', { name: 'Item type' })
  const group = within(picker).getByText('Order and match').closest('li')!
  const names = within(group)
    .getAllByRole('button')
    .map((button) => button.textContent)
  const at = (start: string) =>
    names.findIndex((name) => name?.startsWith(start))
  expect(at('Sorting into columns')).toBeGreaterThanOrEqual(0)
  expect(at('Picture labels')).toBe(at('Sorting into columns') + 1)
})

const two = [{ label: 'cat' }, { label: 'dog' }]
const many = (count: number) => [
  { label: 'cat' },
  ...Array.from({ length: count - 1 }, () => ({ label: 'x' })),
]

test('[web-item-label-pictures/R1-S12] The outline row counts the pictures and shows the first label', async () => {
  const text = (pictures: unknown) => entry.outlineText({ pictures })
  expect([two, many(5), many(21)].map(text)).toEqual([
    '2 pictures: cat',
    '5 pictures: cat',
    '21 pictures: cat',
  ])
  expect(text([{ label: '' }, { label: 'dog' }])).toBe('2 pictures')
  for (const payload of [null, {}, { pictures: 5 }, { pictures: [] }, 'x']) {
    expect(entry.outlineText(payload as never)).toBe('')
  }
  await i18next.changeLanguage('ru')
  expect([two, many(5), many(21)].map(text)).toEqual([
    '2 картинки: cat',
    '5 картинок: cat',
    '21 картинка: cat',
  ])
  await i18next.changeLanguage('en')

  const long = 'cat '.repeat(25).trim()
  for (const ui of ['en', 'ru']) {
    await i18next.changeLanguage(ui)
    backend([
      {
        id: 'l',
        type: 'label-pictures',
        title: null,
        payload: { mode: 'type', pictures: [{ label: long }, { label: 'b' }] },
        position: 1,
        version: 1,
        createdAt: '',
        updatedAt: '',
      },
    ])
    open()
    const short = ui === 'en' ? 'Labels' : 'Подписи'
    const count = ui === 'en' ? '2 pictures' : '2 картинки'
    const row = await screen.findByRole('button', {
      name: `${short}, ${count}: ${long}`,
    })
    expect(row.querySelector('svg')).not.toBeNull()
    expect(row.textContent).toContain(short)
    expect(row.textContent).toContain(`${count}: ${long}`)
    cleanup()
  }
  const css = readFileSync(
    `${import.meta.dirname}/../../ui/ItemRows.module.css`,
    'utf8',
  )
  expect(css).not.toMatch(/line-clamp|text-overflow|nowrap;\s*overflow/)
})
