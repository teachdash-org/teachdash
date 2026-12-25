import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import {
  button,
  form,
  openStudentLesson,
  openTeacherResults,
  seedVoice,
  voiceItem,
} from './voiceRecordingSetup'

// The Voice recording item with the real `MediaRecorder` of Chromium (web-item-voice-recording
// R2-S6, and the record, upload and send flow of group 4): Chromium's fake device (a generated
// tone) and its fake permission prompt. The launch flags are a worker option, so they sit at
// the top of a spec file of their own and apply to all of it. WebKit has no such flags and
// `phone-chrome` is a mobile emulation, so both phone projects skip the file. The clock is the
// real one: a run asserts the state and the shape of the times only (design.md F6).

test.use({
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
    ],
  },
  permissions: ['microphone'],
})

test.skip(
  ({ browserName, isMobile }) => browserName !== 'chromium' || isMobile,
  'the fake-device flags exist in desktop Chromium only',
)

test('[web-item-voice-recording/R2-S6] A real recorder starts at once and shows the state and the shape of the times', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await openStudentLesson(page, seeded)
  await button(page, 'Record').click()
  const item = form(page)
  // the first request of a fresh fake device can take a while under load
  await expect(button(page, 'Stop')).toBeFocused({ timeout: 20000 })
  await expect(item.getByText('Recording', { exact: true })).toBeVisible()
  await expect(item.getByText(/^\d:\d\d$/)).toBeVisible()
  await expect(item.getByText(/^\d:\d\d left$/)).toBeVisible()
  await button(page, 'Stop').click()
  await expect(item.getByText(/^Length \d:\d\d$/)).toBeVisible()
  await expect(item.locator('audio')).toHaveAttribute('src', /^blob:/)
})

const v = en.items.voiceRecording

// A put of the answer, as the page sends it.
function watchPuts(page: Page) {
  const puts: { mediaId: string }[] = []
  const posts: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/answer')) {
      puts.push(JSON.parse(request.postData() ?? '{}') as { mediaId: string })
    }
    if (
      request.method() === 'POST' &&
      request.url().endsWith('/student/media')
    ) {
      posts.push(request.url())
    }
  })
  return { puts, posts }
}

async function recordAndStop(page: Page) {
  await button(page, 'Record').click()
  await expect(button(page, 'Stop')).toBeFocused({ timeout: 20000 })
  // a short take of the real recorder
  await page.waitForTimeout(1200)
  await button(page, 'Stop').click()
  await expect(button(page, 'Use this recording')).toBeVisible()
}

test('[web-item-voice-recording/R3-S1] The real review has a native player on the blob URL, its length from the timer and two actions', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await openStudentLesson(page, seeded)
  await recordAndStop(page)
  const item = form(page)
  await expect(item.getByText('Your recording', { exact: true })).toBeFocused()
  await expect(item.getByText(/^Length \d:\d\d$/)).toBeVisible()
  const audio = item.locator('audio')
  await expect(audio).toHaveAttribute('src', /^blob:/)
  await expect(audio).toHaveAttribute('controls', '')
  await expect(audio).toHaveAttribute('preload', 'metadata')
  expect(await audio.evaluate((el: HTMLAudioElement) => el.autoplay)).toBe(
    false,
  )
  await expect(button(page, 'Record again')).toBeVisible()
  await expect(button(page, 'Stop')).toHaveCount(0)
})

test('[web-item-voice-recording/R3-S4] A real recording is uploaded, attached and sent as its media id, and the stored answer carries it', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await openStudentLesson(page, seeded)
  const seen = watchPuts(page)
  await recordAndStop(page)

  await button(page, 'Use this recording').click()

  await expect(
    form(page).getByText(v.attached, { exact: true }).first(),
  ).toBeVisible()
  await expect(
    form(page).getByText('Your recording', { exact: true }),
  ).toBeFocused()
  await button(page, 'Send').click()
  await expect(
    page.getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()
  expect(seen.puts).toHaveLength(1)
  expect(seen.puts[0].mediaId).toMatch(/^[0-9a-f-]{36}$/)
  expect(seen.posts).toHaveLength(1)
  // the same state after the 200, and no second upload
  await expect(
    form(page).getByText(v.attached, { exact: true }).first(),
  ).toBeVisible()
  // the page has one player only: the frame's "Sent recording", none in the View
  await expect(form(page).locator('audio')).toHaveCount(1)
  await expect(
    form(page).getByRole('group', { name: v.result.sent }).locator('audio'),
  ).toHaveCount(1)

  // after a reload the stored answer is the media id of the put
  await page.reload()
  await expect(button(page, 'Record')).toBeVisible()
  await expect(form(page).getByText(v.view.replaces)).toBeVisible()
})

