import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import {
  button,
  form,
  openStudentLesson,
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
const tilesOf = (page: Page, index = 0) =>
  form(page, index).getByRole('listitem')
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
// fails the connection, '413' answers a too large file, anything else goes to the backend.
async function planUploads(
  page: Page,
  plan: ('hold' | 'network' | '413' | 'real')[],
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
  await expect(form(page).getByText('Uploaded')).toHaveCount(2)
  await takeInput(page).setInputFiles([png('c.png')])
  await expect(tilesOf(page)).toHaveCount(3)
  await expect(counterOf(page)).toHaveText('Photos: 3 of 3')
  await expect(form(page).getByText('Uploaded')).toHaveCount(3)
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
  await expect(form(page).getByText('Uploaded')).toHaveCount(3)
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
  await expect(form(page).getByText('Uploaded')).toHaveCount(1)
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
        short: [...document.querySelectorAll('form li button')].filter(
          (b) => b.getBoundingClientRect().height < 39.5,
        ).length,
      }))
      expect(layout.scroll).toBeLessThanOrEqual(layout.client)
      expect(new Set(layout.lefts).size).toBe(2)
      expect(layout.outside).toBe(0)
      expect(layout.short).toBe(0)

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
