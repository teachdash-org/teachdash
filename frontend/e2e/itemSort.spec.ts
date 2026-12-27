import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { settingsStops } from './itemSettingsStops'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import { lessonUrl, seedStudent, isFrameRead } from './studentSetup'

// The "Sorting into columns" item type (web-item-sort R1, R2) against the real backend: the row
// in the outline, the picker's group, the draft flow, the layout of a column, the keys of the
// remove dialog, the new column's focus and the limits with the sticky footer. A run is 1280 CSS
// px wide on desktop-chromium and 360 on the two phone projects; a test that is for one kind
// says so in its first line. The layout is asserted as a rule read from the DOM and no width is
// fixed; the widths a run measures are attached to the test as annotations.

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
const columnOf = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('group', {
    name: name(copy(lang).items.sort.columnHeading, { number }),
    exact: true,
  })
const titleOf = (page: Page, number: number, lang: Lang = 'en') =>
  columnOf(page, number, lang).getByRole('textbox', {
    name: copy(lang).items.sort.titleLabel,
    exact: true,
  })
const wordsOf = (page: Page, number: number, lang: Lang = 'en') =>
  columnOf(page, number, lang).getByRole('textbox', {
    name: copy(lang).items.sort.wordsLabel,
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
      title: name(copy(lang).items.sort.columnHeading, { number }),
    }),
    exact: true,
  })
const removeButton = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: name(copy(lang).items.sort.removeColumnFor, { number }),
    exact: true,
  })
const addColumn = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.sort.addColumn,
    exact: true,
  })
const headings = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('heading', {
    level: 3,
    name: /^(Column|Столбец) \d+$/,
  })

// "Add item", then the entry "Sorting into columns" (or «Сортировка по столбцам»).
async function pickSort(page: Page, lang: Lang = 'en') {
  // a pick is ignored while the part's items are still loading: wait for the empty part
  await expect(page.getByText(copy(lang).items.empty)).toBeVisible()
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  const entry = page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      name: new RegExp(copy(lang).items.types.sort.full),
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

// The boxes that can cover a field: the footer of the pane and, where the tab bar is shown (a
// run at 360), the tab bar.
async function coversOf(page: Page, lang: Lang = 'en') {
  const covers = [(await pane(page, lang).locator('footer').boundingBox())!]
  const bar = page.getByRole('navigation', { name: copy(lang).rail.label })
  if (page.viewportSize()!.width <= 400 && (await bar.isVisible()))
    covers.push((await bar.boundingBox())!)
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

const titlesOf = (lang: Lang) =>
  lang === 'ru'
    ? [
        'Животные, которые живут в лесах и горах на севере',
        'Фрукты, которые растут на деревьях в садах на юге',
      ]
    : [
        'Animals that live in the forests and the mountains of the north',
        'Fruit that grows on trees in the orchards and gardens of the south',
      ]

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-sort/R1-S4] The row shows the icon, the short name and the titles, wrapped (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a part with a theory item and a sort item with two long titles
    const lesson = await setup(page, playwright, baseURL, lang, 1280)
    const theory =
      lang === 'ru' ? 'Привет, меня зовут Анна.' : 'Hello, my name is Anna.'
    await post(page, lesson.itemsPath, {
      type: 'theory',
      payload: { text: theory },
    })
    const titles = titlesOf(lang)
    await post(page, lesson.itemsPath, {
      type: 'sort',
      payload: {
        columns: [
          { title: titles[0], words: ['cat', 'dog'] },
          { title: titles[1], words: ['apple'] },
        ],
      },
    })
    const full = titles.join(' / ')
    const short = copy(lang).items.types.sort.short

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
          name: copy(lang).items.types.sort.full,
        }),
      ).toBeVisible()
      await expect(titleOf(page, 1, lang)).toHaveValue(titles[0])
      await expect(wordsOf(page, 1, lang)).toHaveValue('cat\ndog')
      if (width > 360) await expect(row).toHaveAttribute('aria-current', 'true')
      await noSideScroll(page)
    }
  })
}

// ---- The picker's group (R4-S1) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-sort/R4-S1] The picker lists "Sorting into columns" after "Ordering" in the group "Order and match" (${lang}, browser)`, async ({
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

      // then the group "Order and match" lists "Matching", "Ordering" and "Sorting into
      // columns" in this order, each a native button with its icon, the name in 600 and the
      // muted line, nothing of it clipped, and the other groups hold their entries
      const group = picker.getByRole('list', { name: t.groups.orderMatch })
      const buttons = group.getByRole('button')
      await expect(buttons, at).toHaveCount(4)
      // and "Picture labels" after them is followed by "Voice recording" and "Photo answer", the last entry of the picker, so the Tab order ends there (R2-S20)
      await expect(picker.getByRole('button').last(), at).toContainText(
        t.types.photoAnswer.full,
      )
      for (const [at2, code] of (
        ['matching', 'reorder', 'sort', 'labelPictures'] as const
      ).entries()) {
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
      const [before, after] = await Promise.all([
        rectOf(picker.getByRole('list', { name: t.groups.questions })),
        rectOf(group),
      ])
      expect(bottom(before), at).toBeLessThanOrEqual(after.y + 1)
      await noSideScroll(page)

      // and a pick of "Sorting into columns" opens the draft and sends nothing
      await buttons.nth(2).click()
      await expect(page).toHaveURL(/\?item=new$/)
      await expect(titleOf(page, 1, lang)).toBeVisible()
      await settle(page)
      expect(sent.map((request) => request.url())).toEqual([])
    }
  })
}

// ---- The pick and the first Save (R1-S5), Discard (R1-S6) ----

test('[web-item-sort/R1-S5] A pick of "Sorting into columns" opens the draft and the first Save creates the item, against the real backend', async ({
  page,
  playwright,
  baseURL,
}, info) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)

  // when the teacher activates "Sorting into columns"
  await pickSort(page)

  // then no request was sent, the editor shows two columns with their titles and words empty,
  // the counts, the counters, the word buttons disabled where R2-S3 says and the muted preview
  // line in place of the box
  await expect(headings(page)).toHaveCount(2)
  for (const number of [1, 2]) {
    await expect(titleOf(page, number)).toHaveValue('')
    await expect(wordsOf(page, number)).toHaveValue('')
    await expect(
      columnOf(page, number).getByText('0 of 25 words', { exact: true }),
    ).toBeVisible()
    await expect(removeButton(page, number)).toBeDisabled()
  }
  await expect(pane(page).getByText('Columns: 2 of 10')).toBeVisible()
  await expect(
    pane(page).getByText('Words in all columns: 0 of 50'),
  ).toBeVisible()
  await expect(wordButton(page, 'up', 1)).toBeDisabled()
  await expect(wordButton(page, 'down', 1)).toBeEnabled()
  await expect(wordButton(page, 'up', 2)).toBeEnabled()
  await expect(wordButton(page, 'down', 2)).toBeDisabled()
  await expect(pane(page).getByText(en.items.draft.preview)).toBeVisible()
  await expect(pane(page).getByText(en.items.draft.notSaved)).toBeVisible()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  const top = await titleOf(page, 1).evaluate(
    (el) => el.getBoundingClientRect().top + window.scrollY,
  )
  info.annotations.push({
    type: 'measured',
    description: `first title input top ${top}`,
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
        name: 'Sort, Not saved yet',
        exact: true,
      }),
    ).toBeVisible()
  }
  await expect(page).toHaveURL(/\?item=new$/)

  // when the titles and the words are typed, then the counts and the total follow
  await titleOf(page, 1).fill('Animals')
  await wordsOf(page, 1).fill('cat\ndog')
  await titleOf(page, 2).fill('Fruit')
  await wordsOf(page, 2).fill('apple')
  await expect(
    columnOf(page, 1).getByText('2 of 25 words', { exact: true }),
  ).toBeVisible()
  await expect(
    columnOf(page, 2).getByText('1 of 25 words', { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByText('Words in all columns: 3 of 50'),
  ).toBeVisible()
  expect(writes(sent)).toEqual([])

  // and "Save" is pressed once
  const [response] = await Promise.all([
    postItem(page),
    saveButton(page).click(),
  ])

  // then exactly one POST was sent, with that body and no title
  const posts = writes(sent)
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON()).toEqual({
    type: 'sort',
    payload: {
      columns: [
        { title: 'Animals', words: ['cat', 'dog'] },
        { title: 'Fruit', words: ['apple'] },
      ],
    },
  })
  expect(Object.keys(posts[0].postDataJSON())).not.toContain('title')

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
      name: en.items.types.sort.full,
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
      name: 'Sort, Animals / Fruit',
      exact: true,
    }),
  ).toBeVisible()
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as { id: string | number }[]
  expect(listed.map((item) => item.id)).toEqual([created.id])
  expect(writes(sent)).toHaveLength(1)
})

