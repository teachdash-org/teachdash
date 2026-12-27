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
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  seedStudent,
  isFrameRead,
} from './studentSetup'

// The True or false item type (web-item-true-false R1 to R3) against the real backend: the
// draft flow, the layout of a statement row, the keys of the radio groups, the limits the
// client does not check and the sticky footer. A run is 1280 CSS px wide on desktop-chromium
// and 360 on the two phone projects; a test that is for one kind says so in its first line.
// The wrap of the radios is asserted as a rule read from the DOM (a row is one line exactly
// when the widths and the gaps fit the container); a number is fixed only for `ru` at 360 on a
// touch pointer, where the margin is large. The widths the run measures are attached to the
// test as annotations. Keys are used only where a scenario asks for them (R2-S5).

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
const rowOf = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('group', {
    name: name(copy(lang).items.trueFalse.statementHeading, { number }),
    exact: true,
  })
const textOf = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: name(copy(lang).items.trueFalse.statementName, { number }),
    exact: true,
  })
// The fieldset named by its legend and the row heading, "Correct answer, Statement 1". The name is
// matched exactly: a space before the comma (a CSS change of the hidden comma) fails the test.
const answerGroup = (page: Page, number: number, lang: Lang = 'en') => {
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return pane(page, lang).getByRole('group', {
    name: new RegExp(
      `^${escape(copy(lang).items.trueFalse.answerLegend)}, ${escape(
        name(copy(lang).items.trueFalse.statementHeading, { number }),
      )}$`,
    ),
  })
}
const radioOf = (
  page: Page,
  number: number,
  answer: 'true' | 'false' | 'notStated',
  lang: Lang = 'en',
) =>
  answerGroup(page, number, lang).getByRole('radio', {
    name: copy(lang).items.trueFalse.answer[answer],
    exact: true,
  })
const allowBox = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('checkbox', {
    name: copy(lang).items.trueFalse.allowNotStated,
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
      title: name(copy(lang).items.trueFalse.statementHeading, { number }),
    }),
    exact: true,
  })
const removeButton = (page: Page, number: number, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: name(copy(lang).items.trueFalse.removeStatementFor, { number }),
    exact: true,
  })
const addStatement = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.trueFalse.addStatement,
    exact: true,
  })

// "Add item", then the entry "True or false" (or «Верно или неверно»).
async function pickTrueFalse(page: Page, lang: Lang = 'en') {
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      name: new RegExp(copy(lang).items.types.trueFalse.full),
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

// ---- The pick and the first Save (R1-S5), Discard (R1-S6) ----

const sentence = 'Water boils at 100 degrees Celsius at sea level.'

test('[web-item-true-false/R1-S5] A pick of "True or false" opens the draft and the first Save creates the item, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)

  // when the teacher activates "True or false"
  await pickTrueFalse(page)

  // then no request was sent, the editor shows one statement with its text empty and "True"
  // checked, the setting unchecked, the counter, the three word buttons disabled and the muted
  // preview line in place of the box
  await expect(textOf(page, 1)).toHaveValue('')
  await expect(rowOf(page, 1)).toBeVisible()
  await expect(radioOf(page, 1, 'true')).toBeChecked()
  await expect(radioOf(page, 1, 'false')).not.toBeChecked()
  await expect(radioOf(page, 1, 'notStated')).toHaveCount(0)
  await expect(allowBox(page)).not.toBeChecked()
  await expect(pane(page).getByText('Statements: 1 of 25')).toBeVisible()
  await expect(wordButton(page, 'up', 1)).toBeDisabled()
  await expect(wordButton(page, 'down', 1)).toBeDisabled()
  await expect(removeButton(page, 1)).toBeDisabled()
  await expect(pane(page).getByText(en.items.draft.preview)).toBeVisible()
  await expect(pane(page).getByText(en.items.draft.notSaved)).toBeVisible()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])

  // and at 1280 the part holds one row with the note, at 360 no draft row is shown; the
  // address holds `?item=new`
  if (phone) {
    await expect(
      page.getByRole('list', { name: en.parts.listLabel }),
    ).toHaveCount(0)
    await expect(backButton(page)).toBeVisible()
  } else {
    await expect(outline(page).getByRole('button')).toHaveCount(1)
    await expect(
      outline(page).getByRole('button', {
        name: 'T / F, Not saved yet',
        exact: true,
      }),
    ).toBeVisible()
  }
  await expect(page).toHaveURL(/\?item=new$/)

  // when the statement is typed and "Save" is pressed once
  await textOf(page, 1).fill(sentence)
  expect(writes(sent)).toEqual([])
  const [response] = await Promise.all([
    postItem(page),
    saveButton(page).click(),
  ])

  // then exactly one POST was sent, with that body and no title key
  const posts = writes(sent)
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON()).toEqual({
    type: 'true-false',
    payload: {
      allowNotStated: false,
      statements: [{ text: sentence, answer: 'true' }],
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
      name: en.items.types.trueFalse.full,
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
      name: `T / F, ${sentence}`,
      exact: true,
    }),
  ).toBeVisible()
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as { id: string | number }[]
  expect(listed.map((item) => item.id)).toEqual([created.id])
  expect(writes(sent)).toHaveLength(1)
})

