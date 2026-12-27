import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { ITEM_TYPES } from '../registry'
import { matchingEntry, type MatchingContent } from './entry'
import { shuffledRights } from './shuffle'

// The matching entry and its View (web-item-matching R1-S1, R3-S1 to R3-S5, R3-S8 and R4-S3)
// over the application's registry. The look and the
// layout of R3-S6 and R3-S7 are computed styles, which are in `e2e/itemMatching.spec.ts`.

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  vi.restoreAllMocks()
})

const View = matchingEntry.View
const registry = ITEM_TYPES

test.each([
  {
    ui: 'en',
    names: ['Match', 'Matching', 'The student matches left and right items.'],
  },
  {
    ui: 'ru',
    names: [
      'Пары',
      'Соответствие',
      'Ученик соотносит элементы левой и правой колонок.',
    ],
  },
])(
  '[web-item-matching/R1-S1] The matching entry, UI language $ui',
  async ({ ui, names }) => {
    // given a registry with the entry after Theory, gap fill and the list choice
    await i18next.changeLanguage(ui)

    // when the entry of the code `matching` is read
    const entry = registry.find((e) => e.code === 'matching')!

    // then it is the fourth entry, with the catalogue's names and the icon tMatching
    expect(registry.indexOf(entry)).toBe(3)
    expect(registry.slice(0, 3).map((e) => e.code)).toEqual([
      'theory',
      'gap-fill',
      'dropdown',
    ])
    expect(entry.names).toEqual({
      short: 'items.types.matching.short',
      full: 'items.types.matching.full',
      description: 'items.types.matching.description',
    })
    expect([
      i18next.t(entry.names.short),
      i18next.t(entry.names.full),
      i18next.t(entry.names.description),
    ]).toEqual(names)
    expect(entry.icon).toBe('tMatching')

    // and the starting payload is null and the draft one has two empty pairs, a new object
    // on each call, for either language
    const blank = {
      pairs: [
        { left: '', right: '' },
        { left: '', right: '' },
      ],
    }
    expect(entry.initialPayload('en')).toBeNull()
    expect(entry.initialPayload('ru')).toBeNull()
    expect(entry.draftPayload?.('en')).toEqual(blank)
    expect(entry.draftPayload?.('ru')).toEqual(blank)
    expect(entry.draftPayload?.('en')).not.toBe(entry.draftPayload?.('en'))

    // and it has an AnswerResult and a check, and no answerBody
    expect(entry.AnswerResult).toBeTypeOf('function')
    expect(entry.check).toBeTypeOf('function')
    expect(entry.answerBody).toBeUndefined()
  },
)

const content: MatchingContent = {
  left: ['apple', 'dog', 'house'],
  right: ['дом', 'яблоко', 'собака'],
}
const contentRu: MatchingContent = {
  left: ['Москва', 'Париж'],
  right: ['France', 'Russia'],
}
const item = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement
const press = (name: string) => {
  const button = item(name)
  button.focus()
  fireEvent.click(button)
  return button
}
const status = () => screen.getByRole('status').textContent
const pressed = (name: string) => item(name).getAttribute('aria-pressed')
const lists = () => screen.getAllByRole('list')
const texts = (list: HTMLElement) =>
  Array.from(list.querySelectorAll('button')).map(
    (b) => b.querySelector('[lang], span span')?.textContent,
  )

