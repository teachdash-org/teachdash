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
  fillChecked,
  loginContext,
  loginInUi,
} from './accounts'
import { settle } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  notHidden,
  putTextAnswer,
  resultBlock,
  seedStudent,
  teacherReview,
  type Seeded,
} from './studentSetup'

// The teacher's verdict and comment in the result block of the student lesson page
// (web-student-content R6, R7) against the real backend: a free-text answer, the teacher's
// verdict and comment through the teacher endpoints, the page logged in as the student.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

const day = {
  type: 'free-text',
  title: 'Your day',
  payload: { prompt: 'Describe your day.', minLength: 5, maxLength: 500 },
}

// 2000 UTF-16 units: line breaks, an emoji, a 60-letter word without spaces and a text that
// looks like markup and an address.
const longWord = 'abcdefghij'.repeat(6)
const markup = '<b>bold</b> **x** https://example.com'
const head = `First line 😀\nSecond line\n\n${longWord}\n${markup}\n`
const longComment = (
  head + 'lorem ipsum dolor sit amet '.repeat(80).slice(0, 2000 - head.length)
).trimEnd()

type Review = { result?: 'correct' | 'wrong'; comment?: string }

async function seed(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  review: Review,
  lang: Lang = 'en',
) {
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items: [day] }],
    },
  ])
  await putTextAnswer(page, seeded, seeded.lessons[0].itemIds[0], 'My day.')
  const stored = await teacherReview(
    playwright,
    baseURL,
    seeded,
    seeded.lessons[0].itemIds[0],
    review,
  )
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  return { seeded, ...stored }
}

async function openLesson(page: Page, seeded: Seeded, lang: Lang) {
  await page.goto(lessonUrl(seeded))
  await expect(
    page.getByRole('button', { name: copy(lang).studentLesson.send }),
  ).toBeVisible()
  await settle(page)
}

const form = (page: Page) => page.locator('main form').first()
const verdictOf = (page: Page, lang: Lang) =>
  form(page).getByText(
    lang === 'ru' ? /^Проверено учителем/ : /^Checked by your teacher/,
  )
const labelOf = (page: Page, lang: Lang) =>
  form(page).getByText(
    lang === 'ru' ? /^Комментарий учителя/ : /^Comment from your teacher/,
  )
const boxOf = (page: Page, lang: Lang) =>
  labelOf(page, lang).locator('xpath=..')

// Shows the stored instants as the page gets them, whatever the backend clock said.
async function fixInstants(page: Page, instant: string) {
  await page.route(
    '**/api/student/courses/*/lessons/*/answers',
    async (route) => {
      const response = await route.fetch()
      const entries = (await response.json()) as Record<string, unknown>[]
      await route.fulfill({
        response,
        json: entries.map((entry) => ({
          ...entry,
          checkedAt: instant,
          commentedAt: instant,
        })),
      })
    },
  )
}

