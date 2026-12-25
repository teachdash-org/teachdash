import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { post } from './itemSetup'
import { settle } from './layout'
import { seedStudent } from './studentSetup'

// The "Word list" item type (web-item-wordlist R1, R2) against the real backend: the picker's
// entry and the editor by keyboard with 50 rows, in Russian, and the student's view of the
// longest list. An editor run is 1280 CSS px wide on desktop-chromium and 360 on the two
// phone projects; a test that is for a width sets it.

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
  await expect(pane.getByText('Сохранено')).toBeVisible()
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
