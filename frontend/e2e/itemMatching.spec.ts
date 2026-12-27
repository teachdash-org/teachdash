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
import {
  expectListsPlaced,
  expectWholeBesideNumber,
  longMatches,
} from './longMatch'
import { lessonUrl, seedStudent } from './studentSetup'

// The Matching item type (web-item-matching R1 and R2) against the real backend: the draft
// flow, the layout of the rows, the limits the client does not check, the sticky footer. A run
// is 1280 CSS px wide on desktop-chromium and 360 on the two phone projects; a test that is
// for one kind says so in its first line. No key is pressed except Enter in a text input
// (R2-S1), whose default action is the same on every platform; the keyboard runs of the View
// (R3-S7, R3-S8) are the exception and say what they press.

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
const side = (
  page: Page,
  number: number,
  which: 'left' | 'right',
  lang: Lang = 'en',
) =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.matching[`${which}Name`].replace(
      '{{number}}',
      String(number),
    ),
    exact: true,
  })
const removeButtons = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: new RegExp(`^${copy(lang).items.matching.remove}`),
  })
const addButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.matching.add,
    exact: true,
  })
// The ordered list of the rows.
const rowsOf = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).locator('ol > li')

// "Add item", then the entry "Matching" (or «Соответствие»).
async function pickMatching(page: Page, lang: Lang = 'en') {
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      name: new RegExp(copy(lang).items.types.matching.full),
    })
    .click()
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

// How far the box of `locator` reaches under the footer of the pane and, at 360, the tab bar,
// in CSS px (0 or less: clear of both), and whether it is inside the window.
async function coverage(page: Page, locator: Locator) {
  const footer = pane(page).locator('footer')
  const covers = [(await footer.boundingBox())!]
  if (phone) {
    covers.push(
      (await page
        .getByRole('navigation', { name: en.rail.label })
        .boundingBox())!,
    )
  }
  const box = (await locator.boundingBox())!
  const viewport = page.viewportSize()!
  return {
    overlaps: covers.map(
      (cover) =>
        Math.min(box.y + box.height, cover.y + cover.height) -
        Math.max(box.y, cover.y),
    ),
    inWindow: box.y >= 0 && box.y + box.height <= viewport.height,
  }
}

// A CSS value of a token as the browser computes it (a colour or a length).
function resolved(page: Page, property: string, value: string) {
  return page.evaluate(
    ([name, token]) => {
      const probe = document.createElement('div')
      probe.style.setProperty(name, token)
      document.body.append(probe)
      const result = getComputedStyle(probe).getPropertyValue(name)
      probe.remove()
      return result
    },
    [property, value],
  )
}

// The messages under one input: the elements its `aria-describedby` names that hold text, each
// with the alert icon and with no role.
async function expectMessage(input: Locator, message: string) {
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  const found = await input.evaluate((el, expected) => {
    const ids = (el.getAttribute('aria-describedby') ?? '').split(' ')
    return ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null)
      .filter((node) => (node.textContent ?? '').trim() === expected)
      .map((node) => ({
        role: node.getAttribute('role'),
        icons: node.querySelectorAll('svg').length,
        wrap: getComputedStyle(node).overflowWrap,
      }))
  }, message)
  expect(found, message).toHaveLength(1)
  expect(found[0].role).toBeNull()
  expect(found[0].icons).toBe(1)
}

async function fillPairs(page: Page, pairs: string[][], lang: Lang = 'en') {
  for (const [index, [left, right]] of pairs.entries()) {
    await side(page, index + 1, 'left', lang).fill(left)
    await side(page, index + 1, 'right', lang).fill(right)
  }
}

test('[web-item-matching/R1-S10] A pick of "Matching" opens the draft and the first Save creates the item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)

  // when the teacher activates "Matching"
  await pickMatching(page)

  // then no request was sent, the editor shows two empty rows, the counter, both "Remove pair"
  // buttons disabled and the muted preview line in place of the box
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(side(page, 1, 'left')).toHaveValue('')
  await expect(side(page, 2, 'right')).toHaveValue('')
  await expect(pane(page).getByText('Pairs: 2 of 25')).toBeVisible()
  await expect(removeButtons(page)).toHaveCount(2)
  for (const remove of await removeButtons(page).all())
    await expect(remove).toBeDisabled()
  await expect(pane(page).getByText(en.items.draft.preview)).toBeVisible()
  await expect(pane(page).getByText(en.items.draft.notSaved)).toBeVisible()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  if (phone) {
    // at 360 no draft row is shown, the outline is not
    await expect(
      page.getByRole('list', { name: en.parts.listLabel }),
    ).toHaveCount(0)
    await expect(backButton(page)).toBeVisible()
  } else {
    // at 1280 the part holds one row with the note
    await expect(outline(page).getByRole('button')).toHaveCount(1)
    await expect(
      outline(page).getByRole('button', {
        name: 'Match, Not saved yet',
        exact: true,
      }),
    ).toBeVisible()
  }

  // when the pairs are typed (a trailing space in the left of pair 2) and "Save" is pressed once
  await fillPairs(page, [
    ['go', 'идти'],
    ['walk ', 'ходить'],
  ])
  expect(writes(sent)).toEqual([])
  const [response] = await Promise.all([
    postItem(page),
    saveButton(page).click(),
  ])

  // then exactly one POST was sent, with that body and no title key, the trailing space kept
  const posts = writes(sent)
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON()).toEqual({
    type: 'matching',
    payload: {
      pairs: [
        { left: 'go', right: 'идти' },
        { left: 'walk ', right: 'ходить' },
      ],
    },
  })
  expect(Object.keys(posts[0].postDataJSON())).not.toContain('title')

  // and the 201 gives the new id in the address, the note, the box with the two lists and the
  // focus on the heading
  expect(response.status()).toBe(201)
  const created = (await response.json()) as { id: string | number }
  await expect(page).toHaveURL(new RegExp(`\\?item=${created.id}$`))
  await expect(
    pane(page).getByText(en.items.editor.note.saved, { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByRole('heading', {
      level: 2,
      name: en.items.types.matching.full,
    }),
  ).toBeFocused()
  await expect(
    pane(page).getByRole('heading', { name: en.items.editor.preview.heading }),
  ).toBeVisible()
  for (const text of ['go', 'walk ', 'идти', 'ходить']) {
    await expect(
      pane(page).getByRole('button', { name: text.trim(), exact: true }),
    ).toBeVisible()
  }

  // and the part holds exactly one row with the new id (at 360 after the back button)
  if (phone) {
    await expect(backButton(page)).toBeVisible()
    await backButton(page).click()
  }
  await expect(outline(page).getByRole('button')).toHaveCount(1)
  await expect(
    outline(page).getByRole('button', {
      name: 'Match, go - идти',
      exact: true,
    }),
  ).toBeVisible()
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as { id: string | number }[]
  expect(listed.map((item) => item.id)).toEqual([created.id])
  expect(writes(sent)).toHaveLength(1)
})

