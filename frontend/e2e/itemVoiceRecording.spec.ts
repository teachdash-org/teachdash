import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import {
  endFakeTrack,
  fakeMic,
  grantFakeMic,
  installFakeMic,
  nextFakeMic,
  setFakeMode,
  type FakeMicOptions,
} from './fakeRecorder'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import { traceCalls } from './studentSetup'
import {
  button,
  form,
  liveOf,
  openStudentLesson,
  openTeacherResults,
  seedVoice,
  voiceItem,
} from './voiceRecordingSetup'

// The Voice recording item type (web-item-voice-recording) against the real backend, the
// editor part: the pick that creates the item at once, the first edits, the real `TOO_LONG`
// of the task, the computed width of the time-limit input and the preview, and the 360 px and
// Russian fit. A run is 1280 CSS px wide on desktop-chromium and 360 on the two phone projects;
// a test that needs the other width sets it.

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

// A teacher, a course, a lesson "Greetings" and one part "Vocabulary" through the API, then the
// width of the run set.
async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang = 'en',
  width = phone ? 360 : 1280,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: lang === 'ru' ? 'ru' : 'en',
    targetLanguage: lang === 'ru' ? null : 'en',
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const part = await post(page, `${lessons}/${lesson.id}/parts`, {
    title: 'Vocabulary',
  })
  const itemsPath = `${lessons}/${lesson.id}/parts/${part.id}/items`
  const url = `/teacher/courses/${course.id}/lessons/${lesson.id}`
  await page.setViewportSize({ width, height: 800 })
  return {
    itemsPath,
    url,
    open: async () => {
      await page.goto(url)
      await expect(
        page.getByRole('button', { name: copy(lang).items.add }).first(),
      ).toBeVisible()
    },
    // An item made through the API, opened in the editor.
    openItem: async (payload: unknown) => {
      const item = await post(page, itemsPath, {
        type: 'voice-recording',
        payload,
      })
      await page.goto(`${url}?item=${item.id}`)
      await expect(task(page, lang)).toBeVisible()
    },
  }
}

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })
const task = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.voiceRecording.promptLabel,
    exact: true,
  })
const reading = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.voiceRecording.textLabel,
    exact: true,
  })
const limit = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.voiceRecording.limitLabel,
    exact: true,
  })
const previewOf = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('heading', { name: copy(lang).items.editor.preview.heading })
    .locator('xpath=../..')

// "Add item", then the entry "Voice recording".
async function pickVoiceRecording(page: Page) {
  await page.getByRole('button', { name: en.items.add }).first().click()
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', {
      name: new RegExp(en.items.types.voiceRecording.full),
    })
    .click()
  await expectTitleFocused(page)
}

async function noSideScroll(page: Page) {
  await settle(page)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
}

// A CSS value of a token as the browser computes it (a colour or a length).
function resolved(page: Page, property: string, value: string) {
  return page.evaluate(
    ([property, token]) => {
      const probe = document.createElement('div')
      probe.style.setProperty(property, token)
      document.body.append(probe)
      const result = getComputedStyle(probe).getPropertyValue(property)
      probe.remove()
      return result
    },
    [property, value],
  )
}

const px = async (page: Page, token: string) =>
  parseFloat(await resolved(page, 'width', `var(${token})`))

const style = (locator: Locator, property: string) =>
  locator.evaluate(
    (el, name) => getComputedStyle(el).getPropertyValue(name),
    property,
  )

const rectOf = (locator: Locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })

// The element of `control`'s `aria-describedby` that holds exactly `message`.
function messageOf(control: Locator, message: string) {
  return control.evaluate((el, expected) => {
    const ids = (el.getAttribute('aria-describedby') ?? '').split(' ')
    return ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null)
      .filter((node) => (node.textContent ?? '').trim() === expected)
      .map((node) => ({
        role: node.getAttribute('role'),
        icons: node.querySelectorAll('svg').length,
      }))
  }, message)
}

const FULL = {
  prompt: 'Describe your room.',
  text: 'My room is small.',
  timeLimitSeconds: 60,
}

// ---- R1-S8: the pick, the first edits, the real backend -----------------------------------

test('[web-item-voice-recording/R1-S8] A new item is created, edited and saved against the real backend, and a task of 20001 characters is refused', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a part holding no item
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  const sent: { method: string; body: unknown }[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/') && request.method() !== 'GET') {
      sent.push({ method: request.method(), body: request.postDataJSON() })
    }
  })

  // when the teacher picks "Voice recording"
  const [created] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/items'),
    ),
    pickVoiceRecording(page),
  ])

  // then the item was created at once with the starting task and the limit 60, no title
  expect(created.status()).toBe(201)
  await expect(page).toHaveURL(/\?item=[\w-]+$/)
  expect(sent.filter((each) => each.method === 'POST')).toEqual([
    {
      method: 'POST',
      body: {
        type: 'voice-recording',
        payload: {
          prompt: en.items.placeholder['voice-recording'],
          timeLimitSeconds: 60,
        },
      },
    },
  ])
  await expect(task(page)).toHaveValue(en.items.placeholder['voice-recording'])
  await expect(reading(page)).toHaveValue('')
  await expect(limit(page)).toHaveValue('60')

  // when the task is edited, a text typed, the limit set to 90 and "Save" pressed once
  await task(page).fill('Describe your room.')
  await reading(page).fill('My room is small.')
  await limit(page).fill('90')
  const [saved] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'PATCH'),
    saveButton(page).click(),
  ])

  // then one PATCH carries the three values, the limit as a JSON number
  expect(saved.status()).toBe(200)
  await settle(page)
  const patches = sent.filter((each) => each.method === 'PATCH')
  expect(patches).toHaveLength(1)
  expect(patches[0].body).toEqual({
    version: 1,
    title: null,
    payload: {
      prompt: 'Describe your room.',
      text: 'My room is small.',
      timeLimitSeconds: 90,
    },
  })

  // and after a reload the fields hold the saved values and the preview reads the limit in words
  await page.reload()
  await expect(task(page)).toHaveValue('Describe your room.')
  await expect(reading(page)).toHaveValue('My room is small.')
  await expect(limit(page)).toHaveValue('90')
  await expect(previewOf(page)).toContainText(
    'You can record up to 1 minute 30 seconds.',
  )

  // when the task is 20001 characters and "Save" is pressed
  await task(page).fill('a'.repeat(20_001))
  const [refused] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'PATCH'),
    saveButton(page).click(),
  ])

  // then the real backend answers TOO_LONG at the task, the message is under the focused field
  // and the typed task stays
  expect(refused.status()).toBe(400)
  const body = (await refused.json()) as {
    errors?: { field?: string; code?: string }[]
  }
  expect((body.errors ?? []).map((e) => [e.field, e.code])).toContainEqual([
    'payload.prompt',
    'TOO_LONG',
  ])
  const message = en.items.voiceRecording.errors.prompt.TOO_LONG.replace(
    '{{max, number}}',
    '20,000',
  )
  await expect(task(page)).toHaveAttribute('aria-invalid', 'true')
  expect(await messageOf(task(page), message)).toHaveLength(1)
  await expect(task(page)).toBeFocused()
  await expect(task(page)).toHaveValue('a'.repeat(20_001))
  await expect(pane(page).getByRole('alert')).toHaveCount(0)
})

