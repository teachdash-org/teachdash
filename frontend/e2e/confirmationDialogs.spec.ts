import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, pageOf } from './accounts'
import { settle, stableBox } from './layout'

// The confirmation dialogs (web-client R50): colour, anchored top and the place of the error.
// The pages are answered by stubs; only the login is real.

const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: null,
}

async function mockPages(page: Page) {
  const answer = (pattern: string, json: unknown) =>
    page.route(pattern, (route) => route.fulfill({ json }))
  await answer('**/api/teacher/courses?*', pageOf([course]))
  await answer('**/api/teacher/courses/c1', course)
  await answer('**/api/teacher/courses/c1/students', [
    {
      id: 's1',
      name: 'Anna Smith',
      email: 'anna@example.com',
      assignedAt: '2026-01-01T00:00:00Z',
    },
  ])
  await answer('**/api/teacher/courses/c1/lessons', [
    { id: 'l1', title: 'Past simple', position: 1 },
  ])
  await answer('**/api/teacher/courses/c1/lessons/l1/parts', [
    { id: 'p1', title: 'Greetings', position: 1 },
  ])
  await answer('**/api/teacher/courses/c1/lessons/l1/parts/p1/items', [
    {
      id: 'i1',
      type: 'theory',
      title: 'Theory 1',
      payload: { text: 'Hello' },
      position: 1,
      version: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ])
  await answer('**/delete-impact', { affectedStudents: 3 })
}

// Every `DELETE` of the lesson answers 500: the first `immediate` ones at once, the others after
// `release()`.
async function mockFailingDelete(page: Page, immediate = 1) {
  let requests = 0
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/teacher/courses/c1/lessons/l1', async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    requests += 1
    if (requests > immediate) await gate
    await route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
    })
  })
  return { release: () => release(), requests: () => requests }
}

const coursePath = '/teacher/courses/c1'
const itemPath = '/teacher/courses/c1/lessons/l1?item=i1'

async function openFrom(page: Page, path: string, button: string) {
  await page.goto(path)
  await page.getByRole('button', { name: button, exact: true }).click()
  return page.getByRole('dialog')
}

async function openLessonDelete(page: Page, copy: typeof en) {
  const dialog = await openFrom(
    page,
    coursePath,
    `${copy.lessons.delete.action}: Past simple`,
  )
  // the count has arrived
  await expect(dialog.getByRole('status')).toContainText('3')
  return dialog
}

async function openDiscard(page: Page) {
  await page.goto(itemPath)
  await page
    .getByRole('textbox', { name: en.items.editor.titleLabel })
    .fill('Typed')
  await page
    .getByRole('button', { name: en.items.editor.discard, exact: true })
    .click()
  return page.getByRole('dialog', { name: en.items.discard.title })
}

const boxOf = async (page: Page, locator: Locator) => {
  await settle(page)
  return stableBox(locator)
}

test.beforeEach(async ({ page, playwright, baseURL }) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockPages(page)
})

test('[web-client/R50-S2] The body and the count line are not muted', async ({
  page,
}) => {
  const runs = [
    {
      path: coursePath,
      button: `${en.courseStudents.unassign.action}: Anna Smith`,
      paragraphs: 1,
      counted: false,
    },
    {
      path: itemPath,
      button: `${en.items.delete.action}: Theory 1`,
      paragraphs: 3,
      counted: true,
    },
    {
      path: '/teacher',
      button: `${en.courses.delete.action}: English B1`,
      paragraphs: 2,
      counted: true,
    },
  ]
  for (const run of runs) {
    const dialog = await openFrom(page, run.path, run.button)
    if (run.counted) {
      await expect(dialog.getByRole('status')).toContainText('3')
    }
    await expect(dialog.locator('p')).toHaveCount(run.paragraphs)
    const colours = await dialog.evaluate((node) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--color-text-muted)'
      node.append(probe)
      const muted = getComputedStyle(probe).color
      probe.remove()
      return {
        muted,
        title: getComputedStyle(node.querySelector('h2')!).color,
        paragraphs: [...node.querySelectorAll('p')].map(
          (paragraph) => getComputedStyle(paragraph).color,
        ),
      }
    })
    expect(colours.title, run.button).not.toBe(colours.muted)
    expect(colours.paragraphs, run.button).toEqual(
      Array(run.paragraphs).fill(colours.title),
    )
  }
})

