import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginContext,
  loginInUi,
  tabKey,
} from './accounts'
import { post } from './itemSetup'
import { settle } from './layout'
import { seedStudent, type Seeded } from './studentSetup'

// The "Word list" item type (web-item-wordlist R1 to R4) against the real backend: the picker's
// entry and the editor by keyboard with 50 rows, in Russian, the student's view of the longest
// list, and the list of terms of a course with no target language. An editor run is 1280 CSS px
// wide on desktop-chromium and 360 on the two phone projects; a test that is for a width sets
// it.

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

const items = ru.items
const copy = items.wordlist
const named = (template: string, n: number) =>
  template.replace('{{n}}', String(n))

// A teacher with a course that teaches English, a lesson "Greetings" and one empty part.
async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  width: number,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await chooseLanguage(page, 'ru')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'ru',
    targetLanguage: 'en',
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  await post(page, `${lessons}/${lesson.id}/parts`, { title: 'Vocabulary' })
  await page.setViewportSize({ width, height: 800 })
  await page.goto(`/teacher/courses/${course.id}/lessons/${lesson.id}`)
  await expect(page.getByText(items.empty)).toBeVisible()
}

const overflow = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )

test('[web-item-wordlist/R1-S2] The entry «Список слов» is not clipped in the picker at 360', async ({
  page,
  playwright,
  baseURL,
}) => {
  await setup(page, playwright, baseURL, 360)

  await page.getByRole('button', { name: items.add }).first().click()
  const picker = page.getByRole('list', { name: items.picker.label })
  const entry = picker.getByRole('button', {
    name: new RegExp(items.types.wordlist.full),
  })
  await entry.scrollIntoViewIfNeeded()
  await settle(page)

  await expect(entry).toHaveText(
    `${items.types.wordlist.full}${items.types.wordlist.description}`,
  )
  const clipped = await entry.evaluate((el) =>
    [el, ...el.querySelectorAll('*')].flatMap((node) => [
      node.scrollWidth - node.clientWidth,
      node.scrollHeight - node.clientHeight,
    ]),
  )
  for (const spill of clipped) expect(spill).toBeLessThanOrEqual(0)
  const box = (await entry.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(360)
  expect(await overflow(page)).toBeLessThanOrEqual(0)
})

test('[web-item-wordlist/R1-S10] A word list by keyboard, in Russian, up to 50 rows, saved and reloaded', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.slow()
  await setup(page, playwright, baseURL, phone ? 360 : 1280)
  await page.getByRole('button', { name: items.add }).first().click()
  await page
    .getByRole('button', { name: new RegExp(items.types.wordlist.full) })
    .click()

  const pane = page.getByRole('region', { name: items.editor.label })
  const title = pane.getByRole('textbox', { name: items.editor.titleLabel })
  const language = pane.getByRole('combobox', { name: copy.language })
  const word = (n: number) =>
    pane.getByRole('textbox', { name: named(copy.wordN, n), exact: true })
  const translation = (n: number) =>
    pane.getByRole('textbox', {
      name: named(copy.translationN, n),
      exact: true,
    })
  const remove = (n: number) =>
    pane.getByRole('button', { name: named(copy.removeN, n), exact: true })
  const add = pane.getByRole('button', { name: copy.add, exact: true })
  const save = pane.getByRole('button', {
    name: items.editor.save,
    exact: true,
  })
  const rows = pane.getByRole('listitem').filter({ has: page.locator('input') })
  const tab = () => page.keyboard.press(tabKey(browserName))

  // three words, each added and typed by keyboard
  const words = [
    ['apple', 'яблоко'],
    ['dog', 'собака'],
    ['house', 'дом'],
  ]
  await language.selectOption('ru')
  await word(1).focus()
  for (const [index, [text, meaning]] of words.entries()) {
    if (index > 0) {
      await add.focus()
      await page.keyboard.press('Enter')
    }
    await expect(word(index + 1)).toBeFocused()
    await page.keyboard.type(text)
    await tab()
    await page.keyboard.type(meaning)
  }

  // Tab goes from the Title field through the select, the rows and "Add word" to the footer
  await title.focus()
  const order = [
    language,
    ...[1, 2, 3].flatMap((n) => [word(n), translation(n), remove(n)]),
    add,
  ]
  for (const control of order) {
    await tab()
    await expect(control).toBeFocused()
  }
  await tab()
  expect(
    await page.evaluate(() => !!document.activeElement?.closest('footer')),
  ).toBe(true)

  // Enter in a row input saves the form and adds no row
  await translation(3).focus()
  await page.keyboard.press('Enter')
  // exact: the draft's note «Ещё не сохранено» holds the same word, and rows typed before
  // the first save has landed can be lost
  await expect(pane.getByText('Сохранено', { exact: true })).toBeVisible()
  await expect(rows).toHaveCount(3)

  // up to 50 rows, then "Save"
  for (let n = 4; n <= 50; n += 1) {
    await add.press('Enter')
    await word(n).fill(`word ${n}`)
    await translation(n).fill(`слово ${n}`)
  }
  await expect(add).toBeDisabled()
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  // "Save" reached by keyboard is not covered
  await translation(50).focus()
  await tab()
  await expect(remove(50)).toBeFocused()
  for (let step = 0; step < 4; step += 1) {
    if (await save.evaluate((el) => el === document.activeElement)) break
    await tab()
  }
  await expect(save).toBeFocused()
  await settle(page)
  expect(
    await save.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const hit = document.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2,
      )
      return el === hit || el.contains(hit)
    }),
  ).toBe(true)
  const saved = page.waitForResponse(
    (response) => response.request().method() === 'PATCH',
  )
  await page.keyboard.press('Enter')
  expect((await saved).status()).toBe(200)

  // the saved rows and language are there after the reload, with their `lang`
  await page.reload()
  await expect(word(50)).toHaveValue('word 50')
  await expect(translation(50)).toHaveValue('слово 50')
  await expect(word(1)).toHaveValue('apple')
  await expect(translation(3)).toHaveValue('дом')
  await expect(language).toHaveValue('ru')
  await expect(word(1)).toHaveAttribute('lang', 'en')
  await expect(translation(1)).toHaveAttribute('lang', 'ru')
  await expect(rows).toHaveCount(50)
  expect(await overflow(page)).toBeLessThanOrEqual(0)
})

