import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  loginInUi,
  tabKey,
} from './accounts'
import { csrf, post } from './itemSetup'
import { gapSegment, seedStudent, textSegment } from './studentSetup'

// Select mode of the lesson page and its homework dialog (web-homework R1, R2) in a real
// browser, the dialog's POST and PUT against the real backend.

type Fixtures = Parameters<typeof createTeacherAndLoginInUi>

async function seed(
  page: Page,
  playwright: Fixtures[1],
  baseURL: string | undefined,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const parts = `${lessons}/${lesson.id}/parts`
  for (const [title, text] of [
    ['Vocabulary', 'Fill the gaps '],
    ['Dialogues', 'Скажи привет '],
  ]) {
    const part = await post(page, parts, { title })
    await post(page, `${parts}/${part.id}/items`, {
      type: 'gap-fill',
      payload: {
        segments: [
          { type: 'text', text },
          { type: 'gap', answers: ['cat'] },
        ],
      },
    })
  }
  return `/teacher/courses/${course.id}/lessons/${lesson.id}`
}

const select = (page: Page, copy = en) =>
  page.getByRole('button', { name: copy.homeworkSelect.start, exact: true })
const cancel = (page: Page, copy = en) =>
  page.getByRole('button', { name: copy.homeworkSelect.cancel, exact: true })
const boxes = (page: Page) => page.getByRole('checkbox')
const count = (page: Page, value: number) =>
  page.locator('main p').filter({ hasText: `Selected: ${value}` })
const announced = (page: Page, value: number) =>
  page.getByRole('status').filter({ hasText: `Selected: ${value}` })

test('[web-homework/R1-S4] Ticking a row counts it and fills it', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given select mode on a lesson with an item in each of two parts
  await page.setViewportSize({ width: 1280, height: 800 })
  const lesson = await seed(page, playwright, baseURL)
  await page.goto(lesson)
  await select(page).click()
  await expect(boxes(page)).toHaveCount(2)
  const rows = page.locator('label[data-item-id]')
  const look = (index: number) =>
    rows.nth(index).evaluate((row) => {
      const probe = document.createElement('div')
      probe.style.background = 'var(--color-accent-subtle)'
      document.body.append(probe)
      const fill = getComputedStyle(probe).backgroundColor
      probe.remove()
      return {
        filled: getComputedStyle(row).backgroundColor === fill,
        bar: getComputedStyle(row, '::before').content,
      }
    })

  // when the teacher presses the first row's text, then Space on the second checkbox
  await page.getByText('Fill the gaps').click()
  await expect(count(page, 1)).toBeVisible()
  await expect(announced(page, 1)).toHaveCount(1)
  await expect.poll(() => look(0)).toEqual({ filled: true, bar: 'none' })
  await expect.poll(async () => (await look(1)).filled).toBe(false)
  await boxes(page).nth(1).focus()
  await page.keyboard.press('Space')
  await expect(count(page, 2)).toBeVisible()
  await expect(announced(page, 2)).toHaveCount(1)
  await expect.poll(() => look(1)).toEqual({ filled: true, bar: 'none' })

  // and unticks the first
  await boxes(page).first().click()
  await expect(count(page, 1)).toBeVisible()
  await expect(announced(page, 1)).toHaveCount(1)
  await page.mouse.move(0, 0)
  await expect.poll(async () => (await look(0)).filled).toBe(false)

  // then no editor has opened
  await expect(page).not.toHaveURL(/item=/)
  await expect(page.getByText(en.items.editor.empty)).toBeVisible()
})

