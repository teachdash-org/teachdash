import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginContext,
  tabKey,
} from './accounts'
import { settle, stableBox } from './layout'
import { colours, seedStudent, type SeedItem } from './studentSetup'

const gap = (text: string) => ({
  segments: [{ type: 'text', text }, { type: 'gap' }],
})

function item(id: string) {
  return {
    id,
    type: 'gap-fill',
    title: `Exercise ${id}`,
    content: gap(
      `${'Read the sentence and write the missing word. '.repeat(6)} `,
    ),
    lessonId: '11',
    lessonTitle: 'Past',
    available: true,
    state: 'todo',
    locked: false,
    answer: null,
  }
}

// The signed-in teacher's session is shown as a student with one homework. `fields` replaces
// fields of it; `current` is read on every request, for the tests that change it.
async function openHomework(
  page: Page,
  fields: Record<string, unknown> = {},
  current: () => Record<string, unknown> = () => ({}),
) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            id: '1',
            name: 'Anna Smith',
            email: 'anna@example.com',
            role: 'STUDENT',
            timeZone: 'UTC',
          },
        })
      : route.fallback(),
  )
  // one course with a target language: the navigation shows "Dictionary" (web-client R36)
  await page.route('**/api/student/courses', (route) =>
    route.fulfill({
      json: [
        {
          id: '8',
          title: 'Basic English',
          instructionLanguage: 'en',
          targetLanguage: 'en',
        },
      ],
    }),
  )
  await page.route('**/api/student/teachers', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/student/homework/5', (route) =>
    route.fulfill({
      json: {
        id: '5',
        courseId: '7',
        courseTitle: 'English B1',
        teacherName: 'Anna',
        title: 'Week 1',
        instruction: 'Do all of it.',
        dueDate: null,
        status: 'new',
        createdAt: '2026-03-09T12:00:00Z',
        sentAt: null,
        reviewComment: null,
        reviewCommentAt: null,
        items: [item('1'), item('2'), item('3')],
        ...fields,
        ...current(),
      },
    }),
  )
  await page.goto('/student/homework/5')
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: (fields.title as string | undefined) ?? 'Week 1',
    }),
  ).toBeVisible()
}

// What of `root` is cut off, truncated or outside the window's width.
function cutText(root: Locator) {
  return root.evaluate((node) => {
    const width = document.documentElement.clientWidth
    const found: string[] = []
    for (const el of [node, ...node.querySelectorAll<HTMLElement>('*')]) {
      const box = el.getBoundingClientRect()
      // not drawn, or visually hidden on purpose
      if (box.width <= 1 || box.height <= 1) continue
      if (el.matches('input, textarea, select, svg, svg *')) continue
      const style = getComputedStyle(el)
      const where = `${el.tagName} ${el.textContent?.slice(0, 30)}`
      if (style.textOverflow === 'ellipsis') found.push(`ellipsis ${where}`)
      if (style.getPropertyValue('-webkit-line-clamp') !== 'none')
        found.push(`clamp ${where}`)
      if (style.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1)
        found.push(`cut ${where}`)
      if (style.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 1)
        found.push(`cut in height ${where}`)
      for (const child of el.childNodes) {
        if (child.nodeType !== Node.TEXT_NODE || !child.textContent?.trim())
          continue
        const range = document.createRange()
        range.selectNodeContents(child)
        for (const rect of range.getClientRects()) {
          if (rect.width > 1 && (rect.left < -1 || rect.right > width + 1))
            found.push(`outside ${where}`)
        }
      }
    }
    return found
  })
}

const sideways = (root: Locator) =>
  root.evaluate((node) => node.scrollWidth - node.clientWidth)

test('[web-homework/R13-S13] A panel link goes to its question', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a homework longer than the window
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 1280, height: 500 })
  await openHomework(page)
  const heading = page.getByRole('heading', { level: 2, name: 'Question 3' })
  await expect(heading).not.toBeInViewport()
  const address = page.url()

  // when
  await page
    .getByRole('complementary')
    .getByRole('link', {
      name: `Question 3 ${en.homeworkPage.state.notAnswered}`,
    })
    .click()

  // then
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport({ ratio: 1 })
  expect(page.url()).toBe(address)
})

