import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
  type TestInfo,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { settingsStops } from './itemSettingsStops'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import { lessonUrl, seedStudent, isFrameRead } from './studentSetup'

// The Ordering item type (web-item-reorder R1, R2, R4) against the real backend: the picker, the
// draft flow, the layout of an entry and of the mode radios, the keys of the mode group and of
// the remove dialog, the limits the client does not check and the sticky footer. A run is
// 1280 CSS px wide on desktop-chromium and 360 on the two phone projects; a test that is for one
// kind says so in its first line. The layout is asserted as a rule read from the DOM and no
// width is fixed; the widths a run measures are attached to the test as annotations.

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

type Lang = 'en' | 'ru'

const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

// A teacher, a course, a lesson "Greetings" and one part "Vocabulary" through the API, then the
// width of the run set. The course of a Russian run teaches no language (`null`), as the other
// item specs have it.
async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang = 'en',
  width = phone ? 360 : 1280,
  // `null`: a course with no target language, for any UI language.
  targetLanguage: string | null = lang === 'ru' ? null : 'en',
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: lang === 'ru' ? 'ru' : 'en',
    targetLanguage,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const part = await post(page, `${lessons}/${lesson.id}/parts`, {
    title: 'Vocabulary',
  })
  const itemsPath = `${lessons}/${lesson.id}/parts/${part.id}/items`
  const url = `/teacher/courses/${course.id}/lessons/${lesson.id}`
  await page.setViewportSize({ width, height: 800 })
  return {
    itemsPath,
    url,
    open: async (query = '') => {
      await page.goto(`${url}${query}`)
      // an editor view at 360 has no "Add item"; the item's own pane is the sign
      if (query) await expect(pane(page, lang)).toBeVisible()
      else {
        await expect(
          page.getByRole('button', { name: copy(lang).items.add }).first(),
        ).toBeVisible()
      }
    },
  }
}

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
const outline = (page: Page, lang: Lang = 'en') =>
  page.getByRole('list', {
    name: copy(lang).items.listLabel.replace('{{title}}', 'Vocabulary'),
  })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })
const backButton = (page: Page) =>
  page.getByRole('button', { name: 'Back: Greetings' })
const name = (template: string, values: Record<string, number | string>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, String(value)),
    template,
  )
const entryOf = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('group', {
    name: name(copy(lang).items.reorder.entryHeading, { number }),
    exact: true,
  })
const textOf = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: name(copy(lang).items.reorder.textName, { number }),
    exact: true,
  })
const hintOf = (page: Page, number: number, lang: Lang = 'en') =>
  entryOf(page, number, lang).getByRole('textbox', {
    name: copy(lang).items.reorder.hintLabel,
    exact: true,
  })
const chipsOf = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('list', {
    name: name(copy(lang).items.reorder.chipsName, { number }),
    exact: true,
  })
const modeGroup = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('group', {
    name: copy(lang).items.reorder.mode.legend,
    exact: true,
  })
const modeRadio = (
  page: Page,
  mode: 'words' | 'sentences' | 'letters',
  lang: Lang = 'en',
) =>
  modeGroup(page, lang).getByRole('radio', {
    name: copy(lang).items.reorder.mode[mode],
    exact: true,
  })
const wordButton = (
  page: Page,
  which: 'up' | 'down',
  number: number,
  lang: Lang = 'en',
) =>
  pane(page, lang).getByRole('button', {
    name: name(copy(lang).items.move[`${which}For`], {
      title: name(copy(lang).items.reorder.entryHeading, { number }),
    }),
    exact: true,
  })
const removeButton = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: name(copy(lang).items.reorder.removeEntryFor, { number }),
    exact: true,
  })
const addEntry = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.reorder.addEntry,
    exact: true,
  })

// "Add item", then the entry "Ordering" (or «Расстановка по порядку»).
async function pickReorder(page: Page, lang: Lang = 'en') {
  // a pick is ignored while the part's items are still loading: wait for the empty part
  await expect(page.getByText(copy(lang).items.empty)).toBeVisible()
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  const entry = page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      name: new RegExp(copy(lang).items.types.reorder.full),
    })
  await entry.click()
  await expect(page).toHaveURL(/\?item=new$/)
  await expectTitleFocused(page, lang)
}

// Every request of the API sent from now on.
function recordRequests(page: Page) {
  const sent: Request[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/')) sent.push(request)
  })
  return sent
}

const writes = (sent: Request[]) =>
  sent.filter((request) => request.method() !== 'GET')

const postItem = (page: Page) =>
  page.waitForResponse(
    (item) =>
      item.request().method() === 'POST' && item.url().endsWith('/items'),
  )

async function noSideScroll(page: Page) {
  await settle(page)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
}

// Whether some point of `locator` that lies in the window is the topmost element there, so
// the element is not entirely hidden behind the footer, the tab bar or anything else.
function notHidden(locator: Locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const x = r.x + Math.min(r.width / 2, 8)
    const top = Math.max(r.top, 0)
    const bottom = Math.min(r.bottom, window.innerHeight)
    for (let y = top + 1; y < bottom; y += 4) {
      const hit = document.elementFromPoint(x, y)
      if (hit !== null && (hit === el || el.contains(hit))) return true
    }
    return false
  })
}

// The boxes that can cover a field: the footer of the pane and, at 360, the tab bar.
async function coversOf(page: Page, lang: Lang = 'en') {
  const covers = [(await pane(page).locator('footer').boundingBox())!]
  if (phone) {
    covers.push(
      (await page
        .getByRole('navigation', { name: copy(lang).rail.label })
        .boundingBox())!,
    )
  }
  return covers
}

// How far the box of `locator` reaches under the footer of the pane and, at 360, the tab bar,
// in CSS px (0 or less: clear of both).
async function overlaps(page: Page, locator: Locator, lang: Lang = 'en') {
  const covers = await coversOf(page, lang)
  const box = (await locator.boundingBox())!
  return covers.map(
    (cover) =>
      Math.min(box.y + box.height, cover.y + cover.height) -
      Math.max(box.y, cover.y),
  )
}

// Waits until the page has stopped scrolling (a focus may scroll it smoothly in WebKit).
async function scrollSettled(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const before = window.scrollY
            requestAnimationFrame(() =>
              requestAnimationFrame(() => resolve(window.scrollY - before)),
            )
          }),
      ),
    )
    .toBe(0)
}

async function expectClear(page: Page, locator: Locator, lang: Lang = 'en') {
  await scrollSettled(page)
  expect(await notHidden(locator)).toBe(true)
  for (const overlap of await overlaps(page, locator, lang))
    expect(overlap).toBeLessThanOrEqual(1)
}

// The first marked text area of entry `number` after a failed Save: the whole focus ring above
// it, the "Entry n" head, the text area and the first of its messages are in the window and
// clear of the footer and of the tab bar, whatever the height of the text area.
async function expectRingAndHead(page: Page, number: number) {
  await scrollSettled(page)
  const ring =
    (await px(page, '--focus-offset')) +
    (await px(page, '--border-width-strong'))
  const text = textOf(page, number)
  const box = (await text.boundingBox())!
  const head = (await entryOf(page, number)
    .getByRole('heading', { level: 3 })
    .boundingBox())!
  const message = (await entryOf(page, number)
    .getByRole('listitem')
    .first()
    .boundingBox())!
  expect(box.y - ring, 'the top of the ring').toBeGreaterThanOrEqual(-0.5)
  expect(head.y, 'the head').toBeGreaterThanOrEqual(0)
  expect(head.y + head.height, 'the head is above its text area').toBeLessThan(
    box.y,
  )
  const covers = [(await pane(page).locator('footer').boundingBox())!]
  if (phone)
    covers.push(
      (await page
        .getByRole('navigation', { name: en.rail.label })
        .boundingBox())!,
    )
  for (const cover of covers) {
    expect(message.y + message.height, 'the message').toBeLessThanOrEqual(
      cover.y + 1,
    )
  }
}

// A CSS value of a token as the browser computes it (a colour or a length).
function resolved(page: Page, property: string, value: string) {
  return page.evaluate(
    ([property, token]) => {
      const probe = document.createElement('div')
      probe.style.setProperty(property, token)
      document.body.append(probe)
      const result = getComputedStyle(probe).getPropertyValue(property)
      probe.remove()
      return result
    },
    [property, value],
  )
}

const px = async (page: Page, token: string) =>
  parseFloat(await resolved(page, 'width', `var(${token})`))

// The control is marked and described by its own message (the alert icon, no role).
async function expectMessage(control: Locator, message: string) {
  await expect(control).toHaveAttribute('aria-invalid', 'true')
  const found = await control.evaluate((el, expected) => {
    const ids = (el.getAttribute('aria-describedby') ?? '').split(' ')
    return ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null)
      .filter((node) => (node.textContent ?? '').trim() === expected)
      .map((node) => ({
        role: node.getAttribute('role'),
        icons: node.querySelectorAll('svg').length,
        clipped: node.scrollWidth - node.clientWidth,
        right: node.getBoundingClientRect().right,
      }))
  }, message)
  expect(found, message).toHaveLength(1)
  expect(found[0].role).toBeNull()
  expect(found[0].icons).toBe(1)
  return found[0]
}

type Rect = { x: number; y: number; width: number; height: number }
const rectOf = (locator: Locator): Promise<Rect> =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })
const right = (r: Rect) => r.x + r.width
const bottom = (r: Rect) => r.y + r.height
const centreY = (r: Rect) => r.y + r.height / 2
const near = (a: number, b: number, by = 1) =>
  expect(Math.abs(a - b), `${a} is within ${by} of ${b}`).toBeLessThanOrEqual(
    by,
  )
const touches = (a: Rect, b: Rect) =>
  a.x < right(b) && right(a) > b.x && a.y < bottom(b) && bottom(a) > b.y

// ---- The row in the outline (R1-S4) ----

const sentences = (lang: Lang) =>
  lang === 'ru'
    ? [
        'Сначала вода закипает при ста градусах Цельсия на уровне моря.',
        'Потом пар поднимается над кастрюлей и наполняет всю кухню теплом.',
      ]
    : [
        'First, the water boils at one hundred degrees Celsius at sea level.',
        'Then the steam rises from the pot and fills the whole kitchen with warmth.',
      ]

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R1-S4] The row shows the icon, the short name and the units, wrapped (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a part with a theory item and a reorder item in the mode sentences
    const lesson = await setup(page, playwright, baseURL, lang, 1280)
    const theory =
      lang === 'ru' ? 'Привет, меня зовут Анна.' : 'Hello, my name is Anna.'
    await post(page, lesson.itemsPath, {
      type: 'theory',
      payload: { text: theory },
    })
    const units = sentences(lang)
    const item = await post(page, lesson.itemsPath, {
      type: 'reorder',
      payload: { mode: 'sentences', entries: [{ units }] },
    })
    const full = units.join(' ')
    const short = copy(lang).items.types.reorder.short

    for (const width of phone ? [360] : [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await lesson.open()
      const at = `${lang} at ${width}`
      const row = outline(page, lang).getByRole('button', {
        name: `${short}, ${full}`,
        exact: true,
      })
      await expect(row).toBeVisible()
      await settle(page)

      // when the teacher opens the lesson page, then the row has the muted icon, the short name
      // in the type column without breaking the word, and the whole text wrapped, never clamped
      const read = await row.evaluate((el) => {
        const [icon, type, text] = [...el.querySelectorAll(':scope > span')]
        const lines = (node: Element) => {
          const range = document.createRange()
          range.selectNodeContents(node)
          return new Set(
            [...range.getClientRects()].map((r) => Math.round(r.y)),
          ).size
        }
        const textStyle = getComputedStyle(text)
        return {
          svgs: icon.querySelectorAll('svg').length,
          iconColor: getComputedStyle(icon).color,
          type: type.textContent,
          typeLines: lines(type),
          typeOver: type.scrollWidth - type.clientWidth,
          typeWidth: type.getBoundingClientRect().width,
          text: text.textContent,
          textLines: lines(text),
          textOver: text.scrollHeight - text.clientHeight,
          textHeight: text.getBoundingClientRect().height,
          line: parseFloat(textStyle.lineHeight),
          ellipsis: textStyle.textOverflow,
          clamp: textStyle.getPropertyValue('-webkit-line-clamp'),
        }
      })
      expect(read.svgs, at).toBe(1)
      expect(read.iconColor, at).toBe(
        await resolved(page, 'color', 'var(--color-text-muted)'),
      )
      expect(read.type, at).toBe(short)
      expect(read.typeLines, at).toBe(1)
      expect(read.typeOver, at).toBeLessThanOrEqual(0)
      expect(read.typeWidth, at).toBeLessThanOrEqual(
        (await px(page, '--type-label-width')) + 0.5,
      )
      expect(read.text, at).toBe(full)
      expect(read.ellipsis, at).not.toBe('ellipsis')
      expect(['none', '', 'normal'], at).toContain(read.clamp)
      expect(read.textOver, at).toBeLessThanOrEqual(0)
      expect(read.textHeight, at).toBeGreaterThanOrEqual(
        read.textLines * read.line - 1,
      )
      if (width === 360) expect(read.textLines, at).toBeGreaterThan(1)
      // the theory row beside it is not the selected one, and nothing scrolls sideways
      await expect(
        outline(page, lang).getByRole('button', {
          name: new RegExp(theory.slice(0, 10)),
        }),
      ).not.toHaveAttribute('aria-current', /.*/)
      await noSideScroll(page)

      // when the teacher chooses the row, the editor heading is the full name, and where the
      // outline stays beside it the row is marked as selected
      await row.click()
      await expect(
        pane(page, lang).getByRole('heading', {
          level: 2,
          name: copy(lang).items.types.reorder.full,
        }),
      ).toBeVisible()
      await expect(textOf(page, 1, lang)).toHaveValue(units.join('\n'))
      if (width > 360) await expect(row).toHaveAttribute('aria-current', 'true')
      await noSideScroll(page)
      expect(String(item.id)).not.toBe('')
    }
  })
}

