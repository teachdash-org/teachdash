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
import { tabKey } from './accounts'
import { post } from './itemSetup'
import { expectNoSideScroll, seedStudent } from './studentSetup'

const PAIRS = [
  { sourceLanguage: 'en', translationLanguage: 'ru', total: 120, learned: 100 },
  { sourceLanguage: 'ru', translationLanguage: 'en', total: 1, learned: 0 },
]

// Nothing of the text is cut: no hidden overflow, inside the window.
async function expectWhole(text: Locator, where: string) {
  const cut = await text.evaluate((element) => {
    const style = getComputedStyle(element)
    const box = element.getBoundingClientRect()
    return {
      wider: element.scrollWidth - element.clientWidth > 1,
      taller:
        style.overflow !== 'visible' &&
        element.scrollHeight - element.clientHeight > 1,
      outside: box.left < 0 || box.right > window.innerWidth + 0.5,
      empty: box.width === 0 || box.height === 0,
    }
  })
  expect(cut, where).toEqual({
    wider: false,
    taller: false,
    outside: false,
    empty: false,
  })
}

test('[web-vocabulary/R6-S14] The start view fits a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two pairs, and a choice the backend refuses
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })
  await page.route('**/api/student/vocabulary/practice?*', (route) =>
    new URL(route.request().url()).searchParams.get('mode') === 'CHOOSE'
      ? route.fulfill({
          status: 409,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 409, code: 'NOT_ENOUGH_ENTRIES' }),
        })
      : route.fulfill({
          json: {
            mode: 'TYPE',
            sourceLanguage: 'en',
            translationLanguage: 'ru',
            pairs: PAIRS,
            tasks: [],
          },
        }),
  )
  await page.setViewportSize({ width: 360, height: 640 })

  for (const copy of [en, ru]) {
    await page.evaluate(
      (code) => localStorage.setItem('teachdash.lang', code),
      copy === ru ? 'ru' : 'en',
    )
    await page.goto('/student/vocabulary/practice')
    const start = page.getByRole('button', {
      name: copy.vocabulary.practice.start,
    })

    // when "Start" brings the hint
    await start.click()
    const hint = page.getByText(copy.vocabulary.practice.chooseHint)
    await expect(hint).toBeVisible()

    // then nothing scrolls sideways and every text is whole
    await expectNoSideScroll(page, copy.vocabulary.practice.title)
    const texts = [
      page.getByRole('heading', {
        level: 1,
        name: copy.vocabulary.practice.title,
      }),
      page.getByText(copy.vocabulary.practice.mode, { exact: true }),
      page.getByText(copy.vocabulary.practice.choose, { exact: true }),
      page.getByText(copy.vocabulary.practice.type, { exact: true }),
      hint,
      start,
    ]
    for (const [index, text] of texts.entries()) {
      await expectWhole(text, `${copy === ru ? 'ru' : 'en'} text ${index}`)
    }
    const select = page.getByRole('combobox', {
      name: copy.vocabulary.practice.languages,
    })
    await expectWhole(select, 'select')
    // the chosen pair is drawn whole inside the select, on as many lines as it needs
    const chosen = select.locator('xpath=..').locator('[data-select-value]')
    await expect(chosen).toHaveText(
      (await select.locator('option:checked').textContent())!,
    )
    await expectWhole(chosen, 'the chosen pair')
    const outer = (await select.boundingBox())!
    const inner = (await chosen.boundingBox())!
    expect(inner.height).toBeLessThanOrEqual(outer.height + 0.5)
    expect(inner.width).toBeLessThanOrEqual(outer.width + 0.5)
    // the select's own text is not painted under it, the text of the open list is
    const clear = 'rgba(0, 0, 0, 0)'
    await expect(select).toHaveCSS('color', clear)
    await expect(select.locator('option').first()).not.toHaveCSS('color', clear)
    // and while the select is disabled the drawn label is dimmed with it
    await expect(chosen).toHaveCSS('opacity', '1')
    await select.evaluate((element: HTMLSelectElement) => {
      element.disabled = true
    })
    await expect(chosen).not.toHaveCSS('opacity', '1')

    // and "Start" is reachable above the tab bar
    await start.scrollIntoViewIfNeeded()
    await expect(start).toBeInViewport({ ratio: 1 })
    const bar = (await page
      .getByRole('navigation', { name: copy.rail.label })
      .boundingBox())!
    const box = (await start.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y)
  }
})

