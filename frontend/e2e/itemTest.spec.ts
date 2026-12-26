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
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'

// The Multiple choice item type (web-item-test R1 and R2) against the real backend: the draft
// flow, the layout of the option rows, the limits the client does not check, the sticky
// footer. A run is 1280 CSS px wide on desktop-chromium and 360 on the two phone projects; a
// test that is for one kind says so in its first line. Keys are used only where a scenario
// asks for them (R1-S6, R3-S7): Tab, Shift+Tab, ArrowDown, Space, Enter and Escape, on native
// radios, checkboxes and buttons, which behave alike on Linux.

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
const backButton = (page: Page) =>
  page.getByRole('button', { name: 'Back: Greetings' })
const name = (template: string, values: Record<string, number | string>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, String(value)),
    template,
  )
const questionText = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: name(copy(lang).items.test.questionName, { number }),
    exact: true,
  })
const optionInput = (
  page: Page,
  question: number,
  number: number,
  lang: Lang = 'en',
) =>
  pane(page, lang).getByRole('textbox', {
    name: name(copy(lang).items.test.optionName, { question, number }),
    exact: true,
  })
const markOf = (
  page: Page,
  question: number,
  number: number,
  lang: Lang = 'en',
) =>
  pane(page, lang).getByLabel(
    name(copy(lang).items.test.markName, { question, number }),
    { exact: true },
  )
const blockOf = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('group', {
    name: name(copy(lang).items.test.questionHeading, { number }),
    exact: true,
  })
const addQuestion = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.test.addQuestion,
    exact: true,
  })
const addOption = (scope: Locator, lang: Lang = 'en') =>
  scope.getByRole('button', {
    name: copy(lang).items.test.addOption,
    exact: true,
  })
const removeOptions = (page: Page) =>
  pane(page).getByRole('button', {
    name: new RegExp(`^${en.items.test.removeOption}`),
  })

// getByRole reads U+00A0 in a name as a space; a RegExp given to it must too.
const spaced = (text: string) => text.replaceAll('\u00a0', ' ')

// "Add item", then the entry "Multiple choice" (or «Тест с вариантами»).
async function pickTest(page: Page, lang: Lang = 'en') {
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      name: new RegExp(spaced(copy(lang).items.types.test.full)),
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

async function expectClear(page: Page, locator: Locator) {
  expect(await notHidden(locator)).toBe(true)
  for (const overlap of (await coverage(page, locator)).overlaps)
    expect(overlap).toBeLessThanOrEqual(1)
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

const px = async (page: Page, token: string) =>
  parseFloat(await resolved(page, 'width', `var(${token})`))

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
      }))
  }, message)
  expect(found, message).toHaveLength(1)
  expect(found[0].role).toBeNull()
  expect(found[0].icons).toBe(1)
}

test('[web-item-test/R1-S14] A pick of "Multiple choice" opens the draft and the first Save creates the item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)

  // when the teacher activates "Multiple choice"
  await pickTest(page)

  // then no request was sent, the editor shows one question with two empty options, the two
  // counters, the no-correct line, "Remove question" and both "Remove option" disabled and the
  // muted preview line in place of the box
  await expect(questionText(page, 1)).toHaveValue('')
  await expect(optionInput(page, 1, 1)).toHaveValue('')
  await expect(optionInput(page, 1, 2)).toHaveValue('')
  await expect(optionInput(page, 1, 3)).toHaveCount(0)
  await expect(pane(page).getByText('Questions: 1 of 25')).toBeVisible()
  await expect(pane(page).getByText('Options: 2 of 10')).toBeVisible()
  await expect(
    pane(page).getByText(en.items.test.noCorrect, { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByRole('button', {
      name: name(en.items.test.removeQuestionFor, { number: 1 }),
    }),
  ).toBeDisabled()
  await expect(removeOptions(page)).toHaveCount(2)
  for (const remove of await removeOptions(page).all())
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
        name: 'Test, Not saved yet',
        exact: true,
      }),
    ).toBeVisible()
  }

  // when the question and the options are typed (a trailing space in option 1), option 1 is
  // marked and "Save" is pressed once
  await questionText(page, 1).fill('Which word is a verb?')
  await optionInput(page, 1, 1).fill('run ')
  await optionInput(page, 1, 2).fill('table')
  await markOf(page, 1, 1).check()
  expect(writes(sent)).toEqual([])
  const [response] = await Promise.all([
    postItem(page),
    saveButton(page).click(),
  ])

  // then exactly one POST was sent, with that body and no title key, the trailing space kept
  const posts = writes(sent)
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON()).toEqual({
    type: 'test',
    payload: {
      questions: [
        {
          text: 'Which word is a verb?',
          multiple: false,
          options: [
            { text: 'run ', correct: true },
            { text: 'table', correct: false },
          ],
        },
      ],
      unchecked: false,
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
      name: en.items.types.test.full,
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
      name: 'Test, Which word is a verb?',
      exact: true,
    }),
  ).toBeVisible()
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as { id: string | number }[]
  expect(listed.map((item) => item.id)).toEqual([created.id])
  expect(writes(sent)).toHaveLength(1)
})

test('[web-item-test/R1-S15] Discarding an edited test draft sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and edited with text in the question
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickTest(page)
  const sent = recordRequests(page)
  await questionText(page, 1).fill('Which word is a verb?')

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

// ---- The layout of the option rows (R1-S3) ----

const hundred = 'a'.repeat(100)
const layoutItem = {
  questions: [
    {
      text: 'Which word is a verb?',
      multiple: false,
      options: [
        { text: 'run', correct: true },
        { text: hundred, correct: false },
        { text: 'table', correct: false },
      ],
    },
    {
      text: 'Pick the colours',
      multiple: true,
      options: [
        { text: 'red', correct: true },
        { text: 'blue', correct: true },
      ],
    },
  ],
}

// The four runs of R1-S3: 1280 and 360 in en, 360 in ru, and 1600 on desktop (the two-column
// editor with the tree shown).
const layoutRuns = [
  { name: 'at 1280', lang: 'en', width: 1280, desktop: true },
  { name: 'at 360', lang: 'en', width: 360, desktop: false },
  { name: 'at 360 in ru', lang: 'ru', width: 360, desktop: false },
  {
    name: 'at 1600 in the two-column editor',
    lang: 'en',
    width: 1600,
    desktop: true,
  },
] as const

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

// The left edge of the text of an element (not of its box).
const textLeft = (locator: Locator) =>
  locator.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect().left
  })

// The box of the ring of a focused control, grown by the outline width and offset, and the
// boxes of `others` read right after the focus (which may scroll the page).
async function ringOf(
  control: Locator,
  others: Locator[],
): Promise<{ ring: Rect & { style: string }; others: Rect[] }> {
  await control.page().keyboard.press('Shift')
  await control.focus()
  const ring = await control.evaluate((el) => {
    const style = getComputedStyle(el)
    const grow =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const r = el.getBoundingClientRect()
    return {
      x: r.x - grow,
      y: r.y - grow,
      width: r.width + 2 * grow,
      height: r.height + 2 * grow,
      style: style.outlineStyle,
    }
  })
  return { ring, others: await Promise.all(others.map((each) => rectOf(each))) }
}

const touches = (a: Rect, b: Rect) =>
  a.x < right(b) && right(a) > b.x && a.y < bottom(b) && bottom(a) > b.y

function expectComplete(ring: Rect & { style: string }, width: number) {
  expect(ring.style).not.toBe('none')
  expect(ring.x).toBeGreaterThanOrEqual(0)
  expect(right(ring)).toBeLessThanOrEqual(width)
}

