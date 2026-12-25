import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  csrfHeaders,
  loginContext,
  loginInUi,
  tabKey,
} from './accounts'
import { installFakeMic } from './fakeRecorder'
import { settle } from './layout'
import { photoItem } from './photoAnswerSetup'
import { pngFile } from './pictureFiles'
import {
  closeLessonForStudent,
  expectNoSideScroll,
  gapSegment,
  greetings,
  lessonUrl,
  notHidden,
  putAnswer,
  putTextAnswer,
  seedStudent,
  teacherReview,
  textSegment,
  type Seeded,
  type SeedItem,
  type SeedLesson,
} from './studentSetup'
import {
  button as inForm,
  form,
  openTeacherResults,
  voiceItem,
} from './voiceRecordingSetup'

// The review of a student's answers on the teacher's results page (web-course-students R7 to
// R10), on the real backend: the student answers through the API, the teacher reviews.

type Fixtures = {
  page: Page
  playwright: PlaywrightWorkerArgs['playwright']
  baseURL: string | undefined
}

const freeText = (title?: string): SeedItem => ({
  type: 'free-text',
  title,
  payload: { prompt: 'Write a few sentences.' },
})

const lessonOf = (title: string, items: SeedItem[]): SeedLesson => ({
  title,
  open: true,
  parts: [{ title: 'Warm-up', items }],
})

async function asTeacher(page: Page, seed: Seeded) {
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
}

const studentUrl = (seed: Seeded) =>
  `/teacher/courses/${seed.courseId}/students/${seed.studentId}`
const resultsUrl = (seed: Seeded, index: number) =>
  `${studentUrl(seed)}/lessons/${seed.lessons[index].id}`
const entryUrl = (seed: Seeded, index: number, item: number) =>
  `${resultsUrl(seed, index)}#answer-${seed.lessons[index].itemIds[item]}`

const h1 = (page: Page) => page.getByRole('heading', { level: 1 })
const itemHeading = (page: Page, title: string) =>
  page.getByRole('heading', { level: 2, name: title, exact: true })

async function openResults(page: Page, seed: Seeded, index: number) {
  await page.goto(studentUrl(seed))
  await page
    .getByRole('link', { name: `Results: ${seed.lessons[index].title}` })
    .click()
  await expect(page).toHaveURL(resultsUrl(seed, index))
}

// The heading is in the window and no bar covers it.
async function expectInView(page: Page, title: string) {
  const heading = itemHeading(page, title)
  await expect(heading).toBeInViewport({ ratio: 1 })
  await expect.poll(() => notHidden(heading)).toBe(true)
}

// "Greetings" has one answered item; "Food" has one far down the page, below answers that
// fill more than a window, and the content under it lets it reach the top.
const LONG_ANSWER = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}`).join(
  '\n',
)

async function twoLessons({ page, playwright, baseURL }: Fixtures) {
  const lessons = [
    lessonOf('Greetings', [freeText('Describe your room')]),
    lessonOf('Food', [
      freeText('Breakfast'),
      freeText('Food diary'),
      freeText('Dinner'),
    ]),
  ]
  const seed = await seedStudent(page, playwright, baseURL, lessons, {
    studentName: 'Anna Smith',
  })
  await putTextAnswer(page, seed, seed.lessons[0].itemIds[0], 'A small room.')
  for (const [item, answer] of [
    LONG_ANSWER,
    'Porridge.',
    LONG_ANSWER,
  ].entries())
    await putTextAnswer(page, seed, seed.lessons[1].itemIds[item], answer, 1)
  await asTeacher(page, seed)
  return seed
}

test('[web-course-students/R9-S1] The list holds the unchecked answers of the course, oldest first', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  const lessons = [
    lessonOf('Greetings', [freeText('Describe your room')]),
    lessonOf('Food', [freeText('Food diary'), freeText()]),
  ]
  const seed = await seedStudent(page, playwright, baseURL, lessons, {
    studentName: 'Anna Smith',
  })
  const [greetings, food] = seed.lessons
  // sent in an order that is not the lessons' order
  await putTextAnswer(page, seed, food.itemIds[0], 'Porridge.', 1)
  await putTextAnswer(page, seed, greetings.itemIds[0], 'A small room.')
  await putTextAnswer(page, seed, food.itemIds[1], 'Soup.', 1)

  // an unchecked answer in another course of the same student
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const create = async (path: string, data: unknown) => {
    const response = await teacher.post(`/api/teacher/${path}`, {
      headers: await csrfHeaders(teacher),
      data,
    })
    expect(response.status(), path).toBe(201)
    return ((await response.json()) as { id: string }).id
  }
  const give = async (path: string) => {
    const response = await teacher.put(`/api/teacher/${path}`, {
      headers: await csrfHeaders(teacher),
    })
    expect(response.status(), path).toBe(204)
  }
  const courseId = await create('courses', {
    title: 'Other course',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const lessonId = await create(`courses/${courseId}/lessons`, {
    title: 'Elsewhere',
  })
  const parts = `courses/${courseId}/lessons/${lessonId}/parts`
  const partId = await create(parts, { title: 'Warm-up' })
  const itemId = await create(`${parts}/${partId}/items`, {
    ...freeText('Another course'),
  })
  await give(`courses/${courseId}/students/${seed.studentId}`)
  await give(
    `courses/${courseId}/students/${seed.studentId}/lessons/${lessonId}/access`,
  )
  await teacher.dispose()
  await putTextAnswer(
    page,
    {
      ...seed,
      courseId,
      lessons: [{ id: lessonId, title: 'Elsewhere', itemIds: [itemId] }],
    },
    itemId,
    'Not of this course.',
  )

  await closeLessonForStudent(playwright, baseURL, seed, 1)
  await asTeacher(page, seed)
  await openResults(page, seed, 0)

  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'To check',
    'Describe your room',
  ])
  await expect(
    page.getByText('Answers to check in this course: 3'),
  ).toBeVisible()
  const section = page.locator('main section', {
    has: itemHeading(page, 'To check'),
  })
  const entries = section.getByRole('listitem')
  await expect(entries).toHaveCount(3)
  const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'long' }).format(
    new Date(),
  )
  const expected = [
    ['Food diary', 'Food', 1, food.itemIds[0]],
    ['Describe your room', 'Greetings', 0, greetings.itemIds[0]],
    // no title: the type's catalogue name
    ['Written answer', 'Food', 1, food.itemIds[1]],
  ] as const
  for (const [index, [item, lesson, at, id]] of expected.entries()) {
    const entry = entries.nth(index)
    const link = entry.getByRole('link')
    await expect(link).toHaveText(item)
    await expect(link).toHaveAccessibleName(`${item}: ${lesson}`)
    await expect(link).toHaveAttribute(
      'href',
      `${resultsUrl(seed, at)}#answer-${id}`,
    )
    await expect(entry.locator('p')).toHaveText([lesson, `Sent ${date}`])
  }
})

