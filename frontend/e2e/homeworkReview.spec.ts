import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { loginInUi, tabKey } from './accounts'
import { installFakeMic } from './fakeRecorder'
import { mockItem, openReview } from './homeworkReviewMock'
import { post } from './itemSetup'
import { visibleTextRects } from './layout'
import { expectNoSideScroll, seedStudent, type Seeded } from './studentSetup'
import { voiceItem } from './voiceRecordingSetup'

// The teacher's page of one homework. R9-S16 runs on the real backend: the student answers and
// sends through the UI, the teacher marks, returns and completes. The phone, keyboard and zoom
// scenarios of R10 are about the layout and the focus and use mocked homework endpoints.

type Fixtures = {
  page: Page
  playwright: PlaywrightWorkerArgs['playwright']
  baseURL: string | undefined
}

const written = {
  type: 'free-text',
  title: 'Your day',
  payload: { prompt: 'What did you do today?' },
}

const review = en.homeworkReview

async function signIn(
  page: Page,
  account: { email: string; password: string },
  cabinet: RegExp,
) {
  await page.context().clearCookies()
  await loginInUi(page, account, cabinet)
}

// The form of one question of the student's homework page: 0 the recording, 1 the text.
const form = (page: Page, index: number) => page.locator('form').nth(index)
const inForm = (page: Page, index: number, name: string) =>
  form(page, index).getByRole('button', { name, exact: true })

async function save(page: Page, index: number) {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().endsWith('/answer'),
  )
  await inForm(page, index, en.homeworkPage.save).click()
  expect((await saved).status(), 'saving an answer').toBe(200)
}

async function send(page: Page) {
  await page
    .getByRole('button', {
      name: en.homeworkPage.send.replace('{{name}}', 'Anna'),
    })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.homeworkPage.confirm.send })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText(en.homeworkPage.onReview)).toBeVisible()
}

// Presses "Done" or "Send back" of an item and waits until it is read back.
async function mark(page: Page, title: string, name: string) {
  await page
    .getByRole('button', { name: name.replace('{{title}}', title) })
    .click()
  const item = page.locator('main section', {
    has: page.getByRole('heading', { level: 2, name: title }),
  })
  await expect(item.getByRole('status').last()).toHaveText(
    en.lessonResults.review.saved,
  )
}

async function close(page: Page, opener: string, comment?: string) {
  await page.getByRole('button', { name: opener, exact: true }).click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByRole('textbox', { name: review.dialog.field })
  await expect(field).toBeFocused()
  if (comment !== undefined) await field.fill(comment)
  await dialog.getByRole('button', { name: opener, exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
}

test('[web-homework/R9-S16] A review from return to completion, end to end', async ({
  page,
  playwright,
  baseURL,
}: Fixtures) => {
  test.skip(
    test.info().project.name !== 'desktop-chromium',
    'desktop-chromium only, as the scenario says',
  )
  test.slow()
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed: Seeded = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Warm-up', items: [voiceItem('Your room'), written] }],
      },
    ],
    { studentName: 'Anna Smith', targetLanguage: 'en' },
  )
  await signIn(page, seed.teacher, /\/teacher$/)
  const { id } = await post(
    page,
    `teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`,
    { title: 'Week 1', itemIds: seed.lessons[0].itemIds },
  )
  const studentUrl = `/student/homework/${id}`
  const teacherUrl = `/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework/${id}`

  // given a student who sent a homework with a recording and a written answer
  await installFakeMic(page)
  await signIn(page, seed.student, /\/student$/)
  await page.goto(studentUrl)
  await inForm(page, 0, 'Record').click()
  await inForm(page, 0, 'Stop').click()
  await inForm(page, 0, 'Use this recording').click()
  await expect(
    form(page, 0)
      .getByText(en.items.voiceRecording.attached, { exact: true })
      .first(),
  ).toBeVisible()
  await save(page, 0)
  await form(page, 1).getByRole('textbox').fill('I read a book.')
  await save(page, 1)
  await send(page)

  // when the teacher marks one item each way and returns it with a comment
  const media: { method: string; status: number }[] = []
  page.on('response', (response) => {
    if (new URL(response.url()).pathname.startsWith('/api/media/')) {
      media.push({
        method: response.request().method(),
        status: response.status(),
      })
    }
  })
  await signIn(page, seed.teacher, /\/teacher$/)
  await page.goto(teacherUrl)
  // the recording is read with the teacher's session
  await expect(page.locator('main audio')).toHaveAttribute(
    'src',
    /^\/api\/media\/[0-9a-f-]{36}$/,
  )
  await expect.poll(() => media.length).toBeGreaterThan(0)
  for (const file of media) {
    expect(file.method).toBe('GET')
    expect([200, 206, 304]).toContain(file.status)
  }
  await mark(page, '1. Your room', review.doneFor)
  await mark(page, '2. Your day', review.sendBackFor)
  await close(page, review.returnOpen, 'Add one more sentence.')
  await expect(page.getByText(review.returned)).toBeVisible()

  // then the student sees it returned with the comment, and sends it again
  await signIn(page, seed.student, /\/student$/)
  await page.goto(studentUrl)
  await expect(page.getByText(en.homeworkPage.returned)).toBeVisible()
  await expect(page.getByText('Add one more sentence.')).toBeVisible()
  await form(page, 1).getByRole('textbox').fill('I read a book. It was long.')
  await save(page, 1)
  await send(page)

  // when the teacher marks both done and completes it
  await signIn(page, seed.teacher, /\/teacher$/)
  await page.goto(teacherUrl)
  await mark(page, '1. Your room', review.doneFor)
  await mark(page, '2. Your day', review.doneFor)
  await close(page, review.complete)
  await expect(page.getByText(review.completed)).toBeVisible()

  // then the student sees it completed
  await signIn(page, seed.student, /\/student$/)
  await page.goto(studentUrl)
  await expect(page.getByText(en.homeworkPage.completed)).toBeVisible()
})

