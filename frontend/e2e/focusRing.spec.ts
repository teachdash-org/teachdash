import { expect, test, type Locator } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { createTeacherAndLoginInUi } from './accounts'
import { stableBox } from './layout'

test('[web-client/R30-S1] Each login control and the not-found link has a 2px solid keyboard focus ring at a 2px offset', async ({
  page,
  isMobile,
  browserName,
}) => {
  // given the login page at the project's width
  if (isMobile) {
    await page.setViewportSize({ width: 360, height: 800 })
  }
  await page.goto('/login')
  await expect(
    page.getByRole('heading', { name: en.login.title }),
  ).toBeVisible()
  const loginControls = [
    page.getByRole('combobox', { name: en.uiLanguage.label }),
    page.getByLabel(en.login.email, { exact: true }),
    page.getByLabel(en.login.password, { exact: true }),
    page.getByRole('button', {
      name: en.ui.showPassword.replace('{{label}}', en.login.password),
    }),
    page.getByRole('button', { name: en.login.submit }),
  ]

  // macOS WebKit needs Option+Tab to visit all controls and links.
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  const tab = isMacWebKit ? 'Alt+Tab' : 'Tab'
  async function expectRingAfterTab(control: Locator) {
    await page.keyboard.press(tab)
    await expect(control).toBeFocused()
    await expect(control).toHaveCSS('outline-width', '2px')
    await expect(control).toHaveCSS('outline-style', 'solid')
    await expect(control).toHaveCSS('outline-offset', '2px')
  }

  // when the keyboard reaches each control, then its computed focus ring is visible
  for (const control of loginControls) {
    await expectRingAfterTab(control)
  }

  // then the existing link on the not-found page has the same keyboard focus ring
  await page.goto('/no-such-page')
  const homeLink = page.getByRole('link', { name: en.notFound.home })
  await expect(homeLink).toBeVisible()
  await expectRingAfterTab(homeLink)
})

test('[web-client/R30-S1] The not-found link has the same keyboard focus ring in the signed-in frame', async ({
  page,
  playwright,
  baseURL,
  isMobile,
  browserName,
}) => {
  // given a signed-in teacher on the framed not-found page
  if (isMobile) {
    await page.setViewportSize({ width: 360, height: 800 })
  }
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.goto('/no-such-page')
  const homeLink = page
    .getByRole('main')
    .getByRole('link', { name: en.notFound.home })
  await expect(homeLink).toBeVisible()

  // when the keyboard reaches the link, then its focus ring is the common one
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  const tab = isMacWebKit ? 'Alt+Tab' : 'Tab'
  for (let step = 0; step < 20; step++) {
    await page.keyboard.press(tab)
    if (await homeLink.evaluate((el) => el === document.activeElement)) break
  }
  await expect(homeLink).toBeFocused()
  await expect(homeLink).toHaveCSS('outline-width', '2px')
  await expect(homeLink).toHaveCSS('outline-style', 'solid')
  await expect(homeLink).toHaveCSS('outline-offset', '2px')
})

test('[web-client/R27-S9] The login submit fills the form width on a phone and keeps its natural width on desktop', async ({
  page,
  isMobile,
}) => {
  // given the login page at the project's width
  if (isMobile) {
    await page.setViewportSize({ width: 360, height: 800 })
  }
  await page.goto('/login')
  const submit = page.getByRole('button', { name: en.login.submit })
  const email = page.getByLabel(en.login.email)

  // when the submit and the email input are measured
  const button = await stableBox(submit)
  const input = await stableBox(email)

  // then on a phone the submit is as wide as the input, and on desktop it is narrower
  if (isMobile) {
    expect(Math.abs(button.width - input.width)).toBeLessThanOrEqual(1)
  } else {
    expect(button.width).toBeLessThan(input.width / 2)
  }
})