test('[web-item-wordlist/R2-S4] The longest list fits a student page at 320, 360 and 1280, in both languages', async ({
  page,
  playwright,
  baseURL,
}) => {
  // 50 rows, each with a word of 100 characters and a translation of 200; in the first row
  // neither has a space
  const long = (start: string, unit: string, length: number) =>
    `${start} ${unit.repeat(length)}`.slice(0, length)
  const words = Array.from({ length: 50 }, (_, index) => ({
    word:
      index === 0 ? 'w'.repeat(100) : long(`${index + 1}`, 'word ', 100).trim(),
    translation:
      index === 0
        ? 'п'.repeat(200)
        : long(`${index + 1}`, 'слово ', 200).trim(),
  }))
  await page.setViewportSize({ width: 1280, height: 800 })
  const seeded = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [
          {
            title: 'Vocabulary',
            items: [
              {
                type: 'wordlist',
                payload: { translationLanguage: 'ru', words },
              },
            ],
          },
        ],
      },
    ],
    { targetLanguage: 'en' },
  )
  const address = `/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}`

  for (const [lang, texts] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/student')
    await chooseLanguage(page, lang)
    await page.goto(address)
    const addAll = page.getByRole('button', {
      name: texts.items.wordlist.view.addAll,
    })
    await expect(addAll).toBeVisible()

    for (const width of [320, 360, 1280]) {
      const run = `${lang} at ${width}`
      await page.setViewportSize({ width, height: 800 })
      await settle(page)
      const found = await addAll.evaluate((button) => {
        // the button's cell, the header, the View
        const view = button.parentElement!.parentElement!.parentElement!
        const spans = [...view.querySelectorAll('li span[lang]')]
        const texts = [view.querySelector('p')!, ...spans]
        const textBoxes = texts.flatMap((node) => [...node.getClientRects()])
        const buttons = [...view.querySelectorAll('button')].map((node) =>
          node.getBoundingClientRect(),
        )
        const frame = view.getBoundingClientRect()
        const overlap = (a: DOMRect, b: DOMRect) =>
          a.left < b.right - 0.5 &&
          b.left < a.right - 0.5 &&
          a.top < b.bottom - 0.5 &&
          b.top < a.bottom - 0.5
        return {
          texts: spans.map((node) => node.textContent),
          buttons: buttons.length,
          // boxes that reach outside the View
          outside: textBoxes.filter(
            (box) =>
              box.left < frame.left - 0.5 || box.right > frame.right + 0.5,
          ).length,
          truncated: [view, ...view.querySelectorAll('*')].filter((node) => {
            const style = getComputedStyle(node)
            return (
              style.textOverflow === 'ellipsis' ||
              style.webkitLineClamp !== 'none' ||
              (node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1)
            )
          }).length,
          overlaps: buttons.flatMap((box, at) => [
            ...textBoxes.filter((text) => overlap(box, text)),
            ...buttons.slice(at + 1).filter((other) => overlap(box, other)),
          ]).length,
        }
      })
      expect(found.texts, run).toEqual(
        words.flatMap((row) => [row.word, row.translation]),
      )
      expect(found.buttons, run).toBe(51)
      expect(found.outside, run).toBe(0)
      expect(found.truncated, run).toBe(0)
      expect(found.overlaps, run).toBe(0)
      expect(await overflow(page), run).toBeLessThanOrEqual(0)
    }
  }
})

