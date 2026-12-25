import {
  expect,
  type Page,
  type PlaywrightWorkerArgs,
  test,
} from '@playwright/test'
import {
  chooseLanguage,
  csrfHeaders,
  fillLoginForm,
  loginContext,
} from './accounts'
import { settle } from './layout'
import { lessonUrl, seedStudent, type Seeded } from './studentSetup'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }

// The student fixtures of the Photo answer specs (web-item-photo-answer R2 to R4): a student of
// the real backend with a lesson of Photo answer items, and the locators of one item's form.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

export const photoItem = (title: string, maxPhotos = 3) => ({
  type: 'photo-answer',
  title,
  payload: { prompt: 'Photograph your notebook.', maxPhotos },
})

// A student with a lesson of the items, the width of the run (or `width`), the UI language.
export async function seedPhoto(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  items: ReturnType<typeof photoItem>[],
  options: { lang?: Lang; width?: number } = {},
): Promise<Seeded> {
  const phone = test.info().project.name !== 'desktop-chromium'
  const { lang = 'en', width = phone ? 360 : 1280 } = options
  await page.setViewportSize({ width, height: 800 })
  const seeded = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Warm-up', items }],
      },
    ],
    { targetLanguage: 'en', instructionLanguage: lang },
  )
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  return seeded
}

export async function openStudentLesson(
  page: Page,
  seeded: Seeded,
  lang: Lang = 'en',
) {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Greetings')
  await expect(
    page
      .locator('form')
      .first()
      .getByRole('button', {
        name: copy(lang).studentLesson.send,
        exact: true,
      }),
  ).toBeVisible()
  await settle(page)
}

// The form of the item at `index`, and one of its buttons.
export const form = (page: Page, index = 0) => page.locator('form').nth(index)
export const button = (page: Page, name: string, index = 0) =>
  form(page, index).getByRole('button', { name, exact: true })

// The teacher of the seeded course opens the results page of the seeded student's first lesson.
export async function openTeacherResults(
  page: Page,
  seeded: Seeded,
  lang: Lang = 'en',
) {
  await page.context().clearCookies()
  // the login page reads in the language the browser kept from the student's session
  await page.goto('/login')
  await fillLoginForm(
    page,
    seeded.teacher.email,
    seeded.teacher.password,
    copy(lang).login,
  )
  await page.getByRole('button', { name: copy(lang).login.submit }).click()
  await expect(page).toHaveURL(/\/teacher$/)
  await page.goto(
    `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
  )
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
  await settle(page)
}

// The teacher of the seeded course lowers `maxPhotos` of the seeded lesson's one Photo answer
// item (a request of its own: the page stays logged in as the student).
export async function lowerMaxPhotos(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seeded: Seeded,
  maxPhotos: number,
) {
  const context = await loginContext(
    playwright,
    baseURL,
    seeded.teacher.email,
    seeded.teacher.password,
  )
  const accept = { Accept: 'application/json' }
  const lesson = seeded.lessons[0]
  const base = `/api/teacher/courses/${seeded.courseId}/lessons/${lesson.id}/parts`
  const parts = (await (
    await context.get(base, { headers: accept })
  ).json()) as {
    id: string
  }[]
  const path = `${base}/${parts[0].id}/items/${lesson.itemIds[0]}`
  const items = (await (
    await context.get(`${base}/${parts[0].id}/items`, { headers: accept })
  ).json()) as { id: string; version: number; payload: object }[]
  const item = items.find((one) => String(one.id) === lesson.itemIds[0])!
  const patched = await context.patch(path, {
    headers: { ...accept, ...(await csrfHeaders(context)) },
    data: {
      version: item.version,
      title: null,
      payload: { ...item.payload, maxPhotos },
    },
  })
  expect(patched.status(), 'lowering maxPhotos').toBe(200)
  await context.dispose()
}