test('[web-homework/R1-S11] Back or Forward to an item ends the mode', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given at 360 CSS px an item opened, left with the browser's Back, then select mode
  // with an item ticked
  await page.setViewportSize({ width: 360, height: 800 })
  const lesson = await seed(page, playwright, baseURL)
  await page.goto(lesson)
  await page.getByRole('button', { name: /Fill the gaps/ }).click()
  await expect(page).toHaveURL(/item=/)
  await page.goBack()
  await select(page).click()
  await boxes(page).first().check()
  await expect(count(page, 1)).toBeVisible()

  // when the teacher presses the browser's Forward
  await page.goForward()

  // then the mode ends with no question and the item is shown as outside it
  await expect(page).toHaveURL(/item=/)
  const heading = page.getByRole('heading', { level: 2 })
  await expect(heading).toBeFocused()
  await expect(
    page.locator('[data-item-id]').getByRole('checkbox'),
  ).toHaveCount(0)
  await expect(cancel(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // and after returning to the outline and "Select" nothing is ticked
  await page.goBack()
  await select(page).click()
  await expect(boxes(page)).toHaveCount(2)
  await expect(count(page, 0)).toBeVisible()
  await expect(boxes(page).first()).not.toBeChecked()
})

// Where what is under the outline head starts, in the document.
const underHead = (page: Page) =>
  page.locator('main').evaluate((main) => {
    const first = Array.from(main.lastElementChild!.children).find(
      (child) =>
        (child as HTMLElement).offsetHeight > 1 &&
        getComputedStyle(child).position !== 'absolute',
    )!
    return Math.round(first.getBoundingClientRect().top + window.scrollY)
  })

for (const [code, copy] of [
  ['en', en],
  ['ru', ru],
] as const) {
  for (const width of [1280, 360]) {
    test(`[web-homework/R1-S13] The head row keeps its height, so nothing under the h1 moves (${code}, ${width})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      const lesson = await seed(page, playwright, baseURL)
      if (code === 'ru') await chooseLanguage(page, 'ru')
      await page.setViewportSize({ width, height: 800 })
      const labels = [
        copy.lessons.rename.action,
        copy.lessonPreview.action,
        copy.homeworkSelect.start,
        copy.imports.entry,
        copy.live.start.action,
      ]
      // While the buttons cannot be shown: unseen, not focusable, no role of their own.
      const expectUnseen = async () => {
        for (const label of labels) {
          const unseen = page.locator(`main [data-label="${label}"]`)
          await expect(unseen).toHaveCount(1)
          await expect(unseen).toBeHidden()
          expect(
            await unseen.evaluate((el) => {
              const stand = el.parentElement!
              return [stand.tabIndex, stand.getAttribute('aria-hidden')]
            }),
          ).toEqual([-1, 'true'])
        }
        await expect(select(page, copy)).toHaveCount(0)
        await expect(
          page.getByRole('link', { name: copy.imports.entry }),
        ).toHaveCount(0)
        await expect(
          page.getByRole('link', {
            name: new RegExp(`^${copy.lessonPreview.action}`),
          }),
        ).toHaveCount(0)
      }

      // given the parts request held, then failed
      let fail = true
      let release = () => {}
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      await page.route('**/parts', async (route) => {
        if (!fail) return route.continue()
        await gate
        await route.fulfill({
          status: 500,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
        })
      })
      await page.goto(lesson)
      await expect(
        page.locator('main p').filter({ hasText: copy.ui.loading }),
      ).toBeVisible()
      await expectUnseen()
      const held = await underHead(page)
      release()
      const retry = page
        .locator('main')
        .getByRole('button', { name: copy.ui.tryAgain })
      await expect(retry).toBeVisible()
      expect(await underHead(page), 'failed').toBe(held)
      await expectUnseen()

      // when the page loads, then "Select", then "Cancel selection"
      fail = false
      await retry.click()
      await expect(select(page, copy)).toBeVisible()
      await expect(boxes(page)).toHaveCount(0)
      await expect(page.locator('[data-item-id]')).toHaveCount(2)
      expect(await underHead(page), 'loaded').toBe(held)
      await select(page, copy).click()
      await expect(boxes(page)).toHaveCount(2)
      expect(await underHead(page), 'select mode').toBe(held)
      await expectUnseen()
      await cancel(page, copy).click()
      await expect(select(page, copy)).toBeFocused()
      expect(await underHead(page), 'after').toBe(held)
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0)
    })
  }
}

// A student with the lesson open and two parts of gap-fill items, and the teacher back on
// the lesson page.
async function seedForHomework(
  page: Page,
  playwright: Fixtures[1],
  baseURL: string | undefined,
) {
  const gap = (text: string) => ({
    type: 'gap-fill',
    payload: { segments: [textSegment(text), gapSegment('cat')] },
  })
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [
        { title: 'Vocabulary', items: [gap('First '), gap('Second ')] },
        { title: 'Dialogues', items: [gap('Third ')] },
      ],
    },
  ])
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  await page.goto(
    `/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}`,
  )
  const homework = `teacher/courses/${seeded.courseId}/students/${seeded.studentId}/homework`
  return { ...seeded, homework, itemIds: seeded.lessons[0].itemIds }
}

// The requests that write homework, each with its body and, once answered, its status.
function homeworkWrites(page: Page) {
  const log: string[] = []
  const bodies: unknown[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET' || !request.url().includes('/homework')) {
      return
    }
    log.push(`${request.method()} ${new URL(request.url()).pathname}`)
    bodies.push(request.postDataJSON())
  })
  page.on('response', (response) => {
    const request = response.request()
    if (request.method() === 'GET' || !request.url().includes('/homework')) {
      return
    }
    log.push(`${response.status()}`)
  })
  return { log, bodies }
}

const dialog = (page: Page) =>
  page.getByRole('dialog', { name: en.homeworkDialog.title })
const inDialog = (page: Page, label: string) =>
  dialog(page).getByLabel(label, { exact: true })
const submit = (page: Page) =>
  dialog(page).getByRole('button', { name: en.homeworkDialog.submit })
const addToHomework = (page: Page) =>
  page.getByRole('button', { name: en.homeworkSelect.add })

async function chooseStudent(page: Page, id: string) {
  await inDialog(page, en.homeworkDialog.student).selectOption(id)
}

test('[web-homework/R2-S3] A new homework is one POST with the items in outline order', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seedForHomework(page, playwright, baseURL)
  const writes = homeworkWrites(page)
  const [first, , third] = seeded.itemIds

  for (const run of ['typed', 'blank'] as const) {
    // given the item of the second part ticked before one of the first, and Anna chosen
    await select(page).click()
    await boxes(page).nth(2).check()
    await boxes(page).nth(0).check()
    await addToHomework(page).click()
    await chooseStudent(page, seeded.studentId)
    const title = inDialog(page, en.homeworkDialog.titleLabel)
    const instruction = inDialog(page, en.homeworkDialog.instructionLabel)
    await title.fill(run === 'typed' ? 'Неделя 1' : '   ')
    await instruction.fill(run === 'typed' ? 'Do both' : '  ')
    if (run === 'typed') {
      await inDialog(page, en.homeworkDialog.dueLabel).fill('2020-01-01')
    }

    // when the teacher submits
    await submit(page).click()

    // then the homework is made by one POST, the items in outline order, and no PUT
    await expect(dialog(page)).toHaveCount(0)
    expect(writes.log.splice(0)).toEqual([
      `POST /api/${seeded.homework}`,
      '201',
    ])
    expect(writes.bodies.splice(0)).toEqual([
      {
        title: run === 'typed' ? 'Неделя 1' : null,
        instruction: run === 'typed' ? 'Do both' : null,
        dueDate: run === 'typed' ? '2020-01-01' : null,
        itemIds: [first, third],
      },
    ])
    if (run === 'typed') {
      // free the items for the second run: one item is in one unfinished homework
      const list = await page.request.get(`/api/${seeded.homework}`)
      const [made] = (await list.json()) as { id: string; title: string }[]
      expect(made.title).toBe('Неделя 1')
      const removed = await page.request.delete(
        `/api/${seeded.homework}/${made.id}`,
        { headers: await csrf(page) },
      )
      expect(removed.status()).toBe(204)
    }
  }
})

test('[web-homework/R2-S4] An existing homework gets the items one by one', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given "Week 1" that already holds the second item, and three items ticked
  const seeded = await seedForHomework(page, playwright, baseURL)
  const week = await post(page, seeded.homework, {
    title: 'Week 1',
    itemIds: [seeded.itemIds[1]],
  })
  const writes = homeworkWrites(page)
  await select(page).click()
  for (const index of [2, 1, 0]) await boxes(page).nth(index).check()
  await addToHomework(page).click()
  await chooseStudent(page, seeded.studentId)
  await inDialog(page, en.homeworkDialog.homework).selectOption(String(week.id))

  // when the teacher presses "Add to homework"
  await submit(page).click()

  // then one PUT per item in outline order, each after the answer to the one before
  await expect(dialog(page)).toHaveCount(0)
  expect(writes.log).toEqual(
    seeded.itemIds.flatMap((itemId) => [
      `PUT /api/${seeded.homework}/${week.id}/items/${itemId}`,
      '200',
    ]),
  )
  const read = await page.request.get(`/api/${seeded.homework}/${week.id}`)
  const { items } = (await read.json()) as { items: { itemId: string }[] }
  expect(items.map((item) => item.itemId).sort()).toEqual(
    [...seeded.itemIds].sort(),
  )
})

test('[web-homework/R2-S7] While sending, the dialog is locked', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog ready to submit and the answer held
  await page.setViewportSize({ width: 1280, height: 800 })
  const seeded = await seedForHomework(page, playwright, baseURL)
  const writes = homeworkWrites(page)
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/homework', async (route) => {
    if (route.request().method() === 'POST') await gate
    await route.continue()
  })
  await select(page).click()
  await boxes(page).first().check()
  await addToHomework(page).click()
  await chooseStudent(page, seeded.studentId)
  const button = dialog(page).locator('button[type="submit"]')
  const width = (await button.boundingBox())!.width

  // when the teacher presses "Add to homework", again, Escape, and tries the close button
  await button.click()
  await expect(button).toHaveAttribute('aria-busy', 'true')
  await button.click({ force: true })
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  const close = dialog(page).getByRole('button', { name: en.ui.closeDialog })
  await close.click({ force: true })

  // then the button is busy and as wide, everything is disabled and one request was sent
  await expect(button).toHaveAccessibleName(en.homeworkDialog.submitting)
  expect((await button.boundingBox())!.width).toBe(width)
  for (const control of [
    button,
    close,
    dialog(page).getByRole('button', { name: en.homeworkDialog.cancel }),
    inDialog(page, en.homeworkDialog.student),
    inDialog(page, en.homeworkDialog.homework),
    inDialog(page, en.homeworkDialog.titleLabel),
    inDialog(page, en.homeworkDialog.instructionLabel),
    inDialog(page, en.homeworkDialog.dueLabel),
  ]) {
    await expect(control).toBeDisabled()
  }
  await expect(dialog(page)).toBeVisible()
  expect(writes.log).toEqual([`POST /api/${seeded.homework}`])
  release()
  await expect(dialog(page)).toHaveCount(0)
  expect(writes.log).toEqual([`POST /api/${seeded.homework}`, '201'])
})

// A long lesson: a theory item among gap-fill items with long Russian texts.
async function seedLong(
  page: Page,
  playwright: Fixtures[1],
  baseURL: string | undefined,
) {
  const gap = (text: string) => ({
    type: 'gap-fill',
    payload: { segments: [textSegment(text), gapSegment('кот')] },
  })
  const long = (number: number) =>
    gap(
      `${number}. Переспросите собеседника и заполните пропуски в предложении о достопримечательностях `,
    )
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Приветствие и знакомство',
      open: true,
      parts: [
        {
          title: 'Словарь',
          items: [
            { type: 'theory', payload: { text: 'Скажите привет.' } },
            ...Array.from({ length: 9 }, (_, index) => long(index + 1)),
          ],
        },
      ],
    },
  ])
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  return {
    ...seeded,
    lesson: `/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}`,
  }
}

// How far the page or an element scrolls sideways, and the buttons whose label is cut.
const sideways = (page: Page) =>
  page.evaluate(() => {
    const dialog = document.querySelector('dialog')
    return [
      document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
      dialog ? dialog.scrollWidth - dialog.clientWidth : 0,
      Array.from(document.querySelectorAll('button')).filter(
        (button) =>
          button.offsetParent !== null &&
          button.textContent!.trim() !== '' &&
          button.scrollWidth > button.clientWidth,
      ).length,
    ]
  })

for (const [code, copy] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-homework/R3-S11] The flow fits a 360 px screen (${code})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    // given a 360 px screen and a long lesson with a disabled item
    await page.setViewportSize({ width: 1280, height: 800 })
    const seeded = await seedLong(page, playwright, baseURL)
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await page.setViewportSize({ width: 360, height: 640 })
    await page.goto(seeded.lesson)

    // when the teacher enters select mode, scrolls to the end and presses "Add to
    // homework" with none ticked
    await select(page, copy).click()
    await expect(boxes(page)).toHaveCount(10)
    await expect(boxes(page).first()).toBeDisabled()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const add = page.getByRole('button', { name: copy.homeworkSelect.add })
    await add.click()

    // then the bar stands above the tab bar with its message and nothing scrolls sideways
    const message = page.getByRole('alert')
    await expect(message).toHaveText(copy.homeworkSelect.none)
    await expect(message).toBeInViewport({ ratio: 1 })
    expect(await sideways(page)).toEqual([0, 0, 0])
    const tabBar = page.getByRole('navigation', { name: copy.rail.label })
    const bar = add.locator('xpath=../..')
    const bottom = async (locator: typeof bar) => {
      const box = (await locator.boundingBox())!
      return box.y + box.height
    }
    expect(await bottom(bar)).toBeLessThanOrEqual(
      (await tabBar.boundingBox())!.y + 0.5,
    )
    // and the reserve follows the bar's measured height, plus the tab bar's
    const reserve = () =>
      page.evaluate(() => {
        const probe = document.createElement('div')
        probe.style.height = 'var(--tabbar-occupied-height)'
        document.body.append(probe)
        const tabs = probe.offsetHeight
        probe.remove()
        return (
          parseFloat(
            getComputedStyle(document.documentElement).scrollPaddingBottom,
          ) - tabs
        )
      })
    const height = () => bar.evaluate((el) => (el as HTMLElement).offsetHeight)
    await expect
      .poll(async () => Math.abs((await reserve()) - (await height())))
      .toBeLessThanOrEqual(1)
    // and the last row is not behind it at the end of the page
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const last = page.locator('label[data-item-id]').last()
    expect(await bottom(last)).toBeLessThanOrEqual(
      (await bar.boundingBox())!.y + 0.5,
    )
    // and nor is a focused checkbox
    await boxes(page).nth(1).focus()
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press(tabKey(browserName))
      const focused = boxes(page).nth(step + 2)
      await expect(focused).toBeFocused()
      // the scroll to the focused checkbox can come after the key press
      await expect(async () => {
        expect(await bottom(focused)).toBeLessThanOrEqual(
          (await bar.boundingBox())!.y,
        )
      }).toPass({ timeout: 5000 })
    }

    // when the teacher ticks an item and opens the dialog (by Space: WebKit focuses no
    // pressed checkbox, and a press this soon after the Tab steps meets their scroll hold)
    await boxes(page).nth(1).focus()
    await page.keyboard.press('Space')
    await expect(boxes(page).nth(1)).toBeChecked()
    await add.click()
    const open = page.getByRole('dialog', { name: copy.homeworkDialog.title })
    await open
      .getByLabel(copy.homeworkDialog.student, { exact: true })
      .selectOption(seeded.studentId)

    // then, once her homework list is read, it has no sideways scroll, no cut label, its
    // buttons in a column
    await expect(open.getByText(copy.ui.loading)).toHaveCount(0)
    expect(await sideways(page)).toEqual([0, 0, 0])
    const cancelBox = (await open
      .getByRole('button', { name: copy.homeworkDialog.cancel })
      .boundingBox())!
    const submitBox = (await open
      .locator('button[type="submit"]')
      .boundingBox())!
    expect(submitBox.y).toBeGreaterThanOrEqual(cancelBox.y + cancelBox.height)
    expect(submitBox.x).toBe(cancelBox.x)
    expect(submitBox.width).toBe(cancelBox.width)
  })
}

test('[web-homework/R1-S2] The bar reaches the edges of the outline, at the end of the lesson too', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a long lesson in select mode at 1280 and at 360 CSS px
  await page.setViewportSize({ width: 1280, height: 640 })
  const seeded = await seedLong(page, playwright, baseURL)
  await page.goto(seeded.lesson)
  await select(page).click()
  await expect(boxes(page)).toHaveCount(10)
  const bar = addToHomework(page).locator('xpath=../..')
  // The bar's edges against the outline pane's, and against the window's bottom edge (the
  // tab bar's top below 64rem).
  const gaps = () =>
    bar.evaluate((el) => {
      const pane = el.closest('main')!.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      const tabs = Array.from(document.querySelectorAll('nav')).find(
        (nav) =>
          getComputedStyle(nav).position === 'fixed' &&
          nav.getBoundingClientRect().top > window.innerHeight / 2,
      )
      const floor = tabs?.getBoundingClientRect().top ?? window.innerHeight
      return [box.left - pane.left, pane.right - box.right, floor - box.bottom]
        .map(Math.round)
        .map(Math.abs)
    })

  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 640 })
    // when the page is at its start and at its end, then the bar is flush both times
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(gaps, `${width} start`).toEqual([0, 0, 0])
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect.poll(gaps, `${width} end`).toEqual([0, 0, 0])
  }
})

test('[web-homework/R2-S9] The line under "Homework" keeps its height while the list loads', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog open with the homework list held
  await page.setViewportSize({ width: 1280, height: 800 })
  const seeded = await seedForHomework(page, playwright, baseURL)
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/homework', async (route) => {
    await gate
    await route.continue()
  })
  await select(page).click()
  await boxes(page).first().check()
  await addToHomework(page).click()
  const title = inDialog(page, en.homeworkDialog.titleLabel)
  const student = inDialog(page, en.homeworkDialog.student)
  await expect(student).toBeFocused()
  const tops = async () => [
    (await student.boundingBox())!.y,
    (await title.boundingBox())!.y,
  ]
  const before = await tops()

  // when a student is chosen, and then the list answers
  await chooseStudent(page, seeded.studentId)
  await expect(dialog(page).getByText(en.ui.loading)).toBeVisible()
  const loading = await tops()
  release()
  await expect(dialog(page).getByText(en.ui.loading)).toHaveCount(0)

  // then nothing has moved
  expect(loading).toEqual(before)
  expect(await tops()).toEqual(before)
})

test('[web-homework/R2-S9] A failed homework list leaves no empty line above the alert', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog open and the homework list failing
  const seeded = await seedForHomework(page, playwright, baseURL)
  await page.route('**/homework', (route) => route.fulfill({ status: 500 }))
  await select(page).click()
  await boxes(page).first().check()
  await addToHomework(page).click()

  // when a student is chosen
  await chooseStudent(page, seeded.studentId)
  const alert = dialog(page).getByRole('alert')
  await expect(alert).toBeVisible()

  // then the alert stands one block gap under "Homework"
  const which = (await inDialog(
    page,
    en.homeworkDialog.homework,
  ).boundingBox())!
  const gap = (await alert.boundingBox())!.y - (which.y + which.height)
  expect(gap).toBeLessThan(24)
})

test('[web-homework/R3-S12] The flow works by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given a disabled item between two items that can be selected
  await page.setViewportSize({ width: 1280, height: 800 })
  const gap = (text: string) => ({
    type: 'gap-fill',
    payload: { segments: [textSegment(text), gapSegment('cat')] },
  })
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [
        {
          title: 'Vocabulary',
          items: [
            gap('First '),
            { type: 'theory', payload: { text: 'Say hello.' } },
            gap('Third '),
          ],
        },
      ],
    },
  ])
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  await page.goto(
    `/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}`,
  )
  const focused = () =>
    page.evaluate(() => {
      const el = document.activeElement!
      if (el === document.body) return 'body'
      if (el.closest('dialog')) return 'dialog'
      if (el.closest('aside, nav')) return 'tree'
      return el.getAttribute('aria-label') ?? el.textContent ?? ''
    })
  // WebKit on macOS reaches every control only with Option (Alt) held.
  const forward = tabKey(browserName)
  const back = forward === 'Tab' ? 'Shift+Tab' : 'Alt+Shift+Tab'
  const tab = async (key: string = forward) => {
    await page.keyboard.press(key)
    return focused()
  }
  const [first, , third] = [0, 1, 2].map((index) => boxes(page).nth(index))

  // when the teacher uses only the keyboard: "Select" (once the items are loaded: before
  // that there is no checkbox to take the focus)
  await expect(page.locator('[data-item-id]')).toHaveCount(3)
  await select(page).focus()
  await page.keyboard.press('Enter')

  // then only the box of the disabled row is dimmed, not the row or its reason
  const disabled = boxes(page).nth(1)
  const dimmed = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue('--opacity-disabled')
      .trim(),
  )
  await expect(disabled).toBeDisabled()
  await expect(disabled).toHaveCSS('opacity', String(Number(dimmed)))
  await expect(page.locator('label[data-item-id]').nth(1)).toHaveCSS(
    'opacity',
    '1',
  )
  await expect(page.getByText(en.homeworkSelect.notAnswerable)).toHaveCSS(
    'opacity',
    '1',
  )

  // and the order is the tree, the enabled checkboxes, then the two bar buttons
  await expect(first).toBeFocused()
  expect(await tab(back)).toBe('tree')
  await page.keyboard.press(forward)
  await expect(first).toBeFocused()
  await page.keyboard.press('Space')
  await page.keyboard.press(forward)
  await expect(third).toBeFocused()
  await page.keyboard.press('Space')
  await expect(count(page, 2)).toBeVisible()
  expect(await tab()).toBe(en.homeworkSelect.add)
  expect(await tab()).toBe(en.homeworkSelect.cancel)
  expect(await tab(back)).toBe(en.homeworkSelect.add)

  // and a student and a new homework, inside the dialog
  await page.keyboard.press('Enter')
  const student = inDialog(page, en.homeworkDialog.student)
  await expect(student).toBeFocused()
  await page.keyboard.type(seeded.studentName)
  await expect(student).toHaveValue(seeded.studentId)
  const title = inDialog(page, en.homeworkDialog.titleLabel)
  for (let step = 0; step < 3; step++) {
    if (await title.evaluate((el) => el === document.activeElement)) break
    expect(await tab()).toBe('dialog')
  }
  await expect(title).toBeFocused()
  await page.keyboard.type('Week 1')
  // every stop up to the submit button stays in the dialog
  for (let step = 0; step < 12; step++) {
    if (await submit(page).evaluate((el) => el === document.activeElement))
      break
    expect(await tab()).toBe('dialog')
  }
  await expect(submit(page)).toBeFocused()
  await page.keyboard.press('Enter')

  // then the homework is added and focus ends on "Select"
  await expect(dialog(page)).toHaveCount(0)
  await expect(select(page)).toBeFocused()
})