// ---- R1-S3: the computed width and the layout -----------------------------------------------

test('[web-item-voice-recording/R1-S3] The time-limit input is --answer-width wide, the fields stand in one column --space-block apart, the hint is small and muted', async ({
  page,
  playwright,
  baseURL,
}) => {
  const lesson = await setup(page, playwright, baseURL)
  await lesson.openItem(FULL)

  // the input is --answer-width wide (at most the column), the other two fields fill the column
  const answer = await px(page, '--answer-width')
  const column = await rectOf(task(page))
  const second = await rectOf(reading(page))
  const input = await rectOf(limit(page))
  expect(Math.abs(input.width - Math.min(answer, column.width))).toBeLessThan(1)
  expect(input.width).toBeLessThan(column.width)
  expect(Math.abs(second.width - column.width)).toBeLessThan(1)
  expect(Math.abs(second.x - column.x)).toBeLessThan(1)
  expect(Math.abs(input.x - column.x)).toBeLessThan(1)
  // in order, one column, six rows each
  expect(column.y).toBeLessThan(second.y)
  expect(second.y).toBeLessThan(input.y)
  expect(await task(page).getAttribute('rows')).toBe('6')
  expect(await reading(page).getAttribute('rows')).toBe('6')

  // the gap from the bottom of a text area to the label of the next field is --space-block
  const gap = await px(page, '--space-block')
  const label = pane(page).getByText(en.items.voiceRecording.textLabel, {
    exact: true,
  })
  const labelBox = await rectOf(label)
  expect(Math.abs(labelBox.y - (column.y + column.height) - gap)).toBeLessThan(
    1.5,
  )

  // the hint describes the input, in --text-small and the muted colour
  const hint = pane(page).getByText(
    en.items.voiceRecording.limitHint
      .replace('{{min, number}}', '1')
      .replace('{{max, number}}', '180'),
    { exact: true },
  )
  const describedBy = await limit(page).getAttribute('aria-describedby')
  expect(describedBy).toBe(await hint.getAttribute('id'))
  expect(await style(hint, 'font-size')).toBe(
    await resolved(page, 'font-size', 'var(--text-small)'),
  )
  expect(await style(hint, 'color')).toBe(
    await resolved(page, 'color', 'var(--color-text-muted)'),
  )
  await noSideScroll(page)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-voice-recording/R1-S3] At 360 px the editor fits with no horizontal scroll, with the longest messages, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const lesson = await setup(page, playwright, baseURL, lang, 360)
    await lesson.openItem(FULL)
    const column = await rectOf(task(page, lang))
    expect(column.x + column.width).toBeLessThanOrEqual(360)
    for (const control of [reading(page, lang), limit(page, lang)]) {
      const box = await rectOf(control)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    await noSideScroll(page)

    // every message at once: a blank task and a limit that is no number
    await task(page, lang).fill('')
    await limit(page, lang).fill('1.5')
    await saveButton(page, lang).click()
    await expect(task(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await expect(limit(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await expect(task(page, lang)).toBeFocused()
    await noSideScroll(page)
    for (const control of [task(page, lang), limit(page, lang)]) {
      const messageBox = await control.evaluate((el) => {
        const ids = (el.getAttribute('aria-describedby') ?? '').split(' ')
        const node = ids
          .map((id) => document.getElementById(id))
          .find((each) => each?.querySelector('svg'))!
        const r = node.getBoundingClientRect()
        return {
          right: r.right,
          clipped: node.scrollWidth - node.clientWidth,
        }
      })
      expect(messageBox.right).toBeLessThanOrEqual(360)
      expect(messageBox.clipped).toBeLessThanOrEqual(0)
    }
    // the same with the long 400 messages of the real backend
    await task(page, lang).fill('a'.repeat(20_001))
    await limit(page, lang).fill('60')
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'PATCH'),
      saveButton(page, lang).click(),
    ])
    await expect(task(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await noSideScroll(page)
  })
}

// ---- R1-S7: the colour and size values of the preview -------------------------------------

test('[web-item-voice-recording/R1-S7] The preview box shows the task, the text, the limit, a disabled Record with the disabled opacity and a muted note', async ({
  page,
  playwright,
  baseURL,
}) => {
  const lesson = await setup(page, playwright, baseURL)
  await lesson.openItem(FULL)
  const box = previewOf(page).locator('[data-surface="sunken"]')
  await expect(box).toContainText('Describe your room.')
  await expect(box.getByText('Read aloud', { exact: true })).toBeVisible()
  await expect(box).toContainText('My room is small.')

  const base = await resolved(page, 'font-size', 'var(--text-base)')
  const muted = await resolved(page, 'color', 'var(--color-text-muted)')
  const line = box.getByText('You can record up to 1 minute.', { exact: true })
  const note = box.getByText(en.items.voiceRecording.view.previewNote, {
    exact: true,
  })
  for (const each of [line, note]) {
    await expect(each).toBeVisible()
    expect(await style(each, 'font-size')).toBe(base)
    expect(await style(each, 'color')).toBe(muted)
  }
  const label = box.getByText('Read aloud', { exact: true })
  expect(await style(label, 'font-weight')).toBe(
    await resolved(page, 'font-weight', 'var(--weight-strong)'),
  )
  expect(await style(label, 'font-size')).toBe(base)

  // the Record button is natively disabled with the disabled opacity, and the note is under it
  const record = box.getByRole('button', { name: 'Record', exact: true })
  await expect(record).toBeDisabled()
  expect(await style(record, 'opacity')).toBe(
    await resolved(page, 'opacity', 'var(--opacity-disabled)'),
  )
  expect((await rectOf(record)).y).toBeLessThan((await rectOf(note)).y)
  // the task and the text read in --text-reading
  for (const part of ['Describe your room.', 'My room is small.']) {
    expect(await style(box.getByText(part, { exact: true }), 'font-size')).toBe(
      await resolved(page, 'font-size', 'var(--text-reading)'),
    )
  }
  // a click on the disabled button asks for no microphone and changes nothing
  await record.click({ force: true })
  await expect(record).toBeDisabled()
  await noSideScroll(page)
})

// The student's recorder (R2) -------------------------------------------------------------------
//
// A student of the real backend on the lesson page, the microphone and the recorder the
// init-script fake of `fakeRecorder.ts` (the same in the three projects); the time runs on
// `page.clock`. The upload, the review's buttons and the answer are group 4's.

const v = (lang: Lang) => copy(lang).items.voiceRecording

// The time of the page is the clock's: installed before the page loads, paused once the
// recorder is on screen, and moved by the test only.
async function pauseClock(page: Page) {
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

// The options of the fake for the next load, then the load.
async function reloadWith(page: Page, options: FakeMicOptions) {
  await nextFakeMic(page, options)
  await page.reload()
  await expect(page.locator('form').first()).toBeVisible()
  await settle(page)
}

const activeText = (page: Page) =>
  page.evaluate(() => document.activeElement?.textContent ?? '')
const activeIsBody = (page: Page) =>
  page.evaluate(() => document.activeElement === document.body)
const activeIsPlayer = (page: Page) =>
  page.evaluate(() => document.activeElement?.tagName === 'AUDIO')

// A Tab walk through the player starts only when it has settled: WebKit rebuilds its native
// controls when the take's metadata or load error arrives, which drops the focus inside them.
// The rebuild follows the event by a frame, hence the two frames of `settle`.
async function playerSettled(page: Page) {
  await expect
    .poll(() =>
      form(page)
        .locator('audio')
        .evaluate(
          (node: HTMLAudioElement) =>
            node.error !== null || node.readyState >= 1,
        ),
    )
    .toBe(true)
  await settle(page)
}

for (const missing of ['recorder', 'getUserMedia', 'formats'] as const) {
  test(`[web-item-voice-recording/R2-S1] Without ${missing} the recorder says so and has no button`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const seeded = await seedVoice(page, playwright, baseURL, [
      voiceItem('Your room'),
    ])
    await installFakeMic(page, { mode: 'unsupported', missing })
    await openStudentLesson(page, seeded)
    await expect(form(page).getByText(v('en').unsupported)).toBeVisible()
    await expect(form(page).getByRole('button')).toHaveCount(1)
    await expect(button(page, 'Send')).toBeVisible()
    expect(await fakeMic(page)).toMatchObject({ calls: 0, tracks: 0 })
  })
}

test('[web-item-voice-recording/R2-S2] The ready state shows the task, the limit and one primary "Record", and asks for nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room', 60, 'My room is small.'),
  ])
  await installFakeMic(page)
  await openStudentLesson(page, seeded)
  const item = form(page)
  await expect(item.getByText('Describe your room.')).toBeVisible()
  await expect(
    item.getByText(v('en').view.textLabel, { exact: true }),
  ).toBeVisible()
  await expect(item.getByText('My room is small.')).toBeVisible()
  const line = item.getByText('You can record up to 1 minute.', { exact: true })
  await expect(line).toBeVisible()
  const record = button(page, 'Record')
  await expect(record).toBeEnabled()
  // the one primary button of the Panel, with no icon, in the accent fill
  await expect(record.locator('svg')).toHaveCount(0)
  expect(await style(record, 'background-color')).toBe(
    await resolved(page, 'background-color', 'var(--color-accent)'),
  )
  expect(await style(line, 'color')).toBe(
    await resolved(page, 'color', 'var(--color-text-muted)'),
  )
  // "Record" keeps its natural width at every width, phones included (web-client R27-S9 keeps
  // the full-width button for the lone submit), and the page does not scroll sideways
  const box = await rectOf(record)
  const panel = await rectOf(item.locator('div[lang] > section'))
  expect(box.width).toBeLessThan(panel.width * 0.6)
  expect(box.width).toBeGreaterThan(40)
  // nothing was asked for and the focus has not moved into the recorder
  expect(await fakeMic(page)).toMatchObject({ calls: 0, tracks: 0 })
  await expect(record).not.toBeFocused()
  expect(
    await item
      .locator('div[lang] > section')
      .evaluate((el) => el.contains(document.activeElement)),
  ).toBe(false)
  await noSideScroll(page)
})