test('[web-item-true-false/R1-S6] Discarding an edited true-false draft sends nothing, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and edited with text in the statement
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickTrueFalse(page)
  const sent = recordRequests(page)
  await textOf(page, 1).fill(sentence)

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

// ---- The layout of a statement row (R2-S2) ----

const hundred = 'a'.repeat(100)
const layoutItem = {
  allowNotStated: true,
  statements: [
    { text: 'London is the capital of France.', answer: 'false' },
    { text: hundred, answer: 'not-stated' },
  ],
}

// The box of the ring of a focused control, grown by the outline width and offset.
async function ringOf(control: Locator) {
  await control.page().keyboard.press('Shift')
  await control.focus()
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

// The classes of the elements of a statement that a container query or a width media query
// of the page's own style sheets mentions.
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

const layoutWidths = () => (phone ? [360] : [1280, 1440, 1600, 1920])

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-true-false/R2-S2] A row is stacked at every width and nothing touches or overflows (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    // given an item with "Allow “not stated”" checked and two statements, one holding a word of
    // 100 letters
    const lesson = await setup(
      page,
      playwright,
      baseURL,
      lang,
      layoutWidths()[0],
    )
    const item = await post(page, lesson.itemsPath, {
      type: 'true-false',
      payload: layoutItem,
    })
    const coarse = await page.evaluate(
      () => window.matchMedia('(pointer: coarse)').matches,
    )
    expect(coarse, 'the phone projects have a touch pointer').toBe(phone)

    for (const width of layoutWidths()) {
      await page.setViewportSize({ width, height: 800 })
      await lesson.open(`?item=${item.id}`)
      await expect(radioOf(page, 2, 'notStated', lang)).toBeVisible()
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

      for (const number of [1, 2]) {
        const block = rowOf(page, number, lang)
        const area = textOf(page, number, lang)
        const group = answerGroup(page, number, lang)
        const legend = group.locator('legend')
        const radios = group.getByRole('radio')
        const labels = radios.locator('xpath=..')
        await expect(radios).toHaveCount(3)
        const list = labels.first().locator('xpath=..')

        // no container query and no width media query reaches the row
        expect(await widthRulesOn(block), at).toEqual([])

        // one stacked block: the text area and the fieldset as wide as the block, the fieldset
        // `--space-group` under the text area
        const [blockBox, areaBox, groupBox, legendBox] = await Promise.all(
          [block, area, group, legend].map((each) => rectOf(each)),
        )
        near(areaBox.width, blockBox.width)
        near(groupBox.width, blockBox.width)
        near(areaBox.x, blockBox.x)
        near(groupBox.x, blockBox.x)
        near(groupBox.y - bottom(areaBox), space.group, 1.5)
        const labelBoxes = await Promise.all(
          [0, 1, 2].map((each) => rectOf(labels.nth(each))),
        )
        const inputBoxes = await Promise.all(
          [0, 1, 2].map((each) => rectOf(radios.nth(each))),
        )

        // the left edges of the text area, the legend and the first label are the same, and
        // the native radio stands inside by the label padding
        near(legendBox.x, areaBox.x)
        near(labelBoxes[0].x, areaBox.x)
        const inset = (space.action - space.icon) / 2
        near(inputBoxes[0].x - legendBox.x, inset, 0.5)
        near(inputBoxes[0].width, space.icon, 0.5)
        near(centreY(inputBoxes[0]), centreY(labelBoxes[0]), 0.5)
        for (const label of labelBoxes) {
          expect(label.height).toBeGreaterThanOrEqual(space.action - 0.5)
        }

        // the radios: the gap is --space-inline across and between lines, and the row is one
        // line exactly when the labels and two gaps fit the content width (a thin margin is
        // not asserted, D24)
        const listBox = await rectOf(list)
        const gaps = await list.evaluate((el) => ({
          column: parseFloat(getComputedStyle(el).columnGap),
          row: parseFloat(getComputedStyle(el).rowGap),
        }))
        expect(gaps.column).toBeCloseTo(space.inline, 1)
        expect(gaps.row).toBeCloseTo(space.inline, 1)
        const needed =
          labelBoxes.reduce((sum, each) => sum + each.width, 0) +
          2 * space.inline
        const lines = new Set(labelBoxes.map((each) => Math.round(each.y))).size
        info.annotations.push({
          type: 'measured',
          description: `${at} row ${number}: form ${areaBox.width}, radios ${needed.toFixed(1)} of ${listBox.width}, lines ${lines}`,
        })
        const wrapped = needed > listBox.width
        if (Math.abs(needed - listBox.width) > 1) {
          expect(
            lines > 1,
            `${at} row ${number}: the row wraps by the rule`,
          ).toBe(wrapped)
        }
        if (lines === 1) {
          for (const [each, box] of labelBoxes.entries()) {
            if (each === 0) continue
            near(centreY(box), centreY(labelBoxes[0]))
            near(box.x - right(labelBoxes[each - 1]), space.inline)
          }
        } else {
          // the third radio stands below the first
          expect(labelBoxes[2].y).toBeGreaterThanOrEqual(
            bottom(labelBoxes[0]) + space.inline - 1,
          )
        }
        // no radio touches another, at least a gap apart on a line or between lines
        for (let a = 0; a < 3; a++) {
          for (let b = a + 1; b < 3; b++) {
            expect(touches(labelBoxes[a], labelBoxes[b])).toBe(false)
            const across = labelBoxes[b].x - right(labelBoxes[a])
            const down = labelBoxes[b].y - bottom(labelBoxes[a])
            expect(
              Math.max(across, down),
              `${at}: radios ${a} and ${b} are a gap apart`,
            ).toBeGreaterThanOrEqual(space.inline - 1)
          }
        }
        expect(labelBoxes[0].y).toBeGreaterThanOrEqual(bottom(legendBox) - 1)
        if (lang === 'ru' && phone) {
          // the fixed assertion: 371.3 against 336 on a touch pointer, two lines
          expect(lines, `${at}: the Russian row at 360 is two lines`).toBe(2)
          expect(labelBoxes[2].x).toBeCloseTo(labelBoxes[0].x, 0)
        }

        // the head: the heading and the three word buttons; it wraps under the heading by the
        // same rule, and the buttons are a control high and apart
        const heading = block.getByRole('heading', { level: 3 })
        const head = heading.locator('xpath=..')
        const buttons = head.getByRole('button')
        await expect(buttons).toHaveCount(3)
        const headBox = await rectOf(head)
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
            `${at} row ${number}: the head wraps by the rule`,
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

        // the 100-letter word wraps inside the text area
        if (number === 2) {
          expect(
            await area.evaluate((el) => el.scrollWidth - el.clientWidth),
          ).toBeLessThanOrEqual(0)
          expect(await area.inputValue()).toBe(hundred)
        }
      }

      // statements are told apart by a `--color-divider` top edge and `--space-section` of
      // padding, the first has none
      const first = rowOf(page, 1, lang).locator('xpath=..')
      const second = rowOf(page, 2, lang).locator('xpath=..')
      await expect(first).toHaveCSS('border-top-width', '0px')
      await expect(second).toHaveCSS('border-top-width', `${space.border}px`)
      await expect(second).toHaveCSS(
        'border-top-color',
        await resolved(page, 'border-top-color', 'var(--color-divider)'),
      )
      await expect(second).toHaveCSS('padding-top', `${space.section}px`)

      // the focus ring of each radio of row 1 is complete, stays inside its own label and
      // touches no neighbour, and each radio of row 2 is as well
      for (const number of [1, 2]) {
        const group = answerGroup(page, number, lang)
        const area = textOf(page, number, lang)
        const labels = group.getByRole('radio').locator('xpath=..')
        for (let each = 0; each < 3; each++) {
          const ring = await ringOf(group.getByRole('radio').nth(each))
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
          expect(touches(ring, await rectOf(area))).toBe(false)
        }
      }

      await noSideScroll(page)
    }
  })
}

// ---- The keys (R2-S5) ----

