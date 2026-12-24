import { expect, test } from '@playwright/test'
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