test('[web-item-voice-recording/R2-S2] In Russian the limit lines read in the genitive after «до»', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(
    page,
    playwright,
    baseURL,
    [voiceItem('Первый', 180), voiceItem('Второй', 125)],
    { lang: 'ru' },
  )
  await installFakeMic(page)
  await openStudentLesson(page, seeded, 'ru')
  await expect(
    form(page, 0).getByText('Можно записать до 3 минут.', { exact: true }),
  ).toBeVisible()
  await expect(
    form(page, 1).getByText('Можно записать до 2 минут 5 секунд.', {
      exact: true,
    }),
  ).toBeVisible()
  await noSideScroll(page)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-voice-recording/R2-S3] "Record" asks for the microphone and "Cancel" is the way out (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const seeded = await seedVoice(
      page,
      playwright,
      baseURL,
      [voiceItem('Your room')],
      {
        lang,
      },
    )
    await installFakeMic(page, { mode: 'pending' })
    await openStudentLesson(page, seeded, lang)
    const t = v(lang)
    await button(page, t.record).click()
    expect(await fakeMic(page)).toMatchObject({
      calls: 1,
      lastConstraints: { audio: true },
    })
    await expect(form(page).locator('p', { hasText: t.asking })).toBeVisible()
    await expect(liveOf(page)).toHaveText(t.asking)
    await expect(button(page, t.cancel)).toBeFocused()
    // "Cancel" is quiet: no border (its fill shows only under the pointer)
    expect(await style(button(page, t.cancel), 'border-top-color')).toBe(
      'rgba(0, 0, 0, 0)',
    )
    await button(page, t.cancel).click()
    await expect(button(page, t.record)).toBeFocused()
    // a stream that arrives after the cancel is stopped at once and nothing records
    await grantFakeMic(page)
    await expect.poll(async () => (await fakeMic(page)).trackStops).toBe(1)
    expect((await fakeMic(page)).starts).toBe(0)
    await expect(button(page, t.record)).toBeVisible()
  })
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-voice-recording/R2-S4] A refused permission shows how to allow the microphone, and "Try again" starts the recording (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const seeded = await seedVoice(
      page,
      playwright,
      baseURL,
      [voiceItem('Your room')],
      {
        lang,
      },
    )
    await installFakeMic(page, { mode: 'denied' })
    await openStudentLesson(page, seeded, lang)
    const t = v(lang)
    const retry = copy(lang).ui.tryAgain
    await button(page, t.record).click()
    const alert = form(page).getByRole('alert')
    await expect(alert).toHaveText(t.denied.replace('{{retry}}', retry))
    await expect(button(page, retry)).toBeFocused()
    await setFakeMode(page, 'ok')
    await button(page, retry).click()
    await expect(button(page, t.stop)).toBeFocused()
    expect((await fakeMic(page)).calls).toBe(2)
  })
}

test('[web-item-voice-recording/R2-S5] A missing microphone shows its own text with "Try again", which asks again', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page, { mode: 'nodevice' })
  await openStudentLesson(page, seeded)
  await button(page, 'Record').click()
  await expect(form(page).getByRole('alert')).toHaveText(
    v('en').noMic.replace('{{retry}}', en.ui.tryAgain),
  )
  await expect(button(page, en.ui.tryAgain)).toBeFocused()
  await button(page, en.ui.tryAgain).click()
  await expect.poll(async () => (await fakeMic(page)).calls).toBe(2)
  await expect(form(page).getByRole('alert')).toBeVisible()
})