test.each([
  {
    ui: 'en',
    lang: 'en',
    content,
    hint: 'Select an item, then select its match. Select a paired item to undo the pair.',
    headings: ['Items', 'Matches'],
  },
  {
    ui: 'ru',
    lang: 'ru',
    content: contentRu,
    hint: 'Выберите элемент, затем его пару. Чтобы отменить пару, выберите элемент из пары.',
    headings: ['Элементы', 'Соответствия'],
  },
])(
  '[web-item-matching/R3-S1] The view shows two lists of buttons, the instruction and the headings, UI language $ui',
  async ({ ui, lang, content, hint, headings }) => {
    // given the content and the UI language
    await i18next.changeLanguage(ui)

    // when the View is shown with no answer, onAnswer, disabled or errors prop
    const { container } = render(<View content={content} lang={lang} />)

    // then the static instruction is a plain muted line, not a live region
    const line = screen.getByText(hint)
    expect(line.tagName).toBe('P')
    expect(line.closest('[role="status"], [aria-live]')).toBeNull()

    // and two lists headed by level-4 headings follow it, each list named by its heading
    expect(
      screen.getAllByRole('heading').map((h) => [h.tagName, h.textContent]),
    ).toEqual([
      ['H4', headings[0]],
      ['H4', headings[1]],
    ])
    expect(lists().map((list) => list.getAttribute('aria-labelledby'))).toEqual(
      screen.getAllByRole('heading').map((h) => h.id),
    )
    expect(screen.getByRole('list', { name: headings[0] })).toBe(lists()[0])
    expect(screen.getByRole('list', { name: headings[1] })).toBe(lists()[1])
    expect(
      line.compareDocumentPosition(screen.getAllByRole('heading')[0]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // and the first list holds a button for each left item in the stored order, the second
    // for each right item in the given order, each with the content language and not pressed
    expect(texts(lists()[0])).toEqual(content.left)
    expect(texts(lists()[1])).toEqual(content.right)
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('type')).toBe('button')
      expect(button.getAttribute('aria-pressed')).toBe('false')
      expect(button.querySelector('[lang]')?.getAttribute('lang')).toBe(lang)
    }

    // and nothing in the DOM tells which right item belongs to which left one: no data
    // attribute, no number, and a key press on an item does nothing of the page's
    for (const element of container.querySelectorAll('*')) {
      expect(
        element.getAttributeNames().filter((name) => name.startsWith('data-')),
      ).toEqual([])
    }
    for (const button of screen.getAllByRole('button')) {
      expect(button.textContent).toBe(
        button.querySelector('[lang]')?.textContent,
      )
    }
    fireEvent.keyDown(screen.getAllByRole('button')[0], { key: 'Enter' })
    expect(status()).toBe('')
  },
)

test('[web-item-matching/R3-S1] The texts are shown literally, never as markup', () => {
  // given the items `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` in both lists
  const literal = ['<b>x</b>', '**a**', '$$a$$', '[l](u)']
  const { container } = render(
    <View
      content={{ left: literal.slice(0, 2), right: literal.slice(2) }}
      lang="en"
    />,
  )

  // when the View is shown
  // then each text node holds the characters and the markup has no element made from them
  const shown = Array.from(container.querySelectorAll('button')).map(
    (button) => button.textContent,
  )
  expect(shown).toEqual(literal)
  expect(
    container.querySelectorAll('b, strong, a, math, em, .katex'),
  ).toHaveLength(0)
  for (const span of container.querySelectorAll('button [lang]')) {
    expect(span.childNodes).toHaveLength(1)
    expect(span.firstChild?.nodeType).toBe(Node.TEXT_NODE)
  }
})

test('[web-item-matching/R3-S2] A press on an item and then on one of the other list makes a pair with the same number on both', async () => {
  // given the View of R3-S1
  const { container } = render(<View content={content} lang="en" />)
  const requests = vi.spyOn(globalThis, 'fetch')

  // when the teacher presses "apple"
  press('apple')

  // then it is pending and the status says so
  expect(pressed('apple')).toBe('true')
  expect(status()).toBe('Selected: apple. Select its match.')

  // and "яблоко" makes the pair 1: both show the badge, carry no aria-pressed, have the
  // names with the pair number, and the status reads the pair
  const right = press('яблоко')
  expect(right).toBe(document.activeElement)
  expect(status()).toBe('Pair 1: apple and яблоко.')
  for (const name of ['apple, pair 1', 'яблоко, pair 1']) {
    const button = item(name)
    expect(button.hasAttribute('aria-pressed')).toBe(false)
    const badge = button.querySelector('[aria-hidden="true"]')!
    expect(badge.textContent).toBe('1')
  }
  expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2)

  // and a pick on the right list first makes pair 2 the same way
  press('собака')
  expect(pressed('собака')).toBe('true')
  press('dog')
  expect(status()).toBe('Pair 2: dog and собака.')
  expect(item('dog, pair 2')).toBeTruthy()
  expect(item('собака, pair 2')).toBeTruthy()

  // and the last pair adds that all items are paired
  press('house')
  press('дом')
  expect(status()).toBe('Pair 3: house and дом. All items are paired.')

  // and focus is on the button last pressed, nothing is sent, no result, mark or check
  // button shows, and the badges are the neutral chips of the item, not a state tone
  expect(item('дом, pair 3')).toBe(document.activeElement)
  expect(requests).not.toHaveBeenCalled()
  expect(screen.getAllByRole('button')).toHaveLength(6)
  expect(container.querySelectorAll('[role="alert"], svg')).toHaveLength(0)
  expect(
    Array.from(container.querySelectorAll('[aria-hidden="true"]')).map(
      (badge) => badge.className,
    ),
  ).toEqual(Array(6).fill(expect.stringContaining('badge')))
})

