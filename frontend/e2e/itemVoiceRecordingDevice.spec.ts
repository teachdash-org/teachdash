import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import {
  button,
  form,
  openStudentLesson,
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
  await expect(form(page).locator('audio')).toHaveCount(0)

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
