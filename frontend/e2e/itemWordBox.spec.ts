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

// The "Gap fill with a word box" item type (web-item-word-box R1, R2) against the real backend:
// the row in the outline, the picker's group, the draft flow, Discard, the layout of the three
// fields and the limits with the sticky footer. A run is 1280 CSS px wide on desktop-chromium
// and 360 on the two phone projects; the layout is asserted as a rule read from the DOM and no
// width is fixed; the widths a run measures are attached to the test as annotations. The View
// (R3) and the pages are group 7, below.

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

type Lang = 'en' | 'ru'

const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

// A teacher and a course through the API; `fresh` makes a lesson "Greetings" with one part
// "Vocabulary" and the width of the run set. The course of a Russian run teaches no language
// (`null`), as the other item specs have it.
async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang = 'en',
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
  const fresh = async (width = phone ? 360 : 1280, height = 860) => {
    const lesson = await post(page, lessons, { title: 'Greetings' })
    const part = await post(page, `${lessons}/${lesson.id}/parts`, {
      title: 'Vocabulary',
    })
    const itemsPath = `${lessons}/${lesson.id}/parts/${part.id}/items`
    const url = `/teacher/courses/${course.id}/lessons/${lesson.id}`
    await page.setViewportSize({ width, height })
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
  return { fresh }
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
const textArea = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.wordBox.label,
    exact: true,
  })
const extraArea = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.wordBox.extraLabel,
    exact: true,
  })
const titleInput = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.editor.titleLabel,
    exact: true,
  })
const fieldOf = (control: Locator) => control.locator('xpath=..')
// The word box group of the editor (not the View's box of the preview, which has no note).
const boxOf = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByText(copy(lang).items.wordBox.boxNote, { exact: true })
    .locator('xpath=..')
const chipsOf = (page: Page, lang: Lang = 'en') =>
  boxOf(page, lang).locator('ul > li')

// "Add item", then the entry "Gap fill with a word box" (or «Пропуски со списком слов»).
async function pickWordBox(page: Page, lang: Lang = 'en') {
  // a pick is ignored while the part's items are still loading: wait for the empty part
  await expect(page.getByText(copy(lang).items.empty)).toBeVisible()
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  const entry = page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      name: new RegExp(copy(lang).items.types.gapFillWordBox.full),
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

const saveResponse = (page: Page) =>
  page.waitForResponse(
    (item) =>
      ['POST', 'PATCH'].includes(item.request().method()) &&
      /\/items(\/[^/?]+)?$/.test(item.url()),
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
async function overlaps(page: Page, locator: Locator, lang: Lang = 'en') {
  const covers = [(await pane(page, lang).locator('footer').boundingBox())!]
  const bar = page.getByRole('navigation', { name: copy(lang).rail.label })
  if (page.viewportSize()!.width <= 400 && (await bar.isVisible()))
    covers.push((await bar.boundingBox())!)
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
const near = (a: number, b: number, by = 1) =>
  expect(Math.abs(a - b), `${a} is within ${by} of ${b}`).toBeLessThanOrEqual(
    by,
  )
const touches = (a: Rect, b: Rect) =>
  a.x < right(b) && right(a) > b.x && a.y < bottom(b) && bottom(a) > b.y

const t = (text: string) => ({ type: 'text', text })
const g = (answer: string) => ({ type: 'gap', answer })

// ---- The row in the outline and the picker's group (R1-S4) ----

const rowText = (lang: Lang) =>
  lang === 'ru'
    ? 'Я иду в ___ каждый день недели, даже в праздники.'
    : 'I have a ___ to school every single day of the week, even on holidays.'

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-word-box/R1-S4] The row shows the icon, the short name and the text, wrapped (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a part with a theory item and a word-box item, at 80rem and at 360 CSS px
    const lesson = await (
      await setup(page, playwright, baseURL, lang)
    ).fresh(1280)
    const theory =
      lang === 'ru' ? 'Привет, меня зовут Анна.' : 'Hello, my name is Anna.'
    await post(page, lesson.itemsPath, {
      type: 'theory',
      payload: { text: theory },
    })
    const [before, after] =
      lang === 'ru'
        ? ['Я иду в ', ' каждый день недели, даже в праздники.']
        : [
            'I have a ',
            ' to school every single day of the week, even on holidays.',
          ]
    await post(page, lesson.itemsPath, {
      type: 'gap-fill-word-box',
      payload: {
        segments: [t(before), g(lang === 'ru' ? 'школу' : 'bag'), t(after)],
        extraWords: [],
      },
    })
    const short = copy(lang).items.types.gapFillWordBox.short
    const full = rowText(lang)

    for (const width of phone ? [360] : [1280, 360]) {
      await page.setViewportSize({ width, height: 860 })
      await lesson.open()
      const at = `${lang} at ${width}`

      // the picker's group "Gaps" lists the entry after "List choice", with its icon
      const kinds = copy(lang).items
      await page.getByRole('button', { name: kinds.add }).first().click()
      const group = page
        .getByRole('list', { name: kinds.picker.label })
        .getByRole('list', { name: kinds.groups.gaps })
      const entries = group.getByRole('button')
      await expect(entries, at).toHaveCount(3)
      await expect(entries.nth(1), at).toContainText(kinds.types.dropdown.full)
      await expect(entries.nth(2), at).toContainText(
        kinds.types.gapFillWordBox.full,
      )
      await expect(entries.nth(2), at).toContainText(
        kinds.types.gapFillWordBox.description,
      )
      await expect(entries.nth(2).locator('svg'), at).toHaveCount(1)
      await lesson.open()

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
          name: copy(lang).items.types.gapFillWordBox.full,
        }),
      ).toBeVisible()
      await expect(textArea(page, lang)).toHaveValue(
        full.replace('___', `[${lang === 'ru' ? 'школу' : 'bag'}]`),
      )
      if (width > 360) await expect(row).toHaveAttribute('aria-current', 'true')
      await noSideScroll(page)
    }
  })
}

// ---- The pick and the first Save (R1-S5), Discard (R1-S6) ----

const limitsLine = (gaps: number) =>
  `Gaps: ${gaps} of 25. An answer is up to 100 characters. Text between gaps: up to 500 characters.`