test('[web-item-matching/R1-S11] Discarding an edited matching draft sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and edited with `go` in the left text of pair 1
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickMatching(page)
  const sent = recordRequests(page)
  await side(page, 1, 'left').fill('go')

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

const threePairs = [
  { left: 'apple', right: 'яблоко' },
  { left: 'dog', right: 'собака' },
  { left: 'house', right: 'дом' },
]

// The three runs of R1-S3 that one project can make: 1280 single column on desktop (wide),
// 360 in en and in ru on a phone (stacked), and 1600 on desktop (the narrow form column of the two-column editor).
const layoutRuns = [
  { name: 'wide at 1280', lang: 'en', width: 1280, wide: true, desktop: true },
  {
    name: 'stacked at 360',
    lang: 'en',
    width: 360,
    wide: false,
    desktop: false,
  },
  {
    name: 'stacked at 360 in ru',
    lang: 'ru',
    width: 360,
    wide: false,
    desktop: false,
  },
  {
    name: 'stacked in the form column of the two-column editor at 1600',
    lang: 'en',
    width: 1600,
    wide: false,
    desktop: true,
  },
] as const

for (const run of layoutRuns) {
  test(`[web-item-matching/R1-S3] The rows are ${run.name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    const lang: Lang = run.lang
    const text = copy(lang).items.matching
    // given a matching item with three pairs open in the editor
    const lesson = await setup(page, playwright, baseURL, lang, run.width)
    const item = await post(page, lesson.itemsPath, {
      type: 'matching',
      payload: { pairs: threePairs },
    })
    await lesson.open(`?item=${item.id}`)
    await expect(rowsOf(page, lang)).toHaveCount(3)
    await settle(page)

    const headings = [text.leftHeading, text.rightHeading].map((heading) =>
      pane(page, lang).getByText(heading, { exact: true }),
    )
    const rows = rowsOf(page, lang)
    const list = rows.first().locator('xpath=ancestor::ol/../..')
    const listWidth = (await list.boundingBox())!.width
    const threshold = 30 * 16

    // the accessible names stay (R1-S2)
    for (const number of [1, 2, 3]) {
      await expect(side(page, number, 'left', lang)).toHaveValue(
        threePairs[number - 1].left,
      )
      await expect(side(page, number, 'right', lang)).toHaveValue(
        threePairs[number - 1].right,
      )
    }

    // every control is at least a control high (touch), the icon button by its own size with a
    // mouse, and the buttons do not touch each other or the inputs
    const controlHeight = parseFloat(
      await resolved(page, 'height', 'var(--control-height)'),
    )
    const actionSize = parseFloat(
      await resolved(page, 'height', 'var(--row-action-size)'),
    )
    const coarse = await page.evaluate(
      () => window.matchMedia('(pointer: coarse)').matches,
    )

    if (run.wide) {
      // the list is as wide as the threshold, the heading row stands above the rows
      expect(listWidth).toBeGreaterThanOrEqual(threshold)
      for (const heading of headings) await expect(heading).toBeVisible()
      expect(
        await headings[0].evaluate((el) =>
          el.parentElement!.getAttribute('aria-hidden'),
        ),
      ).toBe('true')
      const grid = rows.first().locator('xpath=ancestor::ol/..')
      await expect(grid).toHaveCSS('display', 'grid')
      await expect(rows.first().locator('xpath=..')).toHaveCSS(
        'display',
        'grid',
      )
      const headBox = (await headings[0].boundingBox())!
      const firstBox = (await rows.first().boundingBox())!
      expect(headBox.y + headBox.height).toBeLessThanOrEqual(firstBox.y + 1)
      const columns = (
        await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns)
      ).split(' ')
      expect(columns).toHaveLength(3)
      // each row is one line of the two inputs in equal columns and the three actions
      let previousBottom = 0
      for (const number of [1, 2, 3]) {
        const left = (await side(page, number, 'left', lang).boundingBox())!
        const right = (await side(page, number, 'right', lang).boundingBox())!
        const row = rows.nth(number - 1)
        const [up, down, remove] = await Promise.all(
          [0, 1, 2].map(
            async (at) =>
              (await row.getByRole('button').nth(at).boundingBox())!,
          ),
        )
        expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(1)
        expect(left.width).toBeGreaterThanOrEqual(120)
        expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1)
        expect(right.x).toBeGreaterThan(left.x + left.width)
        expect(up.x).toBeGreaterThan(right.x + right.width)
        // the actions are aligned with the top of the inputs, on one line
        expect(Math.abs(up.y - left.y)).toBeLessThanOrEqual(4)
        expect(Math.abs(down.y - up.y)).toBeLessThanOrEqual(1)
        expect(up.x + up.width).toBeLessThan(down.x)
        expect(down.x + down.width).toBeLessThan(remove.x)
        expect(left.y).toBeGreaterThan(previousBottom)
        previousBottom = left.y + left.height
        expect(up.height).toBeGreaterThanOrEqual(controlHeight - 0.5)
        expect(down.height).toBeGreaterThanOrEqual(controlHeight - 0.5)
        expect(remove.height).toBeGreaterThanOrEqual(
          (coarse ? controlHeight : actionSize) - 0.5,
        )
        // the inputs show no label of their own
        const label = (await row.locator('label').first().boundingBox())!
        expect(label.width).toBeLessThanOrEqual(1)
        expect(label.height).toBeLessThanOrEqual(1)
      }
    } else {
      // narrower than the threshold although at 1600 the screen is wide
      expect(listWidth).toBeLessThan(threshold)
      for (const heading of headings) await expect(heading).toBeHidden()
      const grid = rows.first().locator('xpath=ancestor::ol/..')
      await expect(grid).not.toHaveCSS('display', 'grid')
      const dividerColour = await resolved(
        page,
        'border-top-color',
        'var(--color-divider)',
      )
      const group = await resolved(page, 'padding-top', 'var(--space-group)')
      let previousBottom = 0
      for (const number of [1, 2, 3]) {
        const row = rows.nth(number - 1)
        const rowBox = (await row.boundingBox())!
        const labels = row.locator('label')
        await expect(labels).toHaveCount(2)
        await expect(labels.nth(0)).toHaveText(
          text.leftName.replace('{{number}}', String(number)),
        )
        const left = (await side(page, number, 'left', lang).boundingBox())!
        const right = (await side(page, number, 'right', lang).boundingBox())!
        for (const [at, input] of [left, right].entries()) {
          const label = (await labels.nth(at).boundingBox())!
          expect(label.width).toBeGreaterThan(1)
          // the label is above its input
          expect(label.y + label.height).toBeLessThanOrEqual(input.y + 1)
          expect(label.y).toBeGreaterThanOrEqual(rowBox.y - 1)
        }
        expect(right.y).toBeGreaterThan(left.y + left.height)
        const [up, down, remove] = await Promise.all(
          [0, 1, 2].map(
            async (at) =>
              (await row.getByRole('button').nth(at).boundingBox())!,
          ),
        )
        // the three actions on one line under the inputs, from the left edge
        expect(up.y).toBeGreaterThan(right.y + right.height)
        expect(Math.abs(down.y - up.y)).toBeLessThanOrEqual(1)
        expect(
          Math.abs(remove.y + remove.height / 2 - (up.y + up.height / 2)),
        ).toBeLessThanOrEqual(2)
        expect(up.x).toBeLessThanOrEqual(left.x + 1)
        expect(up.x + up.width).toBeLessThan(down.x)
        expect(down.x + down.width).toBeLessThan(remove.x)
        expect(up.height).toBeGreaterThanOrEqual(controlHeight - 0.5)
        expect(down.height).toBeGreaterThanOrEqual(controlHeight - 0.5)
        expect(remove.height).toBeGreaterThanOrEqual(
          (coarse ? controlHeight : actionSize) - 0.5,
        )
        // the inputs and the buttons do not touch, the rows are separated by a divider rule
        expect(left.y).toBeGreaterThan(previousBottom)
        previousBottom = up.y + up.height
        if (number > 1) {
          await expect(row).toHaveCSS('border-top-color', dividerColour)
          await expect(row).toHaveCSS('border-top-width', '1px')
          await expect(row).toHaveCSS('padding-top', group)
        } else {
          await expect(row).toHaveCSS('border-top-width', '0px')
        }
      }
    }

    // the focus ring of each control is complete: it lies inside the window and inside every
    // ancestor that clips
    for (const control of [
      side(page, 2, 'left', lang),
      side(page, 2, 'right', lang),
      ...(await rows.nth(1).getByRole('button').all()),
    ]) {
      await control.focus()
      const ring = await control.evaluate((el) => {
        const style = getComputedStyle(el)
        const grow =
          parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
        const box = el.getBoundingClientRect()
        const outer = {
          left: box.left - grow,
          right: box.right + grow,
          top: box.top - grow,
          bottom: box.bottom + grow,
        }
        const clips: string[] = []
        for (let up = el.parentElement; up; up = up.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(up)
          if (overflowX === 'visible' && overflowY === 'visible') continue
          const edge = up.getBoundingClientRect()
          // a scroll container does not clip the ring, it scrolls
          if (overflowX === 'auto' || overflowY === 'auto') continue
          if (
            outer.left < edge.left - 0.5 ||
            outer.right > edge.right + 0.5 ||
            outer.top < edge.top - 0.5 ||
            outer.bottom > edge.bottom + 0.5
          ) {
            clips.push(up.tagName)
          }
        }
        return {
          style: style.outlineStyle,
          width: parseFloat(style.outlineWidth),
          inside:
            outer.left >= 0 &&
            outer.right <= document.documentElement.clientWidth,
          clips,
        }
      })
      expect(ring.style).not.toBe('none')
      expect(ring.width).toBeGreaterThan(0)
      expect(ring.inside).toBe(true)
      expect(ring.clips).toEqual([])
    }

    await noSideScroll(page)
  })
}

test('[web-item-matching/R1-S4] The counter is in tabular figures and a disabled Remove shows no tooltip', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved item with two pairs open: both Removes are disabled
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'matching',
    payload: { pairs: threePairs.slice(0, 2) },
  })
  await lesson.open(`?item=${item.id}`)
  await expect(rowsOf(page)).toHaveCount(2)
  await settle(page)

  // then the counter is in tabular figures
  await expect(pane(page).getByText('Pairs: 2 of 25')).toHaveCSS(
    'font-variant-numeric',
    'tabular-nums',
  )

  const tipOf = (remove: Locator) =>
    remove.locator('xpath=following-sibling::span[1]')

  // when the pointer rests on a disabled Remove (a mouse only: a phone has no hover)
  const coarse = await page.evaluate(
    () => !window.matchMedia('(hover: hover)').matches,
  )
  if (!coarse) {
    const disabled = removeButtons(page).first()
    await expect(disabled).toBeDisabled()
    await disabled.hover({ force: true })
    await page.waitForTimeout(900)
    // then no tooltip shows
    await expect(tipOf(disabled)).toBeHidden()
    await expect(tipOf(disabled)).not.toHaveAttribute('data-side', /.+/)

    // and an enabled Remove shows its tooltip in the same run
    await addButton(page).click()
    await expect(rowsOf(page)).toHaveCount(3)
    const enabled = removeButtons(page).first()
    await expect(enabled).toBeEnabled()
    await enabled.hover()
    await expect(tipOf(enabled)).toBeVisible()
  }
})

test('[web-item-matching/R1-S6] "Add pair" scrolls the new row into view clear of the sticky footer', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved item with two pairs open, the page scrolled to the end of the list
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'matching',
    payload: { pairs: threePairs.slice(0, 2) },
  })
  await lesson.open(`?item=${item.id}`)
  await expect(rowsOf(page)).toHaveCount(2)
  await addButton(page).scrollIntoViewIfNeeded()
  const sent = recordRequests(page)

  // when the teacher presses "Add pair"
  await addButton(page).click()

  // then a third row is appended last with two empty inputs, the counter reads 3 of 25, focus
  // is on the new row's left input
  await expect(rowsOf(page)).toHaveCount(3)
  await expect(side(page, 3, 'left')).toHaveValue('')
  await expect(side(page, 3, 'right')).toHaveValue('')
  await expect(rowsOf(page).nth(2)).toContainText('Pair 3, left item')
  await expect(pane(page).getByText('Pairs: 3 of 25')).toBeVisible()
  await expect(side(page, 3, 'left')).toBeFocused()

  // and the new row is in the window and its left input is clear of the sticky footer and the
  // tab bar
  await expect(side(page, 3, 'left')).toBeInViewport({ ratio: 1 })
  expect(await notHidden(side(page, 3, 'left'))).toBe(true)
  const { overlaps, inWindow } = await coverage(page, side(page, 3, 'left'))
  expect(inWindow).toBe(true)
  for (const overlap of overlaps) expect(overlap).toBeLessThanOrEqual(0)

  // and no request was sent
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  await noSideScroll(page)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-matching/R2-S1] The first Save of an untouched draft stops at the check, a message under each blank input (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open and untouched
    const lesson = await setup(page, playwright, baseURL, lang)
    await lesson.open()
    await pickMatching(page, lang)
    const sent = recordRequests(page)

    // when the teacher presses "Save"
    await saveButton(page, lang).click()

    // then no request is sent and each of the four inputs shows its message
    const text = copy(lang).items.matching.errors
    await expectMessage(side(page, 1, 'left', lang), text.left.REQUIRED)
    await expectMessage(side(page, 2, 'left', lang), text.left.REQUIRED)
    await expectMessage(side(page, 1, 'right', lang), text.right.REQUIRED)
    await expectMessage(side(page, 2, 'right', lang), text.right.REQUIRED)
    await settle(page)
    expect(sent.filter((request) => request.method() !== 'GET')).toEqual([])
    expect(sent.map((request) => request.url())).toEqual([])

    // and focus is on the left input of pair 1, no banner, "Save" is enabled with its label and
    // the note is as before
    await expect(side(page, 1, 'left', lang)).toBeFocused()
    await expect(pane(page, lang).getByRole('alert')).toHaveCount(0)
    await expect(saveButton(page, lang)).toBeEnabled()
    await expect(
      pane(page, lang).getByText(copy(lang).items.draft.notSaved, {
        exact: true,
      }),
    ).toBeVisible()
    await expect(rowsOf(page, lang)).toHaveCount(2)

    // and Enter in an input submits the form: the same check runs, with the typed text it
    // leaves that input unmarked, and still no request is sent
    await side(page, 1, 'left', lang).fill('a')
    await side(page, 1, 'left', lang).press('Enter')
    await expect(side(page, 1, 'left', lang)).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expect(side(page, 2, 'right', lang)).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expectMessage(side(page, 1, 'right', lang), text.right.REQUIRED)
    await settle(page)
    expect(sent.map((request) => request.url())).toEqual([])
  })
}

// One limit the client does not check: the pairs, the backend's answer, the message.
const limitCases = [
  {
    name: 'a left of 101 letters',
    pairs: [
      ['a'.repeat(101), 'x'],
      ['b', 'y'],
    ],
    errors: [{ field: 'payload.pairs[0].left', code: 'TOO_LONG' }],
    marked: [[1, 'left']],
    side: 'left',
  },
  {
    name: 'two equal lefts of 101 letters',
    pairs: [
      ['a'.repeat(101), 'x'],
      ['a'.repeat(101), 'y'],
    ],
    errors: [
      { field: 'payload.pairs[0].left', code: 'TOO_LONG' },
      { field: 'payload.pairs[1].left', code: 'TOO_LONG' },
    ],
    marked: [
      [1, 'left'],
      [2, 'left'],
    ],
    side: 'left',
  },
  {
    name: 'a right of 501 Cyrillic letters',
    pairs: [
      ['a', 'я'.repeat(501)],
      ['b', 'y'],
    ],
    errors: [{ field: 'payload.pairs[0].right', code: 'TOO_LONG' }],
    marked: [[1, 'right']],
    side: 'right',
  },
] as const

for (const limit of limitCases) {
  test(`[web-item-matching/R2-S6] A limit the client does not check comes back from the real backend: ${limit.name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open with the pairs
    const lesson = await setup(page, playwright, baseURL)
    await lesson.open()
    await pickMatching(page)
    const sent = recordRequests(page)
    await fillPairs(
      page,
      limit.pairs.map((pair) => [...pair]),
    )
    // all the letters are in the input (101, or 501 for the right): it has no maxlength
    const long = limit.side === 'left' ? limit.pairs[0][0] : limit.pairs[0][1]
    await expect(side(page, 1, limit.side)).toHaveValue(long)
    await expect(side(page, 1, limit.side)).not.toHaveAttribute(
      'maxlength',
      /.*/,
    )

    // when the teacher presses "Save"
    const [response] = await Promise.all([
      postItem(page),
      saveButton(page).click(),
    ])

    // then the check found no error and one POST was sent, and the answer is the 400
    expect(writes(sent)).toHaveLength(1)
    expect(response.status()).toBe(400)
    const problem = (await response.json()) as {
      code: string
      errors: { field: string; code: string }[]
    }
    expect(problem.code).toBe('VALIDATION_FAILED')
    expect(problem.errors).toEqual(
      limit.errors.map((error) => expect.objectContaining(error)),
    )
    expect(problem.errors.map((error) => error.code)).not.toContain(
      'INVALID_FORMAT',
    )

    // and the message shows under the input of its row, which is marked and focused; the
    // typed text stays, no banner, no row with an id
    const message =
      limit.side === 'left'
        ? en.items.matching.errors.left.TOO_LONG
        : en.items.matching.errors.right.TOO_LONG
    const max = limit.side === 'left' ? '100' : '500'
    for (const [number, which] of limit.marked) {
      await expectMessage(
        side(page, number, which),
        message.replace('{{max}}', max),
      )
    }
    await expect(
      side(page, limit.marked[0][0], limit.marked[0][1]),
    ).toBeFocused()
    await expect(pane(page).getByRole('alert')).toHaveCount(0)
    for (const [index, pair] of limit.pairs.entries()) {
      await expect(side(page, index + 1, 'left')).toHaveValue(pair[0])
      await expect(side(page, index + 1, 'right')).toHaveValue(pair[1])
    }
    await expect(page).toHaveURL(/\?item=new$/)
    const listed = (await (
      await page.request.get(`/api/${lesson.itemsPath}`)
    ).json()) as unknown[]
    expect(listed).toEqual([])

    // and at 360 the message wraps inside its row, the page has no side scroll and the focused
    // input is clear of the sticky footer and the tab bar
    const focused = side(page, limit.marked[0][0], limit.marked[0][1])
    const messageBox = await focused.evaluate((el) => {
      const id = el.getAttribute('aria-describedby')!.split(' ')[0]
      const node = document.getElementById(id)!
      const rect = node.getBoundingClientRect()
      return {
        right: rect.right,
        viewport: document.documentElement.clientWidth,
        clipped: node.scrollWidth - node.clientWidth,
        lines: rect.height / parseFloat(getComputedStyle(node).lineHeight),
      }
    })
    expect(messageBox.right).toBeLessThanOrEqual(messageBox.viewport)
    expect(messageBox.clipped).toBeLessThanOrEqual(0)
    if (phone) expect(messageBox.lines).toBeGreaterThan(1.5)
    await noSideScroll(page)
    expect(await notHidden(focused)).toBe(true)
    for (const overlap of (await coverage(page, focused)).overlaps)
      expect(overlap).toBeLessThanOrEqual(1)
  })
}

test('[web-item-matching/R2-S10] Twenty-five blank pairs keep the footer reachable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a matching draft brought to 25 empty pairs by "Add pair"
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickMatching(page)
  for (let count = 2; count < 25; count++) await addButton(page).click()
  await expect(rowsOf(page)).toHaveCount(25)
  await expect(pane(page).getByText('Pairs: 25 of 25')).toBeVisible()
  await expect(addButton(page)).toBeDisabled()
  const sent = recordRequests(page)

  // when the teacher presses "Save"
  await saveButton(page).click()

  // then 50 messages stand under the 50 inputs, no banner, focus on the left input of pair 1
  await expect(
    pane(page).getByText(en.items.matching.errors.left.REQUIRED, {
      exact: true,
    }),
  ).toHaveCount(25)
  await expect(
    pane(page).getByText(en.items.matching.errors.right.REQUIRED, {
      exact: true,
    }),
  ).toHaveCount(25)
  await expect(pane(page).locator('input[aria-invalid="true"]')).toHaveCount(50)
  await expect(pane(page).getByRole('alert')).toHaveCount(0)
  await expect(side(page, 1, 'left')).toBeFocused()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])

  // and the page has no side scroll, the footer keeps its place in the window and the focused
  // input is clear of it and of the tab bar
  await noSideScroll(page)
  await expect(saveButton(page)).toBeInViewport({ ratio: 1 })
  expect(await notHidden(saveButton(page))).toBe(true)
  const footer = (await pane(page).locator('footer').boundingBox())!
  const viewport = page.viewportSize()!
  expect(footer.y).toBeGreaterThanOrEqual(0)
  expect(footer.y + footer.height).toBeLessThanOrEqual(viewport.height)
  const first = side(page, 1, 'left')
  await expect(first).toBeInViewport({ ratio: 1 })
  expect(await notHidden(first)).toBe(true)
  for (const overlap of (await coverage(page, first)).overlaps)
    expect(overlap).toBeLessThanOrEqual(0)
  // the last input scrolled to is clear of both too
  const last = side(page, 25, 'right')
  await last.scrollIntoViewIfNeeded()
  expect(await notHidden(last)).toBe(true)
  await last.focus()
  await expect(last).toBeInViewport({ ratio: 1 })
  for (const overlap of (await coverage(page, last)).overlaps)
    expect(overlap).toBeLessThanOrEqual(0)
})

