import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { installFakeMic } from './fakeRecorder'
import { holdRequest } from './hold'
import { settle, stableBox } from './layout'
import { pngFile } from './pictureFiles'
import {
  gapSegment,
  lessonUrl,
  putAnswer,
  putTextAnswer,
  resultBlock,
  seedStudent,
  teacherReview,
  textSegment,
  traceCalls,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// The submit button after a right answer: hidden, back on an edit, and where focus goes when
// it goes (web-student-content R4, R5).

type Playwright = PlaywrightWorkerArgs['playwright']

const ANSWER_PUT = '**/api/student/courses/*/lessons/*/items/*/answer'
const ANSWERS = '**/api/student/courses/*/lessons/*/answers'

const oneGap: SeedItem = {
  type: 'gap-fill',
  title: 'One',
  payload: { segments: [textSegment('I '), gapSegment('go')] },
}
const essay: SeedItem = {
  type: 'free-text',
  title: 'Your day',
  payload: { prompt: 'Describe your day.', minLength: 5, maxLength: 500 },
}
const photo: SeedItem = {
  type: 'photo-answer',
  title: 'Notebook',
  payload: { prompt: 'Photograph your notebook.', maxPhotos: 3 },
}
const voice: SeedItem = {
  type: 'voice-recording',
  title: 'Room',
  payload: { prompt: 'Describe your room.', timeLimitSeconds: 60 },
}

async function seed(
  page: Page,
  playwright: Playwright,
  baseURL: string | undefined,
  items: SeedItem[] = [oneGap],
) {
  return seedStudent(
    page,
    playwright,
    baseURL,
    [{ title: 'Greetings', open: true, parts: [{ title: 'Warm-up', items }] }],
    { targetLanguage: 'en' },
  )
}

async function open(page: Page, seeded: Seeded) {
  await page.goto(lessonUrl(seeded))
  await expect(page.locator('form').first()).toBeVisible()
  await expect(
    page.locator('main form :is(input, textarea, button)').first(),
  ).toBeEnabled()
  await settle(page)
}

const form = (page: Page, index = 0) => page.locator('form').nth(index)
const input = (page: Page) =>
  form(page).getByRole('textbox', { name: 'Gap 1', exact: true })
const check = (page: Page) =>
  form(page).getByRole('button', { name: en.studentLesson.check, exact: true })
const submit = (page: Page, index = 0) =>
  form(page, index).locator('button[type="submit"]')
const word = (page: Page, text: string, index = 0) =>
  form(page, index)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })
const correct = (page: Page, index = 0) =>
  word(page, en.studentLesson.result.correct, index)
// The focus target that wraps the result line.
const resultLine = (page: Page, index = 0) =>
  resultBlock(form(page, index)).locator(':scope > [tabindex="-1"]')
const previous = (page: Page, index = 0) =>
  form(page, index).getByText(en.studentLesson.previousResult)
const answerAgain = (page: Page, index = 0) =>
  form(page, index).getByRole('button', { name: /^Answer again/ })

function sentBodies(page: Page) {
  const bodies: unknown[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/answer')) {
      bodies.push(request.postDataJSON())
    }
  })
  return bodies
}

function entry(itemId: string, over: Record<string, unknown> = {}) {
  return {
    itemId,
    result: 'correct',
    answer: ['go'],
    submittedAt: '2026-12-14T10:00:00Z',
    itemChanged: false,
    acceptedAnswers: [['go']],
    marks: ['correct'],
    ...over,
  }
}

function problem(status: number, code: string, extra: object = {}) {
  return {
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status, code, ...extra }),
  }
}

async function stored(page: Page, entries: object[]) {
  await page.route(ANSWERS, (route) => route.fulfill({ json: entries }))
}

