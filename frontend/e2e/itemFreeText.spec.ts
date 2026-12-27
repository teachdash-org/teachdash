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

// The Written answer item type (web-item-free-text) against the real backend: the pick that
// creates the item at once, the layout of the two limit fields either side of 30rem of their
// container, and the real `TOO_LONG` of the prompt. A run is 1280 CSS px wide on
// desktop-chromium and 360 on the two phone projects; a test that is for one kind says so in
// its first line. The layout is asserted by relations (columns or stacked, equal tops, gaps
// from the tokens) with a tolerance of one pixel; the only exact widths are the widths of the
// form column the scenario cites, which come from the layout and not from a font.

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

type Lang = 'en' | 'ru'

const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

// A teacher, a course, a lesson "Greetings" and one part "Vocabulary" through the API, then the
// width of the run set.
async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang = 'en',
  width = phone ? 360 : 1280,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: lang === 'ru' ? 'ru' : 'en',
    targetLanguage: lang === 'ru' ? null : 'en',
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
const outline = (page: Page) =>
  page.getByRole('list', {
    name: en.items.listLabel.replace('{{title}}', 'Vocabulary'),
  })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })
const task = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.freeText.promptLabel,
    exact: true,
  })
const limit = (page: Page, which: 'min' | 'max', lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.freeText[`${which}Label`],
    exact: true,
  })
const previewOf = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('heading', { name: copy(lang).items.editor.preview.heading })
    .locator('xpath=../..')