const EN_RU = {
  sourceLanguage: 'en',
  translationLanguage: 'ru',
  total: 12,
  learned: 0,
}

type Mode = 'CHOOSE' | 'TYPE'
type Task = { entryId: string; prompt: string; options?: string[] }

const OPTIONS = ['яблоко', 'груша', 'слива', 'инжир']
const task = (mode: Mode, number: number): Task => ({
  entryId: String(number),
  prompt: `${mode === 'CHOOSE' ? 'word' : 'перевод'} ${number}`,
  ...(mode === 'CHOOSE' ? { options: OPTIONS } : {}),
})
const tasks = (mode: Mode, count: number) =>
  Array.from({ length: count }, (_, index) => task(mode, index + 1))

// Answers the practice endpoints: a batch of `batch()` and, to every answer, `answer`.
// The bodies of the answers are collected in `sent`.
async function mockPractice(
  page: Page,
  batch: () => Task[],
  answer: (route: Route) => Promise<void> = (route) =>
    route.fulfill({
      json: {
        correct: true,
        expected: 'яблоко',
        streak: 1,
        learned: false,
      },
    }),
) {
  const sent: unknown[] = []
  await page.route('**/api/student/vocabulary/practice?*', (route) =>
    route.fulfill({
      json: {
        mode: 'TYPE',
        sourceLanguage: 'en',
        translationLanguage: 'ru',
        pairs: [EN_RU],
        tasks: batch(),
      },
    }),
  )
  await page.route('**/api/student/vocabulary/*/practice', (route) => {
    sent.push(route.request().postDataJSON())
    return answer(route)
  })
  return sent
}

const serverError = (route: Route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
  })

async function seed(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
) {
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })
}

async function start(page: Page, mode: Mode, copy = en) {
  await page.goto('/student/vocabulary/practice')
  await page
    .getByRole('radio', {
      name:
        mode === 'CHOOSE'
          ? copy.vocabulary.practice.choose
          : copy.vocabulary.practice.type,
    })
    .check()
  await page
    .getByRole('button', { name: copy.vocabulary.practice.start })
    .click()
}

const named = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const input = (page: Page, copy = en) =>
  page.getByRole('textbox', { name: copy.vocabulary.practice.answer })
const next = (page: Page, copy = en) =>
  named(page, copy.vocabulary.practice.next)
const progress = (page: Page, number: number, total: number) =>
  page.getByText(`${number} of ${total}`, { exact: true })

// Repeats of a key that is already down; each `down` of a held key is a repeat.
async function repeat(page: Page, key: string) {
  for (let times = 0; times < 4; times++) await page.keyboard.down(key)
}

test('[web-vocabulary/R7-S1] A choose-the-translation task shows digits to those with keys', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  await seed(page, playwright, baseURL)
  await mockPractice(page, () => tasks('CHOOSE', 2))
  await start(page, 'CHOOSE')

  await expect(page.getByRole('group', { name: 'word 1' })).toBeFocused()
  for (const [index, option] of OPTIONS.entries()) {
    const digit = named(page, option).getByText(String(index + 1), {
      exact: true,
    })
    if (isMobile) await expect(digit).toBeHidden()
    else await expect(digit).toBeVisible()
  }
})

test('[web-vocabulary/R7-S3] Enter held on an option sends one answer', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seed(page, playwright, baseURL)
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  const sent = await mockPractice(
    page,
    () => tasks('CHOOSE', 2),
    async (route) => {
      await held
      await route.fulfill({
        json: { correct: true, expected: 'груша', streak: 1, learned: false },
      })
    },
  )
  await start(page, 'CHOOSE')

  // the width of the button stays while it waits
  const option = named(page, 'груша')
  const idle = (await option.boundingBox())!
  await option.focus()
  await page.keyboard.down('Enter')
  const busy = page.locator('button[aria-busy="true"]')
  await expect(busy).toContainText(en.vocabulary.practice.checking)
  await repeat(page, 'Enter')
  const box = (await busy.boundingBox())!
  expect(box.width).toBeCloseTo(idle.width, 0)
  expect(box.height).toBeCloseTo(idle.height, 0)

  release()
  await expect(next(page)).toBeFocused()
  await repeat(page, 'Enter')
  await page.keyboard.up('Enter')
  await expect(progress(page, 1, 2)).toBeVisible()
  expect(sent).toEqual([{ mode: 'CHOOSE', answer: 'груша' }])
})