// The result line starts --space-block below the end of the View, with no send row and no
// empty wrapper in between.
async function expectNoSendRow(page: Page, index = 0) {
  await expect(submit(page, index)).toHaveCount(0)
  await settle(page)
  const at = await form(page, index).evaluate((node) => {
    const probe = document.createElement('div')
    probe.style.width = 'var(--space-block)'
    document.body.append(probe)
    const block = probe.getBoundingClientRect().width
    probe.remove()
    const children = [...node.children]
    const statusAt = children.findIndex(
      (child) =>
        child.getAttribute('role') === 'status' &&
        getComputedStyle(child).position === 'absolute',
    )
    const view = children.slice(0, statusAt)
    const result = children[statusAt + 1]
    return {
      block,
      gap:
        result.getBoundingClientRect().top -
        Math.max(...view.map((child) => child.getBoundingClientRect().bottom)),
      empty: children.filter(
        (child) =>
          child.getAttribute('role') !== 'status' &&
          child.textContent === '' &&
          child.querySelector('input, textarea, audio, img') === null,
      ).length,
    }
  })
  expect(at.empty).toBe(0)
  expect(Math.abs(at.gap - at.block), `gap ${at.gap}`).toBeLessThan(1)
}

test('[web-student-content/R4-S21] A right answer hides the button, after a send and on first load', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await open(page, seeded)
  await expect(check(page)).toBeVisible()

  // sent and read again with `correct`
  await input(page).fill('go')
  await check(page).click()
  await expect(correct(page)).toBeVisible()
  await expectNoSendRow(page)
  await expect(answerAgain(page)).toBeVisible()

  // loaded with a stored `correct` answer
  await open(page, seeded)
  await expect(input(page)).toHaveValue('go')
  await expect(correct(page)).toBeVisible()
  await expectNoSendRow(page)
  await expect(answerAgain(page)).toBeVisible()
  await expect(previous(page)).toHaveCount(0)
})

test('[web-student-content/R4-S22] Editing brings the button back and restoring the answer hides it', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await putAnswer(page, seeded, 0, seeded.lessons[0].itemIds[0], ['go'])
  await open(page, seeded)
  const calls = traceCalls(page)
  await expect(correct(page)).toBeVisible()
  await expect(submit(page)).toHaveCount(0)

  await input(page).fill('gone')
  await expect(check(page)).toBeEnabled()
  await input(page).fill('go')
  await expect(submit(page)).toHaveCount(0)
  await input(page).fill('go ')
  await expect(check(page)).toBeEnabled()
  expect(calls).toEqual([])
})

test('[web-student-content/R4-S23] A changed item keeps the button', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await stored(page, [
    entry(seeded.lessons[0].itemIds[0], { itemChanged: true }),
  ])
  await open(page, seeded)

  await expect(input(page)).toHaveValue('go')
  await expect(check(page)).toBeEnabled()
  await expect(
    resultBlock(form(page)).getByText(en.studentLesson.itemChanged),
  ).toBeVisible()
  await expect(previous(page)).toHaveCount(0)
})

for (const [kind, reply, message] of [
  [
    'a banner',
    problem(500, 'INTERNAL_ERROR'),
    en.studentLesson.sendFailed as string,
  ],
  [
    'unit errors',
    problem(400, 'VALIDATION_FAILED', {
      errors: [{ field: 'answer[0]', code: 'TOO_LONG' }],
    }),
    'Gap 1: the answer is too long',
  ],
] as const) {
  test(`[web-student-content/R4-S24] ${kind} keeps the button although the answer is the checked one`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const seeded = await seed(page, playwright, baseURL)
    await stored(page, [entry(seeded.lessons[0].itemIds[0])])
    await page.route(ANSWER_PUT, (route) => route.fulfill(reply))
    await open(page, seeded)
    const bodies = sentBodies(page)

    await input(page).fill('gone')
    await check(page).click()
    await expect(form(page).getByText(message)).toBeVisible()
    await input(page).fill('go')
    await expect(form(page).getByText(message)).toBeVisible()
    await expect(check(page)).toBeEnabled()

    // pressing it sends one PUT, and the button stays, busy, while that is in flight
    const held = await holdRequest(page, ANSWER_PUT, 'PUT')
    await check(page).click()
    await expect(submit(page)).toHaveAttribute('aria-busy', 'true')
    await expect(submit(page)).toContainText(en.studentLesson.checking)
    held.release()
    await held.stop()
    await expect(check(page)).toBeEnabled()
    expect(bodies).toEqual([{ answer: ['gone'] }, { answer: ['go'] }])
  })
}