// ---- The picker's group (R4-S1) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R4-S1] The picker lists "Ordering" after "Matching" in the group "Order and match" (${lang}, browser)`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the lesson page, at 1280 and at 360 CSS px
    const lesson = await setup(page, playwright, baseURL, lang, 1280, null)
    const t = copy(lang).items

    for (const width of phone ? [360] : [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await lesson.open()
      const at = `${lang} at ${width}`
      const sent = recordRequests(page)

      // when the teacher presses "Add item" (a pick is ignored while the items are loading)
      await expect(page.getByText(t.empty)).toBeVisible()
      await page.getByRole('button', { name: t.add }).first().click()
      const picker = page.getByRole('list', { name: t.picker.label })
      await expect(picker).toBeVisible()
      await settle(page)

      // then the group "Order and match" lists "Matching" and then "Ordering" (no count of the group: a later type may follow), each a native
      // button with its icon, the name in 600 and the muted line
      const group = picker.getByRole('list', { name: t.groups.orderMatch })
      const buttons = group.getByRole('button')
      for (const [at2, code] of (['matching', 'reorder'] as const).entries()) {
        const entry = buttons.nth(at2)
        await expect(entry, at).toContainText(t.types[code].full)
        await expect(entry, at).toContainText(t.types[code].description)
        await expect(entry.locator('svg'), at).toHaveCount(1)
        await expect(
          entry.getByText(t.types[code].full, { exact: true }),
        ).toHaveCSS('font-weight', '600')
        await expect(
          entry.getByText(t.types[code].description, { exact: true }),
        ).toHaveCSS(
          'color',
          await resolved(page, 'color', 'var(--color-text-muted)'),
        )
        // nothing of the entry is clipped
        const clipped = await entry.evaluate((el) =>
          [el, ...el.querySelectorAll('*')].map((node) => [
            node.scrollWidth - node.clientWidth,
            node.scrollHeight - node.clientHeight,
          ]),
        )
        for (const [across, down] of clipped) {
          expect(across, at).toBeLessThanOrEqual(0)
          expect(down, at).toBeLessThanOrEqual(0)
        }
      }
      // and the other groups hold their entries
      for (const [key, count] of [
        // six and, as this course has no target language, "Term list"
        ['material', 7],
        ['gaps', 3],
        ['questions', 4],
      ] as const) {
        await expect(
          picker.getByRole('list', { name: t.groups[key] }).getByRole('button'),
          `${at} ${key}`,
        ).toHaveCount(count)
      }
      // the groups stand in the order of the registry: Order and match last
      const [before, after] = await Promise.all([
        rectOf(picker.getByRole('list', { name: t.groups.questions })),
        rectOf(group),
      ])
      expect(bottom(before), at).toBeLessThanOrEqual(after.y + 1)
      await noSideScroll(page)

      // and a pick of "Ordering" opens the draft and sends nothing
      await buttons.nth(1).click()
      await expect(page).toHaveURL(/\?item=new$/)
      await expect(textOf(page, 1, lang)).toBeVisible()
      await settle(page)
      expect(sent.map((request) => request.url())).toEqual([])
    }
  })
}

// ---- The pick and the first Save (R1-S5), Discard (R1-S6) ----

const sentence = 'I like green apples'

test('[web-item-reorder/R1-S5] A pick of "Ordering" opens the draft and the first Save creates the item, against the real backend', async ({
  page,
  playwright,
  baseURL,
}, info) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)

  // when the teacher activates "Ordering"
  await pickReorder(page)

  // then no request was sent, the editor shows the mode "Words" checked, one entry with its text
  // empty, no chip and the count, the counters, the three word buttons disabled and the muted
  // preview line in place of the box
  await expect(modeRadio(page, 'words')).toBeChecked()
  await expect(modeRadio(page, 'sentences')).not.toBeChecked()
  await expect(modeRadio(page, 'letters')).not.toBeChecked()
  await expect(textOf(page, 1)).toHaveValue('')
  await expect(chipsOf(page, 1)).toHaveCount(0)
  await expect(entryOf(page, 1).getByText('0 of 25 units')).toBeVisible()
  await expect(pane(page).getByText('Entries: 1 of 25')).toBeVisible()
  await expect(
    pane(page).getByText('Units in all entries: 0 of 200'),
  ).toBeVisible()
  await expect(wordButton(page, 'up', 1)).toBeDisabled()
  await expect(wordButton(page, 'down', 1)).toBeDisabled()
  await expect(removeButton(page, 1)).toBeDisabled()
  await expect(pane(page).getByText(en.items.draft.preview)).toBeVisible()
  await expect(pane(page).getByText(en.items.draft.notSaved)).toBeVisible()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  // the top of the first text area of a new draft (against the 640 CSS px fold of a phone)
  const top = await textOf(page, 1).evaluate(
    (el) => el.getBoundingClientRect().top + window.scrollY,
  )
  info.annotations.push({
    type: 'measured',
    description: `first text area top ${top}`,
  })

  // and at 1280 the part holds one row with the note, at 360 no draft row is shown; the address
  // holds `?item=new`
  if (phone) {
    await expect(
      page.getByRole('list', { name: en.parts.listLabel }),
    ).toHaveCount(0)
    await expect(backButton(page)).toBeVisible()
  } else {
    await expect(outline(page).getByRole('button')).toHaveCount(1)
    await expect(
      outline(page).getByRole('button', {
        name: 'Order, Not saved yet',
        exact: true,
      }),
    ).toBeVisible()
  }
  await expect(page).toHaveURL(/\?item=new$/)

  // when the text is typed, then the chips read the four words and the count follows
  await textOf(page, 1).fill(sentence)
  await expect(chipsOf(page, 1).getByRole('listitem')).toHaveText([
    'I',
    'like',
    'green',
    'apples',
  ])
  await expect(entryOf(page, 1).getByText('4 of 25 units')).toBeVisible()
  expect(writes(sent)).toEqual([])

  // and "Save" is pressed once
  const [response] = await Promise.all([
    postItem(page),
    saveButton(page).click(),
  ])

  // then exactly one POST was sent, with that body and no title and no hint key
  const posts = writes(sent)
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON()).toEqual({
    type: 'reorder',
    payload: {
      mode: 'words',
      entries: [{ units: ['I', 'like', 'green', 'apples'] }],
    },
  })
  expect(Object.keys(posts[0].postDataJSON())).not.toContain('title')
  expect(Object.keys(posts[0].postDataJSON().payload.entries[0])).not.toContain(
    'hint',
  )

  // and the 201 gives the new id in the address, the note, the box with the View and the focus
  // on the heading
  expect(response.status()).toBe(201)
  const created = (await response.json()) as { id: string | number }
  await expect(page).toHaveURL(new RegExp(`\\?item=${created.id}$`))
  await expect(
    pane(page).getByText(en.items.editor.note.saved, { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByRole('heading', {
      level: 2,
      name: en.items.types.reorder.full,
    }),
  ).toBeFocused()
  await expect(
    pane(page).getByRole('heading', { name: en.items.editor.preview.heading }),
  ).toBeVisible()

  // and the part holds exactly one row with the new id (at 360 after the back button)
  if (phone) {
    await expect(backButton(page)).toBeVisible()
    await backButton(page).click()
  }
  await expect(outline(page).getByRole('button')).toHaveCount(1)
  await expect(
    outline(page).getByRole('button', {
      name: `Order, ${sentence}`,
      exact: true,
    }),
  ).toBeVisible()
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as { id: string | number }[]
  expect(listed.map((item) => item.id)).toEqual([created.id])
  expect(writes(sent)).toHaveLength(1)
})

test('[web-item-reorder/R1-S6] Discarding an edited reorder draft sends nothing, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and edited with text in the entry
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickReorder(page)
  const sent = recordRequests(page)
  await textOf(page, 1).fill(sentence)
  await expect(chipsOf(page, 1).getByRole('listitem')).toHaveCount(4)

  // when the teacher presses "Discard"
  await pane(page)
    .getByRole('button', { name: en.items.editor.discard, exact: true })
    .click()

  // then "Discard changes?" is asked first
  const dialog = page.getByRole('dialog', { name: en.items.discard.title })
  await expect(dialog).toBeVisible()
  expect(sent.map((request) => request.url())).toEqual([])

  // and after "Discard changes" focus is on "Add item" and the part holds no item
  await dialog
    .getByRole('button', { name: en.items.discard.confirm, exact: true })
    .click()
  await expect(dialog).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.items.add }).first(),
  ).toBeFocused()
  // (at 360 the outline is shown again, with no draft row)
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toBeVisible()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  await expect(page).not.toHaveURL(/\?item=/)

  // and no POST and no other request of an item was sent during the run
  expect(writes(sent)).toEqual([])
  expect(
    sent.filter((request) => /\/items\/[^/?]+/.test(request.url())),
  ).toEqual([])
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as unknown[]
  expect(listed).toEqual([])
})

// ---- The layout of an entry and of the mode radios (R2-S2) ----

async function ringOf(control: Locator) {
  await control.page().keyboard.press('Shift')
  await control.focus()
  // a focus may scroll the page smoothly: read the ring and its neighbours once it has stopped
  await scrollSettled(control.page())
  return control.evaluate((el) => {
    const style = getComputedStyle(el)
    const width = parseFloat(style.outlineWidth)
    const offset = parseFloat(style.outlineOffset)
    const r = el.getBoundingClientRect()
    return {
      x: r.x - width - offset,
      y: r.y - width - offset,
      width: r.width + 2 * (width + offset),
      height: r.height + 2 * (width + offset),
      outline: width,
      offset,
      style: style.outlineStyle,
    }
  })
}

// The classes of the elements of an entry that a container query or a width media query of the
// page's own style sheets mentions.
function widthRulesOn(scope: Locator) {
  return scope.evaluate((root) => {
    const used = new Set<string>()
    for (const el of [root, ...root.querySelectorAll('*')])
      for (const each of el.classList) used.add(each)
    const found: string[] = []
    const mentions = (rule: CSSRule) =>
      [...used].some((each) => rule.cssText.includes(`.${each}`))
    const walk = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule.constructor.name === 'CSSContainerRule' && mentions(rule))
          found.push(rule.cssText.slice(0, 60))
        if (
          rule.constructor.name === 'CSSMediaRule' &&
          /width/.test((rule as CSSMediaRule).conditionText) &&
          mentions(rule)
        )
          found.push(rule.cssText.slice(0, 60))
        if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules)
          walk((rule as CSSGroupingRule).cssRules)
      }
    }
    for (const sheet of document.styleSheets) {
      try {
        walk(sheet.cssRules)
      } catch {
        continue
      }
    }
    return found
  })
}

const hundred = (lang: Lang) => (lang === 'ru' ? 'я' : 'a').repeat(100)
const layoutPayload = (lang: Lang) => ({
  mode: 'words',
  entries: [
    { units: [lang === 'ru' ? 'Привет' : 'Hi', hundred(lang)] },
    {
      units:
        lang === 'ru'
          ? [
              'Я',
              'люблю',
              'зелёные',
              'яблоки',
              'и',
              'свежие',
              'красные',
              'груши',
            ]
          : ['I', 'like', 'green', 'apples', 'and', 'fresh', 'red', 'pears'],
    },
  ],
})