test('[web-item-voice-recording/R3-S8] A new take is uploaded again and its media id is the one sent; a failed put retries the same media id with no new upload', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await openStudentLesson(page, seeded)
  const seen = watchPuts(page)
  await recordAndStop(page)
  await button(page, 'Use this recording').click()
  await expect(
    form(page).getByText(v.attached, { exact: true }).first(),
  ).toBeVisible()
  await button(page, 'Send').click()
  await expect(
    page.getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()

  // a second take replaces the first
  await button(page, 'Record again').click()
  await page
    .getByRole('dialog', { name: v.dialog.title })
    .getByRole('button', { name: v.dialog.confirm })
    .click()
  await recordAndStop(page)
  await button(page, 'Use this recording').click()
  await expect(
    form(page).getByText(v.attached, { exact: true }).first(),
  ).toBeVisible()
  // the first put fails once with a 500; the retry sends the same media id
  let fail = true
  await page.route(
    '**/api/student/courses/*/lessons/*/items/*/answer',
    (route) => {
      if (route.request().method() === 'PUT' && fail) {
        fail = false
        return route.fulfill({
          status: 500,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
        })
      }
      return route.fallback()
    },
  )
  await button(page, 'Send').click()
  await expect(
    form(page).getByText(en.studentLesson.sendFailed).first(),
  ).toBeVisible()
  await button(page, 'Send').click()
  await expect.poll(() => seen.puts.length).toBe(3)
  expect(seen.posts).toHaveLength(2)
  expect(seen.puts[1].mediaId).toBe(seen.puts[2].mediaId)
  expect(seen.puts[1].mediaId).not.toBe(seen.puts[0].mediaId)
  await page.reload()
  await expect(button(page, 'Record')).toBeVisible()
  const stored = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
  )
  const answers = (await stored.json()) as { answer: { mediaId: string } }[]
  expect(answers[0].answer.mediaId).toBe(seen.puts[2].mediaId)
})

// The stored recording (R4): the group of the frame under the result line, with the player on
// the media of the stored answer.
const sentGroup = (page: Page) =>
  form(page).getByRole('group', { name: v.result.sent })

// Every response of a media file the page asks for, as 'status'.
function watchMedia(page: Page) {
  const statuses: number[] = []
  page.on('response', (response) => {
    if (new URL(response.url()).pathname.startsWith('/api/media/')) {
      statuses.push(response.status())
    }
  })
  return statuses
}