test('[web-item-word-box/R1-S5] A pick of "Gap fill with a word box" opens the draft and the first Save creates the item, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await (await setup(page, playwright, baseURL)).fresh()
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)

  // when the teacher activates the entry
  await pickWordBox(page)

  // then no request was sent, the editor shows the text area and the extra words empty, the
  // limits line, the count line, the box note and the muted lines
  await expect(textArea(page)).toHaveValue('')
  await expect(extraArea(page)).toHaveValue('')
  await expect(
    pane(page).getByText(limitsLine(0), { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByText('0 of 10 extra words', { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByText(en.items.wordBox.boxNote, { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByText(en.items.wordBox.boxEmpty, { exact: true }),
  ).toBeVisible()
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
        name: 'Words, Not saved yet',
        exact: true,
      }),
    ).toBeVisible()
  }
  await expect(page).toHaveURL(/\?item=new$/)

  // when the text and an extra word are typed, then the counts and the chips follow
  await textArea(page).fill('I have a [cat].')
  await extraArea(page).fill('dog')
  await expect(
    pane(page).getByText(limitsLine(1), { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByText('1 of 10 extra words', { exact: true }),
  ).toBeVisible()
  await expect(chipsOf(page)).toHaveText(['cat', 'dog'])
  expect(writes(sent)).toEqual([])

  // and "Save" is pressed once
  const [response] = await Promise.all([
    saveResponse(page),
    saveButton(page).click(),
  ])

  // then exactly one POST was sent, with that body and no title
  const posts = writes(sent)
  expect(posts).toHaveLength(1)
  expect(posts[0].method()).toBe('POST')
  expect(posts[0].postDataJSON()).toEqual({
    type: 'gap-fill-word-box',
    payload: {
      segments: [
        { type: 'text', text: 'I have a ' },
        { type: 'gap', answer: 'cat' },
        { type: 'text', text: '.' },
      ],
      extraWords: ['dog'],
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
      name: en.items.types.gapFillWordBox.full,
    }),
  ).toBeFocused()
  await expect(
    pane(page).getByRole('heading', { name: en.items.editor.preview.heading }),
  ).toBeVisible()
  await expect(pane(page).getByText(en.items.wordBox.view.hint)).toBeVisible()

  // and the part holds exactly one row with the new id (at 360 after the back button)
  if (phone) {
    await expect(backButton(page)).toBeVisible()
    await backButton(page).click()
  }
  await expect(outline(page).getByRole('button')).toHaveCount(1)
  await expect(
    outline(page).getByRole('button', {
      name: 'Words, I have a ___.',
      exact: true,
    }),
  ).toBeVisible()
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as { id: string | number }[]
  expect(listed.map((item) => item.id)).toEqual([created.id])
  expect(writes(sent)).toHaveLength(1)
})

test('[web-item-word-box/R1-S6] Discarding an edited word-box draft sends nothing, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and edited with a text and an extra word
  const lesson = await (await setup(page, playwright, baseURL)).fresh()
  await lesson.open()
  await pickWordBox(page)
  const sent = recordRequests(page)
  await textArea(page).fill('I have a [cat].')
  await extraArea(page).fill('dog')
  await expect(
    pane(page).getByText(limitsLine(1), { exact: true }),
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

// ---- The layout of the three fields (R2-S2) ----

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

const hundred = (lang: Lang, letter = 0) =>
  (lang === 'ru' ? ['я', 'ю'] : ['a', 'b'])[letter].repeat(100)

const layoutPayload = (lang: Lang) => {
  const short =
    lang === 'ru'
      ? ['кот', 'пёс', 'дом', 'лес', 'мир', 'сад', 'мяч', 'нос']
      : ['cat', 'dog', 'sun', 'bag', 'pen', 'cup', 'map', 'egg']
  return {
    segments: [
      t(lang === 'ru' ? 'Слово ' : 'The word '),
      g(hundred(lang)),
      ...short.flatMap((word, at) => [t(` ${at} `), g(word)]),
      t('.'),
    ],
    extraWords: [hundred(lang, 1), lang === 'ru' ? 'рыба' : 'fish'],
  }
}

const layoutWidths = () => (phone ? [360] : [1280, 1440, 1600, 1920])

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-word-box/R2-S2] The fields stack at every width, and nothing touches or overflows (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(180_000)
    // given an item with a word of 100 letters as an answer and as an extra word and eight
    // short gaps
    const lesson = await (
      await setup(page, playwright, baseURL, lang)
    ).fresh(layoutWidths()[0], 800)
    const item = await post(page, lesson.itemsPath, {
      type: 'gap-fill-word-box',
      payload: layoutPayload(lang),
    })
    const coarse = await page.evaluate(
      () => window.matchMedia('(pointer: coarse)').matches,
    )
    expect(coarse, 'the phone projects have a touch pointer').toBe(phone)

    for (const width of layoutWidths()) {
      await page.setViewportSize({ width, height: 800 })
      await lesson.open(`?item=${item.id}`)
      await expect(extraArea(page, lang)).toBeVisible()
      await expect(extraArea(page, lang)).toHaveValue(
        layoutPayload(lang).extraWords.join('\n'),
      )
      await settle(page)
      const at = `${lang} at ${width}`

      const space = {
        inline: await px(page, '--space-inline'),
        adjacent: await px(page, '--space-adjacent'),
        block: await px(page, '--space-block'),
        strong: await px(page, '--border-width-strong'),
        focusOffset: await px(page, '--focus-offset'),
      }
      const title = titleInput(page, lang)
      const area = textArea(page, lang)
      const extra = extraArea(page, lang)
      const formColumn = await rectOf(title)
      info.annotations.push({
        type: 'measured',
        description: `${at}: form column ${formColumn.width}`,
      })

      // the three fields are stacked blocks, each as wide as the form column, the left edges
      // equal, and no container query and no width media query reaches them
      const textField = fieldOf(area)
      const extraField = fieldOf(extra)
      const box = boxOf(page, lang)
      const blocks = await Promise.all(
        [textField, extraField, box].map((each) => rectOf(each)),
      )
      for (const each of blocks) {
        near(each.width, formColumn.width, 0.5)
        near(each.x, formColumn.x, 0.5)
      }
      for (const scope of [textField, extraField, box])
        expect(await widthRulesOn(scope), at).toEqual([])

      // the label, the text area, the hint and the limits (or count) line of a field are
      // `--space-adjacent` apart; the fields are `--space-block` apart
      for (const field of [textField, extraField]) {
        const parts = field.locator(':scope > *')
        await expect(parts).toHaveCount(4)
        const boxes = await Promise.all(
          [0, 1, 2, 3].map((each) => rectOf(parts.nth(each))),
        )
        for (const each of [1, 2, 3])
          near(boxes[each].y - bottom(boxes[each - 1]), space.adjacent, 1)
        for (const each of boxes) {
          near(each.x, formColumn.x, 0.5)
          expect(
            right(each),
            `${at}: a line wraps inside its field`,
          ).toBeLessThanOrEqual(right(formColumn) + 0.5)
        }
        // the hint, the limits and the count wrap without clipping
        for (const each of [2, 3]) {
          const over = await parts
            .nth(each)
            .evaluate((el) => el.scrollWidth - el.clientWidth)
          expect(
            over,
            `${at}: line ${each} is not clipped`,
          ).toBeLessThanOrEqual(0)
        }
      }
      near(blocks[1].y - bottom(blocks[0]), space.block, 1.5)
      near(blocks[2].y - bottom(blocks[1]), space.block, 1.5)
      const boxParts = box.locator(':scope > *')
      await expect(boxParts).toHaveCount(3)
      const boxBoxes = await Promise.all(
        [0, 1, 2].map((each) => rectOf(boxParts.nth(each))),
      )
      near(boxBoxes[1].y - bottom(boxBoxes[0]), space.adjacent, 1)
      near(boxBoxes[2].y - bottom(boxBoxes[1]), space.adjacent, 1)
      const noteOver = await boxParts
        .nth(1)
        .evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(noteOver).toBeLessThanOrEqual(0)

      // the chips wrap in a row, `--space-inline` apart on a line and between lines, none
      // touches another, the chip of 100 letters wraps inside itself
      const list = chipsOf(page, lang)
      await expect(list).toHaveCount(11)
      const listBox = await rectOf(boxParts.nth(2))
      const chipBoxes = await Promise.all(
        Array.from({ length: 11 }, (_, each) => rectOf(list.nth(each))),
      )
      for (const [each, chip] of chipBoxes.entries()) {
        expect(right(chip), `${at} chip ${each}`).toBeLessThanOrEqual(
          right(listBox) + 0.5,
        )
        expect(chip.x).toBeGreaterThanOrEqual(listBox.x - 0.5)
        for (const other of chipBoxes.slice(each + 1))
          expect(touches(chip, other), `${at} chips touch`).toBe(false)
        const next = chipBoxes[each + 1]
        if (next === undefined) continue
        if (Math.abs(next.y - chip.y) < 1)
          near(next.x - right(chip), space.inline, 1)
        else
          expect(
            next.y - bottom(chip),
            `${at}: lines of chips`,
          ).toBeGreaterThanOrEqual(space.inline - 1)
      }
      await expect(list.first()).toHaveCSS('overflow-wrap', 'anywhere')
      for (const each of [0, 1, 2]) {
        const over = await list
          .nth(each)
          .evaluate((el) => el.scrollWidth - el.clientWidth)
        expect(over).toBeLessThanOrEqual(0)
      }
      // the longest chip is the 100-letter answer: wider than a short word and still inside
      const widest = Math.max(...chipBoxes.map((chip) => chip.width))
      expect(widest).toBeLessThanOrEqual(listBox.width + 0.5)

      // the focus ring of each text area (2px, offset 2px) is complete and touches nothing
      const live = async () => ({
        title: await rectOf(title),
        area: await rectOf(area),
        extra: await rectOf(extra),
        chips: await Promise.all(
          Array.from({ length: 11 }, (_, each) => rectOf(list.nth(each))),
        ),
      })
      for (const [name, control] of [
        ['text', area],
        ['extra', extra],
      ] as const) {
        const ring = await ringOf(control)
        const around = await live()
        expect(ring.style, `${at} ${name}`).not.toBe('none')
        expect(ring.outline, `${at} ${name}`).toBeCloseTo(space.strong, 1)
        expect(ring.offset, `${at} ${name}`).toBeCloseTo(space.focusOffset, 1)
        expect(ring.x, `${at} ${name}`).toBeGreaterThanOrEqual(0)
        expect(ring.x + ring.width, `${at} ${name}`).toBeLessThanOrEqual(width)
        for (const other of [around.title, around.chips].flat()) {
          expect(touches(ring, other), `${at} ${name} ring`).toBe(false)
        }
        expect(
          touches(ring, name === 'text' ? around.extra : around.area),
        ).toBe(false)
      }

      // the lines of an error stand `--space-adjacent` under the hint or the count line (the
      // check stops Save: a blank answer and a repeated extra word, so no request is sent)
      await area.fill('[ ] [x]')
      await extra.fill('x\nx')
      const sent = recordRequests(page)
      await saveButton(page, lang).click()
      const textLines = textField.locator(':scope > ul')
      const extraLines = extraField.locator(':scope > ul')
      await expect(textLines).toHaveCount(1)
      await expect(extraLines).toHaveCount(1)
      await scrollSettled(page)
      for (const [field, lines] of [
        [textField, textLines],
        [extraField, extraLines],
      ] as const) {
        const last = field.locator(':scope > p').last()
        near(
          (await rectOf(lines)).y - bottom(await rectOf(last)),
          space.adjacent,
          1,
        )
        expect(right(await rectOf(lines))).toBeLessThanOrEqual(
          right(formColumn) + 0.5,
        )
      }
      expect(writes(sent), `${at}: the check sends nothing`).toEqual([])
      await noSideScroll(page)
    }
  })
}

// ---- The limits and the sticky footer (R2-S18) ----

const letters = (count: number, letter = 'a') => letter.repeat(count)
const twentySix = Array.from({ length: 26 }, (_, at) =>
  String.fromCharCode(97 + at),
)
const answers25 = Array.from(
  { length: 25 },
  (_, at) => `${String.fromCharCode(97 + at)}${letters(99, 'z')}`,
)
const extras10 = Array.from(
  { length: 10 },
  (_, at) => `${String.fromCharCode(65 + at)}${letters(99, 'Z')}`,
)

type Filling = {
  id: string
  text: string
  extras: string
  // where the 400 puts its message: the text area or the extra words
  at: 'text' | 'extra' | null
  message?: string | RegExp
}

const fillings: Filling[] = [
  {
    id: '(a) the untouched draft',
    text: '',
    extras: '',
    at: 'text',
    message: en.items.wordBox.errors.noGap,
  },
  {
    id: '(b) 26 gaps',
    text: twentySix.map((each) => `[${each}]`).join(''),
    extras: '',
    at: 'text',
    message: 'Use at most 25 gaps.',
  },
  {
    id: '(c) an answer of 101 letters',
    text: `[${letters(101, 'M')}]`,
    extras: '',
    at: 'text',
    message: /^An answer in gap 1 “.*M.*” is longer than 100 characters\.$/,
  },
  {
    id: '(d) 11 extra words',
    text: '[a]',
    extras: Array.from({ length: 11 }, (_, at) => `w${at + 1}`).join('\n'),
    at: 'extra',
    message: 'Use at most 10 extra words.',
  },
  {
    id: '(e) an extra word of 101 letters',
    text: '[a]',
    extras: letters(101, 'e'),
    at: 'extra',
    message: '1 extra word is longer than 100 characters. Shorten it.',
  },
  {
    id: '(f) a text of 501 letters before a gap',
    text: `${letters(501, 't')}[a]`,
    extras: '',
    at: 'text',
    message:
      'The text before gap 1 is longer than 500 characters. Add a gap or shorten it.',
  },
  {
    id: '(g) 25 gaps of 100 letters and 10 extra words of 100 letters',
    text: answers25.map((each) => `[${each}]`).join(''),
    extras: extras10.join('\n'),
    at: null,
  },
]

for (const filling of fillings) {
  test(`[web-item-word-box/R2-S18] The real backend answers ${filling.id} and the message stands at its control`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(180_000)
    const account = await setup(page, playwright, baseURL)
    for (const saved of [false, true]) {
      for (const width of phone ? [360] : [1280, 360]) {
        // given a draft (and in a further run a saved item) in the editor at this width
        const lesson = await account.fresh(width, 800)
        const at = `${saved ? 'saved' : 'draft'} at ${width}`
        let id: string | number | undefined
        if (saved) {
          id = (
            await post(page, lesson.itemsPath, {
              type: 'gap-fill-word-box',
              payload: { segments: [t('x '), g('a')], extraWords: [] },
            })
          ).id
          await lesson.open(`?item=${id}`)
          await expect(textArea(page)).toHaveValue('x [a]')
        } else {
          await lesson.open()
          await pickWordBox(page)
        }
        const sent = recordRequests(page)
        if (filling.text !== '' || saved)
          await textArea(page).fill(filling.text)
        if (filling.extras !== '') await extraArea(page).fill(filling.extras)

        // when the teacher presses "Save"
        const [response] = await Promise.all([
          saveResponse(page),
          saveButton(page).click(),
        ])
        await settle(page)

        // then one request is sent: with the body of the typed text for (a)
        const requests = writes(sent)
        expect(requests, at).toHaveLength(1)
        expect(requests[0].method(), at).toBe(saved ? 'PATCH' : 'POST')
        if (filling.id.startsWith('(a)') && !saved) {
          expect(requests[0].postDataJSON(), at).toEqual({
            type: 'gap-fill-word-box',
            payload: { segments: [], extraWords: [] },
          })
        }

        if (filling.at === null) {
          // (g): the limits are inclusive, the saved item shows the limits line, the count
          // line and 35 chips; nothing scrolls sideways and the footer keeps its place
          expect(response.status(), at).toBe(saved ? 200 : 201)
          await expect(
            pane(page).getByText(en.items.editor.note.saved, { exact: true }),
          ).toBeVisible()
          await expect(
            pane(page).getByText(limitsLine(25), { exact: true }),
          ).toBeVisible()
          await expect(
            pane(page).getByText('10 of 10 extra words', { exact: true }),
          ).toBeVisible()
          await expect(chipsOf(page)).toHaveCount(35)
          await noSideScroll(page)
          await expect(saveButton(page)).toBeInViewport({ ratio: 1 })
          expect(await notHidden(saveButton(page))).toBe(true)
          const footer = (await pane(page).locator('footer').boundingBox())!
          const viewport = page.viewportSize()!
          expect(footer.y).toBeGreaterThanOrEqual(0)
          expect(footer.y + footer.height).toBeLessThanOrEqual(viewport.height)
          for (const control of [textArea(page), extraArea(page)]) {
            await control.scrollIntoViewIfNeeded()
            await control.focus()
            await expectClear(page, control)
          }
          continue
        }

        // the answer is the 400 of the backend: VALIDATION_FAILED with errors at the paths
        expect(response.status(), at).toBe(400)
        const problem = (await response.json()) as {
          code: string
          errors: { field: string; code: string }[]
        }
        expect(problem.code, at).toBe('VALIDATION_FAILED')
        expect(problem.errors.length, at).toBeGreaterThan(0)
        if (filling.id.startsWith('(a)')) {
          expect(problem.errors, at).toEqual([
            expect.objectContaining({
              field: 'payload.segments',
              code: 'REQUIRED',
            }),
          ])
        }
        info.annotations.push({
          type: 'measured',
          description: `${filling.id} ${at}: ${problem.errors
            .map((error) => `${error.field} ${error.code}`)
            .join(', ')}`,
        })

        // and the message stands under its control, which is marked and focused, no banner
        const control = filling.at === 'text' ? textArea(page) : extraArea(page)
        const other = filling.at === 'text' ? extraArea(page) : textArea(page)
        const field = fieldOf(control)
        const message = field.getByText(filling.message!, {
          exact: typeof filling.message === 'string',
        })
        await expect(message, at).toBeVisible()
        expect(
          (await rectOf(message)).y,
          `${at}: the message is under the control`,
        ).toBeGreaterThanOrEqual(bottom(await rectOf(control)) - 1)
        await expect(control, at).toHaveAttribute('aria-invalid', 'true')
        await expect(other, at).not.toHaveAttribute('aria-invalid', 'true')
        await expect(control, at).toBeFocused()
        await expect(pane(page).getByRole('alert'), at).toHaveCount(0)
        if (filling.id.startsWith('(a)')) {
          // the danger border and the alert icon; the draft is still not saved
          await expect(control, at).toHaveCSS(
            'border-top-color',
            await resolved(
              page,
              'border-top-color',
              'var(--color-danger-text)',
            ),
          )
          await expect(
            field
              .locator('li', { hasText: filling.message as string })
              .locator('svg'),
          ).toHaveCount(1)
          if (!saved) {
            await expect(
              pane(page).getByText(en.items.draft.notSaved, { exact: true }),
            ).toBeVisible()
            if (width === 360)
              await expect(
                page.getByRole('list', { name: en.parts.listLabel }),
              ).toHaveCount(0)
            else {
              await expect(outline(page).getByRole('button')).toHaveCount(1)
              await expect(
                outline(page).getByRole('button', {
                  name: 'Words, Not saved yet',
                  exact: true,
                }),
              ).toBeVisible()
            }
          }
        }
        if (width === 360) {
          await noSideScroll(page)
          await expectClear(page, control)
        }
      }
    }
  })
}

