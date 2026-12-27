import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'
import { post } from './itemSetup'
import { stableBox } from './layout'

// A page draft of an import in a real browser (web-import). The pages are drawn by the test
// and the import and draft requests are mocked; the course, lesson and part are real.

const PAGES = 3

const sideScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )

async function drawnPage(page: Page, n: number) {
  const data = await page.evaluate((number) => {
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 800
    const context = canvas.getContext('2d')!
    context.fillStyle = 'white'
    context.fillRect(0, 0, 600, 800)
    context.fillStyle = 'black'
    context.fillRect(75, 100, 75 * number, 25)
    context.fillRect(75, 200, 300, 25)
    return canvas.toDataURL('image/png').split(',')[1]
  }, n)
  return Buffer.from(data, 'base64')
}

type DraftedPage = {
  n: number
  status: 'pending' | 'running' | 'done'
  partId: string | null
  items: { saved: number; asImage: number; failed: number }
  imageItemIds: string[]
  failureCode: null
}

const drafted = (
  n: number,
  status: DraftedPage['status'],
  partId: string | null = null,
): DraftedPage => ({
  n,
  status,
  partId,
  items: { saved: partId ? 2 : 0, asImage: partId ? 1 : 0, failed: 0 },
  imageItemIds: partId ? [`image-${n}`] : [],
  failureCode: null,
})

