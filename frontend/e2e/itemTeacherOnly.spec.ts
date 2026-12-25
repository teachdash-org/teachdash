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
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  loginInUi,
  tabKey,
} from './accounts'
import { csrf, post } from './itemSetup'
import {
  expectNoSideScroll,
  gapSegment,
  seedStudent,
  textSegment,
} from './studentSetup'

// The checkbox "Hidden from students" of the lesson page against the real backend
// (web-content-items R23, R24). Only the answers a case cannot make happen are stubbed.

type Playwright = PlaywrightWorkerArgs['playwright']

const theory = (text: string, title?: string) => ({
  type: 'theory',
  ...(title ? { title } : {}),
  payload: { text },
})

const gapFill = (text: string) => ({
  type: 'gap-fill',
  payload: { segments: [textSegment(text), gapSegment('cat')] },
})

type Seed = { item: object; hidden?: boolean }

// A teacher's lesson with the given parts, its items hidden through the API where asked.
async function seed(
  page: Page,
  playwright: Playwright,
  baseURL: string | undefined,
  lessons: Seed[][][],
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const base = `teacher/courses/${course.id}/lessons`
  const made: { url: string; ids: string[] }[] = []
  for (const [index, parts] of lessons.entries()) {
    const lesson = await post(page, base, { title: `Lesson ${index + 1}` })
    const ids: string[] = []
    for (const [partIndex, items] of parts.entries()) {
      const partsPath = `${base}/${lesson.id}/parts`
      const part = await post(page, partsPath, {
        title: partIndex === 0 ? 'Vocabulary' : 'Dialogues',
      })
      const path = `${partsPath}/${part.id}/items`
      for (const { item, hidden } of items) {
        const { id } = await post(page, path, item)
        ids.push(String(id))
        if (!hidden) continue
        const response = await page.request.put(
          `/api/${path}/${id}/teacher-only`,
          { headers: await csrf(page) },
        )
        expect(response.status()).toBe(200)
      }
    }
    made.push({
      url: `/teacher/courses/${course.id}/lessons/${lesson.id}`,
      ids,
    })
  }
  return made
}

const checkbox = (page: Page, copy = en) =>
  page.getByRole('checkbox', { name: copy.items.hidden.label, exact: true })
const row = (page: Page, id: string) => page.locator(`[data-item-id="${id}"]`)
const rowBadge = (page: Page, id: string, copy = en) =>
  row(page, id).getByText(copy.items.hidden.label, { exact: true })
// The words of the head's badge: neither the checkbox's label nor a row's badge.
const headBadge = (page: Page, copy = en) =>
  page.locator(
    `xpath=//span[not(*)][.="${copy.items.hidden.label}"]` +
      '[not(ancestor::label)][not(ancestor::*[@data-item-id])]',
  )
const previewLine = (page: Page, copy = en) =>
  page.getByText(copy.items.hidden.preview, { exact: true })
const saving = (page: Page, copy = en) =>
  page.getByText(copy.items.editor.saving, { exact: true })
const said = (page: Page, sentence: string) =>
  page.getByRole('status').filter({ hasText: sentence })

const rectOf = (locator: Locator) =>
  locator.evaluate((element) =>
    element.getBoundingClientRect().toJSON(),
  ) as Promise<DOMRect>

// The requests of the checkbox as "METHOD body".
function hideRequests(page: Page) {
  const log: string[] = []
  page.on('request', (request) => {
    if (!request.url().endsWith('/teacher-only')) return
    log.push(`${request.method()} ${request.postData()}`)
  })
  return log
}

// Holds every request of the checkbox until `release()`, then lets `answer` handle it (the
// backend by default). `stop()` removes the hold once the held requests are answered.
async function holdHide(
  page: Page,
  answer: (route: Route) => Promise<void> = (route) => route.continue(),
) {
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const answered: Promise<void>[] = []
  const handler = async (route: Route) => {
    const done = gate.then(() => answer(route))
    answered.push(done)
    await done
  }
  await page.route('**/teacher-only', handler)
  return {
    release: () => release(),
    stop: async () => {
      await Promise.all(answered)
      await page.unroute('**/teacher-only', handler)
    },
  }
}

const problem = (status: number, code: string) => (route: Route) =>
  route.fulfill({
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status, code }),
  })

