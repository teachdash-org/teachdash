import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { catalogueRowOf } from '../catalogue'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
  type PayloadErrors,
} from '../registry'
import { MatchingEditor, type MatchingPayload } from './Editor'
import styles from './Editor.module.css'
import buttonStyles from '../../ui/Button.module.css'

// The matching Editor over a test registry (web-item-matching R1, R2, R7 and R8): the lesson
// page with the backend answered by `fetch` stubs. The entry is registered by a later slice, so the tests
// give the page a test entry whose Editor is the one under test, through `ItemTypesContext`.

const fetchMock = vi.fn()

const emitted: MatchingPayload[] = []
const checks: (PayloadErrors | null | undefined)[] = []

// The Editor with a spy on `onChange` and on the result of the registered check.
function SpiedEditor(props: EditorProps<MatchingPayload>) {
  return (
    <MatchingEditor
      {...props}
      onChange={(payload) => {
        emitted.push(payload)
        props.onChange(payload)
      }}
      registerCheck={(check) =>
        props.registerCheck(
          check
            ? () => {
                const found = check()
                checks.push(found)
                return found
              }
            : null,
        )
      }
    />
  )
}

const row = catalogueRowOf('matching')
const testEntry: AnyItemTypeEntry = {
  code: row.code,
  names: row.names,
  icon: row.icon,
  initialPayload: () => null,
  draftPayload: () => ({
    pairs: [
      { left: '', right: '' },
      { left: '', right: '' },
    ],
  }),
  outlineText: () => '',
  Editor: SpiedEditor,
  project: (payload: unknown) => payload,
  View: () => null,
}
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== row.code),
  testEntry,
]

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
  emitted.length = 0
  checks.length = 0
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
const invalid = (errors: { field: string; code: string }[]) =>
  new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
type Pair = { left: string; right: string }
const pair = (left: string, right: string): Pair => ({ left, right })
const NBSP = '\u00a0'

function itemOf(payload: unknown, version = 1) {
  return {
    id: 'm1',
    type: 'matching',
    title: null,
    payload,
    position: 1,
    version,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

type Route = (init?: RequestInit) => Response | Promise<Response>
const bodies: unknown[] = []

function backend(
  items: unknown[],
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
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
        targetLanguage,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    [`GET ${itemsPath}`]: () => json(items),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (init?.method && init.method !== 'GET' && init.body) {
      bodies.push(JSON.parse(String(init.body)))
    }
    const handler = all[key]
    return Promise.resolve(handler ? handler(init) : problem(404, 'NOT_FOUND'))
  })
  bodies.length = 0
}

// A Save that succeeds with the payload it was sent.
const savesAs: Route = (init) =>
  json(itemOf(JSON.parse(String(init?.body)).payload, 2))
const patch = `PATCH ${itemsPath}/m1`

const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .map(
      ([url, init]) =>
        `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`,
    )
    .filter((call) => !call.startsWith('GET '))

function open(query: string) {
  return render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const bundle = () => (i18next.language === 'ru' ? ru : en)
const group = () =>
  screen.getByRole('group', { name: bundle().items.matching.label })
const nameOf = (side: 'left' | 'right', number: number) =>
  i18next.t(`items.matching.${side}Name`, { number })
const input = (side: 'left' | 'right', number: number) =>
  screen.getByRole('textbox', {
    name: nameOf(side, number),
  }) as HTMLInputElement
const button = (name: string | RegExp) =>
  within(pane()).getByRole('button', { name }) as HTMLButtonElement
const saveButton = () => button(bundle().items.editor.save)
const discardButton = () => button(bundle().items.editor.discard)
const addButton = () => button(bundle().items.matching.add)
const removeButtons = () =>
  within(pane()).getAllByRole('button', {
    name: new RegExp(`^${bundle().items.matching.remove}`),
  }) as HTMLButtonElement[]
const note = () =>
  saveButton().closest('footer')!.lastElementChild as HTMLElement
const rowItems = () =>
  Array.from(group().querySelectorAll('ol > li')) as HTMLLIElement[]
const texts = () =>
  rowItems().map((item) => {
    const [left, right] = Array.from(item.querySelectorAll('input'))
    return [left.value, right.value]
  })
const counter = () => {
  const element = within(group()).getByText(
    new RegExp(`^${bundle() === ru ? 'Пар' : 'Pairs'}: \\d+ `),
  )
  return element as HTMLElement
}
const type = (side: 'left' | 'right', number: number, value: string) =>
  fireEvent.change(input(side, number), { target: { value } })
const title = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.editor.titleLabel,
  }) as HTMLInputElement
const touch = () => fireEvent.change(title(), { target: { value: 'Words' } })

// The message of an input: the text of the element its `aria-describedby` names.
const messageOf = (side: 'left' | 'right', number: number) => {
  const id = input(side, number).getAttribute('aria-describedby')
  return id ? document.getElementById(id)!.textContent : null
}
// The inputs marked invalid, as "left 1" and "right 3", in document order.
const marked = () =>
  Array.from(group().querySelectorAll('ol > li')).flatMap((item, index) =>
    (['left', 'right'] as const).flatMap((side, at) =>
      item.querySelectorAll('input')[at].getAttribute('aria-invalid') === 'true'
        ? [`${side} ${index + 1}`]
        : [],
    ),
  )
const listMessages = () =>
  Array.from(group().querySelectorAll(':scope > div > ul > li')).map(
    (li) => li.textContent,
  )
const banner = () => within(pane()).queryByRole('alert')

async function openItem(
  payload: unknown,
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
  backend([itemOf(payload)], routes, targetLanguage)
  open('?item=m1')
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: bundle().items.matching.label })
}

const openSaved = (
  pairs: unknown,
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) => openItem({ pairs }, routes, targetLanguage)

async function openDraft() {
  backend([])
  open('')
  fireEvent.click(
    await screen.findByRole('button', { name: bundle().items.add }),
  )
  fireEvent.click(
    within(
      screen.getByRole('list', { name: bundle().items.picker.label }),
    ).getByRole('button', {
      name: new RegExp(bundle().items.types.matching.full),
    }),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: bundle().items.matching.label })
}

// Presses "Save" with the focus on it, as a click does.
async function press() {
  saveButton().focus()
  fireEvent.click(saveButton())
}

const three = [
  pair('apple', 'яблоко'),
  pair('dog', 'собака'),
  pair('house', 'дом'),
]
const threeRu = [pair('Москва', 'Russia'), pair('Париж', 'France')]

