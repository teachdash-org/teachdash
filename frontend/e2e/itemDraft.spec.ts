import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { expectTitleFocused } from './itemSetup'
import { settle } from './layout'
import { LESSON, mountItemDraft } from './fixtures/itemDraft/mountItemDraft'

// The item draft (web-content-items R15-R17) on a build of `App` with a stub registry and a
// mocked `/api` (fixtures/itemDraft/): no type of the real registry is a draft type yet (#578).
// A run is wide (1280) on desktop-chromium and 360 CSS px on the two phone projects; a test
// that is for one kind says so in its first line.

let phone = false
test.beforeEach(async ({ page }, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
  if (phone) await page.setViewportSize({ width: 360, height: 800 })
})

const outline = (page: Page, part = 'Vocabulary') =>
  page.getByRole('list', { name: `Items in “${part}”` })
const draftRow = (page: Page, name = 'Stub, Not saved yet') =>
  page.getByRole('button', { name, exact: true })
const backButton = (page: Page) =>
  page.getByRole('button', { name: 'Back: Greetings' })
const editor = (page: Page) =>
  page.getByRole('region', { name: en.items.editor.label })
const titleField = (page: Page) =>
  page.getByRole('textbox', { name: en.items.editor.titleLabel })
const valueField = (page: Page) => page.getByRole('textbox', { name: 'Value' })
const historyLength = (page: Page) => page.evaluate(() => history.length)

async function pickDraft(page: Page) {
  await expect(outline(page).getByRole('button')).toHaveCount(3)
  await page
    .getByRole('main')
    .getByRole('button', { name: en.items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', { name: /Stub draft/ })
    .click()
  await expect(page).toHaveURL(/\?item=new$/)
  await expectTitleFocused(page)
}

async function expectNoSideScroll(page: Page) {
  await settle(page)
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
}

test('[web-content-items/R15-S3] On phones a draft opens the editor view with no request and no side scroll', async ({
  page,
}) => {
  test.skip(!phone, 'a phone run')
  // given the picker open at 360 CSS px
  const fixture = await mountItemDraft(page)
  await fixture.open()
  const before = await historyLength(page)

  // when the teacher activates "Stub draft"
  await pickDraft(page)

  // then no request is sent, one entry is added, and the editor view replaces the outline
  expect(fixture.writes).toEqual([])
  expect(await historyLength(page)).toBe(before + 1)
  await expect(backButton(page)).toBeVisible()
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toHaveCount(0)
  await expect(draftRow(page)).toHaveCount(0)

  // and focus is on the Title field, the muted line and the heading are shown
  await expect(titleField(page)).toBeFocused()
  await expect(editor(page).getByText(en.items.draft.preview)).toBeVisible()
  await expect(editor(page).getByRole('heading', { level: 3 })).toHaveText(
    en.items.editor.preview.heading,
  )
  await expectNoSideScroll(page)
  expect(fixture.consoleErrors).toEqual([])
})

test('[web-content-items/R15-S7] A draft in Russian fits a phone and a wide pane', async ({
  page,
}) => {
  // given `ru`, a part named with a 40-letter word and the draft open, at 360 or 1280
  const word = 'Абвгдежзик'.repeat(4)
  const fixture = await mountItemDraft(page, { lang: 'ru', partTitle: word })
  await fixture.open()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(
    page
      .getByRole('list', { name: `Элементы части «${word}»` })
      .getByRole('button'),
  ).toHaveCount(3)
  await page
    .getByRole('main')
    .getByRole('button', { name: ru.items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: ru.items.picker.label })
    .getByRole('button', { name: /Элемент с черновиком/ })
    .click()
  await expect(page).toHaveURL(/\?item=new$/)

  // then the texts are shown, each wrapping and inside the viewport
  const pane = page.getByRole('region', { name: ru.items.editor.label })
  const head = ru.items.editor.positionDraft.replace('{{part}}', word)
  const texts = [
    pane.getByText(head, { exact: true }),
    pane.getByText(ru.items.draft.notSaved, { exact: true }),
    pane.getByText(ru.items.draft.preview, { exact: true }),
    pane.getByRole('heading', {
      level: 3,
      name: ru.items.editor.preview.heading,
    }),
  ]
  for (const text of texts) {
    await expect(text).toBeVisible()
    await settle(page)
    const clipped = await text.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      return {
        right: box.right,
        viewport: document.documentElement.clientWidth,
        overflowing: el.scrollWidth > el.clientWidth + 1,
        ellipsis: style.textOverflow === 'ellipsis',
      }
    })
    expect(clipped.right).toBeLessThanOrEqual(clipped.viewport)
    expect(clipped.overflowing).toBe(false)
    expect(clipped.ellipsis).toBe(false)
  }
  await expectNoSideScroll(page)

  // and the row, where one is shown, reads the short name, a comma and the note
  if (phone) {
    await expect(
      page.getByRole('button', { name: /Не сохранено|Ещё не сохранено/ }),
    ).toHaveCount(0)
  } else {
    await expect(
      page.getByRole('button', {
        name: `Черновик, ${ru.items.draft.notSaved}`,
        exact: true,
      }),
    ).toBeVisible()
  }
  expect(fixture.consoleErrors).toEqual([])
})