// ---- The View: the preview box, the lesson preview page and the student page (R3, R4) ----

const viewText = (lang: Lang) => copy(lang).items.wordBox.view
const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{\{(\w+)(?:, \w+)?\}\}/g, (_, key: string) =>
    String(values[key]),
  )

// The n-th View of a scope (the instruction line stands first in it).
const viewAt = (scope: Locator | Page, lang: Lang, at = 0) =>
  scope
    .getByText(viewText(lang).hint, { exact: true })
    .nth(at)
    .locator('xpath=..')
const wordsOf = (view: Locator) => view.locator('ul button')
const gapsOf = (view: Locator) => view.locator('p button')
const againOf = (view: Locator, lang: Lang) =>
  view.getByRole('button', { name: viewText(lang).startAgain, exact: true })
const statusOf = (view: Locator) => view.getByRole('status')
const wordNamed = (view: Locator, text: string) =>
  view.locator('ul').getByRole('button', { name: text, exact: true })
const statusText = (view: Locator) =>
  statusOf(view).evaluate((el) => el.textContent)

// The word-box content of the first scenarios: "dog", "bird" and "cat" in the box (in the order
// `project` gives them), two gaps.
const firstContent = {
  segments: [t('I have a '), g('cat'), t(' and a '), g('dog'), t('.')],
  extraWords: ['bird'],
}

const shortWords = (lang: Lang) =>
  lang === 'ru'
    ? ['кот', 'пёс', 'дом', 'лес', 'мир', 'сад', 'мяч', 'нос']
    : ['cat', 'dog', 'sun', 'bag', 'pen', 'cup', 'map', 'egg']
const shortExtras = (lang: Lang) =>
  lang === 'ru' ? ['рак', 'мак', 'вол', 'гриб'] : ['pig', 'hen', 'ant', 'bus']

// R3-S10: eight short gaps in a text with line breaks, a box of twelve short words and a word of
// 100 letters with no space, as the answer of the first gap and as an extra word.
const wrapContent = (lang: Lang) => ({
  segments: [
    t(lang === 'ru' ? 'Слово\n' : 'The word\n'),
    g(hundred(lang)),
    ...shortWords(lang).flatMap((word, at) => [t(`\n${at + 1} `), g(word)]),
    t('.'),
  ],
  extraWords: [hundred(lang, 1), ...shortExtras(lang)],
})

// The second content of R3-S10: 25 gaps in a text that wraps over many lines.
const manyContent = (lang: Lang) => ({
  segments: [
    ...Array.from({ length: 25 }, (_, at) => [
      t(
        lang === 'ru'
          ? `Предложение номер ${at + 1} достаточно длинное, чтобы переноситься на несколько строк, и в нём есть `
          : `Sentence number ${at + 1} is long enough to wrap over several lines and has a `,
      ),
      g(`${lang === 'ru' ? 'с' : 'w'}${at + 1}`),
    ]).flat(),
    t('.'),
  ],
  extraWords: [],
})

type Tokens = Awaited<ReturnType<typeof tokensOf>>
async function tokensOf(page: Page) {
  return {
    adjacent: await px(page, '--space-adjacent'),
    inline: await px(page, '--space-inline'),
    group: await px(page, '--space-group'),
    control: await px(page, '--control-height'),
    answer: await px(page, '--answer-width'),
    border: await px(page, '--border-width'),
    strong: await px(page, '--border-width-strong'),
  }
}