test('[web-item-sort/R1-S6] Discarding an edited sort draft sends nothing, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and edited with a title and words in column 1
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickSort(page)
  const sent = recordRequests(page)
  await titleOf(page, 1).fill('Animals')
  await wordsOf(page, 1).fill('cat\ndog')
  await expect(
    columnOf(page, 1).getByText('2 of 25 words', { exact: true }),
  ).toBeVisible()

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

// ---- The layout of a column (R2-S2) ----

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

// Whether a container query or a width media query of the page's own style sheets mentions a
// class of an element of `scope`.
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
  columns: [
    { title: hundred(lang), words: [hundred(lang)] },
    {
      title: lang === 'ru' ? 'Фрукты' : 'Fruit',
      words:
        lang === 'ru'
          ? [
              'яблоко',
              'груша',
              'слива',
              'вишня',
              'арбуз',
              'персик',
              'дыня',
              'лимон',
            ]
          : [
              'apple',
              'pear',
              'plum',
              'cherry',
              'melon',
              'peach',
              'lime',
              'lemon',
            ],
    },
  ],
})

const layoutWidths = () => (phone ? [360] : [1280, 1440, 1600, 1920])

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-sort/R2-S2] A column is stacked at every width, and nothing touches or overflows (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(180_000)
    // given an item with two columns, one titled with 100 letters and holding a word of 100
    // letters, one holding eight short words
    const lesson = await setup(
      page,
      playwright,
      baseURL,
      lang,
      layoutWidths()[0],
    )
    const item = await post(page, lesson.itemsPath, {
      type: 'sort',
      payload: layoutPayload(lang),
    })
    const coarse = await page.evaluate(
      () => window.matchMedia('(pointer: coarse)').matches,
    )
    expect(coarse, 'the phone projects have a touch pointer').toBe(phone)

    for (const width of layoutWidths()) {
      await page.setViewportSize({ width, height: 800 })
      await lesson.open(`?item=${item.id}`)
      await expect(wordsOf(page, 2, lang)).toBeVisible()
      await expect(wordsOf(page, 2, lang)).toHaveValue(
        layoutPayload(lang).columns[1].words.join('\n'),
      )
      await settle(page)
      const at = `${lang} at ${width}`

      const space = {
        inline: await px(page, '--space-inline'),
        adjacent: await px(page, '--space-adjacent'),
        group: await px(page, '--space-group'),
        button: await px(page, '--space-button-gap'),
        section: await px(page, '--space-section'),
        border: await px(page, '--border-width'),
        strong: await px(page, '--border-width-strong'),
        focusOffset: await px(page, '--focus-offset'),
        action: await px(page, '--row-action-size'),
        control: await px(page, '--control-height'),
      }
      const formColumn = await rectOf(titleOf(page, 1, lang))
      // a third, blank column comes last (a pointer press moves the focus-visible state of
      // WebKit, so the rings of columns 1 and 2 are read before it): its head is measured for
      // the report, and a Save with no request puts the lines under its two controls
      let sent: Request[] = []
      const third = async () => {
        await addColumn(page, lang).click()
        const block = columnOf(page, 3, lang)
        const heading = await rectOf(block.getByRole('heading', { level: 3 }))
        const buttons = block.getByRole('button')
        let sum = 0
        for (let each = 0; each < 3; each++)
          sum += (await rectOf(buttons.nth(each))).width
        const wrapped = (await rectOf(buttons.first())).y >= bottom(heading) - 1
        const needs = heading.width + sum + 2 * space.button
        info.annotations.push({
          type: 'measured',
          description: `${at}: form column ${formColumn.width}, head "Column 3" needs about ${needs.toFixed(1)}, wraps ${wrapped}`,
        })
        sent = recordRequests(page)
        await saveButton(page, lang).click()
        await expect(
          block.getByText(copy(lang).items.sort.errors.words.REQUIRED, {
            exact: true,
          }),
        ).toBeVisible()
      }

      for (const number of [1, 2, 3]) {
        if (number === 3) await third()
        // the Save and a focus may scroll the page smoothly: read the boxes once it has stopped
        await scrollSettled(page)
        const block = columnOf(page, number, lang)
        const title = titleOf(page, number, lang)
        const area = wordsOf(page, number, lang)

        // no container query and no width media query reaches the column
        expect(await widthRulesOn(block), at).toEqual([])

        // one stacked block: head, Title field, Words field with its count, each
        // `--space-group` under the one before, the left edges equal, the input and the text
        // area as wide as the block, the lines and the count at most as wide
        const parts = block.locator(':scope > *')
        await expect(parts).toHaveCount(3)
        const [blockBox, headBox, titleWrap, wordsWrap] = await Promise.all([
          rectOf(block),
          rectOf(parts.nth(0)),
          rectOf(parts.nth(1)),
          rectOf(parts.nth(2)),
        ])
        const titleBox = await rectOf(title)
        const areaBox = await rectOf(area)
        near(titleBox.width, blockBox.width)
        near(areaBox.width, blockBox.width)
        for (const box of [headBox, titleWrap, wordsWrap, titleBox, areaBox])
          near(box.x, blockBox.x, 0.5)
        near(titleWrap.y - bottom(headBox), space.group, 1.5)
        near(wordsWrap.y - bottom(titleWrap), space.group, 1.5)

        // the lines and the count stand `--space-adjacent` under their control: in the words
        // field the lines (column 3 has them) under the text area, the count under the field
        const count = parts.nth(2).locator(':scope > p')
        const countBox = await rectOf(count)
        const field = parts.nth(2).locator(':scope > div')
        const fieldBox = await rectOf(field)
        near(countBox.y - bottom(fieldBox), space.adjacent, 1)
        expect(countBox.width).toBeLessThanOrEqual(blockBox.width + 0.5)
        near(countBox.x, blockBox.x, 0.5)
        if (number === 3) {
          const lines = block
            .getByText(copy(lang).items.sort.errors.words.REQUIRED, {
              exact: true,
            })
            .locator('xpath=..')
          const linesBox = await rectOf(lines)
          near(linesBox.y - bottom(areaBox), space.adjacent, 1)
          expect(linesBox.width).toBeLessThanOrEqual(blockBox.width + 0.5)
          near(linesBox.x, blockBox.x, 0.5)
          const titleLines = block.getByText(
            copy(lang).items.sort.errors.title.REQUIRED,
            { exact: true },
          )
          near(
            (await rectOf(titleLines)).y - bottom(titleBox),
            space.adjacent,
            1,
          )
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
            `${at} column ${number}: the head wraps by the rule`,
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
          expect(bottom(box)).toBeLessThanOrEqual(titleWrap.y - 1)
          expect(touches(box, titleBox)).toBe(false)
          expect(touches(box, areaBox)).toBe(false)
          if (each === 0) continue
          const before = buttonBoxes[each - 1]
          if (Math.abs(centreY(before) - centreY(box)) < 2)
            near(box.x - right(before), space.button)
          else
            expect(box.y - bottom(before)).toBeGreaterThanOrEqual(
              space.inline - 1,
            )
        }

        if (number !== 3) {
          // the focus ring of a button, of the input and of the text area is complete and touches
          // no neighbour; a focus may scroll the page, so the neighbours are read again after each
          const live = async () => ({
            buttons: await Promise.all(
              [0, 1, 2].map((each) => rectOf(buttons.nth(each))),
            ),
            title: await rectOf(title),
            area: await rectOf(area),
          })
          const expectRing = (
            ring: Awaited<ReturnType<typeof ringOf>>,
            label: string,
          ) => {
            expect(ring.style, label).not.toBe('none')
            expect(ring.outline, label).toBeCloseTo(space.strong, 1)
            expect(ring.offset, label).toBeCloseTo(space.focusOffset, 1)
            expect(ring.x, label).toBeGreaterThanOrEqual(0)
            expect(ring.x + ring.width, label).toBeLessThanOrEqual(width)
          }
          for (const each of [0, 1, 2]) {
            // a disabled button takes no focus: "Up" of the first, "Down" of the last column,
            // "Remove column" while two columns stand (not here: three stand)
            if (await buttons.nth(each).isDisabled()) continue
            const ring = await ringOf(buttons.nth(each))
            const around = await live()
            expectRing(ring, `${at} button ${each}`)
            expect(ring.x).toBeLessThanOrEqual(around.buttons[each].x)
            expect(touches(ring, around.title), `${at}: ring and title`).toBe(
              false,
            )
            expect(touches(ring, around.area), `${at}: ring and words`).toBe(
              false,
            )
            for (const [other, otherBox] of around.buttons.entries()) {
              if (other !== each) expect(touches(ring, otherBox)).toBe(false)
            }
          }
          const titleRing = await ringOf(title)
          const afterTitle = await live()
          expectRing(titleRing, `${at} title`)
          for (const box of afterTitle.buttons)
            expect(touches(titleRing, box)).toBe(false)
          expect(touches(titleRing, afterTitle.area)).toBe(false)
          const areaRing = await ringOf(area)
          const afterArea = await live()
          expectRing(areaRing, `${at} words`)
          for (const box of afterArea.buttons)
            expect(touches(areaRing, box)).toBe(false)
          expect(touches(areaRing, afterArea.title)).toBe(false)
        }

        // the 100-letter word wraps inside the text area, the title of 100 letters stays in
        // the input
        if (number === 1) {
          expect(
            await area.evaluate((el) => el.scrollWidth - el.clientWidth),
          ).toBeLessThanOrEqual(0)
          expect(
            await title.evaluate((el) => el.getBoundingClientRect().width),
          ).toBeLessThanOrEqual(blockBox.width + 0.5)
        }
      }

      // columns are told apart by a `--color-divider` top edge and `--space-section` of
      // padding, the first has none
      const first = columnOf(page, 1, lang).locator('xpath=..')
      const second = columnOf(page, 2, lang).locator('xpath=..')
      await expect(first).toHaveCSS('border-top-width', '0px')
      await expect(second).toHaveCSS('border-top-width', `${space.border}px`)
      await expect(second).toHaveCSS(
        'border-top-color',
        await resolved(page, 'border-top-color', 'var(--color-divider)'),
      )
      await expect(second).toHaveCSS('padding-top', `${space.section}px`)

      // the check sent nothing, and the page has no side scroll
      expect(sent.map((request) => request.url())).toEqual([])
      await noSideScroll(page)
    }
  })
}