test('[web-item-voice-recording/R2-S6] A granted microphone starts the recording at once and shows the exact elapsed and remaining time', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page)
  await page.clock.install()
  await openStudentLesson(page, seeded)
  await pauseClock(page)
  await button(page, 'Record').click()
  await expect(button(page, 'Stop')).toBeFocused()
  expect(await fakeMic(page)).toMatchObject({
    starts: 1,
    recorderOptions: [
      { mimeType: expect.stringMatching(/^audio\/(webm;codecs=opus|mp4)$/) },
    ],
  })
  await page.clock.runFor(12000)
  const item = form(page)
  await expect(item.getByText('0:12', { exact: true })).toBeVisible()
  await expect(item.getByText('0:48 left', { exact: true })).toBeVisible()
  await expect(item.getByText('Recording', { exact: true })).toBeVisible()
  await expect(
    item.getByRole('progressbar', { name: 'Time used' }),
  ).toHaveAttribute('value', '20')
  await expect(button(page, 'Stop').locator('svg')).toHaveCount(0)
  // the elapsed time is tabular, large and strong; the visible timer is not a live region
  const elapsed = item.getByText('0:12', { exact: true })
  expect(await style(elapsed, 'font-variant-numeric')).toContain('tabular-nums')
  expect(await style(elapsed, 'font-weight')).toBe(
    await resolved(page, 'font-weight', 'var(--weight-strong)'),
  )
  expect(
    await elapsed.evaluate((el) => el.closest('[aria-live], [role="status"]')),
  ).toBeNull()
  await page.clock.runFor(10)
  await expect(liveOf(page)).toHaveText(
    'Recording started. You can record up to 1 minute.',
  )
  // no pulse or other animation
  expect(
    await item
      .locator('div[lang] > section')
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0)
})

test('[web-item-voice-recording/R2-S6] In Russian the started text reads the limit in the genitive', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(
    page,
    playwright,
    baseURL,
    [voiceItem('Ваша комната')],
    { lang: 'ru' },
  )
  await installFakeMic(page)
  await page.clock.install()
  await openStudentLesson(page, seeded, 'ru')
  await pauseClock(page)
  await button(page, 'Записать').click()
  await expect(button(page, 'Остановить')).toBeFocused()
  await page.clock.runFor(10)
  await expect(liveOf(page)).toHaveText(
    'Запись началась. Можно записать до 1 минуты.',
  )
})

// What the hidden region of each item wrote, with the empty strings in between.
async function observeRegions(page: Page) {
  await page.evaluate(() => {
    const log: Array<{ item: number; text: string }> = []
    ;(window as unknown as { __regionLog: typeof log }).__regionLog = log
    document.querySelectorAll('form').forEach((formEl, item) => {
      const region = formEl.querySelector('div[lang] > [role="status"]')
      if (!region) return
      const last = { text: region.textContent ?? '' }
      new MutationObserver(() => {
        const text = region.textContent ?? ''
        if (text !== last.text) {
          last.text = text
          log.push({ item, text })
        }
      }).observe(region, {
        childList: true,
        characterData: true,
        subtree: true,
      })
    })
  })
}
const regionLog = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          __regionLog: Array<{ item: number; text: string }>
        }
      ).__regionLog,
  )

test('[web-item-voice-recording/R2-S7] The remaining time is announced every 30 seconds and at 10 seconds, never every second', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.slow()
  const limits = [180, 60, 10, 5]
  const seeded = await seedVoice(
    page,
    playwright,
    baseURL,
    limits.map((limit) => voiceItem(`Room ${limit}`, limit)),
  )
  await installFakeMic(page)
  await page.clock.install()
  await openStudentLesson(page, seeded)
  await pauseClock(page)
  await observeRegions(page)
  for (let item = 0; item < limits.length; item++) {
    await button(page, 'Record', item).click()
    await expect(button(page, 'Stop', item)).toBeVisible()
  }
  for (let second = 0; second < 180; second++) await page.clock.runFor(1000)
  await page.clock.runFor(10)
  for (let item = 0; item < limits.length; item++) {
    await expect(
      form(page, item).getByText(v('en').limitReached).first(),
    ).toBeVisible()
  }
  const log = await regionLog(page)
  const written = (item: number) =>
    log
      .filter((entry) => entry.item === item && entry.text !== '')
      .map((entry) => entry.text)
  const limitNote = 'Time limit reached. Your recording is kept.'
  expect(written(0)).toEqual([
    'Recording started. You can record up to 3 minutes.',
    '2 minutes 30 seconds left',
    '2 minutes left',
    '1 minute 30 seconds left',
    '1 minute left',
    '30 seconds left',
    '10 seconds left',
    limitNote,
  ])
  expect(written(1)).toEqual([
    'Recording started. You can record up to 1 minute.',
    '30 seconds left',
    '10 seconds left',
    limitNote,
  ])
  expect(written(2)).toEqual([
    'Recording started. You can record up to 10 seconds.',
    limitNote,
  ])
  expect(written(3)).toEqual([
    'Recording started. You can record up to 5 seconds.',
    limitNote,
  ])
  // every text is written after the region was emptied, so a repeated one is announced again
  for (let item = 0; item < limits.length; item++) {
    const own = log.filter((entry) => entry.item === item)
    own.forEach((entry, index) => {
      if (entry.text !== '') expect(own[index - 1]?.text ?? '').toBe('')
    })
  }
})

test('[web-item-voice-recording/R2-S7] A repeated text is announced again: the region is emptied between two equal texts', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page, { mode: 'pending' })
  await openStudentLesson(page, seeded)
  await observeRegions(page)
  await button(page, 'Record').click()
  await expect(liveOf(page)).toHaveText(v('en').asking)
  await button(page, 'Cancel').click()
  await button(page, 'Record').click()
  await expect.poll(async () => (await regionLog(page)).length).toBe(3)
  expect((await regionLog(page)).map((entry) => entry.text)).toEqual([
    v('en').asking,
    '',
    v('en').asking,
  ])
})

test('[web-item-voice-recording/R2-S8] The time limit stops the recording once and keeps it', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page)
  await page.clock.install()
  await openStudentLesson(page, seeded)
  await pauseClock(page)
  await button(page, 'Record').click()
  await expect(button(page, 'Stop')).toBeFocused()
  await page.clock.runFor(60000)
  await page.clock.runFor(10)
  const item = form(page)
  const note = 'Time limit reached. Your recording is kept.'
  await expect(item.getByText(note).first()).toBeVisible()
  await expect(liveOf(page)).toHaveText(note)
  await expect(item.getByText('Length 1:00', { exact: true })).toBeVisible()
  await expect(button(page, 'Stop')).toHaveCount(0)
  await expect(item.getByText('Your recording', { exact: true })).toBeFocused()
  await expect(button(page, 'Use this recording')).toBeVisible()
  expect((await fakeMic(page)).trackStops).toBeGreaterThanOrEqual(1)
  expect(await activeIsBody(page)).toBe(false)
})