// ---- The View: its layout, its look, its keys and its pages (groups R3 and R4) ----

const stored = {
  lefts: ['apple', 'dog', 'house'],
  rights: ['яблоко', 'собака', 'дом'],
}
const longLeft = 'abcdefghij'.repeat(10)
const longRight = 'klmnopqrst'.repeat(10)

// The View of the matching item inside `scope`: the root that holds both lists.
const viewIn = (scope: Locator | Page, lang: Lang = 'en') =>
  scope
    .getByRole('list', {
      name: copy(lang).items.matching.view.itemsHeading,
      exact: true,
    })
    .locator('xpath=../../..')
const itemsOf = (view: Locator) => view.getByRole('button')
// A paired item by its text and its number: the computed name reads "text, pair n" exactly.
const pairedItem = (
  view: Locator,
  text: string,
  number: number,
  lang: Lang = 'en',
) =>
  view.getByRole('button', {
    name: new RegExp(
      `^${text}${copy(lang).items.matching.view.pairSuffix.replace(
        '{{number}}',
        String(number),
      )}$`,
    ),
  })
const statusOf = (view: Locator) => view.getByRole('status')

// What the layout of one View is: the boxes of its two lists and of every item, and whether
// anything of it is wider than what holds it.
async function layoutOf(view: Locator) {
  return view.evaluate((root) => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect()
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      }
    }
    const lists = [...root.querySelectorAll('ul')]
    const items = lists.map((list) => [...list.querySelectorAll('button')])
    const lineOf = (button: HTMLElement) => {
      const label = button.querySelector('span:not([aria-hidden])')!
      return parseFloat(getComputedStyle(label).lineHeight)
    }
    return {
      view: box(root),
      viewOverflow: root.scrollWidth - root.clientWidth,
      lists: lists.map((list) => ({
        ...box(list),
        overflow: list.scrollWidth - list.clientWidth,
      })),
      items: items.map((buttons) =>
        buttons.map((button) => {
          const label = button.querySelector('span:not([aria-hidden])')!
          const range = document.createRange()
          range.selectNodeContents(label)
          const outer = box(button)
          const rects = [...range.getClientRects()]
          return {
            ...outer,
            text: button.textContent,
            overflow: button.scrollWidth - button.clientWidth,
            lines: new Set(rects.map((r) => Math.round(r.top))).size,
            lineHeight: lineOf(button),
            textOutside: rects.some((r) => r.right > outer.right + 0.5),
            wrap: getComputedStyle(label.querySelector('span') ?? label)
              .overflowWrap,
            clamp: getComputedStyle(label).webkitLineClamp,
          }
        }),
      ),
    }
  })
}