test('[web-client/R30-S1] The lesson tree buttons, the part word buttons and "Show lessons" have the common keyboard focus ring', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given a signed-in teacher on a lesson page with two parts, the tree in place
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({
      json: [{ id: 'l1', title: 'Greetings', position: 1 }],
    }),
  )
  // Every part holds no items (the page asks for each part's items).
  await page.route(
    '**/api/teacher/courses/c1/lessons/*/parts/*/items',
    (route) => route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({
      json: [
        { id: 'p1', title: 'Vocabulary', position: 1 },
        { id: 'p2', title: 'Dialogues', position: 2 },
      ],
    }),
  )
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/l1')
  await expect(page.getByRole('button', { name: en.parts.add })).toBeVisible()

  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  const tab = isMacWebKit ? 'Alt+Tab' : 'Tab'
  async function expectRingAfterTabbingTo(control: Locator, offset = '2px') {
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press(tab)
      if (await control.evaluate((el) => el === document.activeElement)) break
    }
    await expect(control).toBeFocused()
    await expect(control).toHaveCSS('outline-width', '2px')
    await expect(control).toHaveCSS('outline-style', 'solid')
    await expect(control).toHaveCSS('outline-offset', offset)
  }

  // when the keyboard reaches each control, then its ring is the common one
  const tree = page.getByRole('navigation', { name: en.tree.label })
  const list = page.getByRole('list', { name: en.parts.listLabel })
  await expectRingAfterTabbingTo(
    tree.getByRole('button', { name: en.tree.hide }),
  )
  await expectRingAfterTabbingTo(
    tree.getByRole('button', {
      name: en.tree.toggleFor.replace('{{title}}', 'Greetings'),
    }),
    // the tree's own controls sit in clipped rows: their ring is drawn inside
    '-2px',
  )
  for (const word of [
    `${en.parts.delete.action}: Vocabulary`,
    `${en.parts.rename.action}: Vocabulary`,
    `${en.parts.move.down}: Vocabulary`,
    en.parts.visibility.hideFor.replace('{{title}}', 'Vocabulary'),
  ]) {
    await expectRingAfterTabbingTo(list.getByRole('button', { name: word }))
  }

  // and "Show lessons", which shows below 80rem
  await page.setViewportSize({ width: 1024, height: 800 })
  const show = page.getByRole('button', { name: en.tree.show })
  await expect(show).toBeVisible()
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
  await expectRingAfterTabbingTo(show)

  // and the not-found page's link to the start page
  await page.goto('/no-such-page')
  const homeLink = page
    .getByRole('main')
    .getByRole('link', { name: en.notFound.home })
  await expect(homeLink).toBeVisible()
  await expectRingAfterTabbingTo(homeLink)
})

test('[web-content-items/R1-S12] The item rows, "Add item", the picker entries and the editor head buttons have the common keyboard focus ring, and the rows are 8px apart', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium')
  // given a teacher on a lesson page at 1280 with three items, the second selected
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({ json: [{ id: 'l1', title: 'Greetings', position: 1 }] }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({ json: [{ id: 'p1', title: 'Vocabulary', position: 1 }] }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p1/items',
    (route) =>
      route.fulfill({
        json: ['Hello', 'Goodbye', 'Thanks'].map((text, index) => ({
          id: `i${index + 1}`,
          type: 'theory',
          title: null,
          payload: { text },
          position: index + 1,
          version: 1,
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        })),
      }),
  )
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/l1?item=i2')
  const list = page.getByRole('list', { name: 'Items in “Vocabulary”' })
  await expect(list).toBeVisible()
  const editor = page.getByRole('region', { name: en.items.editor.label })
  await expect(editor.getByRole('heading', { level: 2 })).toBeVisible()

  const tab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Tab'
      : 'Tab'
  async function expectRing(control: Locator, offset = '2px') {
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press(tab)
      if (await control.evaluate((el) => el === document.activeElement)) break
    }
    await expect(control).toBeFocused()
    await expect(control).toHaveCSS('outline-width', '2px')
    await expect(control).toHaveCSS('outline-style', 'solid')
    await expect(control).toHaveCSS('outline-offset', offset)
  }

  // when the keyboard reaches each control, then its ring is the common one
  const rows = list.getByRole('button')
  await page.getByRole('heading', { level: 1 }).evaluate((el) => el.focus())
  for (const index of [0, 1, 2]) await expectRing(rows.nth(index))
  const add = page.getByRole('button', { name: en.items.add })
  await expectRing(add)
  await page.keyboard.press('Enter')
  const entry = page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button')
    .first()
  // a picker entry is clipped by the panel: its ring is drawn inside, at -2px
  await expect(entry).toBeFocused()
  await expect(entry).toHaveCSS('outline-width', '2px')
  await expect(entry).toHaveCSS('outline-style', 'solid')
  await expect(entry).toHaveCSS('outline-offset', '-2px')
  await page.keyboard.press('Escape')
  await expect(add).toBeFocused()
  for (const name of ['Up', 'Down', 'Move', 'Delete']) {
    await expectRing(
      editor.getByRole('button', {
        name: `${name}: ${en.items.types.theory.full}`,
      }),
    )
  }

  // and the rows are 8px apart, so the 4px ring clears the neighbour
  const boxes = await Promise.all(
    [0, 1, 2].map((index) => rows.nth(index).boundingBox()),
  )
  for (const [above, below] of [
    [0, 1],
    [1, 2],
  ]) {
    expect(
      boxes[below]!.y - (boxes[above]!.y + boxes[above]!.height),
    ).toBeCloseTo(8, 0)
  }
})
