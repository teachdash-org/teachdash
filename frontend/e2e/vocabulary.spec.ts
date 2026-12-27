import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { expectNoSideScroll, seedStudent } from './studentSetup'

const DESKTOP = { width: 1280, height: 800 }

const row = (page: Page, word: string) =>
  page.getByRole('row').filter({ hasText: word })

// The y of the text baseline of an element's own text, read with a zero-size box in the line.
const baseline = (text: Locator) =>
  text.evaluate((element) => {
    const node = [...element.childNodes].find(
      (each) => each.nodeType === Node.TEXT_NODE && each.textContent!.trim(),
    )!
    const line = document.createElement('span')
    const probe = document.createElement('span')
    probe.style.display = 'inline-block'
    node.replaceWith(line)
    line.append(node, probe)
    const y = probe.getBoundingClientRect().bottom
    line.replaceWith(node)
    return y
  })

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

test('[web-vocabulary/R1-S8] Long texts fit a phone screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student whose list holds the longest texts, with and without spaces
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })
  const spaced = (length: number) => 'word '.repeat(length / 5).trim()
  const texts = [
    ['a'.repeat(200), 'б'.repeat(500), 'c'.repeat(1000)],
    // the second sentence has a line break, which must show
    [spaced(200), spaced(500), spaced(1000).replace(' ', '\n')],
  ]
  await page.route('**/api/student/vocabulary?*', (route) =>
    route.fulfill({
      json: {
        items: texts.map(([text, translation, context], index) => ({
          id: String(index + 1),
          kind: 'WORD',
          text,
          translation,
          context,
          sourceLanguage: 'ru',
          translationLanguage: 'en',
          course: { id: 'c1', title: 'x'.repeat(100) },
          lesson: { id: `l${index}`, title: 'y'.repeat(100) },
          addedBy: index === 0 ? 'TEACHER' : 'STUDENT',
        })),
        total: texts.length,
      },
    }),
  )
  await page.setViewportSize({ width: 360, height: 800 })

  for (const copy of [en, ru]) {
    // when
    await page.evaluate(
      (code) => localStorage.setItem('teachdash.lang', code),
      copy === ru ? 'ru' : 'en',
    )
    await page.goto('/student/vocabulary')
    await expect(
      page.getByRole('heading', { level: 1, name: copy.rail.dictionary }),
    ).toBeVisible()
    await expect(page.getByText(copy.vocabulary.fromTeacher)).toBeVisible()

    // then nothing scrolls sideways and every text is whole
    await expectNoSideScroll(page, copy.rail.dictionary)
    for (const [word, translation, context] of texts) {
      for (const text of [word, translation, context]) {
        const element = page.getByText(text, { exact: true })
        await expect(element).toBeVisible()
        await expectWhole(element, text.slice(0, 20))
      }
      await expect(page.getByText(context, { exact: true })).toHaveCSS(
        'white-space',
        /pre-wrap/,
      )
    }
    // and the row actions are whole, on their own line under the texts
    for (const [word, , context] of texts) {
      const sentence = page.getByText(context, { exact: true })
      for (const action of [copy.vocabulary.edit, copy.vocabulary.delete]) {
        const button = page.getByRole('button', {
          name: action.actionFor.replace('{{word}}', word),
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

test('[web-vocabulary/R3-S14] Add, edit and delete against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student (native "en") with a course in "ru" and an empty dictionary
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })
  await page.goto('/student/vocabulary')
  await expect(page.getByText(en.vocabulary.empty)).toBeVisible()

  // when the word is added
  await page.getByRole('button', { name: en.vocabulary.add.action }).click()
  const add = page.getByRole('dialog', { name: en.vocabulary.add.title })
  await add.getByLabel(en.vocabulary.form.word).fill('Ёлка')
  await add.getByLabel(en.vocabulary.form.translation).fill('fir tree')
  await add
    .getByRole('button', { name: en.vocabulary.add.submit, exact: true })
    .click()

  // then it is under "Other words"
  await expect(add).toBeHidden()
  await expect(
    page.getByRole('heading', { level: 2, name: en.vocabulary.group.other }),
  ).toBeVisible()
  await expect(row(page, 'Ёлка')).toContainText('fir tree')
  if (test.info().project.name === 'desktop-chromium') {
    // The column header row is there for assistive technology only.
    await page.setViewportSize(DESKTOP)
    const header = page.getByRole('row').filter({
      has: page.getByRole('columnheader', {
        name: en.vocabulary.columns.word,
      }),
    })
    expect((await header.boundingBox())!.height).toBeLessThanOrEqual(1)
  }

  // and the edited translation stays after a reload
  await page
    .getByRole('button', {
      name: en.vocabulary.edit.actionFor.replace('{{word}}', 'Ёлка'),
    })
    .click()
  const edit = page.getByRole('dialog', { name: en.vocabulary.edit.title })
  await edit.getByLabel(en.vocabulary.form.translation).fill('spruce')
  await edit.getByRole('button', { name: en.vocabulary.edit.submit }).click()
  await expect(edit).toBeHidden()
  await expect(row(page, 'Ёлка')).toContainText('spruce')
  await page.reload()
  await expect(row(page, 'Ёлка')).toContainText('spruce')

  // and the deleted word leaves the empty list
  await page
    .getByRole('button', {
      name: en.vocabulary.delete.actionFor.replace('{{word}}', 'Ёлка'),
    })
    .click()
  await page.getByRole('button', { name: en.vocabulary.delete.confirm }).click()
  await expect(page.getByText(en.vocabulary.empty)).toBeVisible()
  await expect(row(page, 'Ёлка')).toHaveCount(0)
})

test('[web-vocabulary/R9-S2] The markers in Russian on a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given long words with the teacher's badge and each kind of marker
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })
  const rows = [
    { letter: 'а', addedBy: 'TEACHER', practice: { streak: 3, learned: true } },
    {
      letter: 'б',
      addedBy: 'STUDENT',
      practice: { streak: 2, learned: false },
    },
    {
      letter: 'в',
      addedBy: 'TEACHER',
      practice: { streak: 1, learned: false },
    },
  ]
  await page.route('**/api/student/vocabulary?*', (route) =>
    route.fulfill({
      json: {
        items: rows.map(({ letter, addedBy, practice }, index) => ({
          id: String(index + 1),
          kind: 'WORD',
          text: letter.repeat(200),
          translation: 'word',
          context: null,
          sourceLanguage: 'ru',
          translationLanguage: 'en',
          course: null,
          lesson: null,
          addedBy,
          practice,
        })),
        total: rows.length,
      },
    }),
  )
  await page.setViewportSize({ width: 360, height: 800 })
  await page.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))

  // when
  await page.goto('/student/vocabulary')
  await expect(
    page.getByRole('heading', { level: 1, name: ru.rail.dictionary }),
  ).toBeVisible()

  // then each marker is whole and under its word
  const progress = (n: number) =>
    ru.vocabulary.learnedProgress.replace('{{n}}', String(n))
  const expected = [ru.vocabulary.learned, progress(2), progress(1)]
  for (const [index, { letter, addedBy, practice }] of rows.entries()) {
    const word = page.getByText(letter.repeat(200), { exact: true })
    const item = row(page, letter.repeat(200))
    const marker = practice.learned
      ? item.getByText(expected[index], { exact: true })
      : item.getByText(expected[index])
    await expect(marker).toBeVisible()
    await expectWhole(marker, expected[index])
    const above = (await word.boundingBox())!
    const box = (await marker.boundingBox())!
    expect(box.y, expected[index]).toBeGreaterThanOrEqual(
      above.y + above.height - 1,
    )
    if (addedBy === 'TEACHER') {
      await expect(item.getByText(ru.vocabulary.fromTeacher)).toBeVisible()
    }
    if (!practice.learned) {
      // read before the numbers, not seen
      const hidden = item.getByText(ru.vocabulary.learnedPractice, {
        exact: true,
      })
      const size = (await hidden.boundingBox())!
      expect(size.width).toBeLessThanOrEqual(1)
      expect(size.height).toBeLessThanOrEqual(1)
    }
  }
  await expectNoSideScroll(page, ru.rail.dictionary)

  // and on a wide screen both badges stand on the baseline of their short word
  await page.route('**/api/student/vocabulary?*', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: '1',
            kind: 'WORD',
            text: 'кот',
            translation: 'cat',
            context: null,
            sourceLanguage: 'ru',
            translationLanguage: 'en',
            course: null,
            lesson: null,
            addedBy: 'TEACHER',
            practice: { streak: 3, learned: true },
          },
        ],
        total: 1,
      },
    }),
  )
  await page.setViewportSize(DESKTOP)
  await page.reload()
  const word = page.getByText('кот', { exact: true })
  await expect(word).toBeVisible()
  const wordBaseline = await baseline(word)
  for (const label of [ru.vocabulary.fromTeacher, ru.vocabulary.learned]) {
    const badge = row(page, 'кот').getByText(label, { exact: true })
    const offset = (await baseline(badge)) - wordBaseline
    expect(Math.abs(offset), label).toBeLessThanOrEqual(1)
  }
})