test.each([
  {
    ui: 'en',
    target: null,
    pairs: three,
    hint: 'Each row is one pair. Students see the left items in this order and the right items shuffled. Use 2 to 25 pairs. Left items can have up to 100 characters, right items up to 500.',
    names: [
      ['Pair 1, left item', 'Pair 1, right item'],
      ['Pair 2, left item', 'Pair 2, right item'],
      ['Pair 3, left item', 'Pair 3, right item'],
    ],
    up: 'Up: Pair 1',
    down: 'Down: Pair 1',
    remove: 'Remove pair: apple',
    removeBlank: 'Remove pair: Pair 2',
    tooltip: 'Remove pair',
    add: 'Add pair',
    count: 'Pairs: 3 of 25',
    label: 'Pairs',
  },
  {
    ui: 'ru',
    target: 'ru',
    pairs: threeRu,
    hint: `Каждая строка задаёт одну пару. Ученики видят левые элементы в этом порядке, а правые перемешанными. Нужно от 2 до 25${NBSP}пар. В левом элементе не больше 100${NBSP}символов, в правом не больше 500.`,
    names: [
      ['Пара 1, левый элемент', 'Пара 1, правый элемент'],
      ['Пара 2, левый элемент', 'Пара 2, правый элемент'],
    ],
    up: 'Вверх: Пара 1',
    down: 'Вниз: Пара 1',
    remove: 'Удалить пару: Москва',
    removeBlank: 'Удалить пару: Пара 2',
    tooltip: 'Удалить пару',
    add: 'Добавить пару',
    count: `Пар: 2 из${NBSP}25`,
    label: 'Пары',
  },
])(
  '[web-item-matching/R1-S2] The editor is a labelled group of pairs with a hint, named inputs and named buttons, UI language $ui',
  async ({
    ui,
    target,
    pairs,
    hint,
    names,
    up,
    down,
    remove,
    removeBlank,
    tooltip,
    add,
    count,
    label,
  }) => {
    await i18next.changeLanguage(ui)
    await openSaved(pairs, {}, target)

    // the group is named by its legend and described by the hint above the rows
    const named = within(pane()).getByRole('group', { name: label })
    expect(named.tagName).toBe('FIELDSET')
    const hintElement = document.getElementById(
      named.getAttribute('aria-describedby')!,
    )!
    expect(hintElement.textContent).toBe(hint)
    const list = named.querySelector('ol')!
    expect(
      hintElement.compareDocumentPosition(list) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(hintElement.className).toContain(styles.hint)

    // the rows are the items of one ordered list, in the stored order, with named inputs
    const items = Array.from(list.querySelectorAll(':scope > li'))
    expect(items).toHaveLength(pairs.length)
    items.forEach((item, at) => {
      const inputs = Array.from(item.querySelectorAll('input'))
      expect(inputs.map((field) => field.value)).toEqual([
        pairs[at].left,
        pairs[at].right,
      ])
      const accessible = inputs.map((field) =>
        within(item as HTMLElement).getByRole('textbox', {
          name: names[at][inputs.indexOf(field)],
        }),
      )
      expect(accessible).toEqual(inputs)
      for (const field of inputs) {
        expect(field.type).toBe('text')
        expect(field.hasAttribute('maxlength')).toBe(false)
        expect(field.lang).toBe(target ?? 'en')
      }
    })

    // the buttons of a row
    expect(button(up)).toBeTruthy()
    expect(button(down)).toBeTruthy()
    const removeButton = button(remove)
    const tip = removeButton.nextElementSibling!
    expect(tip.textContent).toBe(tooltip)
    expect(tip.getAttribute('aria-hidden')).toBe('true')
    expect(removeButton.hasAttribute('title')).toBe(false)
    expect(removeButton.querySelector('svg')).not.toBeNull()

    // a blank left text names the row by its number
    type('left', 2, '   ')
    expect(button(removeBlank)).toBeTruthy()

    // the Add button with its icon, and the counter after it
    type('left', 2, pairs[1].left)
    const addControl = button(add)
    expect(addControl.querySelector('svg')).not.toBeNull()
    expect(counter().textContent).toBe(count)
    expect(
      addControl.compareDocumentPosition(counter()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // the Title field, the footer and the preview area are those of the Theory editor
    expect(title()).toBeTruthy()
    expect(saveButton()).toBeTruthy()
  },
)

test.each([
  {
    ui: 'en',
    counts: [
      'Pairs: 2 of 25',
      'Pairs: 3 of 25',
      'Pairs: 24 of 25',
      'Pairs: 25 of 25',
    ],
  },
  {
    ui: 'ru',
    counts: [
      `Пар: 2 из${NBSP}25`,
      `Пар: 3 из${NBSP}25`,
      `Пар: 24 из${NBSP}25`,
      `Пар: 25 из${NBSP}25`,
    ],
  },
])(
  '[web-item-matching/R1-S4] The counter follows the rows, Remove stops at 2 pairs and Add at 25, UI language $ui',
  async ({ ui, counts }) => {
    await i18next.changeLanguage(ui)
    await openSaved([pair('a', 'b'), pair('c', 'd')])
    // state A: two pairs
    expect(counter().textContent).toBe(counts[0])
    expect(removeButtons()).toHaveLength(2)
    expect(removeButtons().every((remove) => remove.disabled)).toBe(true)
    expect(addButton().disabled).toBe(false)

    // state B: three pairs
    fireEvent.click(addButton())
    expect(counter().textContent).toBe(counts[1])
    expect(removeButtons().every((remove) => !remove.disabled)).toBe(true)

    // state C: 24 pairs
    while (rowItems().length < 24) fireEvent.click(addButton())
    expect(counter().textContent).toBe(counts[2])
    expect(addButton().disabled).toBe(false)
    const lookAtC = counter().className

    // state D: 25 pairs, in the same look, Add natively disabled, every Remove enabled
    fireEvent.click(addButton())
    expect(counter().textContent).toBe(counts[3])
    expect(counter().className).toBe(lookAtC)
    expect(addButton().disabled).toBe(true)
    expect(removeButtons().every((remove) => !remove.disabled)).toBe(true)
    const emittedAtMax = emitted.length
    fireEvent.click(addButton())
    fireEvent.keyDown(addButton(), { key: 'Enter' })
    expect(rowItems()).toHaveLength(25)
    expect(emitted).toHaveLength(emittedAtMax)

    // state E: one removed, Add enabled again
    fireEvent.click(removeButtons()[0])
    expect(counter().textContent).toBe(counts[2])
    expect(addButton().disabled).toBe(false)

    // tabular figures, no live region, no role, nothing announced
    expect(counter().className).toContain(styles.counter)
    expect(counter().hasAttribute('role')).toBe(false)
    expect(counter().closest('[aria-live], [role="status"]')).toBeNull()
    expect(writes()).toEqual([])
  },
  // 23 rows are added one click at a time, each a render of the whole list and several
  // accessible-name lookups: 5.1 to 5.8 s here under a machine load of 30 or more (10 cores),
  // over the 5 s default.
  30_000,
)

test('[web-item-matching/R1-S5] Typing emits the pairs as typed, mounting emits nothing', async () => {
  await openSaved(three)
  // the mount emits nothing and the note reads "Saved" with "Discard" disabled
  expect(emitted).toEqual([])
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  type('left', 1, 'apples')
  expect(emitted).toHaveLength(1)
  expect(emitted[0]).toEqual({
    pairs: [
      pair('apples', 'яблоко'),
      pair('dog', 'собака'),
      pair('house', 'дом'),
    ],
  })
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  type('left', 1, 'apple')
  expect(emitted).toHaveLength(2)
  expect(emitted[1]).toEqual({ pairs: three })
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  // each change calls `onChange` once, whatever it does to the text
  type('left', 1, '')
  expect(emitted).toHaveLength(3)
  type('left', 1, 'go ')
  type('left', 2, '')
  type('left', 2, 'Go')
  type('left', 3, '')
  type('left', 3, 'go')
  type('right', 1, 'go')
  expect(emitted).toHaveLength(9)
  // as typed: a trailing space, three different lefts, a left equal to a right, no row
  // dropped or reordered
  expect(emitted.at(-1)).toEqual({
    pairs: [pair('go ', 'go'), pair('Go', 'собака'), pair('go', 'дом')],
  })
  expect(texts()).toEqual([
    ['go ', 'go'],
    ['Go', 'собака'],
    ['go', 'дом'],
  ])
  expect(writes()).toEqual([])
})

test('[web-item-matching/R1-S6] "Add pair" appends an empty row and focuses its left input', async () => {
  await openSaved([pair('a', 'b'), pair('c', 'd')])
  fireEvent.click(addButton())
  expect(rowItems()).toHaveLength(3)
  expect(input('left', 3).value).toBe('')
  expect(input('right', 3).value).toBe('')
  expect(emitted).toHaveLength(1)
  expect(emitted[0]).toEqual({
    pairs: [pair('a', 'b'), pair('c', 'd'), pair('', '')],
  })
  expect(counter().textContent).toBe('Pairs: 3 of 25')
  expect(document.activeElement).toBe(input('left', 3))
  expect(document.activeElement).not.toBe(document.body)
  expect(writes()).toEqual([])
})

test.each([{ ui: 'en' }, { ui: 'ru' }])(
  '[web-item-matching/R1-S7] "Remove pair" removes its row and puts focus on a named control, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved([
      pair('apple', 'яблоко'),
      pair('dog', 'собака'),
      pair('house', 'дом'),
      pair('tree', 'дерево'),
    ])
    const remove = (text: string) =>
      button(`${bundle().items.matching.remove}: ${text}`)

    fireEvent.click(remove('dog'))
    expect(texts().map(([left]) => left)).toEqual(['apple', 'house', 'tree'])
    expect(emitted).toHaveLength(1)
    expect(emitted[0]).toEqual({
      pairs: [
        pair('apple', 'яблоко'),
        pair('house', 'дом'),
        pair('tree', 'дерево'),
      ],
    })
    expect(counter().textContent).toBe(
      ui === 'ru' ? `Пар: 3 из${NBSP}25` : 'Pairs: 3 of 25',
    )
    // the left input of the row that took the place, holding "house"
    expect(document.activeElement).toBe(input('left', 2))
    expect((document.activeElement as HTMLInputElement).value).toBe('house')

    // the last row: focus on the row before it
    fireEvent.click(remove('tree'))
    expect(texts().map(([left]) => left)).toEqual(['apple', 'house'])
    expect(document.activeElement).toBe(input('left', 2))
    expect((document.activeElement as HTMLInputElement).value).toBe('house')

    // at two pairs every Remove is disabled and a press does nothing
    expect(removeButtons().every((button) => button.disabled)).toBe(true)
    fireEvent.click(removeButtons()[0])
    expect(texts()).toHaveLength(2)
    expect(emitted).toHaveLength(2)

    // no confirmation, no request, focus never on <body>
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(writes()).toEqual([])
    expect(document.activeElement).not.toBe(document.body)
    expect(input('left', 2)).toBeTruthy()
  },
)

const lefts = () => texts().map(([left]) => left)
const moveWords = {
  en: { up: 'Up', down: 'Down' },
  ru: { up: 'Вверх', down: 'Вниз' },
}

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-matching/R1-S8] "Up" and "Down" move a row and focus follows it, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    const move = (way: 'up' | 'down', number: number) =>
      button(
        `${moveWords[ui][way]}: ${i18next.t('items.matching.pairName', { number })}`,
      )
    await openSaved(three)

    fireEvent.click(move('down', 1))
    expect(lefts()).toEqual(['dog', 'apple', 'house'])
    expect(emitted).toHaveLength(1)
    // the moved row's own Down, now named for its new position
    expect(document.activeElement).toBe(move('down', 2))
    expect(move('up', 1).disabled).toBe(true)
    expect(move('down', 3).disabled).toBe(true)

    // to the last position: its Up
    fireEvent.click(move('down', 2))
    expect(lefts()).toEqual(['dog', 'house', 'apple'])
    expect(document.activeElement).toBe(move('up', 3))
    expect(move('down', 3).disabled).toBe(true)

    // any other move keeps the same button of the moved row
    fireEvent.click(move('up', 3))
    expect(lefts()).toEqual(['dog', 'apple', 'house'])
    expect(document.activeElement).toBe(move('up', 2))
    expect(emitted).toHaveLength(3)

    // the values typed in a row stay with it
    expect(texts()).toEqual([
      ['dog', 'собака'],
      ['apple', 'яблоко'],
      ['house', 'дом'],
    ])
    cleanup()

    // a fresh list: Up twice, the second brings the row to the first position
    emitted.length = 0
    await openSaved(three)
    fireEvent.click(move('up', 3))
    expect(lefts()).toEqual(['apple', 'house', 'dog'])
    expect(document.activeElement).toBe(move('up', 2))
    fireEvent.click(move('up', 2))
    expect(lefts()).toEqual(['house', 'apple', 'dog'])
    expect(document.activeElement).toBe(move('down', 1))
    expect(move('up', 1).disabled).toBe(true)
    expect(document.activeElement).not.toBe(document.body)
    expect(writes()).toEqual([])
  },
)