for (const [zone, date] of [
  ['Pacific/Auckland', 'December 22, 2026'],
  ['UTC', 'December 21, 2026'],
] as const) {
  test.describe(`time zone ${zone}`, () => {
    test.use({ timezoneId: zone })

    test(`[web-student-content/R6-S6] Dates are shown in the browser's time zone ${zone}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      const { seeded } = await seed(page, playwright, baseURL, {
        result: 'wrong',
        comment: 'Look again',
      })
      await fixInstants(page, '2026-12-21T23:30:00Z')

      await openLesson(page, seeded, 'en')

      await expect(verdictOf(page, 'en')).toHaveText(
        `Checked by your teacher on ${date}`,
      )
      await expect(labelOf(page, 'en')).toHaveText(
        `Comment from your teacher on ${date}`,
      )
    })
  })
}

test('[web-student-content/R6-S7] A long comment is kept whole as text', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seeded } = await seed(page, playwright, baseURL, {
    result: 'wrong',
    comment: longComment,
  })
  await page.setViewportSize({ width: 360, height: 800 })

  await openLesson(page, seeded, 'en')

  const box = boxOf(page, 'en')
  const text = box.locator('p').nth(1)
  // the text is complete, with its line breaks, and nothing else is in the box
  expect(await text.evaluate((node) => node.textContent)).toBe(longComment)
  expect(await box.locator('*').count()).toBe(2)
  // the markup, the asterisks and the address appear as typed: no element, no tab stop
  await expect(text).toContainText(markup)
  await expect(box.locator('a, b, strong, em, button, [tabindex]')).toHaveCount(
    0,
  )
  expect(await box.getAttribute('lang')).toBeNull()
  await expect(text).toHaveCSS('white-space', /pre-wrap/)
  // the long word breaks inside the box, nothing is clipped or ended with an ellipsis
  const fit = await box.evaluate((node) => {
    const p = node.querySelectorAll('p')[1]
    const column = node.closest('form')!.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(p)
    return {
      boxRight: node.getBoundingClientRect().right,
      columnRight: column.right,
      textRight: Math.max(
        ...[...range.getClientRects()].map((rect) => rect.right),
      ),
      scrollWidth: p.scrollWidth,
      clientWidth: p.clientWidth,
      scrollHeight: p.scrollHeight,
      clientHeight: p.clientHeight,
      overflow: getComputedStyle(p).overflow,
      ellipsis: getComputedStyle(p).textOverflow,
    }
  })
  expect(fit.boxRight).toBeLessThanOrEqual(fit.columnRight + 0.5)
  expect(fit.textRight).toBeLessThanOrEqual(fit.boxRight + 0.5)
  expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth)
  expect(fit.scrollHeight).toBeLessThanOrEqual(fit.clientHeight + 1)
  expect(fit.overflow).toBe('visible')
  expect(fit.ellipsis).toBe('clip')
  // the second line starts below the first
  const lines = await text.evaluate((node) => {
    const at = (needle: string) => {
      const range = document.createRange()
      const data = node.firstChild!
      const index = (data.textContent ?? '').indexOf(needle)
      range.setStart(data, index)
      range.setEnd(data, index + needle.length)
      return range.getBoundingClientRect().top
    }
    return { first: at('First line'), second: at('Second line') }
  })
  expect(lines.second).toBeGreaterThan(lines.first)
  await expectNoSideScroll(page, 'long comment at 360 px')
})

const sizes = [
  { name: '360 px', width: 360, height: 800 },
  { name: '320 px', width: 320, height: 800 },
  { name: '200% zoom', width: 640, height: 400 },
]

for (const lang of ['en', 'ru'] as const) {
  test(`[web-student-content/R7-S2] The verdict and the comment fit a phone in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { seeded } = await seed(
      page,
      playwright,
      baseURL,
      { result: 'wrong', comment: longComment },
      lang,
    )
    await openLesson(page, seeded, lang)

    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height })
      await settle(page)
      const where = `${lang}, ${size.name}`
      const column = (await form(page).boundingBox())!
      const box = boxOf(page, lang)

      // the verdict line starts at the word's offset, wraps and fits
      const edges = await form(page).evaluate((formNode) => {
        const rects = (node: Element) => {
          const range = document.createRange()
          range.selectNodeContents(node)
          return [...range.getClientRects()]
        }
        const word = formNode.querySelector('p span')!
        const verdict = [...formNode.querySelectorAll('p')].find((p) =>
          /Checked by|Проверено/.test(p.textContent ?? ''),
        )!
        const lineRects = rects(verdict)
        return {
          wordX: rects(word)[0].x,
          verdictX: Math.min(...lineRects.map((rect) => rect.x)),
          verdictRight: Math.max(...lineRects.map((rect) => rect.right)),
          scrollWidth: verdict.scrollWidth,
          clientWidth: verdict.clientWidth,
        }
      })
      expect(
        Math.abs(edges.verdictX - edges.wordX),
        `${where}: verdict starts at the word`,
      ).toBeLessThanOrEqual(1.5)
      expect(edges.verdictRight, where).toBeLessThanOrEqual(
        column.x + column.width + 0.5,
      )
      expect(edges.scrollWidth, where).toBeLessThanOrEqual(edges.clientWidth)

      // the box fills the column and nothing scrolls sideways
      const boxBox = (await box.boundingBox())!
      expect(
        Math.abs(boxBox.width - column.width),
        `${where}: box`,
      ).toBeLessThan(1)
      await expectNoSideScroll(page, where)

      // the last answer is not hidden by the fixed tab bar
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await settle(page)
      await expect
        .poll(() => notHidden(box.locator('p').nth(1)), { message: where })
        .toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: copy(lang).rail.label })
        .boundingBox())!
      const bottom = (await box.boundingBox())!
      expect(bottom.y + bottom.height, `${where}: tab bar`).toBeLessThanOrEqual(
        bar.y + 0.5,
      )
    }
  })
}

