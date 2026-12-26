import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import { ACCEPT } from '../src/api/headers'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, loginInUi } from './accounts'
import { csrf } from './itemSetup'
import {
  expectNoSideScroll,
  gapSegment,
  putAnswer,
  putTextAnswer,
  seedStudent,
  textSegment,
  widenText,
  type Seeded,
  type SeedItem,
} from './studentSetup'

// The attempts line and the "Hidden from students" badge of the teacher's results page
// (web-course-students R15 and R16), on the real backend.

type Fixtures = {
  page: Page
  playwright: PlaywrightWorkerArgs['playwright']
  baseURL: string | undefined
}

type Copy = typeof en | typeof ru

const gapFill = (title: string, ...gaps: string[][]): SeedItem => ({
  type: 'gap-fill',
  title,
  payload: {
    segments: [
      textSegment('Sentence with '),
      ...gaps.flatMap((answers) => [
        gapSegment(...answers),
        textSegment(' and '),
      ]),
    ],
  },
})
const cats = gapFill('Cats', ['cat', 'kitty'], ['mat', 'rug'])
const WRONG = ['kitty', 'dog']

const seedLesson = (
  { page, playwright, baseURL }: Fixtures,
  items: SeedItem[],
  languages: { instructionLanguage?: string; targetLanguage?: string } = {},
) =>
  seedStudent(
    page,
    playwright,
    baseURL,
    [{ title: 'Greetings', open: true, parts: [{ title: 'Warm-up', items }] }],
    languages,
  )

const answer = async (
  page: Page,
  seed: Seeded,
  item: number,
  times: number,
  words = WRONG,
) => {
  for (let index = 0; index < times; index += 1) {
    // The same answer again is not counted, so each earlier one is another wrong one; the
    // stored answer is `words`.
    const sent = index === times - 1 ? words : words.map(() => `no ${index}`)
    await putAnswer(page, seed, 0, seed.lessons[0].itemIds[item], sent)
  }
}

async function asTeacher(page: Page, seed: Seeded) {
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
}

// The address of an item in the teacher's part (the seed has one part).
async function itemPath(page: Page, seed: Seeded, item: number) {
  const lesson = `/api/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}`
  const response = await page.request.get(`${lesson}/parts`, {
    headers: { Accept: ACCEPT },
  })
  expect(response.status(), 'the parts').toBe(200)
  const [part] = (await response.json()) as { id: string }[]
  return `${lesson}/parts/${part.id}/items/${seed.lessons[0].itemIds[item]}`
}

async function setLimit(
  page: Page,
  seed: Seeded,
  item: number,
  max: number | null,
) {
  const path = `${await itemPath(page, seed, item)}/attempts`
  const headers = await csrf(page)
  const response =
    max === null
      ? await page.request.delete(path, { headers })
      : await page.request.put(path, { headers, data: { maxAttempts: max } })
  expect(response.ok(), `the limit ${max}`).toBeTruthy()
}

async function setHidden(
  page: Page,
  seed: Seeded,
  item: number,
  hidden: boolean,
) {
  const path = `${await itemPath(page, seed, item)}/teacher-only`
  const headers = await csrf(page)
  const response = hidden
    ? await page.request.put(path, { headers })
    : await page.request.delete(path, { headers })
  expect(response.ok(), `hidden ${hidden}`).toBeTruthy()
}

const resultsUrl = (seed: Seeded) =>
  `/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${seed.lessons[0].id}`

const itemOf = (page: Page, title: string) =>
  page.locator('main section', {
    has: page.getByRole('heading', { level: 2, name: title, exact: true }),
  })

// The badge itself (the outermost span that reads its words) and the attempts line.
const badgeOf = (section: Locator, copy: Copy = en) =>
  section
    .locator('span')
    .filter({ hasText: new RegExp(`^${copy.items.hidden.label}$`) })
    .first()
const attemptsText = (used: number, max: number, copy: Copy = en) =>
  copy.lessonResults.attempts
    .replace('{{used, number}}', String(used))
    .replace('{{max, number}}', String(max))
