import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginInUi,
  tabKey,
} from './accounts'
import { csrf, post } from './itemSetup'
import { settle } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  notHidden,
  seedStudent,
  type Seeded,
} from './studentSetup'

// A Multiple choice item with no right answers (web-item-test R7 and R8) against the real
// backend: the editor, the dialog of turning the checkbox on, the student's "Send" and the
// teacher's unmarked rows. The phone layouts run on the two phone projects (R8-S3).

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

type Fixtures = {
  page: Page
  playwright: PlaywrightWorkerArgs['playwright']
  baseURL: string | undefined
}

const option = (text: string, correct = false) => ({ text, correct })

// ---- The teacher's editor ----

// A teacher with a saved item of the given payload (and a theory item after it) in one part,
// the item's editor open at the given width.
async function openEditor(
  { page, playwright, baseURL }: Fixtures,
  payload: unknown,
  { lang = 'en' as Lang, width = 1280, limit = 0 } = {},
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: lang,
    targetLanguage: lang === 'ru' ? null : 'en',
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const part = await post(page, `${lessons}/${lesson.id}/parts`, {
    title: 'Vocabulary',
  })
  const itemsPath = `${lessons}/${lesson.id}/parts/${part.id}/items`
  const item = await post(page, itemsPath, { type: 'test', payload })
  const other = await post(page, itemsPath, {
    type: 'theory',
    title: 'Notes',
    payload: { text: 'Present simple.' },
  })
  if (limit) {
    const response = await page.request.put(
      `/api/${itemsPath}/${item.id}/attempts`,
      { headers: await csrf(page), data: { maxAttempts: limit } },
    )
    expect(response.status(), 'the limit').toBe(200)
  }
  await page.setViewportSize({ width, height: 800 })
  const address = `/teacher/courses/${course.id}/lessons/${lesson.id}?item=${item.id}`
  await page.goto(address)
  await expect(uncheckedBox(page, lang)).toBeVisible()
  await settle(page)
  const stored = async () => {
    const response = await page.request.get(`/api/${itemsPath}`, {
      headers: { Accept: ACCEPT },
    })
    expect(response.status(), 'the items').toBe(200)
    const items = (await response.json()) as {
      id: string | number
      payload: {
        unchecked?: boolean
        questions: { options: { correct: boolean }[] }[]
      }
      maxAttempts: number | null
    }[]
    return items.find((each) => String(each.id) === String(item.id))!
  }
  return { address, stored, otherId: String(other.id) }
}

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
const uncheckedBox = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('checkbox', {
    name: copy(lang).items.test.unchecked,
    exact: true,
  })
const confirmDialog = (page: Page, lang: Lang = 'en') =>
  page.getByRole('dialog', {
    name: copy(lang).items.test.uncheckedDialog.title,
  })
const dialogButton = (
  page: Page,
  which: 'cancel' | 'confirm',
  lang: Lang = 'en',
) =>
  confirmDialog(page, lang).getByRole('button', {
    name: copy(lang).items.test.uncheckedDialog[which],
    exact: true,
  })
const limitField = (page: Page) =>
  pane(page).getByRole('combobox', {
    name: en.items.answering.attempts,
    exact: true,
  })
const note = (page: Page) =>
  pane(page).getByText(en.items.editor.note.saved, { exact: true })
const fill = (template: string, values: Record<string, number>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, String(value)),
    template,
  )

test('[web-item-test/R7-S11] Saving an unchecked item with a typed limit leaves nothing unsaved', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run')
  // given a test item with a marked option and the stored limit 2, "3" chosen and not saved
  const item = await openEditor(
    { page, playwright, baseURL },
    {
      questions: [
        {
          text: 'What do you like to do on a free day?',
          multiple: false,
          options: [option('read', true), option('cook'), option('walk')],
        },
      ],
    },
    { limit: 2 },
  )
  await limitField(page).selectOption('3')

  // when the teacher turns the checkbox on, confirms, presses "Save" and reloads
  await uncheckedBox(page).click()
  await dialogButton(page, 'confirm').click()
  await expect(uncheckedBox(page)).toBeChecked()
  const patched = page.waitForResponse(
    (response) => response.request().method() === 'PATCH',
  )
  await pane(page)
    .getByRole('button', { name: en.items.editor.save, exact: true })
    .click()
  expect((await patched).status()).toBe(200)

  // then the item is saved unchecked, with no correct option and no limit
  await expect(note(page).first()).toBeVisible()
  const saved = await item.stored()
  expect(saved.payload.unchecked).toBe(true)
  expect(
    saved.payload.questions.flatMap((q) => q.options.map((o) => o.correct)),
  ).toEqual([false, false, false])
  expect(saved.maxAttempts).toBeNull()

  // and choosing another item asks nothing
  await page.getByRole('button', { name: /Notes/ }).click()
  await expect(page).toHaveURL(new RegExp(`\\?item=${item.otherId}$`))
  await expect(
    page.getByRole('dialog', { name: en.items.discard.title }),
  ).toHaveCount(0)

  // and after a reload the checkbox is checked and there is no attempts select
  await page.goto(item.address)
  await expect(uncheckedBox(page)).toBeChecked()
  await expect(limitField(page)).toHaveCount(0)
})