// A test of its own, with no reload under the fake clock: a press of "Stop" at 59.6 seconds.
// The clock stays paused from the load on, so only `runFor` moves the time.
test('[web-item-voice-recording/R2-S8] "Stop" at 59.6 seconds shows the floor of the seconds and no limit note', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page)
  await page.clock.install()
  await openStudentLesson(page, seeded)
  await pauseClock(page)
  await expect(button(page, 'Record')).toBeEnabled()
  await button(page, 'Record').click()
  await expect(button(page, 'Stop')).toBeFocused()
  await expect.poll(async () => (await fakeMic(page)).starts).toBe(1)
  await page.clock.runFor(59600)
  await button(page, 'Stop').click()
  const item = form(page)
  await expect(item.getByText('Length 0:59', { exact: true })).toBeVisible()
  await page.clock.runFor(2000)
  await expect(
    item.getByText('Time limit reached. Your recording is kept.'),
  ).toHaveCount(0)
})

test('[web-item-voice-recording/R2-S9] A microphone that ends mid-recording keeps the take', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page)
  await page.clock.install()
  await openStudentLesson(page, seeded)
  await pauseClock(page)
  await button(page, 'Record').click()
  await expect(button(page, 'Stop')).toBeVisible()
  await page.clock.runFor(20000)
  await endFakeTrack(page)
  await page.clock.runFor(10)
  await expect(
    form(page).getByText('Length 0:20', { exact: true }),
  ).toBeVisible()
  await expect(form(page).getByText(v('en').interrupted).first()).toBeVisible()
})

test('[web-item-voice-recording/R2-S11] Nothing is uploaded or sent while the student records, stops and presses "Send"', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page)
  await openStudentLesson(page, seeded)
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET')
      requests.push(`${request.method()} ${new URL(request.url()).pathname}`)
  })
  const calls = traceCalls(page)
  await button(page, 'Record').click()
  await expect(button(page, 'Stop')).toBeFocused()
  await button(page, 'Stop').click()
  await expect(button(page, 'Use this recording')).toBeVisible()
  await button(page, 'Send').focus()
  await page.keyboard.press('Enter')
  await settle(page)
  expect(
    requests.filter((request) => request.includes('/api/student/')),
  ).toEqual([])
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

test('[web-item-voice-recording/R2-S13] Two Voice recording items on one page are independent', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('First'),
    voiceItem('Second'),
  ])
  await installFakeMic(page)
  await openStudentLesson(page, seeded)
  await button(page, 'Record', 0).click()
  await expect(button(page, 'Stop', 0)).toBeFocused()
  await button(page, 'Stop', 0).click()
  await expect(
    form(page, 0).getByText('Your recording', { exact: true }),
  ).toBeVisible()
  await button(page, 'Record', 1).click()
  await expect(button(page, 'Stop', 1)).toBeVisible()
  // the first keeps its review while the second records
  await expect(
    form(page, 0).getByText('Your recording', { exact: true }),
  ).toBeVisible()
  await expect(button(page, 'Stop', 0)).toHaveCount(0)
  await expect(button(page, 'Record', 0)).toHaveCount(0)
  expect((await fakeMic(page)).starts).toBe(2)
})

// Every state in one language at the width of the run: the page does not scroll sideways, the
// Panel and its buttons lie inside the window, the texts wrap, the buttons are as tall as the
// touch floor, and the focus is never `<body>`.
for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-voice-recording/R2-S14] Every state fits 360 CSS px and the focus is never <body> (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.slow()
    const t = v(lang)
    const seeded = await seedVoice(
      page,
      playwright,
      baseURL,
      [voiceItem('Your room', 60, 'Мой дом.')],
      { lang, width: 360 },
    )
    await installFakeMic(page)
    await nextFakeMic(page, { mode: 'unsupported' })
    await page.clock.install()
    await openStudentLesson(page, seeded, lang)
    const floor = await px(page, '--control-height')
    const fits = async (where: string) => {
      // no frame wait: the clock of the page may be paused
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
        `${where}: sideways scroll`,
      ).toBeLessThanOrEqual(0)
      const panel = form(page).locator('div[lang] > section')
      const box = await rectOf(panel)
      expect(box.x, `${where}: panel left`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `${where}: panel right`).toBeLessThanOrEqual(
        360,
      )
      expect(
        await panel.evaluate((el) =>
          Array.from(el.querySelectorAll('*')).every(
            (child) =>
              child.scrollWidth <= child.clientWidth + 1 ||
              child.tagName === 'svg',
          ),
        ),
        `${where}: nothing clipped`,
      ).toBe(true)
      for (const each of await panel.getByRole('button').all()) {
        const b = await rectOf(each)
        expect(b.x, `${where}: button left`).toBeGreaterThanOrEqual(0)
        expect(b.x + b.width, `${where}: button right`).toBeLessThanOrEqual(360)
        expect(b.height, `${where}: touch height`).toBeGreaterThanOrEqual(
          floor - 0.5,
        )
      }
    }
    await fits('not supported')

    await reloadWith(page, { mode: 'ok' })
    await fits('ready')
    await expect(await activeIsBody(page)).toBe(true)

    await reloadWith(page, { mode: 'pending' })
    await button(page, t.record).click()
    await expect(button(page, t.cancel)).toBeFocused()
    await fits('asking')

    await reloadWith(page, { mode: 'denied' })
    await button(page, t.record).click()
    await expect(form(page).getByRole('alert')).toBeVisible()
    await expect(button(page, copy(lang).ui.tryAgain)).toBeFocused()
    await fits('denied')

    await reloadWith(page, { mode: 'nodevice' })
    await button(page, t.record).click()
    await expect(form(page).getByRole('alert')).toBeVisible()
    await expect(button(page, copy(lang).ui.tryAgain)).toBeFocused()
    await fits('no microphone')

    await reloadWith(page, { mode: 'ok' })
    await pauseClock(page)
    await button(page, t.record).click()
    await expect(button(page, t.stop)).toBeFocused()
    await page.clock.runFor(12000)
    await fits('recording')

    await page.clock.runFor(48000)
    await page.clock.runFor(10)
    await expect(form(page).getByText(t.limitReached).first()).toBeVisible()
    await expect(
      form(page).getByText(t.review.label, { exact: true }),
    ).toBeFocused()
    await fits('stopped by the limit')
    expect(await activeIsBody(page)).toBe(false)
  })
}

test('[web-item-voice-recording/R2-S14] The flow Record, Stop is operable by keyboard alone with the focus ring shown', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.slow()
  const seeded = await seedVoice(page, playwright, baseURL, [
    voiceItem('Your room'),
  ])
  await installFakeMic(page)
  await openStudentLesson(page, seeded)
  const tab = tabKey(browserName)
  const record = button(page, 'Record')
  for (
    let step = 0;
    step < 40 &&
    !(await record.evaluate((el) => el === document.activeElement));
    step++
  ) {
    await page.keyboard.press(tab)
  }
  await expect(record).toBeFocused()
  // the focus ring: an outline in the focus colour at the strong border width
  expect(await style(record, 'outline-style')).not.toBe('none')
  expect(await style(record, 'outline-color')).toBe(
    await resolved(page, 'outline-color', 'var(--color-focus-ring)'),
  )
  await page.keyboard.press('Enter')
  await expect(button(page, 'Stop')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(
    form(page).getByText('Your recording', { exact: true }),
  ).toBeFocused()
  // the player and "Use this recording" are reachable from there by Tab
  await playerSettled(page)
  for (
    let step = 0;
    step < 10 && (await activeText(page)) !== 'Use this recording';
    step++
  ) {
    await page.keyboard.press(tab)
    expect(await activeIsBody(page)).toBe(false)
  }
  await expect(button(page, 'Use this recording')).toBeFocused()
})

