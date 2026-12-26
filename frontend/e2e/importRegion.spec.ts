import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'
import { post } from './itemSetup'
import { stableBox } from './layout'

// The region of an imported page in a real browser (web-import). The page is drawn by the test
// and the import requests are mocked; the courses, lessons and parts are real.

const sideScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )

// A plain page with two bars where text would stand.
async function drawnPage(page: Page, width: number, height: number) {
  const data = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const context = canvas.getContext('2d')!
      context.fillStyle = 'white'
      context.fillRect(0, 0, w, h)
      context.fillStyle = 'black'
      context.fillRect(w / 8, h / 8, (w * 3) / 4, h / 32)
      context.fillRect(w / 8, h / 4, w / 2, h / 32)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    [width, height],
  )
  return Buffer.from(data, 'base64')
}

type Rect = { x: number; y: number; width: number; height: number }

// A ready import of one page; returns the rectangles that were asked for.
async function mockImport(
  page: Page,
  size: { width: number; height: number },
  text: string,
) {
  const picture = await drawnPage(page, size.width, size.height)
  await page.route(/\/api\/teacher\/imports\/i1$/, (route) =>
    route.fulfill({
      json: {
        id: 'i1',
        status: 'ready',
        contentType: 'image/png',
        pageCount: 1,
        createdAt: '2026-12-01T10:00:00Z',
        expiresAt: '2027-01-01T10:00:00Z',
        pages: [{ n: 1, ...size }],
      },
    }),
  )
  await page.route(/\/api\/teacher\/imports\/i1\/drafts$/, (route) =>
    route.fulfill({ json: { drafts: [], draftedPages: [] } }),
  )
  await page.route(/\/api\/teacher\/imports\/i1\/pages\/1\/image$/, (route) =>
    route.fulfill({ contentType: 'image/png', body: picture }),
  )
  await page.route(/\/api\/teacher\/imports\/extractors$/, (route) =>
    route.fulfill({ json: { types: ['theory'] } }),
  )
  const asked: Rect[] = []
  await page.route(
    /\/api\/teacher\/imports\/i1\/pages\/1\/extract$/,
    (route) => {
      asked.push(route.request().postDataJSON().rect as Rect)
      return route.fulfill({
        json: { type: 'theory', payload: { text }, answerSource: null },
      })
    },
  )
  return asked
}

// A teacher with one course, so that type and course are chosen by themselves.
async function teacherWithCourse(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  name: string,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, name)
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  return `teacher/courses/${course.id}/lessons`
}

const surfaceOf = (page: Page, copy: typeof en = en) =>
  page.getByRole('application', {
    name: copy.imports.region.surface.replace('{{page}}', '1'),
  })

// Opens the viewer and starts the mode, up to the state where a region can be drawn and sent.
async function startMode(page: Page, copy: typeof en = en) {
  await page.goto('/teacher/imports/i1')
  const main = page.getByRole('main')
  await main
    .getByRole('button', { name: copy.imports.region.start, exact: true })
    .click()
  await expect(
    main.getByRole('button', { name: copy.imports.region.get }),
  ).toBeVisible()
  await expect(surfaceOf(page, copy)).toBeVisible()
  return main
}

test('[web-import/R4-S7] A rectangle drawn with the mouse is what is sent', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'A drag of the mouse')
  // given a ready import of one drawn page in the mode, with type and course chosen
  await page.setViewportSize({ width: 1280, height: 800 })
  await teacherWithCourse(page, playwright, baseURL, 'Anna')
  const size = { width: 600, height: 800 }
  const asked = await mockImport(page, size, 'The cat sits on the mat.')
  const main = await startMode(page)

  // when the teacher drags from 10% across and 20% down to 60% across and 45% down
  const box = await stableBox(surfaceOf(page))
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45, {
    steps: 5,
  })
  await page.mouse.up()
  await expect(surfaceOf(page).locator('[data-handle]')).toHaveCount(8)
  // and presses "Get draft"
  await main.getByRole('button', { name: en.imports.region.get }).click()

  // then the rectangle of the request is that one, in whole pixels of the page
  await expect.poll(() => asked.length).toBe(1)
  const [rect] = asked
  const expected = { x: 0.1, y: 0.2, width: 0.5, height: 0.25 }
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(rect[key] - expected[key]), key).toBeLessThanOrEqual(0.01)
    const side = key === 'x' || key === 'width' ? size.width : size.height
    const pixels = rect[key] * side
    expect(Math.abs(pixels - Math.round(pixels)), key).toBeLessThanOrEqual(1e-6)
  }
})