test('[web-item-test/R8-S2] The editor and dialog work by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given a saved item with a marked option (three options, so "Remove option" is enabled)
  await openEditor(
    { page, playwright, baseURL },
    {
      questions: [
        {
          text: 'What do you like to do on a free day?',
          multiple: false,
          options: [option('read', true), option('cook'), option('walk')],
        },
      ],
    },
  )
  const box = uncheckedBox(page)
  const title = pane(page).getByRole('textbox', {
    name: en.items.editor.titleLabel,
    exact: true,
  })
  const tab = () => page.keyboard.press(tabKey(browserName))

  // when the teacher tabs from Title
  await title.focus()
  await tab()

  // then the checkbox is the next stop
  await expect(box).toBeFocused()

  // and Space opens the dialog with focus on "Cancel", Escape closes it
  await page.keyboard.press('Space')
  await expect(dialogButton(page, 'cancel')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(confirmDialog(page)).toHaveCount(0)
  await expect(box).toBeFocused()
  await expect(box).not.toBeChecked()

  // and Space again, Tab to "Turn on" and Enter turn it on
  await page.keyboard.press('Space')
  await expect(dialogButton(page, 'cancel')).toBeFocused()
  await tab()
  await expect(dialogButton(page, 'confirm')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(box).toBeFocused()
  await expect(box).toBeChecked()

  // and the question's stops are its text, "Several options can be chosen", then each
  // option's input and "Remove option"
  const questionText = pane(page).getByRole('textbox', {
    name: fill(en.items.test.questionName, { number: 1 }),
    exact: true,
  })
  await questionText.focus()
  const removes = pane(page).getByRole('button', {
    name: new RegExp(`^${en.items.test.removeOption}`),
  })
  const stops: Locator[] = [
    pane(page).getByRole('checkbox', {
      name: en.items.test.multipleUnchecked,
      exact: true,
    }),
  ]
  for (const number of [1, 2, 3]) {
    stops.push(
      pane(page).getByRole('textbox', {
        name: fill(en.items.test.optionName, { question: 1, number }),
        exact: true,
      }),
      removes.nth(number - 1),
    )
  }
  for (const stop of stops) {
    await tab()
    await expect(stop).toBeFocused()
  }
})

const LONG_WORD = 'я'.repeat(100)

test('[web-item-test/R8-S3] The editor and dialog fit a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(!phone, 'a phone run')
  // given an item with a marked option and long texts, at 360 in Russian
  const long = 'Как вы проводите свободный день и что вам нравится делать '
  await openEditor(
    { page, playwright, baseURL },
    {
      questions: [
        {
          text: long.repeat(3),
          multiple: false,
          options: [
            option(LONG_WORD, true),
            option('готовлю'),
            option('гуляю'),
          ],
        },
      ],
    },
    { lang: 'ru', width: 360 },
  )
  const box = uncheckedBox(page, 'ru')

  // when the dialog is opened
  await box.focus()
  await page.keyboard.press('Space')
  const dialog = confirmDialog(page, 'ru')
  await expect(dialog).toBeVisible()
  await settle(page)

  // then its texts wrap and its buttons are inside the window
  expect(
    await dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBeLessThanOrEqual(0)
  for (const which of ['cancel', 'confirm'] as const) {
    const button = dialogButton(page, which, 'ru')
    await expect(button).toBeInViewport({ ratio: 1 })
    expect(await notHidden(button)).toBe(true)
  }
  await expectNoSideScroll(page, 'dialog')

  // when it is confirmed
  await dialogButton(page, 'confirm', 'ru').click()
  await expect(box).toBeChecked()
  await expect(box).toBeFocused()
  await settle(page)

  // then the description wraps and the option rows stay one line each
  const description = pane(page, 'ru').getByText(
    ru.items.test.uncheckedDescription,
  )
  const lines = await description.evaluate((node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    return range.getClientRects().length
  })
  expect(lines).toBeGreaterThan(1)
  expect(
    await description.evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBeLessThanOrEqual(0)
  const removes = pane(page, 'ru').getByRole('button', {
    name: new RegExp(`^${ru.items.test.removeOption}`),
  })
  await expect(removes).toHaveCount(3)
  for (const number of [1, 2, 3]) {
    const input = (await pane(page, 'ru')
      .getByRole('textbox', {
        name: fill(ru.items.test.optionName, { question: 1, number }),
        exact: true,
      })
      .boundingBox())!
    const remove = (await removes.nth(number - 1).boundingBox())!
    expect(
      Math.abs(input.y + input.height / 2 - (remove.y + remove.height / 2)),
      `row ${number}`,
    ).toBeLessThanOrEqual(2)
  }
  await expectNoSideScroll(page, 'editor')

  // and the focused checkbox is hidden by neither the sticky footer nor the tab bar
  await expect(box).toBeInViewport({ ratio: 1 })
  expect(await notHidden(box)).toBe(true)
  const boxRect = (await box.boundingBox())!
  for (const cover of [
    pane(page, 'ru').locator('footer'),
    page.getByRole('navigation', { name: ru.rail.label }),
  ]) {
    const rect = (await cover.boundingBox())!
    expect(
      Math.min(boxRect.y + boxRect.height, rect.y + rect.height) -
        Math.max(boxRect.y, rect.y),
    ).toBeLessThanOrEqual(0)
  }
})

// ---- The student and the teacher's rows ----

const words = {
  en: {
    q1: 'Which word is a verb?',
    options1: ['read', 'cook', 'walk'],
    q2: 'What do you do at the weekend?',
    options2: ['sleep late', 'visit friends', 'go for a walk'],
    q3: 'When do you get up?',
    options3: ['early', 'late'],
  },
  ru: {
    q1: 'Как вы проводите свободный день?',
    options1: ['читаю', 'готовлю', 'гуляю'],
    q2: 'Что вы делаете в выходные?',
    options2: ['долго сплю', 'вижу друзей', 'гуляю в парке'],
    q3: 'Когда вы встаёте?',
    options3: ['рано', 'поздно'],
  },
}

// A radio question and a several-options question; `three` adds a third one.
function payloadOf(lang: Lang, three = false) {
  const w = words[lang]
  const options = (texts: string[]) => texts.map((text) => option(text))
  return {
    unchecked: true,
    questions: [
      { text: w.q1, multiple: false, options: options(w.options1) },
      { text: w.q2, multiple: true, options: options(w.options2) },
      ...(three
        ? [{ text: w.q3, multiple: false, options: options(w.options3) }]
        : []),
    ],
  }
}

async function seed(
  { page, playwright, baseURL }: Fixtures,
  payload: unknown,
  targetLanguage: string,
  width: number,
) {
  await page.setViewportSize({ width, height: 800 })
  return seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Vocabulary', items: [{ type: 'test', payload }] }],
      },
    ],
    { targetLanguage },
  )
}

