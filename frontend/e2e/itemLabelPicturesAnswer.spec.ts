import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
  type Route,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import {
  chooseLanguage,
  csrfHeaders,
  loginContext,
  loginInUi,
  tabKey,
} from './accounts'
import { csrf } from './itemSetup'
import { settle } from './layout'
import { pngFile } from './pictureFiles'
import { openTeacherResults } from './photoAnswerSetup'
import {
  expectNoSideScroll,
  lessonUrl,
  colours,
  notHidden,
  putAnswer,
  resultBlock,
  seedStudent,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// The picture labels item on the student lesson page (web-item-label-pictures R5 in the type and
// pick modes, R6 in the drag mode) against the real backend: a teacher builds the course through
// the API and the page is logged in as the assigned student. The held and the refused requests
// are stubbed with `page.route` over the real page.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})
const runWidth = () => (phone ? 360 : 1280)

// An item of the type: its pictures are uploaded through the teacher's page.
const item = (
  mode: 'type' | 'pick' | 'drag',
  labels: string[],
  extraLabels: string[] = [],
): SeedItem => ({
  type: 'label-pictures',
  payload: async (page: Page) => {
    const pictures = []
    for (const [at, label] of labels.entries()) {
      const response = await page.request.post('/api/teacher/media', {
        headers: await csrf(page),
        multipart: { file: pngFile(`p${at}.png`) },
      })
      expect(response.status()).toBe(201)
      pictures.push({
        mediaId: ((await response.json()) as { id: string }).id,
        label,
      })
    }
    return { mode, pictures, ...(mode === 'type' ? {} : { extraLabels }) }
  },
})

async function seed(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  items: SeedItem[],
  width = runWidth(),
) {
  await page.setViewportSize({ width, height: 800 })
  return seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items }],
    },
  ])
}

const form = (page: Page, at = 0) => page.locator('main form').nth(at)
const sendButton = (page: Page, lang: Lang = 'en', at = 0) =>
  form(page, at).getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
// The focus target that wraps the result line (it takes focus when "Check" is gone, R4-S26).
const resultLine = (page: Page, at = 0) =>
  resultBlock(form(page, at)).locator(':scope > [tabindex="-1"]')
const previous = (page: Page, at = 0) =>
  form(page, at).getByText(en.studentLesson.previousResult)
const answerAgain = (page: Page, at = 0) =>
  form(page, at).getByRole('button', { name: /^Answer again/ })
const inputs = (page: Page, at = 0) => form(page, at).getByRole('textbox')
const selects = (page: Page, at = 0) => form(page, at).getByRole('combobox')
const resultWord = (page: Page, text: string, at = 0) =>
  form(page, at)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })

async function openLesson(page: Page, seeded: Seeded, lang: Lang = 'en') {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seeded.lessons[0].title,
  )
  await expect(sendButton(page, lang).first()).toBeVisible()
  await settle(page)
}

// Presses Check the way a keyboard user does (Safari does not focus a button on a click).
async function send(page: Page, lang: Lang = 'en', at = 0, key = 'Space') {
  await sendButton(page, lang, at).focus()
  await page.keyboard.press(key)
}

// The bodies of the answer PUTs, in order.
function sentBodies(page: Page) {
  const bodies: unknown[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/answer')) {
      bodies.push(request.postDataJSON())
    }
  })
  return bodies
}

const ANSWER_PUT = '**/api/student/courses/*/lessons/*/items/*/answer'

// The read of the stored answers that follows a 200; call it before the press.
const nextRead = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith('/answers'),
  )

// Holds every answer `PUT` until the returned function is called.
async function holdPut(page: Page) {
  await page.unroute(ANSWER_PUT)
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(ANSWER_PUT, async (route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    await gate
    return route.continue()
  })
  return release
}

const cat3 = ['cat', 'dog', 'Fox']

test('[web-item-label-pictures/R5-S2] Check sends one text per picture in the picture order and the result reads back, type and pick, with the edit after a right result', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('type', cat3),
    item('pick', cat3, ['bird']),
  ])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const gets: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET' && request.url().endsWith('/answers')) {
      gets.push(request.url())
    }
  })

  // the type item: " CAT ", "dog", "fox"; Tab visits the inputs in order, then Check
  const boxes = inputs(page)
  await boxes.nth(0).fill(' CAT ')
  await boxes.nth(1).fill('dog')
  await boxes.nth(2).fill('fox')
  await boxes.nth(0).focus()
  await page.keyboard.press(tabKey(browserName))
  await expect(boxes.nth(1)).toBeFocused()
  await page.keyboard.press(tabKey(browserName))
  await expect(boxes.nth(2)).toBeFocused()
  await page.keyboard.press(tabKey(browserName))
  await expect(sendButton(page, 'en', 0)).toBeFocused()
  await page.keyboard.press('Space')
  await expect(
    resultWord(page, en.studentLesson.result.correct, 0),
  ).toBeVisible()
  expect(bodies).toEqual([{ answer: [' CAT ', 'dog', 'fox'] }])
  expect(gets).toHaveLength(1) // each 200 is followed by one read
  // a right result has no "Check" (web-student-content R4-S21)
  await expect(sendButton(page, 'en', 0)).toHaveCount(0)
  await expect(previous(page, 0)).toHaveCount(0)

  // after a right result Tab goes from the inputs to "Answer again", and Enter sends nothing
  await boxes.nth(2).focus()
  await page.keyboard.press(tabKey(browserName))
  await expect(answerAgain(page, 0)).toBeFocused()
  await boxes.nth(1).focus()
  await page.keyboard.press('Enter')
  await page.waitForLoadState('networkidle')
  expect(bodies).toHaveLength(1)

  // the pick item
  const picks = selects(page, 1)
  for (const [at, text] of cat3.entries()) {
    await picks.nth(at).selectOption({ label: text })
  }
  await send(page, 'en', 1)
  await expect(
    resultWord(page, en.studentLesson.result.correct, 1),
  ).toBeVisible()
  expect(bodies).toEqual([
    { answer: [' CAT ', 'dog', 'fox'] },
    { answer: ['cat', 'dog', 'Fox'] },
  ])
  await expect(sendButton(page, 'en', 1)).toHaveCount(0)

  // an edit after the right result: "bird" for picture 3 brings "Check" back, marks the old
  // result as the previous answer and sends nothing by itself
  await picks.nth(2).selectOption({ label: 'bird' })
  await expect(sendButton(page, 'en', 1)).toBeVisible()
  await expect(previous(page, 1)).toBeVisible()
  expect(bodies).toHaveLength(2)
  await picks.nth(2).focus()
  await page.keyboard.press(tabKey(browserName))
  await expect(sendButton(page, 'en', 1)).toBeFocused()
  let read = nextRead(page)
  await page.keyboard.press('Space')
  await read
  // the right picture keeps its label on the server: still "Correct", and the choice differs
  await expect(sendButton(page, 'en', 1)).toBeEnabled()
  await expect(
    resultWord(page, en.studentLesson.result.correct, 1),
  ).toBeVisible()
  expect(bodies.at(-1)).toEqual({ answer: ['cat', 'dog', 'bird'] })
  await expect(previous(page, 1)).toBeVisible()

  // the type item: an edit brings "Check" back, and Enter in an input submits the form as
  // "Check" does, with focus staying in the input
  await boxes.nth(2).fill('x')
  await expect(sendButton(page, 'en', 0)).toBeVisible()
  await expect(previous(page, 0)).toBeVisible()
  await boxes.nth(1).focus()
  read = nextRead(page)
  await page.keyboard.press('Enter')
  await read
  await expect(sendButton(page, 'en', 0)).toBeEnabled()
  expect(bodies).toHaveLength(4)
  expect(bodies.at(-1)).toEqual({ answer: [' CAT ', 'dog', 'x'] })
  await expect(
    resultWord(page, en.studentLesson.result.correct, 0),
  ).toBeVisible()
  await expect(previous(page, 0)).toBeVisible()
  await expect(boxes.nth(1)).toBeFocused()
})