test('[web-item-matching/R1-S9] The rows keep the typed text, the caret and the focus while typing and after a Save', async () => {
  await openSaved([pair('apple', 'яблоко'), pair('dog', 'собака')], {
    [patch]: savesAs,
  })
  type('left', 2, 'dogs')
  const field = input('left', 2)
  field.focus()
  type('left', 2, 'dogxs')
  // the caret in the middle of the text, as a person leaves it
  field.setSelectionRange(2, 2)
  expect(input('left', 2)).toBe(field)
  expect(document.activeElement).toBe(field)
  // a render of the Editor over the new payload does not rewrite the input
  type('left', 1, 'apples')
  expect(input('left', 2)).toBe(field)
  expect(document.activeElement).toBe(field)
  expect(field.selectionStart).toBe(2)

  await press()
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(writes()).toEqual([patch])
  expect(input('left', 2)).toBe(field)
  expect(field.value).toBe('dogxs')
  expect(field.selectionStart).toBe(2)
})

test('[web-item-matching/R1-S9] "Discard changes" shows the saved pairs and the messages of an earlier Save are gone', async () => {
  await openSaved([pair('apple', 'яблоко'), pair('dog', 'собака')])
  type('left', 1, '')
  await press()
  await waitFor(() => expect(marked()).toEqual(['left 1']))
  fireEvent.click(discardButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(texts()[0]).toEqual(['apple', 'яблоко']))
  expect(texts()).toEqual([
    ['apple', 'яблоко'],
    ['dog', 'собака'],
  ])
  expect(marked()).toEqual([])
  expect(messageOf('left', 1)).toBeNull()
})

test('[web-item-matching/R1-S9] A payload with the same number of pairs and other texts rewrites the texts and leaves the focused input mounted', () => {
  const props = (pairs: Pair[]) => (
    <MatchingEditor
      payload={{ pairs }}
      onChange={() => {}}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
  const view = render(props([pair('apple', 'яблоко'), pair('dog', 'собака')]))
  const field = input('left', 2)
  field.focus()
  expect(document.activeElement).toBe(field)

  // another tab saved other texts: the list reload brings a payload of the same size
  view.rerender(props([pair('cat', 'кошка'), pair('fox', 'лиса')]))

  expect(texts()).toEqual([
    ['cat', 'кошка'],
    ['fox', 'лиса'],
  ])
  expect(input('left', 2)).toBe(field)
  expect(document.activeElement).toBe(field)
})

test('[web-item-matching/R1-S9] "Load saved version" shows the saved pairs', async () => {
  await openSaved([pair('apple', 'яблоко'), pair('dog', 'собака')], {
    [patch]: () => problem(409, 'VERSION_CONFLICT'),
    [`GET ${itemsPath}`]: () =>
      json([itemOf({ pairs: [pair('cat', 'кошка'), pair('fox', 'лиса')] }, 4)]),
  })
  type('left', 1, 'apples')
  await press()
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(lefts()).toEqual(['cat', 'fox']))
  expect(texts()[0][1]).toBe('кошка')
})

const U1F = String.fromCharCode(0x1f)
const m = {
  en: {
    left: 'Enter the left item.',
    right: 'Enter the right item.',
    leftDup:
      'This left item repeats an earlier one. Each left item must differ.',
    rightDup:
      'This right item repeats an earlier one. Each right item must differ.',
    tooFew: 'Add at least 2 pairs.',
    tooMany: 'Use at most 25 pairs.',
    leftLong: 'The left item is longer than 100 characters. Shorten it.',
    rightLong: 'The right item is longer than 500 characters. Shorten it.',
  },
  ru: {
    left: 'Введите левый элемент.',
    right: 'Введите правый элемент.',
    leftDup:
      'Этот левый элемент уже есть выше. Левые элементы не должны повторяться.',
    rightDup:
      'Этот правый элемент уже есть выше. Правые элементы не должны повторяться.',
    tooFew: `Добавьте не меньше 2${NBSP}пар.`,
    tooMany: `Допускается не больше 25${NBSP}пар.`,
    leftLong: `Левый элемент длиннее 100${NBSP}символов. Сократите его.`,
    rightLong: `Правый элемент длиннее 500${NBSP}символов. Сократите его.`,
  },
}

// Every typed text of a draft, one row after the other.
function fill(pairs: Pair[]) {
  while (rowItems().length < pairs.length) fireEvent.click(addButton())
  pairs.forEach(({ left, right }, at) => {
    type('left', at + 1, left)
    type('right', at + 1, right)
  })
}

test.each([
  {
    run: 'the untouched draft',
    ui: 'en' as const,
    draft: true,
    pairs: [pair('', ''), pair('', '')],
    keys: {
      'payload.pairs[0].left': ['REQUIRED'],
      'payload.pairs[0].right': ['REQUIRED'],
      'payload.pairs[1].left': ['REQUIRED'],
      'payload.pairs[1].right': ['REQUIRED'],
    },
    shown: [
      ['left 1', 'left'],
      ['right 1', 'right'],
      ['left 2', 'left'],
      ['right 2', 'right'],
    ],
  },
  {
    run: 'a draft with a blank and an empty left',
    ui: 'en' as const,
    draft: true,
    pairs: [pair('', 'x'), pair('   ', 'y')],
    keys: {
      'payload.pairs[0].left': ['REQUIRED'],
      'payload.pairs[1].left': ['REQUIRED'],
    },
    shown: [
      ['left 1', 'left'],
      ['left 2', 'left'],
    ],
  },
  {
    run: 'a saved item with a tab as a right',
    ui: 'en' as const,
    draft: false,
    pairs: [pair('a', 'b'), pair('c', '\t')],
    keys: { 'payload.pairs[1].right': ['REQUIRED'] },
    shown: [['right 2', 'right']],
  },
  {
    run: 'the untouched draft in Russian',
    ui: 'ru' as const,
    draft: true,
    pairs: [pair('', ''), pair('', '')],
    keys: {
      'payload.pairs[0].left': ['REQUIRED'],
      'payload.pairs[0].right': ['REQUIRED'],
      'payload.pairs[1].left': ['REQUIRED'],
      'payload.pairs[1].right': ['REQUIRED'],
    },
    shown: [
      ['left 1', 'left'],
      ['right 1', 'right'],
      ['left 2', 'left'],
      ['right 2', 'right'],
    ],
  },
  {
    run: 'a draft with the unit separator alone as a left',
    ui: 'en' as const,
    draft: true,
    pairs: [pair(U1F, 'x'), pair('y', 'z')],
    keys: { 'payload.pairs[0].left': ['REQUIRED'] },
    shown: [['left 1', 'left']],
  },
])(
  '[web-item-matching/R2-S1] Blank sides stop the Save, with a message under each blank input ($run)',
  async ({ ui, draft, pairs, keys, shown }) => {
    await i18next.changeLanguage(ui)
    if (draft) await openDraft()
    else await openSaved([pair('a', 'b'), pair('c', 'd')])
    if (draft) fill(pairs)
    else {
      type('right', 2, pairs[1].right)
    }
    await press()
    await waitFor(() => expect(marked().length).toBeGreaterThan(0))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(keys)
    expect(marked()).toEqual(shown.map(([at]) => at))
    for (const [at, side] of shown) {
      const number = Number(at.split(' ')[1])
      const field = input(side as 'left' | 'right', number)
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(messageOf(side as 'left' | 'right', number)).toBe(
        m[ui][side as 'left' | 'right'],
      )
      const description = document.getElementById(
        field.getAttribute('aria-describedby')!,
      )!
      expect(description.querySelector('svg')).not.toBeNull()
      expect(description.hasAttribute('role')).toBe(false)
    }
    // focus on the first marked input, no banner (as many marked as keys), the texts stay
    const [first, side] = shown[0]
    expect(document.activeElement).toBe(
      input(side as 'left' | 'right', Number(first.split(' ')[1])),
    )
    expect(banner()).toBeNull()
    if (draft)
      expect(texts()).toEqual(pairs.map(({ left, right }) => [left, right]))
    expect(saveButton().disabled).toBe(false)
    expect(saveButton().textContent).toBe(bundle().items.editor.save)
    expect(note().textContent).toBe(
      draft
        ? bundle().items.draft.notSaved
        : bundle().items.editor.note.unsaved,
    )

    // Enter in a row input submits the form as in the Title field: the same form, whose
    // submission runs the same check
    expect(input('left', 1).form).toBe(title().form)
    expect(saveButton().type).toBe('submit')
    const before = checks.length
    fireEvent.submit(input('left', 1).form!)
    await waitFor(() => expect(checks).toHaveLength(before + 1))
    expect(checks.at(-1)).toEqual(keys)
    expect(writes()).toEqual([])
  },
)