// 60 Cyrillic letters without a space.
const long = (letter: string) => letter.repeat(60)
const LONG_COMMENT = 'Обратите внимание на порядок слов в предложении. '.repeat(
  12,
)
const longItems = () => [
  mockItem('i1', long('Щ'), {
    lessonTitle: long('Ю'),
    extra: { answer: long('Ы') },
  }),
  mockItem('i2', `${long('Э')} 2`, {
    lessonTitle: long('Ю'),
    state: 'done',
    extra: {
      result: 'correct',
      checkedAt: '2026-03-19T11:00:00Z',
      comment: LONG_COMMENT,
      commentedAt: '2026-03-19T11:00:00Z',
    },
  }),
  mockItem('i3', `${long('Я')} 3`, {
    lessonTitle: long('Ю'),
    answered: false,
  }),
]
const longMock = {
  student: long('Ж'),
  title: long('Ш'),
  comment: LONG_COMMENT,
}
const numbered = (text: string, title: string) =>
  text.replace('{{title}}', title)

// Nothing scrolls sideways, and no text is past the window's edge or cut by its own box. A
// field scrolls its own value, so it is left out.
async function expectWhole(page: Page, root: Locator, where: string) {
  await expectNoSideScroll(page, where)
  const { width } = page.viewportSize()!
  for (const rects of await visibleTextRects(root)) {
    for (const { left, right } of rects) {
      expect(left, `${where}: text left`).toBeGreaterThanOrEqual(-0.5)
      expect(right, `${where}: text right`).toBeLessThanOrEqual(width + 0.5)
    }
  }
  const cut = await root.evaluate((node) =>
    [...node.querySelectorAll<HTMLElement>('*')]
      .filter((element) => {
        const style = getComputedStyle(element)
        return (
          element.clientWidth > 1 &&
          style.overflowX !== 'visible' &&
          element.tagName !== 'TEXTAREA' &&
          element.scrollWidth > element.clientWidth
        )
      })
      .map((element) => `${element.tagName} ${element.textContent}`),
  )
  expect(cut, `${where}: cut`).toEqual([])
}