// A template of the bundle with its `{{name, number}}` placeholders filled.
const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}, number}}`, value),
    template,
  )
// 10,000 as the language writes it (a no-break space groups the Russian one).
const tenThousand = (lang: Lang) => (lang === 'ru' ? '10 000' : '10,000')
const limitHint = (which: 'min' | 'max', lang: Lang = 'en') =>
  fill(copy(lang).items.freeText[`${which}Hint`], {
    min: '1',
    max: tenThousand(lang),
  })
const limitMessage = (lang: Lang = 'en') =>
  fill(copy(lang).items.freeText.errors.limit.INVALID_FORMAT, {
    min: '1',
    max: tenThousand(lang),
  })

// "Add item", then the entry "Written answer".
async function pickFreeText(page: Page) {
  await page.getByRole('button', { name: en.items.add }).first().click()
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', {
      name: new RegExp(en.items.types.freeText.full),
    })
    .click()
  await expectTitleFocused(page)
}

// Every request of the API sent from now on.
function recordRequests(page: Page) {
  const sent: Request[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/')) sent.push(request)
  })
  return sent
}

const writes = (sent: Request[], method: string) =>
  sent.filter((request) => request.method() === method)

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

// How far the box of `locator` reaches under the footer of the pane and, at 360, the tab bar,
// in CSS px (0 or less: clear of both).
async function overlaps(page: Page, locator: Locator) {
  const covers = [(await pane(page).locator('footer').boundingBox())!]
  if (phone) {
    covers.push(
      (await page
        .getByRole('navigation', { name: en.rail.label })
        .boundingBox())!,
    )
  }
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

async function expectClear(page: Page, locator: Locator) {
  await scrollSettled(page)
  expect(await notHidden(locator)).toBe(true)
  for (const overlap of await overlaps(page, locator))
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

// The element of `control`'s `aria-describedby` that holds exactly `message`: its role, the
// number of icons in it, where it stands and whether it fits its box.
function messageOf(control: Locator, message: string) {
  return control.evaluate((el, expected) => {
    const ids = (el.getAttribute('aria-describedby') ?? '').split(' ')
    return ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null)
      .filter((node) => (node.textContent ?? '').trim() === expected)
      .map((node) => {
        const rect = node.getBoundingClientRect()
        return {
          role: node.getAttribute('role'),
          icons: node.querySelectorAll('svg').length,
          top: rect.top,
          right: rect.right,
          clipped: node.scrollWidth - node.clientWidth,
        }
      })
  }, message)
}

// The control is marked and described by its own message with the alert icon and no role.
async function expectMessage(control: Locator, message: string) {
  await expect(control).toHaveAttribute('aria-invalid', 'true')
  const found = await messageOf(control, message)
  expect(found, message).toHaveLength(1)
  expect(found[0].role).toBeNull()
  expect(found[0].icons).toBe(1)
  return found[0]
}

type Rect = { x: number; y: number; width: number; height: number }
const right = (r: Rect) => r.x + r.width
const bottom = (r: Rect) => r.y + r.height
const near = (a: number, b: number, by = 1) =>
  expect(Math.abs(a - b), `${a} is within ${by} of ${b}`).toBeLessThanOrEqual(
    by,
  )
const rectOf = (locator: Locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })

// ---- The pick and the first edit (R1-S6) ----

test('[web-item-free-text/R1-S6] A pick of "Written answer" creates the item at once, and the first edit saves it', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)
  const entries = await page.evaluate(() => history.length)

  // when the teacher activates the entry "Written answer"
  const [created] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/items'),
    ),
    pickFreeText(page),
  ])

  // then exactly one POST was sent, with the placeholder prompt and no title
  expect(created.status()).toBe(201)
  await expect(page).toHaveURL(/\?item=[\w-]+$/)
  await settle(page)
  expect(writes(sent, 'POST')).toHaveLength(1)
  expect(writes(sent, 'POST')[0].postDataJSON()).toEqual({
    type: 'free-text',
    payload: { prompt: en.items.placeholder['free-text'] },
  })
  // the panel closes
  await expect(
    page.getByRole('list', { name: en.items.picker.label }),
  ).toHaveCount(0)
  // the head of the item, the empty Title, the placeholder in the Task, both limits empty and
  // the note "Saved", focus on the Title
  const title = pane(page).getByRole('textbox', {
    name: en.items.editor.titleLabel,
  })
  await expect(title).toHaveValue('')
  await expect(title).toBeFocused()
  await expect(task(page)).toHaveValue(en.items.placeholder['free-text'])
  await expect(limit(page, 'min')).toHaveValue('')
  await expect(limit(page, 'max')).toHaveValue('')
  await expect(pane(page).locator('footer p')).toHaveText(
    en.items.editor.note.saved,
  )
  // `?item=` replaces the history entry at 1280 and adds one at 360
  expect(await page.evaluate(() => history.length)).toBe(
    entries + (phone ? 1 : 0),
  )
  // the part holds one row "Text, <prompt>" (at 360 the editor view replaces the outline: the
  // row is read from the outline and the row opens the item again)
  const rows = outline(page).getByRole('button')
  const back = page.getByRole('button', { name: 'Back: Greetings' })
  if (phone) await back.click()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toHaveAccessibleName(
    `${en.items.types.freeText.short}, ${en.items.placeholder['free-text']}`,
  )
  if (phone) {
    await rows.first().click()
    // the editor heading takes focus late: wait, or that lands during the next fill
    await expect(pane(page).getByRole('heading', { level: 2 })).toBeFocused()
  }
  // and the preview box shows the View with the placeholder prompt and the counter
  const view = previewOf(page)
  await expect(view).toContainText(en.items.placeholder['free-text'])
  await expect(view).toContainText(
    fill(en.items.freeText.counter.none_other, { count: '0' }),
  )

  // when the prompt is replaced, 50 and 500 are typed and "Save" is pressed once
  await task(page).fill('Describe your room.')
  await limit(page, 'min').fill('50')
  await limit(page, 'max').fill('500')
  const [saved] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'PATCH'),
    saveButton(page).click(),
  ])

  // then exactly one PATCH is sent, with the limits as JSON numbers
  expect(saved.status()).toBe(200)
  await settle(page)
  expect(writes(sent, 'PATCH')).toHaveLength(1)
  expect(writes(sent, 'PATCH')[0].postDataJSON()).toEqual({
    version: 1,
    title: null,
    payload: { prompt: 'Describe your room.', minLength: 50, maxLength: 500 },
  })
  await expect(pane(page).locator('footer p')).toHaveText(
    en.items.editor.note.saved,
  )
  if (phone) await back.click()
  await expect(rows.first()).toHaveAccessibleName(
    `${en.items.types.freeText.short}, Describe your room.`,
  )
})

// ---- The prompt that is too long (R2-S7) ----

for (const count of [20_001, 20_000]) {
  test(`[web-item-free-text/R2-S7] A prompt of ${count.toLocaleString('en-US')} letters ${count > 20_000 ? 'comes back TOO_LONG from' : 'is accepted by'} the real backend`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the item created by a pick, open
    const lesson = await setup(page, playwright, baseURL)
    await lesson.open()
    await pickFreeText(page)
    await expect(page).toHaveURL(/\?item=[\w-]+$/)
    await expect(task(page)).toHaveValue(en.items.placeholder['free-text'])
    const sent = recordRequests(page)

    // when the prompt is pasted whole and "Save" is pressed
    await task(page).fill('a'.repeat(count))
    // the text area has no `maxlength`: every letter is in the field
    expect(await task(page).getAttribute('maxlength')).toBeNull()
    await expect(task(page)).toHaveValue('a'.repeat(count))
    const [response] = await Promise.all([
      page.waitForResponse((each) => each.request().method() === 'PATCH'),
      saveButton(page).click(),
    ])
    await settle(page)

    // then the client's check finds nothing, so one PATCH went out
    expect(writes(sent, 'PATCH')).toHaveLength(1)
    const message = fill(en.items.freeText.errors.prompt.TOO_LONG, {
      max: '20,000',
    })
    if (count > 20_000) {
      // the real answer is 400 VALIDATION_FAILED, the message stands under the marked and
      // focused text area, the typed text stays and no banner is shown
      expect(response.status()).toBe(400)
      const body = (await response.json()) as {
        code?: string
        errors?: { field?: string; code?: string }[]
      }
      expect(body.code).toBe('VALIDATION_FAILED')
      expect(
        (body.errors ?? []).map((error) => [error.field, error.code]),
      ).toContainEqual(['payload.prompt', 'TOO_LONG'])
      await expectMessage(task(page), message)
      await expect(task(page)).toBeFocused()
      await expect(task(page)).toHaveValue('a'.repeat(count))
      await expect(pane(page).getByRole('alert')).toHaveCount(0)
      if (phone) {
        // the message wraps inside its block and the page has no side scroll
        const [found] = await messageOf(task(page), message)
        expect(found.clipped).toBeLessThanOrEqual(0)
        expect(found.right).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
        await noSideScroll(page)
        await expectClear(page, task(page))
      }
    } else {
      // 20,000 letters are accepted
      expect(response.status()).toBe(200)
      await expect(pane(page).locator('footer p')).toHaveText(
        en.items.editor.note.saved,
      )
      await expect(task(page)).not.toHaveAttribute('aria-invalid', 'true')
      await expect(pane(page).getByText(message)).toHaveCount(0)
      await expect(pane(page).getByRole('alert')).toHaveCount(0)
      if (phone) await noSideScroll(page)
    }
  })
}

// ---- The layout of the limit fields (R1-S3) ----

// The runs of R1-S3. `side` is the layout the measured container widths give (two columns from
// 30rem of the container, 480 px): 336 at 360, 551 at 1280, 640 at 1440, 419.5 at 1600 and
// 579.5 at 1920, all with the tree shown on the wide runs. `width` is the cited width.
const layoutRuns = [
  {
    name: 'at 1280',
    lang: 'en',
    viewport: 1280,
    desktop: true,
    side: 'two',
    width: 551,
  },
  {
    name: 'at 360',
    lang: 'en',
    viewport: 360,
    desktop: false,
    side: 'stacked',
    width: 336,
  },
  {
    name: 'at 360 in ru',
    lang: 'ru',
    viewport: 360,
    desktop: false,
    side: 'stacked',
    width: 336,
  },
  {
    name: 'at 1280 in ru',
    lang: 'ru',
    viewport: 1280,
    desktop: true,
    side: 'two',
    width: 551,
  },
  {
    name: 'at 1440, the one-column editor',
    lang: 'en',
    viewport: 1440,
    desktop: true,
    side: 'two',
    width: 640,
  },
  {
    name: 'at 1600 in the two-column editor',
    lang: 'en',
    viewport: 1600,
    desktop: true,
    side: 'stacked',
    width: 419.5,
  },
  {
    name: 'at 1920 in the two-column editor',
    lang: 'en',
    viewport: 1920,
    desktop: true,
    side: 'two',
    width: 579.5,
  },
] as const

// The container of the two limit fields (the nearest ancestor of the minimum input that is an
// inline-size container), its grid and the two fields as the browser lays them out now.
function readFields(minimum: Locator, hints: string[]) {
  return minimum.evaluate((input, hintTexts) => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }
    let container = input.parentElement!
    while (getComputedStyle(container).containerType !== 'inline-size')
      container = container.parentElement!
    const grid = container.firstElementChild!
    const style = getComputedStyle(grid)
    return {
      container: rect(container),
      grid: rect(grid),
      display: style.display,
      direction: style.flexDirection,
      columns: style.gridTemplateColumns,
      columnGap: style.columnGap,
      rowGap: style.rowGap,
      fields: [...grid.children].map((field, at) => {
        const control = field.querySelector('input')!
        const label = control.labels![0]
        const described = (control.getAttribute('aria-describedby') ?? '')
          .split(' ')
          .map((id) => document.getElementById(id))
          .find((node) => (node?.textContent ?? '').trim() === hintTexts[at])
        // a word of the label wrapped over two lines is broken inside the word
        const words: boolean[] = []
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
            const range = document.createRange()
            range.setStart(node, word.index)
            range.setEnd(node, word.index + word[0].length)
            const tops = new Set(
              [...range.getClientRects()].map((each) => Math.round(each.top)),
            )
            words.push(tops.size > 1)
          }
        }
        return {
          field: rect(field),
          label: rect(label),
          labelText: (label.textContent ?? '').trim(),
          labelOverflow: label.scrollWidth - label.clientWidth,
          brokenWords: words.filter(Boolean).length,
          input: rect(control),
          hint: described ? rect(described) : null,
        }
      }),
    }
  }, hints)
}

// The box of the ring of a focused control, grown by the outline width and offset, and the
// boxes of `others` read right after the focus (which may scroll the page).
async function ringOf(
  control: Locator,
  others: Locator[],
): Promise<{ ring: Rect & { style: string }; others: Rect[] }> {
  const page = control.page()
  await page.keyboard.press('Shift')
  await control.focus()
  await expect(control).toBeFocused()
  await scrollSettled(page)
  const handles = await Promise.all(
    [control, ...others].map((each) => each.elementHandle()),
  )
  return page.evaluate((boxes: Element[]) => {
    const [el, ...rest] = boxes
    const style = getComputedStyle(el)
    const grow =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const r = el.getBoundingClientRect()
    return {
      ring: {
        x: r.x - grow,
        y: r.y - grow,
        width: r.width + 2 * grow,
        height: r.height + 2 * grow,
        style: style.outlineStyle,
      },
      others: rest.map((each) => {
        const box = each.getBoundingClientRect()
        return { x: box.x, y: box.y, width: box.width, height: box.height }
      }),
    }
  }, handles as never)
}

const touches = (a: Rect, b: Rect) =>
  a.x < right(b) && right(a) > b.x && a.y < bottom(b) && bottom(a) > b.y

for (const run of layoutRuns) {
  test(`[web-item-free-text/R1-S3] The limit fields stand in two columns or stacked ${run.name}, and the focus rings touch no neighbour`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    const lang: Lang = run.lang
    const text = copy(lang).items.freeText
    // given a Written answer item with both limits filled
    const lesson = await setup(page, playwright, baseURL, lang, run.viewport)
    const item = await post(page, lesson.itemsPath, {
      type: 'free-text',
      payload: {
        prompt: 'Describe your room.',
        minLength: 50,
        maxLength: 500,
      },
    })
    await lesson.open(`?item=${item.id}`)
    await expect(limit(page, 'max', lang)).toHaveValue('500')
    await settle(page)

    const space = {
      group: await px(page, '--space-group'),
      block: await px(page, '--space-block'),
      adjacent: await px(page, '--space-adjacent'),
    }
    const rem = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).fontSize),
    )
    const edge = 30 * rem
    const hints = [limitHint('min', lang), limitHint('max', lang)]
    const read = () => readFields(limit(page, 'min', lang), hints)

    const fields = await read()
    const width = fields.container.width
    test.info().annotations.push({
      type: 'fields width',
      description: `${run.name}: ${width} CSS px, ${run.side}`,
    })
    // the container is as wide as the form column cited, and the grid as the container
    near(width, run.width)
    near(fields.grid.width, width)
    expect(fields.fields).toHaveLength(2)
    expect(fields.fields.map((each) => each.labelText)).toEqual([
      text.minLabel,
      text.maxLabel,
    ])

    if (run.side === 'two') {
      expect(width, 'the container is at least 30rem').toBeGreaterThanOrEqual(
        edge,
      )
      expect(fields.display).toBe('grid')
      const tracks = fields.columns.split(' ').map(parseFloat)
      expect(tracks).toHaveLength(2)
      expect(fields.columnGap).toBe(`${space.group}px`)
      const column = (width - space.group) / 2
      for (const [index, track] of tracks.entries()) {
        near(track, column)
        near(fields.fields[index].field.width, column)
        near(
          fields.fields[index].field.x,
          fields.container.x + index * (column + space.group),
        )
      }
      // the label row, the input row and the row of the hint line up, whatever a label's lines
      const [first, second] = fields.fields
      near(second.input.y, first.input.y)
      near(second.input.height, first.input.height)
    } else {
      expect(width, 'the container is under 30rem').toBeLessThan(edge)
      expect(fields.display).toBe('flex')
      expect(fields.direction).toBe('column')
      expect(fields.rowGap).toBe(`${space.block}px`)
      for (const [index, each] of fields.fields.entries()) {
        near(each.field.width, width)
        near(each.field.x, fields.container.x)
        near(each.input.x, fields.container.x)
        near(each.input.width, width)
        if (index > 0) {
          near(
            each.field.y - bottom(fields.fields[index - 1].field),
            space.block,
          )
        }
      }
    }
    // in both layouts each label stands `--space-adjacent` over its input and the hint
    // `--space-adjacent` under it, and no word of a label is broken or cut
    for (const each of fields.fields) {
      near(each.input.y - bottom(each.label), space.adjacent)
      expect(each.hint).not.toBeNull()
      near(each.hint!.y - bottom(each.input), space.adjacent)
      expect(each.brokenWords, `no word of "${each.labelText}" is broken`).toBe(
        0,
      )
      expect(each.labelOverflow).toBeLessThanOrEqual(0)
      expect(each.label.x).toBeGreaterThanOrEqual(each.field.x - 1)
      expect(right(each.label)).toBeLessThanOrEqual(right(each.field) + 1)
      expect(each.input.x).toBeGreaterThanOrEqual(each.field.x - 1)
      expect(right(each.input)).toBeLessThanOrEqual(right(each.field) + 1)
    }
    // the Task text area is as wide as the form column and `--space-block` over the fields
    const area = await rectOf(task(page, lang))
    near(area.width, width)
    near(area.x, fields.container.x)
    near(fields.container.y - bottom(area), space.block)
    await noSideScroll(page)

    // each control focused in turn has a complete ring that touches no neighbour
    const controls = [
      task(page, lang),
      limit(page, 'min', lang),
      limit(page, 'max', lang),
    ]
    const viewport = page.viewportSize()!
    for (const [index, control] of controls.entries()) {
      const { ring, others } = await ringOf(
        control,
        controls.filter((_, at) => at !== index),
      )
      expect(ring.style).not.toBe('none')
      expect(ring.x).toBeGreaterThanOrEqual(0)
      expect(right(ring)).toBeLessThanOrEqual(viewport.width)
      for (const [at, other] of others.entries())
        expect(
          touches(ring, other),
          `ring ${JSON.stringify(ring)} of control ${index} touches ${JSON.stringify(other)} (other ${at})`,
        ).toBe(false)
    }
    await noSideScroll(page)

    // a message under a hint stands `--space-adjacent` under it and keeps the input tops equal
    if (lang === 'en') {
      await limit(page, 'min', lang).fill('0')
      await saveButton(page, lang).click()
      await expectMessage(limit(page, 'min', lang), limitMessage())
      await settle(page)
      const after = await read()
      const [found] = await messageOf(limit(page, 'min', lang), limitMessage())
      near(found.top - bottom(after.fields[0].hint!), space.adjacent)
      expect(found.clipped).toBeLessThanOrEqual(0)
      if (run.side === 'two')
        near(after.fields[1].input.y, after.fields[0].input.y)
      await noSideScroll(page)
    }
  })
}

// ---- The View in the preview box (R3-S3, R3-S4, R3-S6, R3-S8) ----

const viewArea = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.freeText.view.answerLabel,
    exact: true,
  })

// The counter line under the View's text area: the one description of the text area, the muted
// limits line or the error line.
const counterOf = (area: Locator) =>
  area.locator('xpath=following-sibling::*[1]')
const promptOf = (area: Locator) =>
  area.locator('xpath=../..').locator(':scope > *').first()

const lengthOf = (area: Locator) =>
  area.evaluate((el) => (el as HTMLTextAreaElement).value.length)

const grouped = (n: number, lang: Lang = 'en') =>
  n.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')

// The counter text of the maximum form "n of M" or the error form.
const ofText = (n: number, max: number, lang: Lang = 'en') =>
  fill(copy(lang).items.freeText.counter.max, {
    n: grouped(n, lang),
    max: grouped(max, lang),
  })
const bothText = (n: number, max: number, min: number) =>
  fill(en.items.freeText.counter.both, {
    n: grouped(n),
    max: grouped(max),
    min: grouped(min),
  })
const overText = (n: number, max: number, lang: Lang = 'en') =>
  fill(copy(lang).items.freeText.counter.over, {
    n: grouped(n, lang),
    max: grouped(max, lang),
    over: grouped(n - max, lang),
  })

// A seeded Written answer item opened in the editor.
async function openItem(
  page: Page,
  lesson: Awaited<ReturnType<typeof setup>>,
  payload: Record<string, unknown>,
  lang: Lang = 'en',
) {
  const item = await post(page, lesson.itemsPath, {
    type: 'free-text',
    payload,
  })
  await lesson.open(`?item=${item.id}`)
  await expect(viewArea(page, lang)).toBeVisible()
  await settle(page)
  return item
}

// ---- R3-S3: the counter counts UTF-16 units ----

test('[web-item-free-text/R3-S3] The counter counts UTF-16 units like the backend: emoji, combining letters and a pasted line break', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop-chromium test')
  // given the View with a maximum of 500
  const lesson = await setup(page, playwright, baseURL)
  await openItem(page, lesson, {
    prompt: 'Describe your room.',
    maxLength: 500,
  })
  const area = viewArea(page)
  await expect(area).toHaveValue('')
  const sent = recordRequests(page)

  // when the teacher types in turn the emoji, the family emoji, "e" and U+0301, U+00E9, a line
  // break and two spaces
  const family = '\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}'
  const steps: [string, number, () => Promise<void>][] = [
    ['\u{1F600}', 2, () => page.keyboard.insertText('\u{1F600}')],
    [family, 11, () => page.keyboard.insertText(family)],
    ['é', 2, () => page.keyboard.insertText('é')],
    ['é', 1, () => page.keyboard.insertText('é')],
    ['\n', 1, () => page.keyboard.press('Enter')],
    ['  ', 2, () => page.keyboard.insertText('  ')],
  ]
  await area.focus()
  let typed = ''
  for (const [text, units, type] of steps) {
    const before = await lengthOf(area)
    await type()
    typed += text
    // then each moves the counter by exactly the number of UTF-16 units, as `value.length`
    // reads it, and the counter is updated on that input
    const after = await lengthOf(area)
    expect(after - before, JSON.stringify(text)).toBe(units)
    expect(text.length).toBe(units)
    await expect(area).toHaveValue(typed)
    await expect(counterOf(area)).toHaveText(ofText(after, 500))
  }
  // and nothing is trimmed: the trailing line break and spaces all count
  expect(await lengthOf(area)).toBe(19)
  await expect(counterOf(area)).toHaveText(ofText(19, 500))

  // when the field is cleared and "a", a carriage return, a line feed and "b" are pasted
  await area.fill('')
  await expect(counterOf(area)).toHaveText(ofText(0, 500))
  await area.focus()
  await page.keyboard.insertText('a\r\nb')

  // then the pasted text with its line break counts 3, as the textarea reads it
  expect(await area.evaluate((el) => (el as HTMLTextAreaElement).value)).toBe(
    'a\nb',
  )
  expect(await lengthOf(area)).toBe(3)
  await expect(counterOf(area)).toHaveText(ofText(3, 500))
  // no request was sent
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
})

// ---- R3-S4: the error look of the counter ----

// What the browser draws for the View's text area and its one counter line now.
function lookOf(area: Locator) {
  return area.evaluate((el) => {
    const style = getComputedStyle(el)
    const ids = (el.getAttribute('aria-describedby') ?? '').split(' ')
    const lines = ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null)
      .map((node) => ({
        text: (node.textContent ?? '').trim(),
        role: node.getAttribute('role'),
        icons: node.querySelectorAll('svg').length,
        color: getComputedStyle(node).color,
        tabular: getComputedStyle(node).fontVariantNumeric,
      }))
    return {
      invalid: el.getAttribute('aria-invalid'),
      maxlength: el.getAttribute('maxlength'),
      length: (el as HTMLTextAreaElement).value.length,
      borderWidth: style.borderTopWidth,
      borderColor: style.borderTopColor,
      // where the text starts, inside the border and the padding
      startX: parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
      startY: parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop),
      lines,
    }
  })
}

async function expectCounter(
  page: Page,
  area: Locator,
  text: string,
  over: boolean,
  muted?: { startX: number; startY: number },
) {
  const [danger, normal, strong, width, mutedText] = await Promise.all([
    resolved(page, 'color', 'var(--color-danger-text)'),
    resolved(page, 'color', 'var(--color-control-border)'),
    px(page, '--border-width-strong'),
    px(page, '--border-width'),
    resolved(page, 'color', 'var(--color-text-muted)'),
  ])
  await expect(counterOf(area)).toHaveText(text)
  // the border colour eases (`--duration-fast`): wait for its end
  await expect(area).toHaveCSS('border-top-color', over ? danger : normal)
  const look = await lookOf(area)
  // the counter is the one description of the text area, with no role and no live region
  expect(look.lines.map((line) => line.text)).toEqual([text])
  expect(look.lines[0].role).toBeNull()
  expect(look.maxlength).toBeNull()
  if (over) {
    expect(look.invalid).toBe('true')
    expect(look.lines[0].icons).toBe(1)
    expect(look.lines[0].color).toBe(danger)
    expect(look.borderWidth).toBe(`${strong}px`)
    expect(look.borderColor).toBe(danger)
    // the strong border takes its width out of the padding: the text does not move
    if (muted) {
      near(look.startX, muted.startX, 0.5)
      near(look.startY, muted.startY, 0.5)
    }
  } else {
    expect(look.invalid).toBeNull()
    expect(look.lines[0].icons).toBe(0)
    expect(look.lines[0].color).toBe(mutedText)
    expect(look.borderWidth).toBe(`${width}px`)
    expect(look.borderColor).toBe(normal)
  }
  return look
}

test('[web-item-free-text/R3-S4] The counter is muted up to the maximum and takes the error look over it, and nothing is cut', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop-chromium test')
  // given the View with a minimum of 5 and a maximum of 10
  const lesson = await setup(page, playwright, baseURL)
  await openItem(page, lesson, {
    prompt: 'Describe your room.',
    minLength: 5,
    maxLength: 10,
  })
  const area = viewArea(page)
  const sent = recordRequests(page)
  const letters = (n: number) => 'a'.repeat(n)
  const start = async () => {
    const { startX, startY } = await lookOf(area)
    return { startX, startY }
  }

  // when 3, 5 and 10 characters are typed
  // then the counter is the same muted line, the text area has its normal border and no mark
  let muted: { startX: number; startY: number } | undefined
  for (const n of [3, 5, 10]) {
    await area.fill(letters(n))
    await expectCounter(page, area, bothText(n, 10, 5), false)
    muted ??= await start()
  }

  // when the eleventh is typed and then text so that 20 stand in the field
  // then the line is the field error with the alert icon, the minimum dropped, and nothing is cut
  await area.fill(letters(11))
  await expectCounter(page, area, overText(11, 10), true, muted)
  await area.fill(letters(20))
  const over = await expectCounter(page, area, overText(20, 10), true, muted)
  expect(over.length).toBe(20)
  await expect(area).toHaveValue(letters(20))

  // when it is deleted down to 10
  await area.fill(letters(10))
  // then the muted counter returns and the mark is gone
  await expectCounter(page, area, bothText(10, 10, 5), false)
  expect(await area.getAttribute('aria-invalid')).toBeNull()

  // and no request was sent
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
})

test('[web-item-free-text/R3-S4] With no maximum the counter caps at 10,000, and a minimum above the maximum is ignored', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop-chromium test')
  // given the View with no limit
  const lesson = await setup(page, playwright, baseURL)
  await openItem(page, lesson, { prompt: 'Describe your room.' })
  const area = viewArea(page)
  const sent = recordRequests(page)
  const letters = (n: number) => 'a'.repeat(n)
  const none = (n: number) =>
    fill(en.items.freeText.counter.none_other, { count: grouped(n) })

  // when 10,000 characters are pasted and then one more
  await area.fill(letters(10_000))
  // then the counter shows no cap, muted, up to 10,000 with the count and the noun joined by
  // U+00A0, and over it the error look takes "10,001 of 10,000, 1 too many"
  const upTo = await expectCounter(page, area, none(10_000), false)
  expect(upTo.lines[0].text).toContain(' ')
  const muted = { startX: upTo.startX, startY: upTo.startY }
  await area.fill(letters(10_001))
  await expectCounter(page, area, overText(10_001, 10_000), true, muted)

  // when only a minimum of 5 is typed in the editor, the same
  await limit(page, 'min').fill('5')
  await area.fill(letters(10_000))
  await expectCounter(
    page,
    area,
    fill(en.items.freeText.counter.min_other, {
      count: grouped(10_000),
      min: '5',
    }),
    false,
  )
  await area.fill(letters(10_001))
  await expectCounter(page, area, overText(10_001, 10_000), true, muted)

  // when the editor holds a minimum of 500 and a maximum of 50 and 30 characters are typed,
  // then 100, then 50
  await limit(page, 'min').fill('500')
  await limit(page, 'max').fill('50')
  await area.fill(letters(30))
  // then the View ignores the minimum: "30 of 50" is muted, "100 of 50, 50 too many" is the
  // error line, and at 50 the muted line "50 of 50" is back
  await expectCounter(page, area, ofText(30, 50), false)
  await area.fill(letters(100))
  await expectCounter(page, area, overText(100, 50), true, muted)
  await area.fill(letters(50))
  await expectCounter(page, area, ofText(50, 50), false)

  // and no request was sent
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
})

// ---- R3-S6: the text area's width, rows, look, gaps and rings ----

// The runs of R3-S6: the width of the preview box's content measured in this change.
const viewRuns = [
  { name: 'at 1280', lang: 'en', viewport: 1280, desktop: true, width: 527 },
  { name: 'at 1440', lang: 'en', viewport: 1440, desktop: true, width: 616 },
  {
    name: 'at 1600 in the two-column editor',
    lang: 'en',
    viewport: 1600,
    desktop: true,
    width: 395.5,
  },
  {
    name: 'at 1920 in the two-column editor',
    lang: 'en',
    viewport: 1920,
    desktop: true,
    width: 555.5,
  },
  { name: 'at 360', lang: 'en', viewport: 360, desktop: false, width: 312 },
  {
    name: 'at 360 in ru',
    lang: 'ru',
    viewport: 360,
    desktop: false,
    width: 312,
  },
] as const

// Words of 400 and of 600 characters in all (the last has no trailing space).
const words = (n: number) => 'word '.repeat(Math.ceil(n / 5)).slice(0, n)

// The text area, the prompt above it and the counter line under it, as the browser draws them.
function readView(area: Locator) {
  return area.evaluate((el) => {
    const rect = (node: Element) => {
      const r = node.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }
    const style = getComputedStyle(el)
    const field = el.parentElement!
    const counter = el.nextElementSibling!
    const counterStyle = getComputedStyle(counter)
    return {
      area: rect(el),
      field: rect(field),
      view: rect(field.parentElement!),
      prompt: rect(field.parentElement!.firstElementChild!),
      counter: rect(counter),
      counterScroll: counter.scrollWidth - counter.clientWidth,
      rows: el.getAttribute('rows'),
      fontSize: style.fontSize,
      borderWidth: style.borderTopWidth,
      borderColor: style.borderTopColor,
      radius: style.borderTopLeftRadius,
      background: style.backgroundColor,
      counterFont: counterStyle.fontSize,
      counterLine: parseFloat(counterStyle.lineHeight),
      counterColor: counterStyle.color,
      counterTabular: counterStyle.fontVariantNumeric,
      counterIcons: counter.querySelectorAll('svg').length,
      counterText: (counter.textContent ?? '').trim(),
    }
  })
}

for (const run of viewRuns) {
  test(`[web-item-free-text/R3-S6] The text area is full width and six rows high, the counter sits under it and the rings never touch it ${run.name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    const lang: Lang = run.lang
    // given the View of R3-S1 with 400 characters typed, within the limit
    const lesson = await setup(page, playwright, baseURL, lang, run.viewport)
    await openItem(
      page,
      lesson,
      lang === 'ru'
        ? { prompt: 'Опишите свой день.', minLength: 50, maxLength: 500 }
        : {
            prompt: '## Write\n\nDescribe **your day**:\n\n- when\n- where',
            minLength: 50,
            maxLength: 500,
          },
      lang,
    )
    const area = viewArea(page, lang)
    await area.fill(words(400))
    await settle(page)
    const [space, small, base, border, radius, muted] = await Promise.all([
      px(page, '--space-group'),
      px(page, '--text-small'),
      px(page, '--text-base'),
      px(page, '--border-width'),
      px(page, '--radius'),
      resolved(page, 'color', 'var(--color-text-muted)'),
    ])
    const adjacent = await px(page, '--space-adjacent')
    const controlBorder = await resolved(
      page,
      'color',
      'var(--color-control-border)',
    )
    const surface = await resolved(page, 'color', 'var(--color-surface)')
    const countText = fill(copy(lang).items.freeText.counter.both, {
      n: '400',
      max: '500',
      min: '50',
    })

    // then the text area is as wide as the box's content, six rows, 16 px, with the look of a
    // field
    const view = await readView(area)
    test.info().annotations.push({
      type: 'view width',
      description: `${run.name}: ${view.area.width} CSS px`,
    })
    near(view.area.width, run.width)
    near(view.area.width, view.view.width)
    near(view.area.x, view.view.x)
    expect(view.rows).toBe('6')
    expect(view.fontSize).toBe(`${base}px`)
    expect(base).toBe(16)
    expect(view.borderWidth).toBe(`${border}px`)
    expect(view.borderColor).toBe(controlBorder)
    expect(view.radius).toBe(`${radius}px`)
    expect(view.background).toBe(surface)
    // and under a pointer its border is the muted text colour (a device with a hover)
    if (run.desktop) {
      await area.hover()
      await expect(area).toHaveCSS('border-top-color', muted)
      await page.mouse.move(0, 0)
      await expect(area).toHaveCSS('border-top-color', controlBorder)
    }

    // and the prompt and the text area are `--space-group` apart, the counter is
    // `--space-adjacent` under the text area with its start edge level with it, small, muted and
    // in tabular figures, and it is not cut
    expect(view.counterText).toBe(countText)
    near(view.area.y - bottom(view.prompt), space)
    near(view.counter.y - bottom(view.area), adjacent)
    near(view.counter.x, view.area.x)
    expect(view.counterFont).toBe(`${small}px`)
    expect(view.counterColor).toBe(muted)
    expect(view.counterTabular).toContain('tabular-nums')
    expect(view.counterScroll).toBeLessThanOrEqual(0)
    expect(right(view.counter)).toBeLessThanOrEqual(right(view.area) + 1)

    // and the keyboard focus ring is complete, touches neither the prompt nor the counter and
    // ends at the counter's box
    const controls = [promptOf(area), counterOf(area)]
    const ringed = async () => {
      const { ring, others } = await ringOf(area, controls)
      expect(ring.style).not.toBe('none')
      expect(ring.x).toBeGreaterThanOrEqual(0)
      expect(right(ring)).toBeLessThanOrEqual(page.viewportSize()!.width)
      const [prompt, counter] = others
      expect(touches(ring, prompt), 'the ring touches the prompt').toBe(false)
      expect(touches(ring, counter), 'the ring covers the counter').toBe(false)
      expect(bottom(ring)).toBeLessThanOrEqual(counter.y + 0.5)
      near(bottom(ring), counter.y, adjacent)
    }
    await ringed()

    // when 200 more characters are typed, 600 in all, over the maximum of 500
    await area.fill(words(600))
    await settle(page)
    const over = await readView(area)
    const danger = await resolved(page, 'color', 'var(--color-danger-text)')

    // then the counter line is the error line with the alert icon and the danger text, in one
    // line, `--space-adjacent` under the text area, and the ring still ends at its box
    expect(over.counterText).toBe(overText(600, 500, lang))
    expect(over.counterIcons).toBe(1)
    expect(over.counterColor).toBe(danger)
    near(over.counter.y - bottom(over.area), adjacent)
    near(over.counter.x, over.area.x)
    expect(over.counter.height).toBeLessThanOrEqual(over.counterLine + 1)
    expect(over.counterScroll).toBeLessThanOrEqual(0)
    near(over.area.width, view.area.width)
    await ringed()
    if (!run.desktop) await noSideScroll(page)
  })
}