const r2s2 = [
  {
    list: 'a',
    pairs: [pair('go', 'идти'), pair('walk', 'ходить'), pair('go', 'ехать')],
    keys: { 'payload.pairs[2].left': ['INVALID_FORMAT'] },
  },
  {
    list: 'b',
    pairs: [pair('go', 'идти'), pair('walk', 'идти')],
    keys: { 'payload.pairs[1].right': ['INVALID_FORMAT'] },
  },
  {
    list: 'c',
    pairs: [pair('go', 'идти'), pair('go', 'идти')],
    keys: {
      'payload.pairs[1].left': ['INVALID_FORMAT'],
      'payload.pairs[1].right': ['INVALID_FORMAT'],
    },
  },
  {
    list: 'd',
    pairs: [pair('a', 'x'), pair('a', 'y'), pair('a', 'z')],
    keys: {
      'payload.pairs[1].left': ['INVALID_FORMAT'],
      'payload.pairs[2].left': ['INVALID_FORMAT'],
    },
  },
  {
    list: 'e',
    pairs: [pair('a', 'x'), pair('', 'y'), pair('', 'z')],
    keys: {
      'payload.pairs[1].left': ['REQUIRED'],
      'payload.pairs[2].left': ['REQUIRED'],
    },
  },
  {
    list: 'f',
    pairs: [pair('go', 'a'), pair('go', '')],
    keys: {
      'payload.pairs[1].left': ['INVALID_FORMAT'],
      'payload.pairs[1].right': ['REQUIRED'],
    },
  },
]

test.each(
  (['en', 'ru'] as const).flatMap((ui) =>
    r2s2.map((entry) => ({ ui, ...entry })),
  ),
)(
  '[web-item-matching/R2-S2] A repeat on the same side is marked at the later row, and a value with its own error is not compared (list $list, $ui)',
  async ({ ui, pairs, keys }) => {
    await i18next.changeLanguage(ui)
    await openSaved(pairs)
    touch()
    await press()
    await waitFor(() => expect(marked().length).toBeGreaterThan(0))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(keys)
    const expected = Object.entries(keys).map(([path, codes]) => {
      const [, index, side] = /\[(\d+)\]\.(left|right)$/.exec(path)!
      const code = codes[0]
      const text =
        code === 'REQUIRED'
          ? m[ui][side as 'left' | 'right']
          : m[ui][`${side}Dup` as 'leftDup' | 'rightDup']
      return { at: `${side} ${Number(index) + 1}`, text, side, index }
    })
    expect(marked()).toEqual(expected.map(({ at }) => at))
    for (const { text, side, index } of expected) {
      expect(messageOf(side as 'left' | 'right', Number(index) + 1)).toBe(text)
    }
    // never under the earlier of the two inputs
    const unmarked = pairs.flatMap((_, at) =>
      (['left', 'right'] as const)
        .filter((side) => !marked().includes(`${side} ${at + 1}`))
        .map((side) => messageOf(side, at + 1)),
    )
    expect(unmarked.every((message) => message === null)).toBe(true)
  },
)

const r2s3 = [
  {
    list: 'a',
    pairs: [
      pair('Go', 'ёлка'),
      pair('go', 'елка'),
      pair(' go', 'Ёлка'),
      pair('go ', 'Ёлка '),
    ],
  },
  { list: 'b', pairs: [pair('go', 'went'), pair('went', 'go')] },
  { list: 'c', pairs: [pair('no', 'no'), pair('ok', 'ok')] },
  { list: 'd', pairs: [pair('\u00a0', 'a'), pair('b', 'c')] },
  {
    // "e" and U+0301 against the composed "é": two lefts
    list: 'e',
    pairs: [pair('e\u0301', 'e1'), pair('\u00e9', 'e2')],
  },
  {
    // a figure space, a byte-order mark and a narrow no-break space, each alone
    list: 'f',
    pairs: [pair('\u2007', 'a'), pair('\ufeff', 'b'), pair('\u202f', 'c')],
  },
]

test.each(r2s3)(
  '[web-item-matching/R2-S3] Only an exact repeat is a repeat, a left may equal a right, and a no-break space, a figure space and a byte-order mark are not blank (list $list)',
  async ({ pairs }) => {
    await openSaved([pair('x', 'y'), pair('z', 'w')], { [patch]: savesAs })
    fill(pairs)
    await press()
    await waitFor(() => expect(writes()).toEqual([patch]))
    expect(checks.at(-1)).toBeNull()
    await waitFor(() =>
      expect(note().textContent).toBe(en.items.editor.note.saved),
    )
    expect((bodies[0] as { payload: unknown }).payload).toEqual({ pairs })
    expect(marked()).toEqual([])
    expect(banner()).toBeNull()
  },
)

test.each([
  {
    run: 'one pair',
    ui: 'en' as const,
    pairs: [pair('a', 'b')] as unknown,
    code: 'TOO_SHORT',
  },
  { run: 'no pair', ui: 'en' as const, pairs: [] as unknown, code: 'REQUIRED' },
  {
    run: 'one pair, ru',
    ui: 'ru' as const,
    pairs: [pair('a', 'b')] as unknown,
    code: 'TOO_SHORT',
  },
])(
  '[web-item-matching/R2-S4] Fewer than two pairs stop the Save with a message under the Add row and the banner ($run)',
  async ({ ui, pairs, code }) => {
    await i18next.changeLanguage(ui)
    await openSaved(pairs, { [patch]: savesAs })
    touch()
    await press()
    await waitFor(() => expect(listMessages()).toHaveLength(1))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({ 'payload.pairs': [code] })
    expect(listMessages()).toEqual([m[ui].tooFew])
    const item = group().querySelector(':scope > div > ul > li')!
    expect(item.querySelector('svg')).not.toBeNull()
    expect(item.closest('[role="alert"]')).toBeNull()
    expect(marked()).toEqual([])
    // the list stands after the Add row
    expect(
      addButton().compareDocumentPosition(item) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // no input is marked, so the banner is shown, with the focus on "Save"
    expect(banner()!.textContent).toBe(bundle().errors.VALIDATION_FAILED)
    expect(document.activeElement).toBe(saveButton())

    // "Add pair" stays usable: a pair is added and Save pressed again, the list and the
    // banner are gone
    fireEvent.click(addButton())
    if (Array.isArray(pairs) && pairs.length === 0) fireEvent.click(addButton())
    type('left', 1, 'a')
    type('right', 1, 'b')
    if (rowItems().length > 1) {
      type('left', 2, 'c')
      type('right', 2, 'd')
    }
    fireEvent.click(saveButton())
    await waitFor(() => expect(writes()).toEqual([patch]))
    expect(listMessages()).toEqual([])
    expect(banner()).toBeNull()
  },
)

test.each([
  {
    run: 'a null pair and a number',
    pairs: [null, { left: 5, right: 'b' }] as unknown,
    rows: [
      ['', ''],
      ['', 'b'],
    ],
    check: {
      'payload.pairs[0].left': ['REQUIRED'],
      'payload.pairs[0].right': ['REQUIRED'],
      'payload.pairs[1].left': ['REQUIRED'],
    },
    marks: ['left 1', 'right 1', 'left 2'],
  },
  {
    run: 'a string instead of the list',
    pairs: 'x' as unknown,
    rows: [],
    check: { 'payload.pairs': ['REQUIRED'] },
    marks: [],
  },
])(
  '[web-item-matching/R2-S4] A stored payload of another shape opens as empty texts, emits nothing, loops never and stops the Save with the messages ($run)',
  async ({ pairs, rows, check, marks }) => {
    await openSaved(pairs, { [patch]: savesAs })
    // the rows read the payload as empty texts, nothing is emitted by the mount, the item is
    // saved and clean
    expect(texts()).toEqual(rows)
    expect(emitted).toEqual([])
    expect(note().textContent).toBe(en.items.editor.note.saved)
    expect(discardButton().disabled).toBe(true)

    touch()
    await press()
    await waitFor(() => expect(checks).toHaveLength(1))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(check)
    expect(marked()).toEqual(marks)
    if (marks.length > 0) {
      expect(messageOf('left', 1)).toBe(m.en.left)
      expect(messageOf('right', 1)).toBe(m.en.right)
      expect(messageOf('left', 2)).toBe(m.en.left)
    } else {
      expect(listMessages()).toEqual([m.en.tooFew])
    }
    expect(emitted).toEqual([])
  },
)

const where = (side: 'left' | 'right', n: number) => ({ side, n })
const key = (name: string) => (ui: 'en' | 'ru') =>
  (ui === 'ru' ? ru : en).fieldErrors[name as 'REQUIRED']
const r2s5: {
  field: string
  code: string
  at: ReturnType<typeof where> | 'list'
  text: (ui: 'en' | 'ru') => string
}[] = [
  {
    field: 'payload.pairs[1].left',
    code: 'REQUIRED',
    at: where('left', 2),
    text: (ui) => m[ui].left,
  },
  {
    field: 'payload.pairs[2].right',
    code: 'REQUIRED',
    at: where('right', 3),
    text: (ui) => m[ui].right,
  },
  {
    field: 'payload.pairs[0].left',
    code: 'TOO_LONG',
    at: where('left', 1),
    text: (ui) => m[ui].leftLong,
  },
  {
    field: 'payload.pairs[0].right',
    code: 'TOO_LONG',
    at: where('right', 1),
    text: (ui) => m[ui].rightLong,
  },
  {
    field: 'payload.pairs[1].left',
    code: 'INVALID_FORMAT',
    at: where('left', 2),
    text: (ui) => m[ui].leftDup,
  },
  {
    field: 'payload.pairs[1].right',
    code: 'INVALID_FORMAT',
    at: where('right', 2),
    text: (ui) => m[ui].rightDup,
  },
  {
    field: 'payload.pairs',
    code: 'TOO_LONG',
    at: 'list',
    text: (ui) => m[ui].tooMany,
  },
  {
    field: 'payload.pairs',
    code: 'REQUIRED',
    at: 'list',
    text: (ui) => m[ui].tooFew,
  },
  {
    field: 'payload.pairs',
    code: 'TOO_SHORT',
    at: 'list',
    text: (ui) => m[ui].tooFew,
  },
  {
    field: 'payload.pairs[1]',
    code: 'REQUIRED',
    at: where('left', 2),
    text: key('REQUIRED'),
  },
  {
    field: 'payload.pairs[1]',
    code: 'INVALID_TYPE',
    at: where('left', 2),
    text: key('INVALID_TYPE'),
  },
  {
    field: 'payload.pairs[1].right',
    code: 'INVALID_TYPE',
    at: where('right', 2),
    text: key('INVALID_TYPE'),
  },
  {
    field: 'payload.pairs',
    code: 'INVALID_TYPE',
    at: 'list',
    text: key('INVALID_TYPE'),
  },
  {
    field: 'payload.pairs[2].left',
    code: 'TOO_SHORT',
    at: where('left', 3),
    text: key('TOO_SHORT'),
  },
]

test.each(
  (['en', 'ru'] as const).flatMap((ui) =>
    r2s5.map((entry) => ({ ui, ...entry })),
  ),
)(
  "[web-item-matching/R2-S5] A backend 400 is mapped to the row's input and a message ($ui, $field $code)",
  async ({ ui, field, code, at, text }) => {
    await i18next.changeLanguage(ui)
    const typed = [pair('a', 'b'), pair('c', 'd'), pair('e', 'f')]
    await openSaved(typed, {
      [patch]: () => invalid([{ field, code }]),
    })
    touch()
    await press()
    if (at === 'list') {
      await waitFor(() => expect(listMessages()).toHaveLength(1))
      expect(listMessages()).toEqual([text(ui)])
      expect(marked()).toEqual([])
      // no input is marked: the banner is added, the focus is on "Save"
      await waitFor(() => expect(banner()).not.toBeNull())
      expect(banner()!.textContent).toBe(bundle().errors.VALIDATION_FAILED)
      await waitFor(() => expect(document.activeElement).toBe(saveButton()))
    } else {
      await waitFor(() => expect(marked()).toEqual([`${at.side} ${at.n}`]))
      expect(messageOf(at.side, at.n)).toBe(text(ui))
      expect(banner()).toBeNull()
      await waitFor(() =>
        expect(document.activeElement).toBe(input(at.side, at.n)),
      )
      expect(listMessages()).toEqual([])
    }
    expect(texts()).toEqual(typed.map(({ left, right }) => [left, right]))
    expect(writes()).toEqual([patch])
  },
)

test('[web-item-matching/R2-S7] The check and a 400 read the same', async () => {
  const pairs = [pair('a', 'b'), pair('a', 'c')]
  await openSaved(pairs)
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['left 2']))
  expect(checks.at(-1)).toEqual({ 'payload.pairs[1].left': ['INVALID_FORMAT'] })
  expect(messageOf('left', 2)).toBe(m.en.leftDup)
  cleanup()

  // the Editor given the same `errors` through its prop, as a 400 delivers them
  const props = (errors: PayloadErrors) => (
    <MatchingEditor
      payload={{ pairs }}
      onChange={() => {}}
      errors={errors}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
  const view = render(props({ 'payload.pairs[1].left': ['INVALID_FORMAT'] }))
  expect(messageOf('left', 2)).toBe(m.en.leftDup)
  expect(marked()).toEqual(['left 2'])

  // a code with no message of its own at a path falls back to `fieldErrors.<code>`
  view.rerender(props({ 'payload.pairs[1].left': ['INVALID_TYPE'] }))
  expect(messageOf('left', 2)).toBe(en.fieldErrors.INVALID_TYPE)
  expect(marked()).toEqual(['left 2'])
  expect(messageOf('left', 1)).toBeNull()
})

