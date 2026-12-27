import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginContext,
  loginInUi,
  tabKey,
} from './accounts'
import { csrf, expectTitleFocused, post } from './itemSetup'
import { fieldMessage, settle } from './layout'
import { pngFile } from './pictureFiles'
import {
  expectNoSideScroll,
  lessonUrl,
  resultBlock,
  seedStudent,
  isFrameRead,
} from './studentSetup'

// The "Picture labels" item type (web-item-label-pictures R1 to R4) against the real backend: the
// first Save with real uploads, the editor at 360 px, a pick item with extra labels saved and
// reopened, and the view in the preview, the lesson preview and on the student page.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang = 'en',
  width = 1280,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: lang,
    targetLanguage: null,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const part = await post(page, `${lessons}/${lesson.id}/parts`, {
    title: 'Vocabulary',
  })
  const itemsPath = `${lessons}/${lesson.id}/parts/${part.id}/items`
  const url = `/teacher/courses/${course.id}/lessons/${lesson.id}`
  await page.setViewportSize({ width, height: 800 })
  return { itemsPath, url }
}

async function uploadPicture(page: Page, name: string) {
  const response = await page.request.post('/api/teacher/media', {
    headers: await csrf(page),
    multipart: { file: pngFile(`${name}.png`) },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()) as { id: string }).id
}

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
// The picture rows only: a row holds a list of its own, of the other accepted answers.
const rows = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('group', { name: copy(lang).items.labelPictures.label })
    .locator(':scope > div > ol > li')
const labelOf = (row: Locator, lang: Lang = 'en') =>
  row.getByRole('textbox', {
    name: copy(lang).items.labelPictures.pictureLabel,
    exact: true,
  })
const altOf = (row: Locator, lang: Lang = 'en') =>
  row.getByRole('textbox', {
    name: copy(lang).items.labelPictures.alt,
    exact: true,
  })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })

// Uploads a picture in a row's control and returns the id the server gave.
async function uploadIn(page: Page, row: Locator, name: string) {
  const answer = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/teacher/media') &&
      response.request().method() === 'POST',
  )
  await row.locator('input[type=file]').setInputFiles(pngFile(name))
  const response = await answer
  expect(response.status()).toBe(201)
  await expect(row.locator('img')).toBeVisible()
  return ((await response.json()) as { id: string }).id
}

for (const [lang, labels] of [
  ['en', ['a red bus', 'a black cab']],
  ['ru', ['Ёлка', 'Ёж']],
] as const) {
  test(`[web-item-label-pictures/R1-S5] The first Save creates the item, against the real backend, ${lang} course`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { itemsPath, url } = await setup(page, playwright, baseURL, lang)
    await page.goto(url)
    await expect(page.getByText(copy(lang).items.empty)).toBeVisible()
    await page
      .getByRole('button', { name: copy(lang).items.add })
      .first()
      .click()
    await page
      .getByRole('list', { name: copy(lang).items.picker.label })
      .getByRole('button', {
        // a regular expression is not whitespace-normalised: a no-break space is a space
        name: new RegExp(
          copy(lang).items.types.labelPictures.full.replaceAll('\u00a0', ' '),
        ),
      })
      .click()
    await expectTitleFocused(page, lang)
    const first = rows(page, lang).nth(0)
    const second = rows(page, lang).nth(1)
    const alt = 'A red double-decker bus'
    const ids = [
      await uploadIn(page, first, 'one.png'),
      await uploadIn(page, second, 'two.png'),
    ]
    await labelOf(first, lang).fill(labels[0])
    await altOf(first, lang).fill(alt)
    await labelOf(second, lang).fill(labels[1])
    const sent: unknown[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes(itemsPath)) {
        sent.push(request.postDataJSON())
      }
    })
    const created = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().includes(itemsPath),
    )
    await saveButton(page, lang).click()
    const response = await created
    expect(response.status()).toBe(201)
    expect(sent).toEqual([
      {
        type: 'label-pictures',
        payload: {
          mode: 'type',
          pictures: [
            { mediaId: ids[0], label: labels[0], alt },
            { mediaId: ids[1], label: labels[1] },
          ],
        },
      },
    ])
    const { id } = (await response.json()) as { id: string }
    await expect(
      pane(page, lang).getByText(copy(lang).items.editor.note.saved, {
        exact: true,
      }),
    ).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`item=${id}`))
    const count =
      lang === 'ru' ? '2 картинки' : en.items.labelPictures.outline_other
    const outline = page.getByRole('list', {
      name: copy(lang).items.listLabel.replace('{{title}}', 'Vocabulary'),
    })
    await expect(outline).toContainText(
      copy(lang).items.types.labelPictures.short,
    )
    await expect(outline).toContainText(
      `${count.replace('{{count}}', '2')}: ${labels[0]}`,
    )
    await page.reload()
    await expect(labelOf(first, lang)).toHaveValue(labels[0])
    await expect(labelOf(second, lang)).toHaveValue(labels[1])
  })
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-label-pictures/R1-S14] The editor fits 360 px, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { itemsPath, url } = await setup(page, playwright, baseURL, lang)
    const media = [
      await uploadPicture(page, 'one'),
      await uploadPicture(page, 'two'),
      await uploadPicture(page, 'three'),
    ]
    const long = 'x'.repeat(100)
    const words = 'word '.repeat(20).trim()
    const { id } = await post(page, itemsPath, {
      type: 'label-pictures',
      payload: {
        mode: 'pick',
        pictures: [
          { mediaId: media[0], label: long },
          { mediaId: media[1], label: words },
          { mediaId: media[2], label: 'cat' },
        ],
        extraLabels: ['y'.repeat(100)],
      },
    })
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(`${url}?item=${id}`)
    const text = copy(lang).items.labelPictures
    await expect(rows(page, lang)).toHaveCount(3)
    await pane(page, lang).getByRole('button', { name: text.add }).click()
    await rows(page, lang)
      .nth(1)
      .getByRole('button', { name: text.replace })
      .click()
    await expect(rows(page, lang)).toHaveCount(4)
    await settle(page)
    for (let at = 0; at < 4; at += 1) {
      const row = rows(page, lang).nth(at)
      const frame = await row.locator('[class*=frame]').boundingBox()
      const field = await labelOf(row, lang).boundingBox()
      expect(frame!.y + frame!.height).toBeLessThanOrEqual(field!.y)
      for (const button of await row.getByRole('button').all()) {
        const box = (await button.boundingBox())!
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(360)
      }
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0)
    // nothing in a row is wider than the row (the pane's footer bleeds to the edge by design)
    for (const row of await rows(page, lang).all()) {
      expect(
        await row.evaluate(
          (element) => element.scrollWidth - element.clientWidth,
        ),
      ).toBeLessThanOrEqual(0)
    }
  })
}