test("[web-item-true-false/R2-S5] An answer is a native radio, one group per row, and the keys are the browser's", async ({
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
  // given an item with "Allow “not stated”" and three statements answered False, True and
  // Not stated
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'true-false',
    payload: {
      allowNotStated: true,
      statements: [
        { text: 'One', answer: 'false' },
        { text: 'Two', answer: 'true' },
        { text: 'Three', answer: 'not-stated' },
      ],
    },
  })
  await lesson.open(`?item=${item.id}`)
  await expect(radioOf(page, 3, 'notStated')).toBeChecked()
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

  // then the radios of one statement share one name that no other statement shares
  const names = await Promise.all(
    [1, 2, 3].map(async (number) => {
      const found = await answerGroup(page, number)
        .getByRole('radio')
        .evaluateAll((all) => all.map((el) => (el as HTMLInputElement).name))
      expect(new Set(found).size).toBe(1)
      expect(found[0]).not.toBe('')
      return found[0]
    }),
  )
  expect(new Set(names).size).toBe(3)

  // when Tab goes from the text area of statement 1 into its radios, the checked one is the
  // only stop (the other radios are no stops on the way), and the next Tab leaves the group
  await textOf(page, 1).focus()
  await page.keyboard.press(tab)
  await expect(radioOf(page, 1, 'false')).toBeFocused()
  await page.keyboard.press(tab)
  await expect(wordButton(page, 'up', 2)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(radioOf(page, 1, 'false')).toBeFocused()

  // and ArrowDown and ArrowRight move the checked answer to the next radio, one change each,
  // ArrowUp and ArrowLeft move it back
  await page.keyboard.press('ArrowDown')
  await expect(radioOf(page, 1, 'notStated')).toBeChecked()
  await expect(radioOf(page, 1, 'notStated')).toBeFocused()
  await expect(radioOf(page, 1, 'false')).not.toBeChecked()
  expect(await changes()).toEqual(['Not stated'])
  await page.keyboard.press('ArrowUp')
  await expect(radioOf(page, 1, 'false')).toBeChecked()
  await page.keyboard.press('ArrowLeft')
  await expect(radioOf(page, 1, 'true')).toBeChecked()
  await page.keyboard.press('ArrowRight')
  await expect(radioOf(page, 1, 'false')).toBeChecked()
  expect(await changes()).toEqual(['Not stated', 'False', 'True', 'False'])

  // and Space checks a focused radio that is not checked, once
  await radioOf(page, 1, 'true').focus()
  await expect(radioOf(page, 1, 'true')).not.toBeChecked()
  await page.keyboard.press('Space')
  await expect(radioOf(page, 1, 'true')).toBeChecked()
  await expect(radioOf(page, 1, 'false')).not.toBeChecked()
  expect((await changes()).slice(4)).toEqual(['True'])

  // and the other statements kept their answers, and no request was sent
  await expect(radioOf(page, 2, 'true')).toBeChecked()
  await expect(radioOf(page, 3, 'notStated')).toBeChecked()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])

  // when the setting is switched off, statement 3 (and no other) has no answer checked; Tab
  // from its text area lands on its first radio, "True"
  await allowBox(page).uncheck()
  await expect(radioOf(page, 3, 'notStated')).toHaveCount(0)
  await expect(answerGroup(page, 3).getByRole('radio')).toHaveCount(2)
  await expect(radioOf(page, 3, 'true')).not.toBeChecked()
  await expect(radioOf(page, 3, 'false')).not.toBeChecked()
  await textOf(page, 3).focus()
  await page.keyboard.press(tab)
  await expect(radioOf(page, 3, 'true')).toBeFocused()

  // and Shift+Tab from the control below, "Add statement", lands on the first radio of the
  // group too (Linux Chromium)
  await addStatement(page).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(radioOf(page, 3, 'true')).toBeFocused()
  expect(writes(sent)).toEqual([])
})

// ---- The limits the client does not check (R3-S15), 25 blank statements (R3-S16) ----

const limitCases = [
  { name: 'a statement of 501 letters', letter: 'a' },
  { name: 'a statement of 501 Cyrillic letters', letter: 'я' },
] as const