test('[web-item-matching/R3-S2] The pair, the status and the names in Russian', async () => {
  // given the View with the Russian content in a Russian UI
  await i18next.changeLanguage('ru')
  render(<View content={contentRu} lang="ru" />)

  // when the teacher presses "Москва", then "Russia", then "Париж" and "France"
  press('Москва')
  expect(status()).toBe('Выбрано: Москва. Выберите его пару.')
  press('Russia')
  expect(status()).toBe('Пара 1: «Москва» и «Russia».')
  expect(item('Москва, пара 1')).toBeTruthy()
  expect(item('Russia, пара 1')).toBeTruthy()
  press('Париж')
  press('France')

  // then the last pair adds that all items are paired
  expect(status()).toBe(
    'Пара 2: «Париж» и «France». Все элементы объединены в пары.',
  )
})

test('[web-item-matching/R3-S3] The pending pick moves to another item of its list and is cleared by pressing it again', () => {
  // given the View with the pair "apple" and "яблоко" made
  render(<View content={content} lang="en" />)
  press('apple')
  press('яблоко')

  // when the teacher presses "dog", then "house"
  press('dog')
  expect(pressed('dog')).toBe('true')
  press('house')

  // then the pick has moved
  expect(pressed('dog')).toBe('false')
  expect(pressed('house')).toBe('true')
  expect(status()).toBe('Selected: house. Select its match.')

  // and a second press of "house" clears it and the status is unchanged
  press('house')
  expect(pressed('house')).toBe('false')
  expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0)
  expect(status()).toBe('Selected: house. Select its match.')

  // and "собака" then "dog" make a new pair 2, and the pair that existed is unchanged
  press('собака')
  press('dog')
  expect(status()).toBe('Pair 2: dog and собака.')
  expect(item('apple, pair 1')).toBeTruthy()
  expect(item('яблоко, pair 1')).toBeTruthy()
})

test('[web-item-matching/R3-S4] A press on a paired item undoes its pair, and the next pair takes the lowest free number', () => {
  // given the pairs 1 and 2 made and "house" pending
  render(<View content={content} lang="en" />)
  press('apple')
  press('яблоко')
  press('dog')
  press('собака')
  press('house')

  // when the teacher presses "apple" (a paired item)
  press('apple, pair 1')

  // then pair 1 is undone: both items are unpaired, with no badge and no suffix, pair 2 keeps
  // its number and "house" stays pending
  expect(status()).toBe('Pair 1 removed.')
  expect(pressed('apple')).toBe('false')
  expect(pressed('яблоко')).toBe('false')
  expect(item('dog, pair 2')).toBeTruthy()
  expect(item('собака, pair 2')).toBeTruthy()
  expect(pressed('house')).toBe('true')

  // and "дом" pairs with the pending "house" as the lowest free number, 1
  press('дом')
  expect(status()).toBe('Pair 1: house and дом.')
  expect(item('house, pair 1')).toBeTruthy()

  // and "яблоко" then "apple" make a pair 3: re-pairing takes two presses
  press('яблоко')
  expect(pressed('яблоко')).toBe('true')
  press('apple')
  expect(status()).toBe('Pair 3: apple and яблоко. All items are paired.')

  // and a press on a paired item never selects it or pairs it with another item
  press('dog, pair 2')
  expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0)
  expect(status()).toBe('Pair 2 removed.')
  expect(item('apple, pair 3')).toBeTruthy()
})

