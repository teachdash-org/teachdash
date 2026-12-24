import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, loginInUi } from './accounts'
import { settle } from './layout'
import {
  expectNoSideScroll,
  seedStudent,
  type Seeded,
  type SeedLesson,
} from './studentSetup'

// The link "Results" in each row of the student's lessons page (web-course-students R5), on
// the real backend. The results page it leads to has its own specs (`studentResults`).

const lesson = (title: string, open: boolean): SeedLesson => ({
  title,
  open,
  parts: [],
})

const NAMED = [
  lesson('Greetings', false),
  lesson('At the market', true),
  lesson('Past simple', false),
]

// The teacher of the seeded course opens the student's lessons page from the course page.
async function openStudentPage(page: Page, seed: Seeded) {
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  await page.goto(`/teacher/courses/${seed.courseId}`)
  await page
    .getByRole('table', { name: en.courseStudents.tableLabel })
    .getByRole('link', { name: seed.studentName })
    .click()
  await expect(page).toHaveURL(new RegExp(`/students/${seed.studentId}$`))
}

for (const [label, width] of [
  ['64rem and wider', 1280],
  ['360 CSS px', 360],
] as const) {
  test(`[web-course-students/R5-S1] Every row has the link Results before its button at ${label}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const seed = await seedStudent(page, playwright, baseURL, NAMED, {
      studentName: 'Anna Smith',
    })
    await page.setViewportSize({ width, height: 900 })
    await openStudentPage(page, seed)
    const table = page.getByRole('table', { name: en.lessonAccess.tableLabel })
    await expect(table).toBeVisible()

    const buttons = [
      'Open lesson: Greetings',
      'Close lesson: At the market',
      'Open lesson: Past simple',
    ]
    for (const [index, title] of NAMED.map((item) => item.title).entries()) {
      const row = table.getByRole('row').nth(index + 1)
      const link = row.getByRole('link', { name: `Results: ${title}` })
      const button = row.getByRole('button', { name: buttons[index] })
      // one link in the row, with the word, the address of the lesson's results, no icon
      await expect(row.getByRole('link')).toHaveCount(1)
      await expect(link).toHaveText('Results')
      await expect(link).toHaveAttribute(
        'href',
        `/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${seed.lessons[index].id}`,
      )
      await expect(link.locator('svg')).toHaveCount(0)
      await expect(link).not.toHaveAttribute('aria-disabled')
      // in the one row of controls, before the button (DOM order and visual order agree)
      const linkBox = (await link.boundingBox())!
      const buttonBox = (await button.boundingBox())!
      expect(
        linkBox.x + linkBox.width,
        `${title}: link left of button`,
      ).toBeLessThanOrEqual(buttonBox.x)
      expect(
        Math.abs(linkBox.y - buttonBox.y),
        `${title}: one line`,
      ).toBeLessThanOrEqual(1)
      expect(linkBox.height, `${title}: control height`).toBe(buttonBox.height)
      // the muted look: the same muted text colour as the button beside it, the text colour
      // on hover, never the text colour at rest
      const [linkColour, buttonColour, bodyColour] = await Promise.all([
        link.evaluate((node) => getComputedStyle(node).color),
        button.evaluate((node) => getComputedStyle(node).color),
        row.evaluate((node) => getComputedStyle(node).color),
      ])
      expect(linkColour, `${title}: link colour`).toBe(buttonColour)
      expect(linkColour, `${title}: link is muted`).not.toBe(bodyColour)
      if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) {
        await link.hover()
        await expect
          .poll(() => link.evaluate((node) => getComputedStyle(node).color), {
            message: `${title}: hover colour`,
          })
          .toBe(bodyColour)
        await page.mouse.move(0, 0)
      }
    }

    // the link carries the router state of its row: the lesson's title and the student's name
    await table.getByRole('link', { name: 'Results: Greetings' }).click()
    await expect(page).toHaveURL(
      `/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${seed.lessons[0].id}`,
    )
    expect(
      await page.evaluate(
        () => (history.state as { usr?: unknown } | null)?.usr,
      ),
    ).toEqual({
      lessonTitle: 'Greetings',
      studentName: 'Anna Smith',
      userId: (
        (await (await page.request.get('/api/me')).json()) as { id: string }
      ).id,
    })
  })
}

const LONG_NAME = 'Щ'.repeat(60)
const LONG_TITLE = 'Ю'.repeat(60)

for (const lang of ['en', 'ru'] as const) {
  test(`[web-course-students/R5-S13] The row link fits a phone in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const copy = lang === 'ru' ? ru : en
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      [lesson(LONG_TITLE, false), lesson('Short', true)],
      { studentName: LONG_NAME },
    )
    await page.setViewportSize({ width: 360, height: 640 })
    await openStudentPage(page, seed)
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    const table = page.getByRole('table', {
      name: copy.lessonAccess.tableLabel,
    })
    await expect(table).toBeVisible()
    await expectNoSideScroll(page, 'student lessons page')

    const row = table.getByRole('row').nth(1)
    const title = row.getByText(LONG_TITLE, { exact: true })
    const link = row.getByRole('link', {
      name: copy.lessonResults.actionFor.replace('{{title}}', LONG_TITLE),
    })
    const button = row.getByRole('button', {
      name: copy.lessonAccess.open.actionFor.replace('{{title}}', LONG_TITLE),
    })
    await expect(link).toHaveText(copy.lessonResults.action)
    const titleBox = (await title.boundingBox())!
    const linkBox = (await link.boundingBox())!
    const buttonBox = (await button.boundingBox())!
    // the title is whole and wraps; the controls sit below it, inside the window
    expect(
      await title.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true)
    for (const box of [linkBox, buttonBox]) {
      expect(box.y, 'below the title').toBeGreaterThanOrEqual(
        titleBox.y + titleBox.height - 1,
      )
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    // the link and the button share the line, or wrap under each other when it is too narrow
    expect(
      Math.abs(linkBox.y - buttonBox.y) <= 1 ||
        linkBox.y + linkBox.height <= buttonBox.y + 1,
      'link and button: one line or wrapped',
    ).toBe(true)
    // and so does "All students" after them
    const all = row.getByRole('button', {
      name: copy.lessonAccess.allStudents.actionFor.replace(
        '{{title}}',
        LONG_TITLE,
      ),
    })
    const allBox = (await all.boundingBox())!
    expect(allBox.y, 'below the title').toBeGreaterThanOrEqual(
      titleBox.y + titleBox.height - 1,
    )
    expect(allBox.x).toBeGreaterThanOrEqual(0)
    expect(allBox.x + allBox.width).toBeLessThanOrEqual(360)
    expect(
      Math.abs(buttonBox.y - allBox.y) <= 1 ||
        buttonBox.y + buttonBox.height <= allBox.y + 1,
      'button and "All students": one line or wrapped',
    ).toBe(true)

    // the last row is not hidden by the fixed tab bar
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await settle(page)
    const tabBar = (await page
      .getByRole('navigation', { name: copy.rail.label })
      .boundingBox())!
    // "All students" is the lowest control of the row
    const last = (await row
      .locator('xpath=following-sibling::*[1]')
      .getByRole('button', {
        name: copy.lessonAccess.allStudents.actionFor.replace(
          '{{title}}',
          'Short',
        ),
      })
      .boundingBox())!
    expect(last.y + last.height).toBeLessThanOrEqual(tabBar.y)
  })
}

