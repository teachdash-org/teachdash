import {
  expect,
  test,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { csrfHeaders, loginContext, loginInUi } from './accounts'
import { settle } from './layout'
import {
  closeLessonForStudent,
  greetings,
  lessonUrl,
  notHidden,
  putAnswer,
  putTextAnswer,
  seedStudent,
  teacherReview,
  type Seeded,
  type SeedItem,
  type SeedLesson,
} from './studentSetup'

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