// The boxes of the other accepted answers of a row, and the texts around them, at 360 px: each
// remove button stands beside its input without touching it.
async function expectAnswerRows(row: Locator, lang: Lang, count: number) {
  const text = copy(lang).items.labelPictures.answers
  for (let at = 1; at <= count; at += 1) {
    const input = (await answerOf(row, at, lang).boundingBox())!
    const remove = (await row
      .getByRole('button', { name: new RegExp(`^${text.remove}: `) })
      .nth(at - 1)
      .boundingBox())!
    expect(remove.x - (input.x + input.width)).toBeGreaterThan(0)
    expect(remove.y + remove.height / 2).toBeGreaterThan(input.y)
    expect(remove.y + remove.height / 2).toBeLessThan(input.y + input.height)
    expect(remove.x + remove.width).toBeLessThanOrEqual(360)
  }
}

// The element is inside the screen and cuts none of its text.
async function expectWhole(element: Locator) {
  const box = (await element.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(360)
  expect(
    await element.evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBeLessThanOrEqual(0)
}

const answerOf = (row: Locator, number: number, lang: Lang = 'en') =>
  row.getByRole('textbox', {
    name: copy(lang).items.labelPictures.answers.item.replace(
      '{{number}}',
      String(number),
    ),
    exact: true,
  })
const addAnswerOf = (row: Locator, picture: number, lang: Lang = 'en') =>
  row.getByRole('button', {
    name: copy(lang).items.labelPictures.answers.addFor.replace(
      '{{number}}',
      String(picture),
    ),
    exact: true,
  })

// Four answers of 100 letters, one with no space.
const longAnswers = [
  'q'.repeat(100),
  ...['first ', 'second ', 'third '].map((word) =>
    word.repeat(30).slice(0, 100),
  ),
]
// A caption of 300 characters with line breaks.
const longCaption = 'What did she do? Look at it.\n'.repeat(11).slice(0, 300)

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-label-pictures/R9-S2] The editor fits 360 px, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { itemsPath, url } = await setup(page, playwright, baseURL, lang)
    const pictures = [
      {
        mediaId: await uploadPicture(page, 'one'),
        label: 'ran',
        otherAnswers: longAnswers,
        caption: longCaption,
      },
      {
        mediaId: await uploadPicture(page, 'two'),
        label: 'sat',
        otherAnswers: ['sits'],
      },
    ]
    const { id } = await post(page, itemsPath, {
      type: 'label-pictures',
      payload: { mode: 'type', pictures },
    })
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(`${url}?item=${id}`)
    const text = copy(lang).items.labelPictures
    await expect(rows(page, lang)).toHaveCount(2)
    const second = rows(page, lang).nth(1)
    // picture 2 gets an answer that repeats its label
    await addAnswerOf(second, 2, lang).click()
    await answerOf(second, 2, lang).fill('sat')
    const sent: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'PATCH') sent.push(request.url())
    })
    await saveButton(page, lang).click()
    const message = await fieldMessage(answerOf(second, 2, lang))
    await expect(message).toHaveText(text.errors.answer.INVALID_FORMAT)
    expect(sent).toEqual([])
    await settle(page)

    for (const [at, count] of [4, 2].entries()) {
      const row = rows(page, lang).nth(at)
      const frame = (await row.locator('[class*=frame]').boundingBox())!
      const field = (await labelOf(row, lang).boundingBox())!
      expect(frame.y + frame.height).toBeLessThanOrEqual(field.y)
      await expectAnswerRows(row, lang, count)
      // the counter wraps under "Add accepted answer"
      const add = addAnswerOf(row, at + 1, lang)
      const counter = row.getByText(
        text.answers.counter
          .replace('{{count}}', String(count))
          .replace('{{max}}', '4'),
      )
      await expectWhole(counter)
      const button = (await add.boundingBox())!
      expect(button.x + button.width).toBeLessThanOrEqual(360)
      expect((await counter.boundingBox())!.y).toBeGreaterThanOrEqual(
        button.y + button.height - 1,
      )
      expect(
        await row.evaluate(
          (element) => element.scrollWidth - element.clientWidth,
        ),
      ).toBeLessThanOrEqual(0)
    }
    await expectWhole(message)
    const warning = pane(page, lang).getByText(text.answers.willRemove)
    await expectWhole(warning)
    // the warning is longer than the screen is wide: it wraps
    expect(
      await warning.evaluate((node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getClientRects().length
      }),
    ).toBeGreaterThan(1)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0)
  })
}