test('[web-course-students/R5-S14] The row links come before their buttons by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  test.skip(
    browserName === 'webkit' && isMobile,
    'Mobile WebKit emulation moves no focus with the Tab key',
  )
  const seed = await seedStudent(page, playwright, baseURL, NAMED, {
    studentName: 'Anna Smith',
  })
  const titles = NAMED.map((item) => item.title)
  const expected = [
    `Results: ${titles[0]}`,
    `Open lesson: ${titles[0]}`,
    `All students: ${titles[0]}`,
    `Results: ${titles[1]}`,
    `Close lesson: ${titles[1]}`,
    `All students: ${titles[1]}`,
    `Results: ${titles[2]}`,
    `Open lesson: ${titles[2]}`,
    `All students: ${titles[2]}`,
  ]
  for (const width of [1280, 800]) {
    await page.setViewportSize({ width, height: 900 })
    await openStudentPage(page, seed)
    await expect(
      page.getByRole('table', { name: en.lessonAccess.tableLabel }),
    ).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    const seen: string[] = []
    for (let step = 0; step < 40 && seen.length < expected.length; step++) {
      await page.keyboard.press('Tab')
      const name = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        return el?.closest('table') ? el.getAttribute('aria-label') : null
      })
      if (name) seen.push(name)
    }
    expect(seen, `at ${width}`).toEqual(expected)

    // Enter on a link follows it to the lesson's results address
    await page.getByRole('link', { name: `Results: ${titles[1]}` }).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(
      `/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${seed.lessons[1].id}`,
    )
    // and the results page it opens has focus on its h1
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  }
})