const layoutWidths = () => (phone ? [360] : [1280, 1440, 1600, 1920])

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R2-S2] An entry is stacked at every width, the mode radios are stacked, and nothing touches or overflows (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    // given an item in the mode words with two entries, one holding a word of 100 letters
    const lesson = await setup(
      page,
      playwright,
      baseURL,
      lang,
      layoutWidths()[0],
    )
    const item = await post(page, lesson.itemsPath, {
      type: 'reorder',
      payload: layoutPayload(lang),
    })
    const coarse = await page.evaluate(
      () => window.matchMedia('(pointer: coarse)').matches,
    )
    expect(coarse, 'the phone projects have a touch pointer').toBe(phone)

    for (const width of layoutWidths()) {
      await page.setViewportSize({ width, height: 800 })
      await lesson.open(`?item=${item.id}`)
      await expect(textOf(page, 2, lang)).toBeVisible()
      await expect(chipsOf(page, 2, lang).getByRole('listitem')).toHaveCount(8)
      await settle(page)
      const at = `${lang} at ${width}`

      const space = {
        inline: await px(page, '--space-inline'),
        group: await px(page, '--space-group'),
        button: await px(page, '--space-button-gap'),
        section: await px(page, '--space-section'),
        border: await px(page, '--border-width'),
        strong: await px(page, '--border-width-strong'),
        focusOffset: await px(page, '--focus-offset'),
        icon: await px(page, '--icon-size'),
        action: await px(page, '--row-action-size'),
        control: await px(page, '--control-height'),
      }

      // the mode radios: one column in every run, the left edges equal, each radio's top below
      // the bottom of the one before it by at least `--space-inline`, the native box inset like
      // text, and the instruction wrapping inside the column
      const modes = modeGroup(page, lang)
      const radios = modes.getByRole('radio')
      await expect(radios).toHaveCount(3)
      const labels = radios.locator('xpath=..')
      const legend = modes.locator('legend')
      const [legendBox, ...labelBoxes] = await Promise.all([
        rectOf(legend),
        ...[0, 1, 2].map((each) => rectOf(labels.nth(each))),
      ])
      const inputBoxes = await Promise.all(
        [0, 1, 2].map((each) => rectOf(radios.nth(each))),
      )
      const column = await rectOf(textOf(page, 1, lang))
      info.annotations.push({
        type: 'measured',
        description: `${at}: form column ${column.width}, radios ${labelBoxes.map((each) => each.width.toFixed(1)).join(' / ')}, in one row ${(labelBoxes.reduce((sum, each) => sum + each.width, 0) + 2 * space.inline).toFixed(1)}`,
      })
      for (let each = 1; each < 3; each++) {
        near(labelBoxes[each].x, labelBoxes[0].x, 0.5)
        expect(
          labelBoxes[each].y - bottom(labelBoxes[each - 1]),
          `${at}: radio ${each} is a gap below radio ${each - 1}`,
        ).toBeGreaterThanOrEqual(space.inline - 1)
      }
      const inset = (space.action - space.icon) / 2
      near(inputBoxes[0].x - legendBox.x, inset, 0.5)
      near(inputBoxes[0].width, space.icon, 0.5)
      near(legendBox.x, column.x, 0.5)
      expect(labelBoxes[0].y).toBeGreaterThanOrEqual(bottom(legendBox) - 1)
      for (const label of labelBoxes)
        expect(label.height).toBeGreaterThanOrEqual(space.action - 0.5)
      for (let a = 0; a < 3; a++)
        for (let b = a + 1; b < 3; b++)
          expect(touches(labelBoxes[a], labelBoxes[b])).toBe(false)
      const instruction = pane(page, lang).getByText(
        copy(lang).items.reorder.mode.hint.words.replace(
          '{{max, number}}',
          '100',
        ),
        { exact: true },
      )
      const instructionBox = await rectOf(instruction)
      expect(right(instructionBox), at).toBeLessThanOrEqual(right(column) + 0.5)
      expect(
        await instruction.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(0)
      // the ring of each radio is complete, stays inside its own label and touches no other
      for (let each = 0; each < 3; each++) {
        const ring = await ringOf(radios.nth(each))
        expect(ring.style).not.toBe('none')
        expect(ring.outline).toBeCloseTo(space.strong, 1)
        expect(ring.offset).toBeCloseTo(space.focusOffset, 1)
        expect(ring.x).toBeGreaterThanOrEqual(0)
        expect(ring.x + ring.width).toBeLessThanOrEqual(width)
        const own = await rectOf(labels.nth(each))
        expect(ring.x).toBeGreaterThanOrEqual(own.x - 0.5)
        expect(ring.x + ring.width).toBeLessThanOrEqual(right(own) + 0.5)
        expect(ring.y).toBeGreaterThanOrEqual(own.y - 0.5)
        expect(ring.y + ring.height).toBeLessThanOrEqual(bottom(own) + 0.5)
        for (let other = 0; other < 3; other++) {
          if (other === each) continue
          expect(touches(ring, await rectOf(labels.nth(other)))).toBe(false)
        }
      }

      for (const number of [1, 2]) {
        const block = entryOf(page, number, lang)
        const area = textOf(page, number, lang)
        const hint = hintOf(page, number, lang)
        const chips = chipsOf(page, number, lang)

        // no container query and no width media query reaches the entry
        expect(await widthRulesOn(block), at).toEqual([])

        // one stacked block: head, text area, units (chips and count), hint field, each
        // `--space-group` under the one before, left edges equal, the text area and the hint
        // input as wide as the block, the chips and the count at most as wide
        const parts = block.locator(':scope > *')
        await expect(parts).toHaveCount(4)
        const [blockBox, headBox, areaWrap, unitsBox, hintWrap] =
          await Promise.all([
            rectOf(block),
            rectOf(parts.nth(0)),
            rectOf(parts.nth(1)),
            rectOf(parts.nth(2)),
            rectOf(parts.nth(3)),
          ])
        const areaBox = await rectOf(area)
        const hintBox = await rectOf(hint)
        near(areaBox.width, blockBox.width)
        near(hintBox.width, blockBox.width)
        for (const box of [headBox, areaWrap, unitsBox, hintWrap])
          near(box.x, blockBox.x, 0.5)
        near(areaBox.x, blockBox.x, 0.5)
        near(hintBox.x, blockBox.x, 0.5)
        near(areaWrap.y - bottom(headBox), space.group, 1.5)
        near(unitsBox.y - bottom(areaWrap), space.group, 1.5)
        near(hintWrap.y - bottom(unitsBox), space.group, 1.5)
        const chipsBox = await rectOf(chips)
        const countBox = await rectOf(parts.nth(2).locator(':scope > p'))
        expect(chipsBox.width).toBeLessThanOrEqual(blockBox.width + 0.5)
        expect(countBox.width).toBeLessThanOrEqual(blockBox.width + 0.5)
        near(chipsBox.x, blockBox.x, 0.5)
        near(countBox.x, blockBox.x, 0.5)

        // the chips: one wrapping row, `--space-inline` between chips on a line and between
        // lines, every chip's right edge inside the list's box; no count of lines is asserted
        const gaps = await chips.evaluate((el) => ({
          column: parseFloat(getComputedStyle(el).columnGap),
          row: parseFloat(getComputedStyle(el).rowGap),
        }))
        expect(gaps.column).toBeCloseTo(space.inline, 1)
        expect(gaps.row).toBeCloseTo(space.inline, 1)
        const items = chips.getByRole('listitem')
        const chipBoxes = await Promise.all(
          Array.from({ length: await items.count() }, (_, each) =>
            rectOf(items.nth(each)),
          ),
        )
        for (const [each, box] of chipBoxes.entries()) {
          expect(right(box), `${at} chip ${each}`).toBeLessThanOrEqual(
            right(chipsBox) + 0.5,
          )
          expect(box.x).toBeGreaterThanOrEqual(chipsBox.x - 0.5)
          if (each === 0) continue
          const before = chipBoxes[each - 1]
          if (Math.abs(before.y - box.y) < 1) {
            near(box.x - right(before), space.inline, 0.5)
          } else {
            expect(box.y).toBeGreaterThanOrEqual(
              bottom(before) + space.inline - 1,
            )
          }
        }
        if (number === 1) {
          // the word of 100 letters wraps inside its own chip
          const long = items.nth(1)
          await expect(long).toHaveCSS('overflow-wrap', 'anywhere')
          expect(
            await long.evaluate((el) => el.scrollWidth - el.clientWidth),
          ).toBeLessThanOrEqual(0)
          expect(chipBoxes[1].width).toBeLessThanOrEqual(chipsBox.width + 0.5)
          await expect(long).toHaveText(hundred(lang))
        }

        // the head: the heading and the three word buttons; it wraps under the heading by the
        // same rule, and the buttons are a control high and apart
        const heading = block.getByRole('heading', { level: 3 })
        const head = parts.nth(0)
        const buttons = head.getByRole('button')
        await expect(buttons).toHaveCount(3)
        const headingBox = await rectOf(heading)
        const actionsBox = await rectOf(buttons.first().locator('xpath=..'))
        const headGap = await head.evaluate((el) => ({
          column: parseFloat(getComputedStyle(el).columnGap),
          row: parseFloat(getComputedStyle(el).rowGap),
        }))
        const headNeeds = headingBox.width + headGap.column + actionsBox.width
        if (Math.abs(headNeeds - headBox.width) > 1) {
          expect(
            actionsBox.y >= bottom(headingBox) - 1,
            `${at} entry ${number}: the head wraps by the rule`,
          ).toBe(headNeeds > headBox.width)
        }
        if (actionsBox.y >= bottom(headingBox) - 1)
          expect(actionsBox.y - bottom(headingBox)).toBeGreaterThanOrEqual(
            headGap.row - 1,
          )
        const buttonBoxes = await Promise.all(
          [0, 1, 2].map((each) => rectOf(buttons.nth(each))),
        )
        for (const [each, box] of buttonBoxes.entries()) {
          expect(box.height).toBeGreaterThanOrEqual(
            (coarse ? space.control : space.action) - 0.5,
          )
          expect(bottom(box)).toBeLessThanOrEqual(areaBox.y - 1)
          if (each === 0) continue
          const before = buttonBoxes[each - 1]
          if (Math.abs(centreY(before) - centreY(box)) < 2)
            near(box.x - right(before), space.button)
          else
            expect(box.y - bottom(before)).toBeGreaterThanOrEqual(
              space.inline - 1,
            )
        }

        // the focus ring of a button, of the text area and of the hint input is complete and
        // touches no neighbour; a focus may scroll the page, so the neighbours are read again
        // after each focus
        const live = async () => ({
          buttons: await Promise.all(
            [0, 1, 2].map((each) => rectOf(buttons.nth(each))),
          ),
          area: await rectOf(area),
          chips: await rectOf(chips),
        })
        for (const each of [0, 1, 2]) {
          // a disabled button takes no focus: "Up" of the first and "Down" of the last entry
          if (await buttons.nth(each).isDisabled()) continue
          const ring = await ringOf(buttons.nth(each))
          const near = await live()
          expect(ring.style).not.toBe('none')
          expect(ring.outline).toBeCloseTo(space.strong, 1)
          expect(ring.offset).toBeCloseTo(space.focusOffset, 1)
          expect(ring.x).toBeGreaterThanOrEqual(0)
          expect(ring.x + ring.width).toBeLessThanOrEqual(width)
          expect(ring.x).toBeLessThanOrEqual(near.buttons[each].x)
          expect(
            touches(ring, near.area),
            `${at}: a button ring and the text`,
          ).toBe(false)
          for (const [other, otherBox] of near.buttons.entries()) {
            if (other !== each) expect(touches(ring, otherBox)).toBe(false)
          }
        }
        const areaRing = await ringOf(area)
        const afterArea = await live()
        expect(areaRing.style).not.toBe('none')
        expect(areaRing.outline).toBeCloseTo(space.strong, 1)
        expect(areaRing.offset).toBeCloseTo(space.focusOffset, 1)
        expect(areaRing.x).toBeGreaterThanOrEqual(0)
        expect(areaRing.x + areaRing.width).toBeLessThanOrEqual(width)
        for (const box of afterArea.buttons)
          expect(touches(areaRing, box)).toBe(false)
        expect(touches(areaRing, afterArea.chips)).toBe(false)
        const hintRing = await ringOf(hint)
        const afterHint = await live()
        expect(touches(hintRing, afterHint.area)).toBe(false)
        expect(touches(hintRing, afterHint.chips)).toBe(false)

        // the 100-letter word wraps inside the text area
        if (number === 1) {
          expect(
            await area.evaluate((el) => el.scrollWidth - el.clientWidth),
          ).toBeLessThanOrEqual(0)
        }
      }

      // entries are told apart by a `--color-divider` top edge and `--space-section` of
      // padding, the first has none
      const first = entryOf(page, 1, lang).locator('xpath=..')
      const second = entryOf(page, 2, lang).locator('xpath=..')
      await expect(first).toHaveCSS('border-top-width', '0px')
      await expect(second).toHaveCSS('border-top-width', `${space.border}px`)
      await expect(second).toHaveCSS(
        'border-top-color',
        await resolved(page, 'border-top-color', 'var(--color-divider)'),
      )
      await expect(second).toHaveCSS('padding-top', `${space.section}px`)

      await noSideScroll(page)
    }
  })
}

// ---- The keys (R2-S18, R2-S20) ----