// Whether the focus ring of the focused `item` is whole: inside the window, inside every
// ancestor that clips sideways, clear of the other items and inside the nearest ancestor that
// paints a fill (the box, or the page).
async function ringProblems(item: Locator) {
  return item.evaluate((el) => {
    const style = getComputedStyle(el)
    const grow =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const r = el.getBoundingClientRect()
    const ring = {
      left: r.left - grow,
      right: r.right + grow,
      top: r.top - grow,
      bottom: r.bottom + grow,
    }
    const problems: string[] = []
    if (style.outlineStyle !== 'solid') problems.push('no ring')
    if (ring.left < 0 || ring.right > window.innerWidth) problems.push('window')
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p)
      const b = p.getBoundingClientRect()
      if (s.overflowX !== 'visible' || s.clipPath !== 'none') {
        if (
          ring.left < b.left + p.clientLeft - 0.5 ||
          ring.right > b.left + p.clientLeft + p.clientWidth + 0.5
        )
          problems.push(`clipped by ${p.tagName}.${p.className}`)
      }
      if (/paint|strict|content/.test(s.contain))
        problems.push(`paint containment on ${p.tagName}`)
    }
    const view = el.closest('ul')!.parentElement!.parentElement!.parentElement!
    for (const other of view.querySelectorAll('button')) {
      if (other === el) continue
      const o = other.getBoundingClientRect()
      if (
        o.left < ring.right &&
        o.right > ring.left &&
        o.top < ring.bottom &&
        o.bottom > ring.top
      )
        problems.push(`touches ${other.textContent}`)
    }
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p)
      if (s.backgroundColor === 'rgba(0, 0, 0, 0)') continue
      const b = p.getBoundingClientRect()
      if (ring.left < b.left || ring.right > b.right)
        problems.push(`outside the fill of ${p.tagName}`)
      break
    }
    return problems
  })
}

// How far `locator` reaches under the footer of the pane and, at 360, the tab bar, counting
// only the bars that share some of its width (in the two-column editor the preview stands
// beside the footer, not under it).
async function overlapOfBars(page: Page, locator: Locator) {
  const bars = [(await pane(page).locator('footer').boundingBox())!]
  if (phone)
    bars.push(
      (await page
        .getByRole('navigation', { name: en.rail.label })
        .boundingBox())!,
    )
  const box = (await locator.boundingBox())!
  return bars.map((bar) =>
    bar.x < box.x + box.width && bar.x + bar.width > box.x
      ? Math.min(box.y + box.height, bar.y + bar.height) -
        Math.max(box.y, bar.y)
      : 0,
  )
}

const layoutPairs = [
  ...stored.lefts.map((left, index) => ({ left, right: stored.rights[index] })),
  { left: longLeft, right: longRight },
]

// What the View must be at each width: stacked or side by side, the size of its own box.
const viewRuns = [
  { name: 'stacked at 360', width: 360, wide: false, desktop: false },
  {
    name: 'side by side at 1280 in the single-column editor',
    width: 1280,
    wide: true,
    desktop: true,
  },
  // The premise "the preview column is about 24rem at 1920" does not hold: the two columns
  // are equal and grow with the window, so the nearest width at which the preview column is
  // narrower than the threshold is 1600.
  {
    name: 'stacked at 1600 in the preview column of the two-column editor',
    width: 1600,
    wide: false,
    desktop: true,
  },
] as const

// The threshold of the View, tuned here: the View is about 296 CSS px at 360, about 395 in the
// preview column at 1600 and about 527 in the single column at 1280 (a 15 px scrollbar takes
// 15 of that), so 28rem lies between them with room on both sides.
const threshold = 28 * 16

async function expectViewLayout(
  page: Page,
  view: Locator,
  wide: boolean,
  answers: { limit: number },
) {
  const layout = await layoutOf(view)
  const spaceSection = parseFloat(
    await resolved(page, 'width', 'var(--space-section)'),
  )
  const spaceInline = parseFloat(
    await resolved(page, 'width', 'var(--space-inline)'),
  )
  const controlHeight = parseFloat(
    await resolved(page, 'height', 'var(--control-height)'),
  )
  const [first, second] = layout.lists
  // the threshold is tuned: the View is clear of 28rem by a margin that a scrollbar does not eat
  if (wide) expect(layout.view.width).toBeGreaterThan(threshold + answers.limit)
  else expect(layout.view.width).toBeLessThan(threshold - answers.limit)
  if (wide) {
    // two equal columns side by side with a `--space-section` gap
    expect(Math.abs(first.top - second.top)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(first.width - second.width)).toBeLessThanOrEqual(1)
    expect(second.left - first.right).toBeCloseTo(spaceSection, 0)
  } else {
    // one above the other, as wide as the box, "Items" above "Matches"
    expect(second.top).toBeGreaterThanOrEqual(first.bottom - 0.5)
    expect(Math.abs(first.left - second.left)).toBeLessThanOrEqual(0.5)
    expect(first.width).toBeCloseTo(layout.view.width, 0)
    expect(second.width).toBeCloseTo(layout.view.width, 0)
    for (const item of layout.items.flat())
      expect(item.width).toBeCloseTo(layout.view.width, 0)
  }
  for (const list of layout.items) {
    expect(list).toHaveLength(4)
    for (const [index, item] of list.entries()) {
      // at least a control high, the text wraps in the item and is never clamped
      expect(item.height).toBeGreaterThanOrEqual(controlHeight - 0.5)
      expect(item.overflow).toBeLessThanOrEqual(0)
      expect(item.textOutside).toBe(false)
      expect(item.wrap).toBe('anywhere')
      expect(['none', '']).toContain(item.clamp)
      // the items are `--space-inline` apart
      if (index > 0)
        expect(item.top - list[index - 1].bottom).toBeCloseTo(spaceInline, 0)
    }
  }
  // the 100-letter word wraps on every line it needs, in both lists
  const long = layout.items.flat().filter((item) => item.text!.length >= 100)
  expect(long).toHaveLength(2)
  for (const item of long) {
    expect(item.lines).toBeGreaterThanOrEqual(2)
    expect(item.height).toBeGreaterThan(item.lineHeight * 1.5)
  }
  for (const list of layout.lists) expect(list.overflow).toBeLessThanOrEqual(0)
  expect(layout.viewOverflow).toBeLessThanOrEqual(0)
}