const form = (page: Page) => page.locator('form').first()
const sendButton = (page: Page, lang: Lang) =>
  form(page).getByRole('button', {
    name: copy(lang).studentLesson.send,
    exact: true,
  })
// The visible item line: the announcement is a live region of its own.
const waitingLine = (page: Page, lang: Lang) =>
  form(page)
    .locator('p > span')
    .filter({
      hasText: new RegExp(`^${copy(lang).studentLesson.result.unchecked}$`),
    })

async function openStudentLesson(page: Page, seeded: Seeded, lang: Lang) {
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  await page.goto(lessonUrl(seeded))
  await expect(sendButton(page, lang)).toBeVisible()
  await settle(page)
}

async function openResults(page: Page, seeded: Seeded, lang: Lang) {
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  await page.goto(
    `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
  )
  const list = page.getByRole('list', {
    name: copy(lang).items.test.result.perQuestionAnswers,
  })
  await expect(list).toBeVisible()
  await settle(page)
  return list
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-test/R7-S13] After sending, the student waits for the teacher (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a student's lesson with an unchecked item of a radio and a several-options
    // question
    const seeded = await seed(
      { page, playwright, baseURL },
      payloadOf(lang),
      lang,
      phone ? 360 : 1280,
    )
    await openStudentLesson(page, seeded, lang)
    const w = words[lang]
    const t = copy(lang)
    const unit = (number: number) => form(page).locator('fieldset').nth(number)
    const pick = (number: number, text: string) =>
      unit(number).getByLabel(text, { exact: true })
    const announced = page
      .locator('[role="status"], [aria-live]')
      .filter({ hasText: t.studentLesson.result.unchecked })
    const expectWaiting = async (picks: Locator[]) => {
      await expect(waitingLine(page, lang)).toBeVisible()
      for (const picked of picks) await expect(picked).toBeChecked()
      await expect(form(page).locator('fieldset svg')).toHaveCount(0)
      await expect(form(page).locator('ol')).toHaveCount(0)
      await expect(form(page)).not.toContainText(
        t.items.test.result.rightAnswerNone.split(':')[0],
      )
      await expect(sendButton(page, lang)).toBeVisible()
    }

    // when the student picks and sends
    await pick(0, w.options1[0]).check()
    await pick(1, w.options2[0]).check()
    await pick(1, w.options2[1]).check()
    await sendButton(page, lang).click()

    // then the line waits for the teacher, announced once, and nothing is marked
    const first = [
      pick(0, w.options1[0]),
      pick(1, w.options2[0]),
      pick(1, w.options2[1]),
    ]
    await expectWaiting(first)
    await expect(announced).toHaveCount(1)

    // and after a reload the stored picks stay, with "Answer again" offered
    await page.reload()
    await expectWaiting(first)
    await expect(
      form(page).getByRole('button', {
        name: new RegExp(`^${t.studentLesson.restart.item.action}`),
      }),
    ).toBeVisible()

    // and a changed pick can be sent again
    await pick(1, w.options2[2]).check()
    const sent = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        response.url().endsWith('/answer'),
    )
    await sendButton(page, lang).click()
    expect((await sent).status()).toBe(200)
    await expectWaiting([...first, pick(1, w.options2[2])])
    await expect(announced).toHaveCount(1)
  })

  test(`[web-item-test/R7-S14] The results page shows the chosen options per question with no mark (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(phone, 'a desktop run; R8-S4 covers 360')
    // given a stored answer [[0], [0, 2], []] to an unchecked item of three questions
    const seeded = await seed(
      { page, playwright, baseURL },
      payloadOf('en', true),
      'en',
      1280,
    )
    await page.request.put(
      `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/items/${seeded.lessons[0].itemIds[0]}/answer`,
      {
        headers: await csrfHeaders(page.request),
        data: { answer: [[0], [0, 2], []] },
      },
    )

    // when the teacher opens the results page
    const list = await openResults(page, seeded, lang)

    // then three rows: the question, "Your answer" or "No answer", with no mark
    const t = copy(lang)
    const w = words.en
    const rows = list.getByRole('listitem')
    await expect(rows).toHaveCount(3)
    const sentence = (answer: string) =>
      t.items.test.result.yourAnswer.replace('{{answer}}', answer)
    const expected = [
      [w.q1, sentence(w.options1[0])],
      [w.q2, sentence(`${w.options2[0]} and ${w.options2[2]}`)],
      [w.q3, t.items.test.result.noAnswer],
    ]
    for (const [at, [question, answer]] of expected.entries()) {
      await expect(rows.nth(at).locator('p')).toHaveText([question, answer])
      await expect(rows.nth(at)).toHaveText(`${question}${answer}`)
    }
    await expect(list.locator('svg')).toHaveCount(0)
    await expect(rows.first().locator('p').first()).toHaveCSS(
      'font-weight',
      '600',
    )
  })

  test(`[web-item-test/R8-S4] The student view and the teacher's rows fit a phone (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an answered unchecked item with long option texts, at 360
    const payload = payloadOf(lang)
    const long = 'x'.repeat(100)
    payload.questions[0].options[0].text = long
    payload.questions[1].options[0].text = 'very long words '.repeat(6).trim()
    const seeded = await seed({ page, playwright, baseURL }, payload, lang, 360)
    const response = await page.request.put(
      `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/items/${seeded.lessons[0].itemIds[0]}/answer`,
      {
        headers: await csrfHeaders(page.request),
        data: { answer: [[0], [0, 1]] },
      },
    )
    expect(response.status(), 'sending an answer').toBe(200)

    // when the student's page is shown
    await openStudentLesson(page, seeded, lang)
    await expect(waitingLine(page, lang)).toBeVisible()

    // then "Send" is full width, the options wrap and the page does not scroll sideways
    const formBox = (await form(page).boundingBox())!
    const sendBox = (await sendButton(page, lang).boundingBox())!
    expect(Math.abs(sendBox.width - formBox.width)).toBeLessThanOrEqual(1)
    // no text is cut off: no element overflows its box and none is clamped
    const clipped = (scope: Locator) =>
      scope.evaluate(
        (node) =>
          [...node.querySelectorAll('label, legend, p')].filter(
            (each) =>
              each.scrollWidth > each.clientWidth + 1 ||
              getComputedStyle(each).webkitLineClamp !== 'none',
          ).length,
      )
    expect(await clipped(form(page))).toBe(0)
    await expect(form(page).getByLabel(long, { exact: true })).toBeVisible()
    await expectNoSideScroll(page, `student ${lang}`)

    // and the teacher's rows wrap too
    const list = await openResults(page, seeded, lang)
    await expect(list.getByRole('listitem')).toHaveCount(2)
    await expect(list).toContainText(long)
    expect(await clipped(list)).toBe(0)
    const listBox = (await list.boundingBox())!
    for (const row of await list.getByRole('listitem').all()) {
      const rowBox = (await row.boundingBox())!
      expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(
        listBox.x + listBox.width + 0.5,
      )
    }
    await expectNoSideScroll(page, `results ${lang}`)
  })
}
