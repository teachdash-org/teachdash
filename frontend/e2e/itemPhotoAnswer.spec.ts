import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import {
  button,
  form,
  lowerMaxPhotos,
  openStudentLesson,
  openTeacherResults,
  photoItem,
  seedPhoto,
} from './photoAnswerSetup'
import { pngFile } from './pictureFiles'

// The Photo answer item type (web-item-photo-answer) against the real backend, the editor part:
// the pick that creates the item at once, the first edits, the real `TOO_LONG` of the task, the
// computed width of the select and the preview, and the 360 px and Russian fit. A run is 1280 CSS px wide on desktop-chromium and 360 on the two phone projects;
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
        type: 'photo-answer',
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
    name: copy(lang).items.photoAnswer.promptLabel,
    exact: true,
  })
const count = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('combobox', {
    name: copy(lang).items.photoAnswer.maxPhotosLabel,
    exact: true,
  })
const previewOf = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('heading', { name: copy(lang).items.editor.preview.heading })
    .locator('xpath=../..')

// "Add item", then the entry "Photo answer".
async function pickPhotoAnswer(page: Page) {
  await page.getByRole('button', { name: en.items.add }).first().click()
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', {
      name: new RegExp(en.items.types.photoAnswer.full),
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

const FULL = { prompt: 'Photograph your notebook.', maxPhotos: 3 }

// ---- R1-S8: the pick, the first edits, the real backend -----------------------------------

test('[web-item-photo-answer/R1-S8] A new item is created, edited and saved against the real backend, and a task of 20001 characters is refused', async ({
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

  // when the teacher picks "Photo answer"
  const [created] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/items'),
    ),
    pickPhotoAnswer(page),
  ])

  // then the item was created at once with the starting task and the number 1, no title
  expect(created.status()).toBe(201)
  await expect(page).toHaveURL(/\?item=[\w-]+$/)
  expect(sent.filter((each) => each.method === 'POST')).toEqual([
    {
      method: 'POST',
      body: {
        type: 'photo-answer',
        payload: {
          prompt: en.items.placeholder['photo-answer'],
          maxPhotos: 1,
        },
      },
    },
  ])
  await expect(task(page)).toHaveValue(en.items.placeholder['photo-answer'])
  await expect(count(page)).toHaveValue('1')

  // when the task is edited, 3 chosen and "Save" pressed once
  await task(page).fill('Photograph your notebook.')
  await count(page).selectOption('3')
  const [saved] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'PATCH'),
    saveButton(page).click(),
  ])

  // then one PATCH carries the two values, the number as a JSON number
  expect(saved.status()).toBe(200)
  await settle(page)
  const patches = sent.filter((each) => each.method === 'PATCH')
  expect(patches).toHaveLength(1)
  expect(patches[0].body).toEqual({
    version: 1,
    title: null,
    payload: { prompt: 'Photograph your notebook.', maxPhotos: 3 },
  })

  // and after a reload the fields hold the saved values
  await page.reload()
  await expect(task(page)).toHaveValue('Photograph your notebook.')
  await expect(count(page)).toHaveValue('3')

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
  const message = en.items.photoAnswer.errors.prompt.TOO_LONG.replace(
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

test('[web-item-photo-answer/R1-S3] The select is --answer-width wide, the fields stand in one column --space-block apart, the hint is small and muted', async ({
  page,
  playwright,
  baseURL,
}) => {
  const lesson = await setup(page, playwright, baseURL)
  await lesson.openItem(FULL)

  // the select is --answer-width wide (at most the column), the text area fills the column
  const answer = await px(page, '--answer-width')
  const column = await rectOf(task(page))
  const select = await rectOf(count(page))
  expect(Math.abs(select.width - Math.min(answer, column.width))).toBeLessThan(
    1,
  )
  expect(select.width).toBeLessThan(column.width)
  expect(Math.abs(select.x - column.x)).toBeLessThan(1)
  // the arrow stands inside the select, not at the end of the column
  const arrow = await rectOf(
    count(page).locator('xpath=following-sibling::*[@data-select-arrow]'),
  )
  expect(arrow.x).toBeGreaterThan(select.x)
  expect(arrow.x + arrow.width).toBeLessThan(select.x + select.width)
  // in order, one column, six rows
  expect(column.y).toBeLessThan(select.y)
  expect(await task(page).getAttribute('rows')).toBe('6')

  // the gap from the bottom of the text area to the label of the select is --space-block
  const gap = await px(page, '--space-block')
  const label = pane(page).getByText(en.items.photoAnswer.maxPhotosLabel, {
    exact: true,
  })
  const labelBox = await rectOf(label)
  expect(Math.abs(labelBox.y - (column.y + column.height) - gap)).toBeLessThan(
    1.5,
  )

  // the hint describes the select, in --text-small and the muted colour
  const hint = pane(page).getByText(
    en.items.photoAnswer.maxPhotosHint
      .replace('{{min, number}}', '1')
      .replace('{{max, number}}', '5'),
    { exact: true },
  )
  const describedBy = await count(page).getAttribute('aria-describedby')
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
  test(`[web-item-photo-answer/R1-S3] At 360 px the editor fits with no horizontal scroll, with the longest messages, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const lesson = await setup(page, playwright, baseURL, lang, 360)
    await lesson.openItem(FULL)
    const column = await rectOf(task(page, lang))
    expect(column.x + column.width).toBeLessThanOrEqual(360)
    const box = await rectOf(count(page, lang))
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(360)
    await noSideScroll(page)

    // the message of a blank task fits
    const fits = async (control: Locator) => {
      const messageBox = await control.evaluate((el) => {
        const ids = (el.getAttribute('aria-describedby') ?? '').split(' ')
        const node = ids
          .map((id) => document.getElementById(id))
          .find((each) => each?.querySelector('svg'))!
        const r = node.getBoundingClientRect()
        return { right: r.right, clipped: node.scrollWidth - node.clientWidth }
      })
      expect(messageBox.right).toBeLessThanOrEqual(360)
      expect(messageBox.clipped).toBeLessThanOrEqual(0)
    }
    await task(page, lang).fill('')
    await saveButton(page, lang).click()
    await expect(task(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await expect(task(page, lang)).toBeFocused()
    await fits(task(page, lang))
    await noSideScroll(page)

    // the long 400 message of the real backend
    await task(page, lang).fill('a'.repeat(20_001))
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'PATCH'),
      saveButton(page, lang).click(),
    ])
    await expect(task(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await fits(task(page, lang))
    await noSideScroll(page)
  })
}

// ---- R1-S7: the colour and size values of the preview -------------------------------------

test('[web-item-photo-answer/R1-S7] The preview box shows the task and a disabled "Take or choose a photo" with the disabled opacity, in its own width, and nothing else', async ({
  page,
  playwright,
  baseURL,
}) => {
  const lesson = await setup(page, playwright, baseURL)
  await lesson.openItem(FULL)
  const box = previewOf(page).locator('[data-surface="sunken"]')
  await expect(box).toContainText('Photograph your notebook.')

  // the task reads in --text-reading
  const text = box.getByText('Photograph your notebook.', { exact: true })
  expect(await style(text, 'font-size')).toBe(
    await resolved(page, 'font-size', 'var(--text-reading)'),
  )

  // one button, natively disabled, the disabled opacity, its own width, --space-group under the task
  const pick = box.getByRole('button', {
    name: en.items.photoAnswer.view.previewButton,
    exact: true,
  })
  await expect(box.getByRole('button')).toHaveCount(1)
  await expect(pick).toBeDisabled()
  expect(await style(pick, 'opacity')).toBe(
    await resolved(page, 'opacity', 'var(--opacity-disabled)'),
  )
  const button = await rectOf(pick)
  // its own width: narrower than the task's line, which fills the column
  const taskBox = await rectOf(text)
  expect(button.width).toBeLessThan(taskBox.width - 8)
  const gap = await px(page, '--space-group')
  expect(Math.abs(button.y - (taskBox.y + taskBox.height) - gap)).toBeLessThan(
    1.5,
  )
  // nothing else: no counter, no tile, no file input
  await expect(box.locator('img, input[type="file"]')).toHaveCount(0)
  await expect(box.getByText(/Photos:/)).toHaveCount(0)

  // a click on the disabled button changes nothing
  await pick.click({ force: true })
  await expect(pick).toBeDisabled()
  await noSideScroll(page)
})

// ---- The student's photo list (R2) ----

const pickers = (page: Page, index = 0) =>
  form(page, index).locator('input[type="file"]')
const takeInput = (page: Page, index = 0) => pickers(page, index).nth(0)
const chooseInput = (page: Page, index = 0) => pickers(page, index).nth(1)
// the tiles of the View's own list, not the thumbnails of the sent photos under the result line
const tilesOf = (page: Page, index = 0) =>
  form(page, index).locator('xpath=.//li[not(ancestor::*[@role="group"])]')
const counterOf = (page: Page, index = 0) =>
  form(page, index).getByText(/^(Photos: |Фотографий: )/)
const png = (name: string) => pngFile(name)
const activeName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    return el === document.body
      ? '<body>'
      : (el.getAttribute('aria-label') ?? el.textContent ?? '')
  })

// The requests of the student upload, in order: 'hold' stays open until released, 'network'
// fails the connection, '413', '409' and '415' answer with that status, anything else goes to the backend.
async function planUploads(
  page: Page,
  plan: ('hold' | 'network' | '413' | '409' | '415' | 'real')[],
) {
  let count = 0
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/student/media', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const kind = plan[count++] ?? 'hold'
    if (kind === 'real') return route.fallback()
    if (kind === 'network') return route.abort('failed')
    if (kind === '409' || kind === '415') {
      const status = Number(kind)
      return route.fulfill({
        status,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status,
          code:
            status === 409 ? 'MEDIA_QUOTA_EXCEEDED' : 'UNSUPPORTED_MEDIA_TYPE',
        }),
      })
    }
    if (kind === '413') {
      return route.fulfill({
        status: 413,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: 413,
          code: 'FILE_TOO_LARGE',
          limitBytes: 10485760,
        }),
      })
    }
    await gate
    return route.abort('failed').catch(() => undefined)
  })
  return { release, requests: () => count }
}

test('[web-item-photo-answer/R2-S2] Choosing files adds tiles in the picked order, uploads them to the real backend and resets the input', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)

  await chooseInput(page).setInputFiles([png('a.png'), png('b.png')])
  await expect(tilesOf(page)).toHaveCount(2)
  await expect(counterOf(page)).toHaveText('Photos: 2 of 3')
  await expect(tilesOf(page).nth(0)).toContainText('Photo 1')
  await expect(tilesOf(page).nth(1)).toContainText('Photo 2')
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  await takeInput(page).setInputFiles([png('c.png')])
  await expect(tilesOf(page)).toHaveCount(3)
  await expect(counterOf(page)).toHaveText('Photos: 3 of 3')
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(3)
  expect(
    await chooseInput(page).evaluate((el: HTMLInputElement) => el.value),
  ).toBe('')
  expect(
    await takeInput(page).evaluate((el: HTMLInputElement) => el.value),
  ).toBe('')
  // the pickers never take focus: they are no tab stop
  await expect(takeInput(page)).toBeHidden()
})

test('[web-item-photo-answer/R2-S3] At the limit the pickers are disabled with the reason and files past the limit are not added', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)

  await chooseInput(page).setInputFiles([
    png('a.png'),
    png('b.png'),
    png('c.png'),
    png('d.png'),
    png('e.png'),
  ])

  await expect(tilesOf(page)).toHaveCount(3)
  await expect(
    form(page).getByText('3 photos were added. The other files did not fit.'),
  ).toBeVisible()
  const limit = form(page).getByText(
    'You added the most photos this item allows. Remove one to add another.',
  )
  await expect(limit).toBeVisible()
  for (const name of ['Take a photo', 'Choose from device']) {
    await expect(button(page, name)).toBeDisabled()
    await expect(button(page, name)).toHaveCSS('opacity', /^0\.[0-9]+$/)
  }
  await expect(counterOf(page)).toBeFocused()
  // its focus ring hugs the text, not the whole column
  expect((await rectOf(counterOf(page))).width).toBeLessThan(
    (await rectOf(form(page).getByRole('list').first())).width / 2,
  )
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(3)
  await button(page, 'Remove photo 3 of 3').click()
  await expect(button(page, 'Take a photo')).toBeEnabled()
  await expect(limit).toHaveCount(0)
})

test('[web-item-photo-answer/R2-S4] A text file named .jpg, a GIF and a truncated PNG get the unsupported message and no request is sent', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  const posts = await planUploads(page, [])

  const truncated = png('cut.png')
  truncated.buffer = truncated.buffer.subarray(0, 24)
  await chooseInput(page).setInputFiles([
    { name: 'notes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('hello') },
    {
      name: 'anim.gif',
      mimeType: 'image/gif',
      buffer: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1'),
    },
    truncated,
  ])

  await expect(tilesOf(page)).toHaveCount(3)
  for (let i = 0; i < 3; i += 1) {
    const tile = tilesOf(page).nth(i)
    await expect(
      tile.getByText(
        'This file cannot be read as a photo. Remove it and choose a JPEG, PNG or WebP file.',
      ),
    ).toBeVisible()
    await expect(
      tile.getByRole('button', { name: /^Remove photo/ }),
    ).toBeVisible()
    await expect(tile.getByRole('button', { name: /^Try again/ })).toHaveCount(
      0,
    )
    await expect(tile.locator('img')).toHaveCount(0)
  }
  await expect(counterOf(page)).toHaveText('Photos: 3 of 3')
  expect(posts.requests()).toBe(0)
})

test('[web-item-photo-answer/R2-S14] Two items on a page have their own lists', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only (the scenario names it)')
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('First'),
    photoItem('Second', 2),
  ])
  await openStudentLesson(page, seeded)

  await chooseInput(page, 0).setInputFiles([png('a.png')])
  await expect(counterOf(page, 0)).toHaveText('Photos: 1 of 3')
  await expect(counterOf(page, 1)).toHaveText('Photos: 0 of 2')
  await chooseInput(page, 1).setInputFiles([png('b.png'), png('c.png')])
  await expect(counterOf(page, 1)).toHaveText('Photos: 2 of 2')
  await expect(counterOf(page, 0)).toHaveText('Photos: 1 of 3')
  await button(page, 'Remove photo 1 of 1', 0).click()
  await expect(counterOf(page, 0)).toHaveText('Photos: 0 of 3')
  await expect(counterOf(page, 1)).toHaveText('Photos: 2 of 2')
})

test('[web-item-photo-answer/R2-S11] By keyboard focus goes to a named control after each action, never to <body>', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook', 2),
  ])
  await openStudentLesson(page, seeded)
  const posts = await planUploads(page, ['real', 'network'])

  // a pick that leaves a slot: focus stays on the picker that was used
  await button(page, 'Choose from device').focus()
  await chooseInput(page).setInputFiles([png('a.png')])
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(1)
  expect(await activeName(page)).toBe('Choose from device')
  // the pick that fills the last slot: the counter line
  await chooseInput(page).setInputFiles([png('b.png')])
  await expect(counterOf(page)).toBeFocused()
  // the second upload fails by the network: "Try again" puts focus on "Cancel" of the tile
  await button(page, 'Try again: photo 2').focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => activeName(page)).not.toBe('<body>')
  expect(posts.requests()).toBeGreaterThanOrEqual(2)
  // "Remove photo" by keyboard: the counter, so a second Enter removes nothing
  await button(page, 'Remove photo 1 of 2').focus()
  await page.keyboard.press('Enter')
  await expect(counterOf(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(counterOf(page)).toHaveText('Photos: 1 of 2')
  expect(await activeName(page)).not.toBe('<body>')
  // an upload that ends while focus is on that tile's "Cancel" hands it on, never to <body>: the
  // held retry now fails by the network and focus goes to that tile's "Try again"
  await button(page, 'Cancel: photo 1').focus()
  posts.release()
  await expect(button(page, 'Try again: photo 1')).toBeFocused()
})

for (const lang of ['en', 'ru'] as const) {
  for (const width of [360, 320]) {
    test(`[web-item-photo-answer/R2-S12] At ${width} px every state fits, two tiles per row, the Tab order holds (${lang})`, async ({
      page,
      playwright,
      baseURL,
      browserName,
    }) => {
      test.skip(
        width === 320 && lang === 'ru',
        'the 320 px check runs in en; ru is checked at 360',
      )
      const t = copy(lang).items.photoAnswer
      const seeded = await seedPhoto(
        page,
        playwright,
        baseURL,
        [photoItem('Notebook', 5)],
        { lang, width },
      )
      await openStudentLesson(page, seeded, lang)
      const plan = await planUploads(page, ['hold', 'network', '413'])

      await chooseInput(page).setInputFiles([
        png('a.png'),
        png('b.png'),
        png('c.png'),
        png('d.png'),
      ])
      const tiles = tilesOf(page)
      await expect(tiles).toHaveCount(4)
      await expect(
        tiles.nth(1).getByRole('button', {
          name: new RegExp(`^${t.tile.retryNamed.replace('{{n}}', '2')}$`),
        }),
      ).toBeVisible()
      await expect(
        tiles.nth(2).getByRole('button', {
          name: t.tile.removeNamed
            .replace('{{n}}', '3')
            .replace('{{total}}', '4'),
        }),
      ).toBeVisible()
      await expect(tiles.nth(3).getByRole('progressbar')).toBeVisible()

      // no horizontal scroll, two tiles per row, every control inside its tile
      const layout = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        lefts: [...document.querySelectorAll('form li')].map((li) =>
          Math.round(li.getBoundingClientRect().left),
        ),
        outside: [...document.querySelectorAll('form li button')].filter(
          (b) => {
            const li = b.closest('li')!.getBoundingClientRect()
            const r = b.getBoundingClientRect()
            return r.left < li.left - 1 || r.right > li.right + 1
          },
        ).length,
        heights: [...document.querySelectorAll('form li button')].map(
          (b) => b.getBoundingClientRect().height,
        ),
      }))
      expect(layout.scroll).toBeLessThanOrEqual(layout.client)
      expect(new Set(layout.lefts).size).toBe(2)
      expect(layout.outside).toBe(0)
      // the touch height of every button is at least `--control-height` (44 px on a phone)
      const control = parseFloat(
        await resolved(page, 'height', 'var(--control-height)'),
      )
      expect(layout.heights.length).toBeGreaterThan(0)
      expect(Math.min(...layout.heights)).toBeGreaterThanOrEqual(control - 0.5)

      // Tab order: the pickers, each tile's buttons in order, "Send"
      await button(page, t.view.take).focus()
      const seen: string[] = []
      for (let i = 0; i < 8; i += 1) {
        seen.push(await activeName(page))
        if (i < 7) await page.keyboard.press(tabKey(browserName))
      }
      expect(seen).toEqual([
        t.view.take,
        t.view.choose,
        t.tile.cancelNamed.replace('{{n}}', '1'),
        t.tile.retryNamed.replace('{{n}}', '2'),
        t.tile.removeNamed.replace('{{n}}', '2').replace('{{total}}', '4'),
        t.tile.removeNamed.replace('{{n}}', '3').replace('{{total}}', '4'),
        t.tile.cancelNamed.replace('{{n}}', '4'),
        copy(lang).studentLesson.send,
      ])
      expect(
        await page.evaluate(
          () => getComputedStyle(document.activeElement!).outlineStyle,
        ),
      ).not.toBe('none')

      // the limit reached: the fifth photo fills the list, the pickers are disabled with their
      // reason and the layout still fits, two tiles per row
      await chooseInput(page).setInputFiles([png('e.png')])
      await expect(tilesOf(page)).toHaveCount(5)
      await expect(counterOf(page)).toBeFocused()
      await expect(button(page, t.view.take)).toBeDisabled()
      await expect(button(page, t.view.choose)).toBeDisabled()
      await expect(form(page).getByText(t.view.limitReached)).toBeVisible()
      await settle(page)
      const full = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        lefts: [...document.querySelectorAll('form li')].map((li) =>
          Math.round(li.getBoundingClientRect().left),
        ),
        outside: [...document.querySelectorAll('form li button')].filter(
          (b) => {
            const li = b.closest('li')!.getBoundingClientRect()
            const r = b.getBoundingClientRect()
            return r.left < li.left - 1 || r.right > li.right + 1
          },
        ).length,
        heights: [...document.querySelectorAll('form li button')].map(
          (b) => b.getBoundingClientRect().height,
        ),
      }))
      expect(full.heights.length).toBeGreaterThan(0)
      expect(Math.min(...full.heights)).toBeGreaterThanOrEqual(control - 0.5)
      expect(full.scroll).toBeLessThanOrEqual(full.client)
      expect(new Set(full.lefts).size).toBe(2)
      expect(full.outside).toBe(0)
      plan.release()
    })
  }
}

test('[web-item-photo-answer/R2-S12] In the 40rem reading column the tiles are three per row', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook', 5),
  ])
  await openStudentLesson(page, seeded)
  await planUploads(page, [])
  await chooseInput(page).setInputFiles([
    png('a.png'),
    png('b.png'),
    png('c.png'),
    png('d.png'),
  ])
  await expect(tilesOf(page)).toHaveCount(4)
  const lefts = await page.evaluate(() =>
    [...document.querySelectorAll('form li')].map((li) =>
      Math.round(li.getBoundingClientRect().left),
    ),
  )
  expect(new Set(lefts).size).toBe(3)
})

// ---- Upload, errors, the check and the value (R3) ----

// The frame's result line of the sent answer.
const waiting = (page: Page) =>
  form(page)
    .getByRole('status')
    .filter({ hasText: en.studentLesson.result.unchecked })
const sendOf = (page: Page, lang: Lang = 'en', index = 0) =>
  button(page, copy(lang).studentLesson.send, index)
const answerPut = (page: Page) =>
  page.waitForRequest(
    (request) =>
      request.method() === 'PUT' && request.url().includes('/answer'),
  )
// The ids the backend gave to the uploads of the page, in the order the requests started.
function recordUploads(page: Page) {
  const started: import('@playwright/test').Request[] = []
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      request.url().endsWith('/api/student/media')
    ) {
      started.push(request)
    }
  })
  return async () =>
    Promise.all(
      started.map(async (request) => {
        const response = await request.response()
        return ((await response!.json()) as { id: string }).id
      }),
    )
}
const sentIds = async (request: import('@playwright/test').Request) =>
  (request.postDataJSON() as { mediaIds: string[] }).mediaIds

test('[web-item-photo-answer/R3-S1] A JPEG with an Exif segment is uploaded as the prepared photo: the stored file has no Exif', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  // a decodable JPEG with an APP1 "Exif" segment, made in the page and given its segment here
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 40
    canvas.height = 30
    canvas.getContext('2d')!.fillRect(0, 0, 40, 30)
    const blob = await new Promise<Blob>((done) =>
      canvas.toBlob((one) => done(one!), 'image/jpeg'),
    )
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let text = ''
    for (const byte of bytes) text += String.fromCharCode(byte)
    return btoa(text)
  })
  const jpeg = Buffer.from(base64, 'base64')
  const exif = Buffer.from([
    0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4d, 0x4d,
    0x00, 0x2a, 0x00, 0x00, 0x00, 0x00,
  ])
  const original = Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)])
  expect(original.includes(Buffer.from('Exif'))).toBe(true)
  const uploaded = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/student/media') &&
      response.request().method() === 'POST',
  )

  await chooseInput(page).setInputFiles({
    name: 'phone.jpg',
    mimeType: 'image/jpeg',
    buffer: original,
  })
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(1)

  const id = ((await (await uploaded).json()) as { id: string }).id
  const stored = await page.request.get(`/api/media/${id}`)
  expect(stored.ok()).toBe(true)
  const body = await stored.body()
  expect(body.includes(Buffer.from('Exif'))).toBe(false)
  expect(body.length).toBeLessThan(original.length)
})

test('[web-item-photo-answer/R3-S7] Send sends the mediaIds in the shown order, the View stays true, and a failed PUT is retried with the same ids', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  const ids = recordUploads(page)
  await chooseInput(page).setInputFiles([png('a.png'), png('b.png')])
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  const [first, second] = await ids()

  const put = answerPut(page)
  await sendOf(page).click()
  expect(await sentIds(await put)).toEqual([first, second])
  await expect(waiting(page)).toBeVisible()
  // the View is the same: two uploaded tiles, the counter, enabled pickers
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  await expect(counterOf(page)).toHaveText('Photos: 2 of 3')
  await expect(button(page, en.items.photoAnswer.view.take)).toBeEnabled()

  // a failed PUT shows the frame's banner; the retry sends the same ids, no new upload
  let failNext = true
  await page.route(
    '**/api/student/courses/*/lessons/*/items/*/answer',
    (route) => {
      if (route.request().method() === 'PUT' && failNext) {
        failNext = false
        return route.fulfill({ status: 500, body: '' })
      }
      return route.fallback()
    },
  )
  await sendOf(page).click()
  await expect(form(page).getByText(en.studentLesson.sendFailed)).toBeVisible()
  const again = answerPut(page)
  await sendOf(page).click()
  expect(await sentIds(await again)).toEqual([first, second])
  expect(await ids()).toHaveLength(2)
})

// The frame's "Answer again": the dialog, then the confirmation.
async function answerAgain(page: Page) {
  await page
    .getByRole('button', {
      name: `${en.studentLesson.restart.item.action}: Notebook`,
    })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: en.studentLesson.restart.item.action })
    .click()
  await expect(dialog).toHaveCount(0)
}

async function sentTwo(
  page: Page,
  playwright: Parameters<typeof seedPhoto>[1],
  baseURL: string | undefined,
) {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  const ids = recordUploads(page)
  await chooseInput(page).setInputFiles([png('a.png'), png('b.png')])
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  const stored = await ids()
  await sendOf(page).click()
  await expect(waiting(page)).toBeVisible()
  await page.reload()
  await expect(counterOf(page)).toHaveText('Photos: 2 of 3')
  return { seeded, stored }
}

test('[web-item-photo-answer/R3-S8] A re-send replaces the whole set: the kept photo first, the new one after it', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  const { stored } = await sentTwo(page, playwright, baseURL)
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  const ids = recordUploads(page)

  await button(page, 'Remove photo 1 of 2').click()
  await chooseInput(page).setInputFiles([png('c.png')])
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  const [added] = await ids()
  const put = answerPut(page)
  await sendOf(page).click()
  expect(await sentIds(await put)).toEqual([stored[1], added])

  await page.reload()
  await expect(counterOf(page)).toHaveText('Photos: 2 of 3')
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
})

test('[web-item-photo-answer/R3-S8] "Answer again" returns the View to the empty View with no stored tile', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  await sentTwo(page, playwright, baseURL)
  await answerAgain(page)
  await expect(counterOf(page)).toHaveText('Photos: 0 of 3')
  await expect(tilesOf(page)).toHaveCount(0)
})

test('[web-item-photo-answer/R2-S10] After "Answer again" the remounted View is empty and its value is undefined, so Send is stopped', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  await sentTwo(page, playwright, baseURL)
  // a tile still uploading in the View that goes away: the held request is dropped with it
  await planUploads(page, ['hold'])
  await chooseInput(page).setInputFiles([png('c.png')])
  await expect(tilesOf(page)).toHaveCount(3)
  await answerAgain(page)

  await expect(counterOf(page)).toHaveText('Photos: 0 of 3')
  await expect(tilesOf(page)).toHaveCount(0)
  let sent = 0
  page.on('request', (request) => {
    if (request.method() === 'PUT') sent += 1
  })
  await sendOf(page).click()
  await expect(button(page, en.items.photoAnswer.view.take)).toBeFocused()
  expect(sent).toBe(0)
})

test('[web-item-photo-answer/R3-S3] "Cancel" aborts a busy photo and removes its tile', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  await planUploads(page, ['hold', 'hold'])
  let aborted = 0
  page.on('requestfailed', () => (aborted += 1))
  await chooseInput(page).setInputFiles([png('a.png'), png('b.png')])
  await expect(tilesOf(page)).toHaveCount(2)

  await button(page, 'Cancel: photo 1').click()
  await expect(tilesOf(page)).toHaveCount(1)
  await expect(counterOf(page)).toBeFocused()
  await expect.poll(() => aborted).toBeGreaterThanOrEqual(1)
  await button(page, 'Cancel: photo 1').click()
  await expect(tilesOf(page)).toHaveCount(0)
  await expect(counterOf(page)).toHaveText('Photos: 0 of 3')
  await expect(
    form(page).getByText(en.items.photoAnswer.errors.generic),
  ).toHaveCount(0)
})

const FAILS = [
  { kind: 'network', retry: true },
  { kind: '413', retry: false },
  { kind: '409', retry: false },
  { kind: '415', retry: false },
] as const

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-photo-answer/R3-S4] Each upload error stands at its tile with its fix, the other photos stay (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const t = copy(lang).items.photoAnswer
    const seeded = await seedPhoto(
      page,
      playwright,
      baseURL,
      [photoItem('Notebook', 5)],
      { lang },
    )
    await openStudentLesson(page, seeded, lang)
    await planUploads(page, ['real', 'network', '413', '409', '415'])
    await chooseInput(page).setInputFiles([
      png('a.png'),
      png('b.png'),
      png('c.png'),
      png('d.png'),
      png('e.png'),
    ])
    await expect(tilesOf(page)).toHaveCount(5)
    const retry = (n: number) => t.tile.retryNamed.replace('{{n}}', String(n))
    for (const [index, one] of FAILS.entries()) {
      const tile = tilesOf(page).nth(index + 1)
      await expect(tile.getByRole('alert')).toHaveCount(0)
      await expect(
        tile.getByRole('button', { name: retry(index + 2), exact: true }),
      ).toHaveCount(one.retry ? 1 : 0)
      await expect(
        tile.getByRole('button', {
          name: t.tile.removeNamed
            .replace('{{n}}', String(index + 2))
            .replace('{{total}}', '5'),
          exact: true,
        }),
      ).toBeVisible()
    }
    await expect(
      form(page).getByText(copy(lang).items.photoAnswer.errors.unsupported),
    ).toHaveCount(1)
    await expect(form(page).getByText(t.errors.quota)).toHaveCount(1)
    await expect(
      form(page).getByText(t.tile.uploaded, { exact: true }),
    ).toHaveCount(1)
    await expect(
      form(page).getByText(
        t.errors.tooLarge.replace(
          '{{limit}}',
          lang === 'ru' ? '10 МБ' : '10 MB',
        ),
      ),
    ).toHaveCount(1)
    await expect(
      form(page).getByText(
        t.errors.network.replace('{{retry}}', copy(lang).ui.tryAgain),
      ),
    ).toHaveCount(1)
  })
}

test('[web-item-photo-answer/R3-S5] "Try again" retries one photo: focus on its Cancel, then on its Remove photo', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  const plan = await planUploads(page, ['real', 'network', 'hold', 'real'])
  await chooseInput(page).setInputFiles([
    png('a.png'),
    png('b.png'),
    png('c.png'),
  ])
  await expect(button(page, 'Try again: photo 2')).toBeVisible()
  // photo 3 must have sent its request (the held one) before the retry takes a plan slot
  await expect.poll(() => plan.requests()).toBe(3)
  const before = plan.requests()

  await button(page, 'Try again: photo 2').focus()
  await page.keyboard.press('Enter')
  await expect(button(page, 'Remove photo 2 of 3')).toBeFocused()
  // only photo 2 was uploaded again
  expect(plan.requests()).toBe(before + 1)
  await expect(
    tilesOf(page).nth(1).getByText('Uploaded', { exact: true }),
  ).toBeVisible()
  await expect(tilesOf(page).nth(2).getByRole('progressbar')).toBeVisible()
})

test('[web-item-photo-answer/R3-S6] Send with no photo, a pending photo or a failed photo is stopped, shows its message and focuses the marked control', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  let puts = 0
  page.on('request', (request) => {
    if (request.method() === 'PUT') puts += 1
  })
  const ring = () =>
    page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)

  // (a) nothing chosen
  await sendOf(page).focus()
  await page.keyboard.press('Enter')
  await expect(button(page, 'Take a photo')).toBeFocused()
  await expect(button(page, 'Take a photo')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await expect(
    form(page).getByText(en.items.photoAnswer.answerErrors.REQUIRED),
  ).toBeVisible()
  expect(await ring()).not.toBe('none')

  // (b) one uploading photo
  await planUploads(page, ['hold', 'network'])
  await chooseInput(page).setInputFiles([png('a.png')])
  await expect(
    form(page).getByText(en.items.photoAnswer.answerErrors.REQUIRED),
  ).toHaveCount(0)
  await sendOf(page).focus()
  await page.keyboard.press('Enter')
  await expect(button(page, 'Cancel: photo 1')).toBeFocused()
  await expect(
    form(page).getByText(en.items.photoAnswer.answerErrors.BUSY),
  ).toBeVisible()
  expect(await ring()).not.toBe('none')

  // (d) a retryable failed photo: its "Try again" is marked
  await button(page, 'Cancel: photo 1').click()
  await chooseInput(page).setInputFiles([png('b.png')])
  await expect(button(page, 'Try again: photo 1')).toBeVisible()
  await sendOf(page).focus()
  await page.keyboard.press('Enter')
  await expect(button(page, 'Try again: photo 1')).toBeFocused()
  await expect(
    form(page).getByText(en.items.photoAnswer.answerErrors.FAILED),
  ).toBeVisible()
  // the next action ends the mark
  await button(page, 'Remove photo 1 of 1').click()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(
    form(page).getByText(en.items.photoAnswer.answerErrors.FAILED),
  ).toHaveCount(0)
  expect(puts).toBe(0)
})

test('[web-item-photo-answer/R3-S9] A 400 at mediaIds[i] marks photo i and offers "Remove photo"; the held errors never reject another photo', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  const ids = recordUploads(page)
  await chooseInput(page).setInputFiles([
    png('a.png'),
    png('b.png'),
    png('c.png'),
  ])
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(3)
  const [first, , third] = await ids()
  let reject = true
  await page.route(
    '**/api/student/courses/*/lessons/*/items/*/answer',
    (route) => {
      if (route.request().method() === 'PUT' && reject) {
        reject = false
        return route.fulfill({
          status: 400,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            status: 400,
            code: 'VALIDATION_FAILED',
            errors: [{ field: 'mediaIds[1]', code: 'INVALID_FORMAT' }],
          }),
        })
      }
      return route.fallback()
    },
  )

  await sendOf(page).click()
  const second = tilesOf(page).nth(1)
  await expect(
    second.getByText(en.items.photoAnswer.errors.invalid),
  ).toBeVisible()
  await expect(button(page, 'Remove photo 2 of 3')).toBeFocused()
  await expect(button(page, 'Remove photo 2 of 3')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await expect(
    form(page).getByRole('button', { name: /Try again/ }),
  ).toHaveCount(0)
  await expect(form(page).getByText(en.studentLesson.sendFailed)).toHaveCount(0)

  await button(page, 'Remove photo 2 of 3').click()
  await expect(tilesOf(page)).toHaveCount(2)
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  const put = answerPut(page)
  await sendOf(page).click()
  expect(await sentIds(await put)).toEqual([first, third])
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-photo-answer/R3-S11] The errors and the notes fit 360 px, every control works by keyboard (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    const t = copy(lang).items.photoAnswer
    const seeded = await seedPhoto(
      page,
      playwright,
      baseURL,
      [photoItem('Notebook', 5)],
      { lang, width: 360 },
    )
    await openStudentLesson(page, seeded, lang)
    await planUploads(page, ['hold', 'network', '413', '409', '415'])
    // six files for five slots: the extra-files note
    await chooseInput(page).setInputFiles([
      png('a.png'),
      png('b.png'),
      png('c.png'),
      png('d.png'),
      png('e.png'),
      png('f.png'),
    ])
    await expect(tilesOf(page)).toHaveCount(5)
    await expect(
      form(page).getByText(
        lang === 'ru'
          ? /Остальные файлы не поместились/
          : /The other files did not fit/,
      ),
    ).toBeVisible()
    await expect(
      form(page).getByText(t.tile.uploading.replace('{{n}}', '1')),
    ).toBeVisible()
    await expect(form(page).getByText(t.errors.unsupported)).toBeVisible()
    await settle(page)

    const layout = await page.evaluate(() => {
      const lis = [...document.querySelectorAll('form li')]
      const clipped = [...document.querySelectorAll('form li *')].filter(
        (el) =>
          el.getBoundingClientRect().right >
          document.documentElement.clientWidth + 1,
      ).length
      return {
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        columns: new Set(
          lis.map((li) => Math.round(li.getBoundingClientRect().left)),
        ).size,
        overflowing: lis.filter((li) => li.scrollWidth > li.clientWidth + 1)
          .length,
        clipped,
      }
    })
    expect(layout.scroll).toBeLessThanOrEqual(layout.client)
    expect(layout.columns).toBe(2)
    expect(layout.overflowing).toBe(0)
    expect(layout.clipped).toBe(0)

    // every control of the list is reachable by keyboard with the ring shown
    await button(page, t.view.take).focus()
    const names: string[] = []
    const rings: string[] = []
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press(tabKey(browserName))
      names.push(await activeName(page))
      rings.push(
        await page.evaluate(
          () => getComputedStyle(document.activeElement!).outlineStyle,
        ),
      )
      if (names.at(-1) === copy(lang).studentLesson.send) break
    }
    expect(names).toContain(t.tile.retryNamed.replace('{{n}}', '2'))
    expect(names).toContain(copy(lang).studentLesson.send)
    expect(rings).not.toContain('none')
  })
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-photo-answer/R3-S11] The over-limit note and the stopped Send fit 360 px, with the first "Remove photo" marked by keyboard (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const t = copy(lang).items.photoAnswer
    const seeded = await seedPhoto(
      page,
      playwright,
      baseURL,
      [photoItem('Notebook', 3)],
      { lang, width: 360 },
    )
    await openStudentLesson(page, seeded, lang)
    await chooseInput(page).setInputFiles([
      png('a.png'),
      png('b.png'),
      png('c.png'),
    ])
    await expect(
      form(page).getByText(t.tile.uploaded, { exact: true }),
    ).toHaveCount(3)
    await sendOf(page, lang).click()
    await expect(
      form(page)
        .getByRole('status')
        .filter({ hasText: copy(lang).studentLesson.result.unchecked }),
    ).toBeVisible()

    // the teacher lowers the limit to 2, the student reloads
    await lowerMaxPhotos(playwright, baseURL, seeded, 2)
    await page.reload()
    await expect(tilesOf(page)).toHaveCount(3)
    const note = form(page).getByText(
      lang === 'ru' ? /Учитель уменьшил количество/ : /The teacher lowered/,
    )
    await expect(note.first()).toBeVisible()
    await expect(button(page, t.view.take)).toBeDisabled()
    await expect(button(page, t.view.choose)).toBeDisabled()

    // "Send" is stopped: the first "Remove photo" is marked and focused, no request is sent
    const put = { count: 0 }
    page.on('request', (request) => {
      if (request.method() === 'PUT') put.count += 1
    })
    await sendOf(page, lang).focus()
    await page.keyboard.press('Enter')
    const first = button(
      page,
      t.tile.removeNamed.replace('{{n}}', '1').replace('{{total}}', '3'),
    )
    await expect(first).toBeFocused()
    await expect(first).toHaveAttribute('aria-invalid', 'true')
    expect(put.count).toBe(0)

    await settle(page)
    const layout = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
      columns: new Set(
        [...document.querySelectorAll('form li')].map((li) =>
          Math.round(li.getBoundingClientRect().left),
        ),
      ).size,
      clipped: [...document.querySelectorAll('form *')].filter(
        (el) =>
          el.getBoundingClientRect().right >
          document.documentElement.clientWidth + 1,
      ).length,
    }))
    expect(layout.scroll).toBeLessThanOrEqual(layout.client)
    expect(layout.columns).toBe(2)
    expect(layout.clipped).toBe(0)
  })
}

test('[web-item-photo-answer/R2-S9] While the frame\'s PUT is held the pickers and "Remove photo" are dimmed, the thumbnails are not', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  await chooseInput(page).setInputFiles([png('a.png'), png('b.png')])
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**/api/student/courses/*/lessons/*/items/*/answer',
    async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback()
      await gate
      return route.fallback()
    },
  )

  await sendOf(page).focus()
  await page.keyboard.press('Enter')
  const dimmed = await resolved(page, 'opacity', 'var(--opacity-disabled)')
  for (const name of [
    'Take a photo',
    'Choose from device',
    'Remove photo 1 of 2',
    'Remove photo 2 of 2',
  ]) {
    const one = button(page, name)
    await expect(one).toBeDisabled()
    // the opacity is transitioned: wait for its end
    await expect.poll(() => style(one, 'opacity')).toBe(dimmed)
  }
  expect(Number(dimmed)).toBeLessThan(1)
  // opacity multiplies down the tree: the product from each image up to the form must be 1
  for (const image of await tilesOf(page).locator('img').all()) {
    const product = await image.evaluate((el) => {
      let result = 1
      for (
        let node: Element | null = el;
        node !== null;
        node = node.tagName === 'FORM' ? null : node.parentElement
      ) {
        result *= Number(getComputedStyle(node).opacity)
      }
      return result
    })
    expect(product).toBe(1)
  }
  release()
  await expect(waiting(page)).toBeVisible()
})

// ---- The result view and its viewer (R4) ----

const sentGroup = (page: Page, lang: Lang = 'en') =>
  form(page).getByRole('group', {
    name: copy(lang).items.photoAnswer.result.label,
  })
const sentLinks = (page: Page, lang: Lang = 'en') =>
  sentGroup(page, lang).getByRole('link')

// A student sends `count` photos and reloads the lesson page; returns the stored ids.
async function sendAndReload(
  page: Page,
  count: number,
  lang: Lang = 'en',
): Promise<string[]> {
  const ids = recordUploads(page)
  await chooseInput(page).setInputFiles(
    Array.from({ length: count }, (_, i) => png(`p${i}.png`)),
  )
  await expect(
    form(page).getByText(copy(lang).items.photoAnswer.tile.uploaded, {
      exact: true,
    }),
  ).toHaveCount(count)
  const stored = await ids()
  await sendOf(page, lang).click()
  await expect(
    form(page)
      .getByRole('status')
      .filter({ hasText: copy(lang).studentLesson.result.unchecked }),
  ).toBeVisible()
  await page.reload()
  await expect(sentLinks(page, lang)).toHaveCount(count)
  return stored
}

test('[web-item-photo-answer/R4-S3] After a send and a reload the student sees the sent photos, opens one and may send new ones', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedPhoto(page, playwright, baseURL, [
    photoItem('Notebook'),
  ])
  await openStudentLesson(page, seeded)
  const stored = await sendAndReload(page, 2)

  // the View shows two uploaded tiles, the frame the result line, then the group
  await expect(tilesOf(page)).toHaveCount(2)
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  await expect(
    form(page).getByText(en.studentLesson.result.unchecked, { exact: true }),
  ).toBeVisible()
  const links = sentLinks(page)
  await expect(links).toHaveCount(2)
  for (const [index, id] of stored.entries()) {
    await expect(links.nth(index)).toHaveAttribute('href', `/api/media/${id}`)
    await expect(links.nth(index).locator('img')).toHaveAttribute(
      'loading',
      'lazy',
    )
  }
  const order = await form(page).evaluate((el) => {
    const group = el.querySelector('[role="group"]')!
    const status = [...el.querySelectorAll('*')].find(
      (node) => node.textContent === 'Waiting for the teacher',
    )!
    return status.compareDocumentPosition(group)
  })
  // 4 is DOCUMENT_POSITION_FOLLOWING: the group comes after the result line
  expect(order & 4).toBeTruthy()

  // the first link opens in a new tab; the file is an inline image
  const popup = page.context().waitForEvent('page')
  await links.first().click()
  const opened = await popup
  await opened.waitForLoadState()
  expect(new URL(opened.url()).pathname).toBe(`/api/media/${stored[0]}`)
  await expect(opened.locator('img')).toHaveCount(1)
  const file = await page.context().request.get(`/api/media/${stored[0]}`)
  expect(file.status()).toBe(200)
  expect(file.headers()['content-disposition']).toMatch(/^inline/)
  expect(file.headers()['content-type']).toMatch(/^image\//)
  await opened.close()

  // the stored list is sent again as it is, and a replacement shows one set after a reload
  const put = answerPut(page)
  await sendOf(page).click()
  expect(await sentIds(await put)).toEqual(stored)
  await button(page, 'Remove photo 1 of 2').click()
  await chooseInput(page).setInputFiles([png('c.png')])
  await expect(form(page).getByText('Uploaded', { exact: true })).toHaveCount(2)
  const second = answerPut(page)
  await sendOf(page).click()
  await second
  await page.reload()
  await expect(sentLinks(page)).toHaveCount(2)
  await expect(tilesOf(page)).toHaveCount(2)
})

test("[web-item-photo-answer/R4-S4] The teacher's results page shows the student's photos in Russian", async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  const seeded = await seedPhoto(
    page,
    playwright,
    baseURL,
    [photoItem('Фото тетради')],
    { lang: 'ru' },
  )
  await openStudentLesson(page, seeded, 'ru')
  const stored = await sendAndReload(page, 2, 'ru')
  await openTeacherResults(page, seeded, 'ru')

  await expect(
    page.getByRole('heading', { level: 2, name: 'Фото тетради' }),
  ).toBeVisible()
  await expect(page.getByText(ru.studentLesson.result.unchecked)).toBeVisible()
  const group = page.getByRole('group', {
    name: ru.items.photoAnswer.result.label,
  })
  await expect(group).toBeVisible()
  const links = group.getByRole('link')
  await expect(links).toHaveCount(2)
  for (const [index, id] of stored.entries()) {
    await expect(links.nth(index)).toHaveAttribute('href', `/api/media/${id}`)
    await expect(links.nth(index)).toHaveAttribute(
      'aria-label',
      ru.items.photoAnswer.result.open
        .replace('{{n}}', String(index + 1))
        .replace('{{total}}', '2'),
    )
    const response = await page.context().request.get(`/api/media/${id}`)
    expect(response.status()).toBe(200)
  }
  // the thumbnails are loaded from the teacher's session
  await expect
    .poll(() =>
      links
        .locator('img')
        .evaluateAll((all) =>
          all.every(
            (img) =>
              (img as HTMLImageElement).complete &&
              (img as HTMLImageElement).naturalWidth > 0,
          ),
        ),
    )
    .toBe(true)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-photo-answer/R4-S6] The result view fits 360 CSS px on the lesson page and the teacher's page (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    test.setTimeout(120_000)
    const seeded = await seedPhoto(
      page,
      playwright,
      baseURL,
      [photoItem('Notebook', 5)],
      { lang, width: 360 },
    )
    await openStudentLesson(page, seeded, lang)
    await sendAndReload(page, 5, lang)
    await settle(page)

    // two per row, the label and the captions inside their boxes, no horizontal scroll
    const links = sentLinks(page, lang)
    const lefts = await links.evaluateAll((all) =>
      all.map((a) => Math.round(a.getBoundingClientRect().left)),
    )
    expect(new Set(lefts).size).toBe(2)
    const label = copy(lang).items.photoAnswer.result.label
    const fits = await sentGroup(page, lang).evaluate((group) =>
      [...group.querySelectorAll('span')].every(
        (node) => node.scrollWidth <= node.clientWidth + 1,
      ),
    )
    expect(fits).toBe(true)
    await expect(sentGroup(page, lang).getByText(label)).toBeVisible()
    await noSideScroll(page)

    // every link is reached by Tab, shows the global ring unclipped and opens with Enter
    for (let index = 0; index < 5; index += 1) {
      const link = links.nth(index)
      for (let guard = 0; guard < 40; guard += 1) {
        if (await link.evaluate((el) => el === document.activeElement)) break
        await page.keyboard.press(tabKey(browserName))
      }
      await expect(link).toBeFocused()
      const ring = await link.evaluate((el) => {
        const cs = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        const reach =
          parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset || '0')
        return {
          style: cs.outlineStyle,
          width: parseFloat(cs.outlineWidth),
          left: r.left - reach,
          right: r.right + reach,
          viewport: document.documentElement.clientWidth,
        }
      })
      expect(ring.style).not.toBe('none')
      expect(ring.width).toBeGreaterThan(0)
      expect(ring.left).toBeGreaterThanOrEqual(0)
      expect(ring.right).toBeLessThanOrEqual(ring.viewport)
    }
    const popup = page.context().waitForEvent('page')
    await page.keyboard.press('Enter')
    const opened = await popup
    expect(new URL(opened.url()).pathname).toMatch(/^\/api\/media\//)
    await opened.close()

    // the teacher's page
    await openTeacherResults(page, seeded, lang)
    const group = page.getByRole('group', { name: label })
    await expect(group.getByRole('link')).toHaveCount(5)
    const teacherLefts = await group
      .getByRole('link')
      .evaluateAll((all) =>
        all.map((a) => Math.round(a.getBoundingClientRect().left)),
      )
    expect(new Set(teacherLefts).size).toBe(2)
    await noSideScroll(page)
  })
}