for (const how of ['a click', 'Enter'] as const) {
  test(`[web-course-students/R9-S6] A link to an item of the same lesson shows it in place (${how})`, async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await twoLessons({ page, playwright, baseURL })
    await openResults(page, seed, 1)
    await expect(itemHeading(page, 'Dinner')).toBeVisible()
    // typed, unsaved text in another row
    await page
      .getByRole('button', { name: 'Add comment: Breakfast', exact: true })
      .click()
    const draft = page.getByRole('textbox', {
      name: 'Comment: Breakfast',
      exact: true,
    })
    await draft.fill('Half a thought')
    await page.evaluate(() => window.scrollTo(0, 0))
    await settle(page)
    await expect(itemHeading(page, 'Dinner')).not.toBeInViewport()

    const before = await page.evaluate(() => window.history.length)
    const requests: string[] = []
    page.on('request', (request) => requests.push(request.url()))
    const link = page.getByRole('link', { name: 'Dinner: Food', exact: true })
    if (how === 'a click') {
      await link.click()
    } else {
      await link.focus()
      await page.keyboard.press('Enter')
    }
    await expect(itemHeading(page, 'Dinner')).toBeFocused()
    await expectInView(page, 'Dinner')
    await expect(page).toHaveURL(resultsUrl(seed, 1))
    expect(await page.evaluate(() => window.history.length)).toBe(before)
    await settle(page)
    expect(requests).toEqual([])
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(draft).toHaveValue('Half a thought')
  })
}

for (const run of ['held', 'focus moved', 'item reset'] as const) {
  test(`[web-course-students/R9-S7] A link to an item of another lesson (${run})`, async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await twoLessons({ page, playwright, baseURL })
    await page.setViewportSize({
      ...page.viewportSize()!,
      height: 640,
    })
    await openResults(page, seed, 0)
    const link = page.getByRole('link', { name: 'Food diary: Food' })
    await expect(link).toBeVisible()

    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(
      `**/lessons/${seed.lessons[1].id}/answers`,
      async (route) => {
        await held
        const response = await route.fetch()
        const answers = (await response.json()) as { itemId: string }[]
        await route.fulfill({
          response,
          json:
            run === 'item reset'
              ? answers.filter(
                  (one) => one.itemId !== seed.lessons[1].itemIds[1],
                )
              : answers,
        })
      },
    )
    await link.click()
    await expect(page).toHaveURL(entryUrl(seed, 1, 1))
    await expect(h1(page)).toHaveText('Results: Food')
    await expect(h1(page)).toBeFocused()
    // the back link names the student: the state holds these keys only
    const back = page
      .getByRole('link', { name: 'Back: Anna Smith' })
      .or(page.getByRole('button', { name: 'Back: Anna Smith' }))
    await expect(back).toBeVisible()
    expect(
      await page.evaluate(() =>
        Object.keys(
          (window.history.state as { usr: Record<string, unknown> }).usr,
        ).sort(),
      ),
    ).toEqual(['lessonTitle', 'studentName', 'userId'])
    if (run === 'focus moved') await back.focus()
    release()
    await expect(itemHeading(page, 'Breakfast')).toBeVisible()
    await settle(page)

    if (run === 'held') {
      await expect(itemHeading(page, 'Food diary')).toBeFocused()
      await expectInView(page, 'Food diary')
    } else if (run === 'focus moved') {
      await expect(back).toBeFocused()
      await expectInView(page, 'Food diary')
    } else {
      await expect(itemHeading(page, 'Food diary')).toHaveCount(0)
      await expect(h1(page)).toBeFocused()
      await expect(page.getByRole('alert')).toHaveCount(0)
    }
  })
}