test('[web-item-matching/R3-S8] Enter and Space act as a press only through the native button, and the View has one hidden polite status', () => {
  // given the View of R3-S1
  const { container } = render(<View content={content} lang="en" />)

  // when a key is pressed on an item
  const first = item('apple')
  first.focus()
  fireEvent.keyDown(first, { key: 'Enter' })
  fireEvent.keyDown(first, { key: ' ' })
  fireEvent.keyDown(first, { key: 'Escape' })

  // then the page's own code does nothing: the button is native and has no key handler of
  // the page, so only the click the browser makes of Enter and Space is a press
  expect(first.tagName).toBe('BUTTON')
  expect(pressed('apple')).toBe('false')
  expect(status()).toBe('')
  fireEvent.click(first)
  expect(pressed('apple')).toBe('true')

  // and the View has exactly one live region, polite, inside it and outside the lists, which
  // holds the message once
  const regions = container.querySelectorAll('[role="status"], [aria-live]')
  expect(regions).toHaveLength(1)
  expect(regions[0].getAttribute('aria-live')).not.toBe('assertive')
  expect(regions[0].closest('ul')).toBeNull()
  expect(container.firstElementChild?.contains(regions[0])).toBe(true)
  expect(regions[0].textContent).toBe('Selected: apple. Select its match.')
  expect(
    screen.getAllByText('Selected: apple. Select its match.'),
  ).toHaveLength(1)
})

test('[web-item-matching/R3-S8] Picking the same item again after a deselect announces it again, and the deselect leaves the status as it is', () => {
  render(<View content={content} lang="en" />)
  const words = () => (status() ?? '').replace(/\u00a0/g, '')
  const raw = () => document.querySelector('[role="status"]')?.textContent

  fireEvent.click(item('apple'))
  const first = raw()
  expect(words()).toBe('Selected: apple. Select its match.')

  // the deselect announces nothing new
  fireEvent.click(item('apple'))
  expect(raw()).toBe(first)

  // the same pick again changes the region's text, so it is read again, with the same words
  fireEvent.click(item('apple'))
  expect(words()).toBe('Selected: apple. Select its match.')
  expect(raw()).not.toBe(first)
  expect(pressed('apple')).toBe('true')
})

test('[web-item-matching/R3-S2] A paired item is named "text, pair n" with no space before the comma, and its badge stays visible', () => {
  const { container } = render(<View content={content} lang="en" />)
  press('apple')
  press('яблоко')
  const paired = item('apple, pair 1')
  expect(paired.getAttribute('aria-label')).toBe('apple, pair 1')
  expect(paired.querySelector('[aria-hidden="true"]')?.textContent).toBe('1')
  expect(container.querySelectorAll('[aria-label$=", pair 1"]')).toHaveLength(2)
})

const stored = [
  { left: 'apple', right: 'яблоко' },
  { left: 'dog', right: 'собака' },
  { left: 'house', right: 'дом' },
  { left: 'tree', right: 'дерево' },
]
const storedRights = stored.map((pair) => pair.right)
const rotate = (list: string[]) => [...list.slice(1), list[0]]