const readable = `${[
  'The first paragraph explains in some detail what went well in your answer, and why the opening sentence works for the reader who has not seen the task.',
  'Then the second sentence drifts away from the question, so please read the task once more before you rewrite it in your own words.',
].join(' ')}\n\n${[
  'The next paragraph is about the grammar: watch the tense of the verbs, because you change it twice inside one short passage without a clear reason.',
  'Finally, check the spelling of the longer words, and send the answer again when you have fixed these points; I will read it gladly.',
].join(
  ' ',
)}\n\n${'Keep writing every day, even if only a few lines, because it is the habit that makes the sentences easier with time. '.repeat(3)}`.trim()

for (const lang of ['en', 'ru'] as const) {
  test(`[web-student-content/R6-S10] ${lang}: A long comment keeps a readable line length`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    expect(readable.length).toBeGreaterThan(800)
    const { seeded } = await seed(
      page,
      playwright,
      baseURL,
      { result: 'wrong', comment: readable },
      lang,
    )
    await page.setViewportSize({ width: 1280, height: 800 })
    await openLesson(page, seeded, lang)

    const box = boxOf(page, lang)
    const text = box.locator('p').nth(1)
    await expect(text).toHaveText(readable)
    // 50ch resolved in the page, in the text's own font, by a probe beside the text
    const measured = await text.evaluate((node) => {
      const probe = document.createElement('div')
      probe.style.cssText =
        'position:absolute;visibility:hidden;max-inline-size:50ch;inline-size:100vw;' +
        'padding:var(--space-group);background:var(--color-surface-sunken)'
      node.after(probe)
      const style = getComputedStyle(node)
      probe.style.font = style.font
      const result = {
        textWidth: node.getBoundingClientRect().width,
        cap: parseFloat(getComputedStyle(probe).maxWidth),
        capped: style.maxInlineSize,
        fill: getComputedStyle(probe).backgroundColor,
        padding: getComputedStyle(probe).paddingLeft,
      }
      probe.remove()
      return result
    })
    expect(measured.capped).not.toBe('none')
    expect(measured.cap).toBeGreaterThan(0)
    expect(measured.textWidth).toBeLessThanOrEqual(measured.cap + 0.5)
    // the text really is capped: the column is wider than the cap, so the text fills the cap
    const column = (await form(page).boundingBox())!
    expect(column.width).toBeGreaterThan(measured.cap + 100)
    expect(Math.abs(measured.textWidth - measured.cap)).toBeLessThanOrEqual(0.5)

    // the box still spans the column with the R6-S2 fill and padding
    const boxBox = (await box.boundingBox())!
    expect(Math.abs(boxBox.width - column.width)).toBeLessThan(1)
    await expect(box).toHaveCSS('background-color', measured.fill)
    await expect(box).toHaveCSS('padding-left', measured.padding)
    await expect(box).toHaveCSS('padding-top', measured.padding)
  })
}

test('[web-student-content/R6-S9] The student sees the teacher verdict and comment from the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seeded, checkedAt, commentedAt } = await seed(
    page,
    playwright,
    baseURL,
    { result: 'wrong', comment: 'See the second sentence' },
  )

  await openLesson(page, seeded, 'en')

  const dates = await page.evaluate(
    ([checked, commented]) => {
      const format = new Intl.DateTimeFormat('en', { dateStyle: 'long' })
      return [
        format.format(new Date(checked!)),
        format.format(new Date(commented!)),
      ]
    },
    [checkedAt, commentedAt],
  )
  const block = resultBlock(form(page))
  await expect(block.locator('p').first()).toHaveText(
    en.studentLesson.result.wrong,
  )
  await expect(verdictOf(page, 'en')).toHaveText(
    `Checked by your teacher on ${dates[0]}`,
  )
  await expect(labelOf(page, 'en')).toHaveText(
    `Comment from your teacher on ${dates[1]}`,
  )
  await expect(boxOf(page, 'en').locator('p').nth(1)).toHaveText(
    'See the second sentence',
  )

  // after a new send the block reads "Waiting for the teacher", with no verdict and no box:
  // the old comment is in the earlier check alone
  await fillChecked(
    form(page).getByRole('textbox'),
    'A second try of the answer.',
  )
  await form(page).getByRole('button', { name: en.studentLesson.send }).click()
  await expect(block.locator('p').first()).toHaveText(
    en.studentLesson.result.unchecked,
  )
  await expect(verdictOf(page, 'en')).toHaveCount(0)
  await expect(labelOf(page, 'en')).toHaveCount(0)
  const earlier = form(page).getByRole('group', {
    name: en.earlierCheck.titleStudent,
    exact: true,
  })
  await expect(page.getByText('See the second sentence')).toHaveCount(1)
  await expect(
    earlier.getByText('See the second sentence', { exact: true }),
  ).toBeVisible()
  await expect(
    earlier.getByText(en.studentLesson.result.wrong, { exact: true }),
  ).toBeVisible()
  await expect(
    earlier.getByText(`Checked on ${dates[0]}`, { exact: true }),
  ).toBeVisible()
})