test('[web-item-reorder/R2-S18] The mode radios change by key, and focus stays on the checked radio', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run: the keys')
  test.skip(
    browserName === 'webkit',
    'Tab and Shift+Tab into a radio group differ in WebKit',
  )
  // given the item of R2-S13
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'reorder',
    payload: {
      mode: 'words',
      entries: [
        { units: ['I', 'like', 'green', 'apples'] },
        { units: ['cat', 'dog'] },
      ],
    },
  })
  await lesson.open(`?item=${item.id}`)
  await expect(modeRadio(page, 'words')).toBeChecked()
  const tab = tabKey(browserName)
  const sent = recordRequests(page)
  await page.evaluate(() => {
    const w = window as unknown as { changes: string[] }
    w.changes = []
    document.addEventListener(
      'change',
      (event) => {
        const input = event.target as HTMLInputElement
        if (input.type === 'radio')
          w.changes.push(input.labels?.[0]?.textContent ?? '')
      },
      true,
    )
  })
  const changes = () =>
    page.evaluate(() => (window as unknown as { changes: string[] }).changes)
  const status = pane(page)
    .getByRole('group', { name: en.items.reorder.label, exact: true })
    .getByRole('status')

  // when the teacher presses Tab from the Title field to the mode group
  await pane(page)
    .getByRole('textbox', { name: en.items.editor.titleLabel })
    .focus()
  await page.keyboard.press(tab)

  // then the group is one Tab stop: the checked radio, "Words"
  await expect(modeRadio(page, 'words')).toBeFocused()

  // and the first ArrowDown checks "Sentences", the second "Letters", each change once and the
  // focus on the radio just checked
  await page.keyboard.press('ArrowDown')
  await expect(modeRadio(page, 'sentences')).toBeChecked()
  await expect(modeRadio(page, 'sentences')).toBeFocused()
  expect(await changes()).toEqual([en.items.reorder.mode.sentences])
  await expect(status).toHaveText('')
  await page.keyboard.press('ArrowDown')
  await expect(modeRadio(page, 'letters')).toBeChecked()
  await expect(modeRadio(page, 'letters')).toBeFocused()
  expect(await changes()).toEqual([
    en.items.reorder.mode.sentences,
    en.items.reorder.mode.letters,
  ])
  // the status reads "Entry 1 does not fit this mode." once, after the change to Letters only
  await expect(status).toHaveText('Entry 1 does not fit this mode.')
  await expect(
    pane(page).getByText('Entry 1 does not fit this mode.'),
  ).toHaveCount(2) // the visible line and the status region

  // and ArrowUp checks "Sentences" again
  await page.keyboard.press('ArrowUp')
  await expect(modeRadio(page, 'sentences')).toBeChecked()
  await expect(modeRadio(page, 'sentences')).toBeFocused()
  expect(await changes()).toHaveLength(3)

  // and Tab leaves the group to "Down: Entry 1" ("Up: Entry 1" is disabled)
  await expect(wordButton(page, 'up', 1)).toBeDisabled()
  await page.keyboard.press(tab)
  await expect(wordButton(page, 'down', 1)).toBeFocused()

  // and Space on a focused unchecked radio checks it as a click does
  await modeRadio(page, 'letters').focus()
  await expect(modeRadio(page, 'letters')).not.toBeChecked()
  await page.keyboard.press('Space')
  await expect(modeRadio(page, 'letters')).toBeChecked()
  await expect(modeRadio(page, 'letters')).toBeFocused()
  expect((await changes()).at(-1)).toBe(en.items.reorder.mode.letters)
  expect(await changes()).toHaveLength(4)
  expect(writes(sent)).toEqual([])
})

test('[web-item-reorder/R2-S20] "Remove entry" asks first, and each way out of the dialog puts focus on a named control', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run: the keys')
  test.skip(browserName === 'webkit', 'the dialog keys differ in WebKit')
  // given a saved item with the entries A, B, C and D
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'reorder',
    payload: {
      mode: 'words',
      entries: ['A', 'B', 'C', 'D'].map((letter) => ({
        units: [`${letter}1`, `${letter}2`],
        hint: `Hint ${letter}`,
      })),
    },
  })
  await lesson.open(`?item=${item.id}`)
  await expect(textOf(page, 4)).toHaveValue('D1 D2')
  const sent = recordRequests(page)
  const dialog = page.getByRole('dialog', {
    name: name(en.items.reorder.removeDialog.title, { number: 2 }),
  })
  const opener = removeButton(page, 2)
  const same = async () => {
    for (const [at, letter] of ['A', 'B', 'C', 'D'].entries()) {
      await expect(textOf(page, at + 1)).toHaveValue(`${letter}1 ${letter}2`)
      await expect(hintOf(page, at + 1)).toHaveValue(`Hint ${letter}`)
    }
    await expect(
      pane(page).getByRole('heading', { level: 3, name: /^Entry \d$/ }),
    ).toHaveCount(4)
    await expect(
      pane(page).getByText(en.items.editor.note.unsaved, { exact: true }),
    ).toHaveCount(0)
  }

  // when the teacher presses "Remove entry 2"
  await opener.click()

  // then the modal dialog opens with the text, "Keep entry" first and focused, then the danger
  // "Remove entry"; nothing is removed and no request is sent
  await expect(dialog).toBeVisible()
  await expect(
    dialog.getByText(name(en.items.reorder.removeDialog.body, { number: 2 })),
  ).toBeVisible()
  await expect(dialog.getByText('This cannot be undone.')).toHaveCount(0)
  const keep = dialog.getByRole('button', {
    name: en.items.reorder.removeDialog.cancel,
    exact: true,
  })
  const confirm = dialog.getByRole('button', {
    name: en.items.reorder.removeDialog.confirm,
    exact: true,
  })
  await expect(keep).toBeFocused()
  const order = await dialog
    .getByRole('button')
    .evaluateAll((all) => all.map((el) => el.textContent ?? ''))
  expect(order.indexOf(en.items.reorder.removeDialog.cancel)).toBeLessThan(
    order.indexOf(en.items.reorder.removeDialog.confirm),
  )
  await page.keyboard.press(tabKey(browserName))
  await expect(confirm).toBeFocused()
  // the dialog's confirm is the only danger look; the entry's own button stays a muted word
  expect(
    await confirm.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).not.toBe(
    await opener.evaluate((el) => getComputedStyle(el).backgroundColor),
  )
  expect(await opener.evaluate((el) => getComputedStyle(el).color)).toBe(
    await wordButton(page, 'up', 2).evaluate(
      (el) => getComputedStyle(el).color,
    ),
  )
  await same()

  // and "Keep entry" closes it with the entry unchanged and focus back on "Remove entry 2"
  await keep.click()
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
  await same()

  // and Escape closes it the same way
  await opener.click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
  await same()

  // and the dialog's close button closes it the same way
  await opener.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: en.ui.closeDialog }).click()
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
  await same()
  expect(sent.map((request) => request.url())).toEqual([])
})

// ---- The chips' computed look (R2-S9) and "Add entry" at the end of a long page (R2-S19) ----

test('[web-item-reorder/R2-S9] A chip has the sunken look and an over-limit chip the danger look, as the browser computes them', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(
    phone,
    'a desktop run: the computed styles do not depend on the width',
  )
  // given a draft in the mode letters with the text "abcde f" (the first unit is over the limit)
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickReorder(page)
  await modeRadio(page, 'letters').check()
  await textOf(page, 1).fill('abcde f')
  const chips = chipsOf(page, 1).getByRole('listitem')
  await expect(chips).toHaveCount(2)
  await settle(page)

  // when the computed styles of the chips are read
  const read = (chip: Locator) =>
    chip.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        paddingBlock: style.paddingTop,
        paddingBlockEnd: style.paddingBottom,
        paddingInline: style.paddingLeft,
        paddingInlineEnd: style.paddingRight,
        radius: style.borderTopLeftRadius,
        size: style.fontSize,
        background: style.backgroundColor,
        color: style.color,
        border: style.borderTopWidth,
      }
    })
  const [over, normal] = [await read(chips.nth(0)), await read(chips.nth(1))]
  const length = (token: string) => resolved(page, 'width', `var(${token})`)
  const colour = (token: string) =>
    resolved(page, 'background-color', `var(${token})`)

  // then the normal chip has the sunken fill, the text colour, the radius, the padding
  // "adjacent by inline", the base size and no border
  expect(normal.background).toBe(await colour('--color-surface-sunken'))
  expect(normal.color).toBe(await colour('--color-text'))
  expect(normal.radius).toBe(await length('--radius'))
  expect(normal.paddingBlock).toBe(await length('--space-adjacent'))
  expect(normal.paddingBlockEnd).toBe(await length('--space-adjacent'))
  expect(normal.paddingInline).toBe(await length('--space-inline'))
  expect(normal.paddingInlineEnd).toBe(await length('--space-inline'))
  expect(normal.size).toBe(await length('--text-base'))
  expect(normal.border).toBe('0px')

  // and the over-limit chip has the danger fill and text, the same shape and the alert icon
  expect(over.background).toBe(await colour('--color-danger-background'))
  expect(over.color).toBe(await colour('--color-danger-text'))
  expect(over.radius).toBe(normal.radius)
  expect(over.paddingInline).toBe(normal.paddingInline)
  await expect(chips.nth(0).locator('svg')).toHaveCount(1)
  await expect(chips.nth(1).locator('svg')).toHaveCount(0)
})