// What the layout of one View is: the box's list, the text's paragraph, every word button and
// every gap button, "Start again", with what the wrap rule needs.
function readView(view: Locator) {
  return view.evaluate((root) => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }
    const number = (value: string) => parseFloat(value) || 0
    // the lines and the right edge of the text a button shows (the hidden name is skipped)
    const lines = (el: Element) => {
      const tops = new Set<number>()
      let textRight = 0
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (getComputedStyle(node.parentElement!).position === 'absolute')
          continue
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const r of range.getClientRects()) {
          if (r.width === 0) continue
          tops.add(Math.round(r.top))
          textRight = Math.max(textRight, r.right)
        }
      }
      return { lines: tops.size, textRight }
    }
    const button = (el: Element) => {
      const style = getComputedStyle(el)
      const outer = rect(el)
      const read = lines(el)
      return {
        ...outer,
        text: el.textContent ?? '',
        overflow: el.scrollWidth - el.clientWidth,
        lines: read.lines,
        lineHeight: number(style.lineHeight),
        textOutside: read.textRight > outer.x + outer.width + 0.5,
        wrap: style.overflowWrap,
        minWidth: number(style.minWidth),
        // `--answer-width` is in `ch`: its length in the font of this button
        answerWidth: (() => {
          const probe = document.createElement('div')
          probe.style.font = style.font
          probe.style.width = 'var(--answer-width)'
          el.parentElement!.append(probe)
          const width = probe.getBoundingClientRect().width
          probe.remove()
          return width
        })(),
        maxWidth: style.maxWidth,
        paddingTop: number(style.paddingTop),
        paddingBottom: number(style.paddingBottom),
        marginTop: number(style.marginTop),
        marginBottom: number(style.marginBottom),
        marginLeft: number(style.marginLeft),
        marginRight: number(style.marginRight),
        verticalAlign: style.verticalAlign,
      }
    }
    const container = (el: Element) => {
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
      }
    }
    const list = root.querySelector('ul')!
    const text = root.children[2]
    const start = [...root.querySelectorAll('button')].at(-1)!
    return {
      view: { ...rect(root), overflow: root.scrollWidth - root.clientWidth },
      box: container(list),
      words: [...list.querySelectorAll('button')].map(button),
      text: container(text),
      gaps: [...text.querySelectorAll('button')].map(button),
      start: rect(start),
    }
  })
}
type ViewRead = Awaited<ReturnType<typeof readView>>

// R3-S10: the wrap rule of the box, read from the boxes; no count of lines or of buttons per
// line.
function expectWrapRule(read: ViewRead, tokens: Tokens, at: string) {
  expect(read.view.overflow, `${at}: view overflow`).toBeLessThanOrEqual(0)
  const { box, text } = read
  near(box.columnGap, tokens.inline, 0.5)
  near(box.rowGap, tokens.inline, 0.5)
  expect(box.overflow, `${at}: box overflow`).toBeLessThanOrEqual(0)
  expect(text.overflow, `${at}: text overflow`).toBeLessThanOrEqual(0)
  for (const word of read.words) {
    const label = `${at} word "${word.text.slice(0, 12)}"`
    expect(word.x, label).toBeGreaterThanOrEqual(box.contentLeft - 0.5)
    expect(right(word), label).toBeLessThanOrEqual(box.contentRight + 0.5)
    expect(word.height, label).toBeGreaterThanOrEqual(tokens.control - 0.5)
    expect(word.overflow, label).toBeLessThanOrEqual(0)
    expect(word.textOutside, label).toBe(false)
    expect(word.wrap, label).toBe('anywhere')
    // a word of 100 letters wraps inside its own button
    if (word.text.length >= 100) {
      expect(word.lines, label).toBeGreaterThanOrEqual(2)
      expect(word.height, label).toBeGreaterThan(word.lineHeight * 1.5)
    }
  }
  // buttons on one line are `--space-inline` apart, buttons on different lines at least that
  for (const [index, one] of read.words.entries()) {
    for (const two of read.words.slice(index + 1)) {
      const across = Math.max(one.x - right(two), two.x - right(one))
      const down = Math.max(one.y - bottom(two), two.y - bottom(one))
      const label = `${at} "${one.text.slice(0, 8)}" and "${two.text.slice(0, 8)}"`
      if (down < 0)
        expect(across, label).toBeGreaterThanOrEqual(tokens.inline - 0.5)
      else expect(down, label).toBeGreaterThanOrEqual(tokens.inline - 0.5)
    }
  }
  for (const [index, gap] of read.gaps.entries()) {
    const label = `${at} gap ${index + 1}`
    expect(gap.height, label).toBeGreaterThanOrEqual(tokens.control - 0.5)
    expect(gap.minWidth, label).toBeGreaterThanOrEqual(gap.answerWidth - 0.5)
    expect(gap.paddingTop, label).toBe(0)
    expect(gap.paddingBottom, label).toBe(0)
    expect(gap.maxWidth, label).toBe('100%')
    expect(gap.wrap, label).toBe('anywhere')
    expect(gap.overflow, label).toBeLessThanOrEqual(0)
    expect(gap.textOutside, label).toBe(false)
    expect(gap.x, label).toBeGreaterThanOrEqual(text.contentLeft - 0.5)
    expect(right(gap), label).toBeLessThanOrEqual(text.contentRight + 0.5)
    // a word of 100 letters wraps inside its gap button
    if (gap.text.replace(/^Gap \d+: /, '').length >= 100) {
      expect(gap.lines, label).toBeGreaterThanOrEqual(2)
      expect(gap.height, label).toBeGreaterThan(gap.lineHeight * 1.5)
    }
  }
  expect(read.start.height, `${at}: start again`).toBeGreaterThanOrEqual(
    tokens.control - 0.5,
  )
  // no button overlaps or touches another
  const all = [...read.words, ...read.gaps, read.start]
  for (const [index, one] of all.entries())
    for (const two of all.slice(index + 1))
      expect(touches(one, two), `${at}: button ${index} touches another`).toBe(
        false,
      )
}

// Two gap buttons on different lines are at least `--space-adjacent` apart vertically.
function expectGapLines(read: ViewRead, tokens: Tokens, at: string) {
  let checked = 0
  for (const [index, one] of read.gaps.entries()) {
    for (const two of read.gaps.slice(index + 1)) {
      const down = Math.max(one.y - bottom(two), two.y - bottom(one))
      if (down >= 0) {
        checked++
        expect(
          down,
          `${at}: gaps ${index + 1} and ${index + 2}`,
        ).toBeGreaterThanOrEqual(tokens.adjacent - 0.5)
      }
    }
  }
  expect(checked, `${at}: gaps on different lines`).toBeGreaterThan(0)
}

async function placeWord(view: Locator, word: string, gap: number) {
  await wordNamed(view, word).click()
  await gapsOf(view).nth(gap).click()
}

// One read of a View by the rule of R3-S10: idle, then with the gap of the long word filled and
// another gap filled with a short word. Returns the View's width.
async function checkView(
  page: Page,
  view: Locator,
  lang: Lang,
  kind: 'wrap' | 'many',
  at: string,
) {
  const tokens = await tokensOf(page)
  await expect(wordsOf(view).first()).toBeVisible()
  await settle(page)
  const idle = await readView(view)
  if (kind === 'many') {
    expect(idle.gaps.length, at).toBe(25)
    expectWrapRule(idle, tokens, `${at} idle`)
    expectGapLines(idle, tokens, `${at} idle`)
    await placeWord(view, `${lang === 'ru' ? 'с' : 'w'}1`, 0)
    await settle(page)
    const part = await readView(view)
    expectWrapRule(part, tokens, `${at} part`)
    expectGapLines(part, tokens, `${at} part`)
    await noSideScroll(page)
    return idle.view.width
  }
  expectWrapRule(idle, tokens, `${at} idle`)
  expect(idle.gaps.length, at).toBe(9)
  expect(idle.words.length, at).toBe(14)
  // the gaps are empty buttons of the minimum height
  for (const gap of idle.gaps) near(gap.height, tokens.control, 0.5)
  const short = shortWords(lang)[0]
  const emptyHeight = idle.gaps[1].height
  const boxTop = idle.box.y - idle.view.y

  // the gap of the long word and a gap of a short word are filled
  await placeWord(view, hundred(lang), 0)
  await placeWord(view, short, 1)
  await settle(page)
  const part = await readView(view)
  expectWrapRule(part, tokens, `${at} part`)
  expect(part.gaps[0].text, at).toContain(hundred(lang))
  expect(part.gaps[0].lines, at).toBeGreaterThanOrEqual(2)
  // the box stays where it is: its top and its height
  near(part.box.y - part.view.y, boxTop, 0.5)
  near(part.box.height, idle.box.height, 0.5)
  // a filled gap with a single-line word is as high as an empty one
  near(part.gaps[1].height, emptyHeight, 0.5)
  await noSideScroll(page)
  // emptying the gaps puts everything back
  await gapsOf(view).nth(0).click()
  await gapsOf(view).nth(1).click()
  await settle(page)
  const back = await readView(view)
  near(back.box.y - back.view.y, boxTop, 0.5)
  near(back.box.height, idle.box.height, 0.5)
  near(back.gaps[1].height, emptyHeight, 0.5)
  return idle.view.width
}