// The earlier check after an answer is sent again (web-student-content R14, R15), with the
// teacher's two pages (web-course-students R14).

// A `new` homework of the item, made by the teacher as a request context of its own.
async function createHomework(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seeded: Seeded,
) {
  const context = await loginContext(
    playwright,
    baseURL,
    seeded.teacher.email,
    seeded.teacher.password,
  )
  const created = await context.post(
    `/api/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/homework`,
    {
      headers: await csrfHeaders(context),
      data: { title: 'Week 1', itemIds: seeded.lessons[0].itemIds },
    },
  )
  expect(created.status(), 'creating the homework').toBe(201)
  const { id } = (await created.json()) as { id: string }
  await context.dispose()
  return id
}

// The student answers, the item is put in a homework and the teacher reviews the answer.
async function seedHomework(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  review: Review,
) {
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items: [day] }],
    },
  ])
  const itemId = seeded.lessons[0].itemIds[0]
  await putTextAnswer(page, seeded, itemId, 'My day.')
  const homeworkId = await createHomework(playwright, baseURL, seeded)
  await teacherReview(playwright, baseURL, seeded, itemId, review)
  return { seeded, itemId, homeworkId }
}

async function signInAsTeacher(page: Page, seeded: Seeded) {
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  // A `goto` while the course list loads cancels the request, and WebKit reports an error.
  await expect(
    page.getByRole('link', { name: seeded.courseTitle, exact: true }),
  ).toBeVisible()
}

const teacherStudentUrl = (seeded: Seeded) =>
  `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}`

const earlierGroup = (page: Page, title: string) =>
  page.getByRole('group', { name: title, exact: true })

test('[web-student-content/R14-S8] The whole flow against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const comment = 'See the second sentence'
  const { seeded, homeworkId } = await seedHomework(page, playwright, baseURL, {
    result: 'wrong',
    comment,
  })
  const expectEarlier = async (title: string) => {
    const group = earlierGroup(page, title)
    await expect(
      group.getByText(en.studentLesson.result.wrong, { exact: true }),
    ).toBeVisible()
    await expect(group.getByText(comment, { exact: true })).toBeVisible()
  }
  const expectStudentSees = async () => {
    // the result line: the live region may announce the same word
    await expect(resultBlock(form(page)).locator('p').first()).toHaveText(
      en.studentLesson.result.unchecked,
    )
    await expectEarlier(en.earlierCheck.titleStudent)
  }

  await openLesson(page, seeded, 'en')
  await fillChecked(
    form(page).getByRole('textbox'),
    'A second try of the answer.',
  )
  await form(page).getByRole('button', { name: en.studentLesson.send }).click()

  // without a reload, after one, and on the homework page
  await expectStudentSees()
  await page.reload()
  await expectStudentSees()
  await page.goto(`/student/homework/${homeworkId}`)
  await expectStudentSees()

  // both teacher pages
  await signInAsTeacher(page, seeded)
  await page.goto(
    `${teacherStudentUrl(seeded)}/lessons/${seeded.lessons[0].id}`,
  )
  await expectEarlier(en.earlierCheck.title)
  await page.goto(`${teacherStudentUrl(seeded)}/homework/${homeworkId}`)
  await expectEarlier(en.earlierCheck.title)
})