test('[web-item-free-text/R3-S6] A 20,000-character prompt scrolls the page and not the box, and a text area focused by Tab is not under the footer or the tab bar', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(!phone, 'a phone run')
  // given a prompt of 20,000 characters at 360 CSS px
  const lesson = await setup(page, playwright, baseURL)
  await openItem(page, lesson, {
    prompt: words(20_000),
    minLength: 50,
    maxLength: 500,
  })
  const area = viewArea(page)
  const box = previewOf(page)
  await settle(page)

  // when the last control of the editor is focused and Tab is pressed
  await saveButton(page).focus()
  await expect(saveButton(page)).toBeFocused()
  // past the settings (web-content-items R25)
  for (const stop of settingsStops(pane(page), { autoChecked: false })) {
    await page.keyboard.press(tabKey(browserName))
    await expect(stop).toBeFocused()
  }
  await page.keyboard.press(tabKey(browserName))

  // then the text area is focused and not hidden by the sticky footer or the tab bar
  await expect(area).toBeFocused()
  await expectClear(page, area)
  // and the page scrolls, not the box, and has no horizontal scroll
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  const scroll = await box.evaluate((el) => ({
    overflowY: getComputedStyle(el).overflowY,
    overflowX: getComputedStyle(el).overflowX,
    over: el.scrollHeight - el.clientHeight,
  }))
  expect(['visible', 'clip']).toContain(scroll.overflowY)
  expect(scroll.over).toBeLessThanOrEqual(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    ),
  ).toBeGreaterThan(1000)
  await noSideScroll(page)
})