const refuse =
  (body: unknown, status = 400) =>
  async (route: Route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    return route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify(body),
    })
  }

const problem = (errors: { field: string; code: string }[]) => ({
  status: 400,
  code: 'VALIDATION_FAILED',
  errors,
})

test('[web-item-label-pictures/R5-S6] A 400 at a picture is shown at that picture, a 400 at the answer is the changed-item banner', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('type', cat3),
    item('pick', cat3, ['bird']),
  ])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  for (const [at, text] of ['cat', 'dog', 'Fox'].entries()) {
    await inputs(page, 0).nth(at).fill(text)
    await selects(page, 1).nth(at).selectOption({ label: text })
  }
  const invalid = en.items.labelPictures.unitErrors.invalid

  // pictures 1 and 3 are not valid, in both items
  await page.route(
    ANSWER_PUT,
    refuse(
      problem([
        { field: 'answer[0]', code: 'INVALID_FORMAT' },
        { field: 'answer[2]', code: 'INVALID_TYPE' },
      ]),
    ),
  )
  for (const [at, controls] of [
    [0, inputs(page, 0)],
    [1, selects(page, 1)],
  ] as const) {
    await send(page, 'en', at)
    await expect(controls.nth(0)).toHaveAttribute('aria-invalid', 'true')
    await expect(controls.nth(2)).toHaveAttribute('aria-invalid', 'true')
    await expect(controls.nth(1)).not.toHaveAttribute('aria-invalid', /.*/)
    await expect(controls.nth(0)).toBeFocused()
    await expect(form(page, at).getByText(invalid)).toHaveCount(2)
    await expect(controls.nth(0)).toHaveCSS(
      'border-top-color',
      await page.evaluate(() => {
        const probe = document.createElement('div')
        probe.style.color = 'var(--color-danger-text)'
        document.body.append(probe)
        const value = getComputedStyle(probe).color
        probe.remove()
        return value
      }),
    )
  }
  await expect(page.getByRole('alert')).toHaveCount(0)

  // a 400 at the answer alone is the banner and marks nothing
  await page.unroute(ANSWER_PUT)
  await page.route(
    ANSWER_PUT,
    refuse(problem([{ field: 'answer', code: 'TOO_SHORT' }])),
  )
  await send(page, 'en', 0)
  await expect(
    form(page, 0).getByText(en.studentLesson.answerInvalid),
  ).toBeVisible()
  await expect(form(page, 0).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(sendButton(page, 'en', 0)).toBeFocused()
  expect(bodies).toHaveLength(3)
})

test('[web-item-label-pictures/R5-S7] While the PUT is held the controls are disabled, one PUT is sent, and focus comes back as R4-S26 says after a wrong and after a right result, by the button and by Enter', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('type', cat3),
    item('pick', cat3, ['bird']),
  ])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  // one wrong label in each item: a picture once right stays right, so wrong comes first
  for (const [at, text] of ['cat', 'dog', 'bird'].entries()) {
    await selects(page, 1).nth(at).selectOption({ label: text })
  }
  for (const [at, text] of ['cat', 'dog', 'x'].entries()) {
    await inputs(page, 0).nth(at).fill(text)
  }
  const disabledOpacity = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.opacity = 'var(--opacity-disabled)'
    document.body.append(probe)
    const value = getComputedStyle(probe).opacity
    probe.remove()
    return value
  })
  // every control of the item is disabled while the request is held
  const expectDisabled = async (controls: Locator) => {
    for (const control of await controls.all()) {
      await expect(control).toBeDisabled()
      await expect(control).toHaveCSS('cursor', 'not-allowed')
      await expect(control).toHaveCSS('opacity', disabledOpacity)
    }
  }

  // A wrong result by the button (the pick item): the button reads "Checking…", and after the
  // request focus is back on "Check"
  let release = await holdPut(page)
  await send(page, 'en', 1)
  await expect(selects(page, 1).nth(0)).toBeDisabled()
  await expectDisabled(selects(page, 1))
  await expect(selects(page, 1).nth(1).locator('option:checked')).toHaveText(
    'dog',
  )
  await expect(form(page, 1).locator('button[type="submit"]')).toContainText(
    en.studentLesson.checking,
  )
  // one PUT only, held
  expect(bodies).toEqual([{ answer: ['cat', 'dog', 'bird'] }])
  release()
  await expect(selects(page, 1).nth(0)).toBeEnabled()
  await expect(resultWord(page, en.studentLesson.result.wrong, 1)).toBeVisible()
  await expect(sendButton(page, 'en', 1)).toBeFocused()
  expect(bodies).toHaveLength(1)

  // A right result by the button (the pick item, corrected): "Check" is gone and the result
  // line has focus
  await selects(page, 1).nth(2).selectOption({ label: 'Fox' })
  release = await holdPut(page)
  await send(page, 'en', 1)
  await expect(selects(page, 1).nth(0)).toBeDisabled()
  release()
  await expect(selects(page, 1).nth(0)).toBeEnabled()
  await expect(
    resultWord(page, en.studentLesson.result.correct, 1),
  ).toBeVisible()
  await expect(sendButton(page, 'en', 1)).toHaveCount(0)
  await expect(resultLine(page, 1)).toBeFocused()
  expect(bodies).toHaveLength(2)
  expect(bodies[1]).toEqual({ answer: ['cat', 'dog', 'Fox'] })

  // A wrong result by Enter in an input (the type item): focus is back on the input, "Check" shown
  release = await holdPut(page)
  await inputs(page, 0).nth(1).focus()
  await page.keyboard.press('Enter')
  await expectDisabled(inputs(page, 0))
  await expect(inputs(page, 0).nth(1)).toHaveValue('dog')
  release()
  await expect(inputs(page, 0).nth(1)).toBeEnabled()
  await expect(resultWord(page, en.studentLesson.result.wrong, 0)).toBeVisible()
  await expect(sendButton(page, 'en', 0)).toBeVisible()
  await expect(inputs(page, 0).nth(1)).toBeFocused()
  expect(bodies).toHaveLength(3)
  expect(bodies[2]).toEqual({ answer: ['cat', 'dog', 'x'] })

  // A right result by Enter (the type item, corrected): focus stays in the input
  await inputs(page, 0).nth(2).fill('Fox')
  await expect(sendButton(page, 'en', 0)).toBeVisible()
  release = await holdPut(page)
  await inputs(page, 0).nth(1).focus()
  await page.keyboard.press('Enter')
  await expectDisabled(inputs(page, 0))
  release()
  await expect(inputs(page, 0).nth(1)).toBeEnabled()
  await expect(
    resultWord(page, en.studentLesson.result.correct, 0),
  ).toBeVisible()
  await expect(sendButton(page, 'en', 0)).toHaveCount(0)
  await expect(inputs(page, 0).nth(1)).toBeFocused()
  expect(bodies).toHaveLength(4)
  expect(bodies[3]).toEqual({ answer: ['cat', 'dog', 'Fox'] })
})