for (const run of viewRuns) {
  test(`[web-item-matching/R3-S6] The lists are ${run.name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    // given a matching item of four pairs, one with a left and a right of 100 letters, open
    // in the editor at this width
    const lesson = await setup(page, playwright, baseURL, 'en', run.width)
    const item = await post(page, lesson.itemsPath, {
      type: 'matching',
      payload: { pairs: layoutPairs },
    })

    // when the View is shown
    await lesson.open(`?item=${item.id}`)
    const view = viewIn(pane(page))
    await expect(itemsOf(view)).toHaveCount(8)
    await settle(page)

    // then the lists are stacked or side by side by the View's own width, every item wraps
    await expectViewLayout(page, view, run.wide, { limit: 40 })

    // and the page has no side scroll, and a focused item is clear of the sticky footer and
    // the tab bar, its ring whole
    await noSideScroll(page)
    for (const index of [3, 7]) {
      const last = itemsOf(view).nth(index)
      await last.focus()
      await expect(last).toBeFocused()
      await expect(last).toBeInViewport({ ratio: 1 })
      expect(await notHidden(last)).toBe(true)
      for (const overlap of await overlapOfBars(page, last))
        expect(overlap).toBeLessThanOrEqual(0)
    }
  })
}

test('[web-item-matching/R3-S6] The lists stand side by side in the reading column of the lesson preview page', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run')
  // given a lesson with the item of four pairs, one of 100 letters
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'matching',
    payload: { pairs: layoutPairs },
  })

  // when the lesson preview page is shown at 1280
  await page.goto(`${lesson.url}/preview`)
  const view = viewIn(page)
  await expect(itemsOf(view)).toHaveCount(8)
  await settle(page)

  // then the lists stand side by side in equal columns, wrapped, with no side scroll
  await expectViewLayout(page, view, true, { limit: 40 })
  const list = await layoutOf(view)
  expect(list.view.width).toBeLessThanOrEqual(
    parseFloat(await resolved(page, 'width', 'var(--reading-width)')) + 0.5,
  )
  await noSideScroll(page)
  const last = itemsOf(view).nth(7)
  await last.focus()
  expect(await notHidden(last)).toBe(true)
})

test('[web-item-matching/R3-S7] The look of an item: idle, hover, selected, paired and focused', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run at 1280')
  // given the View in the preview at 1280, one pair made, one item pending, one unpaired
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'matching',
    payload: { pairs: threePairs },
  })
  await lesson.open(`?item=${item.id}`)
  const view = viewIn(pane(page))
  await itemsOf(view).getByText('apple', { exact: true }).click()
  await itemsOf(view).getByText('яблоко', { exact: true }).click()
  await itemsOf(view).getByText('dog', { exact: true }).click()
  const paired = pairedItem(view, 'apple', 1)
  const pairedRight = pairedItem(view, 'яблоко', 1)
  const pending = view.getByRole('button', { name: 'dog', exact: true })
  const idle = view.getByRole('button', { name: 'house', exact: true })
  await expect(pending).toHaveAttribute('aria-pressed', 'true')
  await expect(idle).toHaveAttribute('aria-pressed', 'false')
  await expect(paired).not.toHaveAttribute('aria-pressed', /.*/)
  const token = (property: string, value: string) =>
    resolved(page, property, `var(${value})`)

  // when the items are measured
  // then an idle item has the surface fill, the control border, the radius, the reading size,
  // the text colour, start alignment and manipulation touch action
  for (const same of [idle, paired, pairedRight]) {
    await expect(same).toHaveCSS(
      'background-color',
      await token('color', '--color-surface'),
    )
    await expect(same).toHaveCSS(
      'border-top-width',
      await token('width', '--border-width'),
    )
    await expect(same).toHaveCSS('border-top-style', 'solid')
    await expect(same).toHaveCSS(
      'border-top-color',
      await token('color', '--color-control-border'),
    )
    await expect(same).toHaveCSS(
      'border-top-left-radius',
      await token('width', '--radius'),
    )
    await expect(same).toHaveCSS(
      'font-size',
      await token('width', '--text-reading'),
    )
    await expect(same).toHaveCSS('color', await token('color', '--color-text'))
    await expect(same).toHaveCSS('text-align', 'start')
    await expect(same).toHaveCSS('touch-action', 'manipulation')
    await expect(same).toHaveCSS(
      'padding-top',
      await token('width', '--space-group'),
    )
  }

  // and the pending item has the accent fill and a strong accent border with the padding
  // reduced by one border width, the text where it is in an idle item, and no bar
  await expect(pending).toHaveCSS(
    'background-color',
    await token('color', '--color-accent-subtle'),
  )
  for (const edge of ['top', 'right', 'bottom', 'left']) {
    await expect(pending).toHaveCSS(
      `border-${edge}-width`,
      await token('width', '--border-width-strong'),
    )
    await expect(pending).toHaveCSS(
      `border-${edge}-color`,
      await token('color', '--color-accent'),
    )
  }
  await expect(pending).toHaveCSS(
    'padding-top',
    await resolved(
      page,
      'padding-top',
      'calc(var(--space-group) - var(--border-width-strong) + var(--border-width))',
    ),
  )
  const inset = (button: Locator) =>
    button.evaluate((el) => {
      const label = el.querySelector('span')!.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      return {
        left: label.left - box.left,
        top: label.top - box.top,
        bar: getComputedStyle(el, '::before').content,
        after: getComputedStyle(el, '::after').content,
        shadow: getComputedStyle(el).boxShadow,
      }
    })
  const insetPending = await inset(pending)
  const insetIdle = await inset(idle)
  expect(insetPending.left).toBeCloseTo(insetIdle.left, 0)
  expect(insetPending.top).toBeCloseTo(insetIdle.top, 0)
  expect(['none', 'normal']).toContain(insetPending.bar)
  expect(['none', 'normal']).toContain(insetPending.after)
  expect(insetPending.shadow).toBe('none')

  // and the badge of a paired item is the neutral chip
  for (const member of [paired, pairedRight]) {
    const badge = member.locator('[aria-hidden="true"]')
    await expect(badge).toHaveText('1')
    await expect(badge).toHaveCSS(
      'font-size',
      await token('width', '--text-small'),
    )
    await expect(badge).toHaveCSS('font-weight', '600')
    await expect(badge).toHaveCSS('font-variant-numeric', 'tabular-nums')
    await expect(badge).toHaveCSS(
      'border-top-left-radius',
      await token('width', '--radius'),
    )
    await expect(badge).toHaveCSS(
      'background-color',
      await token('color', '--color-neutral-background'),
    )
    await expect(badge).toHaveCSS(
      'color',
      await token('color', '--color-neutral-text'),
    )
    const wide = await badge.evaluate((el) => el.getBoundingClientRect().width)
    expect(wide).toBeGreaterThanOrEqual(
      parseFloat(await token('width', '--icon-size')) - 0.5,
    )
  }
  await expect(view.locator('[aria-hidden="true"]')).toHaveCount(2)

  // and under a pointer the border of an idle item is the muted text colour and goes back,
  // while the pending item keeps its accent border
  await idle.hover()
  await expect(idle).toHaveCSS(
    'border-top-color',
    await token('color', '--color-text-muted'),
  )
  await pending.hover()
  await expect(pending).toHaveCSS(
    'border-top-color',
    await token('color', '--color-accent'),
  )
  await expect(idle).toHaveCSS(
    'border-top-color',
    await token('color', '--color-control-border'),
  )
  await page.mouse.move(0, 0)

  // and the keyboard focus shows the global focus ring on top of each look, whole, clear of
  // the neighbouring items and of the edge of the box
  const tab = tabKey(browserName)
  const shift = `Shift+${tab}`
  const expectRing = async (target: Locator) => {
    await expect(target).toBeFocused()
    await expect(target).toHaveCSS('outline-style', 'solid')
    await expect(target).toHaveCSS(
      'outline-width',
      await token('width', '--border-width-strong'),
    )
    await expect(target).toHaveCSS(
      'outline-offset',
      await token('width', '--focus-offset'),
    )
    await expect(target).toHaveCSS(
      'outline-color',
      await token('color', '--color-focus-ring'),
    )
    expect(await ringProblems(target)).toEqual([])
  }
  await paired.focus()
  await page.keyboard.press(tab)
  await expectRing(pending)
  // the pending look is still under the ring
  await expect(pending).toHaveCSS(
    'background-color',
    await token('color', '--color-accent-subtle'),
  )
  await expect(pending).toHaveCSS(
    'border-top-color',
    await token('color', '--color-accent'),
  )
  await page.keyboard.press(tab)
  await expectRing(idle)
  await page.keyboard.press(shift)
  await page.keyboard.press(shift)
  await expectRing(paired)

  // and the changes of fill and border colour are animated, and not under reduced motion
  await expect(idle).toHaveCSS(
    'transition-property',
    'background-color, border-color',
  )
  const duration = await token('width', '--duration-fast')
  expect(parseFloat(duration)).toBeGreaterThan(0)
  const durationOf = () =>
    idle.evaluate((el) => getComputedStyle(el).transitionDuration)
  expect(await durationOf()).not.toMatch(/^(0s,? ?)+$/)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(idle).toHaveCSS('transition-duration', '0s')
  await expect(pending).toHaveCSS('transition-duration', '0s')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(durationOf).not.toMatch(/^(0s,? ?)+$/)
})

test('[web-item-matching/R3-S7] The focus ring of an item is whole on the lesson preview page', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run at 1280')
  // given the item on the teacher's lesson preview page
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'matching',
    payload: { pairs: layoutPairs },
  })
  const tab = tabKey(browserName)

  // when the keyboard focus reaches the first and the last item of each list
  // then the ring is not clipped, touches no neighbour and stays in the window
  await page.goto(`${lesson.url}/preview`)
  const preview = itemsOf(viewIn(page))
  await expect(preview).toHaveCount(8)
  for (const index of [0, 3, 4, 7]) {
    await preview.nth(index === 0 ? 0 : index - 1).focus()
    if (index > 0) await page.keyboard.press(tab)
    await expect(preview.nth(index)).toBeFocused()
    expect(await ringProblems(preview.nth(index))).toEqual([])
  }
})

test('[web-item-matching/R3-S7] The focus ring of an item is whole on the student page', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run at 1280')
  // given the item on the student's lesson page
  const tab = tabKey(browserName)
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [
        {
          title: 'Vocabulary',
          items: [{ type: 'matching', payload: { pairs: layoutPairs } }],
        },
      ],
    },
  ])
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(lessonUrl(seed))
  const student = itemsOf(viewIn(page))
  await expect(student).toHaveCount(8)
  for (const index of [0, 3, 4, 7]) {
    await student.nth(index === 0 ? 0 : index - 1).focus()
    if (index > 0) await page.keyboard.press(tab)
    await expect(student.nth(index)).toBeFocused()
    expect(await ringProblems(student.nth(index))).toEqual([])
  }
})

const keyRuns = [
  { name: '1280 in en', lang: 'en', width: 1280, desktop: true },
  { name: '1280 in ru', lang: 'ru', width: 1280, desktop: true },
  { name: '360 in en', lang: 'en', width: 360, desktop: false },
  { name: '360 in ru', lang: 'ru', width: 360, desktop: false },
] as const

for (const run of keyRuns) {
  test(`[web-item-matching/R3-S8] The Tab order and the native keys of the items, nothing of the page on Enter and Escape (${run.name})`, async ({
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
    const text = copy(lang)
    // given the item of three pairs saved and open in the editor, the Title edited so that
    // "Save" and "Discard" are enabled
    const lesson = await setup(page, playwright, baseURL, lang, run.width)
    const item = await post(page, lesson.itemsPath, {
      type: 'matching',
      payload: { pairs: threePairs },
    })
    await lesson.open(`?item=${item.id}`)
    const title = pane(page, lang).getByRole('textbox', {
      name: text.items.editor.titleLabel,
    })
    await title.fill('Words')
    const view = viewIn(pane(page, lang), lang)
    const items = itemsOf(view)
    await expect(items).toHaveCount(6)
    const sent = recordRequests(page)
    const button = (name: string) =>
      pane(page, lang).getByRole('button', { name, exact: true })
    const move = (kind: 'up' | 'down', number: number) =>
      button(
        text.items.move[`${kind}For`].replace(
          '{{title}}',
          text.items.matching.pairName.replace('{{number}}', String(number)),
        ),
      )

    // when the teacher tabs from the Title field
    await title.focus()
    const tab = tabKey(browserName)
    const order: Locator[] = [title]
    for (const number of [1, 2, 3]) {
      order.push(
        side(page, number, 'left', lang),
        side(page, number, 'right', lang),
      )
      if (number > 1) order.push(move('up', number))
      if (number < 3) order.push(move('down', number))
      order.push(removeButtons(page, lang).nth(number - 1))
    }
    order.push(
      addButton(page, lang),
      button(text.items.matching.extra.add),
      saveButton(page, lang),
      button(text.items.editor.discard),
      ...settingsStops(pane(page, lang), { autoChecked: true, lang }),
    )
    for (const index of [0, 1, 2, 3, 4, 5]) order.push(items.nth(index))

    // then the order is the rows, "Add pair", "Add extra item", "Save", "Discard", then the
    // items of the first list and the items of the second, one tab stop each
    for (const next of order.slice(1)) {
      await page.keyboard.press(tab)
      await expect(next).toBeFocused()
    }

    // and that is the visual order, stacked or side by side
    const boxes = await Promise.all(
      [0, 1, 2, 3, 4, 5].map((index) => items.nth(index).boundingBox()),
    )
    for (const index of [1, 2, 4, 5])
      expect(boxes[index]!.y).toBeGreaterThan(boxes[index - 1]!.y)
    if (run.desktop) {
      expect(boxes[3]!.y).toBeCloseTo(boxes[0]!.y, 0)
      expect(boxes[3]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.width)
    } else {
      expect(boxes[3]!.y).toBeGreaterThan(boxes[2]!.y)
      expect(boxes[3]!.x).toBeCloseTo(boxes[0]!.x, 0)
    }

    // and Enter on one item and Space on another act as presses, with no key handler of the
    // page: a recorder at the window sees each key arrive and none of them prevented
    const first = items.nth(0)
    const second = items.nth(3)
    const rightText = (await second.textContent())!.trim()
    const leftText = 'apple'
    await expect(first).toHaveText(leftText)
    const selected = text.items.matching.view.selected.replace(
      '{{text}}',
      leftText,
    )
    const paired = text.items.matching.view.paired
      .replace('{{number}}', '1')
      .replace('{{left}}', leftText)
      .replace('{{right}}', rightText)
    await page.evaluate(() => {
      const seen: { key: string; prevented: boolean }[] = []
      ;(window as unknown as { seenKeys: typeof seen }).seenKeys = seen
      window.addEventListener('keydown', (e) =>
        seen.push({ key: e.key, prevented: e.defaultPrevented }),
      )
    })
    await statusOf(view).evaluate((status) => {
      const texts: string[] = []
      ;(window as unknown as { announced: typeof texts }).announced = texts
      new MutationObserver(() => texts.push(status.textContent ?? '')).observe(
        status,
        { childList: true, characterData: true, subtree: true },
      )
    })
    await first.focus()
    await page.keyboard.press('Enter')
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await expect(statusOf(view)).toHaveText(selected)
    // Escape does nothing of the page's: the pick, the editor and the focus stay, no request
    await page.keyboard.press('Escape')
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await expect(first).toBeFocused()
    await second.focus()
    await page.keyboard.press('Space')
    await expect(pairedItem(view, leftText, 1, lang)).toBeVisible()
    await expect(pairedItem(view, rightText, 1, lang)).toBeVisible()
    await expect(statusOf(view)).toHaveText(paired)
    await page.keyboard.press('Escape')
    const seen = await page.evaluate(
      () =>
        (
          window as unknown as {
            seenKeys: { key: string; prevented: boolean }[]
          }
        ).seenKeys,
    )
    expect(seen.map((entry) => entry.key)).toEqual([
      'Enter',
      'Escape',
      ' ',
      'Escape',
    ])
    expect(seen.filter((entry) => entry.prevented)).toEqual([])
    await settle(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(sent.map((request) => request.url())).toEqual([])
    await expect(page).toHaveURL(new RegExp(`\\?item=${item.id}$`))
    await expect(title).toHaveValue('Words')
    await expect(
      pane(page, lang).getByText(text.items.editor.note.unsaved, {
        exact: true,
      }),
    ).toBeVisible()
    await expect(rowsOf(page, lang)).toHaveCount(3)
    await expect(second).toBeFocused()

    // and the View has exactly one visually hidden polite live region, inside it and outside
    // the lists, and each message was announced once
    const regions = view.locator('[role="status"], [role="alert"], [aria-live]')
    await expect(regions).toHaveCount(1)
    await expect(regions).toHaveAttribute('role', 'status')
    expect(
      await regions.evaluate((el) => ({
        inLists: el.closest('ul') !== null,
        width: el.getBoundingClientRect().width,
        height: el.getBoundingClientRect().height,
      })),
    ).toMatchObject({ inLists: false, width: 1, height: 1 })
    const announced = await page.evaluate(
      () => (window as unknown as { announced: string[] }).announced,
    )
    expect(announced.filter((entry) => entry !== '')).toEqual([
      selected,
      paired,
    ])
  })
}

const rowRuns = [
  {
    lang: 'en' as const,
    short: 'Match',
    pair: {
      left: 'apple',
      right:
        'a fruit that grows on trees in orchards and gardens all over the temperate world',
    },
    theory: 'Hello, my name is Anna.',
    heading: 'Matching',
  },
  {
    lang: 'ru' as const,
    short: 'Пары',
    pair: {
      left: 'яблоко',
      right: 'плод яблони, который растёт в садах и огородах по всей стране',
    },
    theory: 'Привет, меня зовут Анна.',
    heading: 'Соответствие',
  },
]

for (const run of rowRuns) {
  test(`[web-item-matching/R4-S4] The row shows the icon, the short name and the wrapped pair, the picker the group (${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const text = copy(run.lang).items
    const shown = `${run.pair.left} - ${run.pair.right}`
    // given a part with a theory item and a matching item
    const lesson = await setup(page, playwright, baseURL, run.lang)
    await post(page, lesson.itemsPath, {
      type: 'theory',
      payload: { text: run.theory },
    })
    const item = await post(page, lesson.itemsPath, {
      type: 'matching',
      payload: { pairs: [run.pair, { left: 'dog', right: 'собака' }] },
    })

    // when the teacher opens the lesson page, the picker shows the group, and the row is chosen
    await lesson.open()
    await page.getByRole('button', { name: text.add }).first().click()
    const picker = page.getByRole('list', { name: text.picker.label })
    const group = picker
      .locator(':scope > *')
      .filter({ hasText: text.groups.orderMatch })
    await expect(group).toHaveCount(1)
    await expect(
      group.getByText(text.groups.orderMatch, { exact: true }),
    ).toBeVisible()
    await expect(
      group.getByRole('button', {
        name: new RegExp(`^${text.types.matching.full}`),
      }),
    ).toBeVisible()
    await expect(
      group.getByRole('button', {
        name: new RegExp(`^${text.types.reorder.full}`),
      }),
    ).toBeVisible()
    // Matching comes before Ordering (no count of the group: a later type may follow)
    await expect(group.getByRole('button').nth(0)).toHaveText(
      new RegExp(`^${text.types.matching.full}`),
    )
    await expect(group.getByRole('button').nth(1)).toHaveText(
      new RegExp(`^${text.types.reorder.full}`),
    )
    await lesson.open()
    const row = outline(page, run.lang).getByRole('button', {
      name: `${run.short}, ${shown}`,
      exact: true,
    })
    await expect(row).toBeVisible()

    // then the row has the icon, the short name which fits its column without a break, and the
    // text wrapped on as many lines as it needs and never clamped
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
    expect(measured.text).toBe(shown)
    expect(measured.textLines).toBeGreaterThan(phone ? 2.5 : 1.5)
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
      await expect(
        outline(page, run.lang).getByRole('button').first(),
      ).not.toHaveAttribute('aria-current', /.*/)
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

test('[web-item-matching/R4-S5] The lesson preview page shows the lists and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a matching item of three pairs and a title, a theory item, a log of
  // every request
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Say hello.' },
  })
  await post(page, lesson.itemsPath, {
    type: 'matching',
    title: 'Match the words',
    payload: { pairs: threePairs },
  })

  // when the page is shown and the teacher makes two pairs and undoes one
  await page.goto(`${lesson.url}/preview`)
  const view = viewIn(page)
  const items = itemsOf(view)
  await expect(items).toHaveCount(6)
  await settle(page)
  const sent = recordRequests(page)

  // then the item shows its title and the instruction line, the lists in the reading column,
  // the left items in the stored order
  await expect(
    page.getByRole('heading', { name: 'Match the words' }),
  ).toBeVisible()
  await expect(view.getByText(en.items.matching.view.hint)).toBeVisible()
  await expect(
    view.getByRole('heading', { level: 4, name: 'Items', exact: true }),
  ).toBeVisible()
  await expect(
    view.getByRole('heading', { level: 4, name: 'Matches', exact: true }),
  ).toBeVisible()
  expect(
    await Promise.all([0, 1, 2].map((i) => items.nth(i).textContent())),
  ).toEqual(stored.lefts)
  const rightTexts = await Promise.all(
    [3, 4, 5].map((i) => items.nth(i).textContent()),
  )
  expect([...rightTexts].sort()).toEqual([...stored.rights].sort())
  expect(rightTexts).not.toEqual(stored.rights)
  const layout = await layoutOf(view)
  if (phone) {
    expect(layout.lists[1].top).toBeGreaterThanOrEqual(layout.lists[0].bottom)
  } else {
    expect(layout.lists[1].left).toBeGreaterThan(layout.lists[0].right)
    expect(layout.view.width).toBeLessThanOrEqual(
      parseFloat(await resolved(page, 'width', 'var(--reading-width)')) + 0.5,
    )
  }

  // and nothing tells which right belongs to which left before a press
  const hints = await view.evaluate((root) => {
    const all = [root, ...root.querySelectorAll('*')]
    const names = new Set<string>()
    for (const el of all)
      for (const attr of el.getAttributeNames())
        if (!el.matches('h4, ul, [role="status"]')) names.add(attr)
    return {
      names: [...names].sort(),
      data: all.some((el) =>
        el.getAttributeNames().some((name) => name.startsWith('data-')),
      ),
    }
  })
  expect(hints.data).toBe(false)
  expect(hints.names).toEqual(['aria-pressed', 'class', 'lang', 'type'])

  // and the presses make two pairs and undo one, announced by the hidden status only, with
  // the badges of the pairs
  const rightOf = (right: string) => items.filter({ hasText: right })
  await items.nth(0).click()
  await rightOf('яблоко').click()
  await expect(statusOf(view)).toHaveText('Pair 1: apple and яблоко.')
  await items.filter({ hasText: /^dog$/ }).click()
  await rightOf('собака').click()
  await expect(statusOf(view)).toHaveText('Pair 2: dog and собака.')
  await pairedItem(view, 'dog', 2).click()
  await expect(statusOf(view)).toHaveText('Pair 2 removed.')
  await expect(view.locator('[aria-hidden="true"]')).toHaveText(['1', '1'])
  await expect(pairedItem(view, 'apple', 1)).toBeVisible()
  await expect(pairedItem(view, 'яблоко', 1)).toBeVisible()
  await expect(
    view.getByRole('button', { name: 'dog', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')

  // and no request was sent, nothing else is announced, there is no form and no other button
  // of the item, and the DOM still holds no `data-*` attribute
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  expect(await page.locator('[aria-live]:not(:empty)').count()).toBe(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  // the one status of the page besides the View's is the page's own static preview banner
  await expect(page.locator('[role="status"]:not(:empty)')).toHaveCount(2)
  await expect(
    page
      .locator('[role="status"]')
      .filter({ hasText: en.lessonPreview.notice }),
  ).toHaveCount(1)
  await expect(view.locator('[role="status"]')).toHaveCount(1)
  await expect(page.locator('form')).toHaveCount(0)
  const around = await view.evaluate((root) => ({
    buttons: root.parentElement!.querySelectorAll('button').length,
    anyData: [...root.parentElement!.querySelectorAll('*')].some((el) =>
      el.getAttributeNames().some((name) => name.startsWith('data-')),
    ),
  }))
  expect(around).toEqual({ buttons: 6, anyData: false })
  await noSideScroll(page)
})

// ---- The extra right items (groups R7 and R8) ----

const pairsGroup = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('group', {
    name: copy(lang).items.matching.label,
    exact: true,
  })
const extrasGroup = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('group', {
    name: copy(lang).items.matching.extra.label,
    exact: true,
  })
const extraRows = (page: Page, lang: Lang = 'en') =>
  extrasGroup(page, lang).locator('ol > li')
const extraInput = (page: Page, number: number, lang: Lang = 'en') =>
  extrasGroup(page, lang).getByRole('textbox', {
    name: copy(lang).items.matching.extra.item.replace(
      '{{number}}',
      String(number),
    ),
    exact: true,
  })
const extraRemoves = (page: Page, lang: Lang = 'en') =>
  extrasGroup(page, lang).getByRole('button', {
    name: new RegExp(`^${copy(lang).items.matching.extra.remove}:`),
  })
const addExtraButton = (page: Page, lang: Lang = 'en') =>
  extrasGroup(page, lang).getByRole('button', {
    name: copy(lang).items.matching.extra.add,
    exact: true,
  })
const extraCounter = (page: Page, count: number, lang: Lang = 'en') =>
  extrasGroup(page, lang).getByText(
    copy(lang)
      .items.matching.extra.counter.replace('{{count}}', String(count))
      .replace('{{max}}', '10'),
    { exact: true },
  )

const patchItem = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      /\/items\/[^/]+$/.test(response.url()),
  )

const extraRuns = [
  { lang: 'en', words: ['велосипед', 'cycling'] },
  { lang: 'ru', words: ['бег', 'плавание'] },
] as const

for (const run of extraRuns) {
  test(`[web-item-matching/R7-S9] Extras are saved and still there after a reload (${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const lang: Lang = run.lang
    const text = copy(lang).items
    // given a saved matching item open in the editor
    const lesson = await setup(page, playwright, baseURL, lang)
    const item = await post(page, lesson.itemsPath, {
      type: 'matching',
      payload: { pairs: threePairs },
    })
    await lesson.open(`?item=${item.id}`)
    await expect(pairsGroup(page, lang).locator('ol > li')).toHaveCount(3)
    await expect(extraRows(page, lang)).toHaveCount(0)

    // when the teacher adds two extra items, saves and reloads
    for (const [index, word] of run.words.entries()) {
      await addExtraButton(page, lang).click()
      await extraInput(page, index + 1, lang).fill(word)
    }
    const [saved] = await Promise.all([
      patchItem(page),
      saveButton(page, lang).click(),
    ])
    expect(saved.status()).toBe(200)
    await page.reload()

    // then both stand in their order, with the counter and the note "Saved"
    await expect(extraRows(page, lang)).toHaveCount(2)
    for (const [index, word] of run.words.entries()) {
      await expect(extraInput(page, index + 1, lang)).toHaveValue(word)
    }
    await expect(extraCounter(page, 2, lang)).toBeVisible()
    await expect(
      pane(page, lang).getByText(text.editor.note.saved, { exact: true }),
    ).toBeVisible()

    // and when both are removed, saved and the page reloaded
    await extraRemoves(page, lang).first().click()
    await extraRemoves(page, lang).first().click()
    await expect(extraRows(page, lang)).toHaveCount(0)
    const [emptied] = await Promise.all([
      patchItem(page),
      saveButton(page, lang).click(),
    ])
    expect(emptied.status()).toBe(200)
    await page.reload()

    // then there is no extra row and the counter reads 0 of 10
    await expect(pairsGroup(page, lang).locator('ol > li')).toHaveCount(3)
    await expect(extraCounter(page, 0, lang)).toBeVisible()
    await expect(extraRows(page, lang)).toHaveCount(0)
  })
}

// A text of the block lies inside the group and nothing of it is cut.
async function expectUnclipped(locator: Locator, group: Locator) {
  const outer = (await group.boundingBox())!
  const box = (await locator.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(outer.x - 0.5)
  expect(box.x + box.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5)
  const cut = await locator.evaluate((el) => ({
    across: el.scrollWidth - el.clientWidth,
    down: el.scrollHeight - el.clientHeight,
  }))
  expect(cut.across).toBeLessThanOrEqual(0)
  expect(cut.down).toBeLessThanOrEqual(1)
}

const linesOf = (locator: Locator) =>
  locator.evaluate(
    (el) =>
      el.getBoundingClientRect().height /
      parseFloat(getComputedStyle(el).lineHeight),
  )

const phoneRuns = [
  { lang: 'en', width: 360 },
  { lang: 'en', width: 320 },
  { lang: 'ru', width: 360 },
  { lang: 'ru', width: 320 },
] as const

for (const run of phoneRuns) {
  test(`[web-item-matching/R8-S2] The block of ten extras fits a phone (${run.width} in ${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(!phone, 'a phone run')
    const lang: Lang = run.lang
    const text = copy(lang).items.matching
    // given an item with 10 extras, one of 500 characters and one a word of 500 letters
    const lesson = await setup(page, playwright, baseURL, lang, run.width)
    const long = longMatches(run.lang)
    const extraRights = [
      long.sentence,
      long.word,
      ...Array.from({ length: 8 }, (_, index) => `extra ${index + 1}`),
    ]
    const item = await post(page, lesson.itemsPath, {
      type: 'matching',
      payload: { pairs: threePairs, extraRights },
    })
    await lesson.open(`?item=${item.id}`)
    const group = extrasGroup(page, lang)
    await expect(extraRows(page, lang)).toHaveCount(10)
    await expect(extraRemoves(page, lang)).toHaveCount(10)
    await noSideScroll(page)

    // when "Save" is pressed with one extra blank
    await extraInput(page, 3, lang).fill('')
    const sent = recordRequests(page)
    await saveButton(page, lang).click()
    await expectMessage(extraInput(page, 3, lang), text.errors.extra.REQUIRED)
    await settle(page)
    expect(writes(sent)).toEqual([])

    // then the page has no horizontal scroll and each Remove stands beside its input, inside
    // the screen
    await noSideScroll(page)
    for (let number = 1; number <= 10; number++) {
      const input = (await extraInput(page, number, lang).boundingBox())!
      const remove = (await extraRemoves(page, lang)
        .nth(number - 1)
        .boundingBox())!
      expect(remove.x).toBeGreaterThanOrEqual(input.x + input.width)
      expect(remove.x + remove.width).toBeLessThanOrEqual(run.width)
      expect(
        Math.abs(remove.y + remove.height / 2 - (input.y + input.height / 2)),
      ).toBeLessThanOrEqual(2)
    }

    // and the hint, the message and the Add row with its counter wrap and none is clipped
    const hint = group.getByText(text.extra.hint.replace('{{length}}', '500'), {
      exact: true,
    })
    await expectUnclipped(hint, group)
    expect(await linesOf(hint)).toBeGreaterThan(1.5)
    const id = await extraInput(page, 3, lang).getAttribute('aria-describedby')
    const message = page.locator(`[id="${id}"]`)
    await expect(message).toHaveText(text.errors.extra.REQUIRED)
    await expectUnclipped(message, group)
    // the Russian message is longer than the input is wide at 320
    if (lang === 'ru' && run.width === 320)
      expect(await linesOf(message)).toBeGreaterThan(1.5)
    const add = addExtraButton(page, lang)
    const counter = extraCounter(page, 10, lang)
    await expectUnclipped(add, group)
    await expectUnclipped(counter, group)
    const addBox = (await add.boundingBox())!
    const counterBox = (await counter.boundingBox())!
    const under = counterBox.y >= addBox.y + addBox.height - 0.5
    const beside = counterBox.x >= addBox.x + addBox.width
    expect(under || beside).toBe(true)
    // at 320 the two do not fit one line
    if (run.width === 320) expect(under).toBe(true)
  })
}

const boxRuns = [
  { lang: 'en', width: 1280, desktop: true },
  { lang: 'en', width: 360, desktop: false },
  { lang: 'en', width: 320, desktop: false },
  { lang: 'ru', width: 1280, desktop: true },
  { lang: 'ru', width: 360, desktop: false },
  { lang: 'ru', width: 320, desktop: false },
] as const

for (const run of boxRuns) {
  test(`[web-item-matching/R8-S3] A long match is whole in the editor's box and on the lesson preview page (${run.width} in ${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    const lang: Lang = run.lang
    const text = copy(lang).items.matching.view
    // given an item with a 500-character match and a 500-letter word among its extras
    const lesson = await setup(page, playwright, baseURL, lang, run.width)
    const long = longMatches(run.lang)
    const pairs =
      lang === 'ru'
        ? [
            { left: 'кот', right: 'мяукает' },
            { left: 'пёс', right: 'лает' },
          ]
        : threePairs.slice(0, 2)
    const item = await post(page, lesson.itemsPath, {
      type: 'matching',
      payload: {
        pairs,
        extraRights: [long.sentence, long.word],
      },
    })
    const surfaces = [
      {
        open: () => lesson.open(`?item=${item.id}`),
        view: () => viewIn(pane(page, lang), lang),
      },
      {
        open: () => page.goto(`${lesson.url}/preview`),
        view: () => viewIn(page, lang),
      },
    ]

    for (const surface of surfaces) {
      // when the page is shown and each long match is paired
      await surface.open()
      const view = surface.view()
      await expect(itemsOf(view)).toHaveCount(6)
      const matches = [long.sentence, long.word]
      for (const [index, match] of matches.entries()) {
        await view
          .getByRole('button', {
            name: pairs[index].left,
            exact: true,
          })
          .press('Enter')
        await view
          .getByRole('button', { name: match, exact: true })
          .press('Enter')
      }

      // then each shows whole and wrapped beside its number, the lists stand side by side at
      // 1280 and stacked on a phone, and the page has no side scroll
      for (const [index, match] of matches.entries()) {
        await expectWholeBesideNumber(
          view.getByRole('button', {
            name: `${match}${text.pairSuffix.replace('{{number}}', String(index + 1))}`,
            exact: true,
          }),
          match,
          index + 1,
        )
      }
      await expectListsPlaced(
        view.getByRole('list', { name: text.itemsHeading, exact: true }),
        view.getByRole('list', { name: text.matchesHeading, exact: true }),
        run.width === 1280,
      )
      await noSideScroll(page)
    }
  })
}

// The focused input is in the window with its whole focus ring, under neither the sticky
// footer nor the tab bar.
async function expectRingClear(page: Page, input: Locator) {
  await expect(input).toBeFocused()
  await expect(input).toBeInViewport({ ratio: 1 })
  await settle(page)
  expect(await notHidden(input)).toBe(true)
  const ring = await input.evaluate((el) => {
    const style = getComputedStyle(el)
    const grow =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const box = el.getBoundingClientRect()
    return {
      style: style.outlineStyle,
      left: box.left - grow,
      right: box.right + grow,
      top: box.top - grow,
      bottom: box.bottom + grow,
      width: document.documentElement.clientWidth,
    }
  })
  expect(ring.style).toBe('solid')
  expect(ring.left).toBeGreaterThanOrEqual(0)
  expect(ring.right).toBeLessThanOrEqual(ring.width)
  expect(ring.top).toBeGreaterThanOrEqual(0)
  for (const bar of [
    pane(page).locator('footer'),
    page.getByRole('navigation', { name: en.rail.label }),
  ]) {
    // one pixel for a whole-pixel scroll position
    expect(ring.bottom).toBeLessThanOrEqual((await bar.boundingBox())!.y + 1)
  }
}

for (const run of ['Add extra item', 'Save'] as const) {
  test(`[web-item-matching/R8-S6] A focused extra input is clear of the sticky footer and the tab bar (after "${run}")`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(!phone, 'a phone run')
    // given an item with 9 extras at 360, in the second run with a blank tenth
    const lesson = await setup(page, playwright, baseURL)
    const item = await post(page, lesson.itemsPath, {
      type: 'matching',
      payload: {
        pairs: threePairs,
        extraRights: Array.from(
          { length: 9 },
          (_, index) => `extra ${index + 1}`,
        ),
      },
    })
    await lesson.open(`?item=${item.id}`)
    await expect(extraRows(page)).toHaveCount(9)
    // "Add extra item" at the lowest clear place, so the new input starts under the footer
    await addExtraButton(page).evaluate((el) =>
      el.scrollIntoView({ block: 'end' }),
    )

    // when the teacher presses "Add extra item"
    await addExtraButton(page).click()
    await expect(extraRows(page)).toHaveCount(10)

    if (run === 'Save') {
      // and, away from it, "Save" with only that last extra blank
      await page.evaluate(() => {
        ;(document.activeElement as HTMLElement).blur()
        window.scrollTo(0, 0)
      })
      await expect(extraInput(page, 10)).not.toBeInViewport()
      await saveButton(page).click()
      await expectMessage(
        extraInput(page, 10),
        en.items.matching.errors.extra.REQUIRED,
      )
    }

    // then the focused input is scrolled into view, clear of both bars, its ring whole
    await expectRingClear(page, extraInput(page, 10))
  })
}