for (const run of layoutRuns) {
  test(`[web-item-test/R1-S3] The option rows are one line ${run.name}, and the focus rings touch no neighbour`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    const lang: Lang = run.lang
    const text = copy(lang).items.test
    // given a test item of two questions in which one option holds a word of 100 letters
    const lesson = await setup(page, playwright, baseURL, lang, run.width)
    const item = await post(page, lesson.itemsPath, {
      type: 'test',
      payload: layoutItem,
    })
    await lesson.open(`?item=${item.id}`)
    await expect(optionInput(page, 1, 3, lang)).toBeVisible()
    await settle(page)

    const space = {
      inline: await px(page, '--space-inline'),
      group: await px(page, '--space-group'),
      button: await px(page, '--space-button-gap'),
      section: await px(page, '--space-section'),
      border: await px(page, '--border-width'),
      icon: await px(page, '--icon-size'),
      action: await px(page, '--row-action-size'),
      control: await px(page, '--control-height'),
    }
    const coarse = await page.evaluate(
      () => window.matchMedia('(pointer: coarse)').matches,
    )
    const accent = await resolved(page, 'color', 'var(--color-accent)')

    // the group and the options lists may shrink below a 100-letter word
    await expect(
      pane(page, lang).getByRole('group', { name: text.label, exact: true }),
    ).toHaveCSS('min-inline-size', '0px')
    // no container query reaches the option rows
    expect(
      await page.evaluate(() => {
        const used = new Set<string>()
        for (const el of document.querySelectorAll(
          'fieldset ul > li, fieldset ul, fieldset ul > li ~ *, fieldset ul > li > *',
        )) {
          for (const each of [
            el,
            el.parentElement!,
            el.parentElement!.firstElementChild!,
          ])
            for (const name of each.classList) used.add(name)
        }
        const found: string[] = []
        for (const sheet of document.styleSheets) {
          let rules: CSSRuleList
          try {
            rules = sheet.cssRules
          } catch {
            continue
          }
          for (const rule of rules) {
            if (
              rule.constructor.name === 'CSSContainerRule' &&
              [...used].some((name) => rule.cssText.includes(`.${name}`))
            )
              found.push(rule.cssText.slice(0, 60))
          }
        }
        return found
      }),
    ).toEqual([])

    for (const number of [1, 2]) {
      const block = blockOf(page, number, lang)
      const rows = block.locator('ul > li')
      const list = rows.first().locator('xpath=ancestor::ul[1]')
      const grid = list.locator('xpath=..')
      const count = layoutItem.questions[number - 1].options.length
      await expect(rows).toHaveCount(count)

      // the options list is one grid of three tracks, the heading row and the rows are its
      // subgrids, each with the gap of its own, and the list can shrink
      await expect(grid).toHaveCSS('display', 'grid')
      await expect(grid).toHaveCSS('min-inline-size', '0px')
      await expect(grid).toHaveCSS('column-gap', `${space.inline}px`)
      const tracks = (
        await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns)
      )
        .split(' ')
        .map(parseFloat)
      expect(tracks).toHaveLength(3)
      const headings = grid.locator('[aria-hidden="true"]').first()
      for (const each of [headings, list, rows.first()]) {
        await expect(each).toHaveCSS('display', 'grid')
        await expect(each).toHaveCSS('column-gap', `${space.inline}px`)
      }
      const gridBox = await rectOf(grid)
      const markHeading = block.getByText(text.correctHeading, { exact: true })
      const optionHeading = block.getByText(text.optionHeading, { exact: true })
      await expect(markHeading).toBeVisible()
      await expect(optionHeading).toBeVisible()

      let widest = 0
      for (let at = 1; at <= count; at++) {
        const row = rows.nth(at - 1)
        const mark = markOf(page, number, at, lang)
        const label = mark.locator('xpath=..')
        const input = optionInput(page, number, at, lang)
        const remove = row.getByRole('button')
        const [markBox, labelBox, inputBox, removeBox, rowBox] =
          await Promise.all(
            [mark, label, input, remove, row].map((each) => rectOf(each)),
          )
        // one line: the three controls on one centre line, the row no higher than the tallest
        near(centreY(labelBox), centreY(inputBox))
        near(centreY(removeBox), centreY(inputBox))
        expect(rowBox.height).toBeLessThanOrEqual(
          Math.max(labelBox.height, inputBox.height, removeBox.height) + 1,
        )
        // the tracks: the input takes the rest and the gap is --space-inline
        near(inputBox.x, gridBox.x + tracks[0] + space.inline)
        near(inputBox.width, tracks[1])
        near(right(inputBox) + space.inline, removeBox.x)
        expect(inputBox.x - right(labelBox)).toBeGreaterThanOrEqual(
          space.inline - 1,
        )
        widest = widest === 0 ? inputBox.width : widest
        near(inputBox.width, widest)
        // the label is one hit target of --row-action-size, the box has the icon size
        expect(labelBox.width).toBeGreaterThanOrEqual(space.action - 0.5)
        expect(labelBox.height).toBeGreaterThanOrEqual(space.action - 0.5)
        near(markBox.width, space.icon, 0.5)
        near(markBox.height, space.icon, 0.5)
        near(centreY(markBox), centreY(labelBox))
        near(markBox.x - labelBox.x, (space.action - space.icon) / 2, 0.5)
        expect(
          await mark.evaluate((el) => getComputedStyle(el).accentColor),
        ).toBe(accent)
        expect(removeBox.height).toBeGreaterThanOrEqual(
          (coarse ? space.control : space.action) - 0.5,
        )
        // the headings stand over what they name
        near(await textLeft(markHeading), markBox.x)
        near(
          await textLeft(optionHeading),
          inputBox.x + space.group + space.border,
        )
      }
      // a long word is scrolled inside its input and widens nothing
      if (number === 1) {
        expect(
          await optionInput(page, 1, 2, lang).evaluate(
            (el) => el.scrollWidth - el.clientWidth,
          ),
        ).toBeGreaterThan(0)
      }

      // "Several answers are correct": a label of the same kind, the box centred on the first
      // line of its text
      const several = block.getByLabel(text.multiple, { exact: true })
      const severalLabel = several.locator('xpath=..')
      const severalBox = await rectOf(several)
      const severalLabelBox = await rectOf(severalLabel)
      expect(severalLabelBox.height).toBeGreaterThanOrEqual(space.action - 0.5)
      near(severalBox.width, space.icon, 0.5)
      near(
        severalBox.x - severalLabelBox.x,
        (space.action - space.icon) / 2,
        0.5,
      )
      const firstLine = await severalLabel.evaluate((el) => {
        const span = el.querySelector('span')!
        const range = document.createRange()
        range.selectNodeContents(span)
        const line = range.getClientRects()[0]
        return line.y + line.height / 2
      })
      near(centreY(severalBox), firstLine)
      expect(
        await several.evaluate((el) => getComputedStyle(el).accentColor),
      ).toBe(accent)

      // the buttons of the head are at least a control high and do not touch each other
      const head = block.getByRole('heading', { level: 3 }).locator('xpath=..')
      const buttons = await head.getByRole('button').evaluateAll((all) =>
        all.map((el) => {
          const r = el.getBoundingClientRect()
          return { x: r.x, y: r.y, width: r.width, height: r.height }
        }),
      )
      expect(buttons).toHaveLength(3)
      for (const [at, box] of buttons.entries()) {
        expect(box.height).toBeGreaterThanOrEqual(space.control - 0.5)
        if (at === 0) continue
        const before = buttons[at - 1]
        if (Math.abs(centreY(before) - centreY(box)) < 2)
          near(box.x - right(before), space.button)
        else
          expect(box.y - bottom(before)).toBeGreaterThanOrEqual(
            space.inline - 1,
          )
      }
      const headBox = await rectOf(head)
      const textArea = await rectOf(questionText(page, number, lang))
      expect(textArea.y).toBeGreaterThan(bottom(headBox))

      // "Add option", "Clear correct option" and the counter
      const add = await rectOf(addOption(block, lang))
      const counter = await rectOf(block.getByText(/\d+ \D+ \d+/).last())
      const clear = block.getByRole('button', {
        name: text.clearCorrect,
        exact: true,
      })
      if (number === 1) {
        const clearBox = await rectOf(clear)
        // a word button is at least a control high on touch, like the others
        if (coarse)
          expect(clearBox.height).toBeGreaterThanOrEqual(space.control - 0.5)
        // side by side, or wrapped under "Add option" a line gap away
        if (Math.abs(centreY(clearBox) - centreY(add)) < 2)
          near(clearBox.x - right(add), space.button)
        else near(clearBox.y - bottom(add), space.inline)
        if (Math.abs(centreY(counter) - centreY(clearBox)) < 4)
          near(counter.x - right(clearBox), space.group)
        else expect(counter.y).toBeGreaterThan(bottom(clearBox))
      } else {
        // checkboxes: no "Clear correct option"
        await expect(clear).toHaveCount(0)
      }
      expect(textArea.height).toBeGreaterThan(0)

      // the questions are told apart by a divider
      if (number === 2) {
        const li = block.locator('xpath=..')
        await expect(li).toHaveCSS('border-top-width', `${space.border}px`)
        await expect(li).toHaveCSS(
          'border-top-color',
          await resolved(page, 'border-top-color', 'var(--color-divider)'),
        )
        await expect(li).toHaveCSS('padding-top', `${space.section}px`)
      }
    }

    // the focus rings: a mark, Remove and "Clear correct option" touch no neighbour
    const block = blockOf(page, 1, lang)
    const rows = block.locator('ul > li')
    const input = optionInput(page, 1, 1, lang)
    const counter = block.getByText(/\d+ \D+ \d+/).last()
    const mark = await ringOf(markOf(page, 1, 1, lang), [
      rows.first(),
      markOf(page, 1, 1, lang).locator('xpath=..'),
      input,
    ])
    expectComplete(mark.ring, run.width)
    const [row, labelBox, inputBox] = mark.others
    expect(touches(mark.ring, inputBox)).toBe(false)
    expect(mark.ring.x).toBeGreaterThanOrEqual(labelBox.x - 0.5)
    expect(right(mark.ring)).toBeLessThanOrEqual(right(labelBox) + 0.5)
    expect(mark.ring.y).toBeGreaterThanOrEqual(row.y - 0.5)
    const remove = await ringOf(rows.first().getByRole('button'), [input])
    expectComplete(remove.ring, run.width)
    expect(touches(remove.ring, remove.others[0])).toBe(false)
    const clear = await ringOf(
      block.getByRole('button', { name: text.clearCorrect, exact: true }),
      [addOption(block, lang), counter],
    )
    expectComplete(clear.ring, run.width)
    for (const other of clear.others)
      expect(touches(clear.ring, other)).toBe(false)

    // a click near each corner of a mark (inside its rounded corner) and on "Several answers are correct" changes it: no dead zone
    for (const [at, corner] of [
      [2, 'top left'],
      [3, 'bottom right'],
    ] as const) {
      const label = markOf(page, 1, at, lang).locator('xpath=..')
      const box = await rectOf(label)
      await label.click({
        position:
          corner === 'top left'
            ? { x: 4, y: 4 }
            : { x: box.width - 4, y: box.height - 4 },
      })
      await expect(markOf(page, 1, at, lang)).toBeChecked()
      await expect(markOf(page, 1, 1, lang)).not.toBeChecked()
    }
    const several = blockOf(page, 1, lang).getByLabel(text.multiple, {
      exact: true,
    })
    const severalLabel = several.locator('xpath=..')
    const severalBox = await rectOf(severalLabel)
    await severalLabel.click({ position: { x: 4, y: 4 } })
    await expect(several).toBeChecked()
    await severalLabel.click({
      position: { x: severalBox.width - 4, y: severalBox.height - 4 },
    })
    await expect(several).not.toBeChecked()

    // with messages shown (a blank input, and a repeat of "run") the mark and Remove stay on
    // the line of their input, not of the input with its message under it
    await optionInput(page, 1, 3, lang).fill('')
    await optionInput(page, 1, 2, lang).fill('run')
    await saveButton(page, lang).click()
    await expectMessage(
      optionInput(page, 1, 3, lang),
      text.errors.option.REQUIRED,
    )
    await expect(optionInput(page, 1, 2, lang)).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await settle(page)
    for (const at of [1, 2, 3]) {
      const row = blockOf(page, 1, lang)
        .locator('ul > li')
        .nth(at - 1)
      const [labelBox, inputBox, removeBox, rowBox] = await Promise.all(
        [
          markOf(page, 1, at, lang).locator('xpath=..'),
          optionInput(page, 1, at, lang),
          row.getByRole('button'),
          row,
        ].map((each) => rectOf(each)),
      )
      near(centreY(labelBox), centreY(inputBox))
      near(centreY(removeBox), centreY(inputBox))
      expect(rowBox.height).toBeGreaterThanOrEqual(inputBox.height - 1)
    }
    const messageRow = blockOf(page, 1, lang).locator('ul > li').nth(2)
    expect(
      (await rectOf(messageRow)).height,
      'the row with a message is taller than its input',
    ).toBeGreaterThan(space.control + 4)

    await noSideScroll(page)
  })
}

