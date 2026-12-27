import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { loginInUi } from './accounts'
import { post } from './itemSetup'
import { expectNoSideScroll, seedStudent } from './studentSetup'

// web-vocabulary R12: terms on the dictionary pages, with real accounts and the real backend.
// A course with no target language holds terms.

const PHONE = { width: 360, height: 800 }
const COURSE = 'Physics'

const fill = (copy: string, word: string) => copy.replace('{{word}}', word)

// Nothing of the text is cut: no ellipsis or clamp, no hidden overflow, inside the window.
async function expectWhole(text: Locator, where: string) {
  const cut = await text.evaluate((element) => {
    const style = getComputedStyle(element)
    const box = element.getBoundingClientRect()
    return {
      ellipsis: style.textOverflow === 'ellipsis',
      clamped: style.webkitLineClamp !== 'none' && style.webkitLineClamp !== '',
      wider: element.scrollWidth - element.clientWidth > 1,
      taller:
        style.overflow !== 'visible' &&
        element.scrollHeight - element.clientHeight > 1,
      outside: box.left < 0 || box.right > window.innerWidth + 0.5,
      empty: box.width === 0 || box.height === 0,
    }
  })
  expect(cut, where).toEqual({
    ellipsis: false,
    clamped: false,
    wider: false,
    taller: false,
    outside: false,
    empty: false,
  })
}

// The whole definition can be reached in its field, which grows or scrolls down, not sideways.
async function expectFieldReachable(field: Locator, where: string) {
  const at = await field.evaluate((node: HTMLTextAreaElement) => {
    node.scrollTop = node.scrollHeight
    return {
      sideways: node.scrollWidth - node.clientWidth,
      below: node.scrollHeight - node.clientHeight - node.scrollTop,
      scrolls: ['auto', 'scroll'].includes(getComputedStyle(node).overflowY),
      grown: node.scrollHeight <= node.clientHeight + 1,
    }
  })
  expect(at.sideways, `${where}: sideways`).toBeLessThanOrEqual(1)
  expect(at.below, `${where}: the end`).toBeLessThanOrEqual(1)
  expect(at.scrolls || at.grown, `${where}: scrolls or grows`).toBe(true)
}

async function expectTermsFit(
  page: Page,
  path: string,
  terms: string[][],
  where: string,
) {
  for (const [code, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await page.evaluate(
      (value) => localStorage.setItem('teachdash.lang', value),
      code,
    )
    await page.goto(path)
    const run = `${where} ${code}`
    // the button has its term name once the courses are read
    await expect(
      page.getByRole('button', {
        name: copy.vocabulary.add.actionTerm,
        exact: true,
      }),
    ).toBeVisible()
    for (const [term, definition] of terms) {
      for (const text of [term, definition]) {
        const element = page.getByText(text, { exact: true })
        await expect(element).toBeVisible()
        await expectWhole(element, `${run}: ${text.slice(0, 20)}`)
      }
    }
    await expectNoSideScroll(page, run)

    for (const [term, definition] of terms) {
      await page
        .getByRole('button', {
          name: fill(copy.vocabulary.edit.actionFor, term),
          exact: true,
        })
        .click()
      const edit = page.getByRole('dialog', {
        name: copy.vocabulary.edit.titleTerm,
      })
      await expect(
        edit.getByLabel(copy.vocabulary.form.term, { exact: true }),
      ).toHaveValue(term)
      const field = edit.getByLabel(copy.vocabulary.form.definition, {
        exact: true,
      })
      await expect(field).toHaveValue(definition)
      await expectFieldReachable(field, run)
      await expectNoSideScroll(page, `${run} edit`)
      expect(
        await edit.evaluate((node) => node.scrollWidth - node.clientWidth),
        `${run}: the dialog scrolls sideways`,
      ).toBeLessThanOrEqual(1)
      const save = edit.getByRole('button', {
        name: copy.vocabulary.edit.submit,
        exact: true,
      })
      await save.scrollIntoViewIfNeeded()
      await expect(save, run).toBeInViewport({ ratio: 1 })
      await edit
        .getByRole('button', { name: copy.vocabulary.cancel, exact: true })
        .click()
      await expect(edit).toBeHidden()
    }
  }
}

test('[web-vocabulary/R12-S6] Long terms and definitions are never cut on a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given terms of the longest lengths, with and without spaces
  const seed = await seedStudent(page, playwright, baseURL, [], {
    targetLanguage: null,
    courseTitle: COURSE,
  })
  const terms = [
    ['т'.repeat(200), 'д'.repeat(500)],
    [`${'term '.repeat(39)}terms`, `${'word '.repeat(99)}words`],
  ]
  for (const [text, translation] of terms) {
    await post(page, 'student/vocabulary', {
      courseId: seed.courseId,
      text,
      translation,
      context: '',
    })
  }
  await page.setViewportSize(PHONE)

  // then both pages show them whole, in the list and in the edit dialog
  await expectTermsFit(page, '/student/vocabulary', terms, 'student')
  // the login page is read in English
  await page.evaluate(() => localStorage.removeItem('teachdash.lang'))
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  await expectTermsFit(
    page,
    `/teacher/students/${seed.studentId}/vocabulary`,
    terms,
    'teacher',
  )
})