// ---- "Add column" (R2-S7) ----

async function ninecolumns(page: Page, itemsPath: string) {
  return post(page, itemsPath, {
    type: 'sort',
    payload: {
      columns: Array.from({ length: 9 }, (_, index) => ({
        title: `T${index + 1}`,
        words: [`w${index + 1}`],
      })),
    },
  })
}

test('[web-item-sort/R2-S7] "Add column" appends an empty column and puts focus on its title input (browser)', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved item with two columns
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'sort',
    payload: {
      columns: [
        { title: 'Animals', words: ['cat', 'dog'] },
        { title: 'Fruit', words: ['apple'] },
      ],
    },
  })
  const nine = await ninecolumns(page, lesson.itemsPath)

  for (const width of phone ? [360] : [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await lesson.open(`?item=${item.id}`)
    await expect(wordsOf(page, 2)).toHaveValue('apple')
    // the second run at 360: the page scrolled to its end
    if (width === 360) {
      await addColumn(page).scrollIntoViewIfNeeded()
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      )
    }
    await settle(page)
    const sent = recordRequests(page)

    // when the teacher presses "Add column"
    await addColumn(page).click()

    // then a third column is appended with the heading "Column 3", an empty input, an empty text
    // area and the count, the counters read it, and focus is on the new column's title input
    await expect(headings(page)).toHaveCount(3)
    await expect(
      pane(page).getByRole('heading', { level: 3, name: 'Column 3' }),
    ).toBeVisible()
    await expect(titleOf(page, 3)).toHaveValue('')
    await expect(wordsOf(page, 3)).toHaveValue('')
    await expect(
      columnOf(page, 3).getByText('0 of 25 words', { exact: true }),
    ).toBeVisible()
    await expect(pane(page).getByText('Columns: 3 of 10')).toBeVisible()
    await expect(
      pane(page).getByText('Words in all columns: 3 of 50'),
    ).toBeVisible()
    await expect(titleOf(page, 3)).toBeFocused()

    // and no line and no mark is shown, nothing is announced, no request is sent
    await expect(pane(page).locator('[aria-invalid="true"]')).toHaveCount(0)
    await expect(pane(page).getByRole('alert')).toHaveCount(0)
    await settle(page)
    expect(sent.map((request) => request.url())).toEqual([])

    // and the new input is in the window, not hidden by the sticky footer or the tab bar
    await expectClear(page, titleOf(page, 3))
    await expect(titleOf(page, 3)).toBeInViewport({ ratio: 1 })
    const ring =
      (await px(page, '--focus-offset')) +
      (await px(page, '--border-width-strong'))
    const box = (await titleOf(page, 3).boundingBox())!
    for (const cover of await coversOf(page))
      expect(box.y + box.height + ring, 'the ring').toBeLessThanOrEqual(
        cover.y + 0.5,
      )

    // when nine columns stand and "Add column" is pressed, the tenth is added, "Add column" is
    // disabled and focus is on the new input, not on the disabled button
    await lesson.open(`?item=${nine.id}`)
    await expect(wordsOf(page, 9)).toHaveValue('w9')
    await addColumn(page).scrollIntoViewIfNeeded()
    await addColumn(page).click()
    await expect(headings(page)).toHaveCount(10)
    await expect(pane(page).getByText('Columns: 10 of 10')).toBeVisible()
    await expect(addColumn(page)).toBeDisabled()
    await expect(titleOf(page, 10)).toBeFocused()
    await expectClear(page, titleOf(page, 10))
  }
})

// ---- "Remove column" (R2-S8) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-sort/R2-S8] "Remove column" asks first, and each way out of the dialog puts focus on a named control (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    test.skip(phone, 'a desktop run: the keys')
    test.skip(browserName === 'webkit', 'the dialog keys differ in WebKit')
    // given a saved item with the columns A, B, C and D
    const lesson = await setup(page, playwright, baseURL, lang)
    const t = copy(lang).items.sort
    const item = await post(page, lesson.itemsPath, {
      type: 'sort',
      payload: {
        columns: ['A', 'B', 'C', 'D'].map((letter) => ({
          title: `Title ${letter}`,
          words: [`${letter}1`, `${letter}2`],
        })),
      },
    })
    await lesson.open(`?item=${item.id}`)
    await expect(wordsOf(page, 4, lang)).toHaveValue('D1\nD2')
    const sent = recordRequests(page)
    const dialog = page.getByRole('dialog', {
      name: name(t.removeDialog.title, { number: 2 }),
    })
    const opener = removeButton(page, 2, lang)
    const same = async () => {
      for (const [at, letter] of ['A', 'B', 'C', 'D'].entries()) {
        await expect(titleOf(page, at + 1, lang)).toHaveValue(`Title ${letter}`)
        await expect(wordsOf(page, at + 1, lang)).toHaveValue(
          `${letter}1\n${letter}2`,
        )
      }
      await expect(headings(page, lang)).toHaveCount(4)
      await expect(
        pane(page, lang).getByText(copy(lang).items.editor.note.unsaved, {
          exact: true,
        }),
      ).toHaveCount(0)
    }

    // when the teacher presses "Remove column 2"
    await opener.click()

    // then the modal dialog opens with the text, "Keep column" first and focused, then the
    // danger "Remove column"; nothing is removed and no request is sent
    await expect(dialog).toBeVisible()
    await expect(
      dialog.getByText(name(t.removeDialog.body, { number: 2 })),
    ).toBeVisible()
    await expect(
      dialog.getByText(
        lang === 'ru' ? 'Это нельзя отменить.' : 'This cannot be undone.',
      ),
    ).toHaveCount(0)
    const keep = dialog.getByRole('button', {
      name: t.removeDialog.cancel,
      exact: true,
    })
    const confirm = dialog.getByRole('button', {
      name: t.removeDialog.confirm,
      exact: true,
    })
    await expect(keep).toBeFocused()
    const order = await dialog
      .getByRole('button')
      .evaluateAll((all) => all.map((el) => el.textContent ?? ''))
    expect(order.indexOf(t.removeDialog.cancel)).toBeLessThan(
      order.indexOf(t.removeDialog.confirm),
    )
    await page.keyboard.press(tabKey(browserName))
    await expect(confirm).toBeFocused()
    // the dialog's confirm is the only danger look; the column's own button stays a muted word
    expect(
      await confirm.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).not.toBe(
      await opener.evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    expect(await opener.evaluate((el) => getComputedStyle(el).color)).toBe(
      await wordButton(page, 'up', 2, lang).evaluate(
        (el) => getComputedStyle(el).color,
      ),
    )
    await same()

    // and "Keep column" closes it with the column unchanged and focus back on "Remove column 2"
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
    await dialog
      .getByRole('button', { name: copy(lang).ui.closeDialog })
      .click()
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
    await same()
    expect(sent.map((request) => request.url())).toEqual([])
  })
}

// ---- Ten columns: the footer and the real backend (R2-S23) ----