for (const limit of limitCases) {
  test(`[web-item-true-false/R3-S15] A limit the client does not check comes back from the real backend: ${limit.name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open with an answered statement of 501 letters
    const lesson = await setup(page, playwright, baseURL)
    await lesson.open()
    await pickTrueFalse(page)
    const sent = recordRequests(page)
    const filled = limit.letter.repeat(501)
    await textOf(page, 1).fill(filled)
    await expect(textOf(page, 1)).not.toHaveAttribute('maxlength', /.*/)
    await expect(textOf(page, 1)).toHaveValue(filled)
    await expect(radioOf(page, 1, 'true')).toBeChecked()

    // when the teacher presses "Save"
    const [response] = await Promise.all([
      postItem(page),
      saveButton(page).click(),
    ])

    // then the check found no error and one POST was sent, and the answer is the 400 with
    // `TOO_LONG` at the text
    expect(writes(sent)).toHaveLength(1)
    expect(response.status()).toBe(400)
    const problem = (await response.json()) as {
      code: string
      errors: { field: string; code: string }[]
    }
    expect(problem.code).toBe('VALIDATION_FAILED')
    expect(problem.errors).toEqual([
      expect.objectContaining({
        field: 'payload.statements[0].text',
        code: 'TOO_LONG',
      }),
    ])

    // and the message shows under the text area, which is marked and focused, the typed text
    // stays, no banner, no row with an id
    const message = await expectMessage(
      textOf(page, 1),
      en.items.trueFalse.errors.text.TOO_LONG.replace('{{max, number}}', '500'),
    )
    await expect(pane(page).locator('[aria-invalid="true"]')).toHaveCount(1)
    await expect(textOf(page, 1)).toBeFocused()
    await expect(pane(page).getByRole('alert')).toHaveCount(0)
    await expect(textOf(page, 1)).toHaveValue(filled)
    await expect(page).toHaveURL(/\?item=new$/)
    const listed = (await (
      await page.request.get(`/api/${lesson.itemsPath}`)
    ).json()) as unknown[]
    expect(listed).toEqual([])

    // and the message wraps inside its block, the page has no side scroll and the focused
    // field is clear of the sticky footer and the tab bar
    expect(message.clipped).toBeLessThanOrEqual(0)
    expect(message.right).toBeLessThanOrEqual(page.viewportSize()!.width)
    await noSideScroll(page)
    await expectClear(page, textOf(page, 1))
  })
}

test('[web-item-true-false/R3-S16] Twenty-five blank statements keep the footer reachable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a draft brought to 25 statements by "Add statement" with every text blank
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickTrueFalse(page)
  for (let count = 1; count < 25; count++) await addStatement(page).click()
  await expect(
    pane(page).getByRole('heading', { level: 3, name: /^Statement \d+$/ }),
  ).toHaveCount(25)
  await expect(pane(page).getByText('Statements: 25 of 25')).toBeVisible()
  await expect(addStatement(page)).toBeDisabled()
  const sent = recordRequests(page)

  // when the teacher presses "Save"
  await saveButton(page).click()

  // then 25 messages stand under the 25 text areas, no banner, focus on the text area of
  // statement 1, no request
  await expect(
    pane(page).getByText(en.items.trueFalse.errors.text.REQUIRED, {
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
  // the last text area scrolled to is clear of both too
  const last = textOf(page, 25)
  await last.scrollIntoViewIfNeeded()
  await last.focus()
  await expect(last).toBeInViewport({ ratio: 1 })
  await expectClear(page, last)
})

test('[web-item-true-false/R2-S7] "Add statement" scrolls the new row into view with its text area clear of the footer and the tab bar, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved item with two statements, the page scrolled to the end (360 CSS px on the
  // phone projects, 1280 on desktop-chromium)
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'true-false',
    payload: {
      allowNotStated: false,
      statements: [
        { text: 'A', answer: 'false' },
        { text: 'B', answer: 'true' },
      ],
    },
  })
  await lesson.open(`?item=${item.id}`)
  await expect(textOf(page, 2)).toBeVisible()
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  )
  await scrollSettled(page)
  const sent = recordRequests(page)

  // when the teacher presses "Add statement"
  await addStatement(page).click()

  // then the third row stands last, its text area is focused and in the window, and no part of
  // it is under the sticky footer or the tab bar
  await expect(rowOf(page, 3)).toBeVisible()
  await expect(textOf(page, 3)).toBeFocused()
  await expect(textOf(page, 3)).toHaveValue('')
  await expect(radioOf(page, 3, 'true')).toBeChecked()
  await expect(radioOf(page, 3, 'false')).not.toBeChecked()
  await expect(pane(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(textOf(page, 3)).toBeInViewport({ ratio: 1 })
  await expectClear(page, textOf(page, 3))
  await noSideScroll(page)
  expect(sent.map((request) => request.url())).toEqual([])
})

// ---- The View in the preview box, on the lesson preview page and on the student page (R4) ----

// The View's fieldsets of a scope: the editor's answer groups carry `aria-labelledby`, the
// View's fieldsets do not.
const viewsOf = (scope: Locator) =>
  scope.locator(
    'fieldset:not([aria-labelledby]):has(> legend + div > label > input[type="radio"])',
  )
// The box (a label) of a View statement: 0 "True", 1 "False", 2 "Not stated".
const boxOf = (view: Locator, at: number) => view.locator('label').nth(at)
const wordOf = (view: Locator, at: number) =>
  boxOf(view, at).locator('span').first()

type ViewRead = {
  fieldset: Rect
  fieldsetOver: number
  legend: Rect
  legendOver: number
  legendText: string
  row: Rect
  rowGap: { column: number; row: number }
  boxes: {
    box: Rect
    input: Rect
    firstLine: Rect
    over: number
    text: string
  }[]
}

// What the browser drew for one statement of the View.
const readView = (view: Locator): Promise<ViewRead> =>
  view.evaluate((root) => {
    const rect = (r: DOMRect) => ({
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
    })
    const legend = root.querySelector('legend')!
    const row = legend.nextElementSibling as HTMLElement
    const style = getComputedStyle(row)
    return {
      fieldset: rect(root.getBoundingClientRect()),
      fieldsetOver: root.scrollWidth - root.clientWidth,
      legend: rect(legend.getBoundingClientRect()),
      legendOver: legend.scrollWidth - legend.clientWidth,
      legendText: legend.textContent ?? '',
      row: rect(row.getBoundingClientRect()),
      rowGap: {
        column: parseFloat(style.columnGap),
        row: parseFloat(style.rowGap),
      },
      boxes: [...row.children].map((label) => {
        const word = label.querySelector('span')!
        const range = document.createRange()
        range.selectNodeContents(word)
        return {
          box: rect(label.getBoundingClientRect()),
          input: rect(label.querySelector('input')!.getBoundingClientRect()),
          firstLine: rect(range.getClientRects()[0]),
          over: label.scrollWidth - label.clientWidth,
          text: word.textContent ?? '',
        }
      }),
    }
  })

type Space = Awaited<ReturnType<typeof viewSpace>>
const viewSpace = async (page: Page) => ({
  inline: await px(page, '--space-inline'),
  group: await px(page, '--space-group'),
  section: await px(page, '--space-section'),
  border: await px(page, '--border-width'),
  strong: await px(page, '--border-width-strong'),
  control: await px(page, '--control-height'),
  focusOffset: await px(page, '--focus-offset'),
})

// The rules of R4-S5, read from the DOM: the boxes under their legend, content-sized, a gap
// apart, a row one line exactly when the widths and the gaps fit (a thin margin is not
// asserted, D24), a wrapped row with the last box below the first, nothing touching, the radio
// on its word's first line, nothing cut. `fixedTwo` is the one fixed number: two rows.
function expectBoxes(
  reads: ViewRead[],
  space: Space,
  at: string,
  info: TestInfo,
  fixedTwo = false,
) {
  for (const [index, read] of reads.entries()) {
    const where = `${at}, statement ${index + 1}`
    const count = read.boxes.length
    expect(count, where).toBeGreaterThanOrEqual(2)
    expect(read.rowGap.column, where).toBeCloseTo(space.inline, 1)
    expect(read.rowGap.row, where).toBeCloseTo(space.inline, 1)
    // the row stands `--space-group` under the legend, closer than the next statement
    near(read.row.y - bottom(read.legend), space.group, 1.5)
    if (index + 1 < reads.length) {
      const next = reads[index + 1].legend.y - bottom(read.row)
      near(next, space.section, 1.5)
      expect(next, `${where}: the next legend is farther`).toBeGreaterThan(
        read.row.y - bottom(read.legend),
      )
    }
    // content-sized: no box is wider than the row
    for (const each of read.boxes)
      expect(each.box.width, where).toBeLessThanOrEqual(read.row.width + 0.5)
    const needed =
      read.boxes.reduce((sum, each) => sum + each.box.width, 0) +
      (count - 1) * space.inline
    const lines = new Set(read.boxes.map((each) => Math.round(each.box.y))).size
    info.annotations.push({
      type: 'measured',
      description: `${where}: boxes ${needed.toFixed(1)} of row ${read.row.width.toFixed(1)}, lines ${lines}`,
    })
    if (Math.abs(needed - read.row.width) > 1) {
      expect(lines > 1, `${where}: the row wraps by the rule`).toBe(
        needed > read.row.width,
      )
    }
    if (lines === 1) {
      for (const [each, one] of read.boxes.entries()) {
        expect(one.box.width, `${where}: not full width`).toBeLessThan(
          read.row.width - 1,
        )
        if (each === 0) continue
        near(centreY(one.box), centreY(read.boxes[0].box))
        near(one.box.x - right(read.boxes[each - 1].box), space.inline)
      }
    } else {
      expect(
        read.boxes[count - 1].box.y,
        `${where}: the last box is below the first`,
      ).toBeGreaterThanOrEqual(bottom(read.boxes[0].box) + space.inline - 1)
    }
    if (fixedTwo) expect(lines, `${where}: two rows`).toBe(2)
    // no box touches another: a gap apart across or down
    for (let a = 0; a < count; a++) {
      for (let b = a + 1; b < count; b++) {
        expect(touches(read.boxes[a].box, read.boxes[b].box), where).toBe(false)
        expect(
          Math.max(
            read.boxes[b].box.x - right(read.boxes[a].box),
            read.boxes[b].box.y - bottom(read.boxes[a].box),
          ),
          `${where}: boxes ${a} and ${b} are a gap apart`,
        ).toBeGreaterThanOrEqual(space.inline - 1)
      }
    }
    // the native radio is centred on its word's first line, and nothing is cut
    for (const one of read.boxes) {
      near(centreY(one.input), centreY(one.firstLine), 1)
      expect(one.over, where).toBeLessThanOrEqual(0)
      expect(right(one.box), where).toBeLessThanOrEqual(right(read.row) + 0.5)
    }
    expect(read.fieldsetOver, where).toBeLessThanOrEqual(0)
    expect(read.legendOver, where).toBeLessThanOrEqual(0)
    expect(right(read.legend), where).toBeLessThanOrEqual(
      right(read.fieldset) + 0.5,
    )
  }
}

const viewWords = (lang: Lang) =>
  [
    copy(lang).items.trueFalse.answer.true,
    copy(lang).items.trueFalse.answer.false,
    copy(lang).items.trueFalse.answer.notStated,
  ] as const

// A statement of exactly 500 characters with line breaks.
const longStatement = (lang: Lang) =>
  `${lang === 'ru' ? 'Первая строка.\nВторая строка.\n' : 'First line.\nSecond line.\n'}${(lang === 'ru' ? 'слово ' : 'word ').repeat(120)}`
    .slice(0, 500)
    .trimEnd()

const viewPayload = (lang: Lang) => ({
  allowNotStated: true,
  statements: [
    { text: longStatement(lang), answer: 'true' },
    {
      text:
        lang === 'ru'
          ? `До ${'ы'.repeat(100)} после`
          : `Before ${hundred} after`,
      answer: 'false',
    },
    {
      text:
        lang === 'ru'
          ? 'Гид говорит по-итальянски.'
          : 'The guide speaks Italian.',
      answer: 'not-stated',
    },
  ],
})

// The saved item open in the editor, its preview box shown with `count` statements.
async function openPreview(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang,
  width: number,
  payload: unknown,
  count: number,
) {
  const lesson = await setup(page, playwright, baseURL, lang, width)
  const item = await post(page, lesson.itemsPath, {
    type: 'true-false',
    payload,
  })
  await lesson.open(`?item=${item.id}`)
  await expect(viewsOf(pane(page, lang))).toHaveCount(count)
  await settle(page)
  return { lesson, item }
}

// ---- The keys of the View (R4-S2) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-true-false/R4-S2] One answer per statement, and the keys are the browser's (${lang})`, async ({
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
    // given a saved item with "Allow “not stated”" and three statements, its preview shown
    const words = viewWords(lang)
    await openPreview(
      page,
      playwright,
      baseURL,
      lang,
      1280,
      {
        allowNotStated: true,
        statements: ['One', 'Two', 'Three'].map((text) => ({
          text,
          answer: 'true',
        })),
      },
      3,
    )
    const views = viewsOf(pane(page, lang))
    const tab = tabKey(browserName)
    const sent = recordRequests(page)
    await page.evaluate(() => {
      const w = window as unknown as { changes: string[] }
      w.changes = []
      document.addEventListener(
        'change',
        (event) => {
          const input = event.target as HTMLInputElement
          if (
            input.type === 'radio' &&
            input.closest('fieldset:not([aria-labelledby])') !== null
          )
            w.changes.push(input.labels?.[0]?.textContent ?? '')
        },
        true,
      )
    })
    const changes = () =>
      page.evaluate(() => (window as unknown as { changes: string[] }).changes)
    const checked = async () =>
      Promise.all(
        [0, 1, 2].map((each) =>
          views
            .nth(each)
            .getByRole('radio')
            .evaluateAll((all) =>
              all.map((el) => (el as HTMLInputElement).checked),
            ),
        ),
      )
    const space = await viewSpace(page)

    // when the teacher presses the text of "False" of statement 1, then "True" of statement 1,
    // then "Not stated" of statement 3
    await wordOf(views.nth(0), 1).click()

    // then "False" is checked and its box shows the checked look, once
    expect(await checked()).toEqual([
      [false, true, false],
      [false, false, false],
      [false, false, false],
    ])
    await expect(boxOf(views.nth(0), 1)).toHaveCSS(
      'border-top-width',
      `${space.strong}px`,
    )
    expect(await changes()).toEqual([words[1]])
    await wordOf(views.nth(0), 0).click()
    expect(await checked()).toEqual([
      [true, false, false],
      [false, false, false],
      [false, false, false],
    ])
    await expect(boxOf(views.nth(0), 1)).toHaveCSS(
      'border-top-width',
      `${space.border}px`,
    )
    await wordOf(views.nth(2), 2).click()
    expect(await checked()).toEqual([
      [true, false, false],
      [false, false, false],
      [false, false, true],
    ])
    expect(await changes()).toEqual([words[1], words[0], words[2]])

    // and no request was sent, no result, mark or check button is shown
    await settle(page)
    expect(sent.map((request) => request.url())).toEqual([])
    await expect(views.locator('button')).toHaveCount(0)
    await expect(views.locator('[role="status"], [role="alert"]')).toHaveCount(
      0,
    )

    // when the focus goes on from the editor's controls, Tab goes through the groups in order,
    // each one stop: the checked radio, or the first when none is checked
    await addStatement(page, lang).focus()
    const stop = () =>
      page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement
        const group = el.closest('fieldset:not([aria-labelledby])')
        if (group === null || el.type !== 'radio') return null
        const all = [
          ...document.querySelectorAll(
            'fieldset:not([aria-labelledby]):has(> legend + div > label > input[type="radio"])',
          ),
        ]
        return {
          group: all.indexOf(group),
          at: [...group.querySelectorAll('input')].indexOf(el),
        }
      })
    const found: { group: number; at: number }[] = []
    let presses = 0
    while (found.length < 3 && presses < 8) {
      await page.keyboard.press(tab)
      presses++
      const where = await stop()
      if (where !== null) found.push(where)
    }
    expect(found).toEqual([
      { group: 0, at: 0 },
      { group: 1, at: 0 },
      { group: 2, at: 2 },
    ])
    await page.keyboard.press(tab)
    expect(await stop()).toBeNull()

    // and ArrowDown inside a group moves the checked radio to the next one, one change
    await boxOf(views.nth(0), 0).locator('input').focus()
    await page.keyboard.press('ArrowDown')
    await expect(boxOf(views.nth(0), 1).locator('input')).toBeChecked()
    await expect(boxOf(views.nth(0), 1).locator('input')).toBeFocused()
    await expect(boxOf(views.nth(0), 0).locator('input')).not.toBeChecked()
    expect((await changes()).slice(3)).toEqual([words[1]])

    // and Space checks a focused unchecked radio, once
    await boxOf(views.nth(1), 0).locator('input').focus()
    await expect(boxOf(views.nth(1), 0).locator('input')).not.toBeChecked()
    await page.keyboard.press('Space')
    await expect(boxOf(views.nth(1), 0).locator('input')).toBeChecked()
    expect((await changes()).slice(4)).toEqual([words[0]])

    // and Enter and Escape do nothing of the page's: no dialog, no request, no navigation
    const address = page.url()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    await settle(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(page.url()).toBe(address)
    expect(await changes()).toHaveLength(5)
    expect(sent.map((request) => request.url())).toEqual([])
  })
}