// What a token resolves to for a property, read from a probe element on the page.
const token = (page: Page, property: string, name: string) =>
  page.evaluate(
    ([property, name]) => {
      const probe = document.createElement('div')
      probe.style.setProperty(property, `var(${name})`)
      probe.style.borderStyle = 'solid'
      document.body.append(probe)
      const value = getComputedStyle(probe).getPropertyValue(property)
      probe.remove()
      return value
    },
    [property, name],
  )

test('[web-item-label-pictures/R9-S4] The new controls by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  test.skip(testInfo.project.name === 'phone-safari', 'no Tab focus')
  const { itemsPath, url } = await setup(page, playwright, baseURL)
  const pictures = [
    {
      mediaId: await uploadPicture(page, 'one'),
      label: 'ran',
      otherAnswers: ['sprinted', 'jogged'],
    },
    { mediaId: await uploadPicture(page, 'two'), label: 'sat' },
    { mediaId: await uploadPicture(page, 'three'), label: 'sang' },
  ]
  const { id } = await post(page, itemsPath, {
    type: 'label-pictures',
    payload: { mode: 'type', pictures },
  })
  await page.goto(`${url}?item=${id}`)
  await expect(rows(page)).toHaveCount(3)
  const text = en.items.labelPictures
  const first = rows(page).nth(0)
  const tab = () => page.keyboard.press(tabKey(browserName))
  const back = () => page.keyboard.press(`Shift+${tabKey(browserName)}`)
  const ring = {
    width: await token(page, 'width', '--border-width-strong'),
    colour: await token(page, 'color', '--color-focus-ring'),
  }
  const focused = async (control: Locator) => {
    await expect(control).toBeFocused()
    await expect(control).toHaveCSS('outline-style', 'solid')
    await expect(control).toHaveCSS('outline-width', ring.width)
    await expect(control).toHaveCSS('outline-color', ring.colour)
  }
  const move = (key: 'up' | 'down', picture: number) =>
    rows(page)
      .nth(picture - 1)
      .getByRole('button', {
        name: en.items.move[`${key}For`].replace(
          '{{title}}',
          text.rowName.replace('{{number}}', String(picture)),
        ),
        exact: true,
      })
  const removeRow = first.getByRole('button', {
    name: text.removeFor.replace('{{number}}', '1'),
    exact: true,
  })
  const removeAnswer = (answer: string) =>
    first.getByRole('button', {
      name: `${text.answers.remove}: ${answer}, picture 1`,
      exact: true,
    })
  const add = addAnswerOf(first, 1)
  const caption = first.getByRole('textbox', {
    name: text.caption,
    exact: true,
  })
  const replace = first.getByRole('button', { name: text.replace })

  // the row in order; "Up" of the first picture is disabled and skipped
  await pane(page)
    .getByRole('radio', { name: text.mode.type, exact: true })
    .focus()
  await expect(move('up', 1)).toBeDisabled()
  const order = [
    move('down', 1),
    removeRow,
    labelOf(first),
    answerOf(first, 1),
    removeAnswer('sprinted'),
    answerOf(first, 2),
    removeAnswer('jogged'),
    add,
    caption,
    altOf(first),
    replace,
    move('up', 2),
  ]
  for (const control of order) {
    await tab()
    await focused(control)
  }
  // back to "Add accepted answer"
  for (const control of [replace, altOf(first), caption, add]) {
    await back()
    await focused(control)
  }

  // the shared sizes: inputs and "Add" the control height, a remove button the row action size
  const height = await token(page, 'height', '--control-height')
  const action = await token(page, 'width', '--row-action-size')
  for (const control of [answerOf(first, 1), answerOf(first, 2), add]) {
    await expect(control).toHaveCSS('height', height)
  }
  for (const control of [removeAnswer('sprinted'), removeAnswer('jogged')]) {
    await expect(control).toHaveCSS('width', action)
    await expect(control).toHaveCSS('height', action)
  }

  // Enter adds an input, which takes the focus; its button, pressed with Space, removes it
  await page.keyboard.press('Enter')
  await focused(answerOf(first, 3))
  await tab()
  await focused(removeAnswer('Other accepted answer 3'))
  await page.keyboard.press('Space')
  await expect(answerOf(first, 3)).toHaveCount(0)
  await focused(answerOf(first, 2))
  for (const control of [removeAnswer('sprinted'), answerOf(first, 1)]) {
    await back()
    await focused(control)
  }
  // the first answer removed by Enter: the focus goes to the one that took its place
  await tab()
  await page.keyboard.press('Enter')
  await focused(answerOf(first, 1))
  await expect(answerOf(first, 1)).toHaveValue('jogged')
  // and the only one left: to "Add accepted answer"
  await tab()
  await page.keyboard.press('Space')
  await focused(add)
})