test('[web-item-reorder/R2-S19] "Add entry" at the end of a long page scrolls the new text area into view, clear of the footer and the tab bar', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a draft of nine entries, so the page scrolls, the page scrolled to its end
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickReorder(page)
  for (let count = 1; count < 9; count++) await addEntry(page).click()
  await expect(textOf(page, 9)).toBeVisible()
  await addEntry(page).scrollIntoViewIfNeeded()
  await settle(page)
  const sent = recordRequests(page)

  // when the teacher presses "Add entry"
  await addEntry(page).click()

  // then a tenth entry is appended with its text area focused, in the window and not hidden by
  // the footer or the tab bar, and no request is sent
  await expect(textOf(page, 10)).toBeFocused()
  await expect(
    pane(page).getByRole('heading', { level: 3, name: 'Entry 10' }),
  ).toBeVisible()
  await expectClear(page, textOf(page, 10))
  await expect(textOf(page, 10)).toBeInViewport({ ratio: 1 })
  // the whole focus ring under the text area is clear of the footer (and of the tab bar)
  const ring =
    (await px(page, '--focus-offset')) +
    (await px(page, '--border-width-strong'))
  const box = (await textOf(page, 10).boundingBox())!
  for (const cover of await coversOf(page))
    expect(box.y + box.height + ring, 'the ring').toBeLessThanOrEqual(
      cover.y + 0.5,
    )
  await expect(pane(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  expect(sent.map((request) => request.url())).toEqual([])
})

// ---- The limits the client does not check, and the sticky footer (R2-S33, R2-S34) ----

for (const [label, letter] of [
  ['latin', 'h'],
  ['cyrillic', 'я'],
] as const) {
  test(`[web-item-reorder/R2-S33] A limit the client does not check comes back from the real backend (${label})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open with the text and a hint of 101 letters
    const lesson = await setup(page, playwright, baseURL)
    await lesson.open()
    await pickReorder(page)
    await textOf(page, 1).fill(sentence)
    const longHint = letter.repeat(101)
    await hintOf(page, 1).fill(longHint)
    await expect(hintOf(page, 1)).not.toHaveAttribute('maxlength')
    await expect(hintOf(page, 1)).toHaveValue(longHint)
    const sent = recordRequests(page)

    // when the teacher presses "Save"
    const [response] = await Promise.all([
      postItem(page),
      saveButton(page).click(),
    ])

    // then the check found no error: one POST was sent, answered 400 VALIDATION_FAILED
    expect(response.status()).toBe(400)
    expect(writes(sent)).toHaveLength(1)
    const body = JSON.stringify(await response.json())
    expect(body).toContain('VALIDATION_FAILED')
    expect(body).toContain('TOO_LONG')

    // and the message shows under the hint input, which is marked and focused, the typed text
    // and the hint stay, and no footer banner is shown
    const found = await expectMessage(
      hintOf(page, 1),
      en.items.reorder.errors.hint.TOO_LONG.replace('{{max, number}}', '100'),
    )
    await expect(hintOf(page, 1)).toBeFocused()
    await expect(hintOf(page, 1)).toHaveValue(longHint)
    await expect(textOf(page, 1)).toHaveValue(sentence)
    await expect(pane(page).getByRole('alert')).toHaveCount(0)
    await expect(page).toHaveURL(/\?item=new$/)

    // and the page has no side scroll, the message wraps inside its block, and the focused
    // field is clear of the footer and of the tab bar
    await noSideScroll(page)
    expect(found.clipped).toBeLessThanOrEqual(0)
    expect(found.right).toBeLessThanOrEqual(page.viewportSize()!.width)
    await expectClear(page, hintOf(page, 1))
    // and so is the message under it (it is brought clear by the Editor's own focus scroll)
    await expectClear(
      page,
      entryOf(page, 1).getByText(
        en.items.reorder.errors.hint.TOO_LONG.replace('{{max, number}}', '100'),
      ),
    )
  })
}

test('[web-item-reorder/R2-S34] Twenty-five blank entries keep the footer reachable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a draft brought to 25 entries by "Add entry" with every text blank
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickReorder(page)
  for (let count = 1; count < 25; count++) await addEntry(page).click()
  await expect(
    pane(page).getByRole('heading', { level: 3, name: /^Entry \d+$/ }),
  ).toHaveCount(25)
  await expect(pane(page).getByText('Entries: 25 of 25')).toBeVisible()
  await expect(addEntry(page)).toBeDisabled()
  const sent = recordRequests(page)

  // when the teacher presses "Save"
  await saveButton(page).click()

  // then 25 messages stand under the 25 text areas, no banner, focus on the text area of entry
  // 1, no request
  await expect(
    pane(page).getByText(en.items.reorder.errors.units.REQUIRED, {
      exact: true,
    }),
  ).toHaveCount(25)
  await expect(pane(page).locator('[aria-invalid="true"]')).toHaveCount(25)
  await expect(pane(page).getByRole('alert')).toHaveCount(0)
  await expect(textOf(page, 1)).toBeFocused()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])

  // and the page has no side scroll, the footer keeps its place in the window and the focused
  // field is clear of it and of the tab bar
  await noSideScroll(page)
  await expect(saveButton(page)).toBeInViewport({ ratio: 1 })
  expect(await notHidden(saveButton(page))).toBe(true)
  const footer = (await pane(page).locator('footer').boundingBox())!
  const viewport = page.viewportSize()!
  expect(footer.y).toBeGreaterThanOrEqual(0)
  expect(footer.y + footer.height).toBeLessThanOrEqual(viewport.height)
  await expect(textOf(page, 1)).toBeInViewport({ ratio: 1 })
  await expectClear(page, textOf(page, 1))
  await expectRingAndHead(page, 1)
  // the last text area scrolled to is clear of both too
  const last = textOf(page, 25)
  await last.scrollIntoViewIfNeeded()
  await last.focus()
  await expect(last).toBeInViewport({ ratio: 1 })
  await expectClear(page, last)
})

test('[web-item-reorder/R2-S34] A failed Save keeps the whole ring and the head of the first marked text area in the window at any height', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a draft of three blank entries, the first text area much taller than three rows (as
  // the teacher may make it with its resize handle), scrolled so that the head "Entry 1" is
  // above the window's edge while the text area is partly in the window
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickReorder(page)
  await addEntry(page).click()
  await addEntry(page).click()
  await textOf(page, 1).evaluate((el) => {
    el.style.setProperty('min-block-size', '400px')
  })
  await entryOf(page, 1)
    .getByRole('heading', { level: 3 })
    .evaluate((el) => {
      el.scrollIntoView({ block: 'start' })
      // the nearest ancestor that scrolls (the pane at 1280, the page on a phone), 50px further
      let scroller: Element | null = el.parentElement
      while (
        scroller !== null &&
        !(
          scroller.scrollHeight > scroller.clientHeight &&
          getComputedStyle(scroller).overflowY !== 'visible'
        )
      )
        scroller = scroller.parentElement
      ;(scroller ?? document.documentElement).scrollBy(0, 50)
    })
  await settle(page)
  const headBefore = await entryOf(page, 1)
    .getByRole('heading', { level: 3 })
    .boundingBox()
  expect(headBefore!.y).toBeLessThan(0)

  // when the teacher presses "Save"
  await saveButton(page).click()

  // then focus is on the first text area and its ring, head and message are in the window
  await expect(textOf(page, 1)).toBeFocused()
  await expect(
    pane(page).getByText(en.items.reorder.errors.units.REQUIRED, {
      exact: true,
    }),
  ).toHaveCount(3)
  expect((await textOf(page, 1).boundingBox())!.height).toBeGreaterThan(300)
  await expectRingAndHead(page, 1)
})

test('[web-item-reorder/R2-S34] 200 units in eight entries are accepted by the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a draft in the mode letters with eight entries of 25 letters "a" to "y"
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickReorder(page)
  await modeRadio(page, 'letters').check()
  for (let count = 1; count < 8; count++) await addEntry(page).click()
  const letters = 'abcdefghijklmnopqrstuvwxy'
  for (let number = 1; number <= 8; number++)
    await textOf(page, number).fill(letters)
  await expect(
    pane(page).getByText('Units in all entries: 200 of 200'),
  ).toBeVisible()
  const sent = recordRequests(page)

  // when the teacher presses "Save"
  const [response] = await Promise.all([
    postItem(page),
    saveButton(page).click(),
  ])

  // then one POST is sent and answered 201, the counter reads 200 of 200 and the saved item
  // shows eight entries of 25 chips with the count "25 of 25 units"
  expect(response.status()).toBe(201)
  expect(writes(sent)).toHaveLength(1)
  const created = (await response.json()) as { id: string | number }
  await expect(page).toHaveURL(new RegExp(`\\?item=${created.id}$`))
  await expect(
    pane(page).getByText('Units in all entries: 200 of 200'),
  ).toBeVisible()
  await expect(
    pane(page).getByText(en.items.editor.note.saved, { exact: true }),
  ).toBeVisible()
  for (let number = 1; number <= 8; number++) {
    await expect(chipsOf(page, number).getByRole('listitem')).toHaveCount(25)
    await expect(
      entryOf(page, number).getByText('25 of 25 units'),
    ).toBeVisible()
  }
  expect(posts200(writes(sent)[0])).toBe(200)
})

// The number of units in a POST's body.
function posts200(request: Request) {
  const body = request.postDataJSON() as {
    payload: { entries: { units: string[] }[] }
  }
  return body.payload.entries.reduce(
    (sum, entry) => sum + entry.units.length,
    0,
  )
}

// ---- The View: the preview box, the lesson preview page and the student page (R3, R4-S4, R4-S5) ----

type Mode = 'words' | 'sentences' | 'letters'
const modes: Mode[] = ['words', 'sentences', 'letters']

// The View of a mode: the element that holds its instruction line.
const viewOf = (scope: Locator | Page, lang: Lang, mode: Mode = 'words') =>
  scope
    .getByText(copy(lang).items.reorder.view.hint[mode], { exact: true })
    .locator('xpath=..')
const bankOf = (view: Locator, lang: Lang, mode: Mode, number = 1) =>
  view
    .getByRole('list', {
      name: copy(lang).items.reorder.view.bankName[mode],
      exact: true,
    })
    .nth(number - 1)
const lineOf = (view: Locator, lang: Lang, number = 1) =>
  view
    .getByRole('list', {
      name: copy(lang).items.reorder.view.answerName,
      exact: true,
    })
    .nth(number - 1)
const startOf = (view: Locator, lang: Lang, number = 1) =>
  view
    .getByRole('button', {
      name: copy(lang).items.reorder.view.startAgain,
      exact: true,
    })
    .nth(number - 1)
const unitsIn = (list: Locator) => list.getByRole('button')

const shortWords = (lang: Lang) =>
  lang === 'ru'
    ? [
        'это',
        'быстрая',
        'бурая',
        'лиса',
        'прыгает',
        'через',
        'а',
        'ленивую',
        'собаку',
        'и',
        'бежит',
        'прочь',
      ]
    : [
        'the',
        'quick',
        'brown',
        'fox',
        'jumps',
        'over',
        'a',
        'lazy',
        'dog',
        'and',
        'runs',
        'away',
      ]
// A sentence of exactly 500 characters, with spaces.
const long500 = (lang: Lang) =>
  (lang === 'ru'
    ? 'Это длинное предложение проверяет, как кнопка переносит свой текст на строки. '
    : 'This long sentence checks how a button wraps its text across several lines. '
  )
    .repeat(10)
    .slice(0, 499) + '.'

const viewContent = (
  lang: Lang,
  mode: Mode,
): { mode: Mode; entries: { units: string[]; hint?: string }[] } => {
  const ru = lang === 'ru'
  if (mode === 'words') {
    return {
      mode,
      entries: [
        {
          units: [...shortWords(lang), hundred(lang)],
          hint: hundred(lang),
        },
        { units: ru ? ['Привет', 'мой', 'друг'] : ['Hi', 'my', 'friend'] },
      ],
    }
  }
  if (mode === 'sentences') {
    return {
      mode,
      entries: [
        {
          units: [
            long500(lang),
            ru ? 'Короткое предложение.' : 'A short one.',
            ru ? 'Ещё одно предложение.' : 'Another sentence.',
          ],
          hint: ru ? 'Расставьте шаги по порядку.' : 'Put the steps in order.',
        },
        {
          units: ru
            ? ['Сначала.', 'Потом.', 'В конце.']
            : ['First.', 'Then.', 'Last.'],
        },
      ],
    }
  }
  return {
    mode,
    entries: [
      {
        units: ru
          ? ['к', 'н', 'и', 'г', 'а', 'с', 'л', 'о', 'в', 'е', 'ш']
          : ['s', 't', 'r', 'a', 'w', 'b', 'e', 'y', 'x', 'z', 'j'],
      },
      { units: ru ? ['щ', 'и', 'т'] : ['ch', 'a', 't'] },
    ],
  }
}

const titleOf = (mode: Mode) => `Order ${mode}`

// One item of each mode in the part, by the API; the ids by mode.
async function seedModes(page: Page, itemsPath: string, lang: Lang) {
  const ids = {} as Record<Mode, string>
  for (const mode of modes) {
    const made = await post(page, itemsPath, {
      type: 'reorder',
      title: titleOf(mode),
      payload: viewContent(lang, mode),
    })
    ids[mode] = String(made.id)
  }
  return ids
}

type Tokens = Awaited<ReturnType<typeof tokensOf>>
async function tokensOf(page: Page) {
  return {
    adjacent: await px(page, '--space-adjacent'),
    inline: await px(page, '--space-inline'),
    group: await px(page, '--space-group'),
    section: await px(page, '--space-section'),
    control: await px(page, '--control-height'),
    border: await px(page, '--border-width'),
    // the height of one line of a reading unit and of a letters tile, without their padding
    readingLine: parseFloat(
      await resolved(
        page,
        'width',
        'calc(var(--text-reading) * var(--line-height-reading))',
      ),
    ),
    largeLine: parseFloat(
      await resolved(
        page,
        'width',
        'calc(var(--text-large) * var(--line-height-large))',
      ),
    ),
  }
}

// What the layout of one View is: the boxes of its exercises, their two lists and every unit
// button, with what a wrap rule needs (text outside a button, overflow, the wrap property).
function readView(view: Locator, startName: string) {
  return view.evaluate((root, startName) => {
    const top = root.getBoundingClientRect().y
    // y counts from the top of the View, so a scroll of the pane does not move it
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y - top, width: r.width, height: r.height }
    }
    const number = (value: string) => parseFloat(value) || 0
    const list = (el: Element) => {
      const style = getComputedStyle(el)
      const own = rect(el)
      return {
        ...own,
        columnGap: number(style.columnGap),
        rowGap: number(style.rowGap),
        contentLeft:
          own.x + number(style.paddingLeft) + number(style.borderLeftWidth),
        contentRight:
          own.x +
          own.width -
          number(style.paddingRight) -
          number(style.borderRightWidth),
        overflow: el.scrollWidth - el.clientWidth,
        buttons: [...el.querySelectorAll('button')].map((button) => {
          const range = document.createRange()
          range.selectNodeContents(button)
          const outer = rect(button)
          const rects = [...range.getClientRects()]
          const label = button.firstElementChild ?? button
          return {
            ...outer,
            text: button.textContent ?? '',
            overflow: button.scrollWidth - button.clientWidth,
            lines: new Set(rects.map((each) => Math.round(each.top))).size,
            lineHeight: number(getComputedStyle(label).lineHeight),
            textOutside: rects.some(
              (each) => each.right > outer.x + outer.width + 0.5,
            ),
            wrap: getComputedStyle(label).overflowWrap,
          }
        }),
      }
    }
    const starts = [...root.querySelectorAll('button')].filter(
      (button) => button.textContent?.trim() === startName,
    )
    return {
      view: rect(root),
      viewOverflow: root.scrollWidth - root.clientWidth,
      exercises: [...root.querySelectorAll('ol')].map((ol, at) => {
        const start = starts[at]
        let exercise = ol.parentElement!
        while (!exercise.contains(start)) exercise = exercise.parentElement!
        const box = ol.parentElement!
        const note = box.nextElementSibling
        const boxStyle = getComputedStyle(box)
        return {
          exercise: rect(exercise),
          box: { ...rect(box), minHeight: number(boxStyle.minBlockSize) },
          note: note === null ? null : rect(note),
          line: list(ol),
          bank: list(exercise.querySelector('ul')!),
          start: rect(start.parentElement!),
          startButton: rect(start),
        }
      }),
    }
  }, startName)
}
type ViewRead = Awaited<ReturnType<typeof readView>>

const near2 = (a: number, b: number, message: string) =>
  expect(Math.abs(a - b), `${message}: ${a} against ${b}`).toBeLessThanOrEqual(
    1,
  )

// The wrap rule, read from the boxes: no count of lines or of buttons per line is asserted.
function expectRule(read: ViewRead, t: Tokens, at: string, mode: Mode) {
  expect(read.viewOverflow, `${at}: view overflow`).toBeLessThanOrEqual(0)
  expect(read.exercises.length, at).toBeGreaterThan(0)
  read.exercises.forEach((ex, index) => {
    const where = `${at} exercise ${index + 1}`
    // the line box keeps its minimum height: one unit of one line (a control at the least, a
    // reading unit or a tile with its padding and edge) and the box's own padding and edge
    const edges = 2 * t.group + 2 * t.border
    near2(
      ex.box.minHeight,
      edges + Math.max(t.control, t.readingLine + edges, t.largeLine + edges),
      `${where}: box minimum`,
    )
    expect(ex.box.height, `${where}: box`).toBeGreaterThanOrEqual(
      ex.box.minHeight - 0.5,
    )
    const lists = [
      ['line', ex.line, mode === 'letters' ? t.adjacent : t.inline],
      ['bank', ex.bank, t.inline],
    ] as const
    for (const [name, each, gap] of lists) {
      const here = `${where} ${name}`
      near2(each.columnGap, gap, `${here}: column gap`)
      near2(each.rowGap, gap, `${here}: row gap`)
      expect(each.overflow, `${here}: overflow`).toBeLessThanOrEqual(0)
      for (const button of each.buttons) {
        const label = `${here} "${button.text.slice(0, 12)}"`
        expect(button.x, label).toBeGreaterThanOrEqual(each.contentLeft - 0.5)
        expect(right(button), label).toBeLessThanOrEqual(
          each.contentRight + 0.5,
        )
        expect(button.height, label).toBeGreaterThanOrEqual(t.control - 0.5)
        expect(button.overflow, label).toBeLessThanOrEqual(0)
        expect(button.textOutside, label).toBe(false)
        expect(button.wrap, label).toBe('anywhere')
        // a text of a hundred letters or more wraps inside its own button, never clamped
        if (button.text.length >= 100) {
          expect(button.lines, label).toBeGreaterThanOrEqual(2)
          expect(button.height, label).toBeGreaterThan(button.lineHeight * 1.5)
        }
      }
      // every two buttons: apart by the gap on a line, at least the gap apart between lines
      for (const [a, other] of each.buttons.entries()) {
        for (const b of each.buttons.slice(a + 1)) {
          const across = Math.max(other.x - right(b), b.x - right(other))
          const down = Math.max(other.y - bottom(b), b.y - bottom(other))
          const label = `${here} "${other.text.slice(0, 8)}" and "${b.text.slice(0, 8)}"`
          if (down < 0) expect(across, label).toBeGreaterThanOrEqual(gap - 0.5)
          else expect(down, label).toBeGreaterThanOrEqual(gap - 0.5)
        }
      }
      // consecutive buttons of a line stand one gap apart, a line one gap under the last
      const rows: (typeof each.buttons)[] = []
      for (const button of [...each.buttons].sort(
        (p, q) => p.y - q.y || p.x - q.x,
      )) {
        const last = rows.at(-1)
        if (last !== undefined && Math.abs(last[0].y - button.y) < 1)
          last.push(button)
        else rows.push([button])
      }
      rows.forEach((row, at2) => {
        for (const [i, button] of row.entries()) {
          if (i > 0) near2(button.x - right(row[i - 1]), gap, `${here}: gap`)
        }
        if (at2 > 0) {
          const above = Math.max(...rows[at2 - 1].map(bottom))
          near2(row[0].y - above, gap, `${here}: line gap`)
        }
      })
    }
    // the hint under the line, the bank a group under that, "Start again" a group under the
    // bank; the start button is a control high
    if (ex.note !== null) near2(ex.note.y - bottom(ex.box), t.adjacent, where)
    near2(ex.bank.y - bottom(ex.note ?? ex.box), t.group, `${where}: bank`)
    near2(ex.start.y - bottom(ex.bank), t.group, `${where}: start again`)
    expect(ex.startButton.height, where).toBeGreaterThanOrEqual(t.control - 0.5)
    if (index > 0) {
      near2(
        ex.exercise.y - bottom(read.exercises[index - 1].exercise),
        t.section,
        `${where}: exercises`,
      )
    }
  })
}

// Part of the units placed: `count` presses on the first unit of the bank of each exercise.
async function placeSome(view: Locator, lang: Lang, mode: Mode, count = 2) {
  for (const number of [1, 2]) {
    for (let each = 1; each <= count; each++) {
      await unitsIn(bankOf(view, lang, mode, number))
        .first()
        .click()
      await expect(unitsIn(lineOf(view, lang, number))).toHaveCount(each)
    }
  }
}

// The View in the three modes of one page: the rule holds whole and with part placed.
async function expectViews(
  page: Page,
  scope: Locator | Page,
  lang: Lang,
  at: string,
  info: TestInfo,
  cited?: number,
) {
  const t = await tokensOf(page)
  for (const mode of modes) {
    const view = viewOf(scope, lang, mode)
    await expect(bankOf(view, lang, mode, 2)).toBeVisible()
    await expect(unitsIn(bankOf(view, lang, mode, 2))).not.toHaveCount(0)
    await settle(page)
    const startName = copy(lang).items.reorder.view.startAgain
    expect(await widthRulesOn(view), `${at} ${mode}`).toEqual([])
    const whole = await readView(view, startName)
    if (mode === 'words') {
      info.annotations.push({
        type: 'measured',
        description: `${at}: view ${whole.view.width}${cited === undefined ? '' : ` (cited ${cited})`}`,
      })
    }
    expectRule(whole, t, `${at} ${mode} whole`, mode)
    await placeSome(view, lang, mode)
    await settle(page)
    expectRule(
      await readView(view, startName),
      t,
      `${at} ${mode} part placed`,
      mode,
    )
  }
  await noSideScroll(page)
}

// The bars (the footer of the pane, the tab bar) that share some of the window's width with the
// box, and how far the box reaches under them.
async function underBars(page: Page, locator: Locator, lang: Lang) {
  const bars = [(await pane(page, lang).locator('footer').boundingBox())!]
  if (phone) {
    bars.push(
      (await page
        .getByRole('navigation', { name: copy(lang).rail.label })
        .boundingBox())!,
    )
  }
  const box = (await locator.boundingBox())!
  return bars.map((bar) =>
    bar.x < box.x + box.width && bar.x + bar.width > box.x
      ? Math.min(box.y + box.height, bar.y + bar.height) -
        Math.max(box.y, bar.y)
      : 0,
  )
}

// ---- Letters mode: large tiles, the line joined without spaces (R3-S10) ----

const tileRuns = (lang: Lang) =>
  lang === 'ru'
    ? [{ units: ['к', 'о', 'т'], press: ['к', 'о', 'т'], line: 'кот' }]
    : [
        { units: ['c', 'a', 't'], press: ['c', 'a', 't'], line: 'cat' },
        { units: ['a', 'ch', 't'], press: ['ch', 'a', 't'], line: 'chat' },
      ]

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R3-S10] Letters mode shows large tiles and the line joined without spaces (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given letters contents and a words content for comparison, in the preview box
    const lesson = await setup(page, playwright, baseURL, lang)
    const item = async (mode: Mode, units: string[]) =>
      String(
        (
          await post(page, lesson.itemsPath, {
            type: 'reorder',
            payload: { mode, entries: [{ units }] },
          })
        ).id,
      )
    const words =
      lang === 'ru' ? ['Я', 'люблю', 'зелёные'] : ['I', 'like', 'green']
    const t = await tokensOf(page)
    const large = await resolved(page, 'font-size', 'var(--text-large)')
    const strong = await resolved(page, 'font-weight', 'var(--weight-strong)')

    for (const run of tileRuns(lang)) {
      const id = await item('letters', run.units)
      await lesson.open(`?item=${id}`)
      const view = viewOf(pane(page, lang), lang, 'letters')
      const bank = bankOf(view, lang, 'letters')
      const line = lineOf(view, lang)
      await expect(unitsIn(bank)).toHaveCount(run.units.length)

      // when the teacher presses the letters in turn
      for (const letter of run.press) {
        await bank.getByRole('button', { name: letter, exact: true }).click()
      }

      // then the line reads the letters with no space between them
      await expect(unitsIn(line)).toHaveCount(run.units.length)
      expect((await line.textContent())!.trim()).toBe(run.line)
      expect(await line.textContent()).not.toMatch(/\s/)
      // and the instruction, the bank name and the status follow the mode
      await expect(
        view.getByText(copy(lang).items.reorder.view.hint.letters),
      ).toBeVisible()
      await expect(view.getByRole('status')).toContainText(
        copy(lang).items.reorder.view.live.allPlaced.letters,
      )
      // each placed letter is a tile with a width and height of at least a control
      for (const letter of run.press) {
        const tile = line.getByRole('button', { name: letter, exact: true })
        await expect(tile).toHaveCSS('font-size', large)
        await expect(tile).toHaveCSS('font-weight', strong)
        await expect(tile).toHaveCSS('text-align', 'center')
        const box = await rectOf(tile)
        expect(box.width, letter).toBeGreaterThanOrEqual(t.control - 0.5)
        expect(box.height, letter).toBeGreaterThanOrEqual(t.control - 0.5)
      }
      // the tiles of the line stand a `--space-adjacent` apart
      const placed = await Promise.all(
        run.press.map((letter) =>
          rectOf(line.getByRole('button', { name: letter, exact: true })),
        ),
      )
      for (let at = 1; at < placed.length; at++) {
        near2(placed[at].x - right(placed[at - 1]), t.adjacent, run.line)
        near2(placed[at].y, placed[at - 1].y, run.line)
      }
      // press the letters back: the bank's tiles stand a `--space-inline` apart
      for (const letter of run.press) {
        await line
          .getByRole('button', { name: letter, exact: true })
          .first()
          .click()
      }
      await expect(unitsIn(bank)).toHaveCount(run.units.length)
      const bankTiles = await bank.getByRole('button').evaluateAll((all) =>
        all.map((each) => {
          const r = each.getBoundingClientRect()
          const style = getComputedStyle(each)
          return {
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
            size: style.fontSize,
            weight: style.fontWeight,
          }
        }),
      )
      for (const tile of bankTiles) {
        expect(tile.size).toBe(large)
        expect(tile.weight).toBe(strong)
        expect(tile.width).toBeGreaterThanOrEqual(t.control - 0.5)
        expect(tile.height).toBeGreaterThanOrEqual(t.control - 0.5)
      }
      const sorted = [...bankTiles].sort((p, q) => p.y - q.y || p.x - q.x)
      for (let at = 1; at < sorted.length; at++) {
        if (Math.abs(sorted[at].y - sorted[at - 1].y) < 1)
          near2(sorted[at].x - right(sorted[at - 1]), t.inline, 'bank tiles')
      }
    }

    // and in words mode the units of the line stand a `--space-inline` apart and the line
    // reads with a space between them
    const wordsId = await item('words', words)
    await lesson.open(`?item=${wordsId}`)
    const view = viewOf(pane(page, lang), lang, 'words')
    const bank = bankOf(view, lang, 'words')
    await expect(unitsIn(bank)).toHaveCount(words.length)
    for (const word of words) {
      await bank.getByRole('button', { name: word, exact: true }).click()
    }
    const line = lineOf(view, lang)
    await expect(unitsIn(line)).toHaveCount(words.length)
    expect((await line.textContent())!.trim()).toBe(words.join(' '))
    const placed = await Promise.all(
      words.map((word) =>
        rectOf(line.getByRole('button', { name: word, exact: true })),
      ),
    )
    for (let at = 1; at < placed.length; at++) {
      if (Math.abs(placed[at].y - placed[at - 1].y) < 1)
        near2(placed[at].x - right(placed[at - 1]), t.inline, 'words line')
    }
  })
}

// ---- The wrap rule at every width (R3-S11) ----

const previewRuns = () =>
  phone
    ? [{ name: 'at 360', width: 360, cited: 312, hide: false }]
    : [
        { name: 'at 360', width: 360, cited: 312, hide: false },
        { name: 'at 1280', width: 1280, cited: 527, hide: false },
        { name: 'at 1440', width: 1440, cited: 616, hide: false },
        { name: 'at 1600', width: 1600, cited: 395.5, hide: false },
        { name: 'at 1920', width: 1920, cited: 555.5, hide: false },
        {
          name: 'at 1440, the tree hidden',
          width: 1440,
          cited: 427.5,
          hide: true,
        },
      ]

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R3-S11] The units wrap by a rule read from the DOM in the preview box at every width (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(300_000)
    // given the three modes in a part, each with a word of 100 letters, a sentence of 500
    // characters or eleven letters, the editor open at each width
    const lesson = await setup(page, playwright, baseURL, lang, 360)
    const ids = await seedModes(page, lesson.itemsPath, lang)

    for (const run of previewRuns()) {
      await page.setViewportSize({ width: run.width, height: 800 })
      for (const mode of modes) {
        await lesson.open(`?item=${ids[mode]}`)
        if (run.hide) {
          const hide = page.getByRole('button', {
            name: copy(lang).tree.hide,
            exact: true,
          })
          if (await hide.isVisible()) await hide.click()
        }
        const view = viewOf(pane(page, lang), lang, mode)
        await expect(bankOf(view, lang, mode, 2)).toBeVisible()
        const at = `${lang} ${run.name} ${mode}`
        const startName = copy(lang).items.reorder.view.startAgain
        await settle(page)

        // when the View is shown whole, then with a part of the units placed
        const t = await tokensOf(page)
        expect(await widthRulesOn(view), at).toEqual([])
        const whole = await readView(view, startName)
        if (mode === 'words') {
          info.annotations.push({
            type: 'measured',
            description: `${at}: view ${whole.view.width} (cited ${run.cited})`,
          })
        }
        // then the rule holds, and the line box does not jump on the first pick
        expectRule(whole, t, `${at} whole`, mode)
        await placeSome(view, lang, mode)
        await settle(page)
        expectRule(await readView(view, startName), t, `${at} part`, mode)
        await noSideScroll(page)

        // and the last unit of the bank is not hidden by the footer or the tab bar when focused
        const last = unitsIn(bankOf(view, lang, mode, 2)).last()
        await last.focus()
        await scrollSettled(page)
        expect(await notHidden(last), at).toBe(true)
        for (const overlap of await underBars(page, last, lang))
          expect(overlap, at).toBeLessThanOrEqual(1)
      }
    }
  })
}

// The line box holds its height and the bank does not move at the first pick (R3-S11), in each
// mode (a reading unit in words and sentences, a tile in letters).
for (const mode of modes) {
  test(`[web-item-reorder/R3-S11] The first pick moves nothing under the line box (${mode})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an item in the preview box with a one-line unit in the bank
    const lesson = await setup(page, playwright, baseURL)
    const made = await post(page, lesson.itemsPath, {
      type: 'reorder',
      payload: {
        mode,
        entries: [
          {
            units:
              mode === 'sentences'
                ? ['First.', 'Then.', 'Last.']
                : mode === 'letters'
                  ? ['a', 'b', 'c']
                  : ['a', 'my', 'friend'],
          },
          { units: ['x', 'y', 'z'] },
        ],
      },
    })
    await lesson.open(`?item=${made.id}`)
    const view = viewOf(pane(page), 'en', mode)
    const bank = bankOf(view, 'en', mode)
    await expect(unitsIn(bank)).not.toHaveCount(0)
    await settle(page)
    const before = await readView(view, en.items.reorder.view.startAgain)

    // when the first one-line unit is placed
    await unitsIn(bank).first().click()
    await expect(unitsIn(lineOf(view, 'en'))).toHaveCount(1)
    await settle(page)

    // then the box keeps its height and the controls under it stay where they were
    const after = await readView(view, en.items.reorder.view.startAgain)
    near2(after.exercises[0].box.height, before.exercises[0].box.height, 'box')
    near2(
      after.exercises[0].box.height,
      after.exercises[0].box.minHeight,
      'min',
    )
    near2(after.exercises[0].bank.y, before.exercises[0].bank.y, 'bank')
    near2(after.exercises[1].exercise.y, before.exercises[1].exercise.y, 'next')

    // and when every unit is placed, so the bank is empty, "Start again" and what follows
    // stay where they were (the empty bank keeps the height of one row of units)
    await unitsIn(bank).first().click()
    await unitsIn(bank).first().click()
    await expect(unitsIn(lineOf(view, 'en'))).toHaveCount(3)
    await expect(unitsIn(bank)).toHaveCount(0)
    await settle(page)
    const placed = await readView(view, en.items.reorder.view.startAgain)
    near2(placed.exercises[0].start.y, before.exercises[0].start.y, 'start')
    near2(
      placed.exercises[1].exercise.y,
      before.exercises[1].exercise.y,
      'next',
    )
    expect(placed.exercises[0].bank.height).toBeGreaterThanOrEqual(
      before.exercises[0].bank.height - 1,
    )
  })
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R3-S11] The units wrap by the same rule on the lesson preview page (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.skip(phone, 'a desktop run at 1280')
    test.setTimeout(180_000)
    // given the three modes as items of a lesson, the lesson preview page at 1280
    const lesson = await setup(page, playwright, baseURL, lang)
    await seedModes(page, lesson.itemsPath, lang)
    await page.goto(`${lesson.url}/preview`)
    await expect(
      page.getByRole('heading', { name: titleOf('letters') }),
    ).toBeVisible()

    // then the rule holds in each, whole and with a part placed, with no side scroll, and the
    // View stays in the reading column
    await expectViews(
      page,
      page.locator('main'),
      lang,
      `${lang} preview page`,
      info,
    )
    const view = await readView(
      viewOf(page.locator('main'), lang, 'words'),
      copy(lang).items.reorder.view.startAgain,
    )
    expect(view.view.width).toBeLessThanOrEqual(
      (await px(page, '--reading-width')) + 0.5,
    )
  })
}