test('[web-import/R4-S8] Two corners and the scroll lock in a browser', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  // given a ready import of one drawn page at the project's width
  await teacherWithCourse(page, playwright, baseURL, 'Anna')
  await mockImport(
    page,
    { width: 800, height: 600 },
    'The cat sits on the mat.',
  )

  // when the teacher presses "Select exercise" and taps or clicks two points of the image
  const main = await startMode(page)
  const surface = surfaceOf(page)
  const box = await stableBox(surface)
  for (const [across, down] of [
    [0.2, 0.2],
    [0.6, 0.5],
  ]) {
    const position = { x: box.width * across, y: box.height * down }
    if (isMobile) await surface.tap({ position })
    else await surface.click({ position })
  }

  // then the region is shown and announced
  await expect(surface.locator('[data-handle]')).toHaveCount(8)
  const announced = new RegExp(
    en.imports.region.position.replace(/\{\{\w+\}\}/g, '\\d+'),
  )
  await expect(page.getByText(announced)).toHaveCount(1)
  // and one finger draws on the page instead of scrolling it
  await expect(surface).toHaveCSS('touch-action', 'pinch-zoom')

  // and when the teacher presses "Done"
  await main
    .getByRole('button', { name: en.imports.region.done, exact: true })
    .click()

  // then there is no selection surface and no horizontal scroll
  await expect(surface).toHaveCount(0)
  await expect.poll(() => sideScroll(page)).toBeLessThanOrEqual(0)
})

test('[web-import/R6-S11] The draft fits beside and below the page', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an open draft in ru with a long title
  const lessons = await teacherWithCourse(page, playwright, baseURL, 'Анна')
  const lesson = await post(page, lessons, {
    title: 'Приветствия и знакомство',
  })
  await post(page, `${lessons}/${lesson.id}/parts`, { title: 'Разминка' })
  await chooseLanguage(page, 'ru')
  await mockImport(
    page,
    { width: 600, height: 800 },
    Array.from(
      { length: 8 },
      (_, at) =>
        `Строка ${at + 1}. Мы придумали этот текст сами, чтобы проверить, как черновик помещается рядом со страницей.`,
    ).join('\n\n'),
  )
  const title =
    'Очень длинное название упражнения про приветствия, знакомство и рассказ о своей семье'
  // Leaving an open draft for the next width asks the browser's question.
  page.on('dialog', (dialog) => void dialog.accept())

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 900, height: 800 },
    { width: 360, height: 780 },
  ]) {
    const at = `${viewport.width} px`
    await page.setViewportSize(viewport)
    const main = await startMode(page, ru)
    await surfaceOf(page, ru).press('Enter')

    // when it has opened
    await main.getByRole('button', { name: ru.imports.region.get }).click()
    const heading = page.locator('#item-editor-heading')
    await expect(heading).toBeFocused()
    const editor = page.locator('section').filter({ has: heading })
    await expect(
      main.getByRole('combobox', { name: ru.items.moveTo.part }),
    ).not.toHaveValue('')

    const image = page.getByRole('img')
    const save = main.getByRole('button', {
      name: ru.items.editor.save,
      exact: true,
    })
    if (viewport.width >= 1024) {
      // then the editor stands beside the image with its top at the window's top
      const pane = await stableBox(editor)
      const picture = await stableBox(image)
      expect(pane.x, at).toBeGreaterThanOrEqual(picture.x + picture.width - 0.5)
      expect(Math.abs(pane.y), at).toBeLessThanOrEqual(1)
    } else {
      // and below the image on a narrower window
      const pane = await stableBox(editor)
      const picture = await stableBox(image)
      expect(pane.y, at).toBeGreaterThanOrEqual(
        picture.y + picture.height - 0.5,
      )
    }
    // and "Save" is inside the window, above the tab bar where there is one
    await expect(save).toBeInViewport({ ratio: 1 })
    if (viewport.width < 1024) {
      const bar = await stableBox(
        page.getByRole('navigation', { name: ru.rail.label }),
      )
      const button = await stableBox(save)
      expect(button.y + button.height, at).toBeLessThanOrEqual(bar.y + 0.5)
    }

    await main
      .getByRole('textbox', { name: ru.items.editor.titleLabel, exact: true })
      .fill(title)
    // and there is no horizontal scroll
    await expect
      .poll(() => sideScroll(page), { message: at })
      .toBeLessThanOrEqual(0)
  }
})