test('[web-content-items/R23-S4] Ticking the checkbox hides the item, and unticking it after a reload shows it again (R23-S5)', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given "Hello, Anna" and "Goodbye", neither hidden, the first selected
  await page.setViewportSize({ width: 1280, height: 800 })
  const [lesson] = await seed(page, playwright, baseURL, [
    [[{ item: theory('Hello, Anna') }, { item: theory('Goodbye') }]],
  ])
  const [first, second] = lesson.ids
  await page.goto(`${lesson.url}?item=${first}`)
  await expect(checkbox(page)).not.toBeChecked()
  const requests = hideRequests(page)

  // when the teacher ticks the box by keyboard
  await checkbox(page).focus()
  await page.keyboard.press('Space')

  // then one PUT with no body, and the head, the row and the preview say it is hidden
  await expect(headBadge(page)).toBeVisible()
  expect(requests).toEqual(['PUT null'])
  await expect(checkbox(page)).toBeChecked()
  await expect(checkbox(page)).toBeFocused()
  await expect(rowBadge(page, first)).toBeVisible()
  // the head's badge under the position line, the row's on its own line under the text
  const position = page
    .getByRole('heading', { level: 2 })
    .locator('xpath=following-sibling::p[1]')
  expect((await rectOf(headBadge(page))).top).toBeGreaterThanOrEqual(
    (await rectOf(position)).bottom - 0.5,
  )
  const [, , text] = await row(page, first).locator(':scope > span').all()
  expect(
    (await rectOf(rowBadge(page, first).locator('xpath=..'))).top,
  ).toBeGreaterThanOrEqual((await rectOf(text)).bottom - 0.5)
  await expect(row(page, first)).toHaveAccessibleName(
    `Theory, Hello, Anna, ${en.items.hidden.label}`,
  )
  await expect(row(page, second)).toHaveAccessibleName('Theory, Goodbye')
  await expect(rowBadge(page, second)).toHaveCount(0)
  await expect(previewLine(page)).toBeVisible()
  await expect(said(page, en.items.hidden.done)).toHaveCount(1)
  await expect(page.getByText('2 items', { exact: true })).toBeVisible()

  // and the backend keeps it
  await page.reload()
  await expect(checkbox(page)).toBeChecked()
  await expect(headBadge(page)).toBeVisible()
  await expect(rowBadge(page, first)).toBeVisible()

  // and unticking sends one DELETE and takes every mark away
  requests.length = 0
  await checkbox(page).click()
  await expect(said(page, en.items.hidden.undone)).toHaveCount(1)
  expect(requests).toEqual(['DELETE null'])
  await expect(checkbox(page)).not.toBeChecked()
  await expect(headBadge(page)).toHaveCount(0)
  await expect(rowBadge(page, first)).toHaveCount(0)
  await expect(previewLine(page)).toHaveCount(0)
  await expect(row(page, first)).toHaveAccessibleName('Theory, Hello, Anna')
  await page.reload()
  await expect(checkbox(page)).not.toBeChecked()
  await expect(headBadge(page)).toHaveCount(0)
})

test('[web-content-items/R23-S13] An item in a homework cannot be hidden', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a selected item that is in a homework not yet completed
  await page.setViewportSize({ width: 1280, height: 800 })
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Vocabulary', items: [gapFill('First ')] }],
    },
  ])
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  const [itemId] = seeded.lessons[0].itemIds
  await post(
    page,
    `teacher/courses/${seeded.courseId}/students/${seeded.studentId}/homework`,
    { title: 'Week 1', itemIds: [itemId] },
  )
  await page.goto(
    `/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}?item=${itemId}`,
  )
  await expect(checkbox(page)).not.toBeChecked()
  const requests = hideRequests(page)
  const lists: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/items')) lists.push(request.url())
  })

  // when the teacher ticks the checkbox
  await checkbox(page).focus()
  await page.keyboard.press('Space')

  // then the refusal stands under the box, which it describes
  const alert = page.getByRole('alert')
  await expect(alert).toHaveText(en.items.hidden.inHomework)
  expect(requests).toEqual(['PUT null'])
  await expect(checkbox(page)).toHaveAttribute(
    'aria-describedby',
    (await alert.getAttribute('id'))!,
  )
  const boxBottom = await checkbox(page).evaluate(
    (input) => input.closest('label')!.getBoundingClientRect().bottom,
  )
  const gap = (await alert.boundingBox())!.y - boxBottom
  expect(gap).toBeGreaterThanOrEqual(0)
  expect(gap).toBeLessThan(16)
  // and the item is as before, nothing announced and no list read
  await expect(checkbox(page)).not.toBeChecked()
  await expect(checkbox(page)).toBeFocused()
  await expect(headBadge(page)).toHaveCount(0)
  await expect(rowBadge(page, itemId)).toHaveCount(0)
  expect(
    (await page.getByRole('status').allTextContents()).filter(Boolean),
  ).toEqual([])
  expect(lists).toEqual([])
})