// ---- R3-S8: the native keys ----

for (const run of [
  { name: 'at 1280', lang: 'en', viewport: 1280, desktop: true },
  { name: 'at 1280 in ru', lang: 'ru', viewport: 1280, desktop: true },
  { name: 'at 360', lang: 'en', viewport: 360, desktop: false },
  { name: 'at 360 in ru', lang: 'ru', viewport: 360, desktop: false },
] as const) {
  test(`[web-item-free-text/R3-S8] The text area is a native one: Tab, Enter, paste and Escape behave as the browser's ${run.name}`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    const lang: Lang = run.lang
    // given the View in the editor
    const lesson = await setup(page, playwright, baseURL, lang, run.viewport)
    await openItem(
      page,
      lesson,
      {
        prompt: lang === 'ru' ? 'Опишите свой день.' : 'Describe your day.',
        minLength: 50,
        maxLength: 500,
      },
      lang,
    )
    const area = viewArea(page, lang)
    const box = previewOf(page, lang)
    const url = page.url()
    const sent = recordRequests(page)
    const tab = tabKey(browserName)

    // when the teacher tabs from the editor's last control to the View
    await saveButton(page, lang).focus()
    // past the settings (web-content-items R25)
    for (const stop of settingsStops(pane(page, lang), {
      autoChecked: false,
      lang,
    })) {
      await page.keyboard.press(tab)
      await expect(stop).toBeFocused()
    }
    await page.keyboard.press(tab)

    // then the View's single stop is the text area
    await expect(area).toBeFocused()
    expect(
      await box.evaluate(
        (el) =>
          el.querySelectorAll(
            'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
          ).length,
      ),
    ).toBe(1)

    // when `42`, Enter, `x` and pasted text are entered
    await page.keyboard.type('42')
    await page.keyboard.press('Enter')
    await page.keyboard.type('x')
    await page.keyboard.insertText(' pasted\ttext')
    // then Enter inserted a line break and the paste landed as pasted
    await expect(area).toHaveValue('42\nx pasted\ttext')
    // and the text area is in no form
    expect(await area.evaluate((el) => (el as HTMLTextAreaElement).form)).toBe(
      null,
    )

    // when Escape is pressed
    await page.keyboard.press('Escape')
    // then it does nothing of the page's: no dialog, no request, the address and the text stay
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(area).toBeFocused()
    await expect(area).toHaveValue('42\nx pasted\ttext')
    expect(page.url()).toBe(url)

    // when Tab is pressed
    await page.keyboard.press(tab)
    // then it goes on, out of the View
    await expect(area).not.toBeFocused()
    await settle(page)
    expect(sent.map((request) => request.url())).toEqual([])

    // and the browser's own sentence capitalisation and spell check apply, with no input mode
    for (const attribute of [
      'autocapitalize',
      'autocorrect',
      'spellcheck',
      'inputmode',
      'enterkeyhint',
    ])
      expect(await area.getAttribute(attribute), attribute).toBeNull()
  })
}