for (const [code, copy, viewport] of [
  ['en', en, { width: 1280, height: 800 }],
  ['ru', ru, PHONE],
] as const) {
  test(`[web-vocabulary/R12-S20] A term against the real backend (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a student with a course with no target language and an empty dictionary
    await seedStudent(page, playwright, baseURL, [], {
      targetLanguage: null,
      courseTitle: COURSE,
    })
    const fits = async (where: string) => {
      if (viewport.width === PHONE.width) await expectNoSideScroll(page, where)
    }
    await page.setViewportSize(viewport)
    await page.evaluate(
      (value) => localStorage.setItem('teachdash.lang', value),
      code,
    )
    await page.goto('/student/vocabulary')
    const empty = page.getByText(copy.vocabulary.emptyTerms)
    await expect(empty).toBeVisible()
    await fits('empty')
    // the table is named by the heading over it
    const row = page
      .getByRole('table', { name: COURSE })
      .getByRole('row')
      .filter({ hasText: 'Momentum' })
    const definition = 'Mass times velocity.'
    const changed = 'The product of mass and velocity.'

    // when the term is added
    await page
      .getByRole('button', {
        name: copy.vocabulary.add.actionTerm,
        exact: true,
      })
      .click()
    const add = page.getByRole('dialog', {
      name: copy.vocabulary.add.titleTerm,
    })
    await add
      .getByLabel(copy.vocabulary.form.term, { exact: true })
      .fill('Momentum')
    await add
      .getByLabel(copy.vocabulary.form.definition, { exact: true })
      .fill(definition)
    await fits('add')
    await add
      .getByRole('button', { name: copy.vocabulary.add.submit, exact: true })
      .click()

    // then it is listed under the course title with its definition
    await expect(add).toBeHidden()
    await expect(
      page.getByRole('heading', { level: 2, name: COURSE }),
    ).toBeVisible()
    await expect(row).toContainText(definition)
    await fits('added')

    // and the new definition is shown, also after a reload
    await page
      .getByRole('button', {
        name: fill(copy.vocabulary.edit.actionFor, 'Momentum'),
        exact: true,
      })
      .click()
    const edit = page.getByRole('dialog', {
      name: copy.vocabulary.edit.titleTerm,
    })
    const field = edit.getByLabel(copy.vocabulary.form.definition, {
      exact: true,
    })
    await expect(field).toHaveValue(definition)
    await field.fill(changed)
    await fits('edit')
    await edit
      .getByRole('button', { name: copy.vocabulary.edit.submit, exact: true })
      .click()
    await expect(edit).toBeHidden()
    await expect(row).toContainText(changed)
    await fits('edited')
    await page.reload()
    await expect(row).toContainText(changed)
    await fits('reloaded')

    // and after the delete the empty text is back
    await page
      .getByRole('button', {
        name: fill(copy.vocabulary.delete.actionFor, 'Momentum'),
        exact: true,
      })
      .click()
    const remove = page.getByRole('dialog', {
      name: fill(copy.vocabulary.delete.title, 'Momentum'),
    })
    await expect(remove).toBeVisible()
    await fits('delete')
    await remove
      .getByRole('button', {
        name: copy.vocabulary.delete.confirmTerm,
        exact: true,
      })
      .click()
    await expect(empty).toBeVisible()
    await expect(row).toHaveCount(0)
    await fits('deleted')
  })
}