test('[web-course-students/R9-S8] A new tab and a pasted address show the item and move no focus', async ({
  page,
  playwright,
  baseURL,
  browserName,
}: Fixtures & { browserName: string }) => {
  const seed = await twoLessons({ page, playwright, baseURL })

  // a first load: the item is scrolled to, the app moves no focus
  const expectFirstLoad = async (tab: Page) => {
    await expect(itemHeading(tab, 'Food diary')).toBeVisible()
    await expectInView(tab, 'Food diary')
    expect(
      await tab.evaluate(() => document.activeElement === document.body),
    ).toBe(true)
  }

  // WebKit opens no tab on a modified click
  if (browserName !== 'webkit') {
    await openResults(page, seed, 0)
    // typed, unsaved text on the first page
    await page
      .getByRole('button', { name: 'Add comment: Describe your room' })
      .click()
    const draft = page.getByRole('textbox', {
      name: 'Comment: Describe your room',
    })
    await draft.fill('Half a thought')
    const link = page.getByRole('link', { name: 'Food diary: Food' })
    const opened = page.context().waitForEvent('page')
    await link.click({ modifiers: ['ControlOrMeta'] })
    const tab = await opened
    await expect(tab).toHaveURL(entryUrl(seed, 1, 1))
    await expectFirstLoad(tab)
    await expect(page).toHaveURL(resultsUrl(seed, 0))
    await expect(itemHeading(page, 'Describe your room')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(draft).toHaveValue('Half a thought')
    await tab.close()
    // leaving the first page by its address now would ask the browser's question
    page.once('dialog', (dialog) => void dialog.accept())
  }

  await page.goto(entryUrl(seed, 1, 1))
  await expectFirstLoad(page)
  await expect(
    page
      .getByRole('link', { name: en.lessonResults.backFallback })
      .or(page.getByRole('button', { name: en.lessonResults.backFallback })),
  ).toBeVisible()
})

test('[web-course-students/R9-S9] The list follows the verdicts and the acted row keeps its place', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  // two unchecked answers between long ones, so each row's buttons can stand mid-window
  // with the whole list above; the third answer is checked already
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      lessonOf('Greetings', [
        freeText('First'),
        freeText('Second'),
        freeText('Third'),
      ]),
    ],
    { studentName: 'Anna Smith' },
  )
  const ids = seed.lessons[0].itemIds
  for (const id of ids) await putTextAnswer(page, seed, id, LONG_ANSWER)
  await teacherReview(playwright, baseURL, seed, ids[2], { result: 'correct' })
  await asTeacher(page, seed)
  await openResults(page, seed, 0)

  const section = page.locator('main section', {
    has: itemHeading(page, 'To check'),
  })
  const entries = section.getByRole('listitem')
  const count = (n: number) =>
    section.getByText(`Answers to check in this course: ${n}`)
  await expect(count(2)).toBeVisible()
  const rowOf = (title: string) =>
    page.locator('main section', { has: itemHeading(page, title) })
  const action = (title: string, name: string) =>
    page.getByRole('button', { name: `${name}: ${title}`, exact: true })

  // Presses a verdict button that stands mid-window and, once "Saved." shows, checks that
  // `stays` is where it was and that the window moved in one step at most.
  const pressKeepingPlace = async (
    title: string,
    name: string,
    stays = name,
  ) => {
    await settle(page)
    await action(title, name).evaluate((el) =>
      el.scrollIntoView({ block: 'center', behavior: 'instant' }),
    )
    await settle(page)
    const top = async () => (await action(title, stays).boundingBox())!.y
    const before = await top()
    await page.evaluate(() => {
      const seen = [window.scrollY]
      Object.assign(window, { seenScroll: seen })
      const sample = () => {
        if (seen.at(-1) !== window.scrollY) seen.push(window.scrollY)
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    await action(title, name).click()
    await expect(rowOf(title).getByRole('status')).toHaveText('Saved.')
    await settle(page)
    expect(
      Math.abs((await top()) - before),
      `${name}: ${title}`,
    ).toBeLessThanOrEqual(2)
    const positions = await page.evaluate(
      () => (window as unknown as { seenScroll: number[] }).seenScroll,
    )
    expect(positions.length, 'no animated scroll').toBeLessThanOrEqual(2)
  }

  await pressKeepingPlace('First', 'Mark correct')
  await expect(entries).toHaveCount(1)
  await expect(count(1)).toBeVisible()

  await pressKeepingPlace('First', 'Take back verdict', 'Mark correct')
  await expect(entries).toHaveCount(2)
  await expect(count(2)).toBeVisible()

  // a comment changes neither entry
  await action('Second', 'Add comment').click()
  await page
    .getByRole('textbox', { name: 'Comment: Second', exact: true })
    .fill('Nearly.')
  await action('Second', 'Save').click()
  await expect(rowOf('Second').getByRole('status')).toHaveText('Saved.')
  await expect(rowOf('Second').getByText('Nearly.')).toBeVisible()
  await expect(entries).toHaveCount(2)
  await expect(count(2)).toBeVisible()

  await pressKeepingPlace('Second', 'Mark not correct')
  await expect(count(1)).toBeVisible()
  await pressKeepingPlace('First', 'Mark correct')
  await expect(section.getByText('Nothing to check.')).toBeVisible()
  await expect(entries).toHaveCount(0)
})

// Long answers, so that the page scrolls and each row can stand mid-window.
async function threeLongAnswers({ page, playwright, baseURL }: Fixtures) {
  // three long answers to seed: slow on a loaded machine
  test.slow()
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      lessonOf('Greetings', [
        freeText('First'),
        freeText('Second'),
        freeText('Third'),
      ]),
    ],
    { studentName: 'Anna Smith' },
  )
  for (const id of seed.lessons[0].itemIds)
    await putTextAnswer(page, seed, id, LONG_ANSWER)
  await asTeacher(page, seed)
  await openResults(page, seed, 0)
  // the first load is over, so a route added now meets the re-reads only
  await expect(itemHeading(page, 'Third')).toBeVisible()
  return seed
}

const answersApi = (seed: Seeded) =>
  `**/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${seed.lessons[0].id}/answers`

test('[web-course-students/R7-S13] A row dropped with focus leaves the heading and the page alert in view', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  const seed = await threeLongAnswers({ page, playwright, baseURL })
  const dropped = seed.lessons[0].itemIds[1]
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  let asked = false
  // the re-read is held, and then answers without the second item
  await page.route(answersApi(seed), async (route) => {
    asked = true
    await held
    const response = await route.fetch()
    const entries = (await response.json()) as { itemId: string }[]
    await route.fulfill({
      response,
      json: entries.filter((entry) => entry.itemId !== dropped),
    })
  })

  const action = (title: string) =>
    page.getByRole('button', { name: `Mark correct: ${title}`, exact: true })
  await action('Third').evaluate((el) =>
    el.scrollIntoView({ block: 'center', behavior: 'instant' }),
  )
  await action('Third').click()
  await expect.poll(() => asked).toBe(true)
  await action('Second').evaluate((el: HTMLElement) =>
    el.focus({ preventScroll: true }),
  )
  await expect(h1(page)).not.toBeInViewport()
  release()

  const alert = page.getByRole('alert')
  await expect(alert).toHaveText(en.lessonResults.review.answerGone)
  await expect(h1(page)).toBeFocused()
  await settle(page)
  await expect(h1(page)).toBeInViewport({ ratio: 1 })
  await expect(alert).toBeInViewport({ ratio: 1 })
})