// ---- The look of an option box (R4-S4) ----

test('[web-item-true-false/R4-S4] The look of an option box: idle, hover, checked and focused', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run: a pointer with a hover')
  // given the View in the preview at 1280 with one radio checked and the others idle
  await openPreview(
    page,
    playwright,
    baseURL,
    'en',
    1280,
    {
      allowNotStated: true,
      statements: [
        { text: 'One', answer: 'true' },
        { text: 'Two', answer: 'true' },
      ],
    },
    2,
  )
  const views = viewsOf(pane(page))
  await wordOf(views.nth(0), 0).click()
  await page.mouse.move(0, 0)
  await expect(boxOf(views.nth(0), 0).locator('input')).toBeChecked()
  await settle(page)
  const space = await viewSpace(page)
  const color = (token: string) => resolved(page, 'color', `var(${token})`)
  const [surface, edge, text, accent, subtle, muted] = await Promise.all([
    color('--color-surface'),
    color('--color-control-border'),
    color('--color-text'),
    color('--color-accent'),
    color('--color-accent-subtle'),
    color('--color-text-muted'),
  ])
  const reading = await px(page, '--text-reading')
  const radius = await px(page, '--radius')
  const look = (box: Locator) =>
    box.evaluate((el) => {
      const style = getComputedStyle(el)
      const input = el.querySelector('input')!
      const word = el.querySelector('span')!
      const r = (n: Element) => n.getBoundingClientRect()
      return {
        background: style.backgroundColor,
        borderWidth: style.borderTopWidth,
        borderLeft: style.borderLeftWidth,
        borderColor: style.borderTopColor,
        radius: style.borderTopLeftRadius,
        fontSize: style.fontSize,
        color: style.color,
        minHeight: style.minHeight,
        paddingTop: style.paddingTop,
        paddingLeft: style.paddingLeft,
        touchAction: style.touchAction,
        shadow: style.boxShadow,
        before: getComputedStyle(el, '::before').content,
        accent: getComputedStyle(input).accentColor,
        inputToBox: r(input).x - r(el).x,
        wordToInput: r(word).x - (r(input).x + r(input).width),
        wordToBox: r(word).x - r(el).x,
      }
    })

  // when the boxes are measured (once the changes of fill and border have run)
  await expect(boxOf(views.nth(0), 0)).toHaveCSS('background-color', subtle)
  await expect(boxOf(views.nth(0), 0)).toHaveCSS('border-top-color', accent)
  const idle = await look(boxOf(views.nth(0), 1))
  const checked = await look(boxOf(views.nth(0), 0))

  // then an idle box has the surface fill, the control border, the radius, the reading size,
  // the text colour, `--control-height`, `--space-group` padding, `manipulation`, and the
  // native input inset like text, `--space-inline` from the word, in the accent
  expect(idle.background).toBe(surface)
  expect(idle.borderWidth).toBe(`${space.border}px`)
  expect(idle.borderColor).toBe(edge)
  expect(idle.radius).toBe(`${radius}px`)
  expect(idle.fontSize).toBe(`${reading}px`)
  expect(idle.color).toBe(text)
  expect(idle.minHeight).toBe(`${space.control}px`)
  expect(idle.paddingTop).toBe(`${space.group}px`)
  expect(idle.paddingLeft).toBe(`${space.group}px`)
  expect(idle.touchAction).toBe('manipulation')
  near(idle.inputToBox, space.border + space.group, 0.5)
  near(idle.wordToInput, space.inline, 0.5)
  expect(idle.accent).toBe(accent)

  // and a checked box has the accent-subtle fill, a strong accent edge, the padding reduced by
  // one border width so the text does not move, and no bar
  expect(checked.background).toBe(subtle)
  expect(checked.borderWidth).toBe(`${space.strong}px`)
  expect(checked.borderLeft).toBe(`${space.strong}px`)
  expect(checked.borderColor).toBe(accent)
  expect(checked.paddingTop).toBe(
    `${space.group - space.strong + space.border}px`,
  )
  near(checked.wordToBox, idle.wordToBox, 0.5)
  near(checked.inputToBox, idle.inputToBox, 0.5)
  expect(checked.shadow).toBe('none')
  expect(checked.before).toBe('none')
  expect(idle.shadow).toBe('none')

  // and under a pointer an idle box's border is the muted text colour, a hovered checked box
  // keeps its accent edge
  await boxOf(views.nth(0), 1).hover()
  await expect(boxOf(views.nth(0), 1)).toHaveCSS('border-top-color', muted)
  await boxOf(views.nth(0), 0).hover()
  await expect(boxOf(views.nth(0), 0)).toHaveCSS('border-top-color', accent)
  await expect(boxOf(views.nth(0), 1)).toHaveCSS('border-top-color', edge)
  await page.mouse.move(0, 0)
  await expect(boxOf(views.nth(0), 0)).toHaveCSS('border-top-color', accent)

  // and the keyboard focus ring on each input is complete, lies inside its box (not on its
  // edge) and touches no neighbouring box
  for (const [number, at] of [
    [0, 0],
    [0, 1],
    [1, 2],
  ] as const) {
    const ring = await ringOf(boxOf(views.nth(number), at).locator('input'))
    expect(ring.style).not.toBe('none')
    expect(ring.outline).toBeCloseTo(space.strong, 1)
    expect(ring.offset).toBeCloseTo(space.focusOffset, 1)
    const own = await rectOf(boxOf(views.nth(number), at))
    expect(ring.x).toBeGreaterThanOrEqual(own.x + space.border - 0.5)
    expect(right(ring)).toBeLessThanOrEqual(right(own) - space.border + 0.5)
    expect(ring.y).toBeGreaterThanOrEqual(own.y + space.border - 0.5)
    expect(bottom(ring)).toBeLessThanOrEqual(bottom(own) - space.border + 0.5)
    for (let other = 0; other < 3; other++) {
      if (other === at) continue
      expect(touches(ring, await rectOf(boxOf(views.nth(number), other)))).toBe(
        false,
      )
    }
  }

  // and the fill and border colour are animated only with no reduced-motion preference
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(boxOf(views.nth(0), 1)).not.toHaveCSS(
    'transition-duration',
    '0s',
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(boxOf(views.nth(0), 1)).toHaveCSS('transition-duration', '0s')
  await expect(boxOf(views.nth(0), 0)).toHaveCSS('transition-duration', '0s')
})