// R8 and R9: captions and further answers.

test('[web-item-label-pictures/R8-S17] A further answer is correct for the student, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('type', ['ran', 'sat']),
  ])

  // the teacher adds the caption and the further answer in the editor
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher/)
  await page.goto(
    `/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}?item=${seeded.lessons[0].itemIds[0]}`,
  )
  const editor = page.getByRole('region', { name: en.items.editor.label })
  const first = editor
    .getByRole('group', { name: en.items.labelPictures.label })
    .locator(':scope > div > ol > li')
    .nth(0)
  await first
    .getByRole('textbox', {
      name: en.items.labelPictures.caption,
      exact: true,
    })
    .fill('What did she do?')
  await first
    .getByRole('button', {
      name: en.items.labelPictures.answers.addFor.replace('{{number}}', '1'),
      exact: true,
    })
    .click()
  await first
    .getByRole('textbox', {
      name: en.items.labelPictures.answers.item.replace('{{number}}', '1'),
      exact: true,
    })
    .fill('sprinted')
  await editor
    .getByRole('button', { name: en.items.editor.save, exact: true })
    .click()
  await expect(
    editor.getByText(en.items.editor.note.saved, { exact: true }),
  ).toBeVisible()

  // the student reads the caption and answers with the further answer
  await page.context().clearCookies()
  await loginInUi(page, seeded.student, /\/student$/)
  await openLesson(page, seeded)
  const caption = form(page).locator('figcaption')
  await expect(caption).toHaveText(['What did she do?'])
  const picture = (await form(page).locator('figure img').boundingBox())!
  const under = (await caption.boundingBox())!
  const control = (await inputs(page).nth(0).boundingBox())!
  expect(under.y).toBeGreaterThanOrEqual(picture.y + picture.height - 1)
  expect(under.y + under.height).toBeLessThanOrEqual(control.y)
  await inputs(page).nth(0).fill('sprinted')
  await inputs(page).nth(1).fill('sat')
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
})

// A caption of two short lines, one of 300 letters with no space and one of 300 characters.
const captionLines = ['Look here.', 'What is it?']
const captions = Array.from({ length: 12 }, (_, at) =>
  at === 0
    ? captionLines.join('\n')
    : at === 1
      ? 'z'.repeat(300)
      : `${at} ${'what did she do '.repeat(20)}`.slice(0, 300),
)
// Five accepted answers of 100 letters for each picture: its label and four further ones.
const accepted = (at: number) =>
  ['a', 'b', 'c', 'd', 'e'].map((letter) =>
    `${letter}${at}`.padEnd(100, letter),
  )

// A 12-picture item with a caption on each picture.
const captioned = (mode: 'type' | 'pick' | 'drag'): SeedItem => ({
  type: 'label-pictures',
  payload: async (page: Page) => {
    const pictures = []
    for (const [at, caption] of captions.entries()) {
      const response = await page.request.post('/api/teacher/media', {
        headers: await csrf(page),
        multipart: { file: pngFile(`p${at}.png`) },
      })
      expect(response.status()).toBe(201)
      const [label, ...otherAnswers] = accepted(at)
      pictures.push({
        mediaId: ((await response.json()) as { id: string }).id,
        label: mode === 'type' ? label : `label ${at}`,
        caption,
        ...(mode === 'type' ? { otherAnswers } : {}),
      })
    }
    return { mode, pictures }
  },
})

// The text of the element wraps inside the screen: nothing is cut or ended with an ellipsis.
async function expectWrapped(element: Locator) {
  const found = await element.evaluate((node) => {
    const box = node.getBoundingClientRect()
    const text = node.querySelector('span') ?? node
    return {
      left: box.left,
      right: box.right,
      cut: Math.max(
        node.scrollWidth - node.clientWidth,
        node.scrollHeight - node.clientHeight,
      ),
      wrap: getComputedStyle(text).overflowWrap,
      ellipsis: getComputedStyle(text).textOverflow,
    }
  })
  expect(found.left).toBeGreaterThanOrEqual(0)
  expect(found.right).toBeLessThanOrEqual(360)
  expect(found.cut).toBeLessThanOrEqual(0)
  expect(found.wrap).toBe('anywhere')
  expect(found.ellipsis).not.toBe('ellipsis')
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-label-pictures/R9-S3] Captions and answer lists fit 360 px, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [captioned('type'), captioned('pick'), captioned('drag')],
      360,
    )
    await putAnswer(
      page,
      seeded,
      0,
      seeded.lessons[0].itemIds[0],
      captions.map(() => 'x'),
    )
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)

    for (const at of [0, 1, 2]) {
      const shown = form(page, at).locator('figcaption')
      await expect(shown).toHaveCount(12)
      await expect(shown).toHaveText(captions, { useInnerText: true })
      for (const caption of await shown.all()) await expectWrapped(caption)
      // one column
      const lefts = await form(page, at)
        .locator('figure')
        .evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().left)),
        )
      expect(new Set(lefts).size).toBe(1)
      // the two lines of the first caption stand one under the other
      const [first, second] = await shown.nth(0).evaluate((node, texts) => {
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
        const text = walker.nextNode()!
        return texts.map((line) => {
          const start = text.textContent!.indexOf(line)
          const range = document.createRange()
          range.setStart(text, start)
          range.setEnd(text, start + line.length)
          const { top, bottom, left } = range.getBoundingClientRect()
          return { top, bottom, left }
        })
      }, captionLines)
      expect(second.top).toBeGreaterThanOrEqual(first.bottom - 1)
      expect(Math.abs(second.left - first.left)).toBeLessThan(1)
    }

    const rowsOfType = rowsList(page, lang).getByRole('listitem')
    await expect(rowsOfType).toHaveCount(12)
    for (const [at, row] of (await rowsOfType.all()).entries()) {
      const line = row.locator('p').filter({ hasText: accepted(at)[4] })
      // the whole list is there, the last answer included
      for (const answer of accepted(at))
        await expect(line).toContainText(answer)
      await expectWrapped(line)
    }
    await expectNoSideScroll(page, `${lang} captions and lists at 360`)
  })
}