test('[web-course-students/R8-S3] The status line stands below the comment block and the pressed button does not move', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  await threeLongAnswers({ page, playwright, baseURL })
  const row = page.locator('main section', { has: itemHeading(page, 'Second') })
  const button = (name: string) =>
    page.getByRole('button', { name: `${name}: Second`, exact: true })
  const status = row.getByRole('status')
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/answer/comment', async (route) => {
    await held
    await route.continue()
  })

  await button('Add comment').click()
  await page
    .getByRole('textbox', { name: 'Comment: Second', exact: true })
    .fill('Nearly.')
  await button('Save').evaluate((el) =>
    el.scrollIntoView({ block: 'center', behavior: 'instant' }),
  )
  await settle(page)
  const box = async (of: Locator) => (await of.boundingBox())!
  const before = await box(button('Save'))
  await button('Save').click()
  await expect(status).toHaveText(en.lessonResults.review.saving)
  await settle(page)
  const during = await box(button('Save'))
  expect(during.y, 'the pressed button').toBe(before.y)
  expect((await box(status)).y).toBeGreaterThanOrEqual(during.y + during.height)

  release()
  await expect(status).toHaveText(en.lessonResults.review.saved)
  const edit = await box(button('Edit comment'))
  expect((await box(status)).y).toBeGreaterThanOrEqual(edit.y + edit.height)

  // after a verdict it stands under the verdict buttons, above the comment block
  await button('Mark correct').click()
  await expect(status).toHaveText(en.lessonResults.review.saved)
  await expect(button('Take back verdict')).toBeVisible()
  expect((await box(status)).y).toBeLessThan(
    (await box(button('Edit comment'))).y,
  )
})

test('[web-course-students/R7-S9] "Try again" stands closer to its banner than to the comment block', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  const seed = await threeLongAnswers({ page, playwright, baseURL })
  await page.route(answersApi(seed), (route) => route.fulfill({ status: 500 }))
  const row = page.locator('main section', { has: itemHeading(page, 'First') })
  await row.getByRole('button', { name: 'Mark correct: First' }).click()
  const banner = row.getByRole('alert')
  await expect(banner).toHaveText(en.lessonResults.review.reloadFailed)
  const box = async (of: Locator) => (await of.boundingBox())!
  const message = await box(banner)
  const retry = await box(row.getByRole('button', { name: 'Try again: First' }))
  const next = await box(
    row.getByRole('button', { name: 'Add comment: First' }),
  )
  const inside = retry.y - (message.y + message.height)
  const after = next.y - (retry.y + retry.height)
  expect(after).toBeGreaterThanOrEqual(inside - 0.5)
})

test('[web-course-students/R8-S12] A comment goes from the teacher to the student', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  const seed = await seedStudent(page, playwright, baseURL, [greetings], {
    studentName: 'Anna Smith',
  })
  // the gap-fill item stands after the theory item
  const [, itemId] = seed.lessons[0].itemIds
  await putAnswer(page, seed, 0, itemId, ['kitty', 'dog', 'mat'])
  const title = 'Colours'

  const asStudent = async () => {
    await page.context().clearCookies()
    await loginInUi(page, seed.student, /\/student$/)
    await page.goto(lessonUrl(seed))
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  const review = async () => {
    await asTeacher(page, seed)
    await openResults(page, seed, 0)
  }
  const button = (name: string) =>
    page.getByRole('button', { name: `${name}: ${title}`, exact: true })
  const field = () =>
    page.getByRole('textbox', { name: `Comment: ${title}`, exact: true })
  const status = () =>
    page
      .locator('main section', { has: itemHeading(page, title) })
      .getByRole('status')
  const save = async (text: string) => {
    await field().fill(text)
    await button('Save').click()
    await expect(status()).toHaveText('Saved.')
    await expect(field()).toHaveCount(0)
  }
  // the student reads this text under "Comment from your teacher", line breaks kept
  const expectForStudent = async (text: string) => {
    await asStudent()
    await expect(page.getByText(/Comment from your teacher/)).toBeVisible()
    await expect(page.getByText(text)).toHaveText(text, {
      useInnerText: true,
    })
  }
  const expectForTeacher = async (text: string) => {
    await review()
    await expect(page.getByText(text)).toHaveText(text, {
      useInnerText: true,
    })
  }

  await review()
  await button('Add comment').click()
  await save('Good work.\nMind the second word.')
  await expectForTeacher('Good work.\nMind the second word.')
  await expectForStudent('Good work.\nMind the second word.')

  await review()
  await button('Edit comment').click()
  await save('Better now.\nWell done.')
  await expectForTeacher('Better now.\nWell done.')
  await expectForStudent('Better now.\nWell done.')

  await review()
  await button('Remove comment').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Remove comment' })
    .click()
  await expect(status()).toHaveText('Saved.')
  await expect(button('Add comment')).toBeFocused()
  await asStudent()
  await expect(page.getByText(/Comment from your teacher/)).toHaveCount(0)
  await expect(page.getByText('Well done.')).toHaveCount(0)
})