test('[web-homework/R13-S25] The panel is beside the text or behind a disclosure', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 1280, height: 500 })
  await openHomework(page)
  const panel = page.getByRole('complementary')
  const answers = panel.getByRole('heading', {
    name: en.homeworkPage.answers,
  })
  const whenSend = panel.getByRole('heading', {
    name: en.homeworkPage.whenSend.title,
  })
  const disclosure = panel.getByRole('button', {
    name: en.homeworkPage.answers,
  })
  const links = panel.getByRole('link')
  const first = page.getByRole('heading', { level: 2, name: 'Question 1' })

  // then wide: beside the text, the list under its heading with no button
  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 500 })
    await expect(answers).toBeVisible()
    await expect(links).toHaveCount(3)
    await expect(disclosure).toBeHidden()
    const text = (await first.boundingBox())!
    const top = (await answers.boundingBox())!
    expect(top.x).toBeGreaterThan(text.x + 300)
    expect((await whenSend.boundingBox())!.y).toBeGreaterThan(
      (await links.last().boundingBox())!.y,
    )
  }

  // and it stays in view while the text scrolls
  await page
    .getByRole('button', { name: 'Send to Anna' })
    .scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 2000))
  await expect(answers).toBeInViewport()
  await expect(whenSend).toBeInViewport()

  // and narrow: under the text, behind a button that opens and closes the list
  await page.setViewportSize({ width: 800, height: 700 })
  await expect(disclosure).toBeVisible()
  await expect(answers).toBeHidden()
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
  await expect(disclosure).toHaveAttribute('aria-controls', /.+/)
  await expect(links.first()).toBeHidden()
  await disclosure.scrollIntoViewIfNeeded()
  expect((await disclosure.boundingBox())!.y).toBeGreaterThan(
    (await first.boundingBox())!.y,
  )
  await disclosure.click()
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true')
  await expect(links).toHaveCount(3)
  await expect(links.first()).toBeVisible()
  await expect(whenSend).toBeVisible()
  await disclosure.click()
  await expect(links.first()).toBeHidden()

  // and a page with no panel starts where the page with one does: nothing moves on loading
  const widths = [1920, 1280, 1024, 1000, 800]
  const offsets = async () => {
    const found: number[] = []
    for (const width of widths) {
      await page.setViewportSize({ width, height: 700 })
      const title = page.getByRole('heading', { level: 1 })
      const course = page.getByText('English B1', { exact: true })
      found.push((await stableBox(title)).x, (await stableBox(course)).x)
    }
    return found
  }
  const withPanel = await offsets()
  await openHomework(page, { items: [] })
  await expect(panel).toHaveCount(0)
  expect(await offsets()).toEqual(withPanel)
})

test("[web-client/R52-S3] The student's homework page", async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'the case sets a desktop window width')
  // given
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 1023, height: 800 })

  for (const questions of [true, false]) {
    const run = questions ? 'with questions' : 'with none'
    // when
    await openHomework(page, questions ? {} : { items: [] })
    const first = questions
      ? page.getByRole('heading', { level: 2, name: 'Question 1' })
      : page.getByText(en.homeworkPage.empty)
    await expect(first).toBeVisible()

    // then
    const bar = await stableBox(
      page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::div[2]'),
    )
    const main = await stableBox(page.getByRole('main'))
    expect(bar.x, `title bar left, ${run}`).toBeCloseTo(main.x, 0)
    expect(bar.width, `title bar width, ${run}`).toBeCloseTo(main.width, 0)
    const left = (await stableBox(first)).x
    for (const text of ['English B1', 'Do all of it.']) {
      const box = await stableBox(page.getByText(text, { exact: true }))
      expect(box.x, `${text}, ${run}`).toBeCloseTo(left, 0)
    }
  }
})

