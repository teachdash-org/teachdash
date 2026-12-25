import {
  expect,
  test,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { loginInUi } from './accounts'
import { installFakeMic } from './fakeRecorder'
import { post } from './itemSetup'
import { seedStudent, type Seeded } from './studentSetup'
import { voiceItem } from './voiceRecordingSetup'

// The teacher's page of one homework (web-homework R9), on the real backend: the student
// answers and sends through the UI, the teacher marks, returns and completes.

type Fixtures = {
  page: Page
  playwright: PlaywrightWorkerArgs['playwright']
  baseURL: string | undefined
}

const written = {
  type: 'free-text',
  title: 'Your day',
  payload: { prompt: 'What did you do today?' },
}

const review = en.homeworkReview

async function signIn(
  page: Page,
  account: { email: string; password: string },
  cabinet: RegExp,
) {
  await page.context().clearCookies()
  await loginInUi(page, account, cabinet)
}

// The form of one question of the student's homework page: 0 the recording, 1 the text.
const form = (page: Page, index: number) => page.locator('form').nth(index)
const inForm = (page: Page, index: number, name: string) =>
  form(page, index).getByRole('button', { name, exact: true })

async function save(page: Page, index: number) {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().endsWith('/answer'),
  )
  await inForm(page, index, en.homeworkPage.save).click()
  expect((await saved).status(), 'saving an answer').toBe(200)
}

async function send(page: Page) {
  await page
    .getByRole('button', {
      name: en.homeworkPage.send.replace('{{name}}', 'Anna'),
    })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.homeworkPage.confirm.send })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText(en.homeworkPage.onReview)).toBeVisible()
}

// Presses "Done" or "Send back" of an item and waits until it is read back.
async function mark(page: Page, title: string, name: string) {
  await page
    .getByRole('button', { name: name.replace('{{title}}', title) })
    .click()
  const item = page.locator('main section', {
    has: page.getByRole('heading', { level: 2, name: title }),
  })
  await expect(item.getByRole('status').last()).toHaveText(
    en.lessonResults.review.saved,
  )
}

async function close(page: Page, opener: string, comment?: string) {
  await page.getByRole('button', { name: opener, exact: true }).click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByRole('textbox', { name: review.dialog.field })
  await expect(field).toBeFocused()
  if (comment !== undefined) await field.fill(comment)
  await dialog.getByRole('button', { name: opener, exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
}

test('[web-homework/R9-S16] A review from return to completion, end to end', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  test.skip(
    test.info().project.name !== 'desktop-chromium',
    'desktop-chromium only, as the scenario says',
  )
  test.slow()
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed: Seeded = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Warm-up', items: [voiceItem('Your room'), written] }],
      },
    ],
    { studentName: 'Anna Smith', targetLanguage: 'en' },
  )
  await signIn(page, seed.teacher, /\/teacher$/)
  const { id } = await post(
    page,
    `teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`,
    { title: 'Week 1', itemIds: seed.lessons[0].itemIds },
  )
  const studentUrl = `/student/homework/${id}`
  const teacherUrl = `/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework/${id}`

  // given a student who sent a homework with a recording and a written answer
  await installFakeMic(page)
  await signIn(page, seed.student, /\/student$/)
  await page.goto(studentUrl)
  await inForm(page, 0, 'Record').click()
  await inForm(page, 0, 'Stop').click()
  await inForm(page, 0, 'Use this recording').click()
  await expect(
    form(page, 0)
      .getByText(en.items.voiceRecording.attached, { exact: true })
      .first(),
  ).toBeVisible()
  await save(page, 0)
  await form(page, 1).getByRole('textbox').fill('I read a book.')
  await save(page, 1)
  await send(page)

  // when the teacher marks one item each way and returns it with a comment
  const media: { method: string; status: number }[] = []
  page.on('response', (response) => {
    if (new URL(response.url()).pathname.startsWith('/api/media/')) {
      media.push({
        method: response.request().method(),
        status: response.status(),
      })
    }
  })
  await signIn(page, seed.teacher, /\/teacher$/)
  await page.goto(teacherUrl)
  // the recording is read with the teacher's session
  await expect(page.locator('main audio')).toHaveAttribute(
    'src',
    /^\/api\/media\/[0-9a-f-]{36}$/,
  )
  await expect.poll(() => media.length).toBeGreaterThan(0)
  for (const file of media) {
    expect(file.method).toBe('GET')
    expect([200, 206, 304]).toContain(file.status)
  }
  await mark(page, '1. Your room', review.doneFor)
  await mark(page, '2. Your day', review.sendBackFor)
  await close(page, review.returnOpen, 'Add one more sentence.')
  await expect(page.getByText(review.returned)).toBeVisible()

  // then the student sees it returned with the comment, and sends it again
  await signIn(page, seed.student, /\/student$/)
  await page.goto(studentUrl)
  await expect(page.getByText(en.homeworkPage.returned)).toBeVisible()
  await expect(page.getByText('Add one more sentence.')).toBeVisible()
  await form(page, 1).getByRole('textbox').fill('I read a book. It was long.')
  await save(page, 1)
  await send(page)

  // when the teacher marks both done and completes it
  await signIn(page, seed.teacher, /\/teacher$/)
  await page.goto(teacherUrl)
  await mark(page, '1. Your room', review.doneFor)
  await mark(page, '2. Your day', review.doneFor)
  await close(page, review.complete)
  await expect(page.getByText(review.completed)).toBeVisible()

  // then the student sees it completed
  await signIn(page, seed.student, /\/student$/)
  await page.goto(studentUrl)
  await expect(page.getByText(en.homeworkPage.completed)).toBeVisible()
})