// The student sends a voice recording (the fake microphone must be installed before the page
// loads) from the form at `index`.
async function sendVoice(page: Page, index: number) {
  await inForm(page, 'Record', index).click()
  await expect(inForm(page, 'Stop', index)).toBeFocused()
  await inForm(page, 'Stop', index).click()
  await inForm(page, 'Use this recording', index).click()
  await expect(
    form(page, index)
      .getByText(en.items.voiceRecording.attached, { exact: true })
      .first(),
  ).toBeVisible()
  await inForm(page, en.studentLesson.send, index).click()
  await expect(
    form(page, index).getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()
}

async function sendPhoto(page: Page, index: number) {
  await form(page, index)
    .locator('input[type="file"]')
    .nth(1)
    .setInputFiles([pngFile('a.png')])
  await expect(
    form(page, index).getByText('Uploaded', { exact: true }),
  ).toHaveCount(1)
  await inForm(page, en.studentLesson.send, index).click()
  await expect(
    form(page, index).getByText(en.studentLesson.result.unchecked).first(),
  ).toBeVisible()
}

test('[web-course-students/R7-S12] Voice, photo and written answers are reviewed end to end', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  test.skip(
    test.info().project.name !== 'desktop-chromium',
    'desktop-chromium only, as the scenario says',
  )
  test.slow()
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      lessonOf('Greetings', [
        voiceItem('Your room'),
        photoItem('Notebook'),
        freeText('Your day'),
      ]),
    ],
    { studentName: 'Anna Smith', targetLanguage: 'en' },
  )
  await installFakeMic(page)
  await page.goto(lessonUrl(seed))
  await sendVoice(page, 0)
  await sendPhoto(page, 1)
  await putTextAnswer(page, seed, seed.lessons[0].itemIds[2], 'I read a book.')

  // every file the teacher's page asks for, with its answer
  const files: { method: string; path: string; status: number }[] = []
  page.on('response', (response) => {
    const request = response.request()
    const { pathname } = new URL(request.url())
    if (
      ['image', 'media'].includes(request.resourceType()) ||
      pathname.startsWith('/api/media/')
    ) {
      files.push({
        method: request.method(),
        path: pathname,
        status: response.status(),
      })
    }
  })
  await openTeacherResults(page, seed)

  const rowOf = (title: string) =>
    page.locator('main section', { has: itemHeading(page, title) })
  const player = rowOf('Your room')
    .getByRole('group', { name: en.items.voiceRecording.result.sent })
    .locator('audio')
  await expect(player).toHaveAttribute('src', /^\/api\/media\/[0-9a-f-]{36}$/)
  const thumbnail = rowOf('Notebook')
    .getByRole('group', { name: en.items.photoAnswer.result.label })
    .locator('img')
  await expect(thumbnail).toBeVisible()
  await expect
    .poll(() => thumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await expect(rowOf('Your day').getByText('I read a book.')).toBeVisible()

  const press = async (title: string, name: string) => {
    await page
      .getByRole('button', { name: `${name}: ${title}`, exact: true })
      .click()
    await expect(rowOf(title).getByRole('status')).toHaveText('Saved.')
  }
  await press('Your room', 'Mark correct')
  await press('Notebook', 'Mark not correct')
  await press('Your day', 'Mark correct')
  await press('Your day', 'Take back verdict')

  const results = {
    'Your room': en.studentLesson.result.correct,
    Notebook: en.studentLesson.result.wrong,
    'Your day': en.studentLesson.result.unchecked,
  }
  const expectForTeacher = async () => {
    for (const [title, result] of Object.entries(results)) {
      await expect(
        rowOf(title).getByText(result, { exact: true }),
      ).toBeVisible()
    }
    await expect(
      page.getByRole('button', { name: /^Take back verdict: / }),
    ).toHaveCount(2)
  }
  await expectForTeacher()
  await page.reload()
  await expectForTeacher()

  await expect.poll(() => files.length).toBeGreaterThan(1)
  for (const file of files) {
    expect(file.method, file.path).toBe('GET')
    expect(file.path).toMatch(/^\/api\/media\/[0-9a-f-]{36}$/)
    // 304: the browser revalidated its copy with the server
    expect([200, 206, 304], file.path).toContain(file.status)
  }
  // the recording and the photo, and nothing else
  expect(new Set(files.map((file) => file.path)).size).toBe(2)

  await page.context().clearCookies()
  await loginInUi(page, seed.student, /\/student$/)
  await page.goto(lessonUrl(seed))
  const forms = [
    en.studentLesson.result.correct,
    en.studentLesson.result.wrong,
    en.studentLesson.result.unchecked,
  ]
  for (const [index, result] of forms.entries()) {
    await expect(
      form(page, index).getByText(result, { exact: true }).first(),
    ).toBeVisible()
  }
  for (const index of [0, 1]) {
    await expect(form(page, index)).toContainText('Checked by your teacher')
  }
  await expect(form(page, 2)).not.toContainText('Checked by your teacher')
})

// The rows of design.md "Copy" in Russian, as the page shows them.
const RU = {
  markCorrect: 'Отметить как верный',
  markWrong: 'Отметить как неверный',
  takeBack: 'Отменить оценку',
  addComment: 'Добавить комментарий',
  editComment: 'Изменить комментарий',
  removeComment: 'Удалить комментарий',
  save: 'Сохранить',
  cancel: 'Отмена',
  saving: 'Сохранение…',
  saved: 'Сохранено.',
  tryAgain: 'Повторить попытку',
}