test('[web-student-content/R4-S25] Enter sends nothing while the button is hidden', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await putAnswer(page, seeded, 0, seeded.lessons[0].itemIds[0], ['go'])
  await open(page, seeded)
  const bodies = sentBodies(page)
  await expect(submit(page)).toHaveCount(0)
  const block = await resultBlock(form(page)).innerHTML()
  const live = form(page).locator(':scope > [role="status"]')

  await input(page).focus()
  await page.keyboard.press('Enter')
  await expect(input(page)).toBeFocused()
  await expect(input(page)).toBeEnabled()
  await expect(live).toHaveText('')
  expect(await resultBlock(form(page)).innerHTML()).toBe(block)

  // after an edit Enter sends one PUT; it is also the only one, so the first Enter sent none.
  // The right gap keeps its answer on the server: the result stays right, the typed text differs.
  await input(page).fill('gone')
  const reread = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith('/answers'),
  )
  await page.keyboard.press('Enter')
  await reread
  await expect(check(page)).toBeEnabled()
  await expect(correct(page)).toBeVisible()
  await expect(previous(page)).toBeVisible()
  await expect(word(page, en.studentLesson.result.wrong)).toHaveCount(0)
  expect(bodies).toEqual([{ answer: ['gone'] }])
})

// The ways a send can start. Whether a plain click focuses the button depends on the
// browser and the OS, so the focused and the unfocused press are both made on purpose.
const starts: [string, (page: Page) => Promise<void>][] = [
  [
    'the focused button, by keyboard',
    async (page) => {
      await check(page).focus()
      await page.keyboard.press('Enter')
    },
  ],
  ['a plain click', (page) => check(page).click()],
  [
    'a click that leaves focus on main',
    async (page) => {
      await check(page).evaluate((button) => {
        button.addEventListener('mousedown', (event) => {
          event.preventDefault()
          document.querySelector('main')?.focus()
        })
      })
      await check(page).click()
    },
  ],
  [
    'a click that leaves focus on body',
    async (page) => {
      await check(page).evaluate((button) => {
        button.addEventListener('mousedown', (event) => {
          event.preventDefault()
          ;(document.activeElement as HTMLElement | null)?.blur()
        })
      })
      await check(page).click()
    },
  ],
]

