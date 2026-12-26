import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import hintStyles from '../../ui/ChoiceGroup.module.css'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
} from '../registry'
import { TestEditor, type TestPayload } from './Editor'

// "No right answers" in the test Editor (web-item-test R7 and R8-S1): the lesson page over the
// application's registry, the test Editor wrapped in a spy, with the backend answered by
// `fetch` stubs.

const fetchMock = vi.fn()
const emitted: TestPayload[] = []

function SpiedEditor(props: EditorProps<TestPayload>) {
  return (
    <TestEditor
      {...props}
      onChange={(payload) => {
        emitted.push(payload)
        props.onChange(payload)
      }}
    />
  )
}

const registry: AnyItemTypeEntry[] = ITEM_TYPES.map((type) =>
  type.code === 'test' ? { ...type, Editor: SpiedEditor } : type,
)

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
  emitted.length = 0
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
const patch = `PATCH ${itemsPath}/t1`

type Question = {
  text: string
  multiple: boolean
  options: { text: string; correct: boolean }[]
}

// `*` in front of a text marks the option as correct.
function q(text: string, options: string[], multiple = false): Question {
  return {
    text,
    multiple,
    options: options.map((option) => ({
      text: option.replace(/^\*/, ''),
      correct: option.startsWith('*'),
    })),
  }
}

const freeDay = () =>
  q('What do you like to do on a free day?', ['read', 'cook', 'walk'])
const marked = () => q('Pick a colour', ['*red', 'dog'])
const several = () => q('Pick two colours', ['*red', 'dog', '*blue'], true)

function itemOf(
  payload: unknown,
  settings: { maxAttempts?: number | null; version?: number } = {},
) {
  return {
    id: 't1',
    type: 'test',
    title: null,
    payload,
    position: 1,
    version: settings.version ?? 1,
    maxAttempts: settings.maxAttempts ?? null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

const bodies: { payload: { unchecked?: unknown; questions: Question[] } }[] = []

function backend(items: unknown[], language = 'en') {
  const all: Record<string, (init?: RequestInit) => Response> = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: language,
        targetLanguage: null,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    [`GET ${itemsPath}`]: () => json(items),
    [patch]: (init) =>
      json(
        itemOf(JSON.parse(String(init?.body)).payload as unknown, {
          version: 2,
        }),
      ),
  }
  bodies.length = 0
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (init?.method === 'PATCH') bodies.push(JSON.parse(String(init.body)))
    const handler = all[key]
    return Promise.resolve(
      handler ? handler(init) : json({ status: 404, code: 'NOT_FOUND' }, 404),
    )
  })
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const bundle = () => (i18next.language === 'ru' ? ru : en)
const copy = () => bundle().items.test
const group = () => within(pane()).getByRole('group', { name: copy().label })
const blocks = () =>
  Array.from(group().querySelectorAll(':scope > div > ol > li'))
const inner = (number: number) =>
  blocks()[number - 1].querySelector('[role="group"]') as HTMLElement
const marks = (number: number) =>
  Array.from(
    inner(number).querySelectorAll('li > label input'),
  ) as HTMLInputElement[]
const unchecked = () =>
  within(pane()).getByRole('checkbox', {
    name: copy().unchecked,
  }) as HTMLInputElement
const multiple = (number: number, name = copy().multiple) =>
  within(inner(number)).getByRole('checkbox', { name }) as HTMLInputElement
const dialog = () => screen.getByRole('dialog')
const dialogButton = (name: string) =>
  within(dialog()).getByRole('button', { name })
const noDialog = () => expect(screen.queryByRole('dialog')).toBeNull()
const turnOn = () => {
  fireEvent.click(unchecked())
  fireEvent.click(dialogButton(copy().uncheckedDialog.confirm))
}
const attempts = () =>
  within(pane()).getByRole('combobox', {
    name: bundle().items.answering.attempts,
  }) as HTMLSelectElement
const chooseAttempts = (value: string) =>
  fireEvent.change(attempts(), { target: { value } })