// A ready import of three pages whose draft of pages 1 and 2 stands where the test puts it.
async function mockImport(page: Page, courseId: string, lessonId: string) {
  const pictures: Buffer[] = []
  for (let n = 1; n <= PAGES; n++) pictures.push(await drawnPage(page, n))
  const draft = {
    started: false,
    status: 'running' as 'running' | 'done',
    pages: [drafted(1, 'running'), drafted(2, 'pending')],
    asked: [] as unknown[],
  }
  await page.route(/\/api\/teacher\/imports\/i1$/, (route) =>
    route.fulfill({
      json: {
        id: 'i1',
        status: 'ready',
        contentType: 'application/pdf',
        pageCount: PAGES,
        createdAt: '2026-12-01T10:00:00Z',
        expiresAt: '2027-01-01T10:00:00Z',
        pages: pictures.map((_, at) => ({
          n: at + 1,
          width: 600,
          height: 800,
        })),
      },
    }),
  )
  await page.route(
    /\/api\/teacher\/imports\/i1\/pages\/\d+\/image$/,
    (route) => {
      const n = Number(/pages\/(\d+)\//.exec(route.request().url())![1])
      return route.fulfill({ contentType: 'image/png', body: pictures[n - 1] })
    },
  )
  await page.route(/\/api\/teacher\/imports\/extractors$/, (route) =>
    route.fulfill({ json: { types: ['theory'] } }),
  )
  await page.route(/\/api\/teacher\/imports\/i1\/drafts$/, (route) =>
    route.fulfill({
      json: {
        drafts: draft.started
          ? [
              {
                draftId: 'd1',
                courseId,
                lessonId,
                status: draft.status,
                createdAt: '2026-12-02T10:00:00Z',
              },
            ]
          : [],
        draftedPages: draft.started ? [1, 2] : [],
      },
    }),
  )
  await page.route(/\/api\/teacher\/imports\/i1\/draft$/, (route) => {
    draft.asked.push(route.request().postDataJSON())
    draft.started = true
    return route.fulfill({ status: 202, json: { draftId: 'd1' } })
  })
  await page.route(/\/api\/teacher\/imports\/i1\/drafts\/d1$/, (route) =>
    route.fulfill({ json: { status: draft.status, pages: draft.pages } }),
  )
  return draft
}

// The mark under each thumbnail is whole and on one line.
async function expectMarksOnOneLine(strip: Locator) {
  // A badge is the only direct `span` of a slot.
  const marks = strip.getByRole('listitem').locator(':scope > span')
  await expect(marks).toHaveCount(2)
  const measured = await marks.evaluateAll((nodes) =>
    nodes.map((node) => {
      const range = document.createRange()
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      const tops = new Set<number>()
      for (let part = walker.nextNode(); part; part = walker.nextNode()) {
        range.selectNodeContents(part)
        for (const rect of range.getClientRects()) {
          tops.add(Math.round(rect.top))
        }
      }
      const mark = node.getBoundingClientRect()
      const slot = node.parentElement!.getBoundingClientRect()
      return {
        lines: tops.size,
        cut: node.scrollWidth - node.clientWidth,
        outside: Math.max(slot.left - mark.left, mark.right - slot.right),
      }
    }),
  )
  for (const { lines, cut, outside } of measured) {
    expect(lines).toBe(1)
    expect(cut).toBeLessThanOrEqual(0)
    expect(outside).toBeLessThanOrEqual(0.5)
  }
}

test('[web-import/R9-S10] The flow fits a phone and a wide screen', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const title =
    'Приветствия, знакомство и подробный рассказ о своей семье и о друзьях из разных стран'
  const lesson = await post(page, lessons, { title })
  const part = await post(page, `${lessons}/${lesson.id}/parts`, {
    title: 'Page 1',
  })
  const press = (target: Locator) => (isMobile ? target.tap() : target.click())

  for (const { width, copy, code } of [
    { width: 360, copy: ru, code: 'ru' as const },
    { width: 1280, copy: en, code: 'en' as const },
  ]) {
    const at = `${width} px`
    // given a ready import of 3 drawn pages, in the language and at the width of the run
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/teacher')
    await chooseLanguage(page, code)
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await page.setViewportSize({ width, height: 800 })
    await page.unrouteAll()
    const draft = await mockImport(page, String(course.id), String(lesson.id))
    await page.goto('/teacher/imports/i1')
    const main = page.getByRole('main')
    const strip = main.getByRole('list', {
      name: copy.imports.viewer.thumbnails,
    })
    const fits = () =>
      expect
        .poll(() => sideScroll(page), { message: at })
        .toBeLessThanOrEqual(0)

    // when the teacher selects two pages
    const addPages = main.getByRole('button', {
      name: copy.imports.pages.start,
      exact: true,
    })
    await expect(addPages).toBeEnabled()
    await press(addPages)
    for (const n of [1, 2]) {
      const box = main.getByRole('checkbox', {
        name: copy.imports.pages.check.replace('{{n}}', String(n)),
        exact: true,
      })
      await press(box)
      await expect(box).toBeChecked()
    }
    const choose = main.getByRole('button', {
      name: copy.imports.pages.choose,
      exact: true,
    })
    await expect(choose).toBeVisible()
    // then the select mode causes no horizontal scroll
    await fits()

    // and starts them
    await press(choose)
    const dialog = page.getByRole('dialog', {
      name: copy.imports.pages.dialogTitle,
    })
    await expect(
      dialog.getByRole('combobox', { name: copy.items.moveTo.lesson }),
    ).toHaveValue(String(lesson.id))
    // the notice says that the added pages are hidden from students
    await expect(dialog.getByText(copy.imports.pages.notice)).toBeVisible()
    // and neither does the dialog, which stands inside the window
    await fits()
    const shown = await stableBox(dialog)
    expect(shown.x, at).toBeGreaterThanOrEqual(-0.5)
    expect(shown.x + shown.width, at).toBeLessThanOrEqual(width + 0.5)
    expect(
      await dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
      at,
    ).toBeLessThanOrEqual(0)
    const submit = dialog.getByRole('button', {
      name: copy.imports.pages.submit,
      exact: true,
    })
    await press(submit)

    const heading = page.getByRole('heading', {
      level: 2,
      name: copy.imports.pages.title.replace('{{lesson}}', title),
    })
    await expect(heading).toBeFocused()
    await expect.poll(() => draft.asked.length).toBe(1)
    expect(draft.asked[0]).toMatchObject({ pages: [1, 2] })
    const stop = main.getByRole('button', {
      name: copy.imports.pages.stop,
      exact: true,
    })
    await expect(stop).toBeVisible()
    await fits()
    if (width === 360) {
      // and at 360 each mark under a thumbnail is on one line and not clipped
      await expectMarksOnOneLine(strip)
    }

    // and follows the draft to its end
    draft.status = 'done'
    draft.pages = [
      drafted(1, 'done', String(part.id)),
      drafted(2, 'done', String(part.id)),
    ]
    const convert = main.getByRole('link', {
      name: copy.imports.pages.convertName.replace('{{n}}', '2'),
      exact: true,
    })
    // The draft is read every 3 seconds.
    await expect(convert).toBeVisible({ timeout: 10_000 })
    // and the result says to show the pages after the check
    await expect(main.getByText(copy.imports.pages.checkItems)).toBeVisible()
    await fits()
    if (width === 360) {
      await expectMarksOnOneLine(strip)
    } else {
      // and at 1280 the panel is in the column beside the page
      const panel = await stableBox(
        // `has` is looked for inside the section, so it cannot start from `main`.
        main.locator('section').filter({
          has: page.getByRole('link', {
            name: copy.imports.pages.convertName.replace('{{n}}', '2'),
            exact: true,
          }),
        }),
      )
      const picture = await stableBox(main.getByRole('img'))
      expect(panel.x).toBeGreaterThanOrEqual(picture.x + picture.width - 0.5)
      expect(panel.x + panel.width).toBeLessThanOrEqual(width + 0.5)
    }

    // and when the teacher presses "Convert by region"
    await press(convert)

    // then the region mode opens on that page
    await expect(
      page.getByRole('application', {
        name: copy.imports.region.surface.replace('{{page}}', '2'),
      }),
    ).toBeVisible()
    await fits()
  }
})