test('[web-course-students/R10-S1] The review reads in Russian', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  test.slow()
  const gap: SeedItem = {
    type: 'gap-fill',
    title: 'Лес',
    payload: {
      segments: [textSegment('Это '), gapSegment('ёж'), textSegment('.')],
    },
  }
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      lessonOf('Приветствия', [
        freeText('Опишите комнату'),
        freeText('Ваш день'),
        gap,
      ]),
    ],
    {
      studentName: 'Анна Иванова',
      courseTitle: 'Литература 9 класс',
      instructionLanguage: 'ru',
    },
  )
  const [room, day, forest] = seed.lessons[0].itemIds
  await putTextAnswer(page, seed, room, 'Маленькая комната.')
  await putTextAnswer(page, seed, day, 'Я читаю.')
  await putAnswer(page, seed, 0, forest, ['ёж'])
  await asTeacher(page, seed)
  await chooseLanguage(page, 'ru')
  await reloadResults(page, seed)

  const title = 'Опишите комнату'
  const rowOf = (name: string) =>
    page.locator('main section', { has: itemHeading(page, name) })
  const row = rowOf(title)
  const section = rowOf('На проверку')
  const button = (name: string, of = title) =>
    page.getByRole('button', { name: `${name}: ${of}`, exact: true })
  const field = page.getByRole('textbox', {
    name: `Комментарий: ${title}`,
    exact: true,
  })
  const status = row.getByRole('status')
  const dialog = page.getByRole('dialog')
  // Nothing on the page or in its dialog is left in English.
  const noEnglish = async (where: string) => {
    const text = await page.evaluate(() => {
      const roots = [
        ...document.querySelectorAll('main, dialog[open]'),
      ] as HTMLElement[]
      return roots
        .flatMap((root) => [
          root.innerText,
          ...[...root.querySelectorAll('[aria-label]')].map(
            (node) => node.getAttribute('aria-label') ?? '',
          ),
        ])
        .join('\n')
    })
    expect(text.match(/[A-Za-z]{2,}/g), where).toBeNull()
  }

  await expect(
    section.getByText('Ответов на проверку в этом курсе: 2'),
  ).toBeVisible()
  await expect(
    section.getByText(/^Отправлено: \d{1,2}\s[а-я]+\s\d{4}/).first(),
  ).toBeVisible()
  await expect(button(RU.markCorrect)).toHaveText(RU.markCorrect)
  await expect(button(RU.markWrong)).toHaveText(RU.markWrong)
  await expect(button(RU.addComment)).toHaveText(RU.addComment)
  await noEnglish('the page')

  // mark, held, then take back
  const verdictUrl = `**/items/${room}/answer/verdict`
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(verdictUrl, async (route) => {
    await held
    await route.continue()
  })
  await button(RU.markCorrect).click()
  await expect(status).toHaveText(RU.saving)
  release()
  await expect(status).toHaveText(RU.saved)
  await page.unroute(verdictUrl)
  await expect(button(RU.takeBack)).toHaveText(RU.takeBack)
  await button(RU.takeBack).click()
  await expect(status).toHaveText(RU.saved)
  await expect(button(RU.takeBack)).toHaveCount(0)

  // a blank and a too long text, then a comment
  await button(RU.addComment).click()
  await expect(field).toBeFocused()
  await expect(row.getByText('Комментарий', { exact: true })).toBeVisible()
  await expect(row.getByText(/^0 из 2\s?000$/)).toBeVisible()
  await expect(button(RU.save)).toHaveText(RU.save)
  await expect(button(RU.cancel)).toHaveText(RU.cancel)
  await button(RU.save).click()
  await expect(row.getByText('Заполните это поле.')).toBeVisible()
  await noEnglish('a blank text')
  await field.fill('а'.repeat(2001))
  await button(RU.save).click()
  await expect(
    row.getByText('Не больше 2000\u00a0символов.', { exact: true }),
  ).toBeVisible()
  await noEnglish('a too long text')
  await field.fill('Хорошо.')
  await button(RU.save).click()
  await expect(status).toHaveText(RU.saved)
  await expect(
    row.getByText(/^Комментарий от \d{1,2}\s[а-я]+\s\d{4}/),
  ).toBeVisible()
  await expect(button(RU.editComment)).toHaveText(RU.editComment)
  await expect(button(RU.removeComment)).toHaveText(RU.removeComment)

  // the discard dialog, then the remove dialog
  await button(RU.editComment).click()
  await field.fill('Иначе.')
  await button(RU.cancel).click()
  await expect(
    dialog.getByRole('heading', { name: 'Сбросить изменения?' }),
  ).toBeVisible()
  await expect(
    dialog.getByText('Несохранённый комментарий будет потерян.'),
  ).toBeVisible()
  await expect(dialog.getByRole('button')).toContainText([
    'Продолжить редактирование',
    'Сбросить изменения',
  ])
  await noEnglish('the discard dialog')
  await dialog.getByRole('button', { name: 'Сбросить изменения' }).click()
  await button(RU.removeComment).click()
  await expect(
    dialog.getByRole('heading', { name: 'Удалить комментарий?' }),
  ).toBeVisible()
  await expect(dialog.getByText('Ученик больше не увидит его.')).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: 'Оставить комментарий' }),
  ).toBeFocused()
  await noEnglish('the remove dialog')
  await dialog.getByRole('button', { name: RU.removeComment }).click()
  await expect(status).toHaveText(RU.saved)
  await expect(button(RU.addComment)).toBeVisible()

  // the failures, each forced by the route
  const answersUrl = `**/lessons/${seed.lessons[0].id}/answers`
  const code = (status: number, name: string) => ({
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status, code: name }),
  })

  await page.route(verdictUrl, (route) =>
    route.fulfill(code(409, 'ANSWER_CHANGED')),
  )
  await button(RU.markCorrect).click()
  await expect(
    row.getByRole('alert').getByText('Ученик отправил новый ответ'),
  ).toBeVisible()
  await noEnglish('the new-answer alert')
  await page.route(answersUrl, (route) =>
    route.fulfill(code(500, 'INTERNAL_ERROR')),
  )
  await button(RU.markCorrect).click()
  await expect(row.getByText('Не удалось обновить ответы.')).toBeVisible()
  await expect(button(RU.tryAgain)).toHaveText(RU.tryAgain)
  await noEnglish('the failed re-read')
  await page.unroute(verdictUrl)
  await button(RU.markCorrect).click()
  await expect(
    row.getByText('Изменение сохранено, но обновить ответы не удалось.'),
  ).toBeVisible()
  await expect(button(RU.tryAgain)).toHaveText(RU.tryAgain)
  await noEnglish('saved but not reloaded')
  await page.unroute(answersUrl)

  await reloadResults(page, seed)
  await page.route(verdictUrl, (route) => route.fulfill(code(404, 'NOT_FOUND')))
  await page.route(answersUrl, async (route) => {
    const response = await route.fetch()
    const answers = (await response.json()) as { itemId: string }[]
    await route.fulfill({
      response,
      json: answers.filter((one) => one.itemId !== room),
    })
  })
  await button(RU.markCorrect).click()
  await expect(
    page.getByText('Этого ответа больше нет. Список обновлён.'),
  ).toBeVisible()
  await noEnglish('a gone answer')
  await page.unroute(verdictUrl)
  await page.unroute(answersUrl)

  // the list: capped, empty and failed
  const listUrl = '**/answers/unchecked'
  const entry = {
    lessonId: seed.lessons[0].id,
    lessonTitle: 'Приветствия',
    itemType: 'free-text',
    itemTitle: title,
    submittedAt: '2026-12-02T10:00:00Z',
  }
  await page.route(listUrl, (route) =>
    route.fulfill({
      json: Array.from({ length: 200 }, (_, i) => ({
        ...entry,
        itemId: `item-${i}`,
      })),
    }),
  )
  await reloadResults(page, seed)
  await expect(
    section.getByText(
      'Ответов на проверку в этом курсе: 200 или больше. Показаны 200 самых старых.',
    ),
  ).toBeVisible()
  await page.route(listUrl, (route) => route.fulfill({ json: [] }))
  await reloadResults(page, seed)
  await expect(section.getByText('Проверять нечего.')).toBeVisible()
  await noEnglish('an empty list')
  await page.route(listUrl, (route) =>
    route.fulfill(code(500, 'INTERNAL_ERROR')),
  )
  await reloadResults(page, seed)
  await expect(
    section.getByText('Не удалось загрузить список на проверку.'),
  ).toBeVisible()
  await expect(section.getByRole('button', { name: RU.tryAgain })).toBeVisible()
  await noEnglish('a failed list')
})