// The comment of the earlier check: it wraps, is complete and is at most 50ch wide.
async function expectWholeComment(comment: Locator, where: string) {
  expect(await comment.evaluate((node) => node.textContent), where).toBe(
    longComment,
  )
  await expect(comment).toHaveCSS('white-space', /pre-wrap/)
  const fit = await comment.evaluate((node) => {
    const probe = document.createElement('div')
    probe.style.font = getComputedStyle(node).font
    probe.style.position = 'absolute'
    probe.style.visibility = 'hidden'
    probe.style.inlineSize = '50ch'
    node.after(probe)
    const cap = probe.getBoundingClientRect().width
    probe.remove()
    const top = (needle: string) => {
      const range = document.createRange()
      const data = node.firstChild!
      const index = (data.textContent ?? '').indexOf(needle)
      range.setStart(data, index)
      range.setEnd(data, index + needle.length)
      return range.getBoundingClientRect().top
    }
    const range = document.createRange()
    range.selectNodeContents(node)
    return {
      cap,
      width: node.getBoundingClientRect().width,
      textRight: Math.max(
        ...[...range.getClientRects()].map((rect) => rect.right),
      ),
      window: document.documentElement.clientWidth,
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
      first: top('First line'),
      second: top('Second line'),
    }
  })
  expect(fit.cap, where).toBeGreaterThan(0)
  expect(fit.width, `${where}: 50ch`).toBeLessThanOrEqual(fit.cap + 0.5)
  expect(fit.textRight, where).toBeLessThanOrEqual(fit.window + 0.5)
  expect(fit.scrollWidth, where).toBeLessThanOrEqual(fit.clientWidth)
  expect(fit.second, `${where}: line breaks`).toBeGreaterThan(fit.first)
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-student-content/R15-S5] Phones and zoom in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.slow()
    const { seeded, itemId, homeworkId } = await seedHomework(
      page,
      playwright,
      baseURL,
      { result: 'wrong', comment: longComment },
    )
    await putTextAnswer(page, seeded, itemId, 'A second try of the answer.')
    await teacherReview(playwright, baseURL, seeded, itemId, {
      result: 'correct',
      comment: 'Much better.',
    })
    const text = copy(lang)
    const setLanguage = (code: Lang) =>
      page.evaluate(
        (value) => localStorage.setItem('teachdash.lang', value),
        code,
      )

    // the earlier check beside the current review, at every size
    const expectFits = async (url: string, title: string) => {
      await page.goto(url)
      const group = earlierGroup(page, title)
      for (const size of sizes) {
        await page.setViewportSize({ width: size.width, height: size.height })
        const where = `${lang}, ${size.name}, ${url}`
        await expect(group, where).toBeVisible()
        await expect(
          page.getByText('Much better.', { exact: true }),
          where,
        ).toBeVisible()
        await settle(page)
        await expectWholeComment(group.locator('p').last(), where)
        await expectNoSideScroll(page, where)

        // the last control is not hidden by the fixed tab bar
        const last = page.locator('main').getByRole('button').last()
        await page.evaluate(() =>
          window.scrollTo(0, document.body.scrollHeight),
        )
        await settle(page)
        await expect.poll(() => notHidden(last), { message: where }).toBe(true)
        const bar = (await page
          .getByRole('navigation', { name: text.rail.label })
          .boundingBox())!
        const box = (await last.boundingBox())!
        expect(box.y + box.height, `${where}: tab bar`).toBeLessThanOrEqual(
          bar.y + 0.5,
        )
      }
    }

    await setLanguage(lang)
    await expectFits(lessonUrl(seeded), text.earlierCheck.titleStudent)
    await expectFits(
      `/student/homework/${homeworkId}`,
      text.earlierCheck.titleStudent,
    )

    // the login helper uses the English labels and a wide window
    await setLanguage('en')
    await page.setViewportSize({ width: 1280, height: 800 })
    await signInAsTeacher(page, seeded)
    await setLanguage(lang)
    await expectFits(
      `${teacherStudentUrl(seeded)}/lessons/${seeded.lessons[0].id}`,
      text.earlierCheck.title,
    )
    await expectFits(
      `${teacherStudentUrl(seeded)}/homework/${homeworkId}`,
      text.earlierCheck.title,
    )
  })
}