const settingsForm = () =>
  within(pane())
    .getByRole('textbox', { name: bundle().items.answering.hint })
    .closest('form')!
const saveButton = () =>
  within(pane()).getByRole('button', {
    name: bundle().items.editor.save,
  }) as HTMLButtonElement
const title = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.editor.titleLabel,
  }) as HTMLInputElement
// The calls made so far, of any kind.
const calls = () => fetchMock.mock.calls.length

async function open(query = '?item=t1') {
  render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )
}

async function openSaved(
  questions: Question[],
  options: {
    maxAttempts?: number
    unchecked?: boolean
    language?: string
  } = {},
) {
  const { maxAttempts, language, ...rest } = options
  backend([itemOf({ questions, ...rest }, { maxAttempts })], language)
  await open()
  await screen.findByRole(
    'checkbox',
    { name: copy().unchecked },
    { timeout: 5000 },
  )
}

async function openDraft() {
  backend([])
  await open('')
  fireEvent.click(await screen.findByRole('button', { name: 'Add item' }))
  fireEvent.click(
    await screen.findByRole('button', { name: /^Multiple choice/ }),
  )
  await screen.findByRole(
    'checkbox',
    { name: copy().unchecked },
    { timeout: 5000 },
  )
}

test.each([
  {
    ui: 'en',
    course: 'en',
    question: freeDay(),
    name: 'No right answers',
    description:
      'Students choose options and you check their answers. No option is marked as correct.',
  },
  {
    ui: 'ru',
    course: 'ru',
    question: q('Как вы проводите свободный день?', [
      'читаю',
      'готовлю',
      'гуляю',
    ]),
    name: 'Без правильных ответов',
    description:
      'Ученики выбирают варианты, а вы проверяете ответы. Ни один вариант не отмечается как правильный.',
  },
])(
  '[web-item-test/R7-S1] The checkbox "No right answers" stands between Title and the questions, UI language $ui',
  async ({ ui, course, question, name, description }) => {
    await i18next.changeLanguage(ui)
    await openSaved([question], { language: course })

    const box = within(pane()).getByRole('checkbox', {
      name,
    }) as HTMLInputElement
    expect(box.checked).toBe(false)
    const follows = (before: Node, after: Node) =>
      before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING
    expect(follows(title(), box)).toBeTruthy()
    expect(follows(box, group())).toBeTruthy()
    expect(group().contains(box)).toBe(false)
    const line = document.getElementById(box.getAttribute('aria-describedby')!)!
    expect(line.textContent).toBe(description)
    expect(line.className).toBe(hintStyles.hint)
    // without the flag the questions are as R1 says
    expect(marks(1)).toHaveLength(3)
    expect(multiple(1).checked).toBe(false)
    expect(group().textContent).toContain(copy().correctHeading)
    expect(group().textContent).toContain(copy().noCorrect)
  },
)

test.each(['saved item', 'new draft'])(
  '[web-item-test/R7-S4] With nothing to remove the checkbox goes on at once, %s',
  async (run) => {
    if (run === 'saved item') await openSaved([freeDay()])
    else await openDraft()
    const before = calls()

    unchecked().focus()
    fireEvent.click(unchecked())

    noDialog()
    expect(unchecked().checked).toBe(true)
    expect(document.activeElement).toBe(unchecked())
    expect(emitted).toHaveLength(1)
    expect(emitted[0].unchecked).toBe(true)
    expect(calls()).toBe(before)
  },
)

const dialogRuns = ['en', 'ru'].flatMap((ui) => [
  { ui, over: 'a marked option', question: marked(), stored: undefined },
  { ui, over: 'a stored limit', question: freeDay(), stored: 2 },
  { ui, over: 'a typed limit', question: freeDay(), stored: undefined },
])