test("[web-client/R50-S3] A confirmation's top is anchored", async ({
  page,
}) => {
  for (const [width, height] of [
    [1280, 800],
    [640, 360],
  ]) {
    await page.setViewportSize({ width, height })
    for (const open of [() => openLessonDelete(page, en), openDiscard]) {
      const dialog = await open(page)
      const where = `${width}x${height}`
      const box = await boxOf(page, dialog)
      const style = await dialog.evaluate((node) => {
        const probe = document.createElement('div')
        probe.style.height = 'var(--space-group)'
        node.append(probe)
        const spaceGroup = probe.getBoundingClientRect().height
        probe.remove()
        return { spaceGroup, overflow: getComputedStyle(node).overflowY }
      })
      const top = height < 480 ? style.spaceGroup : 0.12 * height
      expect(style.spaceGroup, where).toBeGreaterThan(0)
      expect(Math.abs(box.y - top), `${where}: top ${box.y}`).toBeLessThan(1.01)
      expect(box.x, where).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, where).toBeLessThanOrEqual(width)
      expect(box.y + box.height, where).toBeLessThanOrEqual(height)
      expect(style.overflow, where).toBe('auto')
    }
  }
})

// The student's lessons page with one open lesson, for "Close all" and "Close for all".
async function mockStudentLessons(page: Page) {
  const counts = {
    answerable: 0,
    correct: 0,
    wrong: 0,
    unchecked: 0,
    unanswered: 0,
  }
  const open = { id: 'l1', title: 'Past simple', position: 1, open: true }
  const answer = (pattern: string, json: unknown) =>
    page.route(pattern, (route) => route.fulfill({ json }))
  await answer('**/api/teacher/courses/c1/students/s1/progress', {
    lessons: [{ lessonId: 'l1', title: 'Past simple', position: 1, ...counts }],
    total: counts,
  })
  await answer('**/api/teacher/courses/c1/students/s1/lessons', [
    { ...open, openedAt: '2026-01-02T00:00:00Z' },
  ])
  await answer('**/api/teacher/courses/c1/lessons/l1/students', [
    { id: 's1', name: 'Anna Smith', open: true, openedAt: null },
  ])
}

test('[web-client/R50-S3] "Close all" and "Close for all" are anchored, with the body in the body colour', async ({
  page,
}) => {
  await mockStudentLessons(page)
  const copy = en.lessonAccess
  const opens = [
    async () => {
      await page.getByRole('button', { name: copy.closeAll.action }).click()
    },
    async () => {
      await page
        .getByRole('button', {
          name: copy.allStudents.actionFor.replace('{{title}}', 'Past simple'),
        })
        .click()
      await page
        .getByRole('dialog')
        .getByRole('button', { name: copy.allStudents.close })
        .click()
      await expect(
        page.getByRole('button', { name: copy.allStudents.confirm.keep }),
      ).toBeFocused()
    },
  ]
  for (const [width, height] of [
    [1280, 800],
    [640, 360],
  ]) {
    await page.setViewportSize({ width, height })
    for (const [index, open] of opens.entries()) {
      await page.goto('/teacher/courses/c1/students/s1')
      await open()
      const dialog = page.getByRole('dialog')
      const where = `${index} at ${width}x${height}`
      const box = await boxOf(page, dialog)
      const style = await dialog.evaluate((node) => {
        const probe = document.createElement('div')
        probe.style.height = 'var(--space-group)'
        probe.style.color = 'var(--color-text-muted)'
        node.append(probe)
        const spaceGroup = probe.getBoundingClientRect().height
        const muted = getComputedStyle(probe).color
        probe.remove()
        return {
          spaceGroup,
          muted,
          title: getComputedStyle(node.querySelector('h2')!).color,
          body: [...node.querySelectorAll('p')].map(
            (paragraph) => getComputedStyle(paragraph).color,
          ),
        }
      })
      const top = height < 480 ? style.spaceGroup : 0.12 * height
      expect(Math.abs(box.y - top), `${where}: top ${box.y}`).toBeLessThan(1.01)
      expect(box.y + box.height, where).toBeLessThanOrEqual(height)
      expect(style.title, where).not.toBe(style.muted)
      expect(style.body, where).toEqual([style.title])
    }
  }
})

