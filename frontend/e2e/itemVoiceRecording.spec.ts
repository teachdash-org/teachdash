import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'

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