// ---- The keys (R1-S6) ----

test('[web-item-test/R1-S6] A radio group is one Tab stop and ArrowDown moves the mark once', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run: the keys')
  // given an item whose question 1 has three options and none marked, and question 2 has three
  // and the third marked
  const lesson = await setup(page, playwright, baseURL)
  const option = (text: string, correct = false) => ({ text, correct })
  const item = await post(page, lesson.itemsPath, {
    type: 'test',
    payload: {
      questions: [
        {
          text: 'One',
          multiple: false,
          options: [option('red'), option('table'), option('blue')],
        },
        {
          text: 'Two',
          multiple: false,
          options: [option('red'), option('table'), option('blue', true)],
        },
        {
          text: 'Three',
          multiple: true,
          options: [option('red', true), option('table'), option('blue', true)],
        },
      ],
    },
  })
  await lesson.open(`?item=${item.id}`)
  await expect(optionInput(page, 2, 3)).toBeVisible()
  const tab = tabKey(browserName)
  const sent = recordRequests(page)
  await page.evaluate(() => {
    const w = window as unknown as { changes: string[] }
    w.changes = []
    document.addEventListener(
      'change',
      (event) =>
        w.changes.push((event.target as HTMLInputElement).ariaLabel ?? ''),
      true,
    )
  })

  // when Tab goes from "Several answers are correct" of question 1 into its marks
  const several = (number: number) =>
    blockOf(page, number).getByLabel(en.items.test.multiple, { exact: true })
  await several(1).focus()
  await page.keyboard.press(tab)

  // then the first radio is the stop (none is marked), and the next stops are the input and
  // Remove of option 1, then the input of option 2: the other radios are no stops
  await expect(markOf(page, 1, 1)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(optionInput(page, 1, 1)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(
    blockOf(page, 1).locator('ul > li').first().getByRole('button'),
  ).toBeFocused()
  await page.keyboard.press(tab)
  await expect(optionInput(page, 1, 2)).toBeFocused()

  // and in question 2 the marked radio is the stop: after Remove of option 2 the next stop
  // is the third radio, and the first and second radios were no stops on the way
  await blockOf(page, 2).locator('ul > li').nth(1).getByRole('button').focus()
  await page.keyboard.press(tab)
  await expect(markOf(page, 2, 3)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(optionInput(page, 2, 3)).toBeFocused()

  // and a checkbox mark is one Tab stop of its own: after Remove of option 1 the next stop is
  // the mark of option 2, then its input
  await blockOf(page, 3).locator('ul > li').first().getByRole('button').focus()
  await page.keyboard.press(tab)
  await expect(markOf(page, 3, 2)).toBeFocused()
  await expect(markOf(page, 3, 2)).toHaveAttribute('type', 'checkbox')
  await page.keyboard.press(tab)
  await expect(optionInput(page, 3, 2)).toBeFocused()
  await page.keyboard.press(tab)
  await page.keyboard.press(tab)
  await expect(markOf(page, 3, 3)).toBeFocused()

  // and ArrowDown on the first radio of question 1 moves the mark to option 2, with one change
  await markOf(page, 1, 1).focus()
  await page.keyboard.press('ArrowDown')
  await expect(markOf(page, 1, 2)).toBeChecked()
  await expect(markOf(page, 1, 2)).toBeFocused()
  await expect(markOf(page, 1, 1)).not.toBeChecked()
  await expect(markOf(page, 1, 3)).not.toBeChecked()
  expect(
    await page.evaluate(
      () => (window as unknown as { changes: string[] }).changes,
    ),
  ).toEqual([name(en.items.test.markName, { question: 1, number: 2 })])
  // and question 2 kept its mark; no request was sent
  await expect(markOf(page, 2, 3)).toBeChecked()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
})

// ---- "Add option" and "Add question" (R1-S10) ----

test('[web-item-test/R1-S10] "Add option" and "Add question" append a block and put focus on its first field', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved item with two questions (the first with three options), the page scrolled to
  // the end of the list
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'test',
    payload: layoutItem,
  })
  await lesson.open(`?item=${item.id}`)
  await expect(optionInput(page, 1, 3)).toBeVisible()
  await addQuestion(page).scrollIntoViewIfNeeded()
  const sent = recordRequests(page)

  // when the teacher presses "Add option" of question 1
  await addOption(blockOf(page, 1)).scrollIntoViewIfNeeded()
  await addOption(blockOf(page, 1)).click()

  // then a fourth option is appended last in question 1, empty and unmarked, the counter reads
  // 4 of 10 and focus is on its input
  await expect(optionInput(page, 1, 4)).toHaveValue('')
  await expect(optionInput(page, 1, 4)).toBeFocused()
  await expect(markOf(page, 1, 4)).not.toBeChecked()
  await expect(blockOf(page, 1).getByText('Options: 4 of 10')).toBeVisible()
  await expect(optionInput(page, 1, 5)).toHaveCount(0)
  await expect(optionInput(page, 1, 4)).toBeInViewport({ ratio: 1 })
  await expectClear(page, optionInput(page, 1, 4))

  // and, when "Add question" is pressed, a third question with an empty text area, two empty
  // options and `multiple` off, the counter 3 of 25 and focus on its text area
  await addQuestion(page).scrollIntoViewIfNeeded()
  await addQuestion(page).click()
  await expect(
    pane(page).getByRole('heading', {
      level: 3,
      name: name(en.items.test.questionHeading, { number: 3 }),
    }),
  ).toBeVisible()
  await expect(questionText(page, 3)).toHaveValue('')
  await expect(questionText(page, 3)).toBeFocused()
  await expect(optionInput(page, 3, 1)).toHaveValue('')
  await expect(optionInput(page, 3, 2)).toHaveValue('')
  await expect(optionInput(page, 3, 3)).toHaveCount(0)
  await expect(
    blockOf(page, 3).getByLabel(en.items.test.multiple, { exact: true }),
  ).not.toBeChecked()
  await expect(pane(page).getByText('Questions: 3 of 25')).toBeVisible()

  // and the new block is in the window, its text area clear of the sticky footer and the tab
  // bar, and no request was sent
  await expect(questionText(page, 3)).toBeInViewport({ ratio: 1 })
  await expectClear(page, questionText(page, 3))
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  await noSideScroll(page)
})