// ---- The boxes in the preview box, by the rule (R4-S5) ----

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
  test(`[web-item-true-false/R4-S5] The boxes are content-sized, wrap by a rule read from the DOM and never touch (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(120_000)
    // given an item with "Allow “not stated”" and three statements, one of 500 characters with
    // line breaks and one holding a word of 100 letters
    const lesson = await setup(page, playwright, baseURL, lang, 360)
    const item = await post(page, lesson.itemsPath, {
      type: 'true-false',
      payload: viewPayload(lang),
    })

    for (const run of previewRuns()) {
      const at = `${lang} ${run.name}`
      await page.setViewportSize({ width: run.width, height: 800 })
      await lesson.open(`?item=${item.id}`)
      const views = viewsOf(pane(page, lang))
      await expect(views).toHaveCount(3)
      if (run.hide) {
        await page
          .getByRole('button', { name: copy(lang).tree.hide, exact: true })
          .click()
      }
      await settle(page)
      const space = await viewSpace(page)

      // no container query and no width media query reaches the View
      expect(await widthRulesOn(views.first()), at).toEqual([])
      const reads = await Promise.all(
        [0, 1, 2].map((each) => readView(views.nth(each))),
      )
      info.annotations.push({
        type: 'measured',
        description: `${at}: box ${reads[0].fieldset.width} (cited ${run.cited})`,
      })

      // then the rules hold, and in `ru` at 360 the row is two lines
      expectBoxes(reads, space, at, info, lang === 'ru' && run.width === 360)
      for (const read of reads) {
        expect(
          read.boxes.map((each) => each.text),
          at,
        ).toEqual(viewWords(lang))
      }
      // the 100-letter word and the long statement wrap in the legend and are not clamped
      expect(reads[0].legendText).toBe(viewPayload(lang).statements[0].text)
      expect(reads[1].legendText).toContain(
        lang === 'ru' ? 'ы'.repeat(100) : hundred,
      )
      expect(reads[0].legend.height).toBeGreaterThan(reads[2].legend.height * 2)
      await noSideScroll(page)

      // and a focused box is not hidden by the sticky footer or the tab bar
      const last = boxOf(views.nth(2), 2).locator('input')
      await last.focus()
      await scrollSettled(page)
      expect(await notHidden(last), at).toBe(true)
      const covers = [await rectOf(pane(page, lang).locator('footer'))]
      if (phone)
        covers.push(
          await rectOf(
            page.getByRole('navigation', { name: copy(lang).rail.label }),
          ),
        )
      const focused = await rectOf(last)
      for (const cover of covers) {
        // the footer of the form column stands beside the second column, so a cover counts
        // only where it shares columns and rows with the box
        const across =
          Math.min(right(focused), right(cover)) - Math.max(focused.x, cover.x)
        const down =
          Math.min(bottom(focused), bottom(cover)) -
          Math.max(focused.y, cover.y)
        expect(Math.min(across, down), at).toBeLessThanOrEqual(1)
      }
    }

    // and the same rules hold on the lesson preview page at 1280
    if (!phone) {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(`${lesson.url}/preview`)
      const views = viewsOf(page.locator('main'))
      await expect(views).toHaveCount(3)
      await settle(page)
      const reads = await Promise.all(
        [0, 1, 2].map((each) => readView(views.nth(each))),
      )
      info.annotations.push({
        type: 'measured',
        description: `${lang} lesson preview at 1280: box ${reads[0].fieldset.width}`,
      })
      expectBoxes(reads, await viewSpace(page), `${lang} lesson preview`, info)
      await noSideScroll(page)
    }
  })
}

// ---- The lesson preview page (R4-S9) ----

const pickTexts = (lang: Lang) =>
  lang === 'ru'
    ? ['Москва — столица России.', 'Гид говорит по-итальянски.']
    : ['Water boils at 100 degrees Celsius at sea level.', sentenceTwo]
const sentenceTwo = 'The guide speaks Italian.'

test('[web-item-true-false/R4-S9] The lesson preview page shows the statements and sends nothing', async ({
  page,
  playwright,
  baseURL,
}, info) => {
  // given a lesson with a theory item and a titled true-false item of two statements
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Say hello.' },
  })
  const texts = pickTexts('en')
  await post(page, lesson.itemsPath, {
    type: 'true-false',
    title: 'Quick check',
    payload: {
      allowNotStated: true,
      statements: [
        { text: texts[0], answer: 'true' },
        { text: texts[1], answer: 'not-stated' },
      ],
    },
  })

  for (const width of phone ? [360] : [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${lesson.url}/preview`)
    const views = viewsOf(page.locator('main'))
    await expect(views).toHaveCount(2)
    await settle(page)
    const sent = recordRequests(page)
    const at = `at ${width}`

    // then the item shows its title, each statement as a fieldset with its legend and the
    // boxes in the stored order, and no "cannot be shown" line
    await expect(
      page.getByRole('heading', { name: 'Quick check' }),
    ).toBeVisible()
    expect(
      await views.evaluateAll((all) =>
        all.map((el) => el.querySelector('legend')?.textContent),
      ),
    ).toEqual(texts)
    await expect(page.getByText(en.studentLesson.unsupported)).toHaveCount(0)
    const reads = await Promise.all(
      [0, 1].map((each) => readView(views.nth(each))),
    )
    expectBoxes(reads, await viewSpace(page), at, info)
    await noSideScroll(page)

    // when the teacher picks an answer in each statement and changes the pick
    const input = (view: number, box: number) =>
      boxOf(views.nth(view), box).locator('input')
    await wordOf(views.nth(0), 1).click()
    await expect(input(0, 1)).toBeChecked()
    await wordOf(views.nth(1), 0).click()
    await wordOf(views.nth(0), 2).click()
    await expect(input(0, 2)).toBeChecked()
    await expect(input(0, 1)).not.toBeChecked()
    await expect(input(1, 0)).toBeChecked()

    // then no request was sent for the picks, no form and no button of the item stands, the
    // View announces nothing and holds no `data-*` attribute
    await settle(page)
    expect(
      sent.map((request) => request.url()),
      at,
    ).toEqual([])
    await expect(page.locator('main form')).toHaveCount(0)
    const root = views.first().locator('xpath=..')
    await expect(root.locator('button, form')).toHaveCount(0)
    await expect(
      root.locator('[aria-live], [role="status"], [role="alert"]'),
    ).toHaveCount(0)
    expect(
      await root.evaluate((el) =>
        [el, ...el.querySelectorAll('*')].some((each) =>
          each.getAttributeNames().some((attr) => attr.startsWith('data-')),
        ),
      ),
    ).toBe(false)
    expect(await root.evaluate((el) => el.outerHTML)).not.toContain(
      'not-stated',
    )
  }
})

