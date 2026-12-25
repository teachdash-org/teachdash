import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { loginInUi } from './accounts'
import { expectNoSideScroll, seedStudent } from './studentSetup'

const PHONE = { width: 360, height: 800 }
const LONG_NAME = `${'N'.repeat(60)} Константинопольская-Заречная`

const fill = (copy: string, values: Record<string, string>) =>
  copy.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key])

// A student (native "en") with a course in "ru" and an empty dictionary; the page is left
// logged in as their teacher.
async function asTeacher(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  studentName?: string,
) {
  const seed = await seedStudent(page, playwright, baseURL, [], {
    targetLanguage: 'ru',
    studentName,
  })
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  return seed
}

async function inLanguage(page: Page, code: string, path: string) {
  await page.evaluate(
    (value) => localStorage.setItem('teachdash.lang', value),
    code,
  )
  await page.goto(path)
}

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

// Every text of the dialog wraps, every button can be reached, nothing scrolls sideways.
async function expectDialogFits(page: Page, dialog: Locator, where: string) {
  await expect(dialog).toBeVisible()
  await expectNoSideScroll(page, where)
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    ),
    `${where}: the dialog scrolls sideways`,
  ).toBeLessThanOrEqual(1)
  const texts = dialog.locator('h2, p, label, button, [role="alert"]')
  for (const text of await texts.all()) {
    if (!(await text.isVisible())) continue
    await text.scrollIntoViewIfNeeded()
    await expectWhole(text, `${where}: ${await text.innerText()}`)
  }
  for (const button of await dialog.getByRole('button').all()) {
    await button.scrollIntoViewIfNeeded()
    await expect(button, where).toBeInViewport({ ratio: 1 })
  }
}

test('[web-vocabulary/R4-S19] The page fits a phone screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student with a long name and a list of the longest texts, with and without spaces
  const seed = await asTeacher(page, playwright, baseURL, LONG_NAME)
  const spaced = (length: number, word = 'word ') =>
    word.repeat(length / 5).trim()
  const rows = [
    {
      texts: ['a'.repeat(200), 'б'.repeat(500), 'c'.repeat(1000)],
      addedBy: 'TEACHER',
      practice: { streak: 3, learned: true },
    },
    {
      texts: [spaced(200), spaced(500), spaced(1000)],
      addedBy: 'STUDENT',
      practice: { streak: 2, learned: false },
    },
    {
      texts: ['d'.repeat(200), spaced(500, 'text '), 'e'.repeat(1000)],
      addedBy: 'STUDENT',
      practice: null,
    },
  ]
  await page.route('**/api/teacher/students/*/vocabulary?*', (route) =>
    route.fulfill({
      json: {
        items: rows.map(({ texts, addedBy, practice }, index) => ({
          id: String(index + 1),
          text: texts[0],
          translation: texts[1],
          context: texts[2],
          sourceLanguage: 'ru',
          translationLanguage: 'en',
          course: { id: 'c1', title: 'x'.repeat(100) },
          lesson: { id: `l${index}`, title: 'y'.repeat(100) },
          addedBy,
          practice,
        })),
        total: rows.length,
      },
    }),
  )
  await page.setViewportSize(PHONE)

  for (const [code, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // when
    await inLanguage(
      page,
      code,
      `/teacher/students/${seed.studentId}/vocabulary`,
    )
    const title = page.getByRole('heading', {
      level: 1,
      name: fill(copy.teacherVocabulary.title, { name: LONG_NAME }),
    })
    await expect(title).toBeVisible()
    await expect(
      page.getByText(copy.teacherVocabulary.addedByYou),
    ).toBeVisible()

    // then the name and every text are whole and nothing scrolls sideways
    await expectNoSideScroll(page, code)
    await expectWhole(title, 'the name')
    await expect(
      page.getByText(copy.teacherVocabulary.addedByStudent),
    ).toHaveCount(2)
    await expect(
      page.getByText(copy.vocabulary.learned, { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText(copy.vocabulary.learnedProgress.replace('{{n}}', '2')),
    ).toBeVisible()
    for (const label of [
      copy.teacherVocabulary.addedByYou,
      copy.vocabulary.learned,
    ]) {
      await expectWhole(page.getByText(label, { exact: true }), label)
    }
    // the longest badge, on both of its rows, and the progress marker
    for (const badge of await page
      .getByText(copy.teacherVocabulary.addedByStudent, { exact: true })
      .all()) {
      await expectWhole(badge, copy.teacherVocabulary.addedByStudent)
    }
    const progress = copy.vocabulary.learnedProgress.replace('{{n}}', '2')
    await expectWhole(page.getByText(progress), progress)
    for (const { texts } of rows) {
      const item = page.getByRole('row').filter({ hasText: texts[0] })
      for (const text of texts) {
        const element = item.getByText(text, { exact: true })
        await expect(element).toBeVisible()
        await expectWhole(element, text.slice(0, 20))
      }
      // and the course and lesson lines around them
      for (const line of ['x'.repeat(100), 'y'.repeat(100)]) {
        await expectWhole(page.getByText(line).first(), line.slice(0, 20))
      }
      // and the row actions are whole, on their own line under the texts
      const sentence = item.getByText(texts[2], { exact: true })
      for (const action of [copy.vocabulary.edit, copy.vocabulary.delete]) {
        const button = page.getByRole('button', {
          name: fill(action.actionFor, { word: texts[0] }),
          exact: true,
        })
        await button.scrollIntoViewIfNeeded()
        await expect(button).toBeInViewport({ ratio: 1 })
        await expectWhole(button, action.action)
        // both read at the same scroll position
        const above = (await sentence.boundingBox())!
        const box = (await button.boundingBox())!
        expect(box.y).toBeGreaterThanOrEqual(above.y + above.height - 1)
      }
    }
  }
})

test('[web-vocabulary/R4-S7] The language line does not move the search field', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  // given the page with the courses read held, the rest of it settled
  const seed = await asTeacher(page, playwright, baseURL)
  let answer = () => {}
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route(
    '**/api/teacher/students/*/vocabulary/courses',
    async (route) => {
      await held
      await route.continue()
    },
  )
  await page.goto(`/teacher/students/${seed.studentId}/vocabulary`)
  await expect(page.getByText(en.teacherVocabulary.emptyUnnamed)).toBeVisible()
  const search = page.getByRole('searchbox', {
    name: en.vocabulary.search.label,
  })
  const line = page.getByText(
    fill(en.teacherVocabulary.language, { language: en.languages.en }),
  )
  await expect(line).toHaveCount(0)
  const before = (await search.boundingBox())!

  // when the read answers
  answer()
  await expect(line).toBeVisible()

  // then the search field stays where it was. Not on the phone projects: there the line
  // may wrap to two lines, and one line is held.
  if (!isMobile) {
    const after = (await search.boundingBox())!
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1)
  }
})