const previewRuns = () =>
  phone
    ? [{ name: 'at 360', width: 360, cited: 312, hide: false }]
    : [
        { name: 'at 360', width: 360, cited: 312, hide: false },
        { name: 'at 1280', width: 1280, cited: 527, hide: false },
        { name: 'at 1440', width: 1440, cited: 616, hide: false },
        {
          name: 'at 1440, the tree hidden',
          width: 1440,
          cited: 427.5,
          hide: true,
        },
        { name: 'at 1600', width: 1600, cited: 395.5, hide: false },
        { name: 'at 1920', width: 1920, cited: 555.5, hide: false },
      ]

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-word-box/R3-S10] The box wraps, the slots keep their height and nothing overflows in the preview box (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(300_000)
    // given the content of eight short gaps, twelve short words and a word of 100 letters, and a
    // second content of 25 gaps, the editor open at each width
    const lesson = await (
      await setup(page, playwright, baseURL, lang)
    ).fresh(360, 800)
    const wrap = await post(page, lesson.itemsPath, {
      type: 'gap-fill-word-box',
      payload: wrapContent(lang),
    })
    const many = await post(page, lesson.itemsPath, {
      type: 'gap-fill-word-box',
      payload: manyContent(lang),
    })
    for (const run of previewRuns()) {
      for (const [kind, made] of [
        ['wrap', wrap],
        ['many', many],
      ] as const) {
        // the second content at the width of the phone and at 1280 only
        if (kind === 'many' && ![360, 1280].includes(run.width)) continue
        await page.setViewportSize({ width: run.width, height: 800 })
        await lesson.open(`?item=${made.id}`)
        if (run.hide) {
          const hide = page.getByRole('button', {
            name: copy(lang).tree.hide,
            exact: true,
          })
          if (await hide.isVisible()) await hide.click()
        }
        const view = viewAt(pane(page, lang), lang)
        const at = `${lang} ${kind} ${run.name}`
        // when the View is shown idle and with some gaps filled, then the rule holds
        const width = await checkView(page, view, lang, kind, at)
        info.annotations.push({
          type: 'measured',
          description: `${at}: view ${width} (cited ${run.cited})`,
        })
      }
    }
  })

  test(`[web-item-word-box/R3-S10] The same rule on the lesson preview page (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.skip(phone, 'a desktop run at 1280')
    test.setTimeout(180_000)
    // given a lesson with both contents, the lesson preview page at 1280
    const lesson = await (
      await setup(page, playwright, baseURL, lang)
    ).fresh(1280, 800)
    await post(page, lesson.itemsPath, {
      type: 'gap-fill-word-box',
      title: 'Wrap',
      payload: wrapContent(lang),
    })
    await post(page, lesson.itemsPath, {
      type: 'gap-fill-word-box',
      title: 'Many',
      payload: manyContent(lang),
    })
    await page.goto(`${lesson.url}/preview`)
    await expect(page.getByRole('heading', { name: 'Many' })).toBeVisible()
    const main = page.locator('main')
    for (const [at, kind] of (['wrap', 'many'] as const).entries()) {
      const width = await checkView(
        page,
        viewAt(main, lang, at),
        lang,
        kind,
        `${lang} ${kind} lesson preview page`,
      )
      info.annotations.push({
        type: 'measured',
        description: `${lang} ${kind} lesson preview page: view ${width}`,
      })
    }
  })

  test(`[web-item-word-box/R3-S10] The same rule on the student page (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(180_000)
    // given an open lesson with both contents, the student's page at 360 and at 1280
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
                  type: 'gap-fill-word-box',
                  title: 'Wrap',
                  payload: wrapContent(lang),
                },
                {
                  type: 'gap-fill-word-box',
                  title: 'Many',
                  payload: manyContent(lang),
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
      await expect(page.getByRole('heading', { name: 'Many' })).toBeVisible()
      const main = page.locator('main')
      for (const [at, kind] of (['wrap', 'many'] as const).entries()) {
        const here = `${lang} ${kind} student page at ${width}`
        const read = await checkView(
          page,
          viewAt(main, lang, at),
          lang,
          kind,
          here,
        )
        info.annotations.push({
          type: 'measured',
          description: `${here}: item column ${read} (cited ${width === 360 ? 336 : 640})`,
        })
      }
    }
  })
}

// ---- The look of the box words, the picked word, the used word, the gaps (R3-S11) ----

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

test('[web-item-word-box/R2-S7] A chip has the sunken fill and no control border, and a chip over 100 characters has the danger fill, the danger text and the alert icon on its first line', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run: the look')
  // given an item with the answer "cat", and a second answer of 101 letters typed in
  const lesson = await (await setup(page, playwright, baseURL)).fresh(1280, 860)
  const made = await post(page, lesson.itemsPath, {
    type: 'gap-fill-word-box',
    payload: { segments: [t('A '), g('cat'), t('.')], extraWords: [] },
  })
  await lesson.open(`?item=${made.id}`)
  await textArea(page).fill(`A [cat] and [${'a'.repeat(101)}].`)
  const chips = chipsOf(page)
  await expect(chips).toHaveCount(2)
  await settle(page)
  const [sunken, dangerBackground, dangerText, text] = await Promise.all(
    [
      ['background-color', '--color-surface-sunken'],
      ['background-color', '--color-danger-background'],
      ['color', '--color-danger-text'],
      ['color', '--color-text'],
    ].map(([property, token]) => resolved(page, property, `var(${token})`)),
  )
  const radius = `${await px(page, '--radius')}px`
  const base = `${await px(page, '--text-base')}px`
  const icon = await px(page, '--icon-size-small')

  // then a chip: the sunken fill, no border, the base size and the radius
  const plain = chips.nth(0)
  await expect(plain).toHaveCSS('background-color', sunken)
  await expect(plain).toHaveCSS('color', text)
  await expect(plain).toHaveCSS('border-top-width', '0px')
  await expect(plain).toHaveCSS('border-top-left-radius', radius)
  await expect(plain).toHaveCSS('font-size', base)
  await expect(plain.locator('svg')).toHaveCount(0)

  // and the chip over 100 characters: the danger fill and text, the same size, and the alert
  // icon at its small size on the first line of the text
  const over = chips.nth(1)
  await expect(over).toHaveCSS('background-color', dangerBackground)
  await expect(over).toHaveCSS('color', dangerText)
  await expect(over).toHaveCSS('border-top-width', '0px')
  await expect(over).toHaveCSS('border-top-left-radius', radius)
  await expect(over).toHaveCSS('font-size', base)
  const mark = over.locator('svg')
  await expect(mark).toHaveCount(1)
  const markBox = await rectOf(mark)
  near(markBox.width, icon, 0.5)
  near(markBox.height, icon, 0.5)
  const lineHeight = await over.evaluate((el) => {
    const style = getComputedStyle(el)
    return parseFloat(style.lineHeight)
  })
  const overBox = await rectOf(over)
  // the icon's centre is the centre of the first text line, not of the chip
  const paddingTop = await over.evaluate((el) =>
    parseFloat(getComputedStyle(el).paddingTop),
  )
  near(
    markBox.y + markBox.height / 2,
    overBox.y + paddingTop + lineHeight / 2,
    1,
  )
  expect(overBox.height).toBeGreaterThan(lineHeight * 2)
})

