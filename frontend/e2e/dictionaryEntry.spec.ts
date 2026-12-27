import {
  expect,
  test,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createStudent,
  createTeacherAndLoginInUi,
  loginInUi,
} from './accounts'
import { settle } from './layout'
import { expectNoSideScroll, seedStudent } from './studentSetup'

// web-client R36: whether the student's navigation holds "Dictionary", with real accounts.

const COPIES = [
  ['en', en],
  ['ru', ru],
] as const

// Loads the page and waits for the answer of one of the navigation's two reads.
async function loadAnswered(page: Page, path: string, read: RegExp) {
  const answered = page.waitForResponse((response) => read.test(response.url()))
  await page.goto(path)
  expect((await answered).status()).toBe(200)
}

const coursesRead = /\/api\/student\/courses$/
const dictionaryRead = /\/api\/student\/vocabulary\?kind=ALL&page=0&size=1$/

// seedStudent always gives a course, and any course shows the entry: this student has none.
async function asStudentWithoutCourse(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
) {
  const teacher = await createTeacherAndLoginInUi(
    page,
    playwright,
    baseURL,
    'Anna',
  )
  const student = await createStudent(playwright, baseURL, teacher)
  await page.context().clearCookies()
  await loginInUi(page, student, /\/student$/)
}

test('[web-client/R36-S35] A student without a language course or words has no Dictionary entry', async ({
  page,
  playwright,
  baseURL,
}) => {
  await asStudentWithoutCourse(page, playwright, baseURL)

  for (const [language, copy] of COPIES) {
    await page.setViewportSize({ width: 1280, height: 800 })
    // answered, so that no read of this load can pass for one of the next
    await loadAnswered(page, '/profile', dictionaryRead)
    await chooseLanguage(page, language)
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      const where = `${width} ${language}`
      // the dictionary read is the last one: once answered, the entry is settled
      await loadAnswered(page, '/profile', dictionaryRead)
      await settle(page)
      const nav = page.getByRole('navigation', { name: copy.rail.label })
      await expect(nav.getByRole('link'), where).toHaveText([
        copy.rail.home,
        copy.rail.homework,
        copy.rail.teachers,
      ])
      await expect(nav.getByRole('button'), where).toHaveText([
        copy.header.profile,
      ])
      if (width === 360) {
        await expect(nav, where).toHaveAttribute('data-columns', '4')
      }
      await expectNoSideScroll(page, where)
    }
  }
})

test('[web-client/R36-S37] A student with a language course has the Dictionary entry', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })

  for (const [language, copy] of COPIES) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/profile')
    await chooseLanguage(page, language)
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      const where = `${width} ${language}`
      await loadAnswered(page, '/profile', coursesRead)
      const nav = page.getByRole('navigation', { name: copy.rail.label })
      if (width === 1280) {
        await expect(nav.getByRole('link'), where).toHaveText([
          copy.rail.home,
          copy.rail.homework,
          copy.rail.teachers,
          copy.rail.dictionary,
        ])
      } else {
        await nav.getByRole('button', { name: copy.rail.more }).click()
        const menu = page.getByRole('menu')
        await expect(menu.getByRole('menuitem'), where).toHaveText([
          copy.rail.teachers,
          copy.rail.dictionary,
        ])
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
      }
      await expectNoSideScroll(page, where)
    }
  }
})