// No shown button overlaps or touches another button or a text field.
async function expectApart(root: Locator, where: string) {
  const close = await root.evaluate((node) => {
    const controls = [
      ...node.querySelectorAll<HTMLElement>('button, textarea'),
    ].filter((element) => element.checkVisibility())
    const found: string[] = []
    controls.forEach((first, index) => {
      const a = first.getBoundingClientRect()
      for (const second of controls.slice(index + 1)) {
        const b = second.getBoundingClientRect()
        const apart = Math.max(
          b.left - a.right,
          a.left - b.right,
          b.top - a.bottom,
          a.top - b.bottom,
        )
        if (apart < 4) {
          found.push(`${first.textContent} / ${second.textContent}`)
        }
      }
    })
    return found
  })
  expect(close, `${where}: buttons apart`).toEqual([])
}

// The closing buttons: one above the other, both as wide as the column.
async function expectStacked(first: Locator, second: Locator, where: string) {
  const top = (await first.boundingBox())!
  const bottom = (await second.boundingBox())!
  expect(bottom.y, `${where}: stacked`).toBeGreaterThanOrEqual(
    top.y + top.height,
  )
  expect(bottom.x, `${where}: one column`).toBeCloseTo(top.x, 0)
  expect(bottom.width, `${where}: one column`).toBeCloseTo(top.width, 0)
  const column = (await first.page().getByRole('main').boundingBox())!
  expect(top.width, `${where}: full width`).toBeGreaterThan(column.width * 0.8)
}

for (const lang of ['en', 'ru'] as const) {
  for (const size of [
    { width: 360, height: 740 },
    { width: 320, height: 640 },
  ]) {
    test(`[web-homework/R10-S2] The page fits a phone (${lang}, ${size.width})`, async ({
      page,
      playwright,
      baseURL,
      browserName,
    }) => {
      const words = lang === 'ru' ? ru : en
      const w = words.homeworkReview
      const where = `${lang} ${size.width}`
      await openReview(page, playwright, baseURL, {
        ...longMock,
        lang,
        size,
        items: longItems(),
      })
      const main = page.getByRole('main')
      const first = `1. ${long('Щ')}`
      // an open comment editor
      await page
        .getByRole('button', {
          name: numbered(words.lessonResults.review.addCommentFor, first),
          exact: true,
        })
        .click()
      await page
        .getByRole('textbox', {
          name: numbered(words.lessonResults.review.commentFor, first),
        })
        .fill(LONG_COMMENT)
      await expectWhole(page, main, `${where}: page`)
      await expectApart(main, `${where}: page`)

      const back = page.getByRole('button', { name: w.returnOpen, exact: true })
      const complete = page.getByRole('button', {
        name: w.complete,
        exact: true,
      })
      await expectStacked(back, complete, where)
      // the last block and the focused control are clear of the tab bar
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      )
      const bar = (await page
        .getByRole('navigation', { name: words.rail.label })
        .boundingBox())!
      const reason = page.getByText(w.needDone, { exact: true })
      const reasonBox = (await reason.boundingBox())!
      expect(
        reasonBox.y + reasonBox.height,
        `${where}: the last block above the tab bar`,
      ).toBeLessThanOrEqual(bar.y)
      // Tab to a control that lies behind the tab bar brings it clear of the bar
      await page.evaluate(() => window.scrollTo(0, 0))
      const below = (await back.boundingBox())!.y - bar.y
      await page.evaluate((by) => window.scrollBy(0, by), below)
      await page
        .getByRole('button', { name: w.sendBackFor.replace('{{title}}', '') })
        .last()
        .evaluate((node: HTMLElement) => node.focus({ preventScroll: true }))
      expect(
        (await back.boundingBox())!.y,
        `${where}: behind the tab bar before the focus`,
      ).toBeGreaterThanOrEqual(bar.y - 1)
      await page.keyboard.press(tabKey(browserName))
      await expect(back).toBeFocused()
      await expect
        .poll(
          async () => {
            const box = (await back.boundingBox())!
            // WebKit may leave a few pixels under the bar: more than half stays clear
            return box.y + box.height / 2
          },
          { message: `${where}: focused control under the tab bar` },
        )
        .toBeLessThanOrEqual(bar.y)

      const dialog = page.getByRole('dialog')
      const openDialog = async (opener: Locator, name: string) => {
        await opener.click()
        await expect(dialog).toBeVisible()
        await expectWhole(page, dialog, `${where}: ${name}`)
        await expectApart(dialog, `${where}: ${name}`)
        const keep = dialog.getByRole('button', { name: w.dialog.keep })
        await keep.scrollIntoViewIfNeeded()
        await keep.click()
        await expect(dialog).toBeHidden()
      }
      await openDialog(back, 'return dialog')
      // every item done, so that "Complete" opens
      for (const title of [first, `3. ${long('Я')} 3`]) {
        await page
          .getByRole('button', {
            name: numbered(w.doneFor, title),
            exact: true,
          })
          .click()
      }
      await expect(complete).toBeEnabled()
      await openDialog(complete, 'complete dialog')
    })
  }
}