// ---- The check and the backend's limits (R2-S1, R2-S9, R2-S12) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-test/R2-S1] The first Save of an untouched draft stops at the check, a message under each blank input (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open and untouched
    const lesson = await setup(page, playwright, baseURL, lang)
    await lesson.open()
    await pickTest(page, lang)
    const sent = recordRequests(page)

    // when the teacher presses "Save"
    await saveButton(page, lang).click()

    // then no request is sent and each of the three inputs shows its message
    const errors = copy(lang).items.test.errors
    await expectMessage(questionText(page, 1, lang), errors.text.REQUIRED)
    await expectMessage(optionInput(page, 1, 1, lang), errors.option.REQUIRED)
    await expectMessage(optionInput(page, 1, 2, lang), errors.option.REQUIRED)
    await settle(page)
    expect(sent.map((request) => request.url())).toEqual([])
    await expect(pane(page, lang).locator('[aria-invalid="true"]')).toHaveCount(
      3,
    )

    // and focus is on the text area of question 1, no banner, "Save" is enabled with its label
    // and the note is as before
    await expect(questionText(page, 1, lang)).toBeFocused()
    await expect(pane(page, lang).getByRole('alert')).toHaveCount(0)
    await expect(saveButton(page, lang)).toBeEnabled()
    await expect(
      pane(page, lang).getByText(copy(lang).items.draft.notSaved, {
        exact: true,
      }),
    ).toBeVisible()

    // and Enter in an option's input submits the form: the same check runs, with the typed
    // text it leaves that input unmarked, and still no request is sent
    await optionInput(page, 1, 1, lang).fill('x')
    await optionInput(page, 1, 1, lang).press('Enter')
    await expect(optionInput(page, 1, 1, lang)).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expect(optionInput(page, 1, 2, lang)).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expectMessage(questionText(page, 1, lang), errors.text.REQUIRED)

    // and Enter in the text area is a line break and submits nothing
    await questionText(page, 1, lang).press('Enter')
    await expect(questionText(page, 1, lang)).toHaveValue('\n')
    await settle(page)
    expect(sent.map((request) => request.url())).toEqual([])
  })
}

// One limit the client does not check: the filling, the backend's answer, the message.
const limitCases = [
  {
    name: 'a question of 501 letters',
    question: 'a'.repeat(501),
    options: ['x', 'y'],
    errors: [{ field: 'payload.questions[0].text', code: 'TOO_LONG' }],
    marked: ['text'],
  },
  {
    name: 'an option of 101 letters',
    question: 'Q',
    options: ['a'.repeat(101), 'y'],
    errors: [
      { field: 'payload.questions[0].options[0].text', code: 'TOO_LONG' },
    ],
    marked: [1],
  },
  {
    name: 'two equal options of 101 letters',
    question: 'Q',
    options: ['a'.repeat(101), 'a'.repeat(101)],
    errors: [
      { field: 'payload.questions[0].options[0].text', code: 'TOO_LONG' },
      { field: 'payload.questions[0].options[1].text', code: 'TOO_LONG' },
    ],
    marked: [1, 2],
  },
  {
    name: 'an option of 101 Cyrillic letters',
    question: 'Q',
    options: ['я'.repeat(101), 'y'],
    errors: [
      { field: 'payload.questions[0].options[0].text', code: 'TOO_LONG' },
    ],
    marked: [1],
  },
] as const