// ---- The student's lesson page (R4-S10) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-true-false/R4-S10] A student sees the answer form of the live statements with one Send button (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    // given a lesson with a theory item and two true-false items, one with "Not stated" and one
    // with the setting off
    const texts = pickTexts(lang)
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
                {
                  type: 'true-false',
                  payload: {
                    allowNotStated: true,
                    statements: [
                      { text: texts[0], answer: 'true' },
                      { text: texts[1], answer: 'not-stated' },
                    ],
                  },
                },
                {
                  type: 'true-false',
                  payload: {
                    allowNotStated: false,
                    statements: [
                      { text: texts[1], answer: 'false' },
                      { text: texts[0], answer: 'true' },
                    ],
                  },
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
      const views = viewsOf(page.locator('main'))
      await expect(views).toHaveCount(4)
      await settle(page)
      const sent = recordRequests(page)
      const at = `${lang} at ${width}`

      // then the statements stand in the order received, "Not stated" only where the setting
      // is on, each item's fieldsets in one form with exactly one "Check" button, and there is
      // no "cannot be shown" line
      expect(
        await views.evaluateAll((all) =>
          all.map((el) => el.querySelector('legend')?.textContent),
        ),
      ).toEqual([texts[0], texts[1], texts[1], texts[0]])
      expect(
        await views.evaluateAll((all) =>
          all.map((el) => el.querySelectorAll('label').length),
        ),
      ).toEqual([3, 3, 2, 2])
      const forms = await views.evaluateAll((all) =>
        all.map((el) => {
          const form = el.closest('form')
          return form === null
            ? null
            : Array.from(document.querySelectorAll('form')).indexOf(form)
        }),
      )
      // every fieldset is in a form; the two of an item share it, and the items have two
      expect(forms, at).toEqual([0, 0, 1, 1])
      const send = page.getByRole('button', {
        name: copy(lang).studentLesson.check,
        exact: true,
      })
      await expect(send, at).toHaveCount(2)
      for (const each of [0, 1]) {
        await expect(
          page
            .locator('main form')
            .nth(each)
            .getByRole('button', {
              name: copy(lang).studentLesson.check,
              exact: true,
            }),
          at,
        ).toHaveCount(1)
      }
      await expect(
        page.getByText(copy(lang).studentLesson.unsupported),
      ).toHaveCount(0)

      // and the wrap follows the rule of R4-S5 read from the DOM, `ru` at 360 two rows, and
      // nothing scrolls sideways
      const reads = await Promise.all(
        [0, 1, 2, 3].map((each) => readView(views.nth(each))),
      )
      info.annotations.push({
        type: 'measured',
        description: `${at}: item column ${reads[0].fieldset.width} (cited ${width === 360 ? 336 : 640})`,
      })
      const space = await viewSpace(page)
      expectBoxes(
        reads.slice(0, 2),
        space,
        at,
        info,
        lang === 'ru' && width === 360,
      )
      expectBoxes(reads.slice(2), space, `${at}, no "Not stated"`, info)
      await expectNoSideScroll(page, at)

      // when the student picks an answer, the pick is a checked input and no request is sent
      await wordOf(views.nth(0), 1).click()
      await expect(boxOf(views.nth(0), 1).locator('input')).toBeChecked()
      await wordOf(views.nth(2), 0).click()
      await expect(boxOf(views.nth(2), 0).locator('input')).toBeChecked()
      await settle(page)
      expect(
        sent.map((request) => request.url()).filter((url) => !isFrameRead(url)),
        at,
      ).toEqual([])
    }
  })
}