// 12 pictures with labels of 100 letters, one with no space.
const longLabels = Array.from({ length: 12 }, (_, at) =>
  at === 4 ? 'q'.repeat(100) : `${at} ${'lorem '.repeat(20)}`.slice(0, 100),
)

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-label-pictures/R5-S9] The messages and Check fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [item('type', longLabels), item('pick', longLabels)],
        width,
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      // a text of 101 letters in the first box of the type item, nothing else
      await inputs(page, 0).nth(0).fill('a'.repeat(101))

      for (const at of [0, 1]) {
        await send(page, lang, at)
        const marked = form(page, at).locator('[aria-invalid="true"]')
        await expect(marked).toHaveCount(12)
        // the messages stand under their pictures, wrap and are not clipped
        const messages = form(page, at).locator('p[id$="-error"]')
        await expect(messages).toHaveCount(12)
        const fit = await messages.evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect()
            return {
              left: box.left,
              right: box.right,
              clipped: node.scrollWidth > node.clientWidth,
              wrap: getComputedStyle(node).overflowWrap,
            }
          }),
        )
        for (const line of fit) {
          expect(line.right).toBeLessThanOrEqual(width)
          expect(line.left).toBeGreaterThanOrEqual(0)
          expect(line.clipped).toBe(false)
          expect(line.wrap).toBe('anywhere')
        }
        await expectNoSideScroll(page, `${width} ${lang} item ${at}`)
        // the pictures stand in one column
        const lefts = await form(page, at)
          .locator('li img')
          .evaluateAll((nodes) =>
            nodes.map((node) => Math.round(node.getBoundingClientRect().left)),
          )
        expect(new Set(lefts).size).toBe(1)

        // focus is on the first marked control, clear of the tab bar, its ring clear of the
        // message
        const first = marked.first()
        await expect(first).toBeFocused()
        await expect.poll(() => notHidden(first)).toBe(true)
        const bar = (await page
          .getByRole('navigation', { name: t.rail.label })
          .boundingBox())!
        const firstBox = (await first.boundingBox())!
        expect(firstBox.y + firstBox.height / 2).toBeLessThanOrEqual(bar.y)
        const ring = await first.evaluate((el) => {
          const style = getComputedStyle(el)
          return (
            parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          )
        })
        const messageBox = (await messages.first().boundingBox())!
        expect(firstBox.y + firstBox.height + ring).toBeLessThanOrEqual(
          messageBox.y + 0.5,
        )

        // and Check is full width and not hidden when focused
        const button = sendButton(page, lang, at)
        await button.focus()
        await expect.poll(() => notHidden(button)).toBe(true)
        const sendBox = (await button.boundingBox())!
        expect(sendBox.width).toBeCloseTo(
          (await form(page, at).boundingBox())!.width,
          0,
        )
        expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(bar.y + 1)
      }
    })
  }
}

// R6: the drag mode.

const view = (lang: Lang) => copy(lang).items.labelPictures.view
const bank = (page: Page, lang: Lang = 'en', at = 0) =>
  form(page, at).getByRole('list', { name: view(lang).bankName })
const bankLabel = (page: Page, text: string, lang: Lang = 'en', at = 0) =>
  bank(page, lang, at).getByRole('button', { name: text, exact: true })
const putHere = (page: Page, number: number, lang: Lang = 'en', at = 0) =>
  form(page, at).getByRole('button', {
    name: view(lang).targetFor.replace('{{number}}', String(number)),
    exact: true,
  })
const placedOn = (
  page: Page,
  text: string,
  number: number,
  lang: Lang = 'en',
  at = 0,
) =>
  form(page, at).getByRole('button', {
    name: view(lang)
      .placedFor.replace('{{label}}', () => text)
      .replace('{{number}}', String(number)),
    exact: true,
  })
const cellGroup = (page: Page, number: number, lang: Lang = 'en', at = 0) =>
  form(page, at).getByRole('group', {
    name: view(lang).answer.replace('{{number}}', String(number)),
    exact: true,
  })
const startAgain = (page: Page, lang: Lang = 'en', at = 0) =>
  form(page, at).getByRole('button', { name: view(lang).startAgain })

// Places a label by keys: select it, then press "Put here" of the picture.
async function place(
  page: Page,
  text: string,
  number: number,
  lang: Lang = 'en',
  at = 0,
) {
  await bankLabel(page, text, lang, at).focus()
  await page.keyboard.press('Space')
  await putHere(page, number, lang, at).focus()
  await page.keyboard.press('Space')
}

test('[web-item-label-pictures/R6-S7] A drag answer is placed by keyboard, sent and read back after two reloads, an edit after the right result brings Check back, a refused Check marks the group', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  const seeded = await seed(page, playwright, baseURL, [
    item('drag', cat3, ['bird']),
  ])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  await place(page, 'cat', 1)
  await place(page, 'dog', 2)
  await place(page, 'Fox', 3)
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  expect(bodies).toEqual([{ answer: ['cat', 'dog', 'Fox'] }])
  // a right result has no "Check"
  await expect(sendButton(page)).toHaveCount(0)

  for (const reload of [1, 2]) {
    await page.reload()
    await expect(answerAgain(page)).toBeVisible()
    await settle(page)
    for (const [at, text] of cat3.entries()) {
      await expect(placedOn(page, text, at + 1)).toBeVisible()
    }
    await expect(bank(page).getByRole('button')).toHaveText(['bird'])
    await expect(startAgain(page)).toBeEnabled()
    await expect(
      resultWord(page, en.studentLesson.result.correct),
    ).toBeVisible()
    await expect(sendButton(page)).toHaveCount(0)
    expect(reload).toBeGreaterThan(0)
  }
  expect(bodies).toHaveLength(1)

  // taking "Fox" back brings "Check" back and marks the result as the previous answer;
  // placing it again hides both with no request
  await placedOn(page, 'Fox', 3).click()
  await expect(sendButton(page)).toBeVisible()
  await expect(previous(page)).toBeVisible()
  await place(page, 'Fox', 3)
  await expect(sendButton(page)).toHaveCount(0)
  await expect(previous(page)).toHaveCount(0)
  expect(bodies).toHaveLength(1)

  // "dog" and "Fox" taken back, "Check" with only "cat" placed marks pictures 2 and 3 and
  // sends nothing
  await placedOn(page, 'dog', 2).click()
  await placedOn(page, 'Fox', 3).click()
  await send(page)
  await expect(cellGroup(page, 2)).toBeFocused()
  await expect(cellGroup(page, 2)).toHaveAttribute('aria-invalid', 'true')
  await expect(cellGroup(page, 3)).toHaveAttribute('aria-invalid', 'true')
  await expect(cellGroup(page, 1)).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(
    form(page).getByText(en.items.labelPictures.unitErrors.REQUIRED),
  ).toHaveCount(2)
  expect(bodies).toHaveLength(1)

  // placing the wrong "bird" on picture 3 (and "dog" on 2) and pressing "Check" reads
  // "Correct", as the right picture keeps its label on the server
  await place(page, 'dog', 2)
  await place(page, 'bird', 3)
  const read = nextRead(page)
  await send(page)
  await read
  await expect(sendButton(page)).toBeEnabled()
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  expect(bodies.at(-1)).toEqual({ answer: ['cat', 'dog', 'bird'] })
  await expect(placedOn(page, 'bird', 3)).toBeVisible()
  await expect(previous(page)).toBeVisible()
})