for (const limit of limitCases) {
  test(`[web-item-test/R2-S9] A limit the client does not check comes back from the real backend: ${limit.name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open with the filling
    const lesson = await setup(page, playwright, baseURL)
    await lesson.open()
    await pickTest(page)
    const sent = recordRequests(page)
    await questionText(page, 1).fill(limit.question)
    await optionInput(page, 1, 1).fill(limit.options[0])
    await optionInput(page, 1, 2).fill(limit.options[1])
    // all the letters are in the field: it has no maxlength
    for (const field of [
      questionText(page, 1),
      optionInput(page, 1, 1),
      optionInput(page, 1, 2),
    ]) {
      await expect(field).not.toHaveAttribute('maxlength', /.*/)
    }
    await expect(questionText(page, 1)).toHaveValue(limit.question)
    await expect(optionInput(page, 1, 1)).toHaveValue(limit.options[0])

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

    // and the message shows under the field of its question or option, which is marked and
    // focused; the typed text stays, no banner, no row with an id
    const fields = limit.marked.map((which) =>
      which === 'text' ? questionText(page, 1) : optionInput(page, 1, which),
    )
    for (const [at, which] of limit.marked.entries()) {
      await expectMessage(
        fields[at],
        which === 'text'
          ? en.items.test.errors.text.TOO_LONG.replace('{{max}}', '500')
          : en.items.test.errors.option.TOO_LONG.replace('{{max}}', '100'),
      )
    }
    await expect(pane(page).locator('[aria-invalid="true"]')).toHaveCount(
      limit.marked.length,
    )
    await expect(fields[0]).toBeFocused()
    await expect(pane(page).getByRole('alert')).toHaveCount(0)
    await expect(questionText(page, 1)).toHaveValue(limit.question)
    await expect(optionInput(page, 1, 1)).toHaveValue(limit.options[0])
    await expect(optionInput(page, 1, 2)).toHaveValue(limit.options[1])
    await expect(page).toHaveURL(/\?item=new$/)
    const listed = (await (
      await page.request.get(`/api/${lesson.itemsPath}`)
    ).json()) as unknown[]
    expect(listed).toEqual([])

    // and the message wraps inside its block, the page has no side scroll and the focused
    // field is clear of the sticky footer and the tab bar
    const box = await fields[0].evaluate((el) => {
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
    expect(box.right).toBeLessThanOrEqual(box.viewport)
    expect(box.clipped).toBeLessThanOrEqual(0)
    if (phone) expect(box.lines).toBeGreaterThan(1.5)
    await noSideScroll(page)
    await expectClear(page, fields[0])
  })
}

test('[web-item-test/R2-S12] Twenty-five blank questions keep the footer reachable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a test draft brought to 25 questions by "Add question"
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickTest(page)
  for (let count = 1; count < 25; count++) await addQuestion(page).click()
  await expect(
    pane(page).getByRole('heading', { level: 3, name: /^Question \d+$/ }),
  ).toHaveCount(25)
  await expect(pane(page).getByText('Questions: 25 of 25')).toBeVisible()
  await expect(addQuestion(page)).toBeDisabled()
  const sent = recordRequests(page)

  // when the teacher presses "Save"
  await saveButton(page).click()

  // then 75 messages stand under the 75 inputs, no banner, focus on the text area of question 1
  await expect(
    pane(page).getByText(en.items.test.errors.text.REQUIRED, { exact: true }),
  ).toHaveCount(25)
  await expect(
    pane(page).getByText(en.items.test.errors.option.REQUIRED, {
      exact: true,
    }),
  ).toHaveCount(50)
  await expect(pane(page).locator('[aria-invalid="true"]')).toHaveCount(75)
  await expect(pane(page).getByRole('alert')).toHaveCount(0)
  await expect(questionText(page, 1)).toBeFocused()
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
  await expect(questionText(page, 1)).toBeInViewport({ ratio: 1 })
  await expectClear(page, questionText(page, 1))
  // the last input scrolled to is clear of both too
  const last = optionInput(page, 25, 2)
  await last.scrollIntoViewIfNeeded()
  await last.focus()
  await expect(last).toBeInViewport({ ratio: 1 })
  await expectClear(page, last)
})

// ---- The View: the radio groups, the look and the layout of the rows, the keys (group 6) ----

// The box of "How students see it" in the editor, and the View in it or on a page.
const previewOf = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('heading', { name: copy(lang).items.editor.preview.heading })
    .locator('xpath=../..')
// A question of the View: a fieldset with its legend, its hint and its list (not the editor's).
const fieldsetsOf = (scope: Locator | Page) =>
  scope.locator('fieldset:has(> legend + p + ul)')
const viewIn = (scope: Locator | Page) =>
  fieldsetsOf(scope).first().locator('xpath=..')
const rowsOf = (scope: Locator | Page) =>
  fieldsetsOf(scope).locator('ul > li > label')

const option = (text: string, correct = false) => ({ text, correct })
// The item of R3-S1: two radio questions around a checkbox question.
const viewItem = {
  questions: [
    {
      text: 'Which word is a verb?',
      multiple: false,
      options: [option('run', true), option('table'), option('blue')],
    },
    {
      text: 'Pick the colours',
      multiple: true,
      options: [option('red', true), option('dog'), option('blue', true)],
    },
    {
      text: 'Say hello',
      multiple: false,
      options: [option('hi', true), option('bye')],
    },
  ],
}

const lessonPreview = (lesson: { url: string }) => `${lesson.url}/preview`

test('[web-item-test/R3-S3] Radio groups never merge, in one View or between Views on the lesson preview page', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two items of the type test on one lesson, each with two radio questions
  const lesson = await setup(page, playwright, baseURL)
  const twoRadios = (first: string[], second: string[]) => ({
    questions: [first, second].map((texts, at) => ({
      text: `Question ${at + 1}`,
      multiple: false,
      options: texts.map((text) => option(text, text === texts[0])),
    })),
  })
  await post(page, lesson.itemsPath, {
    type: 'test',
    payload: twoRadios(['run', 'jump'], ['table', 'chair']),
  })
  await post(page, lesson.itemsPath, {
    type: 'test',
    payload: twoRadios(['walk', 'swim'], ['cup', 'plate']),
  })
  await page.goto(lessonPreview(lesson))
  await expect(fieldsetsOf(page)).toHaveCount(4)
  const sets = fieldsetsOf(page)
  const radio = (set: number, text: string) =>
    sets.nth(set).getByRole('radio', { name: text, exact: true })
  const names = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('fieldset input[type="radio"]')].map(
        (el) => (el as HTMLInputElement).name,
      ),
    )
  const before = await names()

  // when the teacher picks "run" in question 1 of the first item, "walk" in question 1 of the
  // second, then "table" in question 2 of the first
  await radio(0, 'run').check()
  await radio(2, 'walk').check()
  await radio(1, 'table').check()

  // then each of the four groups has its own name, shared by its two radios
  expect(before).toHaveLength(8)
  const groups = [0, 1, 2, 3].map((set) => before.slice(set * 2, set * 2 + 2))
  for (const group of groups) {
    expect(group[0]).not.toBe('')
    expect(group[1]).toBe(group[0])
  }
  expect(new Set(groups.map((group) => group[0])).size).toBe(4)
  // and every pick stays checked in its own group, no pick unchecked another group's radio
  await expect(radio(0, 'run')).toBeChecked()
  await expect(radio(0, 'jump')).not.toBeChecked()
  await expect(radio(1, 'table')).toBeChecked()
  await expect(radio(1, 'chair')).not.toBeChecked()
  await expect(radio(2, 'walk')).toBeChecked()
  await expect(radio(2, 'swim')).not.toBeChecked()
  await expect(radio(3, 'cup')).not.toBeChecked()
  await expect(radio(3, 'plate')).not.toBeChecked()
  // and the names hint at no right answer and do not change after the picks (re-renders)
  expect(await names()).toEqual(before)
  for (const each of before) {
    expect(each).not.toMatch(/correct|right|answer/i)
    for (const text of ['run', 'jump', 'table', 'chair', 'walk', 'swim'])
      expect(each).not.toContain(text)
  }
})

// A pointer-less look at a row: the box of the native input, of the text and of the row.
const rowLook = (row: Locator) =>
  row.evaluate((el) => {
    const input = el.querySelector('input')!.getBoundingClientRect()
    const span = el.querySelector('span')!
    const range = document.createRange()
    range.selectNodeContents(span)
    const text = range.getBoundingClientRect()
    const line = range.getClientRects()[0]
    const box = el.getBoundingClientRect()
    return {
      row: { x: box.x, y: box.y, width: box.width, height: box.height },
      input: {
        x: input.x,
        y: input.y,
        width: input.width,
        height: input.height,
      },
      textLeft: text.left,
      firstLineCentre: line.y + line.height / 2,
    }
  })

// Whether the ring of `control` is clipped by an ancestor that clips sideways.
const ringClipped = (control: Locator) =>
  control.evaluate((el) => {
    const style = getComputedStyle(el)
    const grow =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const r = el.getBoundingClientRect()
    const problems: string[] = []
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p)
      const b = p.getBoundingClientRect()
      if (s.overflowX !== 'visible' || s.clipPath !== 'none') {
        if (
          r.left - grow < b.left + p.clientLeft - 0.5 ||
          r.right + grow > b.left + p.clientLeft + p.clientWidth + 0.5
        )
          problems.push(`${p.tagName}.${p.className}`)
      }
    }
    return problems
  })

test('[web-item-test/R3-S5] The look of an option row: idle, hover, checked and focused', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run at 1280')
  // given the View in the preview at 1280 with one radio checked, one checkbox checked and
  // the others idle
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'test',
    payload: viewItem,
  })
  await lesson.open(`?item=${item.id}`)
  const rows = rowsOf(previewOf(page))
  await expect(rows).toHaveCount(8)
  await settle(page)
  const color = (token: string) => resolved(page, 'color', `var(${token})`)
  const length = (token: string) => px(page, token)
  const space = {
    group: await length('--space-group'),
    inline: await length('--space-inline'),
    border: await length('--border-width'),
    strong: await length('--border-width-strong'),
    control: await length('--control-height'),
    reading: await length('--text-reading'),
    icon: await length('--icon-size'),
    radius: await length('--radius'),
  }
  const idle = rows.nth(1)
  const idleLookBefore = await rowLook(idle)

  // when one radio and one checkbox are checked
  await rows.nth(0).click()
  await rows.nth(3).click()
  await expect(rows.nth(0).locator('input')).toBeChecked()
  await expect(rows.nth(3).locator('input')).toBeChecked()

  // then an idle row has the surface fill, the plain border, the radius, the reading text, the
  // minimum height, the padding and touch-action
  const border = await color('--color-control-border')
  await expect(idle).toHaveCSS(
    'background-color',
    await resolved(page, 'background-color', 'var(--color-surface)'),
  )
  for (const side of ['top', 'right', 'bottom', 'left']) {
    await expect(idle).toHaveCSS(`border-${side}-width`, `${space.border}px`)
    await expect(idle).toHaveCSS(`border-${side}-style`, 'solid')
    await expect(idle).toHaveCSS(`border-${side}-color`, border)
    await expect(idle).toHaveCSS(`padding-${side}`, `${space.group}px`)
  }
  await expect(idle).toHaveCSS('border-top-left-radius', `${space.radius}px`)
  await expect(idle).toHaveCSS('font-size', `${space.reading}px`)
  await expect(idle).toHaveCSS('color', await color('--color-text'))
  await expect(idle).toHaveCSS('min-height', `${space.control}px`)
  await expect(idle).toHaveCSS('touch-action', 'manipulation')
  // the native input is inset like text, --space-inline from the text, in the accent
  const idleLook = await rowLook(idle)
  near(idleLook.input.x - idleLook.row.x, space.border + space.group, 0.5)
  near(idleLook.textLeft - right(idleLook.input), space.inline, 0.5)
  near(idleLook.input.width, space.icon, 0.5)
  near(centreY(idleLook.input), idleLook.firstLineCentre)
  expect(
    await idle
      .locator('input')
      .evaluate((el) => getComputedStyle(el).accentColor),
  ).toBe(await color('--color-accent'))

  // and a checked row has the subtle accent fill, the strong accent border, the padding
  // reduced by one border width, the text where it was, and no bar of one side only
  for (const checked of [rows.nth(0), rows.nth(3)]) {
    await expect(checked).toHaveCSS(
      'background-color',
      await resolved(page, 'background-color', 'var(--color-accent-subtle)'),
    )
    for (const side of ['top', 'right', 'bottom', 'left']) {
      await expect(checked).toHaveCSS(
        `border-${side}-width`,
        `${space.strong}px`,
      )
      await expect(checked).toHaveCSS(
        `border-${side}-color`,
        await color('--color-accent'),
      )
      await expect(checked).toHaveCSS(
        `padding-${side}`,
        `${space.group - space.strong + space.border}px`,
      )
    }
    await expect(checked).toHaveCSS('box-shadow', 'none')
  }
  const checkedLook = await rowLook(rows.nth(0))
  near(
    checkedLook.textLeft - checkedLook.row.x,
    idleLook.textLeft - idleLook.row.x,
    0.5,
  )
  near(
    checkedLook.input.x - checkedLook.row.x,
    idleLook.input.x - idleLook.row.x,
    0.5,
  )
  // (the idle row did not move when its neighbour was checked)
  near(idleLook.row.height, idleLookBefore.row.height)
  near(idleLook.row.width, idleLookBefore.row.width)

  // and under a pointer an idle row's border is the muted text colour, a checked row keeps its
  // accent edge and its text does not move
  await idle.hover()
  await expect(idle).toHaveCSS(
    'border-top-color',
    await color('--color-text-muted'),
  )
  await rows.nth(0).hover()
  await expect(rows.nth(0)).toHaveCSS(
    'border-top-color',
    await color('--color-accent'),
  )
  await expect(rows.nth(0)).toHaveCSS('border-top-width', `${space.strong}px`)
  const hoveredLook = await rowLook(rows.nth(0))
  near(hoveredLook.textLeft, checkedLook.textLeft, 0.5)
  near(hoveredLook.row.y, checkedLook.row.y, 0.5)
  await page.mouse.move(0, 0)

  // and the keyboard ring of an input (2px, offset 2px) is whole, inside its row, clear of its
  // edge and of the neighbours, for an idle and for a checked row
  for (const at of [1, 0, 3]) {
    const row = rows.nth(at)
    const input = row.locator('input')
    const { ring, others } = await ringOf(input, [
      row,
      rows.nth(at === 3 ? 4 : at === 0 ? 1 : 0),
      rows.nth(at === 1 ? 2 : at === 3 ? 5 : 1),
    ])
    expect(ring.style).toBe('solid')
    await expect(input).toHaveCSS('outline-width', '2px')
    await expect(input).toHaveCSS('outline-offset', '2px')
    expect(await ringClipped(input)).toEqual([])
    expectComplete(ring, 1280)
    const [own, ...neighbours] = others
    expect(ring.x).toBeGreaterThan(own.x)
    expect(right(ring)).toBeLessThan(right(own))
    expect(ring.y).toBeGreaterThan(own.y)
    expect(bottom(ring)).toBeLessThan(bottom(own))
    for (const neighbour of neighbours)
      expect(touches(ring, neighbour)).toBe(false)
  }

  // and the fill and border colours are not animated under reduced motion
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const row of [idle, rows.nth(0)])
    await expect(row).toHaveCSS('transition-duration', '0s')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect
    .poll(() => idle.evaluate((el) => getComputedStyle(el).transitionDuration))
    .not.toMatch(/^(0s,? ?)+$/)
})

// ---- The rows are full width and wrap (R3-S6) ----

const long = 'a'.repeat(100)
const paragraph = Array.from({ length: 5 }, (_, at) =>
  `Line ${at + 1} ${'word '.repeat(19)}`.slice(0, 99).padEnd(99, 'x'),
).join('\n')
const wrapItem = {
  questions: [
    {
      text: `${paragraph}x`,
      multiple: false,
      options: [
        option('run', true),
        option('table'),
        option(long),
        option('blue'),
        option('green'),
        option('a short one that needs one line only'),
      ],
    },
  ],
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

const wrapRuns = [
  { name: 'at 360', width: 360, desktop: false, where: 'editor' },
  {
    name: 'at 1280 in the single-column editor',
    width: 1280,
    desktop: true,
    where: 'editor',
  },
  {
    name: 'at 1600 in the two-column editor',
    width: 1600,
    desktop: true,
    where: 'editor',
  },
  {
    name: 'on the lesson preview page at 1280',
    width: 1280,
    desktop: true,
    where: 'page',
  },
] as const

for (const run of wrapRuns) {
  test(`[web-item-test/R3-S6] The rows are full width and wrap long text ${run.name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    // given one question of 500 characters with line breaks and six options, one of 100 letters
    const lesson = await setup(page, playwright, baseURL, 'en', run.width)
    const item = await post(page, lesson.itemsPath, {
      type: 'test',
      payload: wrapItem,
    })
    expect(wrapItem.questions[0].text).toHaveLength(500)

    // when the View is shown
    let scope: Locator | Page
    if (run.where === 'editor') {
      await lesson.open(`?item=${item.id}`)
      scope = previewOf(page)
    } else {
      await page.goto(lessonPreview(lesson))
      scope = page
    }
    const rows = rowsOf(scope)
    await expect(rows).toHaveCount(6)
    await settle(page)
    const inline = await px(page, '--space-inline')
    const control = await px(page, '--control-height')

    // then the options are one column of full-width rows, each at least a control high,
    // --space-inline apart
    const measured = await viewIn(scope).evaluate((root) => {
      const set = root.querySelector('fieldset')!
      const list = set.querySelector('ul')!
      const legend = set.querySelector('legend')!
      const box = (el: Element) => {
        const r = el.getBoundingClientRect()
        return { x: r.x, y: r.y, width: r.width, height: r.height }
      }
      const linesOf = (el: Element) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return new Set(
          [...range.getClientRects()].map((r) => Math.round(r.top)),
        ).size
      }
      return {
        set: box(set),
        list: box(list),
        view: box(root),
        listOverflow: list.scrollWidth - list.clientWidth,
        setOverflow: set.scrollWidth - set.clientWidth,
        legend: {
          lines: linesOf(legend),
          clipped: legend.scrollHeight - legend.clientHeight,
          wrap: getComputedStyle(legend.querySelector('span')!).overflowWrap,
          clamp: getComputedStyle(legend).webkitLineClamp,
          lineHeight: parseFloat(getComputedStyle(legend).lineHeight),
          height: legend.getBoundingClientRect().height,
        },
        rows: [...list.querySelectorAll('li > label')].map((row) => {
          const span = row.querySelector('span')!
          const style = getComputedStyle(span)
          const range = document.createRange()
          range.selectNodeContents(span)
          const line = range.getClientRects()[0]
          const input = row.querySelector('input')!.getBoundingClientRect()
          return {
            ...box(row),
            overflow: row.scrollWidth - row.clientWidth,
            lines: linesOf(span),
            wrap: style.overflowWrap,
            clamp: style.webkitLineClamp,
            lineHeight: parseFloat(getComputedStyle(row).lineHeight),
            textRight: range.getBoundingClientRect().right,
            lineCentre: line.y + line.height / 2,
            inputCentre: input.y + input.height / 2,
            text: span.textContent,
          }
        }),
      }
    })
    near(measured.list.width, measured.set.width, 1)
    for (const [at, row] of measured.rows.entries()) {
      near(row.x, measured.list.x, 0.5)
      near(row.width, measured.list.width, 0.5)
      expect(row.height).toBeGreaterThanOrEqual(control - 0.5)
      if (at > 0) {
        const before = measured.rows[at - 1]
        near(row.y - bottom(before), inline, 0.5)
      }
      // wrapped anywhere, never clamped, the text inside its row, the box on the first line
      expect(row.wrap).toBe('anywhere')
      expect(['none', '']).toContain(row.clamp)
      expect(row.overflow).toBeLessThanOrEqual(0)
      expect(row.textRight).toBeLessThanOrEqual(right(row) + 0.5)
      near(row.inputCentre, row.lineCentre)
    }
    // the 100-letter word wraps inside its row
    const word = measured.rows[2]
    expect(word.text).toBe(long)
    expect(word.lines).toBeGreaterThanOrEqual(2)
    expect(word.height).toBeGreaterThan(word.lineHeight * 1.5)
    // and the legend wraps, keeps its lines and is never clamped
    expect(measured.legend.wrap).toBe('anywhere')
    expect(['none', '']).toContain(measured.legend.clamp)
    expect(measured.legend.clipped).toBeLessThanOrEqual(0)
    expect(measured.legend.lines).toBeGreaterThanOrEqual(5)
    expect(measured.legend.height).toBeGreaterThan(
      measured.legend.lineHeight * 5,
    )
    // and nothing scrolls sideways, in the lists, the question or the page
    expect(measured.listOverflow).toBeLessThanOrEqual(0)
    expect(measured.setOverflow).toBeLessThanOrEqual(0)
    expect(right(measured.set)).toBeLessThanOrEqual(run.width)
    await noSideScroll(page)
    // the premise of the 1600 run: the preview column is about 396 CSS px wide
    if (run.name.includes('1600')) near(measured.set.width, 396, 20)

    // and a focused row is not hidden by the sticky footer or the tab bar
    for (const at of [2, 5]) {
      const input = rows.nth(at).locator('input')
      await input.focus()
      await expect(input).toBeFocused()
      expect(await notHidden(rows.nth(at))).toBe(true)
      if (run.where === 'editor')
        for (const overlap of await overlapOfBars(page, rows.nth(at)))
          expect(overlap).toBeLessThanOrEqual(0)
    }
  })
}