test('[web-vocabulary/R10-S10] Fixing the lines and importing again', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a first import that adds 2, skips 1 and rejects 2 lines, each answer held
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })
  const rejected = (line: number) => ({
    line,
    field: 'line',
    code: 'INVALID_FORMAT',
  })
  const answers = [
    { added: [{}, {}], skipped: [{}], rejected: [rejected(2), rejected(4)] },
    { added: [{}], skipped: [], rejected: [rejected(2)] },
    { added: [{}], skipped: [{}], rejected: [] },
  ]
  const sent: { text: string }[] = []
  let release = () => {}
  await page.route('**/api/student/vocabulary/import', async (route) => {
    const answer = answers[sent.length]
    sent.push(route.request().postDataJSON())
    await new Promise<void>((resolve) => {
      release = resolve
    })
    await route.fulfill({ json: answer })
  })
  await page.goto('/student/vocabulary')
  await page
    .getByRole('button', { name: en.vocabulary.import.action, exact: true })
    .click()
  const dialog = page.getByRole('dialog', { name: en.vocabulary.import.title })
  const field = dialog.getByRole('textbox', {
    name: en.vocabulary.import.text,
  })
  const submit = dialog.getByRole('button', {
    name: en.vocabulary.import.action,
    exact: true,
  })
  const banner = dialog.getByText(/words? added/)
  const items = dialog.getByRole('listitem')
  await field.fill('a - b\nbad one\nc - d\nbad two')
  await submit.click()
  await expect.poll(() => sent.length).toBe(1)
  release()
  await expect(banner).toHaveText(
    /2.words added, 1.already in your dictionary, 2.lines not imported\./,
  )
  await expect(items).toHaveCount(2)
  await expect(field).toHaveValue('bad one\nbad two')

  // when the lines are edited, the banner and the list stay
  await field.fill('pear - груша\nbad two')
  await expect(banner).toBeVisible()
  await expect(items).toHaveCount(2)

  // and each submit removes them and sends the field's text
  await submit.click()
  await expect.poll(() => sent.length).toBe(2)
  await expect(banner).toHaveCount(0)
  await expect(items).toHaveCount(0)
  expect(sent[1].text).toBe('pear - груша\nbad two')
  release()
  // then the rejected line is numbered as in the text just sent
  await expect(items).toHaveText([/^Line 2: .*“bad two”$/])
  await expect(field).toHaveValue('bad two')

  // and after one more fix the dialog closes with the sums of all answers
  await field.fill('plum - слива')
  await submit.click()
  await expect.poll(() => sent.length).toBe(3)
  expect(sent[2].text).toBe('plum - слива')
  release()
  await expect(dialog).toBeHidden()
  await expect(
    page.getByText(
      /^4.words added, 2.already in your dictionary\. You can find the new words under “Other words”\.$/,
    ),
  ).toBeVisible()
})