test('[web-item-label-pictures/R6-S4] A stubbed 400 at answer[1] marks picture 2 and a 400 at the answer is the banner, drag', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('drag', cat3, ['bird']),
  ])
  await openLesson(page, seeded)
  await place(page, 'cat', 1)
  await place(page, 'dog', 2)
  await place(page, 'Fox', 3)
  await page.route(
    ANSWER_PUT,
    refuse(problem([{ field: 'answer[1]', code: 'INVALID_FORMAT' }])),
  )
  await send(page)
  await expect(cellGroup(page, 2)).toBeFocused()
  await expect(cellGroup(page, 2)).toHaveAttribute('aria-invalid', 'true')
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(1)
  await expect(
    form(page).getByText(en.items.labelPictures.unitErrors.invalid),
  ).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  // taking the label back clears the mark
  await placedOn(page, 'dog', 2).click()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)

  await page.unroute(ANSWER_PUT)
  await page.route(
    ANSWER_PUT,
    refuse(problem([{ field: 'answer', code: 'TOO_SHORT' }])),
  )
  await place(page, 'dog', 2)
  await send(page)
  await expect(
    form(page).getByText(en.studentLesson.answerInvalid),
  ).toBeVisible()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
})

test('[web-item-label-pictures/R6-S5] While the PUT is held every drag control is disabled, the selection is kept and focus comes back as R4-S26 says after a right and after a wrong result', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('drag', cat3, ['bird', 'cow']),
    item('drag', cat3, ['bird', 'cow']),
  ])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const disabledOpacity = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.opacity = 'var(--opacity-disabled)'
    document.body.append(probe)
    const value = getComputedStyle(probe).opacity
    probe.remove()
    return value
  })

  // the first item is right, the second wrong ("bird" on picture 3); "cow" is selected
  for (const [at, last] of [
    [0, 'Fox'],
    [1, 'bird'],
  ] as const) {
    await place(page, 'cat', 1, 'en', at)
    await place(page, 'dog', 2, 'en', at)
    await place(page, last, 3, 'en', at)
    await bankLabel(page, 'cow', 'en', at).click()
    const release = await holdPut(page)
    await send(page, 'en', at)
    const buttons = form(page, at)
      .locator('button')
      .filter({ hasNot: page.locator('[type="submit"]') })
    await expect(placedOn(page, 'cat', 1, 'en', at)).toBeDisabled()
    for (const control of await buttons.all()) {
      await expect(control).toBeDisabled()
      await expect(control).toHaveCSS('cursor', 'not-allowed')
      await expect(control).toHaveCSS('opacity', disabledOpacity)
    }
    await expect(form(page, at).locator('button[type="submit"]')).toContainText(
      en.studentLesson.checking,
    )
    await expect(bankLabel(page, 'cow', 'en', at)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(placedOn(page, 'dog', 2, 'en', at)).toBeVisible()
    expect(bodies).toHaveLength(at + 1)
    expect(bodies[at]).toEqual({ answer: ['cat', 'dog', last] })
    release()
    await expect(placedOn(page, 'cat', 1, 'en', at)).toBeEnabled()
    if (at === 0) {
      // a right result: "Check" is gone and the result line has focus
      await expect(
        resultWord(page, en.studentLesson.result.correct, at),
      ).toBeVisible()
      await expect(sendButton(page, 'en', at)).toHaveCount(0)
      await expect(resultLine(page, at)).toBeFocused()
    } else {
      // a wrong result: "Check" is back with focus
      await expect(
        resultWord(page, en.studentLesson.result.wrong, at),
      ).toBeVisible()
      await expect(sendButton(page, 'en', at)).toBeFocused()
    }
    await expect(bankLabel(page, 'cow', 'en', at)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(bodies).toHaveLength(at + 1)
  }
})

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-label-pictures/R6-S8] The drag mode and its marks fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [item('drag', longLabels)],
        width,
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const t = copy(lang)

      await send(page, lang)
      const marked = form(page).locator('[aria-invalid="true"]')
      await expect(marked).toHaveCount(12)
      await expectNoSideScroll(page, `${width} ${lang} marked`)
      // every marked cell keeps its edge and message inside the page
      const boxes = await marked.evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect()
          const message = document.getElementById(
            node.getAttribute('aria-describedby') ?? '',
          )!
          const text = message.getBoundingClientRect()
          return {
            left: box.left,
            right: box.right,
            textRight: text.right,
            clipped: message.scrollWidth > message.clientWidth,
            wrap: getComputedStyle(message).overflowWrap,
          }
        }),
      )
      for (const box of boxes) {
        expect(box.left).toBeGreaterThanOrEqual(0)
        expect(box.right).toBeLessThanOrEqual(width)
        expect(box.textRight).toBeLessThanOrEqual(width)
        expect(box.clipped).toBe(false)
        expect(box.wrap).toBe('anywhere')
      }
      // the labels wrap whole
      const labels = await bank(page, lang)
        .getByRole('button')
        .evaluateAll((nodes) =>
          nodes.map((node) => ({
            right: node.getBoundingClientRect().right,
            clipped: node.scrollWidth > node.clientWidth,
          })),
        )
      for (const one of labels) {
        expect(one.right).toBeLessThanOrEqual(width)
        expect(one.clipped).toBe(false)
      }
      const first = cellGroup(page, 1, lang)
      await expect(first).toBeFocused()
      await expect.poll(() => notHidden(first)).toBe(true)

      // select the unbroken long label by tap and put it on the first marked picture
      await bankLabel(page, longLabels[4], lang).click()
      await putHere(page, 1, lang).click()
      await expect(cellGroup(page, 1, lang)).not.toHaveAttribute(
        'aria-invalid',
        /.*/,
      )
      await expect(marked).toHaveCount(11)
      // focus went to a label of the list, the one that took its place (R6-S6; the pool is shuffled)
      await expect(bank(page, lang).locator(':focus')).toHaveCount(1)
      await expectNoSideScroll(page, `${width} ${lang} placed`)

      // "Check" is full width and not hidden when focused
      const button = sendButton(page, lang)
      await button.focus()
      await expect.poll(() => notHidden(button)).toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: t.rail.label })
        .boundingBox())!
      const sendBox = (await button.boundingBox())!
      expect(sendBox.width).toBeCloseTo(
        (await form(page).boundingBox())!.width,
        0,
      )
      expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(bar.y + 1)
    })
  }
}