test('[web-content-items/R23-S30] A hidden item cannot be added to homework', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a hidden gap-fill, a hidden theory item and a gap-fill that is not hidden; a
  // second lesson holds only hidden items
  await page.setViewportSize({ width: 1280, height: 800 })
  const [mixed, onlyHidden] = await seed(page, playwright, baseURL, [
    [
      [
        { item: gapFill('Secret gap '), hidden: true },
        { item: theory('Secret note'), hidden: true },
        { item: gapFill('Open gap ') },
      ],
    ],
    [
      [
        { item: gapFill('Secret gap '), hidden: true },
        { item: theory('Secret note'), hidden: true },
      ],
    ],
  ])
  const [hiddenGap, hiddenNote, open] = mixed.ids
  const count = (value: number) =>
    page.locator('main p').filter({ hasText: `Selected: ${value}` })
  const expectRefused = async (id: string, name: RegExp) => {
    const box = row(page, id).getByRole('checkbox')
    await expect(box).toBeDisabled()
    await expect(box).not.toBeChecked()
    await expect(box).toHaveAccessibleName(name)
    await expect(box).toHaveAccessibleDescription(en.homeworkSelect.hidden)
    await expect(rowBadge(page, id)).toHaveCount(0)
  }

  // when the teacher enters select mode and presses the rows of the hidden items
  await page.goto(mixed.url)
  await page
    .getByRole('button', { name: en.homeworkSelect.start, exact: true })
    .click()
  await expectRefused(hiddenGap, /^[^,]+, Secret gap [^,]*$/)
  await expectRefused(hiddenNote, /^Theory, Secret note$/)
  // A press on the label of a disabled box: forced, as Playwright waits for it to enable.
  await row(page, hiddenGap).click({ force: true })
  await row(page, hiddenNote).click({ force: true })

  // then nothing is counted, and the other item can be ticked
  await expect(count(0)).toBeVisible()
  await expect(row(page, hiddenGap).getByRole('checkbox')).not.toBeChecked()
  await row(page, open).getByRole('checkbox').check()
  await expect(count(1)).toBeVisible()
  await expect(page.getByText(en.homeworkSelect.nothing)).toHaveCount(0)

  // and in the lesson of hidden items only the bar says so
  await page.goto(onlyHidden.url)
  await page
    .getByRole('button', { name: en.homeworkSelect.start, exact: true })
    .click()
  await expect(page.getByText(en.homeworkSelect.nothing)).toBeVisible()
  for (const id of onlyHidden.ids) {
    await expect(row(page, id).getByRole('checkbox')).toBeDisabled()
  }
})

test('[web-content-items/R24-S1] Every string is in Russian', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the Russian UI and a theory item that is not hidden
  await page.setViewportSize({ width: 1280, height: 800 })
  const [lesson] = await seed(page, playwright, baseURL, [
    [[{ item: theory('Привет, Анна') }]],
  ])
  const [id] = lesson.ids
  await chooseLanguage(page, 'ru')
  await page.goto(`${lesson.url}?item=${id}`)
  await expect(
    page.getByRole('checkbox', { name: 'Скрыт от учеников', exact: true }),
  ).not.toBeChecked()
  const box = checkbox(page, ru)

  // when the box is ticked with the answer held
  const tick = await holdHide(page)
  await box.click()
  // then
  await expect(page.getByText('Сохранение…', { exact: true })).toBeVisible()
  tick.release()
  await tick.stop()
  await expect(headBadge(page, ru)).toHaveText('Скрыт от учеников')
  await expect(rowBadge(page, id, ru)).toHaveText('Скрыт от учеников')
  await expect(
    page.getByText('Пока элемент скрыт, ученики его не видят.', {
      exact: true,
    }),
  ).toBeVisible()
  await expect(row(page, id)).toHaveAccessibleName(/, Скрыт от учеников$/)
  await expect(said(page, 'Элемент скрыт от учеников.')).toHaveCount(1)

  // and unticked
  await box.click()
  await expect(said(page, 'Элемент больше не скрыт.')).toHaveCount(1)

  // and refused with 409
  const refusal = await holdHide(page, problem(409, 'ITEM_IN_HOMEWORK'))
  refusal.release()
  await box.click()
  const alert = page.getByRole('alert')
  await expect(alert).toHaveText(
    'Этот элемент входит в незавершённое домашнее задание, поэтому скрыть его нельзя. Его можно будет скрыть, когда задание будет завершено.',
  )
  // `toHaveText` reads any space as any other, so the no-break space is checked apart.
  expect(await alert.textContent()).toContain('входит в\u00a0незавершённое')
  await refusal.stop()

  // and failed with 500, the list unchanged
  const failure = await holdHide(page, problem(500, 'INTERNAL_ERROR'))
  failure.release()
  await box.click()
  await expect(alert).toHaveText('Что-то пошло не так. Попробуйте ещё раз.')
  await failure.stop()

  // and in select mode with the item hidden
  await box.click()
  // The sentence comes with the answer, and until then a press on "Select" is ignored.
  await expect(said(page, 'Элемент скрыт от учеников.')).toHaveCount(1)
  await page
    .getByRole('button', { name: ru.homeworkSelect.start, exact: true })
    .click()
  await expect(row(page, id).getByRole('checkbox')).toHaveAccessibleDescription(
    'Нельзя добавить: элемент скрыт от учеников.',
  )
})