test('[web-item-matching/R2-S8] A message goes with its row, stays while the teacher types and is gone at the next Save', async () => {
  await openSaved([pair('a', 'b'), pair('c', ''), pair('', 'f')])
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['right 2', 'left 3']))
  expect(checks.at(-1)).toEqual({
    'payload.pairs[1].right': ['REQUIRED'],
    'payload.pairs[2].left': ['REQUIRED'],
  })

  // "Up: Pair 3": each message and mark moved with its row, the numbers follow the position
  fireEvent.click(button('Up: Pair 3'))
  expect(texts()).toEqual([
    ['a', 'b'],
    ['', 'f'],
    ['c', ''],
  ])
  expect(marked()).toEqual(['left 2', 'right 3'])
  expect(messageOf('left', 2)).toBe(m.en.left)
  expect(messageOf('right', 3)).toBe(m.en.right)

  // typing keeps the message and the mark: the list is not a live check
  type('left', 2, 'x')
  expect(marked()).toEqual(['left 2', 'right 3'])
  expect(messageOf('left', 2)).toBe(m.en.left)

  // the removal takes the removed row's message with it, the other stays under its input
  fireEvent.click(button('Remove pair: c'))
  expect(texts()).toEqual([
    ['a', 'b'],
    ['x', 'f'],
  ])
  expect(marked()).toEqual(['left 2'])
  // an added row has none
  fireEvent.click(addButton())
  expect(marked()).toEqual(['left 2'])
  expect(messageOf('left', 3)).toBeNull()
  expect(input('left', 3).hasAttribute('aria-invalid')).toBe(false)

  // the next Save starts with no errors: every message and mark is gone and comes back
  // only where the check finds an error again
  await press()
  await waitFor(() => expect(marked()).toEqual(['left 3', 'right 3']))
  expect(checks.at(-1)).toEqual({
    'payload.pairs[2].left': ['REQUIRED'],
    'payload.pairs[2].right': ['REQUIRED'],
  })
  expect(messageOf('left', 2)).toBeNull()
  expect(input('left', 2).hasAttribute('aria-invalid')).toBe(false)
  expect(group().querySelector('[role="alert"], [aria-live]')).toBeNull()
  expect(writes()).toEqual([])
})

test.each([
  {
    run: 'a pair index the payload does not have',
    errors: [{ field: 'payload.pairs[9].left', code: 'REQUIRED' }],
  },
  {
    run: 'an unknown field',
    errors: [{ field: 'payload.pairs[0].extra', code: 'UNKNOWN_FIELD' }],
  },
  {
    run: 'the bare payload',
    errors: [{ field: 'payload', code: 'INVALID_FORMAT' }],
  },
])(
  '[web-item-matching/R2-S9] An error the Editor cannot place falls back to the banner ($run)',
  async ({ errors }) => {
    await openSaved([pair('a', 'b'), pair('c', 'd')], {
      [patch]: () => invalid(errors),
    })
    touch()
    await press()
    await waitFor(() => expect(banner()).not.toBeNull())
    expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
    expect(marked()).toEqual([])
    expect(listMessages()).toEqual([])
    await waitFor(() => expect(document.activeElement).toBe(saveButton()))
  },
)

test('[web-item-matching/R2-S9] Two keys for one input mark it once and the banner is added beside its message', async () => {
  await openSaved([pair('a', 'b'), pair('c', 'd')], {
    [patch]: () =>
      invalid([
        { field: 'payload.pairs[0].left', code: 'REQUIRED' },
        { field: 'payload.pairs[0]', code: 'REQUIRED' },
      ]),
  })
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['left 1']))
  expect(messageOf('left', 1)).toBe(m.en.left)
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  await waitFor(() => expect(document.activeElement).toBe(input('left', 1)))
})

test('[web-item-matching/R2-S11] A 400 that arrives after a row was moved or removed during the Save is mapped by the row ids of the Save press', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openSaved([pair('a', 'b'), pair('c', 'd'), pair('e', 'f')], {
    [patch]: async () => {
      await gate
      return invalid([
        { field: 'payload.pairs[1].left', code: 'REQUIRED' },
        { field: 'payload.pairs[0].right', code: 'REQUIRED' },
      ])
    },
  })
  touch()
  const save = saveButton()
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(save.getAttribute('aria-busy')).toBe('true')

  // while the request is out the structure buttons stay enabled
  expect(addButton().disabled).toBe(false)
  expect(removeButtons().every((remove) => !remove.disabled)).toBe(true)
  expect(button('Up: Pair 2').disabled).toBe(false)
  fireEvent.click(button('Remove pair: c'))
  fireEvent.click(button('Down: Pair 1'))
  expect(texts()).toEqual([
    ['e', 'f'],
    ['a', 'b'],
  ])
  expect(addButton().disabled).toBe(false)

  held.release()
  await waitFor(() => expect(marked()).toEqual(['right 2']))
  // the key of the row "a" found it by its id; the key of the removed row "c" shows nothing
  expect(messageOf('right', 2)).toBe(m.en.right)
  expect(messageOf('left', 1)).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(input('right', 2)))
  // one input marked for two keys: the banner is added
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(texts()).toEqual([
    ['e', 'f'],
    ['a', 'b'],
  ])
  expect(addButton().disabled).toBe(false)
  expect(writes()).toEqual([patch])
})

// The group of the extra right items and what stands in it.
const extraGroup = () =>
  screen.getByRole('group', { name: bundle().items.matching.extra.label })
const extraInputs = () =>
  Array.from(extraGroup().querySelectorAll<HTMLInputElement>('ol > li input'))
const extraTexts = () => extraInputs().map((field) => field.value)
const extraInput = (number: number) => extraInputs()[number - 1]
const typeExtra = (number: number, value: string) =>
  fireEvent.change(extraInput(number), { target: { value } })