test('[web-content-items/R16-S3] On phones the 201 keeps the history entry of the draft', async ({
  page,
}) => {
  test.skip(!phone, 'a phone run')
  // given the draft of R15-S3 opened by a pick that pushed an entry, and the Save answering 201
  const fixture = await mountItemDraft(page)
  await fixture.open()
  await pickDraft(page)
  const length = await historyLength(page)

  // when the answer arrives
  await editor(page).getByRole('button', { name: en.items.editor.save }).click()

  // then ?item=new was replaced by the new id, the editor view shows the saved item and
  // focus is on its heading
  await expect(page).toHaveURL(/\?item=n4$/)
  expect(await historyLength(page)).toBe(length)
  expect(fixture.writes).toEqual([
    'POST teacher/courses/c1/lessons/l1/parts/p1/items',
  ])
  const heading = editor(page).getByRole('heading', {
    level: 2,
    name: 'Stub draft',
  })
  await expect(heading).toBeFocused()

  // and the back button goes back one entry to the outline (the history length does not
  // grow), where the new row is shown and has focus
  await backButton(page).click()
  await expect(page).not.toHaveURL(/item=/)
  await expect(outline(page).getByRole('button')).toHaveCount(4)
  await expect(outline(page).getByRole('button').last()).toBeFocused()
  expect(await historyLength(page)).toBe(length)
})

test('[web-content-items/R14-S9] The links serve a draft', async ({ page }) => {
  const fixture = await mountItemDraft(page)
  await fixture.open()
  const links = page.getByRole('link', { name: en.items.editor.skip })
  await pickDraft(page)
  await valueField(page).fill('typed')

  if (phone) {
    // in the phone run the page holds no link, on the editor view or on the outline
    await expect(links).toHaveCount(0)
    await backButton(page).click()
    await expect(links).toHaveCount(0)
    return
  }

  // given the draft open at 1280, when the teacher tabs forward from the outline head's "Rename"
  await expect(links).toHaveCount(2)
  await page
    .getByRole('button', { name: 'Rename: Greetings', exact: true })
    .focus()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Preview: Greetings', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: en.imports.entry, exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('button', { name: en.live.start.action, exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')

  // then the first link is the first stop of the part list
  await expect(links.first()).toBeFocused()

  // and a second link follows the draft's row, the last row of "Vocabulary", inside that
  // row's list item after its button
  const row = draftRow(page)
  const item = row.locator('xpath=..')
  expect(await item.locator('> *').count()).toBe(2)
  await expect(item.locator('> *').nth(1)).toHaveAttribute('href', /.*/)
  await expect(outline(page).getByRole('listitem').last()).toContainText('Stub')
  await expect(outline(page).getByRole('listitem')).toHaveCount(4)

  // and Enter on either link focuses the head's heading with the draft, its typed values, the
  // address and the history unchanged, no dialog and no request
  const length = await historyLength(page)
  for (const link of [links.first(), links.nth(1)]) {
    await link.focus()
    await page.keyboard.press('Enter')
    await expect(
      editor(page).getByRole('heading', { level: 2, name: 'Stub draft' }),
    ).toBeFocused()
    await expect(page).toHaveURL(/\?item=new$/)
    await expect(valueField(page)).toHaveValue('typed')
    await expect(draftRow(page)).toHaveCount(1)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await historyLength(page)).toBe(length)
    expect(fixture.writes).toEqual([])
  }
})