// The title of the editor head: the parts of the outline have headings of the same level.
const editorHeading = (page: Page) => page.locator('#item-editor-heading')

// Where the checkbox stands: on the page, and under the top of the head's title, which a
// scroll of the page does not change.
async function checkboxPlace(page: Page, copy: typeof en) {
  const box = await rectOf(checkbox(page, copy))
  const title = await rectOf(editorHeading(page))
  return {
    x: box.x,
    y: box.y,
    fromTitle: box.y - title.y,
    width: box.width,
    height: box.height,
  }
}

async function expectSamePlace(
  page: Page,
  copy: typeof en,
  before: Awaited<ReturnType<typeof checkboxPlace>>,
  where: string,
) {
  const now = await checkboxPlace(page, copy)
  for (const key of Object.keys(before) as (keyof typeof before)[]) {
    expect(
      Math.abs(now[key] - before[key]),
      `${where}: ${key}`,
    ).toBeLessThanOrEqual(0.5)
  }
}

// Widens every glyph of the page, as the wider fonts of another machine do. A constructed
// stylesheet, as the page's content security policy lets no style element in.
const widenText = (page: Page, spacing: string) =>
  page.evaluate((value) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`* { letter-spacing: ${value} !important; }`)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }, spacing)

// The head's badge covers none of the word buttons.
async function expectBadgeClearOfButtons(
  page: Page,
  copy: typeof en,
  where: string,
) {
  const badge = await rectOf(headBadge(page, copy).locator('xpath=..'))
  // The buttons are named after the head's heading: the item's title, or what stands for it.
  const title = (await editorHeading(page).textContent())!
  for (const label of [
    copy.items.delete.actionFor,
    copy.items.move.upFor,
    copy.items.move.downFor,
    copy.items.move.actionFor,
  ]) {
    const name = label.replace('{{title}}', title)
    const button = await rectOf(page.getByRole('button', { name, exact: true }))
    const x =
      Math.min(badge.right, button.right) - Math.max(badge.left, button.left)
    const y =
      Math.min(badge.bottom, button.bottom) - Math.max(badge.top, button.top)
    expect(x > 0.5 && y > 0.5, `${where}: badge over "${name}"`).toBe(false)
  }
}