test('[web-item-word-box/R3-S11] The look of the box words, the picked word, the used word, the gaps and "Start again"', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run at 1280 with a pointer')
  // given the View in the preview at 1280 with "dog" placed in gap 1 and "cat" picked
  const lesson = await (await setup(page, playwright, baseURL)).fresh(1280, 860)
  const made = await post(page, lesson.itemsPath, {
    type: 'gap-fill-word-box',
    payload: firstContent,
  })
  await lesson.open(`?item=${made.id}`)
  const view = viewAt(pane(page), 'en')
  await expect(wordsOf(view)).toHaveCount(3)
  await settle(page)
  const [surface, controlBorder, muted, accent, subtle, text, ring] =
    await Promise.all(
      [
        ['background-color', '--color-surface'],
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
  const words = await wordsOf(view).allTextContents()
  expect([...words].sort()).toEqual(['bird', 'cat', 'dog'])
  const at = (word: string) => words.indexOf(word)
  const word = (text2: string) => wordsOf(view).nth(at(text2))
  const gap1 = gapsOf(view).nth(0)
  const gap2 = gapsOf(view).nth(1)
  const again = againOf(view, 'en')

  // an empty gap at rest, nothing picked: the full border and the surface, never dimmed, and
  // "Start again" is disabled while no gap is filled
  await expect(again).toBeDisabled()
  for (const each of [gap1, gap2]) {
    await expect(each).toBeEnabled()
    await expect(each).toHaveCSS('opacity', '1')
    await expect(each).toHaveCSS('border-top-color', controlBorder)
    await expect(each).toHaveCSS('background-color', surface)
  }

  // when "dog" is placed and "cat" is picked
  await placeWord(view, 'dog', 0)
  await word('cat').click()
  await settle(page)
  await page.mouse.move(0, 0)
  const idle = word('bird')
  const used = word('dog')
  const picked = word('cat')

  // then an idle box word has the surface fill, the control border, the radius, the reading
  // text, the minimum height, the group padding and `touch-action: manipulation`
  await expect(idle).toHaveAttribute('aria-pressed', 'false')
  await expect(idle).toHaveCSS('opacity', '1')
  for (const each of [idle, used, picked]) {
    await expect(each).toHaveCSS('border-top-left-radius', radius)
    await expect(each).toHaveCSS('font-size', reading)
    await expect(each).toHaveCSS('color', text)
    await expect(each).toHaveCSS('min-height', `${tokens.control}px`)
    await expect(each).toHaveCSS('touch-action', 'manipulation')
  }
  for (const each of [idle, used]) {
    await expect(each).toHaveCSS('background-color', surface)
    await expect(each).toHaveCSS('border-top-width', `${tokens.border}px`)
    await expect(each).toHaveCSS('border-top-style', 'solid')
    await expect(each).toHaveCSS('border-top-color', controlBorder)
    await expect(each).toHaveCSS('padding-top', `${tokens.group}px`)
    await expect(each).toHaveCSS('padding-left', `${tokens.group}px`)
  }
  // the picked word has aria-pressed, the subtle fill and the strong accent edge with the
  // padding compensated, so its size does not change
  await expect(picked).toHaveAttribute('aria-pressed', 'true')
  await expect(picked).toHaveCSS('background-color', subtle)
  await expect(picked).toHaveCSS('border-top-width', `${tokens.strong}px`)
  await expect(picked).toHaveCSS('border-top-color', accent)
  await expect(picked).toHaveCSS(
    'padding-top',
    `${tokens.group - tokens.strong + tokens.border}px`,
  )
  await expect(
    wordsOf(view).and(page.locator('[aria-pressed="true"]')),
  ).toHaveCount(1)
  const pickedSize = await rectOf(picked)
  near(pickedSize.height, (await rectOf(idle)).height, 0.5)

  // the used word has the idle look at the disabled opacity, `cursor: not-allowed`, is natively
  // disabled and says ", used"
  await expect(used).toBeDisabled()
  await expect(used).toHaveCSS('opacity', disabledOpacity)
  await expect(used).toHaveCSS('cursor', 'not-allowed')
  // (Chromium joins the hidden span with a space: "dog , used")
  await expect(used).toHaveAccessibleName(/^dog\s*,\s*used$/)

  // a gap button has the surface, the control border, the radius, the reading text, the minimum
  // width and height, no vertical padding, the maximum width, the margin on every side and
  // `vertical-align: baseline`, filled and empty, and the empty one is never dimmed (a word is
  // picked now)
  for (const each of [gap1, gap2]) {
    await expect(each).toHaveCSS('background-color', surface)
    await expect(each).toHaveCSS('border-top-width', `${tokens.border}px`)
    await expect(each).toHaveCSS('border-top-style', 'solid')
    await expect(each).toHaveCSS('border-top-color', controlBorder)
    await expect(each).toHaveCSS('border-top-left-radius', radius)
    await expect(each).toHaveCSS('font-size', reading)
    near(
      parseFloat(await each.evaluate((el) => getComputedStyle(el).minWidth)),
      (await readView(view)).gaps[0].answerWidth,
      0.1,
    )
    await expect(each).toHaveCSS('min-height', `${tokens.control}px`)
    await expect(each).toHaveCSS('padding-top', '0px')
    await expect(each).toHaveCSS('padding-bottom', '0px')
    await expect(each).toHaveCSS('max-width', '100%')
    for (const side of ['top', 'right', 'bottom', 'left'])
      await expect(each).toHaveCSS(`margin-${side}`, `${tokens.adjacent}px`)
    await expect(each).toHaveCSS('vertical-align', 'baseline')
    await expect(each).toHaveCSS('touch-action', 'manipulation')
    await expect(each).toBeEnabled()
    await expect(each).toHaveCSS('opacity', '1')
  }
  await expect(gap2).toHaveAccessibleName('Gap 2, empty')
  await expect(gap1).toHaveAccessibleName('Gap 1: dog')

  // "Start again" has the quiet look with the word only and is enabled
  await expect(again).toBeEnabled()
  await expect(again).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(again.locator('svg')).toHaveCount(0)
  await expect(again).toHaveText(viewText('en').startAgain)

  // under a pointer the border of an enabled box word or gap is muted, the picked word keeps
  // its accent edge
  await idle.hover()
  await expect(idle).toHaveCSS('border-top-color', muted)
  await gap2.hover()
  await expect(gap2).toHaveCSS('border-top-color', muted)
  await gap1.hover()
  await expect(gap1).toHaveCSS('border-top-color', muted)
  await picked.hover()
  await expect(picked).toHaveCSS('border-top-color', accent)
  await page.mouse.move(0, 0)

  // the keyboard focus ring is 2px with an offset of 2px, complete, in the gap between buttons
  // and never touches a neighbour
  const all = view.getByRole('button')
  for (const control of [idle, picked, gap1, gap2, again]) {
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

  // a pressed button shifts no layout
  const rects = () =>
    all.evaluateAll((list) =>
      list.map((each) => {
        const r = each.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height]
      }),
    )
  await idle.scrollIntoViewIfNeeded()
  const resting = await rects()
  const place = (await idle.boundingBox())!
  await page.mouse.move(place.x + place.width / 2, place.y + place.height / 2)
  await page.mouse.down()
  expect(await rects()).toEqual(resting)
  await page.mouse.up()
  await page.mouse.move(0, 0)
  await settle(page)

  // the colour changes are not animated under prefers-reduced-motion
  const durations = () =>
    view
      .getByRole('button')
      .evaluateAll((list) =>
        list.map((each) => getComputedStyle(each).transitionDuration),
      )
  expect((await durations()).slice(0, 3).every((each) => each !== '0s')).toBe(
    true,
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect((await durations()).slice(0, 5).every((each) => each === '0s')).toBe(
    true,
  )
})

// ---- The word in a gap stands on the baseline of the text (R3-S15) ----

// One short line that fits 360 CSS px, so each gap stands on the line of the word before it. The
// wrong word goes into the last gap, so its "Right answer" text moves no gap.
const baselineLines = {
  en: {
    segments: [t('I '), g('go'), t(' a '), g('ran'), t('.')],
    right: ['go', 'ran'],
    wrong: 'swim',
  },
  ru: {
    segments: [t('Я '), g('иду'), t(' и '), g('спит'), t('.')],
    right: ['иду', 'спит'],
    wrong: 'поёт',
  },
}

// Where a gap stands, read through zero-size inline boxes: `rise` is from the baseline of the
// words before the gap up to the gap's top, `label` from that baseline to the one of the word in
// a filled gap. Nothing goes into an empty gap: it would give the button the baseline under test.
const readBaseline = (gap: Locator) =>
  gap.evaluate((el) => {
    const probe = () => {
      const mark = document.createElement('span')
      mark.style.cssText = 'display:inline-block;width:0;height:0'
      return mark
    }
    const outer = el.parentElement!.tagName === 'P' ? el : el.parentElement!
    const before = probe()
    outer.before(before)
    const words = before.getBoundingClientRect().bottom
    const box = el.getBoundingClientRect()
    const rise = words - box.top
    before.remove()
    // a filled gap holds its hidden prefix and the word, an empty one its hidden name only
    let label: number | null = null
    if (el.childElementCount > 1) {
      const inside = probe()
      el.lastElementChild!.append(inside)
      label = inside.getBoundingClientRect().bottom - words
      inside.remove()
    }
    return {
      rise,
      label,
      height: box.height,
      paragraph: el.closest('p')!.getBoundingClientRect().height,
    }
  })

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-word-box/R3-S15] The word in a gap stands on the baseline of the text, and an empty gap stands level with a filled one (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.setTimeout(120_000)
    // given a lesson with one short line of two gaps (an item for each width), on the student
    // page
    const widths = phone ? [360] : [1280, 360]
    const line = baselineLines[lang]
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
              items: widths.map((width) => ({
                type: 'gap-fill-word-box',
                title: `Line ${width}`,
                payload: {
                  segments: line.segments,
                  extraWords: [line.wrong],
                },
              })),
            },
          ],
        },
      ],
      { instructionLanguage: lang },
    )
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    for (const [item, width] of widths.entries()) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(lessonUrl(seed))
      const view = viewAt(page.locator('main'), lang, item)
      const gaps = gapsOf(view)
      await expect(gaps).toHaveCount(2)
      await settle(page)
      const check = page
        .locator('main form')
        .nth(item)
        .getByRole('button', {
          name: copy(lang).studentLesson.check,
          exact: true,
        })
      const place = async (word: string, gap: number) => {
        await placeWord(view, word, gap)
        await expect(gaps.nth(gap)).toContainText(word)
      }
      // Both gaps empty and unmarked: what every later state is compared with.
      const empty = [
        await readBaseline(gaps.nth(0)),
        await readBaseline(gaps.nth(1)),
      ]
      const expectLevel = async (state: string, filled: number[]) => {
        for (const gap of [0, 1]) {
          const read = await readBaseline(gaps.nth(gap))
          const at = `${lang} at ${width}, ${state}, gap ${gap + 1}`
          // the gap stands on the line of the word before it
          expect(read.rise, `${at}: on the line`).toBeGreaterThan(0)
          expect(read.rise, `${at}: on the line`).toBeLessThan(read.height)
          expect(
            Math.abs(read.rise - empty[gap].rise),
            `${at}: top of the gap`,
          ).toBeLessThanOrEqual(0.5)
          if (filled.includes(gap)) {
            expect(
              Math.abs(read.label ?? Infinity),
              `${at}: word baseline`,
            ).toBeLessThanOrEqual(0.5)
          }
        }
      }
      const expectSameHeight = async (state: string) => {
        const { paragraph } = await readBaseline(gaps.nth(0))
        expect(
          Math.abs(paragraph - empty[0].paragraph),
          `${lang} at ${width}, ${state}: paragraph height`,
        ).toBeLessThanOrEqual(0.5)
      }
      await expectLevel('both empty', [])

      // when one gap is empty and the other filled
      await place(line.wrong, 1)
      // then the word is on the baseline and both gaps stand where they stood
      await expectLevel('one filled', [1])
      await expectSameHeight('one filled')

      // when the empty gap is refused at the send
      await check.focus()
      await page.keyboard.press('Enter')
      await expect(gaps.nth(0)).toHaveAttribute('aria-invalid', 'true')
      await expectLevel('empty gap invalid', [1])

      // when it is filled too
      await place(line.right[0], 0)
      await expect(gaps.nth(0)).not.toHaveAttribute('aria-invalid', /.*/)
      await expectLevel('both filled', [0, 1])
      await expectSameHeight('both filled')

      // when the filled gaps are checked right and wrong
      await check.focus()
      await page.keyboard.press('Enter')
      const { result } = copy(lang).studentLesson
      await expect(gaps.nth(0)).toHaveAccessibleDescription(result.correct)
      await expect(gaps.nth(1)).toHaveAccessibleDescription(
        `${result.wrong} ${fill(copy(lang).items.wordBox.result.rightAnswer, { answer: line.right[1] })}`,
      )
      await settle(page)
      await expectLevel('checked', [0, 1])
    }
  })
}

// ---- The keys (R3-S8, R3-S12) ----

// A saved item with the first content, its View in the preview at 1280, and the last enabled
// control before it focused.
async function keyRun(
  page: Page,
  playwright: Parameters<typeof setup>[1],
  baseURL: string | undefined,
  lang: Lang,
) {
  const lesson = await (
    await setup(page, playwright, baseURL, lang)
  ).fresh(1280, 860)
  const content =
    lang === 'ru'
      ? {
          segments: [t('У меня есть '), g('кот'), t(' и '), g('пёс'), t('.')],
          extraWords: ['птица'],
        }
      : firstContent
  const made = await post(page, lesson.itemsPath, {
    type: 'gap-fill-word-box',
    payload: content,
  })
  await lesson.open(`?item=${made.id}`)
  const view = viewAt(pane(page, lang), lang)
  await expect(wordsOf(view)).toHaveCount(3)
  await settle(page)
  const footer = pane(page, lang)
    .locator('footer')
    .locator('button:not([disabled])')
    .last()
  await footer.focus()
  return { view, footer, words: await wordsOf(view).allTextContents() }
}