// The student's lesson, as a teacher builds it: a theory item and the three modes.
const studentLesson = (lang: Lang) => ({
  title: 'Greetings',
  open: true,
  parts: [
    {
      title: 'Warm-up',
      items: [
        {
          type: 'theory',
          title: 'Hello',
          payload: { text: 'Say **hello**.' },
        },
        ...modes.map((mode) => ({
          type: 'reorder',
          title: titleOf(mode),
          payload: viewContent(lang, mode),
        })),
      ],
    },
  ],
})

test.describe('on the student page', () => {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-reorder/R3-S11] The units wrap by the same rule on the student page (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }, info) => {
      test.setTimeout(180_000)
      // given the three modes as items of an open lesson
      const seed = await seedStudent(
        page,
        playwright,
        baseURL,
        [studentLesson(lang)],
        { instructionLanguage: lang },
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      for (const width of phone ? [360] : [1280, 360]) {
        // when the page is shown at 360 and at 1280
        await page.setViewportSize({ width, height: 800 })
        await page.goto(lessonUrl(seed))
        await expect(
          page.getByRole('heading', { name: titleOf('letters') }),
        ).toBeVisible()

        // then the rule holds in each mode, whole and with a part placed
        await expectViews(
          page,
          page.locator('main'),
          lang,
          `${lang} student at ${width}`,
          info,
          width === 360 ? 336 : 640,
        )
      }
    })
  }
})