test('[web-item-matching/R3-S5] project gives the student shape with a stable shuffled right list, never in the stored order', () => {
  // given the payload
  const payload = { pairs: stored }

  // when project is called, twice
  const first = matchingEntry.project(payload)
  const second = matchingEntry.project(payload)

  // then the keys are exactly left and right, the lefts in the stored order, the rights a
  // permutation that is not the stored order, the same in both calls
  expect(Object.keys(first).sort()).toEqual(['left', 'right'])
  expect(first.left).toEqual(['apple', 'dog', 'house', 'tree'])
  expect([...first.right].sort()).toEqual([...storedRights].sort())
  expect(first.right).not.toEqual(storedRights)
  expect(second).toEqual(first)
  expect(JSON.stringify(first)).not.toContain('pairs')

  // and the shuffled order follows the two sets alone: the pairs in another order and the
  // rights assigned differently give the shuffled order or its rotation
  const shuffled = shuffledRights(first.left, storedRights)
  const reversed = matchingEntry.project({ pairs: [...stored].reverse() })
  const swapped = matchingEntry.project({
    pairs: stored.map((pair, at) => ({
      left: pair.left,
      right: storedRights[(at + 1) % 4],
    })),
  })
  for (const other of [reversed, swapped]) {
    expect([shuffled, rotate(shuffled)]).toContainEqual(other.right)
  }
  expect(first.right).toEqual(
    shuffled.every((v, at) => v === storedRights[at])
      ? rotate(shuffled)
      : shuffled,
  )

  // and a payload whose stored order is the shuffled order of its own texts is rotated by one
  const inLine = shuffled.map((right, at) => ({
    left: first.left[at],
    right,
  }))
  const rotated = matchingEntry.project({ pairs: inLine })
  expect(rotated.right).toEqual(rotate(shuffled))
  expect(rotated.right).not.toEqual(shuffled)
})

test('[web-item-matching/R3-S5] project is total over a corrupt payload and leaves out the pairs the View cannot hold', () => {
  const project = (payload: unknown) =>
    matchingEntry.project(
      payload as Parameters<typeof matchingEntry.project>[0],
    )
  const none = { left: [], right: [] }

  // given payloads with no pair, a null pair, a blank, a non-string and a repeated side
  // when project is called with each
  // then it never throws and leaves those pairs out
  expect(project(null)).toEqual(none)
  expect(project(undefined)).toEqual(none)
  expect(project('x')).toEqual(none)
  expect(project({ pairs: 'x' })).toEqual(none)
  expect(project({ pairs: [] })).toEqual(none)
  expect(project({ pairs: [null, 5, 'x', []] })).toEqual(none)
  expect(
    project({
      pairs: [
        null,
        { left: 'a', right: 'x' },
        { left: '  ', right: 'y' },
        { left: 'b', right: '\u2003' },
        { left: 3, right: 'z' },
        { left: 'c', right: null },
        { left: 'd' },
        { left: 'a', right: 'w' },
        { left: 'e', right: 'x' },
        { left: 'f', right: 'v' },
      ],
    }),
  ).toEqual({ left: ['a', 'f'], right: ['v', 'x'] })

  // and with one complete pair the result holds that pair's two texts
  expect(project({ pairs: [{ left: 'a', right: 'b' }] })).toEqual({
    left: ['a'],
    right: ['b'],
  })
  // and a payload with no pair left gives empty lists
  expect(project({ pairs: [{ left: '', right: '' }] })).toEqual(none)
})

const outline = (payload: unknown) =>
  matchingEntry.outlineText(
    payload as Parameters<typeof matchingEntry.outlineText>[0],
  )

test('[web-item-matching/R4-S3] outlineText gives the first pair as "left - right" and never throws', () => {
  // given the payloads
  // when outlineText is called with each
  // then the results are the first pair, the one non-blank side, or empty
  expect(
    outline({
      pairs: [
        { left: 'apple', right: 'яблоко' },
        { left: 'dog', right: 'собака' },
      ],
    }),
  ).toBe('apple - яблоко')
  expect(outline({ pairs: [{ left: '', right: 'x' }] })).toBe('x')
  expect(outline({ pairs: [{ left: 'a', right: '' }] })).toBe('a')
  expect(outline({ pairs: [{ left: '', right: '' }] })).toBe('')
  expect(outline({ pairs: [] })).toBe('')
  expect(outline(null)).toBe('')
  expect(outline({ pairs: 'x' })).toBe('')
  expect(outline({ pairs: [null, { left: 'go', right: 'идти' }] })).toBe(
    'go - идти',
  )
  expect(outline({ pairs: [{ left: 5, right: 'b' }] })).toBe('b')
  expect(outline({ pairs: [{ left: 'line one\nline two', right: 'r' }] })).toBe(
    'line one - r',
  )

  // and the separator is a space, an ASCII hyphen and a space, with no clamp or ellipsis
  const long = 'x'.repeat(500)
  const result = outline({ pairs: [{ left: long, right: long }] })
  expect(result).toBe(`${long} - ${long}`)
  expect(result).not.toContain('…')
})