test('[web-item-voice-recording/R4-S2] After a send and a reload the student hears the sent recording and may send a new one', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.slow()
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await openStudentLesson(page, seeded)
  const seen = watchPuts(page)
  await recordAndStop(page)
  await button(page, 'Use this recording').click()
  await expect(
    form(page).getByText(v.attached, { exact: true }).first(),
  ).toBeVisible()
  await button(page, 'Send').click()
  await expect(
    page.getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()
  expect(seen.puts).toHaveLength(1)
  const first = seen.puts[0].mediaId

  // the reload: the ready state with the stored note, the result line, then the player
  const statuses = watchMedia(page)
  await page.reload()
  await expect(button(page, 'Record')).toBeVisible()
  await expect(form(page).getByText(v.view.replaces)).toBeVisible()
  const item = form(page)
  await expect(
    item.getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()
  await expect(sentGroup(page)).toBeVisible()
  const audio = sentGroup(page).locator('audio')
  await expect(audio).toHaveAttribute('src', `/api/media/${first}`)
  await expect(audio).toHaveAttribute('preload', 'metadata')
  await expect(item.locator('audio')).toHaveCount(1)
  // the browser reads the file with a range request, answered 200 or 206
  await expect.poll(() => statuses.length).toBeGreaterThan(0)
  expect(statuses.every((status) => status === 200 || status === 206)).toBe(
    true,
  )
  const ranged = await page.request.get(`/api/media/${first}`, {
    headers: { Range: 'bytes=0-99' },
  })
  expect([200, 206]).toContain(ranged.status())

  // "Send" on the stored answer sends the same media id again, and it is accepted
  const puts = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().endsWith('/answer'),
  )
  const again = watchPuts(page)
  await button(page, 'Send').click()
  expect((await puts).status()).toBe(200)
  expect(again.puts).toEqual([{ mediaId: first }])
  await expect(sentGroup(page).locator('audio')).toHaveAttribute(
    'src',
    `/api/media/${first}`,
  )

  // a new take replaces the stored one after its send
  await button(page, 'Record').click()
  await expect(button(page, 'Stop')).toBeFocused({ timeout: 20000 })
  await page.waitForTimeout(1200)
  await button(page, 'Stop').click()
  await button(page, 'Use this recording').click()
  await expect(
    form(page).getByText(v.attached, { exact: true }).first(),
  ).toBeVisible()
  const second200 = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().endsWith('/answer'),
  )
  await button(page, 'Send').click()
  expect((await second200).status()).toBe(200)
  expect(again.puts).toHaveLength(2)
  const second = again.puts[1].mediaId
  expect(second).not.toBe(first)
  await page.reload()
  await expect(button(page, 'Record')).toBeVisible()
  await expect(sentGroup(page).locator('audio')).toHaveAttribute(
    'src',
    `/api/media/${second}`,
  )
  await expect(form(page).locator('audio')).toHaveCount(1)

  // "Answer again" returns the View to the ready state with no stored note
  await form(page)
    .getByRole('button', { name: 'Answer again: Your room', exact: true })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Answer again', exact: true })
    .click()
  await expect(button(page, 'Record')).toBeVisible()
  await expect(form(page).getByText(v.view.replaces)).toHaveCount(0)
  await expect(form(page).locator('audio')).toHaveCount(0)
})

test("[web-item-voice-recording/R4-S3] The teacher's results page plays the student's recording", async ({
  page,
  playwright,
  baseURL,
}) => {
  test.slow()
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await openStudentLesson(page, seeded)
  const seen = watchPuts(page)
  await recordAndStop(page)
  await button(page, 'Use this recording').click()
  await expect(
    form(page).getByText(v.attached, { exact: true }).first(),
  ).toBeVisible()
  await button(page, 'Send').click()
  await expect(
    page.getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()
  const sent = seen.puts[0].mediaId

  const statuses = watchMedia(page)
  await openTeacherResults(page, seeded)

  const section = page
    .getByRole('heading', { level: 2, name: 'Your room' })
    .locator('xpath=..')
  await expect(
    section.getByText(en.studentLesson.result.unchecked),
  ).toBeVisible()
  const group = section.getByRole('group', { name: v.result.sent })
  await expect(group).toBeVisible()
  await expect(group.locator('audio')).toHaveAttribute(
    'src',
    `/api/media/${sent}`,
  )
  await expect.poll(() => statuses.length).toBeGreaterThan(0)
  expect(statuses.every((status) => status === 200 || status === 206)).toBe(
    true,
  )
  const ranged = await page.request.get(`/api/media/${sent}`, {
    headers: { Range: 'bytes=0-99' },
  })
  expect([200, 206]).toContain(ranged.status())
  // nothing else is added by the type: no control of its own besides the player (the
  // teacher's review controls stand outside it)
  await expect(group.locator('button, input, textarea')).toHaveCount(0)
  await expect(section.getByRole('button')).toHaveText([
    en.lessonResults.review.markCorrect,
    en.lessonResults.review.markWrong,
    en.lessonResults.review.addComment,
  ])
  await expect(section.locator('input, textarea')).toHaveCount(0)
})
