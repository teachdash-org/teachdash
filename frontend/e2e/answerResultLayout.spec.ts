import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { loginInUi } from './accounts'
import { settle } from './layout'
import {
  colours,
  lessonUrl,
  putTextAnswer,
  resultBlock,
  seedStudent,
  teacherReview,
  textSegment,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// Where the result rows, the banner and "Check" of the three answer types stand
// (web-student-content R4, R5).

const verbs: SeedItem = {
  type: 'dropdown',
  title: 'Verbs',
  payload: {
    segments: [
      textSegment('The cat '),
      { type: 'gap', options: ['is', 'was'], correct: 0 },
      textSegment(' here, the '),
      { type: 'gap', options: ['dog', 'cat'], correct: 0 },
      textSegment(' and it '),
      { type: 'gap', options: ['was', 'were'], correct: 0 },
      textSegment(' late.'),
    ],
  },
}
const words: SeedItem = {
  type: 'matching',
  title: 'Words',
  payload: {
    pairs: [
      { left: 'apple', right: 'яблоко' },
      { left: 'dog', right: 'собака' },
      { left: 'house', right: 'дом' },
    ],
  },
}

// One answer per item with a correct and a wrong unit.
const answers = [
  ['kitty', 'nope', 'mat'],
  [0, 1, 0],
  ['яблоко', 'дом', 'собака'],
]

async function seed(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
) {
  return seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items: [colours, verbs, words] }],
    },
  ])
}

const rightAnswers = [
  ['kitty', 'dog', 'mat'],
  [0, 0, 0],
  ['яблоко', 'собака', 'дом'],
]

async function answerAll(page: Page, seeded: Seeded, sent = answers) {
  const lesson = seeded.lessons[0]
  const token = (await page.context().cookies()).find(
    (cookie) => cookie.name === 'XSRF-TOKEN',
  )!.value
  for (const [index, answer] of sent.entries()) {
    const response = await page.request.put(
      `/api/student/courses/${seeded.courseId}/lessons/${lesson.id}/items/${lesson.itemIds[index]}/answer`,
      { headers: { 'X-XSRF-TOKEN': token }, data: { answer } },
    )
    expect(response.status(), 'sending an answer').toBe(200)
  }
}

const sendButtons = (page: Page) =>
  page.getByRole('button', { name: en.studentLesson.check, exact: true })

const { correct, wrong } = en.studentLesson.result
const wrongPair = (answer: string) =>
  `${wrong} ${en.items.matching.result.rightAnswer.replace('{{answer}}', () => answer)}`
// What the left items of the matching say after `answers`, in the left order.
const storedMarks = [correct, wrongPair('собака'), wrongPair('дом')]

// The marked left items of the matching, the third form, by their descriptions.
async function expectMarkedMatching(page: Page, says: string[]) {
  const marked = page
    .locator('main form')
    .nth(2)
    .locator('button[aria-describedby]')
  await expect(marked).toHaveCount(says.length)
  for (const [index, text] of says.entries()) {
    await expect(marked.nth(index)).toHaveAccessibleDescription(text)
  }
}

async function openLesson(page: Page, seeded: Seeded) {
  await page.goto(lessonUrl(seeded))
  await expect(sendButtons(page)).toHaveCount(3)
  await settle(page)
}

async function tokenPx(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('div')
    probe.style.width = `var(${name})`
    document.body.append(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    return width
  }, token)
}

// The vertical edges of a form: where the View ends (with its unit messages), the banner,
// the "Check" button and the result block.
function edges(page: Page, index: number) {
  return page
    .locator('form')
    .nth(index)
    .evaluate((form) => {
      const button = form.querySelector('button[type="submit"]')!
      const banner = form.querySelector('[role="alert"]')
      const children = [...form.children]
      const sendAt = children.findIndex((child) => child.contains(button))
      const view = children
        .slice(0, sendAt)
        .map((child) => child.getBoundingClientRect())
        .filter((box) => box.height > 1)
      const send = button.getBoundingClientRect()
      // the result block is the child with the result line; "Answer again" follows it (R8-S1)
      const result = children.find((child) =>
        child.querySelector(':scope > [tabindex="-1"] p'),
      )
      return {
        viewEnd: Math.max(...view.map((box) => box.bottom)),
        banner: banner?.getBoundingClientRect().toJSON() as DOMRect | undefined,
        sendTop: send.top,
        sendBottom: send.bottom,
        resultTop: result?.getBoundingClientRect().top,
      }
    })
}