// ---- The keys over the real page (R3-S7) ----

const keyRuns = [
  { name: '1280 in en', lang: 'en', width: 1280, desktop: true },
  { name: '1280 in ru', lang: 'ru', width: 1280, desktop: true },
  { name: '360 in en', lang: 'en', width: 360, desktop: false },
  { name: '360 in ru', lang: 'ru', width: 360, desktop: false },
] as const

for (const run of keyRuns) {
  test(`[web-item-test/R3-S7] The Tab order and the native keys of the View, nothing of the page on Enter and Escape (${run.name})`, async ({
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
    const text = copy(lang).items
    // given the item of R3-S1 open in the editor, the Title edited so that "Save" and
    // "Discard" are enabled
    const lesson = await setup(page, playwright, baseURL, lang, run.width)
    const item = await post(page, lesson.itemsPath, {
      type: 'test',
      payload: viewItem,
    })
    await lesson.open(`?item=${item.id}`)
    const title = pane(page, lang).getByRole('textbox', {
      name: text.editor.titleLabel,
    })
    await title.fill('Words')
    const view = viewIn(previewOf(page, lang))
    await expect(rowsOf(view)).toHaveCount(8)
    await settle(page)
    const sent = recordRequests(page)
    const tab = tabKey(browserName)
    const back = tab === 'Tab' ? 'Shift+Tab' : 'Alt+Shift+Tab'

    // when the teacher tabs from the Title field to the View
    await title.focus()
    const root = (await view.elementHandle())!
    const stops: { inView: boolean; name: string }[] = []
    for (let step = 0; step < 150; step++) {
      await page.keyboard.press(tab)
      stops.push(
        await page.evaluate((box) => {
          const el = document.activeElement as HTMLElement
          if (!box.contains(el)) {
            return {
              inView: false,
              name:
                el.getAttribute('aria-label') ??
                (el as HTMLInputElement).labels?.[0]?.textContent ??
                el.textContent?.trim() ??
                '',
            }
          }
          const set = el.closest('fieldset')!
          const at = [...set.querySelectorAll('li')].indexOf(el.closest('li')!)
          return {
            inView: true,
            name: `${set.querySelector('legend')!.textContent}:${at}:${(el as HTMLInputElement).type}`,
          }
        }, root),
      )
      if (stops.filter((stop) => stop.inView).length === 5) break
    }

    // then after the editor's controls the Tab goes through the fieldsets in order, a radio
    // group being one stop and each checkbox one stop of its own
    const first = stops.findIndex((stop) => stop.inView)
    expect(stops.slice(first - 6, first).map((stop) => stop.name)).toEqual([
      text.test.addQuestion,
      text.editor.save,
      text.editor.discard,
      text.answering.attempts,
      text.answering.hint,
      text.answering.save,
    ])
    expect(stops.slice(first).map((stop) => stop.name)).toEqual([
      'Which word is a verb?:0:radio',
      'Pick the colours:0:checkbox',
      'Pick the colours:1:checkbox',
      'Pick the colours:2:checkbox',
      'Say hello:0:radio',
    ])

    // and ArrowDown moves the checked radio to the next option, with one change; the keys are
    // seen by a recorder at the window, none of them prevented
    await page.evaluate(() => {
      const seen: { key: string; prevented: boolean }[] = []
      const changes: string[] = []
      const w = window as unknown as {
        seenKeys: typeof seen
        changes: typeof changes
      }
      w.seenKeys = seen
      w.changes = changes
      window.addEventListener('keydown', (e) =>
        seen.push({ key: e.key, prevented: e.defaultPrevented }),
      )
      document.addEventListener(
        'change',
        (e) => {
          const el = e.target as HTMLInputElement
          const li = el.closest('li')
          if (li === null || !el.closest('fieldset > legend + p + ul')) return
          const set = el.closest('fieldset')!
          changes.push(
            `${set.querySelector('legend')!.textContent}:${[...set.querySelectorAll('li')].indexOf(li)}`,
          )
        },
        true,
      )
    })
    const rows = rowsOf(view)
    const input = (at: number) => rows.nth(at).locator('input')
    await input(0).focus()
    await page.keyboard.press('ArrowDown')
    await expect(input(1)).toBeChecked()
    await expect(input(1)).toBeFocused()
    await expect(input(0)).not.toBeChecked()
    await expect(input(2)).not.toBeChecked()
    // the checked radio is the stop of its group: Tab leaves, Shift+Tab comes back to it
    await page.keyboard.press(tab)
    await expect(input(3)).toBeFocused()
    await page.keyboard.press(back)
    await expect(input(1)).toBeFocused()
    await page.keyboard.press(tab)

    // and Space toggles a checkbox, Enter and Escape do nothing of the page's
    await expect(input(3)).toBeFocused()
    await page.keyboard.press('Space')
    await expect(input(3)).toBeChecked()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    await expect(input(3)).toBeChecked()
    await settle(page)
    const { seenKeys, changes } = await page.evaluate(() => {
      const w = window as unknown as {
        seenKeys: { key: string; prevented: boolean }[]
        changes: string[]
      }
      return { seenKeys: w.seenKeys, changes: w.changes }
    })
    expect(seenKeys.map((entry) => entry.key)).toEqual(
      expect.arrayContaining(['ArrowDown', ' ', 'Enter', 'Escape']),
    )
    expect(seenKeys.filter((entry) => entry.prevented)).toEqual([])
    expect(changes).toEqual(['Which word is a verb?:1', 'Pick the colours:0'])
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(sent.map((request) => request.url())).toEqual([])
    await expect(page).toHaveURL(new RegExp(`\\?item=${item.id}$`))
    await expect(title).toHaveValue('Words')
    await expect(
      pane(page, lang).getByText(text.editor.note.unsaved, { exact: true }),
    ).toBeVisible()
    await expect(input(1)).toBeChecked()
  })
}

// ---- The row of the outline and the picker (R4-S4) ----

const rowRuns = [
  {
    lang: 'en' as const,
    short: 'Test',
    question:
      'Which of these words is a verb that describes an action done by a person every day in the morning?',
    theory: 'Hello, my name is Anna.',
    heading: 'Multiple choice',
  },
  {
    lang: 'ru' as const,
    short: 'Тест',
    question:
      'Какое из этих слов является глаголом, который описывает действие человека каждое утро?',
    theory: 'Привет, меня зовут Анна.',
    heading: 'Тест с вариантами',
  },
]

for (const run of rowRuns) {
  test(`[web-item-test/R4-S4] The row shows the icon, the short name and the wrapped question, the picker the group (${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const text = copy(run.lang).items
    // given a part with a theory item and a test item with a long first question
    const lesson = await setup(page, playwright, baseURL, run.lang)
    await post(page, lesson.itemsPath, {
      type: 'theory',
      payload: { text: run.theory },
    })
    const item = await post(page, lesson.itemsPath, {
      type: 'test',
      payload: {
        questions: [
          {
            text: run.question,
            multiple: false,
            options: [option('run', true), option('table')],
          },
        ],
      },
    })

    // when the teacher opens the lesson page, the picker shows the group, and the row is chosen
    await lesson.open()
    await page.getByRole('button', { name: text.add }).first().click()
    const picker = page.getByRole('list', { name: text.picker.label })
    const groups = await picker.locator(':scope > *').allTextContents()
    const at = (name: string) =>
      groups.findIndex((group) => group.startsWith(name))
    expect(at(text.groups.gaps)).toBeGreaterThanOrEqual(0)
    expect(at(text.groups.questions)).toBeGreaterThan(at(text.groups.gaps))
    expect(at(text.groups.orderMatch)).toBeGreaterThan(
      at(text.groups.questions),
    )
    const group = picker
      .locator(':scope > *')
      .filter({ hasText: text.groups.questions })
    await expect(group).toHaveCount(1)
    await expect(
      group.getByText(text.groups.questions, { exact: true }),
    ).toBeVisible()
    await expect(group.getByRole('button')).toHaveCount(4)
    await expect(group.getByRole('button').first()).toHaveAccessibleName(
      new RegExp(`^${text.types.test.full}`),
    )
    await expect(group.getByRole('button').nth(1)).toHaveAccessibleName(
      new RegExp(`^${text.types.trueFalse.full}`),
    )
    await expect(group.getByRole('button').nth(2)).toHaveAccessibleName(
      new RegExp(`^${text.types.numeric.full}`),
    )
    await expect(group.getByRole('button').nth(3)).toHaveAccessibleName(
      new RegExp(`^${text.types.freeText.full}`),
    )
    await expect(
      group.getByRole('button', {
        name: new RegExp(`^${spaced(text.types.test.full)}`),
      }),
    ).toBeVisible()
    await lesson.open()
    const row = page
      .getByRole('list', {
        name: text.listLabel.replace('{{title}}', 'Vocabulary'),
      })
      .getByRole('button', {
        name: `${run.short}, ${run.question}`,
        exact: true,
      })
    await expect(row).toBeVisible()

    // then the row has the icon, the short name which fits its column without a break, and the
    // whole question wrapped on as many lines as it needs and never clamped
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
    expect(measured.text).toBe(run.question)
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
        page
          .getByRole('list', {
            name: text.listLabel.replace('{{title}}', 'Vocabulary'),
          })
          .getByRole('button')
          .first(),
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

// ---- The lesson preview page (R4-S5) ----

test('[web-item-test/R4-S5] The lesson preview page shows the questions and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a test item of a radio and a checkbox question, a theory item, and a
  // log of every request
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Say hello.' },
  })
  await post(page, lesson.itemsPath, {
    type: 'test',
    title: 'Quick check',
    payload: {
      questions: [
        {
          text: 'Which word is a verb?',
          multiple: false,
          options: [option('run', true), option('table'), option('blue')],
        },
        {
          text: 'Pick the colours',
          multiple: true,
          options: [option('red', true), option('dog'), option('blue', true)],
        },
      ],
    },
  })

  // when the page is shown and the teacher picks an option in each question and changes the pick
  await page.goto(lessonPreview(lesson))
  const sets = fieldsetsOf(page)
  await expect(sets).toHaveCount(2)
  await settle(page)
  const sent = recordRequests(page)

  // then the item shows its title, each question as a fieldset with its legend, hint and
  // full-width rows in the reading column, in the stored order
  await expect(page.getByRole('heading', { name: 'Quick check' })).toBeVisible()
  await expect(sets.nth(0).locator('legend')).toHaveText(
    'Which word is a verb?',
  )
  await expect(sets.nth(1).locator('legend')).toHaveText('Pick the colours')
  await expect(sets.nth(0).getByText(en.items.test.view.hintOne)).toBeVisible()
  await expect(sets.nth(1).getByText(en.items.test.view.hintMany)).toBeVisible()
  await expect(sets.nth(0).locator('li > label')).toHaveText([
    'run',
    'table',
    'blue',
  ])
  await expect(sets.nth(1).locator('li > label')).toHaveText([
    'red',
    'dog',
    'blue',
  ])
  const view = viewIn(page)
  const viewBox = await rectOf(view)
  expect(viewBox.width).toBeLessThanOrEqual(
    parseFloat(await resolved(page, 'width', 'var(--reading-width)')) + 0.5,
  )
  for (const row of await rowsOf(page).all()) {
    const box = await rectOf(row)
    const list = await rectOf(row.locator('xpath=ancestor::ul[1]'))
    near(box.width, list.width, 0.5)
  }

  // and the picks show as checked inputs, the changed pick replaces the first
  await sets.nth(0).getByRole('radio', { name: 'table' }).check()
  await sets.nth(0).getByRole('radio', { name: 'blue' }).check()
  await sets.nth(1).getByRole('checkbox', { name: 'red' }).check()
  await sets.nth(1).getByRole('checkbox', { name: 'blue' }).check()
  await sets.nth(1).getByRole('checkbox', { name: 'red' }).uncheck()
  await expect(sets.nth(0).getByRole('radio', { name: 'blue' })).toBeChecked()
  await expect(
    sets.nth(0).getByRole('radio', { name: 'table' }),
  ).not.toBeChecked()
  await expect(
    sets.nth(1).getByRole('checkbox', { name: 'blue' }),
  ).toBeChecked()
  await expect(
    sets.nth(1).getByRole('checkbox', { name: 'red' }),
  ).not.toBeChecked()

  // and no request was sent, nothing is announced by the View, there is no form and no button
  // of the item besides the inputs, and the DOM holds no `correct` flag and no `data-*`
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  await expect(
    view.locator('[role="status"], [role="alert"], [aria-live]'),
  ).toHaveCount(0)
  await expect(page.locator('form')).toHaveCount(0)
  await expect(view.locator('button, form')).toHaveCount(0)
  const dom = await view.evaluate((root) => {
    const all = [root, ...root.querySelectorAll('*')]
    return {
      data: all.some((el) =>
        el.getAttributeNames().some((name) => name.startsWith('data-')),
      ),
      correct: all.some((el) =>
        el
          .getAttributeNames()
          .some(
            (name) =>
              /correct/i.test(name) || /correct/i.test(el.getAttribute(name)!),
          ),
      ),
    }
  })
  expect(dom).toEqual({ data: false, correct: false })
})