test('[web-content-items/R17-S6] Closing or reloading the tab asks when the draft is edited, and a reload loses the draft', async ({
  page,
}) => {
  test.skip(phone, 'the wide run')
  const fixture = await mountItemDraft(page)
  const dialogs: string[] = []
  // a handler is always present: with none, Playwright dismisses a leave prompt
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type())
    void dialog.accept()
  })

  // given an edited draft, when the tab is reloaded and the teacher confirms
  await fixture.open()
  await pickDraft(page)
  await titleField(page).fill('Intro')
  await page.reload()

  // then the browser's own leave prompt was shown and the page shows no dialog of its own
  expect(dialogs).toEqual(['beforeunload'])
  // and the address ?item=new is dropped as an unknown id: the outline, no row selected, no
  // message and no question, and the typed values are lost
  await expect(page).not.toHaveURL(/item=/)
  await expect(outline(page).getByRole('button')).toHaveCount(3)
  await expect(page.locator('[aria-current="true"]')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(draftRow(page)).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)

  // in a second run an untouched draft: nothing is asked
  dialogs.length = 0
  await pickDraft(page)
  await page.reload()
  await expect(page).not.toHaveURL(/item=/)
  expect(dialogs).toEqual([])

  // in a third run a draft whose Save answered 201: nothing is asked
  await pickDraft(page)
  await editor(page).getByRole('button', { name: en.items.editor.save }).click()
  await expect(page).toHaveURL(/\?item=n4$/)
  await expect(
    editor(page).getByText(en.items.editor.note.saved, { exact: true }),
  ).toBeVisible()
  await page.reload()
  expect(dialogs).toEqual([])
})

test('[web-content-items/R17-S7] The phone back button asks when the draft is edited and drops the draft', async ({
  page,
}) => {
  test.skip(!phone, 'a phone run')
  // given the editor view of an edited draft opened by a pick
  const fixture = await mountItemDraft(page)
  await fixture.open()
  const start = await historyLength(page)
  await pickDraft(page)
  await valueField(page).fill('typed')

  // when the teacher presses the back button, activates "Keep editing", presses it again and
  // activates "Discard changes"
  await backButton(page).click()
  const dialog = page.getByRole('dialog', { name: en.items.discard.title })
  await expect(dialog).toBeVisible()
  await expect(editor(page)).toBeVisible()
  await dialog.getByRole('button', { name: en.items.discard.cancel }).click()

  // then "Keep editing" closes it with the draft kept and focus on the back button
  await expect(dialog).toHaveCount(0)
  await expect(valueField(page)).toHaveValue('typed')
  await expect(backButton(page)).toBeFocused()
  await backButton(page).click()
  await dialog.getByRole('button', { name: en.items.discard.confirm }).click()

  // and "Discard changes" shows the outline with no draft row, no ?item, and focus on the
  // "Add item" of the draft's part
  await expect(page).not.toHaveURL(/item=/)
  await expect(outline(page).getByRole('button')).toHaveCount(3)
  await expect(draftRow(page)).toHaveCount(0)
  await expect(
    page.getByRole('main').getByRole('button', { name: en.items.add }).first(),
  ).toBeFocused()
  expect(await historyLength(page)).toBe(start + 1)

  // in a second run, untouched, the back button goes back one entry at once, with no dialog
  await pickDraft(page)
  await backButton(page).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).not.toHaveURL(/item=/)
  await expect(outline(page).getByRole('button')).toHaveCount(3)
  await expect(
    page.getByRole('main').getByRole('button', { name: en.items.add }).first(),
  ).toBeFocused()
  expect(fixture.writes).toEqual([])
})

test('[web-content-items/R17-S8] Browser Back and Forward are not asked', async ({
  page,
}) => {
  const fixture = await mountItemDraft(page)

  if (!phone) {
    // given an edited draft at 1280, after the teacher came from the course page
    await page.goto('/teacher/courses/c1')
    await page.getByRole('link', { name: 'Greetings' }).click()
    await expect(page).toHaveURL(LESSON)
    await pickDraft(page)
    await valueField(page).fill('typed')

    // when the teacher uses the browser's Back
    await page.goBack()

    // then no dialog opens and the browser leaves the lesson page for the course page
    await expect(page).toHaveURL('/teacher/courses/c1')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(fixture.writes).toEqual([])
    return
  }

  // given at 360 CSS px the editor view of an edited draft
  await fixture.open()
  await pickDraft(page)
  await valueField(page).fill('typed')

  // when the teacher uses the system back
  await page.goBack()

  // then no dialog opens, the outline is shown and the draft is gone
  await expect(page).not.toHaveURL(/item=/)
  await expect(outline(page).getByRole('button')).toHaveCount(3)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(draftRow(page)).toHaveCount(0)

  // and Forward gives ?item=new with no draft, which is dropped: the outline is shown and no
  // item shows the typed values
  await page.goForward()
  await expect(page).not.toHaveURL(/item=/)
  await expect(outline(page).getByRole('button')).toHaveCount(3)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Value' })).toHaveCount(0)
  await expect(page.getByText('typed')).toHaveCount(0)
  expect(fixture.writes).toEqual([])
})