test('[web-vocabulary/R5-S26] The dialogs fit a phone screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student with a long name and a word of 200 characters
  const seed = await asTeacher(page, playwright, baseURL, LONG_NAME)
  const word = 'ё'.repeat(200)
  await page.setViewportSize(PHONE)

  for (const [code, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await inLanguage(
      page,
      code,
      `/teacher/students/${seed.studentId}/vocabulary`,
    )
    const addButton = page.getByRole('button', {
      name: copy.vocabulary.add.action,
      exact: true,
    })
    const add = page.getByRole('dialog', { name: copy.vocabulary.add.title })
    const submit = add.getByRole('button', {
      name: copy.vocabulary.add.submit,
      exact: true,
    })
    const fillAdd = async () => {
      await add.getByLabel(copy.vocabulary.form.word).fill(word)
      await add
        .getByLabel(
          fill(copy.teacherVocabulary.translationLabel, {
            language: copy.languages.en,
          }),
        )
        .fill('fir tree')
    }

    // when the add dialog is shown, then it fits
    await addButton.click()
    await expectDialogFits(page, add, `${code} add`)
    await fillAdd()
    if (code === 'en') {
      await submit.click()
      await expect(add).toBeHidden()
      await expect(
        page.getByRole('row').filter({ hasText: word }),
      ).toBeVisible()
      // the message with the long name fits too
      await expectNoSideScroll(page, `${code} added`)
      await addButton.click()
      await fillAdd()
    }

    // and the duplicate alert
    await submit.click()
    await expect(add.getByRole('alert')).toBeVisible()
    await expectDialogFits(page, add, `${code} duplicate`)
    await add
      .getByRole('button', { name: copy.vocabulary.cancel, exact: true })
      .click()

    // and the edit dialog
    await page
      .getByRole('button', {
        name: fill(copy.vocabulary.edit.actionFor, { word }),
      })
      .click()
    const edit = page.getByRole('dialog', { name: copy.vocabulary.edit.title })
    await expectDialogFits(page, edit, `${code} edit`)
    await edit
      .getByRole('button', { name: copy.vocabulary.cancel, exact: true })
      .click()

    // and the delete dialog
    await page
      .getByRole('button', {
        name: fill(copy.vocabulary.delete.actionFor, { word }),
      })
      .click()
    const remove = page.getByRole('dialog', {
      name: fill(copy.vocabulary.delete.title, { word }),
    })
    await expectDialogFits(page, remove, `${code} delete`)
    await remove
      .getByRole('button', { name: copy.vocabulary.delete.keep })
      .click()
  }
})