const addExtra = () =>
  within(extraGroup()).getByRole('button', {
    name: bundle().items.matching.extra.add,
  }) as HTMLButtonElement
const extraRemoves = () =>
  within(extraGroup()).queryAllByRole('button', {
    name: new RegExp(`^${bundle().items.matching.extra.remove}`),
  }) as HTMLButtonElement[]
const extraCounter = () =>
  addExtra().parentElement!.querySelector('span:last-of-type') as HTMLElement
const extraCount = (count: number) =>
  bundle() === ru
    ? `Лишних правых элементов: ${count} из${NBSP}10`
    : `Extra right items: ${count} of 10`
const describedText = (element: Element) => {
  const id = element.getAttribute('aria-describedby')
  return id ? document.getElementById(id)!.textContent : null
}
const extraMessages = () => extraInputs().map(describedText)
const markedExtras = () =>
  extraInputs().flatMap((field, at) =>
    field.getAttribute('aria-invalid') === 'true' ? [at + 1] : [],
  )
const extraListMessages = () =>
  Array.from(extraGroup().querySelectorAll(':scope > div > ul > li')).map(
    (li) => li.textContent,
  )

const extraTextsOf = {
  en: {
    REQUIRED: 'Enter the extra item or remove it.',
    TOO_LONG: 'The extra item is longer than 500 characters. Shorten it.',
    INVALID_FORMAT:
      'This extra item repeats a right item or an earlier extra one. Each must differ.',
    tooMany: 'Use at most 10 extra items.',
  },
  ru: {
    REQUIRED: 'Введите лишний элемент или удалите строку.',
    TOO_LONG: `Лишний элемент длиннее 500${NBSP}символов. Сократите его.`,
    INVALID_FORMAT:
      'Такой элемент уже есть среди правых или лишних. Они не должны повторяться.',
    tooMany: `Допускается не больше 10${NBSP}лишних элементов.`,
  },
}