// ---- The row of the outline and the picker (R4-S4) ----

const rowRuns = [
  {
    lang: 'en' as const,
    short: 'Text',
    prompt:
      'Describe your room in as many sentences as you can, and tell the class what you like most about it',
    theory: 'Hello, my name is Anna.',
    heading: 'Written answer',
  },
  {
    lang: 'ru' as const,
    short: 'Текст',
    prompt:
      'Опишите свою комнату как можно подробнее и расскажите классу, что вам в ней нравится больше всего',
    theory: 'Привет, меня зовут Анна.',
    heading: 'Письменный ответ',
  },
]

// The corrupt item of the scenario (`{"prompt": 5}`) cannot be stored: the backend refuses a
// payload whose prompt is no string. Its row (the short name alone) is the unit test of
// `outlineText` (R4-S3) and, as a row of the page, the Vitest test `Preview.test.tsx` (R4-S4).
for (const run of rowRuns) {
  test(`[web-item-free-text/R4-S4] The row shows the icon, the short name and the wrapped prompt, the picker the new entry (${run.lang}${phone ? ' at 360' : ' at 1280'})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const text = copy(run.lang).items
    // given a part with a theory item and a free-text item with a long first line
    const lesson = await setup(page, playwright, baseURL, run.lang)
    await post(page, lesson.itemsPath, {
      type: 'theory',
      payload: { text: run.theory },
    })
    const item = await post(page, lesson.itemsPath, {
      type: 'free-text',
      payload: { prompt: `${run.prompt}\n\nSecond line.` },
    })

    // when the teacher opens the lesson page and the picker
    await lesson.open()
    await page.getByRole('button', { name: text.add }).first().click()
    const picker = page.getByRole('list', { name: text.picker.label })
    const groups = await picker.locator(':scope > *').allTextContents()
    const at = (heading: string) =>
      groups.findIndex((group) => group.startsWith(heading))

    // then the picker shows the group "Questions" with "Multiple choice", "Number answer" and
    // then "Written answer" (strong, with its muted line), before "Order and match"
    expect(at(text.groups.questions)).toBeGreaterThanOrEqual(0)
    expect(at(text.groups.orderMatch)).toBeGreaterThan(
      at(text.groups.questions),
    )
    const group = picker
      .locator(':scope > *')
      .filter({ hasText: text.groups.questions })
    await expect(group).toHaveCount(1)
    const entries = group.getByRole('button')
    await expect(entries).toHaveCount(4)
    await expect(entries.nth(0)).toContainText(text.types.test.full)
    await expect(entries.nth(1)).toContainText(text.types.trueFalse.full)
    await expect(entries.nth(2)).toContainText(text.types.numeric.full)
    await expect(entries.nth(3)).toContainText(text.types.freeText.full)
    await expect(entries.nth(3)).toContainText(text.types.freeText.description)
    await expect(
      entries.nth(3).getByText(text.types.freeText.full, { exact: true }),
    ).toHaveCSS('font-weight', '600')
    await expect(
      entries
        .nth(3)
        .getByText(text.types.freeText.description, { exact: true }),
    ).toHaveCSS(
      'color',
      await resolved(page, 'color', 'var(--color-text-muted)'),
    )

    // when the page is shown again and the row is read
    await lesson.open()
    const list = page.getByRole('list', {
      name: text.listLabel.replace('{{title}}', 'Vocabulary'),
    })
    const row = list.getByRole('button', {
      name: `${run.short}, ${run.prompt}`,
      exact: true,
    })
    await expect(row).toBeVisible()

    // then the row has the icon, the short name which fits its column without a break, and the
    // whole first line wrapped on as many lines as it needs and never clamped
    const measured = await row.evaluate((el) => {
      const [icon, type, textBox] = [...el.children] as HTMLElement[]
      const line = parseFloat(getComputedStyle(textBox).lineHeight)
      const range = document.createRange()
      range.selectNodeContents(type)
      const probe = document.createElement('span')
      probe.style.width = 'var(--type-label-width)'
      el.append(probe)
      const column = probe.getBoundingClientRect().width
      probe.remove()
      return {
        icon: icon.querySelector('svg') !== null,
        short: type.textContent,
        lines: new Set(
          [...range.getClientRects()].map((r) => Math.round(r.top)),
        ).size,
        typeFits: type.scrollWidth <= type.getBoundingClientRect().width + 0.5,
        typeWidth: type.getBoundingClientRect().width,
        column,
        text: textBox.textContent,
        textLines: textBox.getBoundingClientRect().height / line,
        clamp: getComputedStyle(textBox).webkitLineClamp,
        clipped: textBox.scrollHeight - textBox.clientHeight,
        rowClipped: el.scrollWidth - el.clientWidth,
      }
    })
    expect(measured.icon).toBe(true)
    expect(measured.short).toBe(run.short)
    expect(measured.lines).toBe(1)
    expect(measured.typeFits).toBe(true)
    expect(measured.typeWidth).toBeCloseTo(measured.column, 0)
    expect(measured.text).toBe(run.prompt)
    expect(measured.textLines).toBeGreaterThan(phone ? 2.5 : 0.5)
    expect(['none', '']).toContain(measured.clamp)
    expect(measured.clipped).toBeLessThanOrEqual(0)
    expect(measured.rowClipped).toBeLessThanOrEqual(0)

    // and the page has no side scroll, the chosen row is marked as the others are, and the
    // editor heading is the full name
    await noSideScroll(page)
    await row.click()
    await expect(page).toHaveURL(new RegExp(`\\?item=${item.id}$`))
    if (!phone) {
      await expect(row).toHaveAttribute('aria-current', 'true')
      await expect(list.getByRole('button').first()).not.toHaveAttribute(
        'aria-current',
        /.*/,
      )
    }
    await expect(
      pane(page, run.lang).getByRole('heading', {
        level: 2,
        name: run.heading,
      }),
    ).toBeVisible()
    await noSideScroll(page)
  })
}

// ---- The lesson preview page (R4-S5) ----

test('[web-item-free-text/R4-S5] The lesson preview page shows the prompt and the text area and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a free-text item with a title and the limits 20 and 100 and a theory
  // item
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Say hello.' },
  })
  await post(page, lesson.itemsPath, {
    type: 'free-text',
    title: 'Quick check',
    payload: {
      prompt: '## Write\n\nDescribe your room.',
      minLength: 20,
      maxLength: 100,
    },
  })

  // when the page is shown and the teacher types a text and changes it
  await page.goto(`${lesson.url}/preview`)
  const area = page.getByRole('textbox', {
    name: en.items.freeText.view.answerLabel,
    exact: true,
  })
  await expect(area).toHaveCount(1)
  await expect(area).toBeVisible()
  await settle(page)
  const sent = recordRequests(page)

  // then the item shows its title, the prompt as Markdown with its heading below the title's
  // level, the text area as wide as the reading column and the counter
  const title = page.getByRole('heading', { name: 'Quick check' })
  await expect(title).toBeVisible()
  const write = page.getByRole('heading', { name: 'Write', exact: true })
  await expect(write).toBeVisible()
  const levels = await Promise.all(
    [title, write].map((heading) =>
      heading.evaluate((el) => Number(el.tagName.slice(1))),
    ),
  )
  expect(levels[1]).toBeGreaterThan(levels[0])
  const reading = parseFloat(
    await resolved(page, 'width', 'var(--reading-width)'),
  )
  const view = await readView(area)
  expect(view.area.width).toBeLessThanOrEqual(reading + 1)
  near(view.area.width, view.view.width)
  expect(view.area.x).toBeGreaterThanOrEqual(0)
  expect(right(view.area)).toBeLessThanOrEqual(page.viewportSize()!.width)
  if (!phone) near(view.area.width, reading)
  else expect(view.area.width).toBeGreaterThan(page.viewportSize()!.width - 64)
  expect(view.counterText).toBe(
    fill(en.items.freeText.counter.both, { n: '0', max: '100', min: '20' }),
  )
  await noSideScroll(page)
  await area.fill('Hello')
  await expect(counterOf(area)).toHaveText(bothText(5, 100, 20))
  await area.fill('Hello there, my room is big and bright.')
  await expect(counterOf(area)).toHaveText(bothText(39, 100, 20))
  await expect(area).toHaveValue('Hello there, my room is big and bright.')

  // and no request is sent for the typed text, nothing is announced except the status of
  // R3-S5, there is no form and no button, and the View holds no `data-*` attribute
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  const main = page.locator('main')
  await expect(main.locator('form')).toHaveCount(0)
  // (at 360 the page has its own back button, so the item's own View is looked at)
  await expect(area.locator('xpath=../..').locator('button, form')).toHaveCount(
    0,
  )
  await expect(main.locator('[aria-live], [role="alert"]')).toHaveCount(0)
  const statuses = await main
    .locator('[role="status"]')
    .evaluateAll((nodes) =>
      nodes.map((node) => (node.textContent ?? '').replace(/\u00a0/g, '')),
    )
  for (const status of statuses)
    expect([
      '',
      en.lessonPreview.notice,
      en.items.freeText.status.ok,
      en.items.freeText.status.short,
      en.items.freeText.status.over,
    ]).toContain(status)
  // the text crossed the minimum, which the View announced once
  expect(statuses).toContain(en.items.freeText.status.ok)
  const dom = await area.locator('xpath=../..').evaluate((root) => ({
    data: [root, ...root.querySelectorAll('*')].some((el) =>
      el.getAttributeNames().some((name) => name.startsWith('data-')),
    ),
  }))
  expect(dom.data).toBe(false)
})

// ---- The student's lesson page (R4-S6) ----

test('[web-item-free-text/R4-S6] A student sees the live prompt, a text area as wide as the item column and the counter, in a form with one Send button per item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a theory item and two free-text items, one with limits and one with none
  const seed = await seedStudent(page, playwright, baseURL, [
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
            {
              type: 'free-text',
              title: 'Your day',
              payload: {
                prompt: 'Describe **your day**.',
                minLength: 50,
                maxLength: 500,
              },
            },
            {
              type: 'free-text',
              payload: { prompt: 'Describe your room.' },
            },
          ],
        },
      ],
    },
  ])
  await page.setViewportSize({ width: phone ? 360 : 1280, height: 800 })
  const sent = recordRequests(page)

  // when the page is shown and the student types a text
  await page.goto(lessonUrl(seed))
  const areas = page.getByRole('textbox', {
    name: en.items.freeText.view.answerLabel,
    exact: true,
  })
  await expect(areas).toHaveCount(2)
  await settle(page)
  const ownRequests = () =>
    sent.filter((request) => !isFrameRead(request.url()))
  const loaded = ownRequests().length
  await areas.first().fill('My day was long.')
  await areas.nth(1).fill('Big.')
  await expect(areas.first()).toHaveValue('My day was long.')
  await expect(areas.nth(1)).toHaveValue('Big.')

  // then each free-text item shows its prompt as Markdown, a text area as wide as the item
  // column (336 at 360 and 640 at 1280) and the counter, in the order received
  const column = phone ? 336 : 640
  const first = await readView(areas.first())
  const second = await readView(areas.nth(1))
  near(first.area.width, column)
  near(second.area.width, column)
  near(first.area.width, first.view.width)
  expect(first.counterText).toBe(bothText(16, 500, 50))
  expect(second.counterText).toBe(
    fill(en.items.freeText.counter.none_other, { count: '4' }),
  )
  await expect(
    page.getByText('your day', { exact: true }).locator('xpath=self::strong'),
  ).toBeVisible()
  const order = await page.evaluate(() => {
    const at = (needle: string) =>
      [...document.querySelectorAll('main *')].findIndex(
        (el) => el.children.length === 0 && el.textContent?.includes(needle),
      )
    const areas = [...document.querySelectorAll('main textarea')]
    const all = [...document.querySelectorAll('main *')]
    return {
      theory: at('hello'),
      first: all.indexOf(areas[0]),
      second: all.indexOf(areas[1]),
      roomPrompt: at('Describe your room.'),
    }
  })
  expect(order.theory).toBeGreaterThan(-1)
  expect(order.theory).toBeLessThan(order.first)
  expect(order.first).toBeLessThan(order.roomPrompt)
  expect(order.roomPrompt).toBeLessThan(order.second)

  // and each of the two items is a form with one "Send" button (R5), no unsupported line, and
  // no request was sent
  await expect(page.locator('form')).toHaveCount(2)
  await expect(
    page.getByRole('button', { name: en.studentLesson.send }),
  ).toHaveCount(2)
  await expect(page.getByText(en.studentLesson.unsupported)).toHaveCount(0)
  await settle(page)
  expect(ownRequests().length).toBe(loaded)
  await noSideScroll(page)
})