const gapName = (lang: Lang, number: number, word?: string) =>
  word === undefined
    ? fill(viewText(lang).gapEmpty, { number })
    : `${fill(viewText(lang).gapFilledPrefix, { number })}${word}`

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-word-box/R3-S8] Empty gaps are Tab stops and a press on one with nothing picked says "${viewText(lang).live.selectFirst}" (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    test.skip(phone, 'a desktop run: the keys')
    test.skip(browserName === 'webkit', 'the Tab key differs in WebKit')
    // given the View in the preview, the last control before it focused
    const { view, words } = await keyRun(page, playwright, baseURL, lang)
    const sent = recordRequests(page)
    const key = async (press: string, times = 1) => {
      for (let each = 0; each < times; each++) await page.keyboard.press(press)
    }
    const live = viewText(lang).live
    const gap1 = gapsOf(view).nth(0)
    const gap2 = gapsOf(view).nth(1)
    const start = againOf(view, lang)

    // then the static instruction line says what to do and is no live region
    const hint = view.getByText(viewText(lang).hint, { exact: true })
    await expect(hint).toBeVisible()
    expect(
      await hint.evaluate(
        (el) =>
          el.closest('[aria-live], [role="status"], [role="alert"]') === null,
      ),
    ).toBe(true)
    await expect(statusOf(view)).toHaveCount(1)

    // when Tab is pressed until "Gap 1, empty", past the settings (web-content-items R25),
    // the gaps are enabled Tab stops after the words
    for (const stop of settingsStops(pane(page, lang), {
      autoChecked: true,
      lang,
    })) {
      await key('Tab')
      await expect(stop).toBeFocused()
    }
    await key('Tab')
    for (const [index, each] of words.entries()) {
      await expect(wordsOf(view).nth(index), each).toBeFocused()
      await key('Tab')
    }
    await expect(gap1).toBeFocused()
    await expect(gap1).toHaveAccessibleName(gapName(lang, 1))
    for (const each of [gap1, gap2]) {
      await expect(each).toBeEnabled()
      await expect(each).toHaveCSS('opacity', '1')
    }
    await key('Tab')
    await expect(gap2).toBeFocused()
    await expect(gap2).toHaveAccessibleName(gapName(lang, 2))
    await key('Shift+Tab')
    await expect(gap1).toBeFocused()

    // and Enter on it with nothing picked writes the status, changes nothing else, and the
    // second press writes it again with one no-break space after it
    await key('Enter')
    expect(await statusText(view)).toBe(live.selectFirst)
    await key('Enter')
    expect(await statusText(view)).toBe(`${live.selectFirst}\u00a0`)
    await expect(gap1).toBeFocused()
    await expect(gap1).toHaveAccessibleName(gapName(lang, 1))
    await expect(start).toBeDisabled()
    await expect(
      wordsOf(view).and(page.locator('[aria-pressed="true"]')),
    ).toHaveCount(0)
    expect(sent.map((request) => request.url())).toEqual([])

    // and after Shift+Tab back to the first word and Enter (a pick) the status says it, and the
    // Tab runs on through the rest of the box to the gaps
    await key('Shift+Tab', 3)
    await expect(wordsOf(view).nth(0)).toBeFocused()
    await key('Enter')
    await expect(wordsOf(view).nth(0)).toHaveAttribute('aria-pressed', 'true')
    expect(await statusText(view)).toBe(fill(live.selected, { word: words[0] }))
    await key('Tab')
    await expect(wordsOf(view).nth(1)).toBeFocused()
    await key('Tab')
    await expect(wordsOf(view).nth(2)).toBeFocused()
    await key('Tab')
    await expect(gap1).toBeFocused()
    await key('Tab')
    await expect(gap2).toBeFocused()
    // and the gaps are never natively disabled and never dimmed
    for (const each of [gap1, gap2]) {
      await expect(each).toBeEnabled()
      await expect(each).toHaveCSS('opacity', '1')
    }
    expect(sent.map((request) => request.url())).toEqual([])
  })
}

test("[web-item-word-box/R3-S12] The keys are the browser's: Enter and Space on a button, and the Tab order is the DOM order", async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run: the keys')
  test.skip(browserName === 'webkit', 'the Tab key differs in WebKit')
  // given the View in the preview at 1280, the page's last enabled control before it focused
  const { view, footer, words } = await keyRun(page, playwright, baseURL, 'en')
  const sent = recordRequests(page)
  const address = page.url()
  const word = (index: number) => wordsOf(view).nth(index)
  const gap = (index: number) => gapsOf(view).nth(index)
  const key = async (press: string, times = 1) => {
    for (let each = 0; each < times; each++) await page.keyboard.press(press)
  }

  // when Tab is pressed, then Enter on the first word: from the last footer control the Tab
  // goes through the settings (web-content-items R25) to the first word and Enter picks it
  const settings = settingsStops(pane(page, 'en'), { autoChecked: true })
  for (const stop of settings) {
    await key('Tab')
    await expect(stop).toBeFocused()
  }
  await key('Tab')
  await expect(word(0)).toBeFocused()
  await key('Enter')
  await expect(word(0)).toHaveAttribute('aria-pressed', 'true')
  // and Tab three times reaches the rest of the box and "Gap 1, empty", and Enter puts the word
  // there and moves focus to the next unused word
  await key('Tab')
  await expect(word(1)).toBeFocused()
  await key('Tab')
  await expect(word(2)).toBeFocused()
  await key('Tab')
  await expect(gap(0)).toBeFocused()
  await key('Enter')
  await expect(gap(0)).toHaveAccessibleName(gapName('en', 1, words[0]))
  await expect(word(0)).toBeDisabled()
  await expect(word(1)).toBeFocused()
  // and Space on the second word picks it as a click does
  await key('Space')
  await expect(word(1)).toHaveAttribute('aria-pressed', 'true')
  // and Tab twice reaches the third word and the filled gap, once more the empty gap, where
  // Space puts the word and moves focus to the third word
  await key('Tab')
  await expect(word(2)).toBeFocused()
  await key('Tab')
  await expect(gap(0)).toBeFocused()
  await key('Tab')
  await expect(gap(1)).toBeFocused()
  await key('Space')
  await expect(gap(1)).toHaveAccessibleName(gapName('en', 2, words[1]))
  await expect(word(2)).toBeFocused()
  // then Shift+Tab skips the used words, goes back through the settings and reaches the last
  // footer control
  for (const stop of [...settings].reverse()) {
    await key('Shift+Tab')
    await expect(stop).toBeFocused()
  }
  await key('Shift+Tab')
  await expect(footer).toBeFocused()
  // and Tab, after the settings, twice reaches the third word and the filled "Gap 1", and
  // Space on it empties it with focus staying on the gap
  for (const stop of settings) {
    await key('Tab')
    await expect(stop).toBeFocused()
  }
  await key('Tab')
  await expect(word(2)).toBeFocused()
  await key('Tab')
  await expect(gap(0)).toBeFocused()
  await key('Space')
  await expect(gap(0)).toHaveAccessibleName(gapName('en', 1))
  await expect(word(0)).toBeEnabled()
  await expect(gap(0)).toBeFocused()

  // and Escape does nothing of the page's
  await key('Escape')
  await settle(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(page.url()).toBe(address)
  await expect(gap(0)).toBeFocused()
  expect(sent.map((request) => request.url())).toEqual([])
  // "Start again" is the last stop, enabled while a gap is filled
  await expect(againOf(view, 'en')).toBeEnabled()
})