const attemptsOf = (section: Locator, copy: Copy = en) =>
  section.locator('p', {
    hasText: new RegExp(
      `^${copy.lessonResults.attempts.slice(0, copy.lessonResults.attempts.indexOf(':'))}:`,
    ),
  })

// A hidden, limited gap-fill answered wrong `times`, the page logged in as its teacher.
async function hiddenAndLimited(
  fixtures: Fixtures,
  {
    title = 'Cats',
    times = 1,
    languages = {},
  }: {
    title?: string
    times?: number
    languages?: { instructionLanguage?: string; targetLanguage?: string }
  } = {},
) {
  const { page } = fixtures
  const seed = await seedLesson(fixtures, [{ ...cats, title }], languages)
  await answer(page, seed, 0, times)
  await asTeacher(page, seed)
  await setLimit(page, seed, 0, 3)
  await setHidden(page, seed, 0, true)
  return seed
}

test.describe('R15 attempts and the marker', () => {
  test('[web-course-students/R15-S1] A limited, a hidden and a plain entry', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    // given a limited item answered twice, a hidden written answer and a plain item
    const room: SeedItem = {
      type: 'free-text',
      title: 'Describe your room',
      payload: { prompt: 'Describe your room.' },
    }
    const seed = await seedLesson({ page, playwright, baseURL }, [
      cats,
      room,
      gapFill('Dogs', ['dog']),
    ])
    await answer(page, seed, 0, 2)
    await putTextAnswer(
      page,
      seed,
      seed.lessons[0].itemIds[1],
      'A small room with a green door.',
    )
    await answer(page, seed, 2, 1, ['dog'])
    await asTeacher(page, seed)
    await setLimit(page, seed, 0, 3)
    await setHidden(page, seed, 1, true)

    // when the teacher opens the results page
    await page.goto(resultsUrl(seed))

    // then "Cats" has the result, the attempts and the rows, with no badge
    const first = itemOf(page, 'Cats')
    await expect(first).toHaveText(
      new RegExp(
        `^Cats\\s*Not correct\\s*${attemptsText(2, 3)}\\s*Correct\\s*Gap 1.*kitty.*Gap 2.*dog.*Right answer: mat or rug\\s*${en.lessonResults.review.addComment}$`,
      ),
    )
    await expect(badgeOf(first)).toHaveCount(0)
    // the hidden one has the badge and the answer, with no attempts line
    const second = itemOf(page, 'Describe your room')
    await expect(second).toHaveText(
      new RegExp(
        `^Describe your room\\s*${en.items.hidden.label}\\s*Waiting for the teacher.*A small room with a green door\\.`,
      ),
    )
    await expect(badgeOf(second)).toBeVisible()
    await expect(attemptsOf(second)).toHaveCount(0)
    // the plain one has neither
    const third = itemOf(page, 'Dogs')
    await expect(third).toHaveText(/^Dogs\s*Correct\s*Correct\s*Gap 1.*dog/)
    await expect(badgeOf(third)).toHaveCount(0)
    await expect(attemptsOf(third)).toHaveCount(0)
  })

  test('[web-course-students/R15-S2] An item that is both hidden and limited', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    // given a limited item answered once, then hidden
    const seed = await hiddenAndLimited({ page, playwright, baseURL })

    // when the teacher opens the results page
    await page.goto(resultsUrl(seed))

    // then the entry reads heading, badge, result, attempts, rows
    await expect(itemOf(page, 'Cats')).toHaveText(
      new RegExp(
        `^Cats\\s*${en.items.hidden.label}\\s*Not correct\\s*${attemptsText(1, 3)}\\s*Correct\\s*Gap 1.*Gap 2`,
      ),
    )
    await expect(badgeOf(itemOf(page, 'Cats'))).toBeVisible()
  })

  test('[web-course-students/R15-S3] A correct answer to a limited item', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    // given a limited item answered correctly at once
    const seed = await seedLesson({ page, playwright, baseURL }, [cats])
    await answer(page, seed, 0, 1, ['cat', 'mat'])
    await asTeacher(page, seed)
    await setLimit(page, seed, 0, 3)

    // when the teacher opens the results page
    await page.goto(resultsUrl(seed))

    // then the line follows "Correct"
    const result = itemOf(page, 'Cats').locator('p').first()
    await expect(result).toHaveText(en.studentLesson.result.correct)
    await expect(result.locator('xpath=following-sibling::*[1]')).toHaveText(
      attemptsText(1, 3),
    )
  })

  test('[web-course-students/R15-S4] A lowered limit, then no limit and not hidden', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    // given an item answered twice, hidden, its limit lowered to 1
    const seed = await hiddenAndLimited(
      { page, playwright, baseURL },
      { times: 2 },
    )
    await setLimit(page, seed, 0, 1)

    // when the teacher opens the results page
    await page.goto(resultsUrl(seed))

    // then the badge shows and the numbers are as sent
    const section = itemOf(page, 'Cats')
    await expect(badgeOf(section)).toBeVisible()
    await expect(attemptsOf(section)).toHaveText(attemptsText(2, 1))

    // and without the limit and the flag a reload shows neither
    await setLimit(page, seed, 0, null)
    await setHidden(page, seed, 0, false)
    await page.reload()
    await expect(section).toHaveText(/^Cats\s*Not correct\s*Correct\s*Gap 1/)
    await expect(badgeOf(section)).toHaveCount(0)
    await expect(attemptsOf(section)).toHaveCount(0)
  })
})