for (const [name, start] of starts) {
  test(`[web-student-content/R4-S26] Focus goes to the result line when the button goes: ${name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const seeded = await seed(page, playwright, baseURL)
    await open(page, seeded)
    await input(page).fill('go')

    await start(page)

    await expect(correct(page)).toBeVisible()
    await expect(submit(page)).toHaveCount(0)
    await expect(resultLine(page)).toBeFocused()
    await expect(resultLine(page)).toHaveText(en.studentLesson.result.correct)
  })
}

test('[web-student-content/R4-S26] The focused result line has the focus ring and is not a tab stop', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await open(page, seeded)
  await input(page).fill('go')
  await check(page).focus()
  await page.keyboard.press('Enter')

  await expect(resultLine(page)).toBeFocused()
  await expect(resultLine(page)).toHaveAttribute('tabindex', '-1')
  await expect(resultLine(page)).toHaveCSS('outline-style', 'solid')
})

test('[web-student-content/R4-S26] Sent by Enter, focus stays in the input', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await open(page, seeded)
  await input(page).fill('go')
  await input(page).press('Enter')

  await expect(correct(page)).toBeVisible()
  await expect(submit(page)).toHaveCount(0)
  await expect(input(page)).toBeFocused()
})

test('[web-student-content/R4-S26] Focus the student moved during the request stays', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await open(page, seeded)
  await input(page).fill('go')
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route(ANSWER_PUT, async (route) => {
    await gate
    await route.fallback()
  })
  await check(page).focus()
  await page.keyboard.press('Enter')
  await expect(submit(page)).toBeDisabled()
  const link = page
    .getByRole('navigation', { name: en.rail.label })
    .getByRole('link', { name: en.rail.homework, exact: true })
  await link.focus()
  release()

  await expect(submit(page)).toHaveCount(0)
  await expect(link).toBeFocused()
})

test('[web-student-content/R4-S27] A right verdict of the teacher hides "Send"', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [essay])
  const itemId = seeded.lessons[0].itemIds[0]
  await putTextAnswer(page, seeded, itemId, 'My day was fine.')
  await teacherReview(playwright, baseURL, seeded, itemId, {
    result: 'correct',
  })
  await open(page, seeded)
  const calls = traceCalls(page)
  const field = form(page).getByRole('textbox')
  const send = form(page).getByRole('button', {
    name: en.studentLesson.send,
    exact: true,
  })

  await expect(correct(page)).toBeVisible()
  await expect(submit(page)).toHaveCount(0)
  await field.fill('My day was long.')
  await expect(send).toBeEnabled()
  await field.fill('My day was fine.')
  await expect(submit(page)).toHaveCount(0)
  expect(calls).toEqual([])
})

// Holds every upload until the test ends, so a new file or take is never attached.
async function holdUploads(page: Page) {
  await page.route('**/api/student/media', () => new Promise(() => undefined))
}

const sendOf = (scope: Locator) =>
  scope.getByRole('button', { name: en.studentLesson.send, exact: true })

test('[web-student-content/R4-S28] A pending photo brings "Send" back, and removing it hides it', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [photo])
  const itemId = seeded.lessons[0].itemIds[0]
  await open(page, seeded)
  const chooser = () => form(page).locator('input[type="file"]').last()
  await chooser().setInputFiles([pngFile('a.png')])
  await expect(
    form(page).getByText(en.items.photoAnswer.tile.uploaded, { exact: true }),
  ).toHaveCount(1)
  await sendOf(form(page)).click()
  await expect(
    word(page, en.studentLesson.result.unchecked as string),
  ).toBeVisible()
  await teacherReview(playwright, baseURL, seeded, itemId, {
    result: 'correct',
  })
  await open(page, seeded)
  await expect(correct(page)).toBeVisible()
  await expect(submit(page)).toHaveCount(0)

  await holdUploads(page)
  await chooser().setInputFiles([pngFile('b.png')])
  await expect(sendOf(form(page))).toBeVisible()
  await form(page)
    .getByRole('button', {
      name: en.items.photoAnswer.tile.cancelNamed.replace('{{n}}', '2'),
    })
    .click()
  await expect(submit(page)).toHaveCount(0)
})

test('[web-student-content/R4-S28] A new take that is not attached brings "Send" back', async ({
  page,
  playwright,
  baseURL,
}) => {
  await installFakeMic(page)
  const seeded = await seed(page, playwright, baseURL, [voice])
  const itemId = seeded.lessons[0].itemIds[0]
  await open(page, seeded)
  const press = (name: string) =>
    form(page).getByRole('button', { name, exact: true }).click()
  await press('Record')
  await press('Stop')
  await press('Use this recording')
  await expect(
    form(page).getByRole('button', { name: 'Record again', exact: true }),
  ).toBeEnabled()
  await sendOf(form(page)).click()
  await expect(
    word(page, en.studentLesson.result.unchecked as string),
  ).toBeVisible()
  await teacherReview(playwright, baseURL, seeded, itemId, {
    result: 'correct',
  })
  await open(page, seeded)
  await expect(correct(page)).toBeVisible()
  await expect(submit(page)).toHaveCount(0)

  await press('Record')
  await expect(sendOf(form(page))).toBeVisible()
  await press('Stop')
  await expect(sendOf(form(page))).toBeVisible()
})

// The previous-answer line is first in the block, muted, above the result line; the rest of
// the block is what it was, and restoring the answer takes the line away.
async function expectPreviousLine(
  page: Page,
  field: Locator,
  checked: string,
  edited: string,
) {
  const block = resultBlock(form(page))
  const before = await block.innerHTML()
  await field.fill(edited)
  const line = previous(page)
  await expect(line).toBeVisible()
  const tokens = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.color = 'var(--color-text-muted)'
    probe.style.fontSize = 'var(--text-base)'
    document.body.append(probe)
    const { color, fontSize } = getComputedStyle(probe)
    probe.remove()
    return { color, fontSize }
  })
  await expect(line).toHaveCSS('color', tokens.color)
  await expect(line).toHaveCSS('font-size', tokens.fontSize)
  await expect(line).not.toHaveAttribute('role')
  await expect(line).not.toHaveAttribute('aria-live')
  const first = await block.evaluate(
    (node) => node.firstElementChild!.outerHTML,
  )
  expect(first).toContain(en.studentLesson.previousResult)
  expect((await block.innerHTML()).replace(first, '')).toBe(before)
  const lineBox = await stableBox(line)
  const resultBox = await stableBox(resultLine(page))
  expect(lineBox.y + lineBox.height).toBeLessThanOrEqual(resultBox.y)
  await field.fill(checked)
  await expect(line).toHaveCount(0)
  await field.fill(edited)
}

test('[web-student-content/R5-S11] The previous-answer line after a right answer', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await putAnswer(page, seeded, 0, seeded.lessons[0].itemIds[0], ['go'])
  await open(page, seeded)

  await expectPreviousLine(page, input(page), 'go', 'gone')
  await expect(check(page)).toBeEnabled()
  await input(page).fill('go')
  await expect(submit(page)).toHaveCount(0)
})

test('[web-student-content/R5-S11] The previous-answer line after a partial result', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await open(page, seeded)
  await page.route(ANSWERS, (route) =>
    route.fulfill(problem(500, 'INTERNAL_ERROR')),
  )
  await input(page).fill('go')
  await check(page).click()
  await expect(
    form(page).getByText(en.studentLesson.resultLoadFailed),
  ).toBeVisible()
  await expect(submit(page)).toHaveCount(0)

  await expectPreviousLine(page, input(page), 'go', 'gone')
  await expect(check(page)).toBeEnabled()
  await input(page).fill('go')
  await expect(submit(page)).toHaveCount(0)
})

test('[web-student-content/R5-S11] The previous-answer line while waiting for the teacher', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [essay])
  const itemId = seeded.lessons[0].itemIds[0]
  await putTextAnswer(page, seeded, itemId, 'My day was fine.')
  await teacherReview(playwright, baseURL, seeded, itemId, {
    comment: 'Nice start',
  })
  await open(page, seeded)

  await expectPreviousLine(
    page,
    form(page).getByRole('textbox'),
    'My day was fine.',
    'My day was long.',
  )
  await expect(resultBlock(form(page)).getByText('Nice start')).toBeVisible()
})

test('[web-student-content/R5-S11] A changed item shows its note only', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL)
  await stored(page, [
    entry(seeded.lessons[0].itemIds[0], { itemChanged: true }),
  ])
  await open(page, seeded)

  await input(page).fill('gone')
  await expect(
    resultBlock(form(page)).getByText(en.studentLesson.itemChanged),
  ).toBeVisible()
  await expect(previous(page)).toHaveCount(0)
})