// ---- The picker's group (R4-S1) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-word-box/R4-S1] The picker lists "Gap fill with a word box" after "List choice" in the group "Gaps" (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    // given the lesson page at 1280 x 1650 and at 360, an empty part
    const lesson = await (
      await setup(page, playwright, baseURL, lang, null)
    ).fresh(phone ? 360 : 1280, 1650)
    const kinds = copy(lang).items
    const names = kinds.types
    for (const width of phone ? [360] : [1280, 360]) {
      // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1580
      await page.setViewportSize({ width, height: 1650 })
      await lesson.open()
      await expect(page.getByText(kinds.empty)).toBeVisible()
      const sent = recordRequests(page)
      const at = `${lang} at ${width}`

      // when the teacher presses "Add item"
      await page.getByRole('button', { name: kinds.add }).first().click()
      const picker = page.getByRole('list', { name: kinds.picker.label })
      await expect(picker).toBeVisible()
      await settle(page)

      // then the group "Gaps" lists the entry after "List choice", the other groups as before:
      // the entry stands after "List choice" and before "Multiple choice", the last one is
      // "Photo answer"
      const entries = picker.getByRole('button')
      await expect(entries, at).toHaveCount(20)
      const listed = await entries.evaluateAll((all) =>
        all.map((each) => each.textContent ?? ''),
      )
      const at2 = (full: string) =>
        listed.findIndex((text) => text.startsWith(full))
      expect(at2(names.image.full), at).toBe(1)
      expect(at2(names.audio.full), at).toBe(2)
      expect(at2(names.video.full), at).toBe(3)
      expect(at2(names.link.full), at).toBe(4)
      expect(at2(names.embed.full), at).toBe(5)
      // this course has no target language
      expect(at2(names.termList.full), at).toBe(6)
      expect(at2(names.gapFillWordBox.full), at).toBe(
        at2(names.dropdown.full) + 1,
      )
      expect(at2(names.test.full), at).toBe(at2(names.gapFillWordBox.full) + 1)
      expect(at2(names.sort.full), at).toBe(16)
      expect(at2(names.labelPictures.full), at).toBe(17)
      expect(at2(names.voiceRecording.full), at).toBe(18)
      expect(at2(names.photoAnswer.full), at).toBe(19)
      const group = picker.getByRole('list', { name: kinds.groups.gaps })
      await expect(group.getByRole('button'), at).toHaveCount(3)
      const entry = group.getByRole('button').nth(2)
      await expect(entry, at).toContainText(names.gapFillWordBox.full)
      await expect(entry, at).toContainText(names.gapFillWordBox.description)
      expect(await entry.evaluate((el) => el.tagName), at).toBe('BUTTON')
      await expect(entry.locator('svg'), at).toHaveCount(1)
      await expect(
        entry.getByText(names.gapFillWordBox.full, { exact: true }),
        at,
      ).toHaveCSS('font-weight', '600')
      await expect(
        entry.getByText(names.gapFillWordBox.description, { exact: true }),
        at,
      ).toBeVisible()

      if (width === 1280) {
        // the panel does not scroll inside at a viewport height of 1650 (the test sets it; 1580 before ui-term-list's twentieth entry, 1480 before ui-item-photo-answer's nineteenth entry, 1160 before ui-image's sixteenth entry, 1240 before ui-item-audio's seventeenth and 1320 before ui-item-voice-recording's eighteenth and fifth group label, about 49 px more for Image, 67 px, measured, for Audio and 160 for the last, with a margin for Linux fonts).
        // Fifteen entries were 976 px (en) and 1013 px (ru) on macOS; Linux fonts add about 60 to
        // 76 px, so they need about 1070 (en) and 1100 (ru) with the room being the height - 16
        const inner = await picker.evaluate((el) => {
          const found: number[] = []
          for (let node = el.parentElement; node; node = node.parentElement) {
            const overflow = getComputedStyle(node).overflowY
            if (overflow === 'auto' || overflow === 'scroll')
              found.push(node.scrollHeight - node.clientHeight)
          }
          return found
        })
        expect(
          inner.filter((each) => each > 1),
          at,
        ).toEqual([])
        // the Tab order is that of R2-S20: the entries in the DOM order
        const key = tabKey(browserName)
        await entries.first().focus()
        for (let index = 1; index < 20; index++) {
          await page.keyboard.press(key)
          await expect(entries.nth(index), `${at} entry ${index}`).toBeFocused()
        }
        await expect(entries.nth(18)).toContainText(names.voiceRecording.full)
        await expect(entries.last()).toContainText(names.photoAnswer.full)
      } else {
        // at 360 the inline panel has no horizontal scroll and no clipped name or description
        await noSideScroll(page)
        for (const each of await entries.all()) {
          const clipped = await each.evaluate((el) => {
            const own = el.getBoundingClientRect()
            return [el, ...el.querySelectorAll('*')].filter(
              (child) =>
                child.scrollWidth - child.clientWidth > 1 ||
                child.getBoundingClientRect().right > own.right + 1,
            ).length
          })
          expect(clipped, `${at} ${await each.textContent()}`).toBe(0)
        }
      }

      // and a pick of the entry opens the draft and sends nothing
      await entry.click()
      await expect(page).toHaveURL(/\?item=new$/)
      await expect(pane(page, lang)).toBeVisible()
      expect(writes(sent), at).toEqual([])
    }
  })
}

// ---- The lesson preview page and the student page (R4-S4, R4-S5) ----

// Every attribute name in a View that is a data attribute.
const dataAttributes = (view: Locator) =>
  view.evaluate((root) =>
    [root, ...root.querySelectorAll('*')].flatMap((el) =>
      el.getAttributeNames().filter((name) => name.startsWith('data-')),
    ),
  )

// The `wordBox` lists of every object of a JSON document that has one.
function boxLists(json: unknown): string[][] {
  if (Array.isArray(json)) return json.flatMap(boxLists)
  if (typeof json !== 'object' || json === null) return []
  const fields = json as Record<string, unknown>
  if (Array.isArray(fields.wordBox) && Array.isArray(fields.segments))
    return [fields.wordBox as string[]]
  return Object.values(fields).flatMap(boxLists)
}

const threeGaps = {
  segments: [
    t('The '),
    g('cat'),
    t(' sat on the '),
    g('mat'),
    t(' and the '),
    g('dog'),
    t(' barked.'),
  ],
  extraWords: ['bird', 'fish'],
}

test('[web-item-word-box/R4-S4] The lesson preview page shows the text and the box and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a theory item and a titled word-box item of three gaps and two extra words
  const lesson = await (await setup(page, playwright, baseURL)).fresh()
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Say hello.' },
  })
  await post(page, lesson.itemsPath, {
    type: 'gap-fill-word-box',
    title: 'Fill the gaps',
    payload: threeGaps,
  })
  const written = ['cat', 'mat', 'dog', 'bird', 'fish']

  for (const width of phone ? [360] : [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${lesson.url}/preview`)
    const view = viewAt(page.locator('main'), 'en')
    await expect(wordsOf(view)).toHaveCount(5)
    await settle(page)
    const sent = recordRequests(page)
    const at = `at ${width}`

    // then the item shows its title, the instruction line, the word box, the text with its gaps
    // and "Start again" in the reading column, and no "cannot be shown" line
    await expect(
      page.getByRole('heading', { name: 'Fill the gaps' }),
    ).toBeVisible()
    await expect(page.getByText(en.studentLesson.unsupported)).toHaveCount(0)
    const order = await wordsOf(view).allTextContents()
    expect([...order].sort(), at).toEqual([...written].sort())
    // the box is in the order `project` gives it: never the written one, the same after a reload
    expect(order, at).not.toEqual(written)
    await expect(gapsOf(view), at).toHaveCount(3)
    await expect(againOf(view, 'en')).toBeVisible()
    await expect(view.getByText('barked.', { exact: false })).toBeVisible()
    if (width === 1280) {
      expect((await rectOf(view)).width, at).toBeLessThanOrEqual(
        (await px(page, '--reading-width')) + 0.5,
      )
    }
    await noSideScroll(page)

    // when the teacher picks a word, puts it in a gap, empties the gap, fills two gaps and
    // presses "Start again"
    await wordsOf(view).first().click()
    await gapsOf(view).nth(0).click()
    await expect(gapsOf(view).nth(0)).toHaveAccessibleName(/^Gap 1: /)
    await gapsOf(view).nth(0).click()
    await expect(gapsOf(view).nth(0)).toHaveAccessibleName('Gap 1, empty')
    for (const [index, each] of [1, 2].entries()) {
      await wordsOf(view).nth(index).click()
      await gapsOf(view).nth(each).click()
    }
    await expect(againOf(view, 'en')).toBeEnabled()
    await againOf(view, 'en').click()
    await expect(againOf(view, 'en')).toBeDisabled()
    await expect(gapsOf(view).nth(1)).toHaveAccessibleName('Gap 2, empty')

    // then no request was sent for the presses, only the hidden status is announced, there is
    // no form and no button besides the words, the gaps and "Start again", and no data
    // attribute tells which word belongs to which gap
    await settle(page)
    expect(
      sent.map((request) => request.url()),
      at,
    ).toEqual([])
    await expect(
      view.locator('[aria-live], [role="status"], [role="alert"]'),
    ).toHaveCount(1)
    await expect(page.locator('main form')).toHaveCount(0)
    expect(await view.getByRole('button').count(), at).toBe(5 + 3 + 1)
    expect(await dataAttributes(view), at).toEqual([])
    // a reload gives the same order
    await page.reload()
    await expect(wordsOf(view)).toHaveCount(5)
    expect(await wordsOf(view).allTextContents(), at).toEqual(order)
  }
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-word-box/R4-S5] A student sees the answer form with the View and Send (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }, info) => {
    test.setTimeout(120_000)
    // given an open lesson with a theory item and a word-box item, the student's box received
    // sorted and shuffled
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
                  type: 'gap-fill-word-box',
                  title: 'Fill them',
                  payload: wrapContent(lang),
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
      const at = `${lang} at ${width}`
      const lessonResponse = page.waitForResponse(
        (response) =>
          response.request().method() === 'GET' &&
          /\/api\/student\/courses\/[^/]+\/lessons\/[^/]+$/.test(
            new URL(response.url()).pathname,
          ),
      )
      await page.goto(lessonUrl(seed))
      const received = boxLists(await (await lessonResponse).json())
      const main = page.locator('main')
      await expect(
        page.getByRole('heading', { name: 'Fill them' }),
      ).toBeVisible()
      const view = viewAt(main, lang)
      await expect(wordsOf(view).first()).toBeVisible()
      await settle(page)
      const sent = recordRequests(page)

      // then the item is one form with the instruction line, the box in exactly the order
      // received, the text with its gaps, "Start again" and one "Check" button; no "cannot be
      // shown" line, the theory item as usual
      const form = page.locator('main form')
      await expect(form, at).toHaveCount(1)
      await expect(
        form.getByText(viewText(lang).hint, { exact: true }),
      ).toBeVisible()
      await expect(wordsOf(form), at).toHaveCount(received[0].length)
      await expect(gapsOf(form), at).toHaveCount(9)
      expect(received.length, at).toBe(1)
      expect(await wordsOf(view).allTextContents(), at).toEqual(received[0])
      await expect(gapsOf(view), at).toHaveCount(9)
      await expect(againOf(view, lang)).toBeVisible()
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

      // and the box wraps by the rule of R3-S10 read from the DOM, with no horizontal scroll
      const tokens = await tokensOf(page)
      const read = await readView(view)
      expectWrapRule(read, tokens, at)
      info.annotations.push({
        type: 'measured',
        description: `${at}: item column ${read.view.width} (cited ${width === 360 ? 336 : 640})`,
      })
      await noSideScroll(page)

      // when the student picks, puts and empties words, the filled gaps show in the text and no
      // request is sent
      const first = received[0][0]
      await wordNamed(view, first).first().click()
      await gapsOf(view).nth(1).click()
      await expect(gapsOf(view).nth(1)).toContainText(first)
      await gapsOf(view).nth(1).click()
      await expect(gapsOf(view).nth(1)).toHaveAccessibleName(gapName(lang, 2))
      expect(await wordsOf(view).allTextContents(), at).toEqual(received[0])
      await settle(page)
      expect(
        sent.map((request) => request.url()).filter((url) => !isFrameRead(url)),
        at,
      ).toEqual([])
    }
  })
}