// A first load of the seeded lesson's results, in whatever language the teacher has.
async function reloadResults(page: Page, seed: Seeded) {
  await page.goto(resultsUrl(seed, 0))
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
  await settle(page)
}

// No two of the visible buttons touch: a gap of at least --space-button-gap, across or down.
async function expectButtonsApart(scope: Locator, where: string) {
  const boxes = []
  for (const one of await scope.getByRole('button').all()) {
    const box = await one.boundingBox()
    if (box) boxes.push(box)
  }
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const across = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width))
      const down = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height))
      expect(Math.max(across, down), where).toBeGreaterThanOrEqual(11.5)
    }
  }
}

// Nothing in `main` or an open dialog runs out of the window or is cut inside its own box.
async function expectNothingClipped(page: Page, where: string) {
  await settle(page)
  const clipped = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const nodes = document.querySelectorAll(
      ':is(main, dialog[open]) :is(h1, h2, p, a, button, label, textarea, li, span)',
    )
    return [...nodes]
      .filter((node) => {
        const style = getComputedStyle(node)
        const box = node.getBoundingClientRect()
        // visually hidden text is clipped on purpose
        if (box.width <= 1 || style.visibility === 'hidden') return false
        const cut =
          style.overflowX !== 'visible' &&
          node.tagName !== 'TEXTAREA' &&
          node.scrollWidth > node.clientWidth
        return (
          box.left < -0.5 ||
          box.right > width + 0.5 ||
          cut ||
          style.textOverflow === 'ellipsis'
        )
      })
      .map((node) => `${node.tagName} ${node.textContent?.slice(0, 40)}`)
  })
  expect(clipped, where).toEqual([])
  await expectNoSideScroll(page, where)
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-course-students/R10-S2] The review fits a phone (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const letter = lang === 'ru' ? 'ш' : 'w'
    const first = `A${letter.repeat(59)}`
    const second = `B${letter.repeat(59)}`
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      [lessonOf(letter.repeat(60), [freeText(first), freeText(second)])],
      { studentName: 'Anna Smith' },
    )
    const [a, b] = seed.lessons[0].itemIds
    await putTextAnswer(page, seed, a, 'A small room.')
    await putTextAnswer(page, seed, b, LONG_ANSWER)
    await teacherReview(playwright, baseURL, seed, a, {
      result: 'correct',
      comment: letter.repeat(60),
    })
    await page.setViewportSize({ width: 360, height: 740 })
    await asTeacher(page, seed)
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await reloadResults(page, seed)

    const copy = lang === 'ru' ? ru : en
    const review = copy.lessonResults.review
    const button = (name: string, title: string) =>
      page.getByRole('button', { name: `${name}: ${title}`, exact: true })
    await expect(button(review.takeBack, first)).toBeVisible()
    await button(review.addComment, second).click()
    const field = page.getByRole('textbox', {
      name: `${review.comment}: ${second}`,
    })
    await field.fill(letter.repeat(60))
    await expect(page.getByRole('listitem').getByRole('link')).toBeVisible()
    await expectNothingClipped(page, 'list, rows, comment and editor')
    await expectButtonsApart(page.locator('main'), 'the rows')

    // the list link's target is focused clear of the tab bar
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.getByRole('listitem').getByRole('link').click()
    const heading = itemHeading(page, second)
    await expect(heading).toBeFocused()
    await expectInView(page, second)
    const bar = (await page
      .getByRole('navigation', { name: copy.rail.label })
      .boundingBox())!
    const box = (await heading.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y)

    const dialog = page.getByRole('dialog')
    for (const open of [
      button(review.removeComment, first),
      button(review.cancel, second),
    ]) {
      await open.click()
      await expect(dialog).toBeVisible()
      await expectNothingClipped(page, 'a dialog')
      await expectButtonsApart(dialog, 'the dialog')
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    }
  })
}