test('[web-homework/R14-S5] Cancelling sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 1280, height: 800 })
  await openHomework(page)
  const sends: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/send')) sends.push(request.url())
  })
  const input = page.getByRole('textbox').first()
  await input.fill('typed')
  const sendTo = page.getByRole('button', { name: 'Send to Anna' })
  const dialog = page.getByRole('dialog', {
    name: en.homeworkPage.confirm.title,
  })

  for (const cancel of ['keep', 'Escape', 'close']) {
    // given the open confirmation, the safe choice first
    await sendTo.focus()
    await page.keyboard.press('Enter')
    const keep = dialog.getByRole('button', {
      name: en.homeworkPage.confirm.keep,
    })
    await expect(keep, cancel).toBeFocused()

    // when
    if (cancel === 'keep') await keep.click()
    else if (cancel === 'Escape') await page.keyboard.press('Escape')
    else await dialog.getByRole('button', { name: en.ui.closeDialog }).click()

    // then
    await expect(dialog, cancel).toBeHidden()
    await expect(sendTo, cancel).toBeFocused()
    await expect(input, cancel).toHaveValue('typed')
  }
  expect(sends).toEqual([])
})

for (const [code, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-homework/R16-S3] Long text fits a phone screen (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    const title = 'Т'.repeat(100) + 'T'.repeat(100)
    const teacher = 'Ф'.repeat(100) + 'F'.repeat(100)
    const course = 'К'.repeat(100) + 'K'.repeat(100)
    const instruction = 'Read every sentence twice before you answer. '.repeat(
      20,
    )
    await page.evaluate(
      (value) => localStorage.setItem('teachdash.lang', value),
      code,
    )
    for (const width of [360, 320]) {
      const where = `${width} ${code}`
      await page.setViewportSize({ width, height: 800 })
      await openHomework(page, {
        title,
        teacherName: teacher,
        courseTitle: course,
        instruction,
      })
      await settle(page)

      // every text wraps inside the page
      const main = page.getByRole('main')
      // the instruction keeps its own line breaks (R13-S1; no layout in jsdom)
      await expect(main.getByText(instruction.trim())).toHaveCSS(
        'white-space',
        'pre-wrap',
      )
      for (const text of [title, course, instruction.trim()]) {
        const box = await stableBox(main.getByText(text).first())
        expect(box.height, where).toBeGreaterThan(40)
        expect(box.x + box.width, where).toBeLessThanOrEqual(width)
      }
      expect(await cutText(page.locator('body')), where).toEqual([])
      expect(await sideways(page.locator('html')), where).toBeLessThanOrEqual(0)

      // the panel is under the text, behind its disclosure
      const panel = page.getByRole('complementary')
      const disclosure = panel.getByRole('button', {
        name: texts.homeworkPage.answers,
      })
      await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
      await expect(panel.getByRole('link').first()).toBeHidden()
      const last = await stableBox(page.locator('[data-question]').last())
      expect((await stableBox(disclosure)).y, where).toBeGreaterThan(
        last.y + last.height,
      )

      // the confirmation: stacked buttons, nothing cut, no sideways scroll
      await page
        .getByRole('button', {
          name: texts.homeworkPage.send.replace('{{name}}', teacher),
        })
        .click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toBeVisible()
      await settle(page)
      const keep = await stableBox(
        dialog.getByRole('button', { name: texts.homeworkPage.confirm.keep }),
      )
      const send = await stableBox(
        dialog.getByRole('button', {
          name: texts.homeworkPage.confirm.send,
          exact: true,
        }),
      )
      expect(send.y, where).toBeGreaterThanOrEqual(keep.y + keep.height)
      expect(send.x, where).toBeCloseTo(keep.x, 0)
      expect(send.width, where).toBeCloseTo(keep.width, 0)
      expect(await cutText(dialog), where).toEqual([])
      expect(await sideways(dialog), where).toBeLessThanOrEqual(0)
      expect(await sideways(page.locator('html')), where).toBeLessThanOrEqual(0)
    }
  })
}