test('[web-item-label-pictures/R2-S21] A pick item with extra labels is saved and reopened, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { itemsPath, url } = await setup(page, playwright, baseURL)
  const pictures = [
    { mediaId: await uploadPicture(page, 'one'), label: 'a red bus' },
    { mediaId: await uploadPicture(page, 'two'), label: 'a black cab' },
  ]
  const { id } = await post(page, itemsPath, {
    type: 'label-pictures',
    payload: { mode: 'type', pictures },
  })
  await page.goto(`${url}?item=${id}`)
  await expect(rows(page)).toHaveCount(2)
  const text = en.items.labelPictures
  // native radios: an arrow key checks the next one
  await pane(page)
    .getByRole('radio', { name: text.mode.type, exact: true })
    .focus()
  await page.keyboard.press('ArrowRight')
  await expect(
    pane(page).getByRole('radio', { name: text.mode.pick, exact: true }),
  ).toBeChecked()
  await pane(page).getByRole('button', { name: text.extra.add }).click()
  const extra = pane(page).getByRole('textbox', {
    name: text.extra.item.replace('{{number}}', '1'),
  })
  await extra.fill('a ferry')
  const sent: Record<string, unknown>[] = []
  page.on('request', (request) => {
    if (request.method() === 'PATCH') sent.push(request.postDataJSON())
  })
  await saveButton(page).click()
  const saved = () =>
    expect(
      pane(page).getByText(en.items.editor.note.saved, { exact: true }),
    ).toBeVisible()
  await saved()
  expect(sent).toHaveLength(1)
  expect(sent[0].version).toEqual(expect.any(Number))
  expect(sent[0].payload).toEqual({
    mode: 'pick',
    pictures,
    extraLabels: ['a ferry'],
  })
  await page.reload()
  await expect(
    pane(page).getByRole('radio', { name: text.mode.pick, exact: true }),
  ).toBeChecked()
  await expect(extra).toHaveValue('a ferry')
  await expect(labelOf(rows(page).nth(0))).toHaveValue('a red bus')
  await expect(labelOf(rows(page).nth(1))).toHaveValue('a black cab')
  await saved()
})

// Saves an item with the pictures of a new course, and returns the addresses.
async function storedItem(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang,
  mode: 'type' | 'pick' | 'drag',
  labels: string[],
) {
  const { itemsPath, url } = await setup(page, playwright, baseURL, lang)
  const media: string[] = []
  const pictures: { mediaId: string; label: string }[] = []
  for (const [at, label] of labels.entries()) {
    media.push(await uploadPicture(page, `p${at}`))
    pictures.push({ mediaId: media[at], label })
  }
  const { id } = await post(page, itemsPath, {
    type: 'label-pictures',
    payload: { mode, pictures },
  })
  return { url, itemsPath, id, media }
}

const viewPictures = (page: Page) => page.locator('main img')