test('[web-import/R11-S11] The form and the checkbox fit the window', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  // given the UI in ru at the project's width, and a long lesson and part title
  const lessons = await teacherWithCourse(page, playwright, baseURL, 'Анна')
  const lesson = await post(page, lessons, {
    title:
      'Приветствия, знакомство и подробный рассказ о своей семье и о друзьях из разных стран',
  })
  await post(page, `${lessons}/${lesson.id}/parts`, {
    title:
      'Разминка перед разговором о путешествиях, увлечениях и планах на следующие выходные',
  })
  await chooseLanguage(page, 'ru')
  await mockImport(
    page,
    { width: 800, height: 600 },
    'Мы придумали этот текст сами.',
  )
  const main = await startMode(page, ru)
  const surface = surfaceOf(page, ru)
  const box = await stableBox(surface)
  for (const [across, down] of [
    [0.2, 0.2],
    [0.6, 0.5],
  ]) {
    const position = { x: box.width * across, y: box.height * down }
    if (isMobile) await surface.tap({ position })
    else await surface.click({ position })
  }
  await expect(surface.locator('[data-handle]')).toHaveCount(8)
  const press = (button: Locator) => (isMobile ? button.tap() : button.click())
  const part = main.getByRole('combobox', { name: ru.items.moveTo.part })
  const tabBar = page.getByRole('navigation', { name: ru.rail.label })
  const expectWithinWidth = async (target: Locator) => {
    const { x, width } = await stableBox(target)
    expect(x).toBeGreaterThanOrEqual(-0.5)
    expect(x + width).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5)
  }
  const expectAboveTabBar = async (button: Locator) => {
    const bar = await stableBox(tabBar)
    const { y, height } = await stableBox(button)
    expect(y + height).toBeLessThanOrEqual(bar.y + 0.5)
  }

  // when the image form is opened with the region
  await press(
    main.getByRole('button', {
      name: ru.imports.region.image.asImage,
      exact: true,
    }),
  )
  const saveImage = main.getByRole('button', {
    name: ru.imports.region.image.save,
    exact: true,
  })
  await expect(saveImage).toBeVisible()
  await expect(part).not.toHaveValue('')

  // then there is no horizontal scroll and "Save image" is within the window's width
  await expect.poll(() => sideScroll(page)).toBeLessThanOrEqual(0)
  await expectWithinWidth(saveImage)
  // and on a phone, at the end of the page, it stands above the tab bar
  if (isMobile) {
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    )
    await expectAboveTabBar(saveImage)
  }

  // and when a draft is opened
  await press(
    main.getByRole('button', {
      name: ru.imports.region.cancel,
      exact: true,
    }),
  )
  await press(
    main.getByRole('button', { name: ru.imports.region.get, exact: true }),
  )
  const also = page
    .locator('label')
    .filter({ hasText: ru.imports.region.image.also })
  await expect(also).toBeVisible()
  await expect(part).not.toHaveValue('')

  // then there is no horizontal scroll and the checkbox with its label is within the width
  await expect.poll(() => sideScroll(page)).toBeLessThanOrEqual(0)
  await expectWithinWidth(also.getByRole('checkbox'))
  await expectWithinWidth(also)
  // and on a phone "Save" of the draft stands above the tab bar
  const save = main.getByRole('button', {
    name: ru.items.editor.save,
    exact: true,
  })
  await expect(save).toBeInViewport({ ratio: 1 })
  if (isMobile) await expectAboveTabBar(save)
})