test('[web-vocabulary/R7-S5] Enter in the input sends the typed answer', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seed(page, playwright, baseURL)
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  const sent = await mockPractice(
    page,
    () => tasks('TYPE', 2),
    async (route) => {
      await held
      await route.fulfill({
        json: { correct: true, expected: 'яблоко', streak: 1, learned: false },
      })
    },
  )
  await start(page, 'TYPE')
  const background = () =>
    input(page).evaluate((each) => getComputedStyle(each).backgroundColor)
  const editable = await background()

  await input(page).fill('  apple ')
  await input(page).press('Enter')

  // the held answer is read-only and looks as before, the judged one is sunken
  await expect(input(page)).toHaveAttribute('readonly', '')
  expect(await background()).toBe(editable)
  release()
  await expect(next(page)).toBeFocused()
  await expect.poll(background).not.toBe(editable)
  await expect(input(page)).toHaveValue('  apple ')
  expect(sent).toEqual([{ mode: 'TYPE', answer: '  apple ' }])
})

test('[web-vocabulary/R7-S6] A held Enter does not skip the feedback', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seed(page, playwright, baseURL)
  await mockPractice(page, () => tasks('TYPE', 3))
  await start(page, 'TYPE')

  // Enter held from the input until "Next" has the focus, and on
  await input(page).fill('apple')
  await page.keyboard.down('Enter')
  await expect(next(page)).toBeFocused()
  await repeat(page, 'Enter')
  await page.keyboard.up('Enter')
  await expect(progress(page, 1, 3)).toBeVisible()
  await expect(next(page)).toBeFocused()

  // and a held Space presses "Next" once
  await page.keyboard.down('Space')
  await repeat(page, 'Space')
  await page.keyboard.up('Space')
  await expect(progress(page, 2, 3)).toBeVisible()
  await expect(input(page)).toBeFocused()
  await expect(progress(page, 3, 3)).toBeHidden()
})

test('[web-vocabulary/R7-S21] A key held on Next or Start does not answer the next task', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seed(page, playwright, baseURL)
  const sent = await mockPractice(page, () => tasks('TYPE', 2))
  const empty = page.getByText(en.vocabulary.practice.typeWord)

  // from "Start"
  await page.goto('/student/vocabulary/practice')
  await page.getByRole('radio', { name: en.vocabulary.practice.type }).check()
  await named(page, en.vocabulary.practice.start).focus()
  await page.keyboard.down('Enter')
  await expect(input(page)).toBeFocused()
  await repeat(page, 'Enter')
  await page.keyboard.up('Enter')
  await expect(empty).toBeHidden()
  await expect(input(page)).toHaveValue('')
  expect(sent).toHaveLength(0)

  // and from "Next"
  await input(page).fill('apple')
  await input(page).press('Enter')
  await expect(next(page)).toBeFocused()
  await page.keyboard.down('Enter')
  await expect(progress(page, 2, 2)).toBeVisible()
  await expect(input(page)).toBeFocused()
  await repeat(page, 'Enter')
  await page.keyboard.up('Enter')
  await expect(empty).toBeHidden()
  await expect(input(page)).toHaveValue('')
  expect(sent).toHaveLength(1)
})

test('[web-vocabulary/R7-S22] A key held on Try again sends one retry', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seed(page, playwright, baseURL)
  for (const mode of ['CHOOSE', 'TYPE'] as const) {
    for (const key of ['Enter', 'Space']) {
      await page.unrouteAll({ behavior: 'wait' })
      const posts = await mockPractice(page, () => tasks(mode, 1), serverError)
      await start(page, mode)
      if (mode === 'CHOOSE') await named(page, 'груша').click()
      else {
        await input(page).fill('apple')
        await input(page).press('Enter')
      }
      const retry = named(page, en.ui.tryAgain)
      await expect(retry).toBeFocused()

      await page.keyboard.down(key)
      if (key === 'Enter') {
        // the retry fails at once and the button has the focus again
        await expect.poll(() => posts.length).toBe(2)
        await expect(retry).toBeFocused()
      }
      await repeat(page, key)
      await page.keyboard.up(key)
      await expect.poll(() => posts.length).toBe(2)
      await expect(retry).toBeFocused()
      // nothing more follows
      await page.waitForLoadState('networkidle')
      expect(posts, `${mode} ${key}`).toHaveLength(2)
    }
  }
})