test('[web-item-label-pictures/R3-S6] The picture frame while loading and on a failure', async ({
  page,
  playwright,
  baseURL,
}) => {
  // a Russian course read with the UI language `en`
  const { url, media } = await storedItem(
    page,
    playwright,
    baseURL,
    'ru',
    'type',
    ['Ёлка', 'Ёж'],
  )
  await chooseLanguage(page, 'en')
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(`**/api/media/${media[0]}`, async (route) => {
    await held
    await route.continue()
  })
  let failures = 0
  await page.route(`**/api/media/${media[1]}`, (route) => {
    failures += 1
    return route.abort()
  })
  await page.goto(`${url}/preview`)
  const cells = page.locator('main li').filter({ has: page.locator('input') })
  await expect(cells).toHaveCount(2)
  const frame = cells.nth(0).locator('[class*=frame]')
  const failed = cells.nth(1)
  const icon = frame.locator('svg')
  await expect(icon).toBeVisible()
  const before = (await frame.boundingBox())!
  expect(before.width / before.height).toBeCloseTo(4 / 3, 1)

  const message = failed.getByText(en.items.labelPictures.view.loadFailed)
  await expect(message).toBeVisible()
  await expect(message).toHaveAttribute('lang', 'en')
  await expect(failed.locator('svg')).toBeVisible()
  await expect(failed.locator('img')).toHaveCount(0)
  // no alt text: the name it had stays, in the UI language
  const name = en.items.labelPictures.view.pictureName.replace(
    '{{number}}',
    '2',
  )
  await expect(failed.getByRole('img', { name })).toHaveAttribute('lang', 'en')
  await expect(failed.getByRole('button')).toHaveCount(0)
  await failed.getByRole('textbox').fill('ёж')
  await expect(failed.getByRole('textbox')).toHaveValue('ёж')
  const failedBox = (await failed.locator('[class*=frame]').boundingBox())!
  expect(failedBox.width / failedBox.height).toBeCloseTo(4 / 3, 1)

  const image = frame.locator('img')
  await expect(image).toHaveAttribute('loading', 'lazy')
  release()
  await expect(icon).toHaveCount(0)
  await expect(image).toHaveCSS('opacity', '1')
  await expect(image).toHaveCSS('object-fit', 'contain')
  expect((await frame.boundingBox())!).toEqual(before)
  expect(failures).toBe(1)
})

test('[web-item-label-pictures/R3-S8] The preview appears after the first Save', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { url } = await setup(page, playwright, baseURL)
  await page.goto(url)
  await page.getByRole('button', { name: en.items.add }).first().click()
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', {
      name: new RegExp(en.items.types.labelPictures.full),
    })
    .click()
  await expectTitleFocused(page)
  for (const [at, label] of ['a red bus', 'a black cab'].entries()) {
    await uploadIn(page, rows(page).nth(at), `p${at}.png`)
    await labelOf(rows(page).nth(at)).fill(label)
  }
  const heading = pane(page).getByRole('heading', {
    name: en.items.editor.preview.heading,
  })
  const line = pane(page).getByText(en.items.draft.preview)
  await expect(heading).toBeVisible()
  await expect(line).toBeVisible()
  const inputs = pane(page).getByRole('textbox', {
    name: /^Label for picture/,
  })
  await expect(inputs).toHaveCount(0)
  await saveButton(page).click()
  await expect(inputs).toHaveCount(2)
  await expect(line).toHaveCount(0)
  const shown = inputs.locator('xpath=ancestor::li').locator('img')
  await expect(shown).toHaveCount(2)
  for (const image of await shown.all()) {
    await expect(image).toHaveJSProperty('naturalWidth', 320)
  }
})