// ---- The look of a unit button (R3-S12) ----

// Whether the ring of `control` (its outline and offset) stays inside every ancestor that clips
// and inside the window.
function ringClipped(control: Locator) {
  return control.evaluate((el) => {
    const style = getComputedStyle(el)
    const reach =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const r = el.getBoundingClientRect()
    const problems: string[] = []
    if (
      r.left - reach < 0 ||
      r.top - reach < 0 ||
      r.right + reach > window.innerWidth
    ) {
      problems.push('window')
    }
    for (let up = el.parentElement; up !== null; up = up.parentElement) {
      const clip = getComputedStyle(up)
      if (
        [clip.overflowX, clip.overflowY].every((value) => value === 'visible')
      )
        continue
      const box = up.getBoundingClientRect()
      if (
        r.left - reach < box.left ||
        r.right + reach > box.right ||
        r.top - reach < box.top ||
        r.bottom + reach > box.bottom
      ) {
        problems.push(up.tagName)
      }
    }
    return problems
  })
}

test('[web-item-reorder/R3-S12] The look of a unit button: idle, hover, focused, pressed and the disabled "Start again"', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run: a pointer with a hover')
  // given the View in the preview at 1280, no unit placed yet
  const lesson = await setup(page, playwright, baseURL)
  const made = await post(page, lesson.itemsPath, {
    type: 'reorder',
    payload: {
      mode: 'words',
      entries: [{ units: ['I', 'like', 'green', 'apples'] }],
    },
  })
  await lesson.open(`?item=${made.id}`)
  const view = viewOf(pane(page), 'en', 'words')
  const bank = bankOf(view, 'en', 'words')
  const line = lineOf(view, 'en')
  await expect(unitsIn(bank)).toHaveCount(4)
  const token = (property: string, value: string) =>
    resolved(page, property, `var(${value})`)
  const start = startOf(view, 'en')

  // then "Start again" is natively disabled while the line is empty, with the disabled opacity
  // and `cursor: not-allowed`
  await expect(start).toBeDisabled()
  await expect(start).toHaveCSS(
    'opacity',
    await token('opacity', '--opacity-disabled'),
  )
  await expect(start).toHaveCSS('cursor', 'not-allowed')

  // when one unit is placed
  await unitsIn(bank).first().click()
  await expect(unitsIn(line)).toHaveCount(1)
  await settle(page)

  // then an idle unit of the bank and the unit in the line have the same look (the pointer is
  // away, so the unit that moved under it is not hovered)
  await page.mouse.move(0, 0)
  const idle = unitsIn(bank).first()
  const placed = unitsIn(line).first()
  for (const each of [idle, placed]) {
    await expect(each).toHaveCSS(
      'background-color',
      await token('color', '--color-surface'),
    )
    for (const side of ['top', 'right', 'bottom', 'left']) {
      await expect(each).toHaveCSS(
        `border-${side}-width`,
        await token('width', '--border-width'),
      )
      await expect(each).toHaveCSS(`border-${side}-style`, 'solid')
      await expect(each).toHaveCSS(
        `border-${side}-color`,
        await token('color', '--color-control-border'),
      )
      await expect(each).toHaveCSS(
        `padding-${side}`,
        await token('width', '--space-group'),
      )
    }
    await expect(each).toHaveCSS(
      'border-top-left-radius',
      await token('width', '--radius'),
    )
    await expect(each).toHaveCSS(
      'font-size',
      await token('font-size', '--text-reading'),
    )
    await expect(each).toHaveCSS('color', await token('color', '--color-text'))
    await expect(each).toHaveCSS(
      'min-height',
      await token('height', '--control-height'),
    )
    await expect(each).toHaveCSS('touch-action', 'manipulation')
  }

  // and "Start again" is enabled, has the quiet look with the word only
  await expect(start).toBeEnabled()
  await expect(start).toHaveCSS('opacity', '1')
  await expect(start).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(start).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)')
  await expect(start).toHaveCSS('color', await token('color', '--color-text'))
  await expect(start.locator('svg')).toHaveCount(0)
  await expect(start).not.toHaveCSS(
    'background-color',
    await token('color', '--color-surface'),
  )

  // and under a pointer the border of a unit is the muted text colour, and back when it leaves
  await idle.hover()
  await expect(idle).toHaveCSS(
    'border-top-color',
    await token('color', '--color-text-muted'),
  )
  await expect(placed).toHaveCSS(
    'border-top-color',
    await token('color', '--color-control-border'),
  )
  await page.mouse.move(0, 0)
  await expect(idle).toHaveCSS(
    'border-top-color',
    await token('color', '--color-control-border'),
  )

  // and a pressed button shifts no layout (the pointer goes down and leaves before it is up, so
  // nothing is placed)
  const all = view.getByRole('button')
  const boxes = () =>
    all.evaluateAll((els) =>
      els.map((el) => JSON.stringify(el.getBoundingClientRect())),
    )
  const resting = await boxes()
  const target = (await idle.boundingBox())!
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
  )
  await page.mouse.down()
  expect(await boxes()).toEqual(resting)
  await expect(idle).toHaveCSS('transform', 'none')
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await expect(unitsIn(line)).toHaveCount(1)

  // and the keyboard focus ring is complete, lies in the gap and touches no neighbour
  const space = {
    width: await px(page, '--border-width-strong'),
    offset: await px(page, '--focus-offset'),
  }
  for (const control of [idle, unitsIn(bank).nth(1), placed]) {
    const ring = await ringOf(control)
    expect(ring.style).toBe('solid')
    expect(ring.outline).toBeCloseTo(space.width, 1)
    expect(ring.offset).toBeCloseTo(space.offset, 1)
    await expect(control).toHaveCSS(
      'outline-color',
      await token('color', '--color-focus-ring'),
    )
    expect(await ringClipped(control)).toEqual([])
    for (const other of await all.all()) {
      if (
        (await other.evaluate(
          (el, own) => el === own,
          await control.elementHandle(),
        )) === true
      )
        continue
      expect(touches(ring, await rectOf(other))).toBe(false)
    }
  }

  // and the colour changes are animated only with no reduced-motion preference
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(idle).not.toHaveCSS('transition-duration', '0s')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(idle).toHaveCSS('transition-duration', '0s')
})