// The review, the upload and the errors (web-item-voice-recording R3), against the real backend
// with the init-script fake; a held or failed upload is a routed `POST /api/student/media`.

const MEDIA = '**/api/student/media'

type Hold = {
  posts: () => number
  bodies: () => string[]
  // Answers the held request(s) the way the test says.
  settle: (reply: (route: Route) => Promise<void>) => Promise<void>
}

// Holds every `POST /api/student/media` until `settle` says how it ends.
async function holdMedia(page: Page): Promise<Hold> {
  const waiting: Route[] = []
  const bodies: string[] = []
  await page.route(MEDIA, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    bodies.push(route.request().postDataBuffer()?.toString('latin1') ?? '')
    waiting.push(route)
  })
  return {
    posts: () => bodies.length,
    bodies: () => bodies,
    settle: async (reply) => {
      await expect.poll(() => waiting.length).toBeGreaterThan(0)
      await reply(waiting.shift()!)
    },
  }
}

const problemReply =
  (status: number, code: string, extra: Record<string, unknown> = {}) =>
  (route: Route) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status, code, ...extra }),
    })

async function seedOne(
  page: Page,
  playwright: Parameters<typeof seedVoice>[1],
  baseURL: string | undefined,
  options: { lang?: Lang; width?: number } = {},
) {
  const seeded = await seedVoice(
    page,
    playwright,
    baseURL,
    [voiceItem('Your room')],
    options,
  )
  await installFakeMic(page)
  await openStudentLesson(page, seeded, options.lang)
  return seeded
}

async function toReviewIn(page: Page, lang: Lang = 'en') {
  const t = v(lang)
  await button(page, t.record).click()
  await expect(button(page, t.stop)).toBeFocused()
  await button(page, t.stop).click()
  await expect(button(page, t.use)).toBeVisible()
}

test('[web-item-voice-recording/R3-S2] "Use this recording" sends one multipart request with the file and shows the held upload with a focused "Cancel"', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seedOne(page, playwright, baseURL)
  const hold = await holdMedia(page)
  await toReviewIn(page)

  await button(page, 'Use this recording').click()

  await expect.poll(() => hold.posts()).toBe(1)
  expect(hold.bodies()[0]).toContain('name="file"')
  expect(hold.bodies()[0]).toMatch(/filename="recording\.(webm|mp4)"/)
  await expect(button(page, 'Cancel')).toBeFocused()
  const uploading = button(page, 'Uploading…')
  await expect(uploading).toBeDisabled()
  await expect(uploading).toHaveAttribute('aria-busy', 'true')
  await expect(button(page, 'Record again')).toBeDisabled()
  await expect(
    form(page).getByRole('progressbar', { name: v('en').uploading }),
  ).toBeVisible()
  await expect(liveOf(page)).toHaveText(v('en').uploading)
  await expect(form(page).locator('audio')).toBeVisible()
  expect(hold.posts()).toBe(1)
})

test('[web-item-voice-recording/R3-S3] "Cancel" aborts the held upload and returns to the review with no error, and "Use this recording" sends a new request', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seedOne(page, playwright, baseURL)
  const hold = await holdMedia(page)
  await toReviewIn(page)
  await button(page, 'Use this recording').click()
  await expect.poll(() => hold.posts()).toBe(1)

  await button(page, 'Cancel').click()

  const use = button(page, 'Use this recording')
  await expect(use).toBeFocused()
  await expect(use).toBeEnabled()
  await expect(form(page).getByRole('alert')).toHaveCount(0)
  await expect(form(page).locator('audio')).toBeVisible()
  await use.click()
  await expect.poll(() => hold.posts()).toBe(2)
  expect(hold.bodies()[1]).toContain('name="file"')
})

for (const [name, status, code, extra, text] of [
  [
    '413',
    413,
    'FILE_TOO_LARGE',
    { limitBytes: 10485760 },
    'The recording is larger than 10\u00a0MB. Record again and keep it shorter.',
  ],
  [
    '409',
    409,
    'MEDIA_QUOTA_EXCEEDED',
    {},
    'There is no space left for your answer files. Tell your teacher.',
  ],
  [
    '415',
    415,
    'UNSUPPORTED_MEDIA_TYPE',
    {},
    "This browser's recording format is not accepted. Record again, or open the lesson in another browser.",
  ],
] as const) {
  test(`[web-item-voice-recording/R3-S5] A ${name} answer shows its message under the buttons and focuses "Use this recording"`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(phone, 'the three errors run on desktop-chromium')
    await seedOne(page, playwright, baseURL)
    const hold = await holdMedia(page)
    await toReviewIn(page)
    const again = button(page, 'Record again')
    const before = await rectOf(again)
    await button(page, 'Use this recording').click()
    await hold.settle(problemReply(status, code, extra))

    const alert = form(page).getByRole('alert')
    await expect(alert).toHaveText(text)
    await expect(alert.locator('svg')).toHaveCount(1)
    await expect(button(page, 'Use this recording')).toBeFocused()
    await expect(form(page).locator('audio')).toBeVisible()
    expect(await rectOf(again)).toEqual(before)
    // the message sits under the buttons
    expect((await rectOf(alert)).y).toBeGreaterThan(before.y + before.height)
  })
}

test('[web-item-voice-recording/R3-S4] A finished upload attaches the recording, "Send" sends its media id and the page keeps the attached state', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seedOne(page, playwright, baseURL)
  const puts: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/answer'))
      puts.push(request.postData() ?? '')
  })
  const posts: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/student/media'))
      posts.push(request.url())
  })
  await toReviewIn(page)

  await button(page, 'Use this recording').click()

  const note = form(page).getByText(v('en').attached, { exact: true })
  await expect(note.first()).toBeVisible()
  await expect(
    form(page).getByText(v('en').review.label, { exact: true }),
  ).toBeFocused()
  await expect(liveOf(page)).toHaveText(v('en').attached)
  await expect(form(page).locator('audio')).toHaveCount(0)
  await expect(button(page, 'Use this recording')).toHaveCount(0)
  await expect(button(page, 'Record again')).toBeVisible()

  await button(page, 'Send').click()
  await expect(
    page.getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()
  expect(puts).toHaveLength(1)
  expect(JSON.parse(puts[0])).toEqual({
    mediaId: expect.stringMatching(/^[0-9a-f-]{36}$/),
  })
  // the same state after the 200, and no second upload
  await expect(
    form(page).getByText(v('en').attached, { exact: true }).first(),
  ).toBeVisible()
  // the page has one player only: the frame's "Sent recording", none in the View
  await expect(form(page).locator('audio')).toHaveCount(1)
  await expect(
    form(page)
      .getByRole('group', { name: v('en').result.sent })
      .locator('audio'),
  ).toHaveCount(1)
  expect(posts).toHaveLength(1)
  // no instruction of the View is left, and nothing is marked
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(
    form(page).getByText(
      v('en').answerErrors.NOT_ATTACHED.replace('{{use}}', v('en').use),
    ),
  ).toHaveCount(0)
})