// The fonts of one machine are only so wide, so the position is checked with wider text too:
// about as wide as Linux sets it, and clearly beyond. Only a phone's head has so little room.
for (const [code, copy] of [
  ['en', en],
  ['ru', ru],
] as const) {
  for (const [text, spacing, widths] of [
    ['', null, [1280, 1024, 360, 320]],
    [', wide text', '0.12em', [320, 360]],
    [', wider text', '0.2em', [320, 360]],
  ] as const) {
    test(`[web-content-items/R23-S4] The checkbox stays where it is when the badge comes and goes (${code}${text})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given a saved item that is not hidden
      await page.setViewportSize({ width: 1280, height: 800 })
      const [lesson] = await seed(page, playwright, baseURL, [
        [[{ item: theory('Hello, Anna') }]],
      ])
      const [id] = lesson.ids
      if (code === 'ru') await chooseLanguage(page, 'ru')

      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(`${lesson.url}?item=${id}`)
        await expect(checkbox(page, copy)).not.toBeChecked()
        await expect(headBadge(page, copy)).toHaveCount(0)
        if (spacing) await widenText(page, spacing)
        const before = await checkboxPlace(page, copy)

        // when the box is ticked and then unticked, each answer held
        for (const [hidden, sentence] of [
          [true, copy.items.hidden.done],
          [false, copy.items.hidden.undone],
        ] as const) {
          const where = `${hidden ? 'tick' : 'untick'} at ${width}`
          const held = await holdHide(page)
          await checkbox(page, copy).click()
          await expect(saving(page, copy)).toBeVisible()
          // then the box has not moved, while saving and after the answer
          await expectSamePlace(page, copy, before, `${where}, saving`)
          held.release()
          await held.stop()
          await expect(said(page, sentence)).toHaveCount(1)
          await expect(saving(page, copy)).toHaveCount(0)
          await expect(headBadge(page, copy)).toHaveCount(hidden ? 1 : 0)
          await expectSamePlace(page, copy, before, `${where}, answered`)
          if (!hidden) continue
          // and the badge is on one line (a second one would move the box) and covers no
          // button
          const lines = await headBadge(page, copy).evaluate(
            (leaf) =>
              leaf.getBoundingClientRect().height /
              parseFloat(getComputedStyle(leaf).lineHeight),
          )
          expect(Math.round(lines), `badge lines at ${width}`).toBe(1)
          await expectBadgeClearOfButtons(page, copy, where)
          // and starts under the title, where its words fit beside that indent
          const badge = await rectOf(headBadge(page, copy).locator('xpath=..'))
          expect(badge.left, where).toBeCloseTo(
            (await rectOf(editorHeading(page))).left,
            0,
          )
          // and on a phone stands above the line of "Up", "Down" and "Move"
          if (width >= 1024) continue
          const title = (await editorHeading(page).textContent())!
          const up = await rectOf(
            page.getByRole('button', {
              name: copy.items.move.upFor.replace('{{title}}', title),
              exact: true,
            }),
          )
          expect(
            badge.bottom,
            `${where}: badge above "Up"`,
          ).toBeLessThanOrEqual(up.top + 0.5)
        }
      }
    })
  }
}

test('[web-content-items/R23-S2] The head of a draft keeps no line for the badge', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved item that is not hidden: its title, position line and the badge's line
  await page.setViewportSize({ width: 1280, height: 800 })
  const [lesson] = await seed(page, playwright, baseURL, [
    [[{ item: theory('Hello, Anna') }]],
  ])
  const [id] = lesson.ids
  await page.goto(`${lesson.url}?item=${id}`)
  await expect(checkbox(page)).not.toBeChecked()
  const lines = editorHeading(page).locator('xpath=../*')
  await expect(lines).toHaveCount(3)

  // when the teacher starts a new video, which is a draft until its first Save
  await page
    .getByRole('main')
    .getByRole('button', { name: en.items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', { name: /^Video/ })
    .click()
  await expect(page).toHaveURL(/\?item=new$/)

  // then the draft's head holds the title and the position line only
  await expect(checkbox(page)).toHaveCount(0)
  await expect(lines).toHaveCount(2)
})

// The head's badge and every row's badge are shown in full inside their head or row, their
// words on one line unless they do not fit.
async function expectBadgesInFull(page: Page, words: string, where: string) {
  const badges = page.locator(`xpath=//span[not(*)][.="${words}"]`)
  const found = await badges.evaluateAll((leaves) =>
    leaves
      .filter((leaf) => !leaf.closest('label:has(input)'))
      .map((leaf) => {
        const badge = leaf.parentElement!
        const holder = badge.parentElement!
        const lineHeight = parseFloat(getComputedStyle(leaf).lineHeight)
        const lines = Math.round(
          leaf.getBoundingClientRect().height / lineHeight,
        )
        const probe = badge.cloneNode(true) as HTMLElement
        // Added to the badge's own inline style, which may size its text.
        probe.style.cssText +=
          ';position:absolute;visibility:hidden;white-space:nowrap;max-width:none;width:max-content'
        holder.append(probe)
        const natural = probe.getBoundingClientRect().width
        probe.remove()
        const box = badge.getBoundingClientRect()
        const around = (
          badge.closest('[data-item-id]') ?? holder.parentElement!
        ).getBoundingClientRect()
        return {
          wraps: lines > 1,
          fits: natural <= holder.clientWidth + 0.5,
          whiteSpace: getComputedStyle(badge).whiteSpace,
          clipped:
            leaf.scrollWidth > leaf.clientWidth + 1 ||
            badge.scrollWidth > badge.clientWidth + 1,
          inside:
            box.left >= around.left - 0.5 &&
            box.right <= around.right + 0.5 &&
            box.right <= document.documentElement.clientWidth,
        }
      }),
  )
  expect(found.length, `${where}: badges`).toBeGreaterThan(0)
  for (const badge of found) {
    expect(badge, where).toEqual({
      wraps: !badge.fits,
      fits: badge.fits,
      whiteSpace: 'normal',
      clipped: false,
      inside: true,
    })
  }
  return found
}

// No two controls of the page overlap; what is stuck to the window's edge is left out.
async function expectNoOverlap(page: Page, where: string) {
  const overlapping = await page.locator('body').evaluate((main) => {
    const stuck = (element: Element | null): boolean =>
      element !== null &&
      element !== main &&
      (['sticky', 'fixed'].includes(getComputedStyle(element).position) ||
        stuck(element.parentElement))
    const controls = Array.from(
      main.querySelectorAll('button, a, input, label'),
    ).filter(
      (element) =>
        !stuck(element) &&
        element.getBoundingClientRect().width > 1 &&
        getComputedStyle(element).visibility !== 'hidden',
    )
    return controls.flatMap((one, index) =>
      controls.slice(index + 1).flatMap((other) => {
        if (one.contains(other) || other.contains(one)) return []
        const a = one.getBoundingClientRect()
        const b = other.getBoundingClientRect()
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        return x > 0.5 && y > 0.5
          ? [`${one.textContent} / ${other.textContent}`]
          : []
      }),
    )
  })
  expect(overlapping, `${where}: overlap`).toEqual([])
}

// The element wraps inside its box: more than one line and nothing cut off.
async function expectWrapped(locator: Locator, where: string) {
  const size = await locator.evaluate((element) => ({
    lines:
      element.getBoundingClientRect().height /
      parseFloat(getComputedStyle(element).lineHeight),
    over: element.scrollWidth - element.clientWidth,
  }))
  expect(size.lines, `${where}: lines`).toBeGreaterThan(1.5)
  expect(size.over, `${where}: cut off`).toBeLessThanOrEqual(1)
}

async function expectFits(page: Page, words: string, where: string) {
  await expectNoSideScroll(page, where)
  await expectBadgesInFull(page, words, where)
  await expectNoOverlap(page, where)
}

async function expectHeadFits(page: Page, copy: typeof en, where: string) {
  const heading = page.getByRole('heading', { level: 2 })
  await expectWrapped(heading, `${where}: title`)
  await expectNoSideScroll(page, where)
  await expectNoOverlap(page, where)
  // The label is the hit target, shown in full.
  const label = await checkbox(page, copy).evaluate((input) => {
    const element = input.closest('label')!
    const { left, right, width, height } = element.getBoundingClientRect()
    return {
      width,
      height,
      inside: left >= 0 && right <= document.documentElement.clientWidth,
      over: element.scrollWidth - element.clientWidth,
    }
  })
  expect(label.width, where).toBeGreaterThanOrEqual(24)
  expect(label.height, where).toBeGreaterThanOrEqual(24)
  expect(label.inside, where).toBe(true)
  expect(label.over, where).toBeLessThanOrEqual(1)
}

for (const [code, copy, letter] of [
  ['en', en, 'W'],
  ['ru', ru, 'Ж'],
] as const) {
  test(`[web-content-items/R24-S2] A hidden item fits a phone (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given hidden items with a 200-character title with no spaces and a long text, and an
    // item that is not hidden for the refusal
    const title = letter.repeat(200)
    const long =
      code === 'en'
        ? 'A long explanation of the present simple tense '.repeat(6)
        : 'Длинное объяснение настоящего простого времени '.repeat(6)
    await page.setViewportSize({ width: 1280, height: 800 })
    const [lesson] = await seed(page, playwright, baseURL, [
      [
        [
          { item: theory(long, title), hidden: true },
          { item: theory(long, title) },
        ],
      ],
    ])
    const [hidden, visible] = lesson.ids
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const words = copy.items.hidden.label

    for (const width of [360, 320]) {
      const at = (what: string) => `${what} at ${width}`
      await page.setViewportSize({ width, height: 800 })

      // the outline: the badge on its own line under the type and the text
      await page.goto(lesson.url)
      await expect(rowBadge(page, hidden, copy)).toBeVisible()
      await expectFits(page, words, at('outline'))
      const [, type, text] = await row(page, hidden)
        .locator(':scope > span')
        .all()
      const badge = await rectOf(
        rowBadge(page, hidden, copy).locator('xpath=..'),
      )
      expect(badge.top).toBeGreaterThanOrEqual(
        (await rectOf(type)).bottom - 0.5,
      )
      expect(badge.top).toBeGreaterThanOrEqual(
        (await rectOf(text)).bottom - 0.5,
      )
      expect(badge.left).toBeCloseTo((await rectOf(type)).left, 0)
      expect(badge.right).toBeLessThanOrEqual((await rectOf(text)).right + 0.5)
      await expectWrapped(text, at('row text'))

      // the editor view
      await page.goto(`${lesson.url}?item=${hidden}`)
      await expect(headBadge(page, copy)).toBeVisible()
      await expectFits(page, words, at('editor'))
      await expectHeadFits(page, copy, at('editor'))
      const position = page
        .getByRole('heading', { level: 2 })
        .locator('xpath=following-sibling::p[1]')
      expect((await rectOf(headBadge(page, copy))).top).toBeGreaterThanOrEqual(
        (await rectOf(position)).bottom - 0.5,
      )

      // while the call is held
      const held = await holdHide(page, problem(500, 'INTERNAL_ERROR'))
      await checkbox(page, copy).click()
      await expect(saving(page, copy)).toBeVisible()
      await expectFits(page, words, at('saving'))
      await expectHeadFits(page, copy, at('saving'))
      held.release()
      await held.stop()

      // with the alert of the refusal
      await page.goto(`${lesson.url}?item=${visible}`)
      const refusal = await holdHide(page, problem(409, 'ITEM_IN_HOMEWORK'))
      refusal.release()
      await checkbox(page, copy).click()
      await expect(page.getByRole('alert')).toHaveText(
        copy.items.hidden.inHomework,
      )
      await expectHeadFits(page, copy, at('alert'))
      await refusal.stop()

      // select mode
      await page.goto(lesson.url)
      await page
        .getByRole('button', { name: copy.homeworkSelect.start, exact: true })
        .click()
      await expect(
        row(page, hidden).getByText(copy.homeworkSelect.hidden),
      ).toBeVisible()
      await expectNoSideScroll(page, at('select'))
      await expectNoOverlap(page, at('select'))
      await expectWrapped(
        row(page, hidden).getByText(copy.homeworkSelect.hidden),
        at('reason'),
      )
    }

    // and where the words do not fit (the badge's text made twice as large), it wraps them
    await page.goto(lesson.url)
    await rowBadge(page, hidden, copy)
      .locator('xpath=..')
      .evaluate((element) => {
        element.style.fontSize = '1.625rem'
      })
    const [badge] = await expectBadgesInFull(page, words, 'large badge')
    expect(badge.wraps).toBe(true)

    // and the head's badge, at the narrower width, keeps one line while its words fit the
    // whole line but not beside the indent under the title: the indent gives way. The letter
    // spacing comes from the widths measured here, so this holds with any fonts.
    await page.goto(`${lesson.url}?item=${hidden}`)
    const sized = await headBadge(page, copy)
      .locator('xpath=..')
      .evaluate((badge) => {
        const line = badge.parentElement!
        const box = badge.getBoundingClientRect()
        const indent = box.left - line.getBoundingClientRect().left
        const characters = badge.textContent!.length
        const spacing = (line.clientWidth - indent / 2 - box.width) / characters
        badge.style.letterSpacing = `${spacing}px`
        badge.style.width = 'max-content'
        badge.style.maxWidth = 'none'
        badge.style.flexShrink = '0'
        const natural = badge.getBoundingClientRect().width
        badge.style.width = badge.style.maxWidth = badge.style.flexShrink = ''
        return { indent, natural, line: line.clientWidth }
      })
    expect(sized.indent).toBeGreaterThan(1)
    expect(sized.natural).toBeGreaterThan(sized.line - sized.indent)
    expect(sized.natural).toBeLessThan(sized.line)
    const [full] = await expectBadgesInFull(page, words, 'full-line head badge')
    expect(full.wraps).toBe(false)

    // and where they do not fit even the whole line, it wraps them too, over no button
    await headBadge(page, copy)
      .locator('xpath=..')
      .evaluate((element) => {
        element.style.fontSize = '2.25rem'
      })
    const [large] = await expectBadgesInFull(page, words, 'large head badge')
    expect(large.wraps).toBe(true)
    await expectNoOverlap(page, 'large head badge')
    await expectBadgeClearOfButtons(page, copy, 'large head badge')
  })
}

test('[web-content-items/R24-S3] The whole flow works by keyboard on a desktop', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium')
  // given the lesson page with a theory item selected
  await page.setViewportSize({ width: 1280, height: 800 })
  const [lesson] = await seed(page, playwright, baseURL, [
    [[{ item: theory('Hello, Anna') }]],
  ])
  const [id] = lesson.ids
  await page.goto(`${lesson.url}?item=${id}`)
  await expect(checkbox(page)).not.toBeChecked()
  const requests = hideRequests(page)
  const tab = tabKey(browserName)

  // when the teacher tabs from "Move"
  await page.getByRole('button', { name: /^Move:/ }).focus()
  await page.keyboard.press(tab)

  // then the checkbox has focus and its ring, and the next Tab goes to "Title"
  await expect(checkbox(page)).toBeFocused()
  await expect(checkbox(page)).toHaveCSS('outline-style', 'solid')
  await expect(checkbox(page)).toHaveCSS('outline-width', '2px')
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('textbox', { name: en.items.editor.titleLabel }),
  ).toBeFocused()
  await page.keyboard.press(`Shift+${tab}`)

  // and each Space sends one call, with focus on the box while it runs and after it
  for (const [method, sentence] of [
    ['PUT', en.items.hidden.done],
    ['DELETE', en.items.hidden.undone],
  ]) {
    const held = await holdHide(page)
    await expect(checkbox(page)).toBeFocused()
    await page.keyboard.press('Space')
    await expect(saving(page)).toBeVisible()
    await expect(checkbox(page)).toBeFocused()
    held.release()
    await held.stop()
    await expect(said(page, sentence)).toHaveCount(1)
    await expect(saving(page)).toHaveCount(0)
    await expect(checkbox(page)).toBeFocused()
    expect(requests.splice(0)).toEqual([`${method} null`])
    if (method !== 'PUT') continue

    // and the row, reached by keyboard, says the item is hidden
    for (let step = 0; step < 20; step++) {
      await page.keyboard.press(`Shift+${tab}`)
      if (await row(page, id).evaluate((el) => el === document.activeElement)) {
        break
      }
    }
    await expect(row(page, id)).toBeFocused()
    await expect(row(page, id)).toHaveAccessibleName(
      new RegExp(`${en.items.hidden.label}$`),
    )
    for (let step = 0; step < 20; step++) {
      await page.keyboard.press(tab)
      if (
        await checkbox(page).evaluate((el) => el === document.activeElement)
      ) {
        break
      }
    }
  }
})

test('[web-content-items/R24-S4] The whole flow works by keyboard on a phone', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  // Mobile WebKit moves no focus with Tab.
  test.skip(testInfo.project.name !== 'phone-chrome')
  // given the editor view at 360 CSS px of a theory item between two others
  await page.setViewportSize({ width: 1280, height: 800 })
  const [lesson] = await seed(page, playwright, baseURL, [
    [
      [
        { item: theory('Before') },
        { item: theory('Hello, Anna') },
        { item: theory('After') },
      ],
    ],
  ])
  const id = lesson.ids[1]
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(lesson.url)
  await row(page, id).click()
  await expect(checkbox(page)).not.toBeChecked()

  // when the teacher tabs through the head
  await page.getByRole('button', { name: /^Delete:/ }).focus()
  for (const name of [/^Move up:|^Up:/, /^Move down:|^Down:/, /^Move:/]) {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name })).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await expect(checkbox(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('textbox', { name: en.items.editor.titleLabel }),
  ).toBeFocused()
  await page.keyboard.press('Shift+Tab')

  // and presses Space on the checkbox
  const held = await holdHide(page)
  await page.keyboard.press('Space')
  await expect(saving(page)).toBeVisible()
  await expect(checkbox(page)).toBeFocused()
  held.release()
  await held.stop()
  await expect(said(page, en.items.hidden.done)).toHaveCount(1)
  await expect(checkbox(page)).toBeFocused()

  // then, back in the outline, the row has the badge and says so
  await page.getByRole('button', { name: /^Back:/ }).focus()
  await page.keyboard.press('Enter')
  await expect(rowBadge(page, id)).toBeVisible()
  await expect(row(page, id)).toHaveAccessibleName(
    new RegExp(`${en.items.hidden.label}$`),
  )
})