test.each(dialogRuns)(
  '[web-item-test/R7-S5] Turning it on over $over asks first, UI language $ui',
  async ({ ui, over, question, stored }) => {
    await i18next.changeLanguage(ui)
    await openSaved([question], { maxAttempts: stored })
    if (over === 'a typed limit') chooseAttempts('3')
    const before = calls()

    fireEvent.click(unchecked())

    const [name, body, cancel, confirm, close] =
      ui === 'en'
        ? [
            'Turn on “No right answers”?',
            'The correct marks and the limit of attempts are removed. Students who already answered may then see the results of their checked answers.',
            'Cancel',
            'Turn on',
            'Close dialog',
          ]
        : [
            'Включить «Без правильных ответов»?',
            'Отметки правильных вариантов и ограничение числа попыток будут удалены. Тогда уже ответившие ученики могут увидеть результаты своих проверенных ответов.',
            'Отмена',
            'Включить',
            'Закрыть диалог',
          ]
    expect(screen.getByRole('dialog', { name })).toBe(dialog())
    expect(
      document.getElementById(dialog().getAttribute('aria-describedby')!)!
        .textContent,
    ).toBe(body)
    const keep = dialogButton(cancel)
    const danger = dialogButton(confirm)
    expect(document.activeElement).toBe(keep)
    expect(keep.className).toContain('secondary')
    expect(danger.className).toContain('danger')
    expect(
      keep.compareDocumentPosition(danger) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(dialogButton(close)).toBeTruthy()
    expect(unchecked().checked).toBe(false)
    expect(emitted).toEqual([])
    expect(calls()).toBe(before)
  },
)

test.each(['Cancel', 'Escape', 'Close dialog', 'Turn on'])(
  '[web-item-test/R7-S6] Cancel changes nothing and confirming removes the marks and the typed limit: %s',
  async (run) => {
    await openSaved([marked()], { maxAttempts: 2 })
    chooseAttempts('3')
    expect(settingsForm().textContent).toContain('Unsaved changes')
    const before = calls()
    unchecked().focus()
    fireEvent.click(unchecked())

    if (run === 'Escape') {
      fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    } else {
      fireEvent.click(dialogButton(run))
    }

    noDialog()
    expect(document.activeElement).toBe(unchecked())
    expect(calls()).toBe(before)
    if (run !== 'Turn on') {
      expect(unchecked().checked).toBe(false)
      expect(marks(1).map((mark) => mark.checked)).toEqual([true, false])
      expect(attempts().value).toBe('3')
      expect(emitted).toEqual([])
      return
    }
    expect(unchecked().checked).toBe(true)
    expect(emitted).toHaveLength(1)
    expect(emitted[0].unchecked).toBe(true)
    expect(
      (emitted[0].questions as Question[])[0].options.map((o) => o.correct),
    ).toEqual([false, false])
    expect(settingsForm().textContent).not.toContain('Unsaved changes')
    // the field the form holds is the stored one again, as it shows once the box is off
    fireEvent.click(unchecked())
    expect(attempts().value).toBe('2')
    expect(settingsForm().textContent).not.toContain('Unsaved changes')
  },
)

test.each([
  {
    ui: 'en',
    several: 'Several options can be chosen',
    hint: 'Add 1 to 25 questions. Each has 2 to 10 options. A question is up to 500 characters, an option up to 100.',
  },
  {
    ui: 'ru',
    several: 'Можно выбрать несколько вариантов',
    hint: 'Добавьте от 1 до 25 вопросов. В каждом от 2 до 10 вариантов. Длина вопроса до 500 символов, варианта до 100.',
  },
])(
  '[web-item-test/R7-S8] What the editor hides while it is on, and what turning it off brings back, UI language $ui',
  async (run) => {
    await i18next.changeLanguage(run.ui)
    await openSaved([marked(), several()])
    const described = () =>
      [1, 2].map((number) => inner(number).getAttribute('aria-describedby'))
    const hintOn = () => group().textContent!.includes(run.hint)
    expect(hintOn()).toBe(false)

    turnOn()

    expect(hintOn()).toBe(true)
    expect(marks(1)).toEqual([])
    expect(marks(2)).toEqual([])
    expect(within(group()).queryAllByRole('radio')).toEqual([])
    for (const gone of [
      copy().correctHeading,
      copy().clearCorrect,
      copy().noCorrect,
      copy().kept,
    ]) {
      expect(within(group()).queryByText(gone)).toBeNull()
    }
    expect(
      within(group()).queryByText(copy().optionHeading, { exact: true }),
    ).toBeNull()
    expect(described()).toEqual([null, null])
    for (const row of inner(1).querySelectorAll('li')) {
      expect(within(row).getByRole('textbox')).toBeTruthy()
      expect(within(row).getAllByRole('button')).toHaveLength(1)
    }
    expect(multiple(1, run.several).checked).toBe(false)
    expect(multiple(2, run.several).checked).toBe(true)
    expect(multiple(1, run.several).disabled).toBe(false)
    // changed while on: turning it off keeps the change
    fireEvent.click(multiple(1, run.several))

    fireEvent.click(unchecked())

    noDialog()
    expect(marks(1).map((mark) => mark.checked)).toEqual([false, false])
    expect(marks(2).map((mark) => mark.checked)).toEqual([false, false, false])
    expect(within(group()).getAllByText(copy().noCorrect)).toHaveLength(2)
    expect(hintOn()).toBe(false)
    expect(multiple(1).checked).toBe(true)
    expect(multiple(2).checked).toBe(true)
  },
)

test('[web-item-test/R7-S8] The "kept" line does not come back after the checkbox is off', async () => {
  await openSaved([several()])
  fireEvent.click(multiple(1))
  const status = () =>
    within(pane())
      .queryAllByRole('status')
      .map((region) => region.textContent)
      .join('')
  expect(within(group()).getByText(copy().kept)).toBeTruthy()
  expect(status()).toContain('only the first marked option stays marked')

  turnOn()
  expect(within(group()).queryByText(copy().kept)).toBeNull()
  fireEvent.click(unchecked())

  expect(within(group()).queryByText(copy().kept)).toBeNull()
  expect(status()).not.toContain('only the first marked option stays marked')
})

test.each([
  {
    run: 'a blank option',
    options: ['read', ''],
    message: en.items.test.errors.option.REQUIRED,
  },
  {
    run: 'a repeated option',
    options: ['read', 'read'],
    message: en.items.test.errors.option.INVALID_FORMAT,
  },
  { run: 'no marks', options: ['read', 'cook'], message: undefined },
])(
  '[web-item-test/R7-S9] The check before Save still refuses what it refused: $run',
  async ({ options, message }) => {
    await openSaved([q('Pick', options)], { unchecked: true })
    fireEvent.change(title(), { target: { value: 'Words' } })

    fireEvent.click(saveButton())

    if (message !== undefined) {
      expect(await within(group()).findByText(message)).toBeTruthy()
      expect(bodies).toEqual([])
    } else {
      await waitFor(() => expect(bodies).toHaveLength(1))
      expect(bodies[0].payload.unchecked).toBe(true)
      expect(group().querySelector('[aria-invalid="true"]')).toBeNull()
      expect(within(group()).queryByText(copy().noCorrect)).toBeNull()
    }
  },
)

test('[web-item-test/R8-S1] Every new string exists in English and Russian', () => {
  const texts = (language: typeof en) => {
    const test = language.items.test
    return [
      test.unchecked,
      test.uncheckedDescription,
      test.uncheckedDialog.title,
      test.uncheckedDialog.body,
      test.uncheckedDialog.cancel,
      test.uncheckedDialog.confirm,
      test.hintUnchecked,
      test.multipleUnchecked,
      test.result.perQuestionAnswers,
    ]
  }
  for (const text of [...texts(en), ...texts(ru)]) {
    expect(text.trim()).not.toBe('')
  }
  expect(en.items.test.uncheckedDialog.body).toBe(
    'The correct marks and the limit of attempts are removed. Students who already answered may then see the results of their checked answers.',
  )
  // the shipped file: unit tests read `ru` with plain spaces (vite.config.ts)
  const shipped = JSON.parse(
    readFileSync('src/i18n/ru.json', 'utf-8'),
  ) as typeof en
  for (const text of texts(shipped)) {
    expect(text).not.toMatch(/(?<![а-яё])[а-яё] /i)
  }
})
