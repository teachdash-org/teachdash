import { expect, test, type Page, type Response } from '@playwright/test'
import { tabKey } from './accounts'
import { installFakeMic } from './fakeRecorder'
import { csrf } from './itemSetup'
import { settle } from './layout'
import { lessonUrl, seedStudent } from './studentSetup'
import {
  button,
  form,
  openStudentLesson,
  seedVoice,
  voiceItem,
} from './voiceRecordingSetup'

// TEMPORARY probe of issue #1060, to be run on Linux CI and then deleted: the facts behind the
// two phone-safari failures of the audio player and of the review's keyboard walk.

// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-safari', 'phone-safari only')
})

const player = (page: Page) =>
  form(page)
    .locator('audio')
    .evaluate((node: HTMLAudioElement) => ({
      readyState: node.readyState,
      networkState: node.networkState,
      error: node.error && `${node.error.code} ${node.error.message}`,
    }))

async function walk(
  page: Page,
  playwright: Parameters<typeof seedVoice>[1],
  baseURL: string | undefined,
  browserName: string,
  wait: boolean,
) {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page)
  await openStudentLesson(page, seeded)
  await button(page, 'Record').click()
  await expect(button(page, 'Stop')).toBeFocused()
  await button(page, 'Stop').click()
  await expect(button(page, 'Use this recording')).toBeVisible()
  const appeared = Date.now()
  if (wait) {
    await expect
      .poll(async () => {
        const state = await player(page)
        return state.error !== null || state.readyState >= 1
      })
      .toBe(true)
    await settle(page)
  }
  await form(page).getByText('Your recording', { exact: true }).focus()
  const log: string[] = [
    `start ${Date.now() - appeared}ms ${JSON.stringify(await player(page))}`,
  ]
  const seen: string[] = []
  for (let step = 0; step < 8 && !seen.includes('Record again'); step++) {
    await page.keyboard.press(tabKey(browserName))
    const active = await page.evaluate(() => ({
      body: document.activeElement === document.body,
      text: document.activeElement?.textContent ?? '',
      html: document.activeElement?.outerHTML.slice(0, 120) ?? 'null',
    }))
    seen.push(active.text)
    log.push(
      `step ${step} ${Date.now() - appeared}ms active=${active.html} ${JSON.stringify(await player(page))}`,
    )
    expect(active.body, log.join('\n')).toBe(false)
  }
  expect(seen, log.join('\n')).toContain('Use this recording')
  expect(seen, log.join('\n')).toContain('Record again')
}

for (const [name, wait] of [
  ['old', false],
  ['new', true],
] as const) {
  for (let run = 1; run <= 25; run++) {
    test(`probe ${name} ${run}`, async ({
      page,
      playwright,
      baseURL,
      browserName,
    }) => {
      await walk(page, playwright, baseURL, browserName, wait)
    })
  }
}

for (let run = 1; run <= 5; run++) {
  test(`probe audio ${run}`, async ({ page, playwright, baseURL }) => {
    let id = ''
    const seed = await seedStudent(page, playwright, baseURL, [
      {
        title: 'Greetings',
        open: true,
        parts: [
          {
            title: 'Warm-up',
            items: [
              {
                type: 'audio',
                payload: async (teacher: Page) => {
                  const head = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0])
                  const response = await teacher.request.post(
                    '/api/teacher/media',
                    {
                      headers: await csrf(teacher),
                      multipart: {
                        file: {
                          name: 'clip.mp3',
                          mimeType: 'audio/mpeg',
                          buffer: Buffer.concat([head, Buffer.alloc(57)]),
                        },
                      },
                    },
                  )
                  expect(response.status()).toBe(201)
                  id = ((await response.json()) as { id: string }).id
                  return { mediaId: id }
                },
              },
            ],
          },
        ],
      },
    ])
    const responses: Response[] = []
    const events: string[] = []
    const started = Date.now()
    const mine = (url: string) => new URL(url).pathname === `/api/media/${id}`
    page.on('response', (response) => {
      if (mine(response.url())) responses.push(response)
    })
    page.on('requestfailed', (request) => {
      if (mine(request.url())) {
        events.push(
          `${Date.now() - started}ms requestfailed ${request.failure()?.errorText}`,
        )
      }
    })
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(lessonUrl(seed))
    await expect(page.locator('main audio')).toHaveAttribute(
      'src',
      `/api/media/${id}`,
    )
    await settle(page)
    await expect.poll(() => responses.length).toBeGreaterThan(0)
    // Time for a cancelled or a late range request to be reported.
    await page.waitForTimeout(2000)
    for (const response of responses) {
      const request = response.request()
      console.log(
        `probe audio ${run}: status=${response.status()} range=${await request.headerValue('range')} failure=${request.failure()?.errorText}`,
      )
    }
    console.log(
      `probe audio ${run}: ${events.join('; ') || 'no failed request'}`,
    )
  })
}