test('[web-item-sort/R2-S23] Ten blank columns keep the footer reachable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a draft brought to 10 columns by "Add column" with every title and words text blank,
  // at 1280 and at 360 CSS px
  const lesson = await setup(page, playwright, baseURL)
  for (const width of phone ? [360] : [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await lesson.open()
    await pickSort(page)
    for (let count = 2; count < 10; count++) await addColumn(page).click()
    await expect(headings(page)).toHaveCount(10)
    await expect(pane(page).getByText('Columns: 10 of 10')).toBeVisible()
    await expect(addColumn(page)).toBeDisabled()
    const sent = recordRequests(page)

    // when the teacher presses "Save"
    await saveButton(page).click()

    // then 10 lines for the titles and 10 for the words stand under the 20 controls, no banner,
    // focus on the title input of column 1, no request
    await expect(
      pane(page).getByText(en.items.sort.errors.title.REQUIRED, {
        exact: true,
      }),
    ).toHaveCount(10)
    await expect(
      pane(page).getByText(en.items.sort.errors.words.REQUIRED, {
        exact: true,
      }),
    ).toHaveCount(10)
    await expect(pane(page).locator('[aria-invalid="true"]')).toHaveCount(20)
    await expect(pane(page).getByRole('alert')).toHaveCount(0)
    await expect(titleOf(page, 1)).toBeFocused()
    await settle(page)
    expect(sent.map((request) => request.url())).toEqual([])

    // and the page has no side scroll, the footer keeps its place in the window and the
    // focused field is clear of it and of the tab bar (WCAG 2.4.11)
    await noSideScroll(page)
    await expect(saveButton(page)).toBeInViewport({ ratio: 1 })
    expect(await notHidden(saveButton(page))).toBe(true)
    const footer = (await pane(page).locator('footer').boundingBox())!
    const viewport = page.viewportSize()!
    expect(footer.y).toBeGreaterThanOrEqual(0)
    expect(footer.y + footer.height).toBeLessThanOrEqual(viewport.height)
    await expect(titleOf(page, 1)).toBeInViewport({ ratio: 1 })
    await expectClear(page, titleOf(page, 1))
    // the last words text area scrolled to is clear of both too
    const last = wordsOf(page, 10)
    await last.scrollIntoViewIfNeeded()
    await last.focus()
    await expect(last).toBeInViewport({ ratio: 1 })
    await expectClear(page, last)

    // leave the draft for the next run
    await pane(page)
      .getByRole('button', { name: en.items.editor.discard, exact: true })
      .click()
    await page
      .getByRole('dialog', { name: en.items.discard.title })
      .getByRole('button', { name: en.items.discard.confirm, exact: true })
      .click()
  }
})

test('[web-item-sort/R2-S23] Ten columns of 5 words are accepted by the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a draft with ten titles C1 to C10 and 5 distinct words in each (50 words in all)
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickSort(page)
  for (let count = 2; count < 10; count++) await addColumn(page).click()
  await expect(headings(page)).toHaveCount(10)
  for (let number = 1; number <= 10; number++) {
    await titleOf(page, number).fill(`C${number}`)
    await wordsOf(page, number).fill(
      Array.from({ length: 5 }, (_, at) => `c${number}w${at + 1}`).join('\n'),
    )
  }
  await expect(
    pane(page).getByText('Words in all columns: 50 of 50'),
  ).toBeVisible()
  const sent = recordRequests(page)

  // when the teacher presses "Save"
  const [response] = await Promise.all([
    postItem(page),
    saveButton(page).click(),
  ])

  // then one POST is sent and answered 201, the counter reads 50 of 50 and the saved item shows
  // ten columns with the count "5 of 25 words" each and the outline row of the ten titles
  expect(response.status()).toBe(201)
  expect(writes(sent)).toHaveLength(1)
  const created = (await response.json()) as { id: string | number }
  await expect(page).toHaveURL(new RegExp(`\\?item=${created.id}$`))
  await expect(
    pane(page).getByText(en.items.editor.note.saved, { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByText('Words in all columns: 50 of 50'),
  ).toBeVisible()
  for (let number = 1; number <= 10; number++) {
    await expect(titleOf(page, number)).toHaveValue(`C${number}`)
    await expect(
      columnOf(page, number).getByText('5 of 25 words', { exact: true }),
    ).toBeVisible()
  }
  if (phone) {
    await expect(backButton(page)).toBeVisible()
    await backButton(page).click()
  }
  await expect(outline(page).getByRole('button')).toHaveCount(1)
  await expect(
    outline(page).getByRole('button', {
      name: `Sort, ${Array.from({ length: 10 }, (_, at) => `C${at + 1}`).join(' / ')}`,
      exact: true,
    }),
  ).toBeVisible()
})

// ---- The View: the preview box, the lesson preview page and the student page (R3, R4) ----

const viewOf = (scope: Locator | Page, lang: Lang) =>
  scope
    .getByText(copy(lang).items.sort.view.hint, { exact: true })
    .locator('xpath=..')
const bankOf = (view: Locator, lang: Lang) =>
  view.getByRole('list', {
    name: copy(lang).items.sort.view.bankName,
    exact: true,
  })
const bankWords = (view: Locator, lang: Lang) =>
  bankOf(view, lang).getByRole('button')
const putOf = (view: Locator, lang: Lang, title: string) =>
  view.getByRole('button', {
    name: name(copy(lang).items.sort.view.targetFor, { title }),
    exact: true,
  })
const againOf = (view: Locator, lang: Lang) =>
  view.getByRole('button', {
    name: copy(lang).items.sort.view.startAgain,
    exact: true,
  })
const namedWord = (view: Locator, text: string) =>
  view.getByRole('listitem').getByRole('button', { name: text, exact: true })

type Tokens = Awaited<ReturnType<typeof tokensOf>>
async function tokensOf(page: Page) {
  return {
    adjacent: await px(page, '--space-adjacent'),
    inline: await px(page, '--space-inline'),
    group: await px(page, '--space-group'),
    block: await px(page, '--space-block'),
    control: await px(page, '--control-height'),
    border: await px(page, '--border-width'),
    strong: await px(page, '--border-width-strong'),
    // one line of a reading word without its padding and edge
    readingLine: parseFloat(
      await resolved(
        page,
        'width',
        'calc(var(--text-reading) * var(--line-height-reading))',
      ),
    ),
  }
}

// What the layout of one View is: the grid of the columns, each column box with its heading,
// "Put here" and body, the bank and every word button, with what a wrap rule needs.
function readSort(view: Locator, startName: string) {
  return view.evaluate((root, startName) => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }
    const number = (value: string) => parseFloat(value) || 0
    const lines = (el: Element) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const rects = [...range.getClientRects()]
      return {
        lines: new Set(rects.map((each) => Math.round(each.top))).size,
        textRight: Math.max(0, ...rects.map((each) => each.right)),
      }
    }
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
          const outer = rect(button)
          const label = button.firstElementChild ?? button
          const read = lines(button)
          return {
            ...outer,
            text: button.textContent ?? '',
            overflow: button.scrollWidth - button.clientWidth,
            lines: read.lines,
            lineHeight: number(getComputedStyle(label).lineHeight),
            textOutside: read.textRight > outer.x + outer.width + 0.5,
            wrap: getComputedStyle(label).overflowWrap,
          }
        }),
      }
    }
    // the columns grid is the View's third child; each column is a group inside its cell
    const grid = root.children[2]
    const gridStyle = getComputedStyle(grid)
    const bankBox = root.children[1]
    const bankList = bankBox.querySelector('ul')
    const columns = [...grid.querySelectorAll('[role="group"]')].map((box) => {
      const style = getComputedStyle(box)
      const heading = box.querySelector('h4')!
      const body = box.lastElementChild!
      const put = box.querySelector('button')!
      const inner = lines(heading)
      const own = rect(box)
      return {
        box: own,
        overflow: box.scrollWidth - box.clientWidth,
        contentLeft:
          own.x + number(style.paddingLeft) + number(style.borderLeftWidth),
        contentRight:
          own.x +
          own.width -
          number(style.paddingRight) -
          number(style.borderRightWidth),
        heading: {
          ...rect(heading),
          text: heading.textContent ?? '',
          overflow: heading.scrollWidth - heading.clientWidth,
          lines: inner.lines,
          textRight: inner.textRight,
        },
        put: rect(put),
        body: {
          ...rect(body),
          minHeight: number(getComputedStyle(body).minBlockSize),
        },
        list:
          body.querySelector('ul') === null
            ? null
            : list(body.querySelector('ul')!),
      }
    })
    const start = [...root.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === startName,
    )!
    return {
      view: rect(root),
      viewOverflow: root.scrollWidth - root.clientWidth,
      containerType: getComputedStyle(root).containerType,
      rem: number(getComputedStyle(document.documentElement).fontSize),
      grid: {
        ...rect(grid),
        columnGap: number(gridStyle.columnGap),
        rowGap: number(gridStyle.rowGap),
        overflow: grid.scrollWidth - grid.clientWidth,
      },
      bank: {
        list: bankList === null ? null : list(bankList),
        empty:
          bankList === null && bankBox.children[1] !== undefined
            ? {
                ...rect(bankBox.children[1]),
                text: bankBox.children[1].textContent ?? '',
              }
            : null,
      },
      columns,
      start: rect(start),
    }
  }, startName)
}
type SortRead = Awaited<ReturnType<typeof readSort>>

const near2 = (a: number, b: number, message: string) =>
  expect(Math.abs(a - b), `${message}: ${a} against ${b}`).toBeLessThanOrEqual(
    1,
  )