test('[web-item-voice-recording/R3-S6] "Send" with no take, and with a take that is not attached, marks the recorder and moves the focus to it', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'the focus is asserted on desktop-chromium')
  await seedOne(page, playwright, baseURL)
  const calls = traceCalls(page)

  await holdMedia(page)
  await button(page, 'Send').click()
  const record = button(page, 'Record')
  await expect(
    form(page).getByText(
      v('en').answerErrors.REQUIRED.replace('{{use}}', v('en').use),
    ),
  ).toBeVisible()
  await expect(record).toHaveAttribute('aria-invalid', 'true')
  await expect(record).toBeFocused()

  await toReviewIn(page)
  await button(page, 'Send').click()
  const use = button(page, 'Use this recording')
  await expect(
    form(page).getByText(
      v('en').answerErrors.NOT_ATTACHED.replace('{{use}}', v('en').use),
    ),
  ).toBeVisible()
  await expect(use).toHaveAttribute('aria-invalid', 'true')
  await expect(use).toBeFocused()

  // while the upload runs the mark sits on the upload's "Cancel" (the busy button cannot take
  // the focus), with the same message
  await use.click()
  const cancel = button(page, 'Cancel')
  await expect(cancel).toBeVisible()
  await button(page, 'Send').click()
  await expect(cancel).toHaveAttribute('aria-invalid', 'true')
  await expect(cancel).toBeFocused()
  await expect(
    form(page).getByText(
      v('en').answerErrors.NOT_ATTACHED.replace('{{use}}', v('en').use),
    ),
  ).toBeVisible()
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

test('[web-item-voice-recording/R3-S7] "Record again" opens the confirmation with the focus on "Keep recording"; Keep and Escape return the focus, Discard goes to "Record"', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'the focus is asserted on desktop-chromium')
  await seedOne(page, playwright, baseURL)
  await toReviewIn(page)
  const again = button(page, 'Record again')
  const dialog = page.getByRole('dialog', { name: v('en').dialog.title })

  await again.click()
  await expect(dialog).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: v('en').dialog.keep }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    dialog.getByRole('button', { name: v('en').dialog.confirm }),
  ).toBeFocused()
  await dialog.getByRole('button', { name: v('en').dialog.keep }).click()
  await expect(dialog).toHaveCount(0)
  await expect(again).toBeFocused()

  await again.click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(again).toBeFocused()
  await expect(form(page).locator('audio')).toBeVisible()

  await again.click()
  await dialog.getByRole('button', { name: v('en').dialog.confirm }).click()
  await expect(button(page, 'Record')).toBeFocused()
  await expect(form(page).locator('audio')).toHaveCount(0)
  // nothing was started by the discard
  expect((await fakeMic(page)).starts).toBe(1)
})

test('[web-item-voice-recording/R2-S11] "Record again" with its confirmation and a second take make no request, and the one request comes with "Use this recording"', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seedOne(page, playwright, baseURL)
  const hold = await holdMedia(page)
  await toReviewIn(page)
  await button(page, 'Record again').click()
  await page
    .getByRole('dialog', { name: v('en').dialog.title })
    .getByRole('button', { name: v('en').dialog.confirm })
    .click()
  await expect(button(page, 'Record')).toBeFocused()
  await toReviewIn(page)
  expect(hold.posts()).toBe(0)

  await button(page, 'Use this recording').click()

  await expect.poll(() => hold.posts()).toBe(1)
})

test('[web-item-voice-recording/R3-S9] A rejected media id shows the frame banner and "Record again", a new take and "Use this recording" recover', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seedOne(page, playwright, baseURL)
  let accept = false
  const ids: string[] = []
  await page.route(
    '**/api/student/courses/*/lessons/*/items/*/answer',
    async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback()
      ids.push(JSON.parse(route.request().postData() ?? '{}').mediaId)
      if (accept) return route.fallback()
      return route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: [{ field: 'mediaId', code: 'INVALID_FORMAT' }],
        }),
      })
    },
  )
  await toReviewIn(page)
  await button(page, 'Use this recording').click()
  await expect(
    form(page).getByText(v('en').attached, { exact: true }).first(),
  ).toBeVisible()

  await button(page, 'Send').click()

  await expect(
    form(page).getByText(en.studentLesson.sendFailed).first(),
  ).toBeVisible()
  await expect(
    form(page).getByText(v('en').attached, { exact: true }).first(),
  ).toBeVisible()
  await button(page, 'Send').click()
  await expect.poll(() => ids.length).toBe(2)

  accept = true
  await button(page, 'Record again').click()
  await page
    .getByRole('dialog', { name: v('en').dialog.title })
    .getByRole('button', { name: v('en').dialog.confirm })
    .click()
  await toReviewIn(page)
  await button(page, 'Use this recording').click()
  await expect(
    form(page).getByText(v('en').attached, { exact: true }).first(),
  ).toBeVisible()
  await button(page, 'Send').click()
  await expect(
    page.getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()
  expect(ids).toHaveLength(3)
  expect(ids[2]).not.toBe(ids[0])
})