// ---- The row and the picker (R1-S4) ----

const rowTexts = {
  en: {
    theory: 'Hello, my name is Anna.',
    statement:
      'Water boils at 100 degrees Celsius at sea level, which is why mountaineers need more time to cook rice high in the mountains.',
  },
  ru: {
    theory: 'Здравствуйте, меня зовут Анна.',
    statement:
      'Вода кипит при ста градусах Цельсия на уровне моря, поэтому в горах рис варится дольше, чем в долине.',
  },
} as const

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-true-false/R1-S4] The row shows the icon, the short name and the statement, wrapped, and the picker the new entry (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a part with a theory item and a true-false item with a long first statement
    const texts = rowTexts[lang]
    const lesson = await setup(page, playwright, baseURL, lang, 1280)
    await post(page, lesson.itemsPath, {
      type: 'theory',
      payload: { text: texts.theory },
    })
    const item = await post(page, lesson.itemsPath, {
      type: 'true-false',
      payload: {
        allowNotStated: false,
        statements: [
          { text: texts.statement, answer: 'true' },
          {
            text: lang === 'ru' ? 'Второе утверждение.' : 'Second.',
            answer: 'false',
          },
        ],
      },
    })
    const list = (view: Page) =>
      view.getByRole('list', {
        name: copy(lang).items.listLabel.replace('{{title}}', 'Vocabulary'),
      })
    const short = copy(lang).items.types.trueFalse.short

    for (const width of phone ? [360] : [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await lesson.open()
      const at = `${lang} at ${width}`
      const row = list(page).getByRole('button', {
        name: `${short}, ${texts.statement}`,
        exact: true,
      })
      await expect(row).toBeVisible()
      await settle(page)

      // when the teacher opens the lesson page, then the row has the muted icon, the short name
      // in the type column without breaking the word, and the whole first line wrapped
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
      expect(read.text, at).toBe(texts.statement)
      expect(read.ellipsis, at).not.toBe('ellipsis')
      expect(['none', '', 'normal'], at).toContain(read.clamp)
      expect(read.textOver, at).toBeLessThanOrEqual(0)
      expect(read.textHeight, at).toBeGreaterThanOrEqual(
        read.textLines * read.line - 1,
      )
      if (width === 360) expect(read.textLines, at).toBeGreaterThan(1)
      // the theory row beside it has no mark, and nothing scrolls sideways
      await expect(
        list(page).getByRole('button', { name: new RegExp(texts.theory) }),
      ).not.toHaveAttribute('aria-current', /.*/)
      await noSideScroll(page)

      // when the teacher opens the picker, the group "Questions" holds the four entries before
      // "Order and match", "True or false" in 600 with its muted description and its icon
      await page
        .getByRole('button', { name: copy(lang).items.add })
        .first()
        .click()
      const picker = page.getByRole('list', {
        name: copy(lang).items.picker.label,
      })
      await expect(picker).toBeVisible()
      const questions = picker.getByRole('list', {
        name: copy(lang).items.groups.questions,
      })
      const full = (code: 'test' | 'trueFalse' | 'numeric' | 'freeText') =>
        copy(lang).items.types[code].full
      await expect(questions.getByRole('button')).toHaveCount(4)
      for (const [each, code] of (
        ['test', 'trueFalse', 'numeric', 'freeText'] as const
      ).entries())
        await expect(questions.getByRole('button').nth(each)).toContainText(
          full(code),
        )
      const after = await rectOf(
        picker.getByRole('list', { name: copy(lang).items.groups.orderMatch }),
      )
      const before = await rectOf(questions)
      expect(bottom(before), at).toBeLessThanOrEqual(after.y + 1)
      const entry = questions.getByRole('button').nth(1)
      await expect(entry).toContainText(
        copy(lang).items.types.trueFalse.description,
      )
      await expect(entry.locator('svg')).toHaveCount(1)
      await expect(
        entry.getByText(full('trueFalse'), { exact: true }),
      ).toHaveCSS('font-weight', '600')
      await expect(
        entry.getByText(copy(lang).items.types.trueFalse.description, {
          exact: true,
        }),
      ).toHaveCSS(
        'color',
        await resolved(page, 'color', 'var(--color-text-muted)'),
      )
      await noSideScroll(page)
      await page.keyboard.press('Escape')
      await expect(picker).toHaveCount(0)

      // when the teacher chooses the row, the editor heading is the full name, and where the
      // outline stays beside it the row is marked as selected
      await row.click()
      await expect(
        pane(page, lang).getByRole('heading', {
          level: 2,
          name: copy(lang).items.types.trueFalse.full,
        }),
      ).toBeVisible()
      await expect(pane(page, lang)).toContainText(texts.statement)
      if (width > 360) await expect(row).toHaveAttribute('aria-current', 'true')
      await noSideScroll(page)
      expect(String(item.id)).not.toBe('')
    }
  })
}