// R3-S10: the rule of the columns, from the View's own width read from the DOM. `stacked`, when
// given, is the side of 28rem the scenario says the width is on.
function expectColumns(
  read: SortRead,
  t: Tokens,
  at: string,
  stacked?: boolean,
) {
  expect(read.containerType, `${at}: the View is its own container`).toBe(
    'inline-size',
  )
  const narrow = read.view.width < 28 * read.rem
  if (stacked !== undefined) {
    expect(narrow, `${at}: ${read.view.width} against 28rem`).toBe(stacked)
  }
  const perRow = narrow ? 1 : 2
  const { columns } = read
  expect(columns.length, at).toBeGreaterThan(1)
  near2(read.grid.columnGap, t.block, `${at}: column gap`)
  near2(read.grid.rowGap, t.block, `${at}: row gap`)
  expect(read.grid.overflow, `${at}: grid overflow`).toBeLessThanOrEqual(0)
  // the DOM order is the visual order, row by row and left to right
  const order = columns
    .map((each, index) => ({ index, ...each.box }))
    .sort((p, q) => (Math.abs(p.y - q.y) < 1 ? p.x - q.x : p.y - q.y))
  expect(
    order.map((each) => each.index),
    at,
  ).toEqual(columns.map((_, index) => index))
  const rows: (typeof order)[] = []
  for (const each of order) {
    const last = rows.at(-1)
    if (last !== undefined && Math.abs(last[0].y - each.y) < 1) last.push(each)
    else rows.push([each])
  }
  expect(
    rows.map((row) => row.length),
    `${at}: columns per row`,
  ).toEqual(
    Array.from({ length: Math.ceil(columns.length / perRow) }, (_, at2) =>
      Math.min(perRow, columns.length - at2 * perRow),
    ),
  )
  rows.forEach((row, at2) => {
    if (row.length === 2) {
      near2(row[0].width, row[1].width, `${at} row ${at2}: widths`)
      expect(row[1].x, `${at} row ${at2}`).toBeGreaterThan(row[0].x + 1)
    }
    if (at2 > 0) {
      const above = Math.max(...rows[at2 - 1].map(bottom))
      near2(row[0].y - above, t.block, `${at} row ${at2}: gap under the row`)
    }
  })
  for (const [index, each] of columns.entries()) {
    expect(each.box.x, `${at} column ${index}`).toBeGreaterThanOrEqual(
      read.view.x - 0.5,
    )
    expect(right(each.box), `${at} column ${index}`).toBeLessThanOrEqual(
      right(read.view) + 0.5,
    )
    expect(
      each.overflow,
      `${at} column ${index}: overflow`,
    ).toBeLessThanOrEqual(0)
    for (const other of columns.slice(index + 1))
      expect(touches(each.box, other.box), `${at} column ${index}`).toBe(false)
  }
}

// The rules of one list of word buttons (R3-S11).
function expectList(
  each: NonNullable<SortRead['bank']['list']>,
  t: Tokens,
  here: string,
) {
  near2(each.columnGap, t.inline, `${here}: column gap`)
  near2(each.rowGap, t.inline, `${here}: row gap`)
  expect(each.overflow, `${here}: overflow`).toBeLessThanOrEqual(0)
  for (const button of each.buttons) {
    const label = `${here} "${button.text.slice(0, 12)}"`
    expect(button.x, label).toBeGreaterThanOrEqual(each.contentLeft - 0.5)
    expect(right(button), label).toBeLessThanOrEqual(each.contentRight + 0.5)
    expect(button.height, label).toBeGreaterThanOrEqual(t.control - 0.5)
    expect(button.overflow, label).toBeLessThanOrEqual(0)
    expect(button.textOutside, label).toBe(false)
    expect(button.wrap, label).toBe('anywhere')
    // a word of a hundred letters wraps inside its own button, never clamped
    if (button.text.length >= 100) {
      expect(button.lines, label).toBeGreaterThanOrEqual(2)
      expect(button.height, label).toBeGreaterThan(button.lineHeight * 1.5)
    }
  }
  for (const [at, one] of each.buttons.entries()) {
    for (const two of each.buttons.slice(at + 1)) {
      const across = Math.max(one.x - right(two), two.x - right(one))
      const down = Math.max(one.y - bottom(two), two.y - bottom(one))
      const label = `${here} "${one.text.slice(0, 8)}" and "${two.text.slice(0, 8)}"`
      if (down < 0) expect(across, label).toBeGreaterThanOrEqual(t.inline - 0.5)
      else expect(down, label).toBeGreaterThanOrEqual(t.inline - 0.5)
    }
  }
}

// R3-S11: the wrap rule, read from the boxes; no count of lines or of buttons per line.
function expectWrap(read: SortRead, t: Tokens, at: string) {
  expect(read.viewOverflow, `${at}: view overflow`).toBeLessThanOrEqual(0)
  expect(read.grid.overflow, `${at}: grid overflow`).toBeLessThanOrEqual(0)
  if (read.bank.list !== null) expectList(read.bank.list, t, `${at} bank`)
  expect(read.start.height, `${at}: start again`).toBeGreaterThanOrEqual(
    t.control - 0.5,
  )
  for (const [index, each] of read.columns.entries()) {
    const here = `${at} column ${index + 1}`
    if (each.list !== null) expectList(each.list, t, here)
    expect(each.put.height, `${here}: put here`).toBeGreaterThanOrEqual(
      t.control - 0.5,
    )
    // the title wraps inside its heading and never leaves the column's content box
    expect(each.heading.overflow, `${here}: heading`).toBeLessThanOrEqual(0)
    expect(each.heading.textRight, `${here}: heading text`).toBeLessThanOrEqual(
      each.contentRight + 0.5,
    )
    if (each.heading.text.length >= 100)
      expect(each.heading.lines, `${here}: heading`).toBeGreaterThanOrEqual(2)
    // "Put here" is as wide as its column's content box
    near2(each.put.width, each.contentRight - each.contentLeft, `${here}: put`)
    expect(each.overflow, `${here}: overflow`).toBeLessThanOrEqual(0)
  }
}

const wordsIn = (lang: Lang) => ({
  ten: {
    columns: Array.from({ length: 10 }, (_, column) => ({
      title: `${lang === 'ru' ? 'Группа' : 'Group'} ${column + 1}`,
      words: Array.from(
        { length: 5 },
        (__, word) =>
          `${lang === 'ru' ? 'слово' : 'word'}${column + 1}${'abcde'[word]}`,
      ),
    })),
  },
  // twelve short words in two columns, a word of 100 letters and a title of 100 letters
  wrap: {
    columns: [
      {
        title: hundred(lang),
        words: [
          hundred(lang),
          ...(lang === 'ru'
            ? ['кот', 'пёс', 'сова', 'лиса']
            : ['cat', 'dog', 'owl', 'fox']),
        ],
      },
      {
        title: lang === 'ru' ? 'Фрукты' : 'Fruit',
        words: layoutPayload(lang).columns[1].words,
      },
    ],
  },
})

// Part of the words placed: the first word of the bank into the first column, twice, then one
// into the second.
async function placeSome(view: Locator, lang: Lang, titles: string[]) {
  for (const column of [0, 0, 1]) {
    await bankWords(view, lang).first().click()
    await putOf(view, lang, titles[column]).click()
  }
}

type Kind = 'ten' | 'wrap'
const kinds: {
  id: 'R3-S10' | 'R3-S11'
  kind: Kind
  what: string
}[] = [
  {
    id: 'R3-S10',
    kind: 'ten',
    what: 'columns stack under 28rem and go two across',
  },
  { id: 'R3-S11', kind: 'wrap', what: 'words and titles wrap by a rule' },
]

const previewRuns = () =>
  phone
    ? [{ name: 'at 360', width: 360, cited: 312, hide: false }]
    : [
        { name: 'at 360', width: 360, cited: 312, hide: false },
        { name: 'at 1280', width: 1280, cited: 527, hide: false },
        {
          name: 'at 1280, the tree hidden',
          width: 1280,
          cited: 616,
          hide: true,
        },
        { name: 'at 1440', width: 1440, cited: 616, hide: false },
        {
          name: 'at 1440, the tree hidden',
          width: 1440,
          cited: 427.5,
          hide: true,
        },
        { name: 'at 1600', width: 1600, cited: 395.5, hide: false },
        {
          name: 'at 1600, the tree hidden',
          width: 1600,
          cited: 507.5,
          hide: true,
        },
        { name: 'at 1920', width: 1920, cited: 555.5, hide: false },
        {
          name: 'at 1920, the tree hidden',
          width: 1920,
          cited: 667.5,
          hide: true,
        },
      ]

// One read of a View by the rule of its scenario, whole and with a part placed.
async function checkView(
  page: Page,
  view: Locator,
  lang: Lang,
  kind: Kind,
  at: string,
  stacked?: boolean,
) {
  const t = await tokensOf(page)
  const titles = wordsIn(lang)[kind].columns.map((column) => column.title)
  const startName = copy(lang).items.sort.view.startAgain
  await expect(bankWords(view, lang).first()).toBeVisible()
  await settle(page)
  const rule = (read: SortRead, where: string) =>
    kind === 'ten'
      ? expectColumns(read, t, where, stacked)
      : expectWrap(read, t, where)
  const whole = await readSort(view, startName)
  rule(whole, `${at} whole`)
  await placeSome(view, lang, titles)
  await settle(page)
  rule(await readSort(view, startName), `${at} part`)
  await noSideScroll(page)
  return whole.view.width
}