test('[web-vocabulary/R3-S18] An answer that removes the focused row keeps the focus on the page', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a list of one word, and a search whose answer is held
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/student/vocabulary?*', async (route) => {
    const searching = new URL(route.request().url()).searchParams.has('q')
    if (searching) {
      await held
    }
    const items = searching
      ? []
      : [
          {
            id: '1',
            kind: 'WORD',
            text: 'apple',
            translation: 'яблоко',
            context: null,
            sourceLanguage: 'ru',
            translationLanguage: 'en',
            course: null,
            lesson: null,
            addedBy: 'STUDENT',
            practice: null,
          },
        ]
    await route.fulfill({ json: { items, total: items.length } })
  })
  await page.goto('/student/vocabulary')
  await expect(row(page, 'apple')).toBeVisible()

  // when the student searches, then presses "Edit" and "Cancel" before the answer
  const requested = page.waitForRequest((request) =>
    new URL(request.url()).searchParams.has('q'),
  )
  await page
    .getByRole('searchbox', { name: en.vocabulary.search.label })
    .fill('zzz')
  await requested
  const edit = page.getByRole('button', {
    name: en.vocabulary.edit.actionFor.replace('{{word}}', 'apple'),
    exact: true,
  })
  await edit.click()
  const dialog = page.getByRole('dialog', { name: en.vocabulary.edit.title })
  await dialog.getByRole('button', { name: en.vocabulary.cancel }).click()
  await expect(dialog).toBeHidden()
  // the dialog focuses its opener itself, also where a click focuses no button (WebKit)
  await expect(edit).toBeFocused()
  release()

  // then the row is gone and the search field has the focus
  await expect(row(page, 'apple')).toHaveCount(0)
  await expect(
    page.getByRole('searchbox', { name: en.vocabulary.search.label }),
  ).toBeFocused()
})