test('[web-vocabulary/R7-S10] Tab reaches the options, and Enter and Space press them', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await seed(page, playwright, baseURL)
  const sent = await mockPractice(page, () => tasks('CHOOSE', 2))
  await start(page, 'CHOOSE')
  const tab = tabKey(browserName)

  await expect(page.getByRole('group', { name: 'word 1' })).toBeFocused()
  for (const option of OPTIONS) {
    await page.keyboard.press(tab)
    await expect(named(page, option)).toBeFocused()
  }
  await page.keyboard.press('Enter')
  await expect(next(page)).toBeFocused()
  await next(page).click()
  await expect(page.getByRole('group', { name: 'word 2' })).toBeFocused()
  await page.keyboard.press(tab)
  await page.keyboard.press('Space')
  await expect(next(page)).toBeFocused()
  expect(sent).toEqual([
    { mode: 'CHOOSE', answer: 'инжир' },
    { mode: 'CHOOSE', answer: 'яблоко' },
  ])
})

const LONG_WORD = 'a'.repeat(200)
const SPACED_WORD = 'word '.repeat(40).trim()
const LONG_OPTION = 'я'.repeat(500)
const SPACED_OPTION = 'слово '.repeat(83).trim()

test('[web-vocabulary/R7-S20] A task with long texts fits a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  await seed(page, playwright, baseURL)
  await page.setViewportSize({ width: 360, height: 640 })
  const options = [LONG_OPTION, SPACED_OPTION, 'груша', 'слива']

  for (const copy of [en, ru]) {
    await page.evaluate(
      (code) => localStorage.setItem('teachdash.lang', code),
      copy === ru ? 'ru' : 'en',
    )
    for (const [prompt, mode] of [
      [LONG_WORD, 'CHOOSE'],
      [SPACED_WORD, 'CHOOSE'],
      [LONG_WORD, 'TYPE'],
      [SPACED_WORD, 'TYPE'],
    ] as const) {
      await page.unrouteAll({ behavior: 'wait' })
      await mockPractice(
        page,
        () => [{ entryId: '1', prompt, options }],
        (route) =>
          route.fulfill({
            json: {
              correct: false,
              expected: mode === 'CHOOSE' ? LONG_OPTION : LONG_WORD,
              streak: 0,
              learned: true,
            },
          }),
      )
      await start(page, mode, copy)
      const where = `${copy === ru ? 'ru' : 'en'} ${mode} ${prompt.slice(0, 6)}`
      const main = page.getByRole('main')
      await expectWhole(main.getByText(prompt, { exact: true }).first(), where)

      if (mode === 'CHOOSE') {
        const buttons = page.getByRole('group').getByRole('button')
        await expect(buttons).toHaveCount(4)
        const boxes = await buttons.evaluateAll((all) =>
          all.map((each) => {
            const box = each.getBoundingClientRect()
            return { left: box.left, width: box.width }
          }),
        )
        expect(new Set(boxes.map((box) => box.left)).size, where).toBe(1)
        expect(new Set(boxes.map((box) => box.width)).size, where).toBe(1)
        for (const option of options) {
          await expectWhole(buttons.getByText(option, { exact: true }), where)
        }
        await expectNoSideScroll(page, `${where} question`)
        await buttons.first().click()
        for (const option of options) {
          await expectWhole(
            page.getByRole('listitem').getByText(option, { exact: true }),
            where,
          )
        }
      } else {
        const check = named(page, copy.vocabulary.practice.check)
        expect((await check.boundingBox())!.width, where).toBeCloseTo(
          (await input(page, copy).boundingBox())!.width,
          0,
        )
        await expectNoSideScroll(page, `${where} question`)
        await input(page, copy).fill(LONG_WORD)
        await check.click()
      }

      const forward = next(page, copy)
      await expect(forward).toBeFocused()
      const column = (await main.boundingBox())!
      expect((await forward.boundingBox())!.width, where).toBeGreaterThan(
        column.width - 40,
      )
      const expected = mode === 'CHOOSE' ? LONG_OPTION : LONG_WORD
      await expectWhole(
        page.getByRole('status').getByText(expected, { exact: true }),
        `${where} expected`,
      )
      await expectNoSideScroll(page, `${where} feedback`)
    }
  }
})