// The box of `target` and of each line of its text lie inside the column: the page's content
// box, never wider than the window. Nothing inside `target` overflows it.
async function expectInside(target: Locator, where: string) {
  await expect(target, where).toBeVisible()
  const found = await target.evaluate((el) => {
    const main = document.querySelector('main')!
    const style = getComputedStyle(main)
    const box = main.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(el)
    const rects = [el.getBoundingClientRect(), ...range.getClientRects()]
    return {
      left: box.left + parseFloat(style.paddingLeft),
      right:
        Math.min(box.right, document.documentElement.clientWidth) -
        parseFloat(style.paddingRight),
      from: Math.min(...rects.map((rect) => rect.left)),
      to: Math.max(...rects.map((rect) => rect.right)),
      overflow: el.scrollWidth - el.clientWidth,
    }
  })
  expect(found.from, `${where}: left`).toBeGreaterThanOrEqual(found.left - 0.5)
  expect(found.to, `${where}: right`).toBeLessThanOrEqual(found.right + 0.5)
  expect(found.overflow, `${where}: clipped`).toBeLessThanOrEqual(1)
}

// Where the first line of the text of an element starts.
const textStart = (target: Locator) =>
  target.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getClientRects()[0].left
  })

test.describe('R16 Russian, phones and keyboard', () => {
  test('[web-course-students/R16-S1] Both texts read in Russian in an English course', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    // given the UI in Russian and a hidden limited item of an English course
    const seed = await hiddenAndLimited(
      { page, playwright, baseURL },
      {
        times: 2,
        languages: { instructionLanguage: 'ru', targetLanguage: 'en' },
      },
    )
    await page.setViewportSize({ width: 1280, height: 800 })
    await chooseLanguage(page, 'ru')

    // when the teacher opens the results page
    await page.goto(resultsUrl(seed))

    // then both texts are Russian and neither is marked with the course's language
    const section = itemOf(page, 'Cats')
    const badge = badgeOf(section, ru)
    const line = attemptsOf(section, ru)
    await expect(badge).toHaveText(ru.items.hidden.label)
    await expect(line).toHaveText(attemptsText(2, 3, ru))
    await expect(section.getByText(en.items.hidden.label)).toHaveCount(0)
    await expect(section.getByText(/Attempts/)).toHaveCount(0)
    for (const text of [badge, line]) {
      expect(
        await text.evaluate((el) => {
          const marked = el.closest('[lang]')
          const main = document.querySelector('main')!
          return marked !== null && main.contains(marked)
        }),
      ).toBe(false)
    }
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  })

  for (const [code, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    test(`[web-course-students/R16-S2] Phones, wider text and 200% zoom in ${code}`, async ({
      page,
      playwright,
      baseURL,
    }: Fixtures) => {
      // given a hidden limited item with a title of 60 letters without spaces
      const title = 'w'.repeat(60)
      const seed = await hiddenAndLimited(
        { page, playwright, baseURL },
        { title },
      )
      await page.setViewportSize({ width: 1280, height: 800 })
      if (code === 'ru') await chooseLanguage(page, 'ru')

      const section = itemOf(page, title)
      const badge = badgeOf(section, copy)
      const line = attemptsOf(section, copy)
      const open = async (width: number, height: number, spacing?: string) => {
        await page.setViewportSize({ width, height })
        await page.goto(resultsUrl(seed))
        await expect(badge).toHaveText(copy.items.hidden.label)
        await expect(line).toHaveText(attemptsText(1, 3, copy))
        if (spacing) await widenText(page, spacing)
        await page.evaluate(() => document.fonts.ready.then(() => undefined))
      }
      const expectBoth = async (where: string) => {
        await expectInside(badge, `${where}: badge`)
        await expectInside(line, `${where}: line`)
      }

      // then with the normal font, at phone widths and at 200% zoom of 1280 px
      for (const [width, height] of [
        [360, 800],
        [320, 800],
        [640, 400],
      ]) {
        await open(width, height)
        await expectNoSideScroll(page, `${width}`)
        await expectBoth(`${width}`)
        const word = section.locator('p > span').first()
        await expect(word).toHaveText(copy.studentLesson.result.wrong)
        expect(
          Math.abs((await textStart(line)) - (await textStart(word))),
          `${width}: the attempts start under the result word`,
        ).toBeLessThanOrEqual(1)
      }
      // and with wider text; at 1em the words cannot fit on one line with any font
      for (const [width, spacing] of [
        [360, '0.12em'],
        [360, '0.2em'],
        [320, '0.12em'],
        [320, '0.2em'],
        [320, '1em'],
      ] as const) {
        await open(width, 800, spacing)
        await expectBoth(`${width} ${spacing}`)
      }
      // and the badge is not stretched where its words fit on one line
      await open(1280, 800)
      await expectBoth('1280')
      const widths = await badge.evaluate((el) => {
        const style = getComputedStyle(el)
        const range = document.createRange()
        range.selectNodeContents(el)
        return {
          badge: el.getBoundingClientRect().width,
          words:
            range.getBoundingClientRect().width +
            parseFloat(style.paddingLeft) +
            parseFloat(style.paddingRight),
        }
      })
      expect(Math.abs(widths.badge - widths.words)).toBeLessThanOrEqual(1)
    })
  }

  test('[web-course-students/R16-S3] Keyboard and reading order', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    // given the results page with a hidden limited entry
    const seed = await hiddenAndLimited({ page, playwright, baseURL })
    await page.goto(resultsUrl(seed))
    const section = itemOf(page, 'Cats')
    const badge = badgeOf(section)
    const line = attemptsOf(section)
    await expect(line).toBeVisible()

    // when the entry is read in document order
    const order = await section.evaluate(
      (el, label) => {
        const all = [...el.querySelectorAll('h2, span, p')]
        const at = (match: (node: Element) => boolean) => all.findIndex(match)
        return [
          at((node) => node.tagName === 'H2'),
          at((node) => node.textContent === label.badge),
          at(
            (node) => node.tagName === 'P' && node.textContent === label.result,
          ),
          at((node) => node.tagName === 'P' && node.textContent === label.line),
        ]
      },
      {
        badge: en.items.hidden.label,
        result: en.studentLesson.result.wrong,
        line: attemptsText(1, 3),
      },
    )

    // then heading, badge, result line, attempts line
    expect(order).not.toContain(-1)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    // and neither is focusable, holds anything focusable, or has a role or a name
    for (const text of [badge, line]) {
      expect(
        await text.evaluate((el) => {
          const focusable =
            'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]'
          return {
            focusable:
              el.matches(focusable) || el.querySelector(focusable) !== null,
            named: [el, ...el.querySelectorAll('*')].some(
              (node) =>
                node.hasAttribute('role') ||
                node.hasAttribute('aria-label') ||
                node.hasAttribute('aria-labelledby'),
            ),
          }
        }),
      ).toEqual({ focusable: false, named: false })
    }
  })
})