test('[web-item-label-pictures/R3-S9] The student page and the lesson preview show the view, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items: [] }],
    },
  ])
  // the teacher uploads and adds the item through a context of their own
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const headers = await csrfHeaders(teacher)
  const labels = ['a red bus', 'a black cab', 'a tube train']
  const pictures: { mediaId: string; label: string }[] = []
  for (const [at, label] of labels.entries()) {
    const uploaded = await teacher.post('/api/teacher/media', {
      headers,
      multipart: { file: pngFile(`p${at}.png`) },
    })
    expect(uploaded.status()).toBe(201)
    const { id } = (await uploaded.json()) as { id: string }
    pictures.push({ mediaId: id, label })
  }
  const parts = `/api/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/parts`
  const [part] = (await (await teacher.get(parts, { headers })).json()) as {
    id: string
  }[]
  const added = await teacher.post(`${parts}/${part.id}/items`, {
    headers,
    data: {
      type: 'label-pictures',
      payload: { mode: 'pick', pictures, extraLabels: ['a ferry'] },
    },
  })
  expect(added.status()).toBe(201)
  await teacher.dispose()

  const sent: string[] = []
  const check = async (address: string, student: boolean) => {
    const loaded: number[] = []
    page.on('response', (response) => {
      if (response.url().includes('/api/media/')) loaded.push(response.status())
    })
    await page.goto(address)
    const selects = page.locator('main select')
    await expect(selects).toHaveCount(3)
    await expect(viewPictures(page)).toHaveCount(3)
    for (const image of await viewPictures(page).all()) {
      await image.scrollIntoViewIfNeeded()
      await expect(image).toHaveJSProperty('naturalWidth', 320)
    }
    expect(loaded.length).toBeGreaterThan(0)
    expect(loaded.filter((status) => status >= 400)).toEqual([])
    page.removeAllListeners('response')
    page.on('request', (request) => {
      if (!isFrameRead(request.url())) sent.push(request.url())
    })
    await selects.nth(0).selectOption({ label: 'a ferry' })
    await expect(selects.nth(0).locator('option:checked')).toHaveText('a ferry')
    // the student's view stands in the answer frame with its own button (R5); the lesson
    // preview has none
    await expect(
      page.getByRole('button', { name: en.studentLesson.check }),
    ).toHaveCount(student ? 1 : 0)
    if (student) await expect(page.locator('main form select')).toHaveCount(3)
    await expect(page.locator('main [class*=result]')).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    expect(sent).toEqual([])
    page.removeAllListeners('request')
  }

  const lesson = page.waitForResponse((response) =>
    /\/api\/student\/courses\/[^/]+\/lessons\/[^/]+$/.test(
      new URL(response.url()).pathname,
    ),
  )
  await check(lessonUrl(seed), true)
  const { parts: seen } = (await (await lesson).json()) as {
    parts: { items: { content: Record<string, unknown> }[] }[]
  }
  const content = seen[0].items[0].content as {
    pictures: Record<string, unknown>[]
  }
  expect(Object.keys(content).sort()).toEqual(['labels', 'mode', 'pictures'])
  expect(content.pictures.map((picture) => Object.keys(picture))).toEqual([
    ['url'],
    ['url'],
    ['url'],
  ])

  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher/)
  await check(
    `/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/preview`,
    false,
  )
})

for (const [lang, word] of [
  ['en', 'w'],
  ['ru', 'ж'],
] as const) {
  for (const mode of ['type', 'pick'] as const) {
    test(`[web-item-label-pictures/R3-S10] The view fits 360 px and its column, ${mode} mode, UI language ${lang}`, async ({
      page,
      playwright,
      baseURL,
      browserName,
    }) => {
      const { url } = await storedItem(page, playwright, baseURL, lang, mode, [
        word.repeat(100),
        `${word} `.repeat(50).trim(),
        `${word}${word}`,
      ])
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(`${url}/preview`)
        const controls = page.locator(
          mode === 'type' ? 'main li input' : 'main li select',
        )
        await expect(controls).toHaveCount(3)
        if (mode === 'pick') {
          await controls.nth(0).selectOption({ label: word.repeat(100) })
        }
        const column = (await page.locator('main ul').last().boundingBox())!
        const rem = 16
        expect(column.width >= 28 * rem).toBe(width === 1280)
        const boxes = await page
          .locator('main li [class*=frame]')
          .evaluateAll((frames) =>
            frames.map((frame) => {
              const box = frame.getBoundingClientRect()
              return { x: box.x, y: box.y }
            }),
          )
        const [first, second, third] = boxes
        if (width === 360) {
          expect(second.x).toBe(first.x)
          expect(second.y).toBeGreaterThan(first.y)
          expect(third.y).toBeGreaterThan(second.y)
        } else {
          expect(second.y).toBe(first.y)
          expect(second.x).toBeGreaterThan(first.x)
          expect(third.x).toBe(first.x)
          expect(third.y).toBeGreaterThan(first.y)
        }
        await expectNoSideScroll(page, `${lang} ${mode} at ${width}`)
        await controls.nth(0).focus()
        for (const at of [1, 2]) {
          await page.keyboard.press(tabKey(browserName))
          await expect(controls.nth(at)).toBeFocused()
        }
      }
    })
  }
}