for (const { id, kind, what } of kinds) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-sort/${id}] The ${what} in the preview box at every width (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }, info) => {
      test.setTimeout(300_000)
      // given the content in a part, the editor open at each width, the tree shown and hidden
      const lesson = await setup(page, playwright, baseURL, lang, 360)
      const made = await post(page, lesson.itemsPath, {
        type: 'sort',
        payload: wordsIn(lang)[kind],
      })
      for (const run of previewRuns()) {
        await page.setViewportSize({ width: run.width, height: 800 })
        await lesson.open(`?item=${made.id}`)
        if (run.hide) {
          const hide = page.getByRole('button', {
            name: copy(lang).tree.hide,
            exact: true,
          })
          if (await hide.isVisible()) await hide.click()
        }
        const view = viewOf(pane(page, lang), lang)
        const at = `${lang} ${run.name}`
        // when the View is shown whole, then with a part of the words placed, then the rule
        // of the scenario holds
        const width = await checkView(
          page,
          view,
          lang,
          kind,
          at,
          run.cited < 448,
        )
        info.annotations.push({
          type: 'measured',
          description: `${at}: view ${width} (cited ${run.cited})`,
        })
      }
    })

    test(`[web-item-sort/${id}] The ${what} on the lesson preview page (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }, info) => {
      test.skip(phone, 'a desktop run at 1280')
      // given a lesson with the item, the lesson preview page at 1280
      const lesson = await setup(page, playwright, baseURL, lang)
      await post(page, lesson.itemsPath, {
        type: 'sort',
        title: 'Sort them',
        payload: wordsIn(lang)[kind],
      })
      await page.goto(`${lesson.url}/preview`)
      await expect(
        page.getByRole('heading', { name: 'Sort them' }),
      ).toBeVisible()
      const view = viewOf(page.locator('main'), lang)
      const width = await checkView(
        page,
        view,
        lang,
        kind,
        `${lang} lesson preview page`,
      )
      info.annotations.push({
        type: 'measured',
        description: `${lang} lesson preview page: view ${width}`,
      })
    })

    test(`[web-item-sort/${id}] The ${what} on the student page (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }, info) => {
      test.setTimeout(180_000)
      // given an open lesson with the item, the student's page at 360 and at 1280
      const seed = await seedStudent(
        page,
        playwright,
        baseURL,
        [
          {
            title: 'Greetings',
            open: true,
            parts: [
              {
                title: 'Warm-up',
                items: [
                  {
                    type: 'sort',
                    title: 'Sort them',
                    payload: wordsIn(lang)[kind],
                  },
                ],
              },
            ],
          },
        ],
        { instructionLanguage: lang },
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      for (const width of phone ? [360] : [1280, 360]) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(lessonUrl(seed))
        await expect(
          page.getByRole('heading', { name: 'Sort them' }),
        ).toBeVisible()
        const at = `${lang} student page at ${width}`
        const read = await checkView(
          page,
          viewOf(page.locator('main'), lang),
          lang,
          kind,
          at,
          width === 360,
        )
        info.annotations.push({
          type: 'measured',
          description: `${at}: item column ${read} (cited ${width === 360 ? 336 : 640})`,
        })
      }
    })
  }
}

// ---- The heights of an empty column and an empty bank (R3-S16) ----

const plain = {
  en: {
    titles: ['Animals', 'Fruit'],
    columns: [
      { title: 'Animals', words: ['cat', 'dog'] },
      { title: 'Fruit', words: ['pear', 'apple'] },
    ],
  },
  ru: {
    titles: ['Животные', 'Фрукты'],
    columns: [
      { title: 'Животные', words: ['кот', 'пёс'] },
      { title: 'Фрукты', words: ['груша', 'яблоко'] },
    ],
  },
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-sort/R3-S16] An empty column keeps the height of a word row and an empty bank has a text (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the View in the preview, idle
    const lesson = await setup(page, playwright, baseURL, lang)
    const t = copy(lang).items.sort.view
    const { titles, columns } = plain[lang]
    const made = await post(page, lesson.itemsPath, {
      type: 'sort',
      payload: { columns },
    })
    await lesson.open(`?item=${made.id}`)
    const view = viewOf(pane(page, lang), lang)
    await expect(bankWords(view, lang)).toHaveCount(4)
    await settle(page)
    const tokens = await tokensOf(page)
    const startName = t.startAgain
    const idle = await readSort(view, startName)

    // then each empty column shows its title, the count line, the disabled "Put here" and a
    // body of the height of one word row, with no text beyond them
    const row = idle.bank.list!.buttons[0].height
    near2(row, tokens.readingLine + 2 * tokens.group + 2 * tokens.border, 'row')
    for (const [index, title] of titles.entries()) {
      near2(idle.columns[index].body.height, row, `${title}: body`)
      expect(idle.columns[index].body.height).toBeGreaterThanOrEqual(
        tokens.control - 0.5,
      )
      await expect(putOf(view, lang, title)).toBeDisabled()
      const lines = await view
        .getByRole('group', {
          name: new RegExp(`^${title} `),
        })
        .evaluate((box) =>
          (box as HTMLElement).innerText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
        )
      expect(lines).toEqual([
        title,
        lang === 'ru' ? '0\u00a0слов' : '0\u00a0words',
        t.target,
      ])
    }

    // when the first word is placed, nothing below its column moves
    const first = await bankWords(view, lang).first().textContent()
    await bankWords(view, lang).first().click()
    await putOf(view, lang, titles[0]).click()
    await expect(namedWord(view, first!)).toBeVisible()
    await settle(page)
    const one = await readSort(view, startName)
    const at = (read: SortRead, y: number) => y - read.view.y
    near2(one.columns[0].box.height, idle.columns[0].box.height, 'empty column')
    near2(
      at(one, one.columns[1].box.y),
      at(idle, idle.columns[1].box.y),
      'second column',
    )
    near2(at(one, one.start.y), at(idle, idle.start.y), 'start again')
    expect(one.columns[0].list).not.toBeNull()

    // and when every word is placed the empty bank shows its muted line at the height of a
    // word row, so "Start again" and the columns stay where they were
    while ((await bankWords(view, lang).count()) > 0) {
      await bankWords(view, lang).first().click()
      await putOf(view, lang, titles[1]).click()
    }
    await expect(view.getByText(t.bankEmpty, { exact: true })).toBeVisible()
    await settle(page)
    const done = await readSort(view, startName)
    expect(done.bank.empty!.text).toBe(t.bankEmpty)
    expect(done.bank.empty!.height).toBeGreaterThanOrEqual(row - 1)
    near2(
      at(done, done.columns[0].box.y),
      at(idle, idle.columns[0].box.y),
      'first column',
    )
  })
}

// ---- The look of the words, the picked word, "Put here" and the columns (R3-S12) ----

// Whether an ancestor of `control` inside the View clips what lies outside its own box.
const clippedInside = async (control: Locator, view: Locator) =>
  control.evaluate(
    (el, root) => {
      const found: string[] = []
      for (
        let node = el.parentElement;
        node !== null && node !== root.parentElement;
        node = node.parentElement
      ) {
        const style = getComputedStyle(node)
        if (style.overflowX !== 'visible' || style.overflowY !== 'visible')
          found.push(node.tagName)
      }
      return found
    },
    (await view.elementHandle())!,
  )