test('[web-homework/R16-S4] The bar stays above the tab bar and never hides focus', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given a homework longer than the window, one item answered
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 360, height: 640 })
  await openHomework(page, {
    items: [
      {
        ...item('1'),
        answer: {
          itemId: '1',
          result: 'correct',
          answer: ['cat'],
          submittedAt: '2026-03-20T10:00:00Z',
          itemChanged: false,
          locked: false,
        },
      },
      item('2'),
      item('3'),
      item('4'),
    ],
  })
  await settle(page)
  const sendTo = page.getByRole('button', { name: 'Send to Anna' })
  const bar = sendTo.locator('xpath=../..')
  const counts = bar.locator('p')
  const tabBar = page.getByRole('navigation', { name: en.rail.label })
  const last = page.locator('[data-question]').last()
  // a second line of counts, the longer state of the bar
  await page.getByRole('textbox').nth(1).fill('dog')
  await page.evaluate(() => window.scrollTo(0, 0))

  // when the student scrolls, while the questions continue below
  let checked = 0
  for (let top = 0; ; top += 150) {
    await page.evaluate((y) => window.scrollTo(0, y), top)
    const barBox = await stableBox(bar)
    const end = (await last.boundingBox())!
    if (end.y + end.height <= barBox.y + barBox.height) break
    checked += 1
    const tabs = await stableBox(tabBar)
    // then the bar is in view, directly above the tab bar
    await expect(sendTo).toBeInViewport({ ratio: 1 })
    expect(barBox.y + barBox.height, `${top}`).toBeCloseTo(tabs.y, 0)
    const countsBox = await stableBox(counts)
    const button = await stableBox(sendTo)
    expect(countsBox.y + countsBox.height).toBeLessThanOrEqual(button.y)
    // full width: the bar less its padding
    expect(button.width, `${top}`).toBeCloseTo(barBox.width - 24, 0)
  }
  expect(checked).toBeGreaterThan(2)

  // and no control focused by Tab or Shift+Tab is under either bar
  const covered = () =>
    page.evaluate(
      ([barSelector, navSelector]) => {
        const focused = document.activeElement as HTMLElement
        const send = document.querySelector(barSelector)!
        const nav = document.querySelector(navSelector)!
        const box = focused.getBoundingClientRect()
        const under = [send, nav].filter((cover) => {
          if (cover.contains(focused)) return false
          const over = cover.getBoundingClientRect()
          return box.bottom > over.top + 0.5 && box.top < over.bottom - 0.5
        })
        return {
          name: `${focused.tagName} ${focused.getAttribute('aria-label') ?? focused.textContent}`,
          inNav: nav.contains(focused),
          under: under.map((cover) => cover.tagName),
          seen: box.bottom > 0 && box.top < window.innerHeight,
        }
      },
      ['[data-send-bar]', `nav[aria-label="${en.rail.label}"]`],
    )
  await bar.evaluate((node) => node.setAttribute('data-send-bar', ''))
  await page.evaluate(() => window.scrollTo(0, 0))
  const disclosure = page
    .getByRole('complementary')
    .getByRole('button', { name: en.homeworkPage.answers })
  await page.getByRole('heading', { level: 1 }).focus()
  const tab = tabKey(browserName)
  let steps = 0
  const check = async () => {
    const state = await covered()
    expect(state.under, state.name).toEqual([])
    expect(state.seen, state.name).toBe(true)
  }
  while (
    !(await disclosure.evaluate((node) => node === document.activeElement))
  ) {
    await page.keyboard.press(tab)
    await check()
    expect((steps += 1)).toBeLessThan(40)
  }
  // every input, "Answer again", "Save", "Send to" and the disclosure
  expect(steps).toBeGreaterThanOrEqual(9)
  for (let back = 1; back < steps; back += 1) {
    await page.keyboard.press(`Shift+${tab}`)
    await check()
  }
})