test('[web-vocabulary/R5-S27] Add, edit and delete against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a teacher and their student with an empty dictionary
  const seed = await asTeacher(page, playwright, baseURL)
  const empty = page.getByText(
    fill(en.teacherVocabulary.empty, { name: seed.studentName }),
  )
  const row = page.getByRole('row').filter({ hasText: 'Ёлка' })
  await page.goto('/teacher/students')
  await page
    .getByRole('link', {
      name: fill(en.students.dictionary.aria, { name: seed.studentName }),
    })
    .click()
  await expect(empty).toBeVisible()

  // when the word is added
  await page.getByRole('button', { name: en.vocabulary.add.action }).click()
  const add = page.getByRole('dialog', { name: en.vocabulary.add.title })
  await add.getByLabel(en.vocabulary.form.word).fill('Ёлка')
  await add
    .getByLabel(
      fill(en.teacherVocabulary.translationLabel, {
        language: en.languages.en,
      }),
    )
    .fill('fir tree')
  await add
    .getByRole('button', { name: en.vocabulary.add.submit, exact: true })
    .click()

  // then it is listed as added by the teacher
  await expect(add).toBeHidden()
  await expect(row).toContainText('fir tree')
  await expect(row).toContainText(en.teacherVocabulary.addedByYou)

  // and the edited translation stays after a reload
  await page
    .getByRole('button', {
      name: fill(en.vocabulary.edit.actionFor, { word: 'Ёлка' }),
    })
    .click()
  const edit = page.getByRole('dialog', { name: en.vocabulary.edit.title })
  await edit.getByLabel(en.vocabulary.form.translation).fill('spruce')
  await edit.getByRole('button', { name: en.vocabulary.edit.submit }).click()
  await expect(edit).toBeHidden()
  await expect(row).toContainText('spruce')
  await page.reload()
  await expect(row).toContainText('spruce')

  // and the deleted word leaves the empty list
  await page
    .getByRole('button', {
      name: fill(en.vocabulary.delete.actionFor, { word: 'Ёлка' }),
    })
    .click()
  await page.getByRole('button', { name: en.vocabulary.delete.confirm }).click()
  await expect(empty).toBeVisible()
  await expect(row).toHaveCount(0)
})

test('[web-teacher-students/R7-S2] The Dictionary link opens the dictionary', async ({
  page,
  context,
  playwright,
  baseURL,
}) => {
  // given the students page
  const seed = await asTeacher(page, playwright, baseURL, 'Anna Smith')
  await page.goto('/teacher/students')
  const link = page.getByRole('link', {
    name: fill(en.students.dictionary.aria, { name: 'Anna Smith' }),
  })
  const title = page.getByRole('heading', {
    level: 1,
    name: fill(en.teacherVocabulary.title, { name: 'Anna Smith' }),
  })
  await expect(link).toBeVisible()
  await page.evaluate(() => Object.assign(window, { notReloaded: true }))

  // when the teacher activates the link
  await link.focus()
  await page.keyboard.press('Enter')

  // then her dictionary opens without a reload, its heading focused
  const address = `/teacher/students/${seed.studentId}/vocabulary`
  await expect(page).toHaveURL(new RegExp(`${address}$`))
  await expect(title).toBeFocused()
  expect(await page.evaluate(() => 'notReloaded' in window), 'no reload').toBe(
    true,
  )
  // and the link hands the name over in the router state
  expect(
    await page.evaluate(
      () =>
        (window.history.state as { usr: { studentName?: string } }).usr
          .studentName,
    ),
  ).toBe('Anna Smith')

  // and Back returns to the list
  await page.goBack()
  await expect(page).toHaveURL(/\/teacher\/students$/)
  await expect(link).toBeVisible()

  // and in a second run a Ctrl or Meta click opens a new tab and the list stays
  const opened = context.waitForEvent('page')
  await link.click({ modifiers: ['ControlOrMeta'] })
  const tab = await opened
  await expect(tab).toHaveURL(new RegExp(`${address}$`))
  await expect(page).toHaveURL(/\/teacher\/students$/)
  await expect(link).toBeVisible()
  await tab.close()
})