test('[web-item-label-pictures/R4-S7] Keyboard, focus and announcements', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  const { url, id } = await storedItem(
    page,
    playwright,
    baseURL,
    'en',
    'drag',
    ['cat', 'dog', 'ferry'],
  )
  await page.goto(`${url}/preview`)
  const text = en.items.labelPictures.view
  const bank = page
    .getByRole('list', { name: text.bankName })
    .getByRole('button')
  const drops = page
    .locator('main li')
    .filter({ has: page.locator('img') })
    .getByRole('button')
  const again = page.getByRole('button', { name: text.startAgain })
  // the View's own region; the page has others
  const status = page.locator('main [class*=_foot_] [role=status]')
  const tab = () => page.keyboard.press(tabKey(browserName))
  const said = (message: string, label: string, number = 0) =>
    expect(status).toHaveText(
      message.replace('{{label}}', label).replace('{{number}}', String(number)),
    )
  await expect(bank).toHaveCount(3)
  // one region, there before its first text
  await expect(status).toHaveCount(1)
  await expect(status).toHaveText('')
  const [first, second, third] = await bank.allTextContents()

  await bank.nth(0).focus()
  await page.keyboard.press('Enter')
  await expect(bank.nth(0)).toHaveAttribute('aria-pressed', 'true')
  await said(text.live.selected, first)
  // the list, then the buttons under the pictures in their order
  for (const next of [bank.nth(1), bank.nth(2), drops.nth(0), drops.nth(1)]) {
    await tab()
    await expect(next).toBeFocused()
  }
  await page.keyboard.press('Space')
  await expect(drops.nth(1)).toHaveText(first)
  await said(text.live.placed, first, 2)
  await expect(bank.filter({ hasText: second })).toBeFocused()
  for (const next of [bank.nth(1), drops.nth(1), again]) {
    await tab()
    await expect(next).toBeFocused()
  }

  await drops.nth(1).focus()
  await page.keyboard.press('Enter')
  await said(text.live.taken, first, 2)
  await expect(bank.filter({ hasText: first })).toBeFocused()

  await page.keyboard.press('Space')
  await said(text.live.selected, first)
  await drops.nth(0).focus()
  await page.keyboard.press('Enter')
  await again.focus()
  await page.keyboard.press('Space')
  await expect(status).toHaveText(text.live.reset)
  await expect(bank).toHaveText([first, second, third])
  await expect(bank.nth(0)).toBeFocused()

  // the same by pointer, watching what each focus move asks of the page
  await page.evaluate(() => {
    const calls: boolean[] = []
    Object.assign(window, { focusCalls: calls })
    const focus = HTMLElement.prototype.focus
    HTMLElement.prototype.focus = function (options) {
      calls.push(options?.preventScroll === true)
      focus.call(this, options)
    }
  })
  const moves = () =>
    page.evaluate(() =>
      (window as unknown as { focusCalls: boolean[] }).focusCalls.splice(0),
    )
  await bank.nth(0).click()
  await said(text.live.selected, first)
  await drops.nth(2).click()
  await said(text.live.placed, first, 3)
  await expect(bank.filter({ hasText: second })).toBeFocused()
  expect(await moves()).toEqual([true])
  await drops.nth(2).click()
  await said(text.live.taken, first, 3)
  await expect(bank.filter({ hasText: first })).toBeFocused()
  expect(await moves()).toEqual([true])
  await bank.nth(0).click()
  await drops.nth(0).click()
  await moves()
  await again.click()
  await expect(status).toHaveText(text.live.reset)
  await expect(bank.nth(0)).toBeFocused()
  expect(await moves()).toEqual([true])

  // two equal labels, which only unsaved changes can hold: the same words are said again
  await page.goto(`${url}?item=${id}`)
  await labelOf(rows(page).nth(1)).fill('cat')
  const cats = pane(page)
    .getByRole('list', { name: text.bankName })
    .getByRole('button', { name: 'cat', exact: true })
  const region = pane(page).locator('[class*=_foot_] [role=status]')
  await cats.nth(0).click()
  await expect(region).toHaveText(
    text.live.selected.replace('{{label}}', 'cat'),
  )
  const once = await region.textContent()
  await cats.nth(1).click()
  await expect.poll(() => region.textContent()).toBe(`${once}\u00a0`)
})

