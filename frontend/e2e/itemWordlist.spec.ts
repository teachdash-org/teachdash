import { expect, test, type Page } from '@playwright/test'
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { post } from './itemSetup'
import { settle } from './layout'

// The "Word list" item type (web-item-wordlist R1) against the real backend, in Russian: the
// picker's entry and the editor by keyboard with 50 rows. A run is 1280 CSS px wide on
// desktop-chromium and 360 on the two phone projects.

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