test('[web-client/R50-S5] The buttons do not move with the error', async ({
  page,
}) => {
  for (const [code, width, height] of [
    ['en', 1280, 800],
    ['ru', 360, 640],
  ] as const) {
    const copy = code === 'en' ? en : ru
    await page.unroute('**/api/teacher/courses/c1/lessons/l1')
    const removal = await mockFailingDelete(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(coursePath)
    await chooseLanguage(page, code)
    await page.setViewportSize({ width, height })
    const dialog = await openLessonDelete(page, copy)
    const keep = dialog.getByRole('button', {
      name: copy.lessons.delete.cancel,
    })
    // The danger button's name changes while it is busy, so it is found by its place.
    const confirm = keep.locator('xpath=following-sibling::button')
    const places = async () => [
      (await boxOf(page, dialog)).y,
      ...Object.values(await boxOf(page, keep)),
      ...Object.values(await boxOf(page, confirm)),
    ]
    const before = await places()
    const expectStill = async (when: string) => {
      const now = await places()
      now.forEach((value, index) =>
        expect(
          Math.abs(value - before[index]),
          `${code} ${width} ${when}: ${now.join()} against ${before.join()}`,
        ).toBeLessThan(1.01),
      )
    }

    await confirm.click()
    const alert = dialog.getByRole('alert')
    await expect(alert).toHaveText(copy.errors.INTERNAL_ERROR)
    await expect(confirm).toBeEnabled()
    await expectStill('with the alert')
    const shown = await boxOf(page, alert)
    for (const button of [keep, confirm]) {
      const box = await boxOf(page, button)
      expect(shown.y).toBeGreaterThanOrEqual(box.y + box.height)
    }

    await confirm.click()
    await expect.poll(removal.requests).toBe(2)
    await expect(alert).toHaveCount(0)
    await expectStill('during the second request')
    removal.release()
    await expect(alert).toBeVisible()
  }
})

test('[web-client/R50-S6] In a short window the error is scrolled into view', async ({
  page,
}) => {
  const removal = await mockFailingDelete(page, 0)
  await page.setViewportSize({ width: 640, height: 360 })
  const dialog = await openLessonDelete(page, en)
  const keep = dialog.getByRole('button', { name: en.lessons.delete.cancel })
  // found by its place: its name changes while it is busy
  const confirm = keep.locator('xpath=following-sibling::button')
  await confirm.click()
  // WebKit takes the focus off a disabled button only at the next frame. An answer before that
  // enables the button again and leaves the focus on it, so the answer waits for the frame.
  await expect(confirm).toBeDisabled()
  await settle(page)
  removal.release()
  const alert = dialog.getByRole('alert')
  await expect(alert).toBeVisible()
  await expect(keep).toBeFocused()
  await settle(page)
  // the dialog with the error does not fit, so it scrolls
  expect(
    await dialog.evaluate((node) => node.scrollHeight - node.clientHeight),
  ).toBeGreaterThan(0)
  const outer = await stableBox(dialog)
  const inner = await stableBox(alert)
  expect(inner.y).toBeGreaterThanOrEqual(outer.y)
  expect(inner.y + inner.height).toBeLessThanOrEqual(
    outer.y + outer.height + 0.5,
  )
  expect(inner.y + inner.height).toBeLessThanOrEqual(360)
})