test('[web-item-sort/R3-S12] The look of the words, the picked word, "Put here" and the columns', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run at 1280 with a pointer')
  // given the View in the preview at 1280 with one word placed and another picked
  const lesson = await setup(page, playwright, baseURL)
  const t = copy('en').items.sort.view
  const made = await post(page, lesson.itemsPath, {
    type: 'sort',
    payload: { columns: plain.en.columns },
  })
  await lesson.open(`?item=${made.id}`)
  const view = viewOf(pane(page), 'en')
  await expect(bankWords(view, 'en')).toHaveCount(4)
  await settle(page)
  const [surface, divider, controlBorder, muted, accent, subtle, text, ring] =
    await Promise.all(
      [
        ['background-color', '--color-surface'],
        ['border-top-color', '--color-divider'],
        ['border-top-color', '--color-control-border'],
        ['border-top-color', '--color-text-muted'],
        ['border-top-color', '--color-accent'],
        ['background-color', '--color-accent-subtle'],
        ['color', '--color-text'],
        ['outline-color', '--color-focus-ring'],
      ].map(([property, token]) => resolved(page, property, `var(${token})`)),
    )
  const tokens = await tokensOf(page)
  const radius = `${await px(page, '--radius')}px`
  const reading = `${await px(page, '--text-reading')}px`
  const disabledOpacity = String(
    parseFloat(await resolved(page, 'opacity', 'var(--opacity-disabled)')),
  )

  // while nothing is picked every "Put here" is disabled with the disabled opacity, and
  // "Start again" is disabled while nothing is placed
  for (const title of plain.en.titles) {
    const put = putOf(view, 'en', title)
    await expect(put).toBeDisabled()
    await expect(put).toHaveCSS('opacity', disabledOpacity)
    await expect(put).toHaveCSS('cursor', 'not-allowed')
  }
  await expect(againOf(view, 'en')).toBeDisabled()

  // when one word is placed and another picked
  const words = await bankWords(view, 'en').allTextContents()
  await namedWord(view, words[0]).click()
  await putOf(view, 'en', 'Animals').click()
  const idle = namedWord(view, words[2])
  const placed = namedWord(view, words[0])
  const picked = namedWord(view, words[1])
  const all = view.getByRole('button')
  const rects = () =>
    all.evaluateAll((list) =>
      list.map((each) => {
        const r = each.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height]
      }),
    )
  const before = await rects()
  const pickedBefore = await rectOf(picked)
  await picked.click()
  await settle(page)

  // then an idle word has the surface fill, the control border, the radius, the reading text,
  // the minimum height, the group padding and `touch-action: manipulation`, a placed word
  // alike
  for (const word of [idle, placed]) {
    await expect(word).toHaveCSS('background-color', surface)
    await expect(word).toHaveCSS('border-top-width', `${tokens.border}px`)
    await expect(word).toHaveCSS('border-top-style', 'solid')
    await expect(word).toHaveCSS('border-top-color', controlBorder)
    await expect(word).toHaveCSS('border-top-left-radius', radius)
    await expect(word).toHaveCSS('font-size', reading)
    await expect(word).toHaveCSS('color', text)
    await expect(word).toHaveCSS('min-height', `${tokens.control}px`)
    await expect(word).toHaveCSS('padding-top', `${tokens.group}px`)
    await expect(word).toHaveCSS('padding-left', `${tokens.group}px`)
    await expect(word).toHaveCSS('touch-action', 'manipulation')
  }
  // and a column box has the surface fill, the divider edge, the radius and the padding
  const box = view.getByRole('group', { name: /^Animals / })
  await expect(box).toHaveCSS('background-color', surface)
  await expect(box).toHaveCSS('border-top-width', `${tokens.border}px`)
  await expect(box).toHaveCSS('border-top-color', divider)
  await expect(box).toHaveCSS('border-top-left-radius', radius)
  await expect(box).toHaveCSS('padding-top', `${tokens.group}px`)
  await expect(box).toHaveCSS('padding-left', `${tokens.group}px`)

  // and the picked word has aria-pressed, the subtle fill and the strong accent edge, with the
  // padding compensated so its size and its text stay where they were, and no other word has it
  await expect(picked).toHaveAttribute('aria-pressed', 'true')
  await expect(picked).toHaveCSS('background-color', subtle)
  await expect(picked).toHaveCSS('border-top-width', `${tokens.strong}px`)
  await expect(picked).toHaveCSS('border-top-color', accent)
  await expect(picked).toHaveCSS(
    'padding-top',
    `${tokens.group - tokens.strong + tokens.border}px`,
  )
  const pickedAfter = await rectOf(picked)
  near2(pickedAfter.width, pickedBefore.width, 'picked width')
  near2(pickedAfter.height, pickedBefore.height, 'picked height')
  await expect(
    bankWords(view, 'en').and(page.locator('[aria-pressed="true"]')),
  ).toHaveCount(1)
  expect((await rects()).length).toBe(before.length)

  // and "Put here" is the secondary button, as wide as its column, enabled at full opacity
  // while a word is picked, and "Start again" has the word only and is enabled
  const put = putOf(view, 'en', 'Animals')
  await expect(put).toBeEnabled()
  await expect(put).toHaveCSS('opacity', '1')
  await expect(put).toHaveCSS('background-color', surface)
  await expect(put).toHaveCSS('border-top-color', controlBorder)
  const read = await readSort(view, t.startAgain)
  near2(
    read.columns[0].put.width,
    read.columns[0].contentRight - read.columns[0].contentLeft,
    'put here',
  )
  const again = againOf(view, 'en')
  await expect(again).toBeEnabled()
  await expect(again).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(again.locator('svg')).toHaveCount(0)
  await expect(again).toHaveText(t.startAgain)

  // and under a pointer the border of a word is muted, the picked word keeps its accent edge
  await idle.hover()
  await expect(idle).toHaveCSS('border-top-color', muted)
  await picked.hover()
  await expect(picked).toHaveCSS('border-top-color', accent)
  await page.mouse.move(0, 0)

  // and the focus ring of the keyboard is 2px with an offset of 2px, complete, in the gap, and
  // never touches a neighbouring button
  for (const control of [idle, placed, picked, put, again]) {
    const shown = await ringOf(control)
    expect(shown.style).toBe('solid')
    expect(shown.outline).toBe(2)
    expect(shown.offset).toBe(2)
    await expect(control).toHaveCSS('outline-color', ring)
    expect(await clippedInside(control, view)).toEqual([])
    const others = await all.evaluateAll(
      (list, own) =>
        list
          .filter((each) => each !== own)
          .map((each) => {
            const r = each.getBoundingClientRect()
            return { x: r.x, y: r.y, width: r.width, height: r.height }
          }),
      await control.elementHandle(),
    )
    for (const other of others) expect(touches(shown, other)).toBe(false)
  }
  await page.keyboard.press('Escape')

  // and a pressed word shifts no layout
  const idleBox = (await idle.boundingBox())!
  const resting = await rects()
  await page.mouse.move(
    idleBox.x + idleBox.width / 2,
    idleBox.y + idleBox.height / 2,
  )
  await page.mouse.down()
  const pressed = await rects()
  await page.mouse.up()
  expect(pressed).toEqual(resting)

  // and the colour changes are not animated under prefers-reduced-motion
  const durations = () =>
    view
      .getByRole('listitem')
      .getByRole('button')
      .evaluateAll((list) =>
        list.map((each) => getComputedStyle(each).transitionDuration),
      )
  expect((await durations()).every((each) => each !== '0s')).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect((await durations()).every((each) => each === '0s')).toBe(true)
})

// ---- The keys (R3-S13) ----

test("[web-item-sort/R3-S13] The keys are the browser's: Enter and Space on a button, and the Tab order is the DOM order", async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run: the keys')
  test.skip(browserName === 'webkit', 'the Tab key differs in WebKit')
  // given the View in the preview at 1280, the page's last enabled control before it focused
  const lesson = await setup(page, playwright, baseURL)
  const made = await post(page, lesson.itemsPath, {
    type: 'sort',
    payload: { columns: plain.en.columns },
  })
  await lesson.open(`?item=${made.id}`)
  const view = viewOf(pane(page), 'en')
  await expect(bankWords(view, 'en')).toHaveCount(4)
  await settle(page)
  const bank = await bankWords(view, 'en').allTextContents()
  const sent = recordRequests(page)
  const address = page.url()
  const word = (text: string) => namedWord(view, text)
  const column = view.getByRole('group', { name: /^Animals / })
  const key = (press: string, times = 1) => {
    return (async () => {
      for (let each = 0; each < times; each++) await page.keyboard.press(press)
    })()
  }
  await pane(page)
    .locator('footer')
    .locator('button:not([disabled])')
    .last()
    .focus()

  // when Tab is pressed past the settings (web-content-items R25), then Enter on the first
  // word, then Tab to "Put here: Animals" and Enter
  for (const stop of settingsStops(pane(page), { autoChecked: true })) {
    await key('Tab')
    await expect(stop).toBeFocused()
  }
  await key('Tab')
  await expect(word(bank[0])).toBeFocused()
  await key('Enter')
  await expect(word(bank[0])).toHaveAttribute('aria-pressed', 'true')
  // then the Tab order is the DOM order: the next Tab moves to the next bank word, not to a column
  await key('Tab')
  await expect(word(bank[1])).toBeFocused()
  await key('Tab')
  await expect(word(bank[2])).toBeFocused()
  await key('Tab')
  await expect(word(bank[3])).toBeFocused()
  await key('Tab')
  await expect(putOf(view, 'en', 'Animals')).toBeFocused()
  // and Enter places the picked word and focus goes to the word that took its place
  await key('Enter')
  await expect(column.getByRole('button', { name: bank[0] })).toBeVisible()
  await expect(bankWords(view, 'en')).toHaveText(bank.slice(1))
  await expect(word(bank[1])).toBeFocused()
  await expect(putOf(view, 'en', 'Animals')).toBeDisabled()

  // when three Tabs follow ("Put here: Animals" is disabled and skipped) and Space on the placed word
  await key('Tab')
  await expect(word(bank[2])).toBeFocused()
  await key('Tab')
  await expect(word(bank[3])).toBeFocused()
  await key('Tab')
  await expect(column.getByRole('button', { name: bank[0] })).toBeFocused()
  await key('Space')
  // then the word is taken back as a click does
  await expect(bankWords(view, 'en')).toHaveText(bank)
  await expect(column.getByRole('button', { name: bank[0] })).toHaveCount(0)
  await expect(word(bank[0])).toBeFocused()

  // when Escape is pressed, then it does nothing of the page's
  await key('Escape')
  await settle(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(page.url()).toBe(address)
  await expect(word(bank[0])).toBeFocused()
  await expect(bankWords(view, 'en')).toHaveText(bank)
  expect(sent.map((request) => request.url())).toEqual([])
})