// Where every word and translation stands inside the item, from the language line down, so a
// moved column or row shows.
const places = (page: Page) =>
  page
    .getByRole('listitem')
    .locator('span[lang]')
    .evaluateAll((spans) =>
      spans.map((span) => {
        const box = span.getBoundingClientRect()
        const view = span.closest('ul')!.parentElement!.getBoundingClientRect()
        return [Math.round(box.x - view.x), Math.round(box.y - view.y)]
      }),
    )

test('[web-item-wordlist/R3-S9] A student adds words by keyboard, in Russian, on a phone width', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [
          {
            title: 'Vocabulary',
            items: [
              {
                type: 'wordlist',
                payload: {
                  translationLanguage: 'ru',
                  words: [
                    { word: 'apple', translation: 'яблоко' },
                    { word: 'dog', translation: 'собака' },
                  ],
                },
              },
            ],
          },
        ],
      },
    ],
    { targetLanguage: 'en' },
  )
  const teacher = await loginContext(
    playwright,
    baseURL,
    seeded.teacher.email,
    seeded.teacher.password,
  )
  const changed = await teacher.patch(
    `/api/teacher/students/${seeded.studentId}`,
    {
      headers: await csrfHeaders(teacher),
      data: { nativeLanguage: 'ru' },
    },
  )
  expect(changed.status(), 'the native language').toBe(200)
  await teacher.dispose()
  await page.setViewportSize({ width: 360, height: 800 })
  await chooseLanguage(page, 'ru')
  const address = `/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}`
  await page.goto(address)

  const view = ru.items.wordlist.view
  const rows = page
    .getByRole('listitem')
    .filter({ has: page.locator('[lang="ru"] button') })
  const addAll = page.getByRole('button', { name: view.addAll })
  const apple = page.getByRole('button', {
    name: view.addName.replace('{{word}}', 'apple'),
  })
  // the list's own status region: the only one that names a language
  const status = page.locator('[role="status"][lang="ru"]')
  await expect(addAll).toBeVisible()
  await expect(rows).toHaveCount(2)
  await expect(status).toHaveCount(1)
  await expect(status).toHaveText('')

  // the words, their translations, the language line and the result line are reading text
  const fontOf = (el: Element) => {
    const style = getComputedStyle(el)
    return [style.fontSize, style.lineHeight]
  }
  const reading = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.fontSize = 'var(--text-reading)'
    probe.style.lineHeight = 'var(--line-height-reading)'
    document.body.append(probe)
    const style = getComputedStyle(probe)
    const font = [style.fontSize, style.lineHeight]
    probe.remove()
    return font
  })
  for (const text of [
    page.getByText('apple', { exact: true }),
    page.getByText('яблоко', { exact: true }),
    page.getByText(view.translation.replace('{{language}}', ru.languages.ru)),
    status,
  ]) {
    expect(await text.evaluate(fontOf)).toEqual(reading)
  }

  const controlHeight = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.height = 'var(--control-height)'
    document.body.append(probe)
    const height = probe.getBoundingClientRect().height
    probe.remove()
    return height
  })
  expect(controlHeight).toBeGreaterThan(0)
  for (const button of [addAll, ...(await rows.getByRole('button').all())]) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(
      controlHeight,
    )
  }

  // the first request is held, to see the busy button keep its width
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(
    '**/vocabulary',
    async (route) => {
      await held
      await route.continue()
    },
    { times: 1 },
  )
  const first = page
    .getByRole('listitem')
    .filter({ hasText: 'яблоко' })
    .getByRole('button')
  const idle = (await first.boundingBox())!.width
  await apple.focus()
  await page.keyboard.press('Enter')
  await expect(first).toHaveAttribute('aria-busy', 'true')
  expect((await first.boundingBox())!.width).toBeCloseTo(idle, 0)
  release()

  const mark = page
    .getByRole('listitem')
    .filter({ hasText: 'яблоко' })
    .locator('[tabindex="-1"]')
  await expect(mark).toHaveText(view.added)
  await expect(mark).toBeFocused()
  await expect(status).toHaveText('Добавлено: 1.')

  await addAll.focus()
  await page.keyboard.press('Space')
  await expect(status).toHaveText('Добавлено: 1. Уже в словаре: 1.')
  await expect(addAll).toBeFocused()
  await expect(addAll).toHaveAttribute('aria-disabled', 'true')
  await settle(page)
  expect(await overflow(page)).toBeLessThanOrEqual(0)

  const dictionary = await page.request.get('/api/student/vocabulary', {
    headers: { Accept: ACCEPT },
  })
  const { items: entries } = (await dictionary.json()) as {
    items: { text: string }[]
  }
  expect(entries.map((entry) => entry.text).sort()).toEqual(['apple', 'dog'])

  // no word or translation moves when the buttons become marks, stacked or in columns
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.reload()
    await expect(apple).toBeVisible()
    await settle(page)
    const before = await places(page)
    expect(before).toHaveLength(4)
    await addAll.click()
    await expect(addAll).toHaveAttribute('aria-disabled', 'true')
    await settle(page)
    expect(await places(page), `at ${width}`).toEqual(before)
  }
})