// What has the focus: its accessible name, where it sits and whether it has the outline.
function focused(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null
    if (!element || element === document.body) return undefined
    const label = (element as HTMLInputElement).labels?.[0]?.textContent
    const style = getComputedStyle(element)
    return {
      name:
        element.getAttribute('aria-label') ??
        label ??
        element.textContent?.trim() ??
        '',
      inNav: element.closest('nav') !== null,
      inDialog: element.closest('dialog') !== null,
      outline:
        style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
    }
  })
}

const threeItems = () => [
  mockItem('i1', 'Your day'),
  mockItem('i2', 'Your room', {
    state: 'done',
    extra: {
      result: 'correct',
      checkedAt: '2026-03-19T11:00:00Z',
      comment: 'Good.',
      commentedAt: '2026-03-19T11:00:00Z',
    },
  }),
  mockItem('i3', 'Your town', { answered: false }),
]

const rows = en.lessonResults.review
const stops = [
  numbered(rows.markCorrectFor, '1. Your day'),
  numbered(rows.markWrongFor, '1. Your day'),
  numbered(rows.addCommentFor, '1. Your day'),
  numbered(review.doneFor, '1. Your day'),
  numbered(review.sendBackFor, '1. Your day'),
  numbered(rows.markCorrectFor, '2. Your room'),
  numbered(rows.markWrongFor, '2. Your room'),
  numbered(rows.takeBackFor, '2. Your room'),
  numbered(rows.editCommentFor, '2. Your room'),
  numbered(rows.removeCommentFor, '2. Your room'),
  numbered(review.doneFor, '2. Your room'),
  numbered(review.sendBackFor, '2. Your room'),
  numbered(review.doneFor, '3. Your town'),
  numbered(review.sendBackFor, '3. Your town'),
  review.returnOpen,
]