// The review, the upload, every error, the attached state and the open confirmation at the width
// of the run in each language: no sideways scroll, nothing clipped, the player the width of the
// Panel, the buttons inside the window at the touch height, the dialog inside the window.
for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-voice-recording/R3-S10] The review, the upload, the errors, the attached state and the confirmation fit 360 CSS px (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.slow()
    const t = v(lang)
    await seedOne(page, playwright, baseURL, { lang, width: 360 })
    const hold = await holdMedia(page)
    const floor = await px(page, '--control-height')
    const fits = async (where: string) => {
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
        `${where}: sideways scroll`,
      ).toBeLessThanOrEqual(0)
      const panel = form(page).locator('div[lang] > section')
      const box = await rectOf(panel)
      expect(box.x, `${where}: panel left`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `${where}: panel right`).toBeLessThanOrEqual(
        360,
      )
      expect(
        await panel.evaluate((el) =>
          Array.from(el.querySelectorAll('*')).every(
            (child) =>
              child.scrollWidth <= child.clientWidth + 1 ||
              child.tagName === 'svg' ||
              child.tagName === 'AUDIO',
          ),
        ),
        `${where}: nothing clipped`,
      ).toBe(true)
      for (const each of await panel.getByRole('button').all()) {
        const b = await rectOf(each)
        expect(b.x, `${where}: button left`).toBeGreaterThanOrEqual(0)
        expect(b.x + b.width, `${where}: button right`).toBeLessThanOrEqual(360)
        expect(b.height, `${where}: touch height`).toBeGreaterThanOrEqual(
          floor - 0.5,
        )
      }
    }
    await toReviewIn(page, lang)
    const audio = form(page).locator('audio')
    await expect(audio).toBeVisible()
    const panelBox = await rectOf(form(page).locator('div[lang] > section'))
    const audioBox = await rectOf(audio)
    expect(audioBox.width).toBeGreaterThan(panelBox.width * 0.7)
    expect(audioBox.x + audioBox.width).toBeLessThanOrEqual(
      panelBox.x + panelBox.width + 0.5,
    )
    await fits('review')

    const errors: [number, string, Record<string, unknown>][] = [
      [413, 'FILE_TOO_LARGE', { limitBytes: 10485760 }],
      [409, 'MEDIA_QUOTA_EXCEEDED', {}],
      [415, 'UNSUPPORTED_MEDIA_TYPE', {}],
      [404, 'NOT_FOUND', {}],
      [500, 'INTERNAL_ERROR', {}],
    ]
    for (const [status, code, extra] of errors) {
      await button(page, t.use).click()
      await expect(button(page, t.cancel)).toBeFocused()
      await fits(`uploading before ${status}`)
      await hold.settle(problemReply(status, code, extra))
      await expect(form(page).getByRole('alert')).toBeVisible()
      await expect(button(page, t.use)).toBeFocused()
      await fits(`error ${status}`)
    }
    // a network failure
    await button(page, t.use).click()
    await hold.settle((route) => route.abort('failed'))
    await expect(form(page).getByRole('alert')).toBeVisible()
    await fits('error network')

    // the confirmation
    await button(page, t.again).click()
    const dialog = page.getByRole('dialog', { name: t.dialog.title })
    await expect(dialog).toBeVisible()
    const dialogBox = await rectOf(dialog)
    expect(dialogBox.x).toBeGreaterThanOrEqual(0)
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(360)
    const keep = await rectOf(
      dialog.getByRole('button', { name: t.dialog.keep }),
    )
    const confirm = await rectOf(
      dialog.getByRole('button', { name: t.dialog.confirm }),
    )
    // the buttons stack
    expect(confirm.y).toBeGreaterThan(keep.y + keep.height - 1)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)
    await dialog.getByRole('button', { name: t.dialog.keep }).click()
    await expect(button(page, t.again)).toBeFocused()

    // the attached state
    await page.unroute(MEDIA)
    await button(page, t.use).click()
    await expect(
      form(page).getByText(t.attached, { exact: true }).first(),
    ).toBeVisible()
    await expect(
      form(page).getByText(t.review.label, { exact: true }),
    ).toBeFocused()
    await fits('attached')
  })
}

test('[web-item-voice-recording/R3-S10] The review is operable by keyboard alone: Tab reaches the player, "Use this recording" and "Record again"', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await seedOne(page, playwright, baseURL)
  await toReviewIn(page)
  const tab = tabKey(browserName)
  await playerSettled(page)
  await form(page).getByText('Your recording', { exact: true }).focus()
  const seen: string[] = []
  let playerReached = false
  for (let step = 0; step < 8 && !seen.includes('Record again'); step++) {
    await page.keyboard.press(tab)
    seen.push(await activeText(page))
    playerReached ||= await activeIsPlayer(page)
    expect(await activeIsBody(page)).toBe(false)
  }
  expect(playerReached).toBe(true)
  expect(seen).toContain('Use this recording')
  expect(seen).toContain('Record again')
  await expect(button(page, 'Record again')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('dialog', { name: v('en').dialog.title }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: v('en').dialog.keep }),
  ).toBeFocused()
})

// The stored recording (web-item-voice-recording R4-S5), on the lesson page and on the
// teacher's results page, at 360 CSS px in both languages, against the real backend with the
// init-script fake (its file is a valid WebM or MP4 header, not playable audio).
for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-voice-recording/R4-S5] The stored recording fits 360 CSS px and its player is reachable by Tab (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    test.slow()
    const t = v(lang)
    const seeded = await seedOne(page, playwright, baseURL, {
      lang,
      width: 360,
    })
    await toReviewIn(page, lang)
    await button(page, t.use).click()
    await expect(form(page).getByText(t.attached).first()).toBeVisible()
    await button(page, copy(lang).studentLesson.send).click()
    await expect(
      form(page).getByText(copy(lang).studentLesson.result.unchecked).first(),
    ).toBeVisible()
    await page.reload()
    await expect(button(page, t.record)).toBeVisible()
    await settle(page)

    // the lesson page: the group's label, then the player, full width of the column
    const checkFit = async (where: string, root: Locator) => {
      const group = root.getByRole('group', { name: t.result.sent })
      await expect(group).toBeVisible()
      const label = group.getByText(t.result.sent, { exact: true })
      const audio = group.locator('audio')
      await expect(audio).toBeVisible()
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
        `${where}: sideways scroll`,
      ).toBeLessThanOrEqual(0)
      const g = await rectOf(group)
      const a = await rectOf(audio)
      const l = await rectOf(label)
      expect(g.x, `${where}: group left`).toBeGreaterThanOrEqual(0)
      expect(g.x + g.width, `${where}: group right`).toBeLessThanOrEqual(360)
      expect(l.x + l.width, `${where}: label right`).toBeLessThanOrEqual(360)
      expect(a.width, `${where}: player is full width`).toBeGreaterThan(
        g.width - 1,
      )
      expect(a.x + a.width, `${where}: player right`).toBeLessThanOrEqual(
        g.x + g.width + 0.5,
      )
      // under the label
      expect(a.y, `${where}: player under the label`).toBeGreaterThan(
        l.y + l.height - 1,
      )
    }
    await checkFit('lesson', form(page))

    // Tab reaches the native player (the frame's "Send" comes before it)
    const tab = tabKey(browserName)
    await button(page, copy(lang).studentLesson.send).focus()
    let reached = false
    for (let step = 0; step < 4 && !reached; step++) {
      await page.keyboard.press(tab)
      expect(await activeIsBody(page)).toBe(false)
      reached = await page.evaluate(
        () => document.activeElement?.tagName === 'AUDIO',
      )
    }
    expect(reached, 'Tab reaches the player').toBe(true)
    await expect(form(page).locator('audio')).toHaveAttribute('controls', '')

    // wide screens cap the player at the content width (40rem)
    await page.setViewportSize({ width: 1280, height: 800 })
    await settle(page)
    const wide = await rectOf(form(page).locator('audio'))
    const cap = await px(page, '--content-width')
    expect(wide.width).toBeLessThanOrEqual(cap + 0.5)
    expect(wide.width).toBeGreaterThan(200)
    await page.setViewportSize({ width: 360, height: 800 })

    // the teacher's results page
    await openTeacherResults(page, seeded, lang)
    await checkFit('results', page.locator('main'))
    await expect(
      page.getByRole('heading', { level: 2, name: 'Your room' }),
    ).toBeVisible()
  })
}