function expectGap(actual: number, expected: number, what: string) {
  expect(Math.abs(actual - expected), `${what}: ${actual}px`).toBeLessThan(1)
}

for (const width of [1280, 360]) {
  test(`[web-student-content/R4-S19] The View stands apart from the banner and Send at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    const seeded = await seed(page, playwright, baseURL)
    await openLesson(page, seeded)
    const block = await tokenPx(page, '--space-block')
    const group = await tokenPx(page, '--space-group')

    const expectSendUnderView = async (state: string) => {
      for (const index of [0, 1, 2]) {
        await settle(page)
        const at = await edges(page, index)
        expect(at.banner).toBeUndefined()
        expectGap(at.sendTop - at.viewEnd, block, `${state}, item ${index}`)
      }
    }
    await expectSendUnderView('idle')

    // Unit messages: gap fill from a stubbed 400, the others from their own check.
    await page.route(
      `**/items/${seeded.lessons[0].itemIds[0]}/answer`,
      (route) =>
        route.fulfill({
          status: 400,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            status: 400,
            code: 'VALIDATION_FAILED',
            errors: [{ field: 'answer[0]', code: 'TOO_LONG' }],
          }),
        }),
    )
    for (const index of [0, 1, 2]) {
      await sendButtons(page).nth(index).click()
      await expect(
        page
          .locator('form')
          .nth(index)
          .locator('[aria-invalid="true"]')
          .first(),
      ).toBeVisible()
      await expect(sendButtons(page).nth(index)).toBeEnabled()
    }
    await expectSendUnderView('unit messages')

    // A stored result, then a refused send for the banner.
    await page.unrouteAll()
    await answerAll(page, seeded)
    await openLesson(page, seeded)
    await expect(page.locator('form > div > [tabindex="-1"] p')).toHaveCount(3)
    await page.route('**/items/*/answer', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
      }),
    )
    for (const index of [0, 1, 2]) {
      await settle(page)
      const idle = await edges(page, index)
      expectGap(idle.resultTop! - idle.sendBottom, block, `result ${index}`)

      await sendButtons(page).nth(index).click()
      await expect(
        page.locator('form').nth(index).getByRole('alert'),
      ).toHaveText(en.studentLesson.sendFailed)
      await expect(sendButtons(page).nth(index)).toBeEnabled()
      await settle(page)
      const at = await edges(page, index)
      expectGap(at.banner!.top - at.viewEnd, block, `banner, item ${index}`)
      expectGap(at.sendTop - at.banner!.bottom, group, `Check, item ${index}`)
      expectGap(at.resultTop! - at.sendBottom, block, `result ${index}`)
    }

    // Right answers: no send row and no empty space for it.
    await page.unrouteAll()
    await answerAll(page, seeded, rightAnswers)
    await page.goto(lessonUrl(seeded))
    // gap fill, dropdown and matching mark their units in place and draw no list
    await expect(page.locator('form > div > [tabindex="-1"] p')).toHaveCount(3)
    await expectMarkedMatching(page, Array(3).fill(correct))
    await expect(page.locator('form ol[aria-label]')).toHaveCount(0)
    await expect(page.locator('form button[type="submit"]')).toHaveCount(0)
    await settle(page)
    for (const index of [0, 1, 2]) {
      const gapUnderView = await page
        .locator('form')
        .nth(index)
        .evaluate((form) => {
          const children = [...form.children]
          // the hidden live region stands between the View and the result block
          const statusAt = children.findIndex(
            (child) => getComputedStyle(child).position === 'absolute',
          )
          const viewEnd = Math.max(
            ...children
              .slice(0, statusAt)
              .map((child) => child.getBoundingClientRect())
              .filter((box) => box.height > 1)
              .map((box) => box.bottom),
          )
          return children[statusAt + 1].getBoundingClientRect().top - viewEnd
        })
      expectGap(gapUnderView, block, `right result ${index}`)
    }
  })
}

// For each list of result rows: where every line of text and every mark stand, against the
// word and the icon of the result line above the list.
function rowEdges(page: Page) {
  return page.locator('main ol[aria-label]').evaluateAll((lists) =>
    lists.map((list) => {
      const line = list.previousElementSibling!
      const textX = (node: Element) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getClientRects()[0].x
      }
      const centre = (node: Element) => {
        const box = node.getBoundingClientRect()
        return box.x + box.width / 2
      }
      const rows = [...list.querySelectorAll(':scope > li')]
      return {
        word: textX(line.querySelector('span')!),
        icon: centre(line.querySelector('svg')!),
        lines: rows.flatMap((row) =>
          [
            ...row.querySelectorAll(
              ':scope > div > :nth-child(2), :scope > div > p, :scope > div > div',
            ),
          ].map(textX),
        ),
        marks: rows.map((row) => {
          const svg = row.querySelector(':scope > span svg')!
          return {
            centre: centre(svg),
            width: svg.getBoundingClientRect().width,
          }
        }),
      }
    }),
  )
}

// `lines`: the lines of each list on the page, in the order of the items.
async function expectRowsOnTheWordEdge(
  page: Page,
  where: string,
  lines: number[],
) {
  await expect(page.locator('main ol[aria-label]')).toHaveCount(lines.length)
  await settle(page)
  const small = await tokenPx(page, '--icon-size-small')
  const lists = await rowEdges(page)
  // Label lines, matching's "Your match" lines and the right-answer lines of wrong rows.
  expect(lists.map((list) => list.lines.length)).toEqual(lines)
  for (const [index, list] of lists.entries()) {
    for (const x of list.lines) {
      expect(
        Math.abs(x - list.word),
        `${where}, item ${index}: line at ${x}, word at ${list.word}`,
      ).toBeLessThanOrEqual(0.5)
    }
    for (const mark of list.marks) {
      expect(mark.width, `${where}, item ${index}: mark width`).toBe(small)
      expect(
        Math.abs(mark.centre - list.icon),
        `${where}, item ${index}: mark centre`,
      ).toBeLessThanOrEqual(0.5)
    }
  }
}

for (const width of [1280, 360]) {
  test(`[web-student-content/R5-S9] The row text starts where the result word starts at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    const seeded = await seed(page, playwright, baseURL)
    await answerAll(page, seeded)
    await openLesson(page, seeded)
    // no type here shows rows to the student: the matching items are marked
    await expectMarkedMatching(page, storedMarks)
    await expectRowsOnTheWordEdge(page, 'lesson page', [])

    await page.context().clearCookies()
    await loginInUi(page, seeded.teacher, /\/teacher$/)
    await page.goto(
      `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
    )
    await expectRowsOnTheWordEdge(page, 'results page', [4, 4, 8])
  })
}

// The verdict line and the comment box, as the browser computes them (web-student-content
// R6-S1, R6-S2).

const essay: SeedItem = {
  type: 'free-text',
  title: 'Your day',
  payload: { prompt: 'Describe your day.', minLength: 5, maxLength: 500 },
}

// A token as the browser computes it for a property: a colour, a length or a weight.
function tokenAs(page: Page, property: string, token: string) {
  return page.evaluate(
    ([name, value]) => {
      const probe = document.createElement('div')
      probe.style.setProperty(name, `var(${value})`)
      document.body.append(probe)
      const computed = getComputedStyle(probe).getPropertyValue(name)
      probe.remove()
      return computed
    },
    [property, token],
  )
}

test('[web-student-content/R6-S1] A checked result shows the verdict line under the word', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items: [essay, { ...essay, title: 'Two' }] }],
    },
  ])
  const [first, second] = seeded.lessons[0].itemIds
  await putTextAnswer(page, seeded, first, 'My day was fine.')
  await putTextAnswer(page, seeded, second, 'My night was fine.')
  await teacherReview(playwright, baseURL, seeded, first, { result: 'wrong' })
  await teacherReview(playwright, baseURL, seeded, second, {
    result: 'correct',
  })

  await page.goto(lessonUrl(seeded))
  await expect(page.locator('main form')).toHaveCount(2)
  await settle(page)

  const spacing = await tokenPx(page, '--space-adjacent')
  const muted = await tokenAs(page, 'color', '--color-text-muted')
  const size = await tokenAs(page, 'font-size', '--text-base')
  const regular = await tokenAs(page, 'font-weight', '--weight-regular')
  for (const [index, word] of [
    [0, en.studentLesson.result.wrong],
    [1, en.studentLesson.result.correct],
  ] as const) {
    const block = resultBlock(page.locator('main form').nth(index))
    const line = block.getByText(/^Checked by your teacher on /)
    await expect(line).toHaveText(/^Checked by your teacher on \w+ \d+, \d{4}$/)
    await expect(line).toHaveCSS('color', muted)
    await expect(line).toHaveCSS('font-size', size)
    await expect(line).toHaveCSS('font-weight', regular)
    // the word is shown once and the line holds neither result word
    await expect(block.getByText(word, { exact: true })).toHaveCount(1)
    await expect(line).not.toContainText(/Correct|Not correct/)
    // the line starts where the word starts, one --space-adjacent under it
    const at = await block.evaluate((node) => {
      const span = node.querySelector('p span')!
      const verdict = node.querySelector('p + p')!
      const x = (el: Element) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return range.getClientRects()[0].x
      }
      return {
        word: x(span),
        verdict: x(verdict),
        gap:
          verdict.getBoundingClientRect().top -
          node.querySelector('p')!.getBoundingClientRect().bottom,
      }
    })
    expect(Math.abs(at.verdict - at.word), `item ${index}`).toBeLessThanOrEqual(
      0.5,
    )
    expectGap(at.gap, spacing, `verdict under word, item ${index}`)
  }
})

test('[web-student-content/R6-S2] A comment follows the rows in a box', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seeded = await seed(page, playwright, baseURL)
  await answerAll(page, seeded)
  const [gaps, , matching] = seeded.lessons[0].itemIds
  await teacherReview(playwright, baseURL, seeded, gaps, {
    comment: 'Check the second gap',
  })
  await teacherReview(playwright, baseURL, seeded, matching, {
    comment: 'Check the words',
  })
  await openLesson(page, seeded)

  const block = resultBlock(page.locator('main form').first())
  await expect(block.getByText(/^Checked by your teacher/)).toHaveCount(0)
  // the order: the item result and the box, the gaps and the matching items carrying the
  // marks
  await expectMarkedMatching(page, storedMarks)
  const order = (node: Locator) =>
    node.evaluate((element) =>
      [...element.children].map((child) => child.tagName),
    )
  expect(await order(block)).toEqual(['DIV', 'DIV'])
  expect(await order(resultBlock(page.locator('main form').nth(2)))).toEqual([
    'DIV',
    'DIV',
  ])
  await expect(block.locator(':scope > div').first()).toHaveText(
    en.studentLesson.result.wrong,
  )
  const box = block.locator('> div').last()
  const label = box.locator('p').first()
  const text = box.locator('p').nth(1)
  await expect(label).toHaveText(
    /^Comment from your teacher on \w+ \d+, \d{4}$/,
  )
  await expect(text).toHaveText('Check the second gap')

  const group = `${await tokenPx(page, '--space-group')}px`
  await expect(box).toHaveCSS(
    'background-color',
    await tokenAs(page, 'background-color', '--color-surface-sunken'),
  )
  await expect(box).toHaveCSS(
    'border-top-left-radius',
    await tokenAs(page, 'border-top-left-radius', '--radius'),
  )
  for (const side of ['top', 'right', 'bottom', 'left']) {
    await expect(box).toHaveCSS(`padding-${side}`, group)
    await expect(box).toHaveCSS(`border-${side}-width`, '0px')
  }
  await expect(box).toHaveCSS('box-shadow', 'none')
  // no side bar: no pseudo-element content either
  expect(
    await box.evaluate((node) => [
      getComputedStyle(node, '::before').content,
      getComputedStyle(node, '::after').content,
    ]),
  ).toEqual(['none', 'none'])
  const size = await tokenAs(page, 'font-size', '--text-base')
  await expect(text).toHaveCSS(
    'color',
    await tokenAs(page, 'color', '--color-text'),
  )
  await expect(text).toHaveCSS('font-size', size)
  await expect(label).toHaveCSS(
    'color',
    await tokenAs(page, 'color', '--color-text-muted'),
  )
  await expect(label).toHaveCSS('font-size', size)
})