// Every node of `locator` keeps its content inside its box and cuts nothing with an ellipsis or
// a clamp. A line box may be 1px taller than the box it is measured against.
const cut = (locator: Locator) =>
  locator.evaluate((el) =>
    [el, ...el.querySelectorAll('*')]
      .filter((node) => {
        const style = getComputedStyle(node)
        return (
          style.textOverflow === 'ellipsis' ||
          style.webkitLineClamp !== 'none' ||
          (node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1) ||
          (node.clientHeight > 0 && node.scrollHeight > node.clientHeight + 1)
        )
      })
      .map((node) => `${node.tagName} ${node.textContent?.slice(0, 20)}`),
  )

// The buttons of the page's content that something else covers, each scrolled to the middle of
// the window first.
const covered = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main button')]
      .filter((button) => button.checkVisibility({ visibilityProperty: true }))
      .filter((button) => {
        button.scrollIntoView({ block: 'center' })
        const box = button.getBoundingClientRect()
        const hit = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        )
        return !button.contains(hit)
      })
      .map((button) => button.ariaLabel ?? button.textContent),
  )

for (const [lang, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-item-wordlist/R4-S14] A list of terms at 360 by keyboard, whole for the student, a word list's line break as a space (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    test.slow()
    const lesson = (wordItems: { type: string; payload: unknown }[]) => [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Vocabulary', items: wordItems }],
      },
    ]
    const lessonUrlOf = (area: string, seeded: Seeded) =>
      `/${area}/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}`
    const terms = texts.items.wordlist.terms
    const view = texts.items.wordlist.view

    // a word list of a course with the target language `en`: its line break reads as a space
    const words = await seedStudent(
      page,
      playwright,
      baseURL,
      lesson([
        {
          type: 'wordlist',
          payload: {
            translationLanguage: 'ru',
            words: [{ word: 'river', translation: 'река\nбольшой поток' }],
          },
        },
      ]),
      { targetLanguage: 'en' },
    )
    await chooseLanguage(page, lang)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(lessonUrlOf('student', words))
    const translation = page.getByText(/большой поток/)
    await expect(translation).toBeVisible()
    await settle(page)
    expect(await translation.innerText()).toBe('река большой поток')
    expect(await overflow(page)).toBeLessThanOrEqual(0)

    // a course with no target language: the teacher adds a term list by keyboard
    await page.evaluate(() => localStorage.clear())
    await page.context().clearCookies()
    await page.setViewportSize({ width: 1280, height: 800 })
    const seeded = await seedStudent(page, playwright, baseURL, lesson([]), {
      instructionLanguage: 'ru',
      targetLanguage: null,
    })
    await page.evaluate(() => localStorage.clear())
    await page.context().clearCookies()
    await loginInUi(page, seeded.teacher, /\/teacher/)
    await chooseLanguage(page, lang)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(lessonUrlOf('teacher', seeded))
    await page
      .getByRole('button', { name: texts.items.add })
      .first()
      .press('Enter')
    await page
      .getByRole('list', { name: texts.items.picker.label })
      .getByRole('button', {
        name: new RegExp(texts.items.types.termList.full),
      })
      .press('Enter')

    const pane = page.getByRole('region', { name: texts.items.editor.label })
    const title = pane.getByRole('textbox', {
      name: texts.items.editor.titleLabel,
    })
    const field = (template: string, n: number) =>
      pane.getByRole('textbox', { name: named(template, n), exact: true })
    const term = (n: number) => field(terms.termN, n)
    const definition = (n: number) => field(terms.definitionN, n)
    const remove = (n: number) =>
      pane.getByRole('button', { name: named(terms.removeN, n), exact: true })
    const add = pane.getByRole('button', { name: terms.add, exact: true })
    const tab = () => page.keyboard.press(tabKey(browserName))

    const longTerm = 'т'.repeat(100)
    const last = 'Единица: ньютон.'
    const first = 'мера взаимодействия тел '
      .repeat(30)
      .slice(0, 500 - last.length - 1)
    await expect(title).toBeFocused()
    await tab()
    await expect(term(1)).toBeFocused()
    await page.keyboard.type(longTerm)
    await tab()
    await expect(definition(1)).toBeFocused()
    // Enter in the definition makes a line
    await page.keyboard.insertText(first)
    await page.keyboard.press('Enter')
    await page.keyboard.insertText(last)
    await expect(definition(1)).toHaveValue(`${first}\n${last}`)
    // the only row's "Remove term" is disabled, so Tab passes it
    await tab()
    await expect(add).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(term(2)).toBeFocused()
    await page.keyboard.type('g')
    await tab()
    await expect(definition(2)).toBeFocused()
    await page.keyboard.insertText('ускорение свободного падения')

    await title.focus()
    for (const control of [
      term(1),
      definition(1),
      remove(1),
      term(2),
      definition(2),
      remove(2),
      add,
    ]) {
      await tab()
      await expect(control).toBeFocused()
    }
    await tab()
    expect(
      await page.evaluate(() => !!document.activeElement?.closest('footer')),
    ).toBe(true)

    // no inner scroll where the field grows with its text
    if (await page.evaluate(() => CSS.supports('field-sizing', 'content'))) {
      expect(
        await definition(1).evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(1)
    }
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    expect(await covered(page)).toEqual([])

    // Enter in a term saves and adds no row
    const created = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/items'),
    )
    await term(2).focus()
    await page.keyboard.press('Enter')
    expect((await created).status()).toBe(201)
    await expect(
      pane.getByText(texts.items.editor.note.saved, { exact: true }),
    ).toBeVisible()
    await page.reload()
    await expect(term(1)).toHaveValue(longTerm)
    await expect(definition(1)).toHaveValue(`${first}\n${last}`)
    await expect(term(2)).toHaveValue('g')
    await expect(definition(2)).toHaveValue('ускорение свободного падения')
    await expect(pane.getByRole('textbox', { name: /3$/ })).toHaveCount(0)
    expect(await overflow(page)).toBeLessThanOrEqual(0)

    // the student reads both terms whole and adds one with Enter, then all with Space
    await page.evaluate(() => localStorage.clear())
    await page.context().clearCookies()
    await page.setViewportSize({ width: 1280, height: 800 })
    await loginInUi(page, seeded.student, /\/student$/)
    await chooseLanguage(page, lang)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(lessonUrlOf('student', seeded))
    const addAll = page.getByRole('button', { name: view.addAll })
    await expect(addAll).toBeVisible()
    const rows = page
      .getByRole('listitem')
      .filter({ has: page.locator('[data-lines]') })
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText(longTerm)
    await expect(rows.nth(1)).toContainText('ускорение свободного падения')
    await settle(page)
    const rendered = await rows.nth(0).locator('[data-lines]').innerText()
    expect(rendered).toContain('\n')
    expect(rendered.endsWith(`\n${last}`)).toBe(true)
    for (const row of await rows.all()) expect(await cut(row)).toEqual([])
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    expect(await covered(page)).toEqual([])

    await rows.nth(0).getByRole('button').press('Enter')
    await expect(rows.nth(0).locator('[tabindex="-1"]')).toHaveText(view.added)
    await expect(addAll).toBeEnabled()
    await addAll.press('Space')
    await expect(addAll).toHaveAttribute('aria-disabled', 'true')
    for (const row of await rows.all()) {
      await expect(row.locator('[tabindex="-1"]')).toHaveText(view.added)
    }
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    expect(await covered(page)).toEqual([])
  })
}