test('[web-homework/R16-S5] A homework is done and sent by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given a gap-fill item on a phone
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 360, height: 800 })
  let answer: Record<string, unknown> | null = null
  let status = 'new'
  await page.route(
    '**/api/student/courses/7/lessons/11/items/1/answer',
    (route) => {
      const submittedAt = '2026-03-21T10:00:00Z'
      answer = {
        itemId: '1',
        result: 'correct',
        answer: ['cat'],
        submittedAt,
        itemChanged: false,
        locked: false,
      }
      return route.fulfill({
        json: { itemId: '1', result: 'correct', submittedAt },
      })
    },
  )
  await page.route('**/api/student/homework/5/send', (route) => {
    status = 'on review'
    return route.fulfill({ status: 204 })
  })
  await openHomework(page, {}, () => ({
    status,
    items: [{ ...item('1'), answer }],
  }))
  const tab = tabKey(browserName)
  const outlined = async () => {
    const focus = page.locator(':focus')
    await expect(focus).not.toHaveCSS('outline-style', 'none')
    await expect(focus).toHaveCSS('outline-width', '2px')
    await expect(focus).not.toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)')
  }
  // Tabs forward (or back) until `target` has focus, and checks its outline.
  const reach = async (target: Locator, key = tab) => {
    for (let step = 0; step < 20; step += 1) {
      await page.keyboard.press(key)
      if (await target.evaluate((node) => node === document.activeElement)) {
        await outlined()
        return
      }
    }
    throw new Error('not reached by Tab')
  }
  await page.getByRole('heading', { level: 1 }).focus()

  // when an answer is typed and saved
  const input = page.getByRole('textbox')
  await reach(input)
  await page.keyboard.type('cat')
  const save = page.getByRole('button', { name: en.homeworkPage.save })
  await reach(save)
  await page.keyboard.press('Enter')
  await expect(
    page.getByText(
      en.homeworkPage.progress
        .replace('{{done}}', '1')
        .replace('{{total}}', '1'),
    ),
  ).toBeVisible()

  // and the disclosure is opened and closed
  const panel = page.getByRole('complementary')
  const disclosure = panel.getByRole('button', {
    name: en.homeworkPage.answers,
  })
  await reach(disclosure)
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Enter')
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Space')
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Enter')

  // and its link is followed
  const link = panel.getByRole('link')
  await reach(link)
  await page.keyboard.press('Enter')
  const heading = page.getByRole('heading', { level: 2, name: 'Question 1' })
  await expect(heading).toBeFocused()
  await outlined()

  // and the homework is sent through the confirmation
  await reach(page.getByRole('button', { name: 'Send to Anna' }))
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByRole('button', { name: en.homeworkPage.confirm.keep }),
  ).toBeFocused()
  await outlined()
  // Tab stays inside the open dialog, both ways
  for (const key of [tab, tab, tab, tab, `Shift+${tab}`, `Shift+${tab}`]) {
    await page.keyboard.press(key)
    // a native dialog may pass through the browser's own controls (the body here)
    expect(
      await dialog.evaluate(
        (node) =>
          node.contains(document.activeElement) ||
          document.activeElement === document.body,
      ),
    ).toBe(true)
  }
  await reach(
    dialog.getByRole('button', {
      name: en.homeworkPage.confirm.send,
      exact: true,
    }),
  )
  await page.keyboard.press('Enter')

  // then the status line has focus
  await expect(dialog).toBeHidden()
  const line = page
    .locator('div[tabindex="-1"]')
    .filter({ hasText: en.homeworkPage.onReview })
  await expect(line).toBeFocused()
})