for (const layout of [
  { name: 'wide', width: 1280, height: 800 },
  { name: 'narrow', width: 390, height: 844 },
]) {
  test(`[web-homework/R10-S3] Keyboard order (${layout.name})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    await openReview(page, playwright, baseURL, {
      lang: 'en',
      size: layout,
      items: threeItems(),
    })
    const tab = tabKey(browserName)
    await page.evaluate(() =>
      (
        document.querySelector('a[href], button') as HTMLElement | null
      )?.focus(),
    )
    const walked = [(await focused(page))!]
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press(tab)
      const next = await focused(page)
      // past the last control the browser's own chrome takes the focus
      if (!next || next.name === walked[0].name) break
      expect(next.outline, `outline on ${next.name}`).toBe(true)
      walked.push(next)
    }
    const names = walked.map((stop) => stop.name)
    const trail = names.join(' > ')
    const first = names.indexOf(stops[0])
    const after = first + stops.length
    expect(names.slice(first, after), trail).toEqual(stops)
    expect(names, trail).not.toContain(review.complete)
    expect(names[first - 1], trail).toBe(en.homeworkPage.back)
    const before = walked.slice(0, first - 1)
    const behind = walked.slice(after)
    if (layout.name === 'wide') {
      expect(
        before.some((stop) => stop.inNav),
        trail,
      ).toBe(true)
      expect(
        behind.some((stop) => stop.inNav),
        trail,
      ).toBe(false)
    } else {
      expect(
        before.some((stop) => stop.inNav),
        trail,
      ).toBe(false)
      expect(behind[0]?.inNav, trail).toBe(true)
    }
  })
}

test('[web-homework/R10-S4] Marking and returning by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await openReview(page, playwright, baseURL, {
    lang: 'en',
    size: { width: 1280, height: 800 },
    items: threeItems(),
  })
  const tab = tabKey(browserName)
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  const h1 = page.getByRole('heading', { level: 1 })
  const notOnBody = async () =>
    expect(await focused(page), 'focus is not on <body>').toBeDefined()

  // Tabs on, or back, from the focused control until `target` has the focus.
  async function tabTo(target: Locator, key = tab) {
    for (let step = 0; step < 40; step++) {
      if (await target.evaluate((node) => node === document.activeElement)) {
        return
      }
      await page.keyboard.press(key)
    }
    await expect(target).toBeFocused()
  }
  const back = `Shift+${tab}`

  // Enter and Space mark items; focus stays on the pressed button
  for (const [title, action, key] of [
    ['1. Your day', review.doneFor, 'Enter'],
    ['3. Your town', review.sendBackFor, ' '],
  ]) {
    const name = numbered(action, title)
    await tabTo(button(name))
    const saved = page.waitForResponse((response) =>
      response.url().endsWith('/state'),
    )
    await page.keyboard.press(key)
    await saved
    // of this item: another one's "Saved." may still be shown
    const item = page.locator('main section', {
      has: page.getByRole('heading', { level: 2, name: title }),
    })
    await expect(item.getByRole('status').last()).toHaveText(rows.saved)
    await expect(button(name)).toBeFocused()
  }

  // each dialog: first on the field, Tab stays inside, Escape gives the opener the focus
  const dialog = page.getByRole('dialog')
  const field = dialog.getByRole('textbox', { name: review.dialog.field })
  async function openAndLeave(opener: Locator) {
    await tabTo(opener)
    await page.keyboard.press('Enter')
    await expect(field).toBeFocused()
    for (let step = 0; step < 6; step++) {
      await page.keyboard.press(tab)
      const next = await focused(page)
      // past the last control only the browser's own chrome takes the focus
      expect(next === undefined || next.inDialog, next?.name).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
  }
  await openAndLeave(button(review.returnOpen))

  // every item done: the complete dialog, then one sent back again to return the homework
  await tabTo(button(numbered(review.doneFor, '3. Your town')), back)
  await page.keyboard.press('Enter')
  await expect(button(review.complete)).toBeEnabled()
  await notOnBody()
  await openAndLeave(button(review.complete))

  await tabTo(button(numbered(review.sendBackFor, '3. Your town')), back)
  await page.keyboard.press('Enter')
  await expect(button(review.returnOpen)).toBeEnabled()
  await notOnBody()

  await tabTo(button(review.returnOpen))
  await page.keyboard.press(' ')
  await expect(field).toBeFocused()
  await tabTo(
    dialog.getByRole('button', { name: review.returnOpen, exact: true }),
  )
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByText(review.returned, { exact: true })).toBeVisible()
  await expect(h1).toBeFocused()
})

test('[web-homework/R10-S5] The page works at 200% zoom', async ({
  page,
  playwright,
  baseURL,
}) => {
  // 200% zoom of a 1280x800 window leaves 640x400 CSS px
  await openReview(page, playwright, baseURL, {
    ...longMock,
    lang: 'en',
    size: { width: 640, height: 400 },
    items: longItems(),
  })
  await page.route(/\/items\/i1\/state$/, (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
    }),
  )
  const main = page.getByRole('main')
  await page
    .getByRole('button', {
      name: numbered(review.doneFor, `1. ${long('Щ')}`),
      exact: true,
    })
    .click()
  await expect(page.getByRole('alert')).toHaveText(en.errors.generic)
  await expectWhole(page, main, 'page with an item alert')
  await expectApart(main, 'page with an item alert')

  await page
    .getByRole('button', { name: review.returnOpen, exact: true })
    .click()
  const dialog = page.getByRole('dialog')
  await expectWhole(page, dialog, 'dialog')
  await expectApart(dialog, 'dialog')
  const confirm = dialog.getByRole('button', {
    name: review.returnOpen,
    exact: true,
  })
  await confirm.scrollIntoViewIfNeeded()
  await expect(confirm).toBeInViewport({ ratio: 1 })
})