// The Editor over its own emissions, as the item pane holds them.
function Echoed({
  initial,
  onEmit,
}: {
  initial: MatchingPayload
  onEmit: (payload: MatchingPayload) => void
}) {
  const [payload, setPayload] = useState(initial)
  return (
    <MatchingEditor
      payload={payload}
      onChange={(next) => {
        onEmit(next)
        setPayload(next)
      }}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
}

test.each([
  { run: 'stored extras', extraRights: ['cycling', 'cooking'] },
  { run: 'no extras', extraRights: undefined },
  { run: 'an empty list', extraRights: [] as string[] },
])(
  '[web-item-matching/R7-S3] A change of the pairs keeps the extras and leaves out an empty list the item did not have ($run)',
  ({ extraRights }) => {
    // given the Editor over two saved pairs
    const sent: MatchingPayload[] = []
    const pairs = [pair('a', 'b'), pair('c', 'd')]
    const initial = extraRights ? { pairs, extraRights } : { pairs }
    render(<Echoed initial={initial} onEmit={(next) => sent.push(next)} />)

    // when the teacher types, moves a pair, adds one and removes one
    type('left', 1, 'apple')
    fireEvent.click(screen.getByRole('button', { name: 'Down: Pair 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add pair' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove pair: apple' }))

    // then every payload holds the stored list, or no key where there was none
    expect(sent).toHaveLength(4)
    for (const payload of sent) {
      expect(Object.keys(payload)).toEqual(
        extraRights ? ['pairs', 'extraRights'] : ['pairs'],
      )
      expect(payload.extraRights).toEqual(extraRights)
    }
    if (!extraRights?.length) return

    // an edit of an extra emits the new list as typed, and after the last removal the key
    // is gone
    typeExtra(1, 'swim ')
    expect(sent.at(-1)!.extraRights).toEqual(['swim ', 'cooking'])
    fireEvent.click(extraRemoves()[0])
    expect(sent.at(-1)!.extraRights).toEqual(['cooking'])
    fireEvent.click(extraRemoves()[0])
    expect(sent).toHaveLength(7)
    expect(Object.keys(sent.at(-1)!)).toEqual(['pairs'])
  },
)

test.each([
  { run: 'no key', stored: undefined },
  { run: 'an empty list', stored: [] as string[] },
  { run: 'a list', stored: ['cycling'] },
])(
  '[web-item-matching/R7-S4] Opening emits nothing, and an added extra removed again leaves the item saved ($run)',
  async ({ stored }) => {
    // given a saved item with no unsaved changes
    const saved = stored
      ? { pairs: twoPairs, extraRights: stored }
      : { pairs: twoPairs }
    await openItem(saved)

    // when it is opened
    expect(emitted).toEqual([])
    expect(note().textContent).toBe(en.items.editor.note.saved)
    expect(discardButton().disabled).toBe(true)

    // and an extra is added and removed
    fireEvent.click(addExtra())
    expect(note().textContent).toBe(en.items.editor.note.unsaved)
    fireEvent.click(extraRemoves().at(-1)!)

    // then the payload equals the saved one, with the same keys
    expect(emitted.at(-1)).toEqual(saved)
    expect(Object.keys(emitted.at(-1)!)).toEqual(Object.keys(saved))
    expect(note().textContent).toBe(en.items.editor.note.saved)
    expect(discardButton().disabled).toBe(true)

    if (stored?.length) {
      fireEvent.click(extraRemoves()[0])
      expect(note().textContent).toBe(en.items.editor.note.unsaved)
    }
  },
)

test.each([
  { run: 'no key to an empty list', from: undefined, to: [[] as string[]] },
  { run: 'an empty list to no key', from: [] as string[], to: [undefined] },
  {
    run: 'an empty list to a list and back, after an edit and its undo',
    from: [] as string[],
    to: [['x'], []],
    undo: true,
  },
])(
  '[web-item-matching/R7-S4] After a list reload of a clean item from $run, an add and a removal read "Saved" again',
  async ({ from, to, undo }) => {
    // given a clean item beside another one, whose list reloads bring other forms
    const payloadOf = (extraRights?: string[]) =>
      extraRights
        ? { pairs: twoPairs, extraRights }
        : { pairs: twoPairs as Pair[] }
    const listed = (payload: unknown, id = 'm1') => ({
      ...itemOf(payload),
      id,
      title: id === 'm1' ? 'Words' : 'Other',
    })
    const other = listed(payloadOf(), 'm2')
    let reloads = 0
    const stored = () => listed(payloadOf(reloads ? to[reloads - 1] : from))
    backend([], {
      [`GET ${itemsPath}`]: () =>
        json(reloads % 2 ? [other, stored()] : [stored(), other]),
      [`${patch}/position`]: () => {
        reloads += 1
        return json(stored())
      },
    })
    open('?item=m1')
    await screen.findByRole('group', { name: en.items.matching.extra.label })
    if (undo) {
      type('left', 1, 'x')
      type('left', 1, 'a')
      expect(note().textContent).toBe(en.items.editor.note.saved)
    }

    // when the item is moved, which reloads the list, and an extra is added and removed
    for (const [at, extraRights] of to.entries()) {
      fireEvent.click(button(at % 2 ? 'Up: Words' : 'Down: Words'))
      await waitFor(() => {
        const back = button(at % 2 ? 'Down: Words' : 'Up: Words')
        expect(back.disabled).toBe(false)
        expect(extraTexts()).toEqual(extraRights ?? [])
      })
    }
    fireEvent.click(addExtra())
    expect(note().textContent).toBe(en.items.editor.note.unsaved)
    fireEvent.click(extraRemoves()[0])

    // then the item reads as saved, with the keys of the reloaded payload
    const last = payloadOf(to.at(-1))
    expect(emitted.at(-1)).toEqual(last)
    expect(Object.keys(emitted.at(-1)!)).toEqual(Object.keys(last))
    expect(note().textContent).toBe(en.items.editor.note.saved)
    expect(discardButton().disabled).toBe(true)
  },
)

const given = (payload: MatchingPayload, onChange: () => void) => (
  <MatchingEditor
    payload={payload}
    onChange={onChange}
    errors={{}}
    lang="en"
    onBusy={() => {}}
    registerCheck={() => {}}
  />
)
const twoPairs = [pair('a', 'b'), pair('c', 'd')]

test.each([
  {
    run: 'no key, then an empty list',
    first: { pairs: twoPairs },
    then: { pairs: twoPairs, extraRights: [] },
  },
  {
    run: 'an empty list, then no key',
    first: { pairs: twoPairs, extraRights: [] },
    then: { pairs: twoPairs },
  },
])(
  '[web-item-matching/R7-S4] A reload that only adds or drops the empty list changes what the next edit leaves out ($run)',
  ({ first, then }) => {
    // given the Editor over a saved item
    const onChange = vi.fn()
    const view = render(given(first, onChange))

    // when a list reload brings the other form of no extras and the teacher edits
    view.rerender(given(then, onChange))
    type('left', 1, 'x')

    // then the payload has the key exactly when the reloaded one has it
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0]).toStrictEqual({
      ...then,
      pairs: [pair('x', 'b'), pair('c', 'd')],
    })
  },
)

test('[web-item-matching/R7-S5] The next edit saves the extras of the payload from outside, not the older ones', () => {
  // given the Editor over one stored extra
  const onChange = vi.fn()
  const view = render(
    given({ pairs: twoPairs, extraRights: ['cycling'] }, onChange),
  )

  // when the draft is reset to a longer list, then to a shorter one, with an edit after each
  view.rerender(given({ pairs: twoPairs, extraRights: ['x', 'y'] }, onChange))
  type('left', 1, 'x')
  view.rerender(given({ pairs: twoPairs, extraRights: ['z'] }, onChange))
  type('left', 1, 'z')

  // then each edit emits the list it was reset to
  expect(onChange.mock.calls.map(([payload]) => payload.extraRights)).toEqual([
    ['x', 'y'],
    ['z'],
  ])
})

// Removes the stored extra and adds two new ones, "a" and a blank one.
function replaceExtras() {
  fireEvent.click(extraRemoves()[0])
  fireEvent.click(addExtra())
  typeExtra(1, 'a')
  fireEvent.click(addExtra())
  expect(extraTexts()).toEqual(['a', ''])
}

function expectSavedExtras() {
  expect(extraTexts()).toEqual(['cycling'])
  expect(extraCounter().textContent).toBe('Extra right items: 1 of 10')
  expect(markedExtras()).toEqual([])
  expect(extraMessages()).toEqual([null])
  type('left', 1, 'apples')
  expect(emitted.at(-1)!.extraRights).toEqual(['cycling'])
}

test('[web-item-matching/R7-S5] "Discard changes" shows the saved extras and the messages of an earlier Save are gone', async () => {
  // given a saved extra removed, two new ones added and a Save that marked both, the first
  // where the saved one returns
  await openItem({ pairs: twoPairs, extraRights: ['cycling'] })
  replaceExtras()
  typeExtra(1, '')
  await press()
  await waitFor(() => expect(markedExtras()).toEqual([1, 2]))

  // when the teacher confirms "Discard changes"
  fireEvent.click(discardButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the saved list shows alone and the next edit saves it
  await waitFor(() => expect(extraTexts()).toEqual(['cycling']))
  expectSavedExtras()
})

test('[web-item-matching/R7-S5] "Load saved version" shows the saved extras', async () => {
  // given the same edits over an item whose Save answers 409
  const saved = { pairs: twoPairs, extraRights: ['cycling'] }
  await openItem(saved, {
    [patch]: () => problem(409, 'VERSION_CONFLICT'),
    [`GET ${itemsPath}`]: () => json([itemOf(saved, 4)]),
  })
  replaceExtras()
  typeExtra(2, 'e')

  // when the teacher saves, gets the conflict and loads the saved version
  await press()
  const load = await screen.findByRole('button', {
    name: en.items.editor.conflict.load,
  })
  // the press is ignored while the part's list reloads after the 409: pressed until it asks
  await waitFor(() => {
    if (!screen.queryByRole('dialog')) fireEvent.click(load)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
  fireEvent.click(
    screen.getByRole('button', { name: en.items.discard.confirm }),
  )

  // then the saved list shows alone and the next edit saves it
  await waitFor(() => expect(extraTexts()).toEqual(['cycling']))
  expectSavedExtras()
})

test('[web-item-matching/R7-S7] The check the Editor registers reads the extras', () => {
  // given the Editor over an item with a blank extra and one equal to a right
  let check: (() => unknown) | null = null
  render(
    <MatchingEditor
      payload={{ pairs: twoPairs, extraRights: ['', 'd'] }}
      onChange={() => {}}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={(registered) => (check = registered)}
    />,
  )

  // when Save runs the check
  // then it finds both at their paths
  expect(check!()).toEqual({
    'payload.extraRights[0]': ['REQUIRED'],
    'payload.extraRights[1]': ['INVALID_FORMAT'],
  })
})

test.each([
  { run: 'no extras', extraRights: undefined, target: null },
  { run: 'two extras', extraRights: ['cycling', '  '], target: null },
  { run: 'a Russian course', extraRights: ['бег'], target: 'ru' },
])(
  '[web-item-matching/R7-S1] The block of extra right items, its parts, names and empty state ($run)',
  async ({ extraRights, target }) => {
    // given a matching item with two pairs
    await openItem(
      extraRights ? { pairs: twoPairs, extraRights } : { pairs: twoPairs },
      {},
      target,
    )

    // when the editor is shown
    const block = extraGroup()

    // then the group stands after "Add pair" and its counter, outside the pairs group, named
    // and described by its hint
    expect(block.tagName).toBe('FIELDSET')
    expect(group().contains(block)).toBe(false)
    expect(
      counter().compareDocumentPosition(block) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const hint = document.getElementById(
      block.getAttribute('aria-describedby')!,
    )!
    expect(hint.textContent).toBe(
      'They belong to no left item and are shuffled in with the right items. Up to 500 characters each.',
    )
    expect(hint.className).toContain(styles.hint)
    const add = addExtra()
    expect(add.textContent).toBe('Add extra item')
    expect(add.className).toContain(buttonStyles.quiet)
    expect(add.querySelector('svg path')!.getAttribute('d')).toBe(
      'M10 4v12M4 10h12',
    )
    const count = extraRights?.length ?? 0
    expect(extraCounter().textContent).toBe(extraCount(count))

    // the extras are one ordered list of named inputs in the stored order
    expect(block.querySelectorAll('ol')).toHaveLength(count === 0 ? 0 : 1)
    expect(block.querySelectorAll('input')).toHaveLength(count)
    expect(extraTexts()).toEqual(extraRights ?? [])
    extraInputs().forEach((field, at) => {
      const name = `Extra right item ${at + 1}`
      expect(within(block).getByRole('textbox', { name })).toBe(field)
      expect(within(block).getByText(name).tagName).toBe('LABEL')
      expect(field.type).toBe('text')
      expect(field.lang).toBe(target ?? 'en')
      expect(field.hasAttribute('maxlength')).toBe(false)
      expect(fireEvent.keyDown(field, { key: 'Enter' })).toBe(true)

      const text = extraRights![at]
      const remove = within(block).getByRole('button', {
        name: `Remove extra item: ${text.trim() ? text : name}`,
      })
      expect(remove.querySelector('svg path')!.getAttribute('d')).toBe(
        'M5 5l10 10M15 5L5 15',
      )
      expect(remove.nextElementSibling!.textContent).toBe('Remove extra item')
      expect(remove.hasAttribute('title')).toBe(false)
    })
    // a Remove for each extra and the Add button, no "Up" or "Down"
    expect(within(block).getAllByRole('button')).toHaveLength(count + 1)
  },
)

test('[web-item-matching/R7-S2] Extras are added up to 10 and removed at every count', async () => {
  // given an item with two pairs and no extras
  await openItem({ pairs: twoPairs })

  // when the teacher adds 10 extras
  for (let count = 1; count <= 10; count += 1) {
    expect(addExtra().disabled).toBe(false)
    fireEvent.click(addExtra())
    expect(extraTexts()).toEqual(Array(count).fill(''))
    expect(emitted).toHaveLength(count)
    expect(extraCounter().textContent).toBe(extraCount(count))
    expect(document.activeElement).toBe(extraInput(count))
  }

  // then "Add extra item" is natively disabled, in the shared disabled look
  expect(addExtra().disabled).toBe(true)
  expect(addExtra().className).toContain(buttonStyles.button)
  expect(
    readFileSync(`${import.meta.dirname}/../../ui/Button.module.css`, 'utf8'),
  ).toMatch(/\.button:disabled\s*\{[^}]*opacity: var\(--opacity-disabled\)/)
  fireEvent.click(addExtra())
  expect(extraInputs()).toHaveLength(10)

  // and every Remove is enabled down to the last one
  for (let count = 9; count >= 0; count -= 1) {
    expect(extraRemoves()).toHaveLength(count + 1)
    expect(extraRemoves().every((remove) => !remove.disabled)).toBe(true)
    fireEvent.click(extraRemoves()[0])
    expect(addExtra().disabled).toBe(false)
    expect(extraCounter().textContent).toBe(extraCount(count))
  }
  expect(extraGroup().querySelector('ol')).toBeNull()

  // the counter is in tabular figures and silent, nothing is asked or sent
  expect(extraCounter().className).toContain(styles.counter)
  expect(extraCounter().hasAttribute('role')).toBe(false)
  expect(extraCounter().closest('[aria-live], [role="status"]')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(writes()).toEqual([])
})

test.each([
  {
    run: 'a string',
    stored: 'cycling' as unknown,
    rows: [] as string[],
    emits: undefined,
  },
  {
    run: 'a number and a null',
    stored: ['a', 5, null] as unknown,
    rows: ['a', '', ''],
    emits: ['a', '', ''],
  },
])(
  '[web-item-matching/R7-S6] A malformed `extraRights` does not break the editor ($run)',
  async ({ stored, rows, emits }) => {
    // given a stored payload of another shape
    await openItem({ pairs: twoPairs, extraRights: stored })

    // when the editor is shown
    expect(extraTexts()).toEqual(rows)
    expect(emitted).toEqual([])

    // and a left text is edited
    type('left', 1, 'x')

    // then the edit emits the list as read
    expect(emitted).toHaveLength(1)
    expect(emitted[0].extraRights).toEqual(emits)
    expect('extraRights' in emitted[0]).toBe(emits !== undefined)
  },
)

const goWalk = [pair('go', 'идти'), pair('walk', 'ходить')]
const a101 = 'a'.repeat(101)
const b501 = 'b'.repeat(501)

async function pressUnsaved(pairs: Pair[], extraRights: string[]) {
  await openItem({ pairs, extraRights }, { [patch]: savesAs })
  touch()
  await press()
}

test('[web-item-matching/R7-S7] Blank and repeated extras stop the Save with their messages', async () => {
  // given blank and repeated extras, and one equal to a left
  // when "Save" is pressed
  await pressUnsaved(goWalk, ['', 'идти', 'ехать', 'ехать', 'go'])

  // then nothing is sent and each is marked at its own input
  await waitFor(() => expect(markedExtras()).toEqual([1, 2, 4]))
  expect(writes()).toEqual([])
  expect(checks.at(-1)).toEqual({
    'payload.extraRights[0]': ['REQUIRED'],
    'payload.extraRights[1]': ['INVALID_FORMAT'],
    'payload.extraRights[3]': ['INVALID_FORMAT'],
  })
  expect(extraMessages()).toEqual([
    extraTextsOf.en.REQUIRED,
    extraTextsOf.en.INVALID_FORMAT,
    null,
    extraTextsOf.en.INVALID_FORMAT,
    null,
  ])
  for (const number of markedExtras()) {
    const message = document.getElementById(
      extraInput(number).getAttribute('aria-describedby')!,
    )!
    expect(message.querySelector('svg')).not.toBeNull()
    expect(message.closest('[role="alert"]')).toBeNull()
  }
  expect(marked()).toEqual([])
})

test.each([
  {
    run: 'two equal rights of 101 letters',
    pairs: [pair('go', a101), pair('walk', a101)],
    extras: [] as string[],
    pairMarks: ['right 2'],
    extraMarks: [] as number[],
  },
  {
    run: 'an extra equal to a right of 101 letters',
    pairs: [pair('go', a101), pair('walk', 'x')],
    extras: [a101],
    pairMarks: [] as string[],
    extraMarks: [1],
  },
])(
  '[web-item-matching/R7-S7] A right over the limit of a left is still compared ($run)',
  async ({ pairs, extras, pairMarks, extraMarks }) => {
    await pressUnsaved(pairs, extras)
    await waitFor(() => expect(marked().length + markedExtras().length).toBe(1))
    expect(marked()).toEqual(pairMarks)
    expect(markedExtras()).toEqual(extraMarks)
    expect(Object.values(checks.at(-1)!)).toEqual([['INVALID_FORMAT']])
    expect(writes()).toEqual([])
  },
)

test('[web-item-matching/R7-S7] Texts over 500 are left to the backend', async () => {
  // given equal extras of 501 letters, and a right of 501 with an extra equal to it
  const right501 = 'c'.repeat(501)
  await pressUnsaved(
    [pair('go', right501), pair('walk', 'x')],
    [b501, b501, right501],
  )

  // then the check reports nothing and the request is sent
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(checks.at(-1)).toBeNull()
  expect(markedExtras()).toEqual([])
})

test('[web-item-matching/R7-S7] A marked pair comes before a marked extra in the focus', async () => {
  await pressUnsaved([pair('go', 'идти'), pair('walk', '')], [''])
  await waitFor(() => expect(markedExtras()).toEqual([1]))
  expect(marked()).toEqual(['right 2'])
  await waitFor(() => expect(document.activeElement).toBe(input('right', 2)))
  expect(writes()).toEqual([])
})

test('[web-item-matching/R7-S7] With one pair the check reports the pairs alone', async () => {
  await pressUnsaved([pair('go', 'идти')], [''])
  await waitFor(() => expect(listMessages()).toHaveLength(1))
  expect(checks.at(-1)).toEqual({ 'payload.pairs': ['TOO_SHORT'] })
  expect(markedExtras()).toEqual([])
  expect(writes()).toEqual([])
})

const xyz = { pairs: goWalk, extraRights: ['x', 'y', 'z'] }

test.each([
  { code: 'REQUIRED', text: extraTextsOf.en.REQUIRED },
  { code: 'TOO_LONG', text: extraTextsOf.en.TOO_LONG },
  { code: 'INVALID_FORMAT', text: extraTextsOf.en.INVALID_FORMAT },
  { code: 'INVALID_TYPE', text: en.fieldErrors.INVALID_TYPE },
])(
  '[web-item-matching/R7-S8] A backend 400 at an extra shows under it ($code)',
  async ({ code, text }) => {
    await openItem(xyz, {
      [patch]: () => invalid([{ field: 'payload.extraRights[1]', code }]),
    })
    touch()
    await press()
    await waitFor(() => expect(markedExtras()).toEqual([2]))
    expect(extraMessages()).toEqual([null, text, null])
    expect(extraListMessages()).toEqual([])
    expect(banner()).toBeNull()
  },
)

test.each([
  { code: 'TOO_LONG', text: extraTextsOf.en.tooMany },
  { code: 'INVALID_TYPE', text: en.fieldErrors.INVALID_TYPE },
])(
  '[web-item-matching/R7-S8] A backend 400 at the list shows under "Add extra item" ($code)',
  async ({ code, text }) => {
    await openItem(xyz, {
      [patch]: () => invalid([{ field: 'payload.extraRights', code }]),
    })
    touch()
    await press()
    await waitFor(() => expect(extraListMessages()).toEqual([text]))
    expect(
      addExtra().compareDocumentPosition(
        extraGroup().querySelector(':scope > div > ul')!,
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(markedExtras()).toEqual([])
    expect(listMessages()).toEqual([])
    await waitFor(() => expect(banner()).not.toBeNull())
    expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  },
)

test('[web-item-matching/R7-S8] An extra the sent payload does not have gives only the banner', async () => {
  await openItem(xyz, {
    [patch]: () =>
      invalid([{ field: 'payload.extraRights[9]', code: 'REQUIRED' }]),
  })
  touch()
  await press()
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(markedExtras()).toEqual([])
  expect(extraMessages()).toEqual([null, null, null])
  expect(extraListMessages()).toEqual([])
})

test('[web-item-matching/R7-S8] An error that arrives after an extra was removed goes by the row id of the Save press', async () => {
  // given a Save that is held
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openItem(xyz, {
    [patch]: async () => {
      await gate
      return invalid([{ field: 'payload.extraRights[1]', code: 'REQUIRED' }])
    },
  })
  touch()
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))

  // when "x" is removed while the request is out, and the answer arrives
  fireEvent.click(extraRemoves()[0])
  held.release()

  // then the message stands under "y"
  await waitFor(() => expect(markedExtras()).toEqual([1]))
  expect(extraTexts()).toEqual(['y', 'z'])
  expect(extraMessages()).toEqual([extraTextsOf.en.REQUIRED, null])
})

const repeated = { pairs: threeRu, extraRights: ['бег', '', 'бег'] }

async function openRepeated(routes: Record<string, Route> = {}) {
  await i18next.changeLanguage('ru')
  await openItem(repeated, routes, 'ru')
}

test('[web-item-matching/R8-S1] The names and messages of the extras are in Russian', async () => {
  // given a Russian course, UI language ru
  await openRepeated()

  // when the editor is shown
  const block = screen.getByRole('group', {
    name: 'Лишние правые элементы (необязательно)',
  })
  expect(describedText(block)).toBe(
    `Они не относятся ни к одному левому элементу и перемешиваются с правыми. Каждый не длиннее 500${NBSP}символов.`,
  )
  expect(
    within(block).getByRole('textbox', { name: 'Лишний правый элемент 1' }),
  ).toBe(extraInput(1))
  expect(addExtra().textContent).toBe('Добавить лишний элемент')
  const remove = within(block).getAllByRole('button', {
    name: 'Удалить лишний элемент: бег',
  })[0]
  expect(remove.nextElementSibling!.textContent).toBe('Удалить лишний элемент')
  expect(extraCounter().textContent).toBe(
    `Лишних правых элементов: 3 из${NBSP}10`,
  )

  // and "Save" is pressed
  touch()
  await press()

  // then the messages are Russian
  await waitFor(() => expect(markedExtras()).toEqual([2, 3]))
  expect(extraMessages()).toEqual([
    null,
    extraTextsOf.ru.REQUIRED,
    extraTextsOf.ru.INVALID_FORMAT,
  ])
})

test.each([
  { field: 'payload.extraRights[0]', text: extraTextsOf.ru.TOO_LONG },
  { field: 'payload.extraRights', text: extraTextsOf.ru.tooMany },
])(
  '[web-item-matching/R8-S1] A 400 at $field reads in Russian',
  async ({ field, text }) => {
    await i18next.changeLanguage('ru')
    await openItem(
      { pairs: threeRu, extraRights: ['бег'] },
      { [patch]: () => invalid([{ field, code: 'TOO_LONG' }]) },
      'ru',
    )
    touch()
    await press()
    await waitFor(() =>
      expect([...extraMessages(), ...extraListMessages()]).toContain(text),
    )
  },
)

test('[web-item-matching/R8-S5] Add and Remove of an extra put focus on a named control', async () => {
  // given the extras "a", "b" and "c"
  await openItem({ pairs: twoPairs, extraRights: ['a', 'b', 'c'] })
  const focusedValue = () => (document.activeElement as HTMLInputElement).value

  // when the teacher adds one
  fireEvent.click(addExtra())
  expect(document.activeElement).toBe(extraInput(4))

  // then removes the second: the input that took its place
  fireEvent.click(extraRemoves()[1])
  expect(extraTexts()).toEqual(['a', 'c', ''])
  expect(document.activeElement).toBe(extraInput(2))
  expect(focusedValue()).toBe('c')

  // the last one: the previous input
  fireEvent.click(extraRemoves()[2])
  expect(document.activeElement).toBe(extraInput(2))

  // every one that is left, and after the only one "Add extra item"
  fireEvent.click(extraRemoves()[0])
  expect(document.activeElement).toBe(extraInput(1))
  expect(focusedValue()).toBe('c')
  fireEvent.click(extraRemoves()[0])
  expect(extraInputs()).toHaveLength(0)
  expect(document.activeElement).toBe(addExtra())
  expect(screen.queryByRole('dialog')).toBeNull()
})
