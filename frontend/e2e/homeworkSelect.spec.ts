import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'
import { post } from './itemSetup'

// Select mode of the lesson page (web-homework R1) in a real browser.

type Fixtures = Parameters<typeof createTeacherAndLoginInUi>

async function seed(
  page: Page,
  playwright: Fixtures[1],
  baseURL: string | undefined,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const parts = `${lessons}/${lesson.id}/parts`
  for (const [title, text] of [
    ['Vocabulary', 'Fill the gaps '],
    ['Dialogues', 'Скажи привет '],
  ]) {
    const part = await post(page, parts, { title })
    await post(page, `${parts}/${part.id}/items`, {
      type: 'gap-fill',
      payload: {
        segments: [
          { type: 'text', text },
          { type: 'gap', answers: ['cat'] },
        ],
      },
    })
  }
  return `/teacher/courses/${course.id}/lessons/${lesson.id}`
}

const select = (page: Page, copy = en) =>
  page.getByRole('button', { name: copy.homeworkSelect.start, exact: true })
const cancel = (page: Page, copy = en) =>
  page.getByRole('button', { name: copy.homeworkSelect.cancel, exact: true })
const boxes = (page: Page) => page.getByRole('checkbox')
const count = (page: Page, value: number) =>
  page.locator('main p').filter({ hasText: `Selected: ${value}` })
const announced = (page: Page, value: number) =>
  page.getByRole('status').filter({ hasText: `Selected: ${value}` })

test('[web-homework/R1-S4] Ticking a row counts it and fills it', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given select mode on a lesson with an item in each of two parts
  await page.setViewportSize({ width: 1280, height: 800 })
  const lesson = await seed(page, playwright, baseURL)
  await page.goto(lesson)
  await select(page).click()
  await expect(boxes(page)).toHaveCount(2)
  const rows = page.locator('label[data-item-id]')
  const look = (index: number) =>
    rows.nth(index).evaluate((row) => {
      const probe = document.createElement('div')
      probe.style.background = 'var(--color-accent-subtle)'
      document.body.append(probe)
      const fill = getComputedStyle(probe).backgroundColor
      probe.remove()
      return {
        filled: getComputedStyle(row).backgroundColor === fill,
        bar: getComputedStyle(row, '::before').content,
      }
    })

  // when the teacher presses the first row's text, then Space on the second checkbox
  await page.getByText('Fill the gaps').click()
  await expect(count(page, 1)).toBeVisible()
  await expect(announced(page, 1)).toHaveCount(1)
  await expect.poll(() => look(0)).toEqual({ filled: true, bar: 'none' })
  await expect.poll(async () => (await look(1)).filled).toBe(false)
  await boxes(page).nth(1).focus()
  await page.keyboard.press('Space')
  await expect(count(page, 2)).toBeVisible()
  await expect(announced(page, 2)).toHaveCount(1)
  await expect.poll(() => look(1)).toEqual({ filled: true, bar: 'none' })

  // and unticks the first
  await boxes(page).first().click()
  await expect(count(page, 1)).toBeVisible()
  await expect(announced(page, 1)).toHaveCount(1)
  await page.mouse.move(0, 0)
  await expect.poll(async () => (await look(0)).filled).toBe(false)

  // then no editor has opened
  await expect(page).not.toHaveURL(/item=/)
  await expect(page.getByText(en.items.editor.empty)).toBeVisible()
})

test('[web-homework/R1-S11] Back or Forward to an item ends the mode', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given at 360 CSS px an item opened, left with the browser's Back, then select mode
  // with an item ticked
  await page.setViewportSize({ width: 360, height: 800 })
  const lesson = await seed(page, playwright, baseURL)
  await page.goto(lesson)
  await page.getByRole('button', { name: /Fill the gaps/ }).click()
  await expect(page).toHaveURL(/item=/)
  await page.goBack()
  await select(page).click()
  await boxes(page).first().check()
  await expect(count(page, 1)).toBeVisible()

  // when the teacher presses the browser's Forward
  await page.goForward()

  // then the mode ends with no question and the item is shown as outside it
  await expect(page).toHaveURL(/item=/)
  const heading = page.getByRole('heading', { level: 2 })
  await expect(heading).toBeFocused()
  await expect(boxes(page)).toHaveCount(0)
  await expect(cancel(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // and after returning to the outline and "Select" nothing is ticked
  await page.goBack()
  await select(page).click()
  await expect(boxes(page)).toHaveCount(2)
  await expect(count(page, 0)).toBeVisible()
  await expect(boxes(page).first()).not.toBeChecked()
})

// Where what is under the outline head starts, in the document.
const underHead = (page: Page) =>
  page.locator('main').evaluate((main) => {
    const first = Array.from(main.lastElementChild!.children).find(
      (child) =>
        (child as HTMLElement).offsetHeight > 1 &&
        getComputedStyle(child).position !== 'absolute',
    )!
    return Math.round(first.getBoundingClientRect().top + window.scrollY)
  })

for (const [code, copy] of [
  ['en', en],
  ['ru', ru],
] as const) {
  for (const width of [1280, 360]) {
    test(`[web-homework/R1-S13] The head row keeps its height, so nothing under the h1 moves (${code}, ${width})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      const lesson = await seed(page, playwright, baseURL)
      if (code === 'ru') await chooseLanguage(page, 'ru')
      await page.setViewportSize({ width, height: 800 })
      const labels = [
        copy.lessons.rename.action,
        copy.lessonPreview.action,
        copy.homeworkSelect.start,
      ]
      // While the buttons cannot be shown: unseen, not focusable, no role of their own.
      const expectUnseen = async () => {
        for (const label of labels) {
          const unseen = page.locator(`main [data-label="${label}"]`)
          await expect(unseen).toHaveCount(1)
          await expect(unseen).toBeHidden()
          expect(
            await unseen.evaluate((el) => {
              const stand = el.parentElement!
              return [stand.tabIndex, stand.getAttribute('aria-hidden')]
            }),
          ).toEqual([-1, 'true'])
        }
        await expect(select(page, copy)).toHaveCount(0)
        await expect(
          page.getByRole('link', {
            name: new RegExp(`^${copy.lessonPreview.action}`),
          }),
        ).toHaveCount(0)
      }

      // given the parts request held, then failed
      let fail = true
      let release = () => {}
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      await page.route('**/parts', async (route) => {
        if (!fail) return route.continue()
        await gate
        await route.fulfill({
          status: 500,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
        })
      })
      await page.goto(lesson)
      await expect(
        page.locator('main p').filter({ hasText: copy.ui.loading }),
      ).toBeVisible()
      await expectUnseen()
      const held = await underHead(page)
      release()
      const retry = page
        .locator('main')
        .getByRole('button', { name: copy.ui.tryAgain })
      await expect(retry).toBeVisible()
      expect(await underHead(page), 'failed').toBe(held)
      await expectUnseen()

      // when the page loads, then "Select", then "Cancel selection"
      fail = false
      await retry.click()
      await expect(select(page, copy)).toBeVisible()
      await expect(boxes(page)).toHaveCount(0)
      await expect(page.locator('[data-item-id]')).toHaveCount(2)
      expect(await underHead(page), 'loaded').toBe(held)
      await select(page, copy).click()
      await expect(boxes(page)).toHaveCount(2)
      expect(await underHead(page), 'select mode').toBe(held)
      await expectUnseen()
      await cancel(page, copy).click()
      await expect(select(page, copy)).toBeFocused()
      expect(await underHead(page), 'after').toBe(held)
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0)
    })
  }
}