test('[web-course-students/R10-S3] The review works by keyboard alone', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}: Fixtures & { browserName: string; isMobile: boolean }) => {
  test.skip(
    browserName === 'webkit' && isMobile,
    'Mobile WebKit emulation moves no focus with the Tab key',
  )
  test.slow()
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [lessonOf('Greetings', [photoItem('Notebook'), freeText('Your day')])],
    { studentName: 'Anna Smith', targetLanguage: 'en' },
  )
  await page.goto(lessonUrl(seed))
  await sendPhoto(page, 0)
  const day = seed.lessons[0].itemIds[1]
  await putTextAnswer(page, seed, day, 'I read a book.')
  await teacherReview(playwright, baseURL, seed, day, { comment: 'Nearly.' })
  await asTeacher(page, seed)
  await reloadResults(page, seed)
  await expect(page.getByRole('button', { name: /^Edit/ })).toHaveCount(1)
  const tab = tabKey(browserName)

  const focused = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      if (el === document.body) return '<body>'
      return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? ''
    })
  // Tab (or Shift+Tab) until the control of this name has focus.
  const tabTo = async (name: string | RegExp, back = false) => {
    const seen: string[] = []
    for (let step = 0; step < 30; step++) {
      await page.keyboard.press(back ? `Shift+${tab}` : tab)
      const now = await focused()
      seen.push(now)
      if (typeof name === 'string' ? now === name : name.test(now)) return
    }
    throw new Error(`${name} not reached: ${seen.join(' | ')}`)
  }
  const onControl = async (name: string) => {
    await expect.poll(focused).toBe(name)
  }

  // the order, and the ring on each stop: the list links, then per item the answer's own
  // controls, the verdict buttons, the comment's controls
  await tabTo('Notebook: Greetings')
  const stops = ['Notebook: Greetings']
  const expectRing = async () => {
    const ring = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement!)
      return `${style.outlineStyle} ${style.outlineWidth}`
    })
    expect(ring, await focused()).toBe('solid 2px')
  }
  await expectRing()
  for (let step = 0; step < 8; step++) {
    await page.keyboard.press(tab)
    stops.push(await focused())
    await expectRing()
  }
  expect(stops).toEqual([
    'Notebook: Greetings',
    'Your day: Greetings',
    expect.stringMatching(/photo 1 of 1/i),
    'Mark correct: Notebook',
    'Mark not correct: Notebook',
    'Add comment: Notebook',
    'Mark correct: Your day',
    'Mark not correct: Your day',
    'Edit comment: Your day',
  ])

  const saved = async (title: string) => {
    await expect(
      page
        .locator('main section', { has: itemHeading(page, title) })
        .getByRole('status'),
    ).toHaveText('Saved.')
  }

  // follow a list link
  await tabTo('Your day: Greetings', true)
  await tabTo('Notebook: Greetings', true)
  await page.keyboard.press('Enter')
  await expect(itemHeading(page, 'Notebook')).toBeFocused()

  // mark, take back
  await tabTo('Mark correct: Notebook')
  await page.keyboard.press('Space')
  await saved('Notebook')
  await onControl('Mark correct: Notebook')
  await tabTo('Take back verdict: Notebook')
  await expectRing()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('button', { name: 'Take back verdict: Notebook' }),
  ).toHaveCount(0)
  await saved('Notebook')
  await onControl('Mark correct: Notebook')
  await tabTo('Mark not correct: Notebook')
  await page.keyboard.press('Enter')
  await saved('Notebook')
  await onControl('Mark not correct: Notebook')

  // add and save
  await tabTo('Add comment: Notebook')
  await page.keyboard.press('Enter')
  await onControl('Comment: Notebook')
  await page.keyboard.type('Good.')
  await tabTo('Save: Notebook')
  await expectRing()
  await page.keyboard.press('Space')
  await saved('Notebook')
  await onControl('Edit comment: Notebook')

  // edit and cancel, unchanged and changed
  await page.keyboard.press('Enter')
  await onControl('Comment: Notebook')
  await tabTo('Cancel: Notebook')
  await page.keyboard.press('Enter')
  await onControl('Edit comment: Notebook')
  await page.keyboard.press('Enter')
  await page.keyboard.type(' More.')
  await tabTo('Cancel: Notebook')
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await onControl(en.items.discard.cancel)
  await page.keyboard.press('Escape')
  await onControl('Cancel: Notebook')
  await page.keyboard.press('Space')
  await tabTo(en.items.discard.confirm)
  await page.keyboard.press('Enter')
  await onControl('Edit comment: Notebook')

  // remove
  await tabTo('Remove comment: Notebook')
  await page.keyboard.press('Enter')
  await onControl(en.lessonResults.review.keep)
  await page.keyboard.press('Escape')
  await onControl('Remove comment: Notebook')
  await page.keyboard.press('Enter')
  await tabTo(en.lessonResults.review.removeComment)
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await onControl('Add comment: Notebook')
})

test('[web-course-students/R10-S4] The review works at 200% zoom', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      lessonOf('Greetings', [
        freeText('Describe your room'),
        freeText('Your day'),
      ]),
    ],
    { studentName: 'Anna Smith' },
  )
  const [room, day] = seed.lessons[0].itemIds
  await putTextAnswer(page, seed, room, 'A small room.')
  await putTextAnswer(page, seed, day, 'I read a book.')
  await teacherReview(playwright, baseURL, seed, room, {
    result: 'correct',
    comment: 'Nearly.',
  })
  await asTeacher(page, seed)
  // 200% zoom halves the window: 640 x 400 CSS px from 1280 x 800
  await page.setViewportSize({ width: 640, height: 400 })
  await reloadResults(page, seed)
  const button = (name: string, title: string) =>
    page.getByRole('button', { name: `${name}: ${title}`, exact: true })

  // a row alert and an open editor
  await page.route(`**/items/${day}/answer/verdict`, (route) =>
    route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR' } }),
  )
  await button('Mark correct', 'Your day').click()
  await expect(page.getByRole('alert')).toHaveText(en.errors.generic)
  await button('Add comment', 'Your day').click()
  const field = page.getByRole('textbox', { name: 'Comment: Your day' })
  await field.fill('Half a thought')
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expectNothingClipped(page, 'the page at 200%')

  // every control of the page can be scrolled clear of the bars
  for (const control of await page
    .locator('main')
    .locator('a, button, textarea')
    .all()) {
    await control.evaluate((node) =>
      node.scrollIntoView({ block: 'center', behavior: 'instant' }),
    )
    await expect.poll(() => notHidden(control)).toBe(true)
  }
  await button('Save', 'Your day').click()
  await expect(button('Edit comment', 'Your day')).toBeFocused()
  await button('Remove comment', 'Describe your room').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectNothingClipped(page, 'the dialog at 200%')
})