// ---- The keys (R3-S13) ----

test("[web-item-reorder/R3-S13] The keys are the browser's: Enter and Space on a button, and one more Enter never clears the line", async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run: the keys')
  test.skip(browserName === 'webkit', 'the key run is Linux Chromium')
  // given the View in the preview at 1280 (the first entry), the page's requests logged
  const lesson = await setup(page, playwright, baseURL)
  const made = await post(page, lesson.itemsPath, {
    type: 'reorder',
    payload: {
      mode: 'words',
      entries: [{ units: ['I', 'like', 'green', 'apples'] }],
    },
  })
  await lesson.open(`?item=${made.id}`)
  const view = viewOf(pane(page), 'en', 'words')
  const bank = bankOf(view, 'en', 'words')
  const line = lineOf(view, 'en')
  await expect(unitsIn(bank)).toHaveCount(4)
  await settle(page)
  const received = await unitsIn(bank).allTextContents()
  const sent = recordRequests(page)
  const address = page.url()
  const named = (list: Locator, text: string) =>
    list.getByRole('button', { name: text, exact: true })
  const tab = tabKey(browserName)

  // when focus is on the last enabled control before the preview and Tab is pressed
  const footer = pane(page).locator('footer button:enabled')
  const before = (await footer.count()) > 0 ? footer.last() : addEntry(page)
  await before.focus()
  // the settings stand between (web-content-items R25)
  for (const stop of settingsStops(pane(page), { autoChecked: true })) {
    await page.keyboard.press(tab)
    await expect(stop).toBeFocused()
  }
  await page.keyboard.press(tab)

  // then the next Tab reaches the first unit of the bank
  await expect(unitsIn(bank).first()).toBeFocused()
  await expect(unitsIn(bank).first()).toHaveText(received[0])
  expect(received.slice().sort()).toEqual(['I', 'apples', 'green', 'like'])

  // when Enter is pressed four times, each time on the focused unit
  for (const [at, text] of received.entries()) {
    await expect(named(bank, text)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(unitsIn(line)).toHaveCount(at + 1)
    if (at < 3) await expect(named(bank, received[at + 1])).toBeFocused()
  }

  // then the four units stand in the line in the received order and focus is on the last
  expect(await unitsIn(line).allTextContents()).toEqual(received)
  await expect(unitsIn(bank)).toHaveCount(0)
  await expect(named(line, received[3])).toBeFocused()

  // when a fifth Enter is pressed
  await page.keyboard.press('Enter')

  // then the last unit goes back to the bank and focus is on the unit before it, in the line
  await expect(unitsIn(line)).toHaveCount(3)
  await expect(unitsIn(bank)).toHaveText([received[3]])
  await expect(named(line, received[2])).toBeFocused()

  // when Space is pressed on that unit of the line
  await page.keyboard.press('Space')

  // then it is taken back as a click does, and focus is on the next unit of the line (the
  // previous one when it was the last, as it was)
  await expect(unitsIn(line)).toHaveCount(2)
  await expect(unitsIn(bank)).toHaveText([received[2], received[3]])
  await expect(named(line, received[1])).toBeFocused()

  // and the Tab order is the order of the DOM: the line, the bank, "Start again"
  const order: string[] = []
  await unitsIn(line).first().focus()
  for (let press = 0; press < 5; press++) {
    order.push(
      await page.evaluate(() => document.activeElement?.textContent ?? ''),
    )
    await page.keyboard.press(tab)
  }
  expect(order).toEqual([
    received[0],
    received[1],
    received[2],
    received[3],
    en.items.reorder.view.startAgain,
  ])

  // and Escape does nothing of the page's: no dialog, no request, no navigation, no change
  await unitsIn(line).first().focus()
  await page.keyboard.press('Escape')
  await settle(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(page.url()).toBe(address)
  expect(await unitsIn(line).allTextContents()).toEqual(received.slice(0, 2))
  await expect(unitsIn(line).first()).toBeFocused()
  expect(sent.map((request) => request.url())).toEqual([])
})

// ---- The lesson preview page (R4-S4) ----

const requestsOf = (page: Page) => {
  const log: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/'))
      log.push(`${request.method()} ${request.url()}`)
  })
  return log
}

// Every attribute name in a View that is a data attribute.
const dataAttributes = (view: Locator) =>
  view.evaluate((root) =>
    [root, ...root.querySelectorAll('*')].flatMap((el) =>
      el.getAttributeNames().filter((name) => name.startsWith('data-')),
    ),
  )

test('[web-item-reorder/R4-S4] The lesson preview page shows the exercises and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a theory item and a titled reorder item of two entries (sentences)
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Say hello.' },
  })
  const stored = viewContent('en', 'sentences')
  await post(page, lesson.itemsPath, {
    type: 'reorder',
    title: 'Order the steps',
    payload: stored,
  })

  for (const width of phone ? [360] : [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${lesson.url}/preview`)
    const view = viewOf(page.locator('main'), 'en', 'sentences')
    await expect(bankOf(view, 'en', 'sentences', 2)).toBeVisible()
    await settle(page)
    const sent = requestsOf(page)
    const at = `at ${width}`

    // then the item shows its title, the instruction line and each exercise with its line,
    // hint, units and "Start again", and no "cannot be shown" line
    await expect(
      page.getByRole('heading', { name: 'Order the steps' }),
    ).toBeVisible()
    await expect(page.getByText(en.studentLesson.unsupported)).toHaveCount(0)
    for (const number of [1, 2]) {
      await expect(
        view.getByRole('group', { name: `Exercise ${number}`, exact: true }),
      ).toBeVisible()
      await expect(lineOf(view, 'en', number)).toBeAttached()
      await expect(startOf(view, 'en', number)).toBeVisible()
    }
    await expect(view.getByText('Put the steps in order.')).toBeVisible()
    // and the units stand in an order the page gives, not the stored one
    for (const [at2, entry] of stored.entries.entries()) {
      const shown = await unitsIn(
        bankOf(view, 'en', 'sentences', at2 + 1),
      ).allTextContents()
      expect(shown.slice().sort(), at).toEqual(entry.units.slice().sort())
      expect(shown, at).not.toEqual(entry.units)
    }
    // and the View stays in the reading column
    const read = await rectOf(view)
    if (width === 1280)
      expect(read.width).toBeLessThanOrEqual(
        (await px(page, '--reading-width')) + 0.5,
      )
    await noSideScroll(page)

    // when the teacher places a unit in each exercise, takes one back and presses "Start again"
    const status = view.getByRole('status')
    await unitsIn(bankOf(view, 'en', 'sentences', 1))
      .first()
      .click()
    await expect(status).toContainText('Exercise 1: Placed at position 1 of 3.')
    await unitsIn(bankOf(view, 'en', 'sentences', 2))
      .first()
      .click()
    await expect(status).toContainText('Exercise 2: Placed at position 1 of 3.')
    await unitsIn(lineOf(view, 'en', 1))
      .first()
      .click()
    await expect(status).toContainText('Exercise 1: Taken back. 0 of 3 placed.')
    await expect(unitsIn(lineOf(view, 'en', 1))).toHaveCount(0)
    await startOf(view, 'en', 2).click()
    await expect(status).toContainText(
      'Exercise 2: Started again. 0 of 3 placed.',
    )
    await expect(unitsIn(lineOf(view, 'en', 2))).toHaveCount(0)

    // then no request was sent, the status is the only live region, there is no form and no
    // button besides the units and "Start again", and no `data-*` attribute stands in the View
    await settle(page)
    expect(sent, at).toEqual([])
    await expect(
      view.locator('[aria-live], [role="status"], [role="alert"]'),
    ).toHaveCount(1)
    await expect(page.locator('main form')).toHaveCount(0)
    expect(
      await view
        .getByRole('button')
        .evaluateAll(
          (all, own) =>
            all.filter(
              (each) =>
                each.closest('ol, ul') === null && each.textContent !== own,
            ).length,
          en.items.reorder.view.startAgain,
        ),
      at,
    ).toBe(0)
    expect(await dataAttributes(view), at).toEqual([])
  }
})

// ---- The student's lesson page (R4-S5) ----

// Every `units` list under an `entries` list of a JSON document, in document order.
function unitLists(json: unknown): string[][] {
  if (Array.isArray(json)) return json.flatMap(unitLists)
  if (typeof json !== 'object' || json === null) return []
  const found: string[][] = []
  for (const [key, value] of Object.entries(json)) {
    if (key === 'entries' && Array.isArray(value)) {
      for (const entry of value as { units?: string[] }[])
        if (Array.isArray(entry.units)) found.push(entry.units)
    } else {
      found.push(...unitLists(value))
    }
  }
  return found
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R4-S5] A student sees the answer form with the exercises and Send (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(120_000)
    // given an open lesson with a theory item and a reorder item in each of the three modes
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      [studentLesson(lang)],
      { instructionLanguage: lang },
    )
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    const names = modes.map(
      (mode) => copy(lang).items.reorder.view.bankName[mode],
    )

    for (const width of phone ? [360] : [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      const at = `${lang} at ${width}`
      const lessonResponse = page.waitForResponse(
        (response) =>
          response.request().method() === 'GET' &&
          /\/api\/student\/courses\/[^/]+\/lessons\/[^/]+$/.test(
            new URL(response.url()).pathname,
          ),
      )
      await page.goto(lessonUrl(seed))
      const received = unitLists(await (await lessonResponse).json())
      const main = page.locator('main')
      await expect(
        page.getByRole('heading', { name: titleOf('letters') }),
      ).toBeVisible()
      await settle(page)
      const sent = requestsOf(page)

      // then each item shows its units in exactly the order the backend gave them, the line,
      // the hint and "Start again", and the theory item is shown as usual
      await expect(
        main.getByText('hello', { exact: false }).first(),
      ).toBeVisible()
      await expect(
        page.getByText(copy(lang).studentLesson.unsupported),
      ).toHaveCount(0)
      const banks = main.getByRole('list', {
        name: new RegExp(`^(${names.join('|')})$`),
      })
      await expect(banks).toHaveCount(6)
      expect(
        await banks.evaluateAll((all) =>
          all.map((list) =>
            [...list.querySelectorAll('button')].map(
              (button) => button.textContent,
            ),
          ),
        ),
        at,
      ).toEqual(received)
      expect(
        received.map((each) => each.length),
        at,
      ).toEqual([13, 3, 3, 3, 11, 3])
      for (const mode of modes) {
        const view = viewOf(main, lang, mode)
        await expect(lineOf(view, lang, 1)).toBeAttached()
        await expect(startOf(view, lang, 2)).toBeDisabled()
      }
      await expect(
        viewOf(main, lang, 'words').getByText(hundred(lang), { exact: true }),
      ).toHaveCount(2)
      await expect(
        viewOf(main, lang, 'sentences').getByText(
          viewContent(lang, 'sentences').entries[0].hint!,
        ),
      ).toBeVisible()

      // and each of the three reorder items has one "Check" button
      await expect(
        page.getByRole('button', {
          name: copy(lang).studentLesson.check,
          exact: true,
        }),
      ).toHaveCount(3)
      for (const mode of modes) {
        await expect(
          main
            .locator('form')
            .filter({ has: viewOf(page, lang, mode) })
            .getByRole('button', {
              name: copy(lang).studentLesson.check,
              exact: true,
            }),
        ).toHaveCount(1)
      }

      // and the wrap follows the rule read from the DOM, the column measured
      const t = await tokensOf(page)
      for (const mode of modes) {
        const read = await readView(
          viewOf(main, lang, mode),
          copy(lang).items.reorder.view.startAgain,
        )
        if (mode === 'words') {
          info.annotations.push({
            type: 'measured',
            description: `${at}: item column ${read.view.width} (cited ${width === 360 ? 336 : 640})`,
          })
        }
        expectRule(read, t, `${at} ${mode}`, mode)
      }
      await noSideScroll(page)

      // when the student places and takes back units
      const words = viewOf(main, lang, 'words')
      const first = bankOf(words, lang, 'words', 1)
      const text = await unitsIn(first).first().textContent()
      await unitsIn(first).first().click()
      await expect(unitsIn(lineOf(words, lang, 1))).toHaveText([text!])
      await expect(startOf(words, lang, 1)).toBeEnabled()
      await unitsIn(lineOf(words, lang, 1))
        .first()
        .click()
      await expect(unitsIn(lineOf(words, lang, 1))).toHaveCount(0)
      await unitsIn(first).first().click()
      await unitsIn(first).first().click()
      await expect(unitsIn(lineOf(words, lang, 1))).toHaveCount(2)

      // then the picks are shown in the line, no request was sent and no data attribute
      // tells the order
      await settle(page)
      expect(
        sent.filter((entry) => !isFrameRead(entry)),
        at,
      ).toEqual([])
      expect(await dataAttributes(words), at).toEqual([])
    }
  })
}