test('[web-vocabulary/R8-S7] The summary in Russian on a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a summary of six answers, four of them right, with long words
  await seed(page, playwright, baseURL)
  const words = [LONG_WORD, SPACED_WORD, 'word 3', 'word 4', 'word 5', 'word 6']
  const outcomes = [
    { correct: false, learned: false },
    { correct: false, learned: false },
    { correct: true, learned: true, expected: LONG_OPTION },
    { correct: true, learned: true, expected: SPACED_OPTION },
    { correct: true, learned: false },
    { correct: true, learned: false },
  ]
  let answered = 0
  await mockPractice(
    page,
    () => words.map((prompt, i) => ({ entryId: String(i + 1), prompt })),
    (route) => {
      const i = answered++
      return route.fulfill({
        json: { expected: words[i], streak: 1, ...outcomes[i] },
      })
    },
  )
  await page.setViewportSize({ width: 360, height: 640 })
  await page.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))
  await start(page, 'TYPE', ru)
  for (let i = 0; i < words.length; i++) {
    await input(page, ru).fill('x')
    await input(page, ru).press('Enter')
    await next(page, ru).click()
  }

  // then it reads in Russian
  const heading = page.getByRole('heading', { level: 2, name: 'Верно 4 из 6' })
  await expect(heading).toBeFocused()
  for (const name of ['Выучено сейчас', ru.vocabulary.practice.missed]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
  }
  const again = named(page, 'Тренироваться ещё')
  const back = page
    .getByRole('main')
    .getByRole('link', { name: 'Вернуться в\u00a0словарь' })

  // and every word is whole, the buttons are stacked and nothing scrolls sideways
  const rows = page.getByRole('listitem')
  await expect(rows).toHaveCount(4)
  const texts = rows.locator('span')
  await expect(texts).toHaveCount(8)
  for (const [index, text] of (await texts.all()).entries()) {
    await expectWhole(text, `word ${index}`)
  }
  await expectWhole(again, 'again')
  await expectWhole(back, 'back')
  const first = (await again.boundingBox())!
  const second = (await back.boundingBox())!
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.height)
  await expectNoSideScroll(page, ru.vocabulary.practice.title)
})

test('[web-vocabulary/R9-S4] Practice against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student of their own with one word that was never practised
  const seeded = await seedStudent(page, playwright, baseURL, [], {
    targetLanguage: 'ru',
  })
  await post(page, 'student/vocabulary', {
    courseId: seeded.courseId,
    text: 'Ёлка',
    translation: 'fir tree',
    context: '',
  })
  await page.goto('/student/vocabulary')
  const row = page.getByRole('row').filter({ hasText: 'Ёлка' })
  await expect(row).toContainText('fir tree')
  await expect(row).not.toContainText('of 3')

  // when the word is typed in a session
  await page
    .getByRole('link', { name: en.vocabulary.practice.action, exact: true })
    .click()
  await page.getByRole('radio', { name: en.vocabulary.practice.type }).check()
  await named(page, en.vocabulary.practice.start).click()
  await expect(page.getByText('fir tree', { exact: true })).toBeVisible()
  await input(page).fill('Ёлка')
  await named(page, en.vocabulary.practice.check).click()
  await expect(
    page.getByRole('status').getByText(en.studentLesson.result.correct),
  ).toBeVisible()
  await next(page).click()
  await expect(
    page.getByRole('heading', { level: 2, name: '1 of 1 correct' }),
  ).toBeFocused()
  await page
    .getByRole('link', { name: en.vocabulary.practice.toDictionary })
    .click()

  // then the list is read again with the streak
  await expect(row).toContainText('1 of 3')
})