test('[web-homework/R16-S6] The tab order follows the page', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  const tab = tabKey(browserName)
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await openHomework(page, { items: [item('1'), item('2')] })
    const questions = page.locator('[data-question]')
    const panel = page.getByRole('complementary')
    const order = [0, 1].flatMap((index) => [
      questions.nth(index).getByRole('textbox'),
      questions.nth(index).getByRole('button', { name: en.homeworkPage.save }),
    ])
    order.push(page.getByRole('button', { name: 'Send to Anna' }))
    if (width === 1280) {
      order.push(
        panel.getByRole('link', { name: /Question 1/ }),
        panel.getByRole('link', { name: /Question 2/ }),
      )
    } else {
      order.push(panel.getByRole('button', { name: en.homeworkPage.answers }))
    }

    await page.getByRole('heading', { level: 1 }).focus()
    for (const [index, target] of order.entries()) {
      await page.keyboard.press(tab)
      await expect(target, `${width} stop ${index}`).toBeFocused()
    }
  }
})

const animal: SeedItem = {
  type: 'gap-fill',
  title: 'Animal',
  payload: { segments: [{ type: 'gap', answers: ['cat'] }] },
}

test('a homework is saved, sent, returned and sent again', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a new homework of two items, against the real backend
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Practice',
      open: true,
      parts: [{ title: 'Words', items: [colours, animal] }],
    },
  ])
  const [first, second] = seed.lessons[0].itemIds
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const base = `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`
  const created = await teacher.post(base, {
    headers: await csrfHeaders(teacher),
    data: { itemIds: [first, second] },
  })
  expect(created.status(), 'creating the homework').toBe(201)
  const { id } = (await created.json()) as { id: string }
  await page.goto(`/student/homework/${id}`)

  const gap = (name: string) => page.getByRole('textbox', { name }).first()
  const animalInput = page
    .locator('[data-question]')
    .nth(1)
    .getByRole('textbox')
  const statusLine = (text: string) =>
    page.locator('div[tabindex="-1"]').filter({ hasText: text })
  const save = page.getByRole('button', { name: en.homeworkPage.save })
  const panel = page.getByRole('complementary')
  const sendHomework = async () => {
    await page.getByRole('button', { name: 'Send to Anna' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: en.homeworkPage.confirm.send })
      .click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(statusLine(en.homeworkPage.onReview)).toBeFocused()
    await expect(save).toHaveCount(0)
  }

  // when the student saves one item, leaves a change unsaved in it and sends
  await animalInput.fill('cat')
  await save.nth(1).click()
  await expect(panel).toContainText(en.homeworkPage.state.answered)
  await animalInput.fill('dog')
  await sendHomework()

  // then the page is read-only and shows what was saved
  await expect(animalInput).toHaveValue('cat')
  await expect(animalInput).toBeDisabled()

  // when the teacher returns it, one item done and one to redo
  for (const [itemId, state] of [
    [first, 'redo'],
    [second, 'done'],
  ]) {
    const set = await teacher.put(`${base}/${id}/items/${itemId}/state`, {
      headers: await csrfHeaders(teacher),
      data: { state },
    })
    expect(set.status(), 'setting the state').toBe(204)
  }
  const back = await teacher.post(`${base}/${id}/return`, {
    headers: await csrfHeaders(teacher),
    data: { comment: 'Check the colours' },
  })
  expect(back.status(), 'returning the homework').toBe(204)
  await teacher.dispose()
  await page.reload()

  // then the redo item is marked and editable, the done one read-only
  await expect(page.getByText(en.homeworkPage.returned)).toBeVisible()
  await expect(page.getByText('Check the colours')).toBeVisible()
  await expect(panel).toContainText(en.homeworkPage.state.toRedo)
  await expect(panel).toContainText(en.homeworkPage.state.done)
  await expect(animalInput).toBeDisabled()
  await expect(save).toHaveCount(1)

  // and saved again it is "Redone", and the homework is sent once more
  await gap('Gap 1').fill('cat')
  await save.click()
  await expect(panel).toContainText(en.homeworkPage.state.redone)
  await page.reload()
  await expect(panel).toContainText(en.homeworkPage.state.redone)
  await sendHomework()
  await expect(page.getByText('Check the colours')).toHaveCount(0)
  await expect(gap('Gap 1')).toHaveValue('cat')
})