// R7: the stored answer and its result.

const perPicture = (lang: Lang = 'en') =>
  copy(lang).items.labelPictures.result.perPicture
const rowsList = (page: Page, lang: Lang = 'en', at = 0) =>
  form(page, at).getByRole('list', { name: perPicture(lang) })
const rowTexts = (page: Page, lang: Lang = 'en', at = 0) =>
  rowsList(page, lang, at)
    .getByRole('listitem')
    .evaluateAll((rows) => rows.map((row) => row.textContent))

// A stored answer that holds a `null`, as only another API client can leave.
async function putRaw(
  page: Page,
  seeded: Seeded,
  itemIndex: number,
  answer: (string | null)[],
) {
  const response = await page.request.put(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/items/${seeded.lessons[0].itemIds[itemIndex]}/answer`,
    { headers: await csrf(page), data: { answer } },
  )
  expect(response.status(), 'sending an answer').toBe(200)
}

// The teacher changes the payload of an item of the lesson through the API (the page stays
// logged in as the student).
async function teacherEdit(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seeded: Seeded,
  itemIndex: number,
  change: (payload: Record<string, unknown>) => void,
) {
  const context = await loginContext(
    playwright,
    baseURL,
    seeded.teacher.email,
    seeded.teacher.password,
  )
  const base = `/api/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/parts`
  const parts = (await (
    await context.get(base, { headers: { Accept: ACCEPT } })
  ).json()) as { id: string }[]
  const items = (await (
    await context.get(`${base}/${parts[0].id}/items`, {
      headers: { Accept: ACCEPT },
    })
  ).json()) as {
    id: string
    title: string | null
    version: number
    payload: Record<string, unknown>
  }[]
  const one = items.find(
    (found) => found.id === seeded.lessons[0].itemIds[itemIndex],
  )!
  change(one.payload)
  const edited = await context.patch(`${base}/${parts[0].id}/items/${one.id}`, {
    headers: await csrfHeaders(context),
    data: { version: one.version, title: one.title, payload: one.payload },
  })
  expect(edited.status(), 'the teacher edits the item').toBe(200)
  await context.dispose()
}

const ROWS_WRONG = [
  'CorrectPicture 1Your label: cat',
  'CorrectPicture 2Your label: dog',
  'Not correctPicture 3Your label: birdRight answer: Fox',
]

test('[web-item-label-pictures/R7-S5] A reload shows the stored labels in every mode and the result, twice, and a Check without a change sends the stored answer, a stored right answer has no Check', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('type', cat3),
    item('pick', cat3, ['bird']),
    item('drag', cat3, ['bird']),
    item('type', cat3),
    item('type', cat3),
  ])
  const ids = seeded.lessons[0].itemIds
  for (const at of [0, 1, 2]) {
    await putAnswer(page, seeded, 0, ids[at], ['cat', 'dog', 'bird'])
  }
  // the fifth item holds a right answer
  await putAnswer(page, seeded, 0, ids[4], cat3)
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  for (const visit of [1, 2]) {
    if (visit > 1) {
      await page.reload()
      await expect(sendButton(page).first()).toBeVisible()
      await settle(page)
    }
    for (const [at, text] of ['cat', 'dog', 'bird'].entries()) {
      await expect(inputs(page, 0).nth(at)).toHaveValue(text)
      await expect(
        selects(page, 1).nth(at).locator('option:checked'),
      ).toHaveText(text)
      await expect(placedOn(page, text, at + 1, 'en', 2)).toBeVisible()
    }
    // the drag pool holds the rest, whatever order the backend gave it
    await expect(bank(page, 'en', 2).getByRole('button')).toHaveText(['Fox'])
    await expect(startAgain(page, 'en', 2)).toBeEnabled()
    for (const at of [0, 1, 2]) {
      expect(
        await rowTexts(page, 'en', at),
        `visit ${visit}, item ${at}`,
      ).toEqual(ROWS_WRONG)
      await expect(
        rowsList(page, 'en', at).locator('button, a, [tabindex]'),
      ).toHaveCount(0)
      await expect(
        resultWord(page, en.studentLesson.result.wrong, at),
      ).toBeVisible()
    }
    // the unanswered item is empty and shows no result
    for (const box of await inputs(page, 3).all())
      await expect(box).toHaveValue('')
    await expect(rowsList(page, 'en', 3)).toHaveCount(0)
    await expect(resultBlock(form(page, 3))).toHaveCount(0)
    // the stored right answer shows no "Check", and "Answer again" is its only control after the rows
    await expect(
      resultWord(page, en.studentLesson.result.correct, 4),
    ).toBeVisible()
    await expect(sendButton(page, 'en', 4)).toHaveCount(0)
    await expect(answerAgain(page, 4)).toBeVisible()
    // and "Check" stays on the wrong ones
    for (const at of [0, 1, 2]) {
      await expect(sendButton(page, 'en', at)).toBeVisible()
    }
  }
  expect(bodies).toEqual([])

  // "Check" without a change sends the stored answer again, once
  await send(page, 'en', 0)
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies[0]).toEqual({ answer: ['cat', 'dog', 'bird'] })
  await expect(resultWord(page, en.studentLesson.result.wrong, 0)).toBeVisible()
  expect(bodies).toHaveLength(1)
})

test('[web-item-label-pictures/R7-S6] After the teacher edits the item the note and no rows stand, a gone label shows as unlabelled and a changed picture count is fitted', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('pick', cat3, ['bird']),
    item('drag', cat3, ['bird']),
    item('type', cat3),
  ])
  const ids = seeded.lessons[0].itemIds
  for (const at of [0, 1, 2]) {
    await putAnswer(page, seeded, 0, ids[at], cat3)
  }
  const rename = (payload: Record<string, unknown>) => {
    const pictures = payload.pictures as { label: string }[]
    pictures[1].label = 'pup'
  }
  await teacherEdit(playwright, baseURL, seeded, 0, rename)
  await teacherEdit(playwright, baseURL, seeded, 1, rename)
  await teacherEdit(playwright, baseURL, seeded, 2, (payload) => {
    ;(payload.pictures as unknown[]).pop()
  })
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const note = (at: number) =>
    form(page, at).getByText(en.studentLesson.itemChanged)
  for (const at of [0, 1, 2]) {
    await expect(note(at)).toBeVisible()
    await expect(rowsList(page, 'en', at)).toHaveCount(0)
    await expect(
      resultWord(page, en.studentLesson.result.correct, at),
    ).toBeVisible()
    // the mount report changes the value with no student edit: only the note stands
    await expect(previous(page, at)).toHaveCount(0)
    // a changed item keeps "Check" (web-student-content R4-S23)
    await expect(sendButton(page, 'en', at)).toBeVisible()
  }

  // pick: picture 2 shows "Choose", the others keep their labels, and Check marks picture 2
  await expect(selects(page, 0).nth(1).locator('option:checked')).toHaveText(
    en.items.labelPictures.view.choose,
  )
  await expect(selects(page, 0).nth(0).locator('option:checked')).toHaveText(
    'cat',
  )
  await expect(selects(page, 0).nth(2).locator('option:checked')).toHaveText(
    'Fox',
  )
  await expect(form(page, 0).locator('[aria-invalid="true"]')).toHaveCount(0)
  await send(page, 'en', 0)
  await expect(selects(page, 0).nth(1)).toBeFocused()
  await expect(selects(page, 0).nth(1)).toHaveAttribute('aria-invalid', 'true')
  await expect(
    form(page, 0).getByText(en.items.labelPictures.unitErrors.REQUIRED),
  ).toHaveCount(1)

  // drag: "dog" is gone from the pool, so picture 2 is empty and its group is marked
  await expect(placedOn(page, 'cat', 1, 'en', 1)).toBeVisible()
  await expect(placedOn(page, 'Fox', 3, 'en', 1)).toBeVisible()
  await expect(placedOn(page, 'dog', 2, 'en', 1)).toHaveCount(0)
  await send(page, 'en', 1)
  await expect(cellGroup(page, 2, 'en', 1)).toBeFocused()
  await expect(cellGroup(page, 2, 'en', 1)).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  expect(bodies).toEqual([])

  // type: the picture was removed, the answer is cut to two, and the next Check is accepted
  await expect(inputs(page, 2)).toHaveCount(2)
  await send(page, 'en', 2)
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies[0]).toEqual({ answer: ['cat', 'dog'] })
  await expect(
    form(page, 2).getByText(en.studentLesson.itemChanged),
  ).toHaveCount(0)
  await expect(rowsList(page, 'en', 2).getByRole('listitem')).toHaveCount(2)
  // the cut answer is right: no "Check" and no previous-answer line
  await expect(sendButton(page, 'en', 2)).toHaveCount(0)
  await expect(previous(page, 2)).toHaveCount(0)
})

test("[web-item-label-pictures/R7-S7] The teacher's results page shows the same rows with no View, in Russian, against the real backend", async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'desktop-chromium only')
  const seeded = await seed(page, playwright, baseURL, [
    item('pick', cat3, ['bird']),
  ])
  await chooseLanguage(page, 'ru')
  await putRaw(page, seeded, 0, ['cat', null, 'bird'])
  await openTeacherResults(page, seeded, 'ru')

  const t = ru.items.labelPictures.result
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: ru.items.types.labelPictures.full,
    }),
  ).toBeVisible()
  const list = page.getByRole('list', { name: t.perPicture })
  await expect(list.getByRole('listitem')).toHaveCount(3)
  expect(
    await list
      .getByRole('listitem')
      .evaluateAll((rows) => rows.map((row) => row.textContent)),
  ).toEqual([
    `${ru.studentLesson.result.correct}Картинка 1${t.yourLabel.replace('{{label}}', 'cat')}`,
    `${ru.studentLesson.result.wrong}Картинка 2${t.noLabel}${t.rightAnswer.replace('{{answer}}', 'dog')}`,
    `${ru.studentLesson.result.wrong}Картинка 3${t.yourLabel.replace('{{label}}', 'bird')}${t.rightAnswer.replace('{{answer}}', 'Fox')}`,
  ])
  await expect(
    page.locator('main > *').getByText(ru.studentLesson.result.wrong).first(),
  ).toBeVisible()
  // the content language of the course is English: the label spans say so
  await expect(list.locator('span[lang="en"]')).toHaveText([
    'cat',
    'dog',
    'bird',
    'Fox',
  ])
  // no View: no field, no select, no label list
  await expect(page.locator('main input, main select, main form')).toHaveCount(
    0,
  )
  // the thumbnails come from the teacher's session
  await expect
    .poll(() =>
      list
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
  await expectNoSideScroll(page, 'teacher results')
})

// The width a token gives (a probe element on the page).
const tokenWidth = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement('div')
    probe.style.width = `var(${name})`
    document.body.append(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    return width
  }, token)

test('[web-item-label-pictures/R7-S4] A held picture keeps its frame, a failed one still reads, every line starts at the result word, and the result block of another type has no containment', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    item('type', [
      'cat',
      'a long label that wraps inside the column ok',
      'dog',
    ]),
    colours,
  ])
  const ids = seeded.lessons[0].itemIds
  await putRaw(page, seeded, 0, ['cat', 'nope', null])
  await putAnswer(page, seeded, 0, ids[1], ['cat', 'dog', 'mat'])
  // the files of the three pictures
  const lesson = (await (
    await page.request.get(
      `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}`,
      { headers: { Accept: ACCEPT } },
    )
  ).json()) as {
    parts: { items: { content: { pictures: { url: string }[] } }[] }[]
  }
  const urls = lesson.parts[0].items[0].content.pictures.map(
    (picture) => picture.url,
  )
  expect(urls).toHaveLength(3)
  // picture 1 is held, picture 2 fails, picture 3 loads
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(`**${urls[0]}`, async (route) => {
    await gate
    return route.continue()
  })
  await page.route(`**${urls[1]}`, (route) => route.fulfill({ status: 404 }))
  await page.goto(lessonUrl(seeded))
  await expect(rowsList(page).getByRole('listitem')).toHaveCount(3)
  await settle(page)

  const rows = rowsList(page).getByRole('listitem')
  const frameOf = (at: number) => rows.nth(at).locator('[class*="_frame_"]')
  const measure = () =>
    rows.evaluateAll((all) =>
      all.map((row) => {
        const box = row
          .querySelector('[class*="_frame_"]')!
          .getBoundingClientRect()
        return { width: box.width, height: box.height }
      }),
    )
  const token = await tokenWidth(page, '--thumbnail-width')
  const held = await measure()
  // the held and the failed frames stand in the 4:3 frame, the token wide, with an icon
  for (const at of [0, 1]) {
    expect(held[at].width).toBeCloseTo(token, 0)
    expect(held[at].height).toBeCloseTo((token * 3) / 4, 0)
    await expect(frameOf(at).locator('svg').first()).toBeVisible()
  }
  await expect(rows.nth(1)).toContainText(
    en.items.labelPictures.view.loadFailed,
  )
  // the failed row still reads
  await expect(rows.nth(1)).toContainText('Picture 2')
  await expect(rows.nth(1)).toContainText('Your label: nope')
  await expect(rows.nth(1)).toContainText('Right answer: a long label')
  await expect(rows.nth(0)).not.toContainText(
    en.items.labelPictures.view.loadFailed,
  )

  // every line of every row starts at the x of the word of the item result line
  const word = (await resultBlock(form(page, 0))
    .locator('p > span')
    .first()
    .boundingBox())!
  const starts = await rows.evaluateAll((all) =>
    all.map((row) =>
      [...row.children[1].children]
        .filter((line) => line.getBoundingClientRect().height > 1)
        .map((line) => line.getBoundingClientRect().x),
    ),
  )
  for (const xs of starts) {
    for (const x of xs) expect(Math.abs(x - word.x)).toBeLessThan(1)
  }

  // the held request succeeds: the image shows and the frame keeps its size
  release()
  await expect(rows.nth(0).locator('img').first()).toBeVisible()
  await expect
    .poll(async () =>
      rows
        .nth(0)
        .locator('img')
        .first()
        .evaluate(
          (img) =>
            (img as HTMLImageElement).complete &&
            (img as HTMLImageElement).naturalWidth > 0,
        ),
    )
    .toBe(true)
  const after = await measure()
  expect(after[0].width).toBeCloseTo(held[0].width, 1)
  expect(after[0].height).toBeCloseTo(held[0].height, 1)
  await expect(rows.nth(0).locator('img').first()).toHaveAttribute(
    'loading',
    'lazy',
  )

  // the result block of another type has no containment anywhere in it
  const other = resultBlock(form(page, 1))
  const containers = await other.evaluate((block) =>
    [block, ...block.querySelectorAll('*')]
      .map((node) => getComputedStyle(node).containerType)
      .filter((type) => type !== 'normal'),
  )
  expect(containers).toEqual([])
  // nor on the rows of this item
  expect(
    await rowsList(page).evaluate((list) =>
      [list, ...list.querySelectorAll('*')]
        .map((node) => getComputedStyle(node).containerType)
        .filter((type) => type !== 'normal'),
    ),
  ).toEqual([])

  // and nor the rows of another type, where they are still shown: the teacher's results page
  await openTeacherResults(page, seeded)
  const gapRows = page.getByRole('list', {
    name: en.items.gapFill.result.perGap,
  })
  await expect(gapRows.getByRole('listitem')).toHaveCount(3)
  expect(
    await gapRows.evaluate((list) =>
      [list, ...list.querySelectorAll('*')]
        .map((node) => getComputedStyle(node).containerType)
        .filter((type) => type !== 'normal'),
    ),
  ).toEqual([])
})

const lines = (lang: Lang) =>
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((at) =>
    at === 7
      ? 'z'.repeat(100)
      : `${at} ${lang === 'ru' ? 'ipsum ' : 'dolor '}`.repeat(20).slice(0, 100),
  )

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-label-pictures/R7-S10] The rows fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [item('type', longLabels)],
        width,
      )
      await putAnswer(
        page,
        seeded,
        0,
        seeded.lessons[0].itemIds[0],
        lines(lang),
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await page.goto(lessonUrl(seeded))
      const list = rowsList(page, lang)
      await expect(list.getByRole('listitem')).toHaveCount(12)
      await settle(page)
      const t = copy(lang)
      await expectNoSideScroll(page, `${width} ${lang} rows`)
      await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

      const group = await tokenWidth(page, '--space-group')
      const adjacent = await tokenWidth(page, '--space-adjacent')
      const found = await list.evaluate((ol) => {
        const own = ol.getBoundingClientRect()
        const gap = parseFloat(getComputedStyle(ol).rowGap)
        const items = [...ol.children]
        return {
          gap,
          right: own.right,
          rows: items.map((row, at) => {
            const box = row.getBoundingClientRect()
            const body = row.children[1]
            const blocks = [...body.children]
              .filter((line) => line.getBoundingClientRect().height > 1)
              .map((line) => {
                const lineBox = line.getBoundingClientRect()
                return {
                  top: lineBox.top,
                  bottom: lineBox.bottom,
                  right: lineBox.right,
                  hasImage: line.querySelector('img') !== null,
                  clipped: line.scrollWidth > line.clientWidth + 1,
                  wrap: getComputedStyle(line.querySelector('span') ?? line)
                    .overflowWrap,
                  text: line.textContent,
                }
              })
            const next = items[at + 1]?.getBoundingClientRect()
            return {
              blocks,
              below: next ? next.top - box.bottom : null,
            }
          }),
        }
      })
      expect(found.gap).toBeCloseTo(group, 1)
      for (const row of found.rows) {
        if (row.below !== null) expect(row.below).toBeCloseTo(group, 0)
        // "Picture n", the thumbnail, "Your label" and "Right answer", in that order
        expect(row.blocks).toHaveLength(4)
        expect(row.blocks.map((block) => block.hasImage)).toEqual([
          false,
          true,
          false,
          false,
        ])
        for (let at = 1; at < row.blocks.length; at += 1) {
          const gap = row.blocks[at].top - row.blocks[at - 1].bottom
          expect(gap).toBeLessThanOrEqual(adjacent + 0.5)
        }
        for (const block of row.blocks) {
          expect(block.right).toBeLessThanOrEqual(width)
          expect(block.clipped).toBe(false)
        }
        for (const block of row.blocks.slice(2)) {
          expect(block.wrap).toBe('anywhere')
        }
        expect(row.blocks[2].text).toContain(
          lang === 'ru' ? 'Ваша подпись' : 'Your label',
        )
        expect(row.blocks[3].text).toContain(
          lang === 'ru' ? 'Правильный ответ' : 'Right answer',
        )
      }
      // the item result wraps whole and stays inside the column
      const result = resultWord(page, t.studentLesson.result.wrong)
      const resultBox = (await result.boundingBox())!
      expect(resultBox.x + resultBox.width).toBeLessThanOrEqual(width)
      expect(
        await result.evaluate((node) => node.getClientRects().length),
      ).toBe(1)
      // the unbroken 100-letter text is inside the screen
      await expect(list.getByText('z'.repeat(100)).first()).toBeVisible()
    })
  }
}