test('[web-item-matching/R3-S4] A paired item of the other list is not taken over by a pending pick', () => {
  // given pair 1 made and "dog" pending
  render(<View content={content} lang="en" />)
  press('apple')
  press('яблоко')
  press('dog')

  // when the teacher presses the paired "яблоко" of the other list
  press('яблоко, pair 1')

  // then it undoes pair 1 and "dog" stays pending, unpaired
  expect(status()).toBe('Pair 1 removed.')
  expect(pressed('dog')).toBe('true')
  expect(pressed('яблоко')).toBe('false')
  expect(pressed('apple')).toBe('false')
})

test.each([
  { run: 'null', content: null, shown: [] },
  { run: 'a string for the left list', content: { left: 'x' }, shown: [] },
  {
    run: 'a number among the strings and no right list',
    content: { left: ['apple', 5, 'dog'] },
    shown: ['apple', 'dog'],
  },
  {
    run: 'a string for the right list',
    content: { left: ['apple'], right: 'яблоко' },
    shown: ['apple'],
  },
])(
  '[web-item-matching/R3-S1] The view over a corrupt content ($run) shows the string items and does not throw',
  ({ content, shown }) => {
    // given a content that is not a pair of lists of strings
    // when the View is shown
    const { container } = render(
      <View content={content as unknown as MatchingContent} lang="en" />,
    )

    // then only the string items are buttons, and with none the muted empty line shows
    expect(
      Array.from(container.querySelectorAll('button')).map(
        (button) => button.textContent,
      ),
    ).toEqual(shown)
    if (shown.length === 0) {
      expect(container.textContent).toBe(
        i18next.t('items.editor.preview.empty'),
      )
    }
  },
)

test('[web-item-matching/R7-S10] project offers the extras among the rights', () => {
  const project = (payload: unknown) =>
    matchingEntry.project(
      payload as Parameters<typeof matchingEntry.project>[0],
    )
  const none = { left: [], right: [] }

  // given the four pairs with extras that are blank, repeated, not a string or too long
  const long = 'a'.repeat(501)
  const payload = {
    pairs: stored,
    extraRights: ['cycling', '', '  ', 'яблоко', 'cycling', 5, long],
  }

  // when project is called, twice
  const first = project(payload)
  const second = project(payload)

  // then the keys are left and right alone, the rights the four, "cycling" and the long one,
  // in the same order in both calls
  expect(Object.keys(first).sort()).toEqual(['left', 'right'])
  expect([...first.right].sort()).toEqual(
    [...storedRights, 'cycling', long].sort(),
  )
  expect(second).toEqual(first)

  // and with no complete pair there is nothing, and a non-list counts as none
  expect(
    project({ pairs: [{ left: '', right: '' }], extraRights: ['x'] }),
  ).toEqual(none)
  expect(project({ pairs: stored, extraRights: 'cycling' })).toEqual(
    project({ pairs: stored }),
  )

  // and where every pair's right would stand at its own left index, the rights are rotated,
  // whether the extras after the pairs stand as stored or swapped
  const lefts = ['apple', 'dog', 'house']
  const shuffled = shuffledRights(lefts, ['a', 'b', 'c', 'd', 'e'])
  const inLine = lefts.map((left, at) => ({ left, right: shuffled[at] }))
  for (const extraRights of [
    [shuffled[3], shuffled[4]],
    [shuffled[4], shuffled[3]],
  ]) {
    const { right } = project({ pairs: inLine, extraRights })
    expect(right).toEqual(rotate(shuffled))
    expect(inLine.every((pair, at) => right[at] === pair.right)).toBe(false)
  }

  // and one pair with an extra is rotated too when its right would come first
  const [head, tail] = shuffledRights(['go'], ['x', 'y'])
  expect(
    project({ pairs: [{ left: 'go', right: head }], extraRights: [tail] })
      .right,
  ).toEqual([tail, head])
})