// ---- The lesson preview page and the student page (R4-S4, R4-S5) ----

// Every attribute name in a View that is a data attribute.
const dataAttributes = (view: Locator) =>
  view.evaluate((root) =>
    [root, ...root.querySelectorAll('*')].flatMap((el) =>
      el.getAttributeNames().filter((name) => name.startsWith('data-')),
    ),
  )

const threeColumns = {
  columns: [
    { title: 'Animals', words: ['cat', 'dog', 'owl'] },
    { title: 'Fruit', words: ['pear', 'apple'] },
    { title: 'Colours', words: ['red', 'blue'] },
  ],
}

// The `words` lists of every object that also holds `titles` in a JSON document.
function wordLists(json: unknown): string[][] {
  if (Array.isArray(json)) return json.flatMap(wordLists)
  if (typeof json !== 'object' || json === null) return []
  const fields = json as Record<string, unknown>
  if ('titles' in fields && Array.isArray(fields.words))
    return [fields.words as string[]]
  return Object.values(fields).flatMap(wordLists)
}

test('[web-item-sort/R4-S4] The lesson preview page shows the columns and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a theory item and a titled sort item of three columns
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Say hello.' },
  })
  await post(page, lesson.itemsPath, {
    type: 'sort',
    title: 'Sort the words',
    payload: threeColumns,
  })
  const stored = threeColumns.columns.flatMap((column) => column.words)
  const titles = threeColumns.columns.map((column) => column.title)

  for (const width of phone ? [360] : [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${lesson.url}/preview`)
    const view = viewOf(page.locator('main'), 'en')
    await expect(bankWords(view, 'en')).toHaveCount(stored.length)
    await settle(page)
    const sent = recordRequests(page)
    const at = `at ${width}`

    // then the item shows its title, the instruction line, the bank and the columns with their
    // count, "Put here" and "Start again" in the reading column, and no "cannot be shown" line
    await expect(
      page.getByRole('heading', { name: 'Sort the words' }),
    ).toBeVisible()
    await expect(page.getByText(en.studentLesson.unsupported)).toHaveCount(0)
    expect((await bankWords(view, 'en').allTextContents()).sort(), at).toEqual(
      [...stored].sort(),
    )
    for (const title of titles) {
      await expect(putOf(view, 'en', title)).toBeVisible()
      await expect(
        view.getByRole('group', { name: new RegExp(`^${title} 0 words$`) }),
      ).toBeVisible()
    }
    await expect(againOf(view, 'en')).toBeVisible()
    if (width === 1280) {
      expect((await rectOf(view)).width, at).toBeLessThanOrEqual(
        (await px(page, '--reading-width')) + 0.5,
      )
    }
    await noSideScroll(page)

    // when the teacher picks a word, places it, takes it back, places two words and presses
    // "Start again"
    const first = (await bankWords(view, 'en').first().textContent())!
    await bankWords(view, 'en').first().click()
    await putOf(view, 'en', 'Fruit').click()
    await expect(namedWord(view, first)).toHaveCount(1)
    await expect(
      view.getByRole('group', { name: /^Fruit 1 word$/ }),
    ).toBeVisible()
    await view
      .getByRole('group', { name: /^Fruit / })
      .getByRole('button', { name: first, exact: true })
      .click()
    await expect(bankWords(view, 'en')).toHaveCount(stored.length)
    for (const title of ['Animals', 'Colours']) {
      await bankWords(view, 'en').first().click()
      await putOf(view, 'en', title).click()
    }
    await expect(bankWords(view, 'en')).toHaveCount(stored.length - 2)
    await againOf(view, 'en').click()
    await expect(bankWords(view, 'en')).toHaveCount(stored.length)
    await expect(againOf(view, 'en')).toBeDisabled()

    // then no request was sent for the presses, only the hidden status is announced, there is
    // no form and no button besides the words, "Put here" and "Start again", and no data
    // attribute tells which column a word belongs to
    await settle(page)
    expect(
      sent.map((request) => request.url()),
      at,
    ).toEqual([])
    await expect(
      view.locator('[aria-live], [role="status"], [role="alert"]'),
    ).toHaveCount(1)
    await expect(page.locator('main form')).toHaveCount(0)
    const names = [
      ...titles.map((title) => name(en.items.sort.view.targetFor, { title })),
      en.items.sort.view.startAgain,
    ]
    expect(
      await view
        .getByRole('button')
        .evaluateAll(
          (all, own) =>
            all.filter(
              (each) =>
                each.closest('ul') === null &&
                !own.includes(
                  each.getAttribute('aria-label') ?? each.textContent ?? '',
                ),
            ).length,
          names,
        ),
      at,
    ).toBe(0)
    expect(await dataAttributes(view), at).toEqual([])
  }
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-sort/R4-S5] A student sees the answer form with the View and Send (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(120_000)
    // given an open lesson with a theory item and a sort item of two columns, the student's
    // words received shuffled
    const payload = wordsIn(lang).wrap
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      [
        {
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
                { type: 'sort', title: 'Sort them', payload },
              ],
            },
          ],
        },
      ],
      { instructionLanguage: lang },
    )
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    const titles = payload.columns.map((column) => column.title)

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
      const received = wordLists(await (await lessonResponse).json())
      const main = page.locator('main')
      await expect(
        page.getByRole('heading', { name: 'Sort them' }),
      ).toBeVisible()
      const view = viewOf(main, lang)
      await expect(bankWords(view, lang).first()).toBeVisible()
      await settle(page)
      const sent = recordRequests(page)

      // then the words stand in exactly the order received, the columns in the order of the
      // titles with their count and "Put here", "Start again", and one "Check" in the one form
      expect(received.length, at).toBe(1)
      expect(await bankWords(view, lang).allTextContents(), at).toEqual(
        received[0],
      )
      expect(
        await view.getByRole('heading', { level: 4 }).allTextContents(),
        at,
      ).toEqual(titles)
      for (const title of titles)
        await expect(putOf(view, lang, title)).toBeVisible()
      await expect(againOf(view, lang)).toBeVisible()
      await expect(main.locator('form')).toHaveCount(1)
      const form = main.locator('form').filter({
        has: page.getByRole('list', {
          name: copy(lang).items.sort.view.bankName,
          exact: true,
        }),
      })
      await expect(
        form.getByText(copy(lang).items.sort.view.hint, { exact: true }),
      ).toBeVisible()
      await expect(form.getByRole('group')).toHaveCount(titles.length)
      await expect(form.getByRole('group').locator('p')).toHaveText(
        titles.map(() => (lang === 'ru' ? '0 слов' : '0 words')),
      )
      await expect(againOf(form, lang)).toBeVisible()
      await expect(
        form.getByRole('button', {
          name: copy(lang).studentLesson.check,
          exact: true,
        }),
      ).toHaveCount(1)
      await expect(
        page.getByRole('button', {
          name: copy(lang).studentLesson.check,
          exact: true,
        }),
      ).toHaveCount(1)
      await expect(
        page.getByText(copy(lang).studentLesson.unsupported),
      ).toHaveCount(0)
      await expect(
        main.getByText('hello', { exact: false }).first(),
      ).toBeVisible()

      // and the columns are stacked at 360 and two across at 1280, the wrap follows the rule
      // read from the DOM, with no horizontal scroll
      const t = await tokensOf(page)
      const read = await readSort(view, copy(lang).items.sort.view.startAgain)
      expectColumns(read, t, at, width === 360)
      expectWrap(read, t, at)
      info.annotations.push({
        type: 'measured',
        description: `${at}: item column ${read.view.width} (cited ${width === 360 ? 336 : 640})`,
      })
      await noSideScroll(page)

      // when the student picks, places and takes back words, the placements show in the
      // columns and no request is sent
      const first = received[0][0]
      await namedWord(view, first).click()
      await putOf(view, lang, titles[1]).click()
      await expect(
        view
          .getByRole('group', { name: new RegExp(`^${titles[1]} `) })
          .getByRole('button', { name: first, exact: true }),
      ).toBeVisible()
      await expect(bankWords(view, lang)).toHaveCount(received[0].length - 1)
      await view
        .getByRole('group', { name: new RegExp(`^${titles[1]} `) })
        .getByRole('button', { name: first, exact: true })
        .click()
      await expect(bankWords(view, lang)).toHaveCount(received[0].length)
      expect(await bankWords(view, lang).allTextContents(), at).toEqual(
        received[0],
      )
      await settle(page)
      expect(
        sent.map((request) => request.url()).filter((url) => !isFrameRead(url)),
        at,
      ).toEqual([])
      expect(await dataAttributes(view), at).toEqual([])
    }
  })
}