for (const [lang, letter] of [
  ['en', 'w'],
  ['ru', 'ж'],
] as const) {
  test(`[web-item-label-pictures/R4-S8] The drag view fits 360 px, against the real backend, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
    hasTouch,
  }) => {
    const words = `${letter.repeat(4)} `.repeat(20).trim()
    const unbroken = letter.repeat(100)
    const { url } = await storedItem(page, playwright, baseURL, lang, 'drag', [
      words,
      unbroken,
      `${letter}${letter}`,
    ])
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(`${url}/preview`)
    const text = copy(lang).items.labelPictures.view
    const bank = page
      .getByRole('list', { name: text.bankName })
      .getByRole('button')
    await expect(bank).toHaveCount(3)
    await expectNoSideScroll(page, `${lang} drag at 360, all in the list`)
    const press = (button: Locator) =>
      hasTouch ? button.tap() : button.click()
    const drops = page
      .locator('main li')
      .filter({ has: page.locator('img') })
      .getByRole('button')
    for (const [at, label] of [unbroken, words].entries()) {
      await press(bank.filter({ hasText: label }))
      await press(drops.nth(at))
      await expect(drops.nth(at)).toHaveText(label)
    }
    await expect(bank).toHaveCount(1)
    await expectNoSideScroll(page, `${lang} drag at 360, placed`)
    // the text wraps inside its button: no button reaches past the screen, nothing is cut
    for (const button of await page.locator('main button').all()) {
      const box = (await button.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      expect(
        await button.evaluate((element) => [
          element.scrollWidth - element.clientWidth,
          element.scrollHeight - element.clientHeight,
        ]),
      ).toEqual([0, 0])
    }
  })
}

test('[web-item-label-pictures/R7-S4] The thumbnail is its own line, as wide as the token, and every line starts at the result word, at desktop and 360 px', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items: [] }],
    },
  ])
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const headers = await csrfHeaders(teacher)
  // a one-word label, a long one and a one-word label again
  const labels = ['cat', 'a long label that wraps inside the column ok', 'dog']
  const pictures: { mediaId: string; label: string }[] = []
  for (const [at, label] of labels.entries()) {
    const uploaded = await teacher.post('/api/teacher/media', {
      headers,
      multipart: { file: pngFile(`p${at}.png`) },
    })
    expect(uploaded.status()).toBe(201)
    pictures.push({
      mediaId: ((await uploaded.json()) as { id: string }).id,
      label,
    })
  }
  const parts = `/api/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/parts`
  const [part] = (await (await teacher.get(parts, { headers })).json()) as {
    id: string
  }[]
  const added = await teacher.post(`${parts}/${part.id}/items`, {
    headers,
    data: { type: 'label-pictures', payload: { mode: 'type', pictures } },
  })
  expect(added.status()).toBe(201)
  const { id } = (await added.json()) as { id: string }
  // under the default limit of 3 a wrong answer hides the marks and the right answers
  const unlimited = await teacher.delete(
    `${parts}/${part.id}/items/${id}/attempts`,
    {
      headers,
    },
  )
  expect(unlimited.status()).toBe(200)
  await teacher.dispose()

  // one right, one wrong and one blank picture, sent as the student
  const token = (await page.context().cookies()).find(
    (cookie) => cookie.name === 'XSRF-TOKEN',
  )!.value
  const sent = await page.request.put(
    `/api/student/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/items/${id}/answer`,
    {
      headers: { 'X-XSRF-TOKEN': token },
      data: { answer: ['cat', 'nope', null] },
    },
  )
  expect(sent.status()).toBe(200)

  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(lessonUrl(seed))
    const rowsList = page.getByRole('list', {
      name: en.items.labelPictures.result.perPicture,
    })
    await expect(rowsList.getByRole('listitem')).toHaveCount(3)
    await settle(page)
    const form = page.locator('main form').first()
    const word = (await resultBlock(form)
      .locator('p > span')
      .first()
      .boundingBox())!
    const probe = await page.evaluate(() => {
      const element = document.createElement('div')
      element.style.width = 'var(--thumbnail-width)'
      document.body.append(element)
      const wide = element.getBoundingClientRect().width
      element.remove()
      return wide
    })
    const list = (await rowsList.boundingBox())!
    const found = await rowsList.getByRole('listitem').evaluateAll((items) =>
      items.map((item) => {
        const body = item.children[1]
        const lines = [...body.children]
          .filter((line) => line.getBoundingClientRect().height > 1)
          .map((line) => {
            const box = line.getBoundingClientRect()
            return { x: box.x, y: box.y }
          })
        const frame = body
          .querySelector('img')!
          .parentElement!.getBoundingClientRect()
        return {
          lines,
          frame: { x: frame.x, width: frame.width, right: frame.right },
        }
      }),
    )
    // "Picture n", the thumbnail, "Your label" or "No label", and "Right answer" if wrong
    expect(found.map((row) => row.lines.length)).toEqual([3, 4, 4])
    for (const row of found) {
      for (const line of row.lines) {
        expect(Math.abs(line.x - word.x), `a line at ${width} px`).toBeLessThan(
          1,
        )
      }
      const ys = row.lines.map((line) => line.y)
      expect(ys).toEqual([...ys].sort((a, b) => a - b))
      expect(Math.abs(row.frame.x - word.x)).toBeLessThan(1)
      expect(row.frame.width).toBeLessThanOrEqual(probe + 0.5)
      expect(row.frame.right).toBeLessThanOrEqual(list.x + list.width + 0.5)
    }
    // the one-word labels give the same width as the long one: the token, never less
    for (const row of found) expect(row.frame.width).toBeCloseTo(probe, 0)
    await expectNoSideScroll(page, `result rows at ${width} px`)
  }
})
