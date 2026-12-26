import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import fieldStyles from '../../ui/Field.module.css'
import { catalogueRowOf } from '../catalogue'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
  type PayloadErrors,
} from '../registry'
import { TestEditor, type TestPayload } from './Editor'
import rowStyles from '../rowList/RowList.module.css'
import styles from './Editor.module.css'

// The test Editor over a test registry (web-item-test R1 and R2): the lesson page with the
// backend answered by `fetch` stubs. The tests give the page the test entry with its Editor wrapped in a spy (so the
// payload and the registered check can be read), through `ItemTypesContext`.

const fetchMock = vi.fn()

const emitted: TestPayload[] = []
const checks: (PayloadErrors | null | undefined)[] = []

// The Editor with a spy on `onChange` and on the result of the registered check.
function SpiedEditor(props: EditorProps<TestPayload>) {
  return (
    <TestEditor
      {...props}
      onChange={(payload) => {
        emitted.push(payload)
        props.onChange(payload)
      }}
      registerCheck={(check) =>
        props.registerCheck(
          check
            ? () => {
                const found = check()
                checks.push(found)
                return found
              }
            : null,
        )
      }
    />
  )
}

const row = catalogueRowOf('test')
const emptyQuestion = () => ({
  text: '',
  multiple: false,
  options: [
    { text: '', correct: false },
    { text: '', correct: false },
  ],
})
const testEntry: AnyItemTypeEntry = {
  code: row.code,
  names: row.names,
  icon: row.icon,
  initialPayload: () => null,
  draftPayload: () => ({ questions: [emptyQuestion()] }),
  // As the application's entry: a stored item with no `unchecked` is compared as false.
  normalisePayload: ITEM_TYPES.find((type) => type.code === row.code)!
    .normalisePayload,
  outlineText: () => '',
  Editor: SpiedEditor,
  project: (payload: unknown) => payload,
  View: () => null,
}
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== row.code),
  testEntry,
]

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
  emitted.length = 0
  checks.length = 0
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const invalid = (errors: { field: string; code: string }[]) =>
  new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
const NBSP = ' '
const U1F = String.fromCharCode(0x1f)

// A question as the payload holds it: `[text, marked?]` options.
type Opt = [text: string, correct?: boolean]
function q(text: string, options: Opt[], multiple = false) {
  return {
    text,
    multiple,
    options: options.map(([optionText, correct]) => ({
      text: optionText,
      correct: correct === true,
    })),
  }
}

function itemOf(payload: unknown, version = 1) {
  return {
    id: 't1',
    type: 'test',
    title: null,
    payload,
    position: 1,
    version,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

type Route = (init?: RequestInit) => Response | Promise<Response>
const bodies: unknown[] = []

function backend(
  items: unknown[],
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
  const all: Record<string, Route> = {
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
        instructionLanguage: 'en',
        targetLanguage,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    [`GET ${itemsPath}`]: () => json(items),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (init?.method && init.method !== 'GET' && init.body) {
      bodies.push(JSON.parse(String(init.body)))
    }
    const handler = all[key]
    return Promise.resolve(handler ? handler(init) : problem(404, 'NOT_FOUND'))
  })
  bodies.length = 0
}

// A Save that succeeds with the payload it was sent.
const savesAs: Route = (init) =>
  json(itemOf(JSON.parse(String(init?.body)).payload, 2))
const patch = `PATCH ${itemsPath}/t1`
const post = `POST ${itemsPath}`

const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .map(
      ([url, init]) =>
        `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`,
    )
    .filter((call) => !call.startsWith('GET '))

function open(query: string) {
  return render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const bundle = () => (i18next.language === 'ru' ? ru : en)
const label = () => bundle().items.test.label
const groupEl = () => within(pane()).getByRole('group', { name: label() })
const tr = (key: string, values?: Record<string, unknown>) =>
  i18next.t(`items.test.${key}`, values) as string
const blocks = () =>
  Array.from(
    groupEl().querySelectorAll(':scope > div > ol > li'),
  ) as HTMLLIElement[]
// The question's inner `role="group"` element.
const inner = (number: number) =>
  blocks()[number - 1].querySelector('[role="group"]') as HTMLElement
const area = (number: number) =>
  within(inner(number)).getByRole('textbox', {
    name: tr('questionName', { number }),
  }) as HTMLTextAreaElement
const optionInput = (question: number, number: number) =>
  within(inner(question)).getByRole('textbox', {
    name: tr('optionName', { question, number }),
  }) as HTMLInputElement
const marks = (question: number) =>
  Array.from(
    inner(question).querySelectorAll('li > label input'),
  ) as HTMLInputElement[]
const several = (question: number) =>
  within(inner(question)).getByRole('checkbox', {
    name: tr('multiple'),
  }) as HTMLInputElement
const button = (name: string | RegExp, scope: HTMLElement = pane()) =>
  within(scope).getByRole('button', { name }) as HTMLButtonElement
const saveButton = () => button(bundle().items.editor.save)
const discardButton = () => button(bundle().items.editor.discard)
const addOption = (question: number) => button(tr('addOption'), inner(question))
const clearCorrect = (question: number) =>
  button(tr('clearCorrect'), inner(question))
const addQuestion = () => button(tr('addQuestion'), groupEl())
const removeQuestion = (number: number) =>
  button(tr('removeQuestionFor', { number }))
const removeOptions = (question: number) =>
  within(inner(question)).getAllByRole('button', {
    name: new RegExp(`^${tr('removeOption')}`),
  }) as HTMLButtonElement[]
const up = (number: number) =>
  button(
    i18next.t('items.move.upFor', {
      title: tr('questionHeading', { number }),
    }),
  )
const down = (number: number) =>
  button(
    i18next.t('items.move.downFor', {
      title: tr('questionHeading', { number }),
    }),
  )
const note = () =>
  saveButton().closest('footer')!.lastElementChild as HTMLElement
const title = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.editor.titleLabel,
  }) as HTMLInputElement
const touch = () => fireEvent.change(title(), { target: { value: 'Words' } })
const banner = () => within(pane()).queryByRole('alert')
const counterOf = (scope: HTMLElement, word: RegExp) =>
  within(scope).getByText(word) as HTMLElement
const questionCounter = () =>
  counterOf(
    groupEl(),
    i18next.language === 'ru' ? /^Вопросов: / : /^Questions: /,
  )
const optionCounter = (question: number) =>
  counterOf(
    inner(question),
    i18next.language === 'ru' ? /^Вариантов: / : /^Options: /,
  )
const typeText = (number: number, value: string) =>
  fireEvent.change(area(number), { target: { value } })
const typeOption = (question: number, number: number, value: string) =>
  fireEvent.change(optionInput(question, number), { target: { value } })
const texts = () =>
  blocks().map((_, at) => [
    area(at + 1).value,
    ...marks(at + 1).map((_m, o) => optionInput(at + 1, o + 1).value),
  ])
const correct = (question: number) =>
  marks(question).map((mark) => mark.checked)

const messageOf = (field: HTMLElement) => {
  const ids = (field.getAttribute('aria-describedby') ?? '').split(' ')
  const found = ids
    .map((id) => document.getElementById(id))
    .find((element) => element?.querySelector('svg'))
  return found ? found.textContent : null
}
// The inputs marked invalid, as "text 1" and "option 2.3", in document order.
const marked = () =>
  blocks().flatMap((_, index) => {
    const at = index + 1
    const fields: [string, HTMLElement][] = [
      [`text ${at}`, area(at)],
      ...marks(at).map((_m, o): [string, HTMLElement] => [
        `option ${at}.${o + 1}`,
        optionInput(at, o + 1),
      ]),
    ]
    return fields
      .filter(([, field]) => field.getAttribute('aria-invalid') === 'true')
      .map(([name]) => name)
  })
// The list-level messages of a question's options Add row and of the "Add question" row.
const optionsMessages = (question: number) =>
  Array.from(inner(question).querySelectorAll(':scope > ul > li')).map(
    (li) => li.textContent,
  )
const listMessages = () =>
  Array.from(groupEl().querySelectorAll(':scope > div > div > ul > li')).map(
    (li) => li.textContent,
  )
const status = () => within(groupEl()).getByRole('status')

async function openSaved(
  questions: unknown,
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
  backend([itemOf({ questions })], routes, targetLanguage)
  open('?item=t1')
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: label() })
}

async function openDraft(routes: Record<string, Route> = {}) {
  backend([], routes)
  open('')
  fireEvent.click(
    await screen.findByRole('button', { name: bundle().items.add }),
  )
  fireEvent.click(
    within(
      screen.getByRole('list', { name: bundle().items.picker.label }),
    ).getByRole('button', {
      name: new RegExp(bundle().items.types.test.full),
    }),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: label() })
}

// Presses "Save" with the focus on it, as a click does.
async function press() {
  saveButton().focus()
  fireEvent.click(saveButton())
}

const first = q('Which word is a verb?', [['run', true], ['table'], ['blue']])
const second = q(
  'Pick the colours',
  [['red', true], ['dog'], ['blue', true]],
  true,
)
const firstRu = q('Выберите глагол', [['бежать', true], ['стол'], ['синий']])
const secondRu = q(
  'Выберите цвета',
  [['красный', true], ['собака'], ['синий', true]],
  true,
)

test.each([
  {
    ui: 'en',
    target: null,
    questions: [first, second],
    hint: 'Add 1 to 25 questions. Each has 2 to 10 options: mark the correct ones. A question is up to 500 characters, an option up to 100.',
    names: {
      area: 'Question 1, text',
      mark: 'Question 1, option 1 is correct',
      input: 'Question 1, option 1',
      up: 'Up: Question 1',
      down: 'Down: Question 1',
      remove: 'Remove question 1',
      removeOption: 'Remove option: run',
      removeBlank: 'Remove option: Question 1, option 2',
      tooltip: 'Remove option',
      several: 'Several answers are correct',
      headings: ['Correct', 'Option'],
      addOption: 'Add option',
      clear: 'Clear correct option',
      addQuestion: 'Add question',
      options: 'Options: 3 of 10',
      questions: 'Questions: 2 of 25',
      heading2: 'Question 2',
    },
  },
  {
    ui: 'ru',
    target: 'ru',
    questions: [firstRu, secondRu],
    hint: `Добавьте от 1 до 25${NBSP}вопросов. В каждом от 2 до 10${NBSP}вариантов: отметьте верные. Длина вопроса до 500${NBSP}символов, варианта до 100.`,
    names: {
      area: 'Вопрос 1, текст',
      mark: 'Вопрос 1, вариант 1 верный',
      input: 'Вопрос 1, вариант 1',
      up: 'Вверх: Вопрос 1',
      down: 'Вниз: Вопрос 1',
      remove: 'Удалить вопрос 1',
      removeOption: 'Удалить вариант: бежать',
      removeBlank: 'Удалить вариант: Вопрос 1, вариант 2',
      tooltip: 'Удалить вариант',
      several: 'Верно несколько ответов',
      headings: ['Верный', 'Вариант'],
      addOption: 'Добавить вариант',
      clear: 'Снять отметку',
      addQuestion: 'Добавить вопрос',
      options: 'Вариантов: 3 из 10',
      questions: 'Вопросов: 2 из 25',
      heading2: 'Вопрос 2',
    },
  },
])(
  '[web-item-test/R1-S2] The editor is a labelled group of question blocks with named controls, UI language $ui',
  async ({ ui, target, questions, hint, names }) => {
    await i18next.changeLanguage(ui)
    await openSaved(questions, {}, target)

    // the group is named by its legend and described by the hint above the questions
    expect(groupEl().tagName).toBe('FIELDSET')
    const hintElement = document.getElementById(
      groupEl().getAttribute('aria-describedby')!,
    )!
    expect(hintElement.textContent).toBe(hint)
    expect(hintElement.className).toContain(rowStyles.hint)
    const list = groupEl().querySelector('ol')!
    expect(
      hintElement.compareDocumentPosition(list) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // the questions are the items of one ordered list, each `<li>` holding one inner group
    // named by its level-3 heading, no role on the `<li>`
    expect(blocks()).toHaveLength(2)
    blocks().forEach((item, at) => {
      expect(item.hasAttribute('role')).toBe(false)
      expect(item.querySelectorAll(':scope > [role="group"]')).toHaveLength(1)
      const heading = item.querySelector('h3')!
      expect(heading.textContent).toBe(
        i18next.t('items.test.questionHeading', { number: at + 1 }),
      )
      expect(inner(at + 1).getAttribute('aria-labelledby')).toBe(heading.id)
    })
    expect(inner(2).querySelector('h3')!.textContent).toBe(names.heading2)

    // the text area: named, two rows, the content language, no maxlength, a hidden label
    expect(area(1).value).toBe(questions[0].text)
    expect(area(1).rows).toBe(2)
    expect(area(1).lang).toBe(target ?? 'en')
    expect(area(1).hasAttribute('maxlength')).toBe(false)
    expect(area(1).labels![0].className).toContain(fieldStyles.visuallyHidden)
    expect(within(inner(1)).getByRole('textbox', { name: names.area })).toBe(
      area(1),
    )
    expect(button(names.up)).toBeTruthy()
    expect(button(names.down)).toBeTruthy()
    expect(button(names.remove).textContent).toBe(
      i18next.t('items.test.removeQuestion'),
    )
    expect(button(names.remove).className).toContain('muted')
    expect(several(1).checked).toBe(false)
    expect(several(2).checked).toBe(true)
    expect(
      within(inner(1)).getByRole('checkbox', { name: names.several }),
    ).toBe(several(1))

    // the heading row is hidden from assistive technology
    const headings = inner(1).querySelector('[aria-hidden="true"]')!
    expect(
      Array.from(headings.children).map((cell) => cell.textContent),
    ).toEqual(names.headings)

    // the marks: radios in question 1, checkboxes in question 2, checked as stored
    expect(within(inner(1)).getByRole('radio', { name: names.mark })).toBe(
      marks(1)[0],
    )
    expect(marks(1).map((mark) => mark.type)).toEqual([
      'radio',
      'radio',
      'radio',
    ])
    expect(marks(2).map((mark) => mark.type)).toEqual([
      'checkbox',
      'checkbox',
      'checkbox',
    ])
    expect(correct(1)).toEqual([true, false, false])
    expect(correct(2)).toEqual([true, false, true])
    for (const mark of marks(1)) expect(mark.closest('label')).not.toBeNull()

    // the option inputs
    questions.forEach((question, at) => {
      question.options.forEach((option, index) => {
        const field = optionInput(at + 1, index + 1)
        expect(field.value).toBe(option.text)
        expect(field.type).toBe('text')
        expect(field.lang).toBe(target ?? 'en')
        expect(field.hasAttribute('maxlength')).toBe(false)
      })
    })
    expect(optionInput(1, 1).getAttribute('aria-label')).toBeNull()
    expect(within(inner(1)).getByRole('textbox', { name: names.input })).toBe(
      optionInput(1, 1),
    )

    // Remove option: the tooltip's text plus the object, no title
    const removeOption = button(names.removeOption)
    const tip = removeOption.nextElementSibling!
    expect(tip.textContent).toBe(names.tooltip)
    expect(tip.getAttribute('aria-hidden')).toBe('true')
    expect(removeOption.hasAttribute('title')).toBe(false)
    expect(removeOption.querySelector('svg')).not.toBeNull()
    typeOption(1, 2, '   ')
    expect(button(names.removeBlank)).toBeTruthy()
    typeOption(1, 2, questions[0].options[1].text)

    // the Add row of question 1 and its counter; "Clear correct option" only in question 1
    expect(addOption(1).querySelector('svg')).not.toBeNull()
    expect(addOption(1).textContent).toBe(names.addOption)
    expect(clearCorrect(1).textContent).toBe(names.clear)
    expect(
      within(inner(2)).queryByRole('button', { name: names.clear }),
    ).toBeNull()
    expect(optionCounter(1).textContent).toBe(names.options)
    expect(
      addOption(1).compareDocumentPosition(clearCorrect(1)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      clearCorrect(1).compareDocumentPosition(optionCounter(1)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // under the last question: "Add question" with its icon and the counter
    expect(addQuestion().querySelector('svg')).not.toBeNull()
    expect(addQuestion().textContent).toBe(names.addQuestion)
    expect(questionCounter().textContent).toBe(names.questions)
    expect(title()).toBeTruthy()
    expect(saveButton()).toBeTruthy()
  },
)

test.each([
  {
    ui: 'en',
    counts: [
      'Questions: 1 of 25',
      'Questions: 25 of 25',
      'Questions: 24 of 25',
    ],
    options: ['Options: 2 of 10', 'Options: 10 of 10', 'Options: 9 of 10'],
  },
  {
    ui: 'ru',
    counts: ['Вопросов: 1 из 25', 'Вопросов: 25 из 25', 'Вопросов: 24 из 25'],
    options: [
      'Вариантов: 2 из 10',
      'Вариантов: 10 из 10',
      'Вариантов: 9 из 10',
    ],
  },
])(
  '[web-item-test/R1-S4] The counters follow the lists, and the limits are native disabled controls, UI language $ui',
  async ({ ui, counts, options }) => {
    await i18next.changeLanguage(ui)
    await openSaved([q('One', [['a'], ['b']])], {}, ui === 'ru' ? 'ru' : null)

    // state A
    expect(questionCounter().textContent).toBe(counts[0])
    expect(optionCounter(1).textContent).toBe(options[0])
    expect(removeQuestion(1).disabled).toBe(true)
    expect(removeOptions(1).every((remove) => remove.disabled)).toBe(true)
    expect(up(1).disabled).toBe(true)
    expect(down(1).disabled).toBe(true)

    // state B: ten options
    while (marks(1).length < 10) fireEvent.click(addOption(1))
    expect(addOption(1).disabled).toBe(true)
    expect(optionCounter(1).textContent).toBe(options[1])
    expect(removeOptions(1).every((remove) => !remove.disabled)).toBe(true)
    const emittedAtMax = emitted.length
    fireEvent.click(addOption(1))
    fireEvent.keyDown(addOption(1), { key: 'Enter' })
    expect(marks(1)).toHaveLength(10)
    expect(emitted).toHaveLength(emittedAtMax)

    // state C: 25 questions
    while (blocks().length < 25) fireEvent.click(addQuestion())
    expect(addQuestion().disabled).toBe(true)
    expect(questionCounter().textContent).toBe(counts[1])
    expect(up(1).disabled).toBe(true)
    expect(down(25).disabled).toBe(true)
    expect(down(1).disabled).toBe(false)
    expect(up(25).disabled).toBe(false)
    const emittedAt25 = emitted.length
    fireEvent.click(addQuestion())
    expect(blocks()).toHaveLength(25)
    expect(emitted).toHaveLength(emittedAt25)

    // state D: one option and one question removed (the latter confirmed in its dialog)
    fireEvent.click(removeOptions(1)[0])
    expect(optionCounter(1).textContent).toBe(options[2])
    expect(addOption(1).disabled).toBe(false)
    fireEvent.click(removeQuestion(25))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: tr('removeDialog.confirm'),
      }),
    )
    expect(questionCounter().textContent).toBe(counts[2])
    expect(addQuestion().disabled).toBe(false)

    // the counters are in tabular figures, no live region, no role
    expect(questionCounter().className).toContain(rowStyles.counter)
    expect(optionCounter(1).className).toContain(styles.counter)
    for (const counter of [questionCounter(), optionCounter(1)]) {
      expect(counter.hasAttribute('role')).toBe(false)
      expect(counter.closest('[aria-live]')).toBeNull()
      expect(counter.closest('[role="status"]')).toBeNull()
    }
    expect(writes()).toEqual([])
  },
  // 25 questions are added one click at a time, each a render of the whole lesson page: about
  // 1.3 s here and six times slower on the CI runner
  30_000,
)

test('[web-item-test/R1-S5] Typing emits the questions as typed, mounting emits nothing', async () => {
  await openSaved([first, second])
  expect(emitted).toEqual([])
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  typeOption(1, 1, 'runs')
  expect(emitted).toHaveLength(1)
  expect(emitted[0]).toEqual({
    questions: [
      q('Which word is a verb?', [['runs', true], ['table'], ['blue']]),
      second,
    ],
    unchecked: false,
  })
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  typeOption(1, 1, 'run')
  expect(emitted).toHaveLength(2)
  expect(emitted[1]).toEqual({
    questions: [first, second],
    unchecked: false,
  })
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  // each change calls `onChange` once; the texts are stored as typed
  typeOption(1, 1, 'go ')
  typeText(1, 'Line one\nLine two')
  typeOption(1, 2, 'go')
  expect(emitted).toHaveLength(5)
  expect(emitted.at(-1)).toEqual({
    questions: [
      q('Line one\nLine two', [['go ', true], ['go'], ['blue']]),
      second,
    ],
    unchecked: false,
  })
  for (const { questions } of emitted as { questions: unknown[] }[]) {
    for (const question of questions as ReturnType<typeof q>[]) {
      expect(typeof question.multiple).toBe('boolean')
      for (const option of question.options) {
        expect(typeof option.correct).toBe('boolean')
      }
    }
  }
  expect(texts()).toEqual([
    ['Line one\nLine two', 'go ', 'go', 'blue'],
    ['Pick the colours', 'red', 'dog', 'blue'],
  ])
  expect(writes()).toEqual([])
})

test('[web-item-test/R1-S6] A mark is a radio, or a checkbox when several answers are correct or several marks stand, and the payload stays consistent', async () => {
  await openSaved([first, second])
  const names = marks(1).map((mark) => mark.name)
  expect(new Set(names).size).toBe(1)
  expect(names[0]).not.toBe('')

  // a radio moves the mark
  fireEvent.click(marks(1)[2])
  expect(correct(1)).toEqual([false, false, true])
  expect(emitted).toHaveLength(1)
  expect(
    (emitted[0].questions as ReturnType<typeof q>[])[0].options.map(
      (option) => option.correct,
    ),
  ).toEqual([false, false, true])

  // "Several" on: the same inputs become checkboxes, the focus stays on the checkbox, the
  // typed texts and the marks are kept
  const before = marks(1)
  several(1).focus()
  fireEvent.click(several(1))
  expect(marks(1)).toEqual(before)
  expect(marks(1).map((mark) => mark.type)).toEqual([
    'checkbox',
    'checkbox',
    'checkbox',
  ])
  expect(document.activeElement).toBe(several(1))
  expect(emitted).toHaveLength(2)
  expect((emitted[1].questions as ReturnType<typeof q>[])[0].multiple).toBe(
    true,
  )
  expect(correct(1)).toEqual([false, false, true])
  expect(optionInput(1, 1).value).toBe('run')

  // two options marked and unmarked on their own, each change one `onChange`
  fireEvent.click(marks(1)[1])
  expect(correct(1)).toEqual([false, true, true])
  fireEvent.click(marks(1)[2])
  expect(correct(1)).toEqual([false, true, false])
  expect(emitted).toHaveLength(4)

  // the radio group of another question is another group
  fireEvent.click(several(2))
  expect(marks(2).map((mark) => mark.type)).toEqual(['radio', 'radio', 'radio'])
  expect(marks(2)[0].name).not.toBe('')
  expect(marks(2)[0].name).not.toBe(names[0])
  expect(writes()).toEqual([])
})

test('[web-item-test/R1-S6] Two marks in a question with "Several" off show checkboxes, and one mark left turns them to radios in place', async () => {
  await openSaved([q('Q', [['a', true], ['b', true], ['c']])])
  expect(marks(1).map((mark) => mark.type)).toEqual([
    'checkbox',
    'checkbox',
    'checkbox',
  ])
  expect(several(1).checked).toBe(false)
  expect(
    within(inner(1)).queryByRole('button', { name: tr('clearCorrect') }),
  ).toBeNull()
  const before = marks(1)
  before[0].focus()
  fireEvent.click(marks(1)[1])
  expect(marks(1)).toEqual(before)
  expect(marks(1).map((mark) => mark.type)).toEqual(['radio', 'radio', 'radio'])
  expect(document.activeElement).toBe(before[0])
  // never an emitted payload with two marks and `multiple` not true
  for (const { questions } of emitted as { questions: unknown[] }[]) {
    const [question] = questions as ReturnType<typeof q>[]
    expect(
      question.multiple ||
        question.options.filter((option) => option.correct).length < 2,
    ).toBe(true)
  }
})

test.each([
  { run: 'radio question with blue marked', ui: 'en' },
  { run: 'radio question with blue marked, ru', ui: 'ru' },
])(
  '[web-item-test/R1-S7] "Clear correct option" unmarks a radio question and moves focus to its first option ($run)',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved([q('Q', [['a'], ['b'], ['blue', true]])])
    expect(clearCorrect(1).disabled).toBe(false)
    clearCorrect(1).focus()
    fireEvent.click(clearCorrect(1))
    expect(correct(1)).toEqual([false, false, false])
    expect(emitted).toHaveLength(1)
    expect(
      (emitted[0].questions as ReturnType<typeof q>[])[0].options.every(
        (option) => !option.correct,
      ),
    ).toBe(true)
    expect(document.activeElement).toBe(optionInput(1, 1))
    expect(document.activeElement).not.toBe(document.body)
    expect(clearCorrect(1).disabled).toBe(true)
    expect(clearCorrect(1).hasAttribute('title')).toBe(false)
    expect(writes()).toEqual([])
  },
)

test('[web-item-test/R1-S7] "Clear correct option" is disabled with nothing marked and absent for checkbox marks', async () => {
  await openSaved([q('A', [['a'], ['b']])])
  expect(clearCorrect(1).disabled).toBe(true)
  cleanup()
  await openSaved([q('B', [['a', true], ['b']], true)])
  expect(
    within(inner(1)).queryByRole('button', { name: tr('clearCorrect') }),
  ).toBeNull()
  cleanup()
  await openSaved([
    q('C', [
      ['a', true],
      ['b', true],
    ]),
  ])
  expect(
    within(inner(1)).queryByRole('button', { name: tr('clearCorrect') }),
  ).toBeNull()
  expect(writes()).toEqual([])
})

test.each([
  {
    ui: 'en' as const,
    kept: 'Only the first marked option stays marked.',
    live: 'Question 2: only the first marked option stays marked.',
    questions: [first, second],
  },
  {
    ui: 'ru' as const,
    kept: 'Отметка осталась только у первого отмеченного варианта.',
    live: 'Вопрос 2: отметка осталась только у первого отмеченного варианта.',
    questions: [firstRu, secondRu],
  },
])(
  '[web-item-test/R1-S8] Switching "Several answers are correct" off keeps the first mark and says so, UI language $ui',
  async ({ ui, kept, live, questions }) => {
    await i18next.changeLanguage(ui)
    await openSaved(questions, { [patch]: savesAs })
    expect(status().textContent).toBe('')

    several(2).focus()
    fireEvent.click(several(2))
    expect(correct(2)).toEqual([true, false, false])
    expect(marks(2).map((mark) => mark.type)).toEqual([
      'radio',
      'radio',
      'radio',
    ])
    expect(emitted).toHaveLength(1)
    const [, secondEmitted] = emitted[0].questions as ReturnType<typeof q>[]
    expect(secondEmitted.multiple).toBe(false)
    expect(secondEmitted.options.map((option) => option.correct)).toEqual([
      true,
      false,
      false,
    ])
    expect(document.activeElement).toBe(several(2))

    // the neutral line, with the icon, not a live region, describing the checkbox
    const line = document.getElementById(
      several(2).getAttribute('aria-describedby')!,
    )!
    expect(line.textContent).toBe(kept)
    expect(line.querySelector('svg')).not.toBeNull()
    expect(
      line.closest('[role="alert"], [aria-live], [role="status"]'),
    ).toBeNull()
    expect(banner()).toBeNull()
    expect(status().textContent).toBe(live)

    // it stays while the teacher types and after a minute of fake time
    vi.useFakeTimers()
    typeText(2, 'Pick')
    vi.advanceTimersByTime(60_000)
    expect(document.getElementById(line.id)).not.toBeNull()
    vi.useRealTimers()

    // a change of a mark of that question takes the line and resets the status
    fireEvent.click(marks(2)[1])
    expect(document.getElementById(line.id)).toBeNull()
    expect(several(2).hasAttribute('aria-describedby')).toBe(false)
    expect(status().textContent).toBe('')

    // the same notice later: the status node text differs from the one just before
    fireEvent.click(several(2))
    fireEvent.click(marks(2)[0])
    expect(correct(2).filter(Boolean)).toHaveLength(2)
    const beforeSwitch = status().textContent
    fireEvent.click(several(2))
    expect(status().textContent).toBe(live)
    expect(status().textContent).not.toBe(beforeSwitch)
    expect(
      document.getElementById(several(2).getAttribute('aria-describedby')!),
    ).not.toBeNull()

    // "Up" carries it along, a Save takes it away
    fireEvent.click(up(2))
    expect(several(1).getAttribute('aria-describedby')).not.toBeNull()
    expect(several(2).hasAttribute('aria-describedby')).toBe(false)
    await press()
    await waitFor(() => expect(writes()).toEqual([patch]))
    expect(several(1).hasAttribute('aria-describedby')).toBe(false)
    expect(status().textContent).toBe('')
  },
)

test('[web-item-test/R1-S8] With one option marked or none marked nothing is dropped and no line shows, and "Remove question" takes the line away', async () => {
  await openSaved([
    q('One mark', [['a', true], ['b']], true),
    q('No mark', [['a'], ['b']], true),
    q(
      'Two marks',
      [
        ['a', true],
        ['b', true],
      ],
      true,
    ),
  ])
  for (const number of [1, 2]) {
    fireEvent.click(several(number))
    expect(several(number).hasAttribute('aria-describedby')).toBe(false)
    expect(status().textContent).toBe('')
  }
  expect(correct(1)).toEqual([true, false])
  fireEvent.click(several(3))
  expect(correct(3)).toEqual([true, false])
  expect(several(3).hasAttribute('aria-describedby')).toBe(true)
  // the third question is removed and the line goes with it
  fireEvent.click(removeQuestion(3))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: tr('removeDialog.confirm'),
    }),
  )
  expect(blocks()).toHaveLength(2)
  expect(groupEl().textContent).not.toContain(tr('kept'))
})

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-test/R1-S9] A question with no correct option shows a neutral hint and still saves, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openDraft({
      [post]: (init) =>
        json(itemOf(JSON.parse(String(init?.body)).payload), 201),
    })
    const hint = () =>
      within(inner(1)).queryByText(tr('noCorrect')) as HTMLElement | null

    // from the first frame, described from the question's group only
    expect(hint()).not.toBeNull()
    expect(hint()!.querySelector('svg')).not.toBeNull()
    expect(hint()!.closest('[role="alert"], [aria-live]')).toBeNull()
    expect(inner(1).getAttribute('aria-describedby')).toBe(hint()!.id)
    for (const mark of marks(1)) {
      expect(mark.hasAttribute('aria-describedby')).toBe(false)
    }
    // under the options Add row
    expect(
      addOption(1).compareDocumentPosition(hint()!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // marked: gone; cleared again: back (radio mode)
    fireEvent.click(marks(1)[0])
    expect(hint()).toBeNull()
    expect(inner(1).hasAttribute('aria-describedby')).toBe(false)
    fireEvent.click(clearCorrect(1))
    expect(hint()).not.toBeNull()
    // checkbox mode
    fireEvent.click(several(1))
    expect(hint()).not.toBeNull()
    fireEvent.click(marks(1)[1])
    expect(hint()).toBeNull()
    fireEvent.click(marks(1)[1])
    expect(hint()).not.toBeNull()

    // Save is not blocked: one request with every `correct` false, no message, no banner
    typeText(1, 'Which word is a verb?')
    typeOption(1, 1, 'run')
    typeOption(1, 2, 'table')
    await press()
    await waitFor(() => expect(writes()).toEqual([post]))
    expect(checks.at(-1)).toBeNull()
    expect(
      (
        bodies[0] as { payload: { questions: ReturnType<typeof q>[] } }
      ).payload.questions[0].options.every((option) => !option.correct),
    ).toBe(true)
    expect(banner()).toBeNull()
    expect(marked()).toEqual([])
  },
)

test('[web-item-test/R1-S10] "Add option" and "Add question" append a block and put focus on its first field', async () => {
  await openSaved([first, second])
  fireEvent.click(addOption(1))
  expect(marks(1)).toHaveLength(4)
  const added = optionInput(1, 4)
  expect(added.value).toBe('')
  expect(marks(1)[3].checked).toBe(false)
  expect(emitted).toHaveLength(1)
  expect(
    (emitted[0].questions as ReturnType<typeof q>[])[0].options.at(-1),
  ).toEqual({ text: '', correct: false })
  expect(optionCounter(1).textContent).toBe('Options: 4 of 10')
  expect(document.activeElement).toBe(added)

  fireEvent.click(addQuestion())
  expect(blocks()).toHaveLength(3)
  expect(inner(3).querySelector('h3')!.textContent).toBe('Question 3')
  expect(area(3).value).toBe('')
  expect(several(3).checked).toBe(false)
  expect(marks(3)).toHaveLength(2)
  expect(correct(3)).toEqual([false, false])
  expect(questionCounter().textContent).toBe('Questions: 3 of 25')
  expect(emitted).toHaveLength(2)
  expect(document.activeElement).toBe(area(3))
  expect(document.activeElement).not.toBe(document.body)
  expect(writes()).toEqual([])
})

const dialog = () => screen.getByRole('dialog')
const confirmRemove = () =>
  fireEvent.click(
    within(dialog()).getByRole('button', { name: tr('removeDialog.confirm') }),
  )
const cancelEvent = () =>
  fireEvent(dialog(), new Event('cancel', { cancelable: true }))

test.each([
  {
    ui: 'en' as const,
    title: 'Remove question 2?',
    body: 'Question 2 and its options are removed from the editor. The item changes when you save.',
    keep: 'Keep question',
    remove: 'Remove question',
    close: 'Close dialog',
  },
  {
    ui: 'ru' as const,
    title: 'Удалить вопрос 2?',
    body: 'Вопрос 2 и его варианты удаляются из редактора. Задание изменится, когда вы сохраните.',
    keep: 'Оставить вопрос',
    remove: 'Удалить вопрос',
    close: ru.ui.closeDialog,
  },
])(
  '[web-item-test/R1-S11] "Remove option" removes at once, and "Remove question" asks first and puts focus on a named control, UI language $ui',
  async ({ ui, title: dialogTitle, body, keep, remove, close }) => {
    await i18next.changeLanguage(ui)
    const four = (name: string, letter: string) =>
      q(name, [
        [`${letter}1`, true],
        [`${letter}2`],
        [`${letter}3`],
        [`${letter}4`],
      ])
    await openSaved([four('A', 'a'), four('B', 'b'), four('C', 'c')])
    const removeOption = (text: string) =>
      button(`${tr('removeOption')}: ${text}`)

    // Remove option: at once, focus on the option that took its place
    fireEvent.click(removeOption('b2'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(marks(2)).toHaveLength(3)
    expect(document.activeElement).toBe(optionInput(2, 2))
    expect((document.activeElement as HTMLInputElement).value).toBe('b3')
    expect(optionCounter(2).textContent).toBe(
      ui === 'ru' ? 'Вариантов: 3 из 10' : 'Options: 3 of 10',
    )
    // the last option: focus on the option before it
    fireEvent.click(removeOption('b4'))
    expect(marks(2)).toHaveLength(2)
    expect(document.activeElement).toBe(optionInput(2, 2))
    expect((document.activeElement as HTMLInputElement).value).toBe('b3')
    expect(removeOptions(2).every((each) => each.disabled)).toBe(true)
    const emittedBefore = emitted.length

    // the dialog: named, its text, "Keep question" first, focused and secondary, then the
    // danger confirm, and the close button
    const opener = removeQuestion(2)
    opener.focus()
    fireEvent.click(opener)
    expect(dialog().getAttribute('aria-labelledby')).not.toBeNull()
    expect(
      within(dialog()).getByRole('heading', { name: dialogTitle }),
    ).toBeTruthy()
    expect(
      within(dialog()).getByText(body, { normalizer: (s) => s }),
    ).toBeTruthy()
    const names = within(dialog())
      .getAllByRole('button')
      .map((each) => each.textContent || each.getAttribute('aria-label'))
    expect(names.indexOf(keep)).toBeGreaterThanOrEqual(0)
    expect(names.indexOf(keep)).toBeLessThan(names.indexOf(remove))
    expect(document.activeElement).toBe(button(keep, dialog()))
    expect(button(keep, dialog()).className).toContain('secondary')
    expect(button(remove, dialog()).className).toContain('danger')
    expect(button(close, dialog())).toBeTruthy()
    // nothing removed, nothing emitted
    expect(blocks()).toHaveLength(3)
    expect(emitted).toHaveLength(emittedBefore)

    // "Keep question": back on the opener
    fireEvent.click(button(keep, dialog()))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(removeQuestion(2))
    expect(texts()[1][0]).toBe('B')

    // Escape (the dialog's own cancel event)
    fireEvent.click(removeQuestion(2))
    cancelEvent()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(removeQuestion(2))

    // the close button
    fireEvent.click(removeQuestion(2))
    fireEvent.click(button(close, dialog()))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(removeQuestion(2))
    expect(blocks()).toHaveLength(3)
    expect(emitted).toHaveLength(emittedBefore)

    // confirm: B goes, focus on the text area of the question that took its place (C)
    fireEvent.click(removeQuestion(2))
    confirmRemove()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(emitted).toHaveLength(emittedBefore + 1)
    expect(blocks()).toHaveLength(2)
    expect(document.activeElement).toBe(area(2))
    expect(area(2).value).toBe('C')

    // the last question: focus on the text area of the question before it
    fireEvent.click(removeQuestion(2))
    confirmRemove()
    expect(blocks()).toHaveLength(1)
    expect(document.activeElement).toBe(area(1))
    expect(questionCounter().textContent).toBe(
      ui === 'ru' ? 'Вопросов: 1 из 25' : 'Questions: 1 of 25',
    )
    // at one question the button is disabled and a press opens nothing
    expect(removeQuestion(1).disabled).toBe(true)
    fireEvent.click(removeQuestion(1))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).not.toBe(document.body)
    expect(writes()).toEqual([])
  },
)

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-test/R1-S12] "Up" and "Down" move a question and focus follows it, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    const three = [
      q('A', [['a1', true], ['a2']]),
      q('B', [['b1'], ['b2', true]]),
      q('C', [['c1'], ['c2']]),
    ]
    await openSaved(three)
    const order = () => texts().map(([text]) => text)
    const groupNameOfB = marks(2)[0].name

    fireEvent.click(down(1))
    expect(order()).toEqual(['B', 'A', 'C'])
    expect(emitted).toHaveLength(1)
    expect(document.activeElement).toBe(down(2))
    expect(up(1).disabled).toBe(true)
    expect(down(3).disabled).toBe(true)
    // the radios of a moved question keep their group, the marks and texts move with it
    expect(marks(1)[0].name).toBe(groupNameOfB)
    expect(correct(1)).toEqual([false, true])
    expect(correct(2)).toEqual([true, false])

    // to the last position: its Up
    fireEvent.click(down(2))
    expect(order()).toEqual(['B', 'C', 'A'])
    expect(document.activeElement).toBe(up(3))
    expect(down(3).disabled).toBe(true)

    // any other move keeps the same button of the moved question
    fireEvent.click(up(3))
    expect(order()).toEqual(['B', 'A', 'C'])
    expect(document.activeElement).toBe(up(2))
    expect(emitted).toHaveLength(3)
    cleanup()

    // a fresh list: Up twice, the second brings the question to the first position
    emitted.length = 0
    await openSaved(three)
    fireEvent.click(up(3))
    expect(order()).toEqual(['A', 'C', 'B'])
    expect(document.activeElement).toBe(up(2))
    fireEvent.click(up(2))
    expect(order()).toEqual(['C', 'A', 'B'])
    expect(document.activeElement).toBe(down(1))
    expect(up(1).disabled).toBe(true)
    expect(document.activeElement).not.toBe(document.body)
    expect(writes()).toEqual([])
  },
)

test('[web-item-test/R1-S13] The blocks keep the typed text, the caret and the focus while typing and after a Save', async () => {
  await openSaved([first, second], { [patch]: savesAs })
  typeOption(1, 1, 'runs')
  const field = optionInput(1, 1)
  field.focus()
  typeOption(1, 1, 'ruxns')
  field.setSelectionRange(2, 2)
  expect(optionInput(1, 1)).toBe(field)
  expect(document.activeElement).toBe(field)
  // a render of the Editor over a new payload does not rewrite the input
  typeText(2, 'Pick some colours')
  expect(optionInput(1, 1)).toBe(field)
  expect(document.activeElement).toBe(field)
  expect(field.selectionStart).toBe(2)

  await press()
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(writes()).toEqual([patch])
  expect(optionInput(1, 1)).toBe(field)
  expect(field.value).toBe('ruxns')
  expect(field.selectionStart).toBe(2)
})

test('[web-item-test/R1-S13] A payload that lacks `multiple` counts as false and a payload of the same shape keeps every input mounted', () => {
  const props = (questions: unknown[], onChange = () => {}) => (
    <TestEditor
      payload={{ questions }}
      onChange={onChange}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
  const onChange = vi.fn()
  const withoutKey = {
    text: 'Q',
    options: [
      { text: 'a', correct: true },
      { text: 'b', correct: false },
    ],
  }
  const view = render(props([withoutKey], onChange))
  expect(onChange).not.toHaveBeenCalled()
  const field = screen.getByRole('textbox', {
    name: 'Question 1, option 2',
  }) as HTMLInputElement
  field.focus()

  // another tab saved other texts: the same shape with `multiple` written out
  view.rerender(
    props([
      {
        text: 'Q2',
        multiple: false,
        options: [
          { text: 'c', correct: true },
          { text: 'd', correct: false },
        ],
      },
    ]),
  )
  expect(
    (
      screen.getByRole('textbox', {
        name: 'Question 1, text',
      }) as HTMLTextAreaElement
    ).value,
  ).toBe('Q2')
  expect(screen.getByRole('textbox', { name: 'Question 1, option 2' })).toBe(
    field,
  )
  expect(field.value).toBe('d')
  expect(document.activeElement).toBe(field)
  expect(onChange).not.toHaveBeenCalled()
})

test('[web-item-test/R1-S11] A resync of the payload while "Remove question" is open closes the dialog and puts focus on the first question, never on the page', () => {
  const two = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      text: `Q${i + 1}`,
      multiple: false,
      options: [
        { text: 'a', correct: true },
        { text: 'b', correct: false },
      ],
    }))
  const onChange = vi.fn()
  const props = (questions: unknown[]) => (
    <TestEditor
      payload={{ questions }}
      onChange={onChange}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
  const view = render(props(two(2)))
  fireEvent.click(screen.getByRole('button', { name: 'Remove question 1' }))
  expect(screen.getByRole('dialog')).toBeTruthy()
  // another tab saved one question: the first row's id is reused by position
  view.rerender(props(two(1)))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(onChange).not.toHaveBeenCalled()
  expect(
    screen.getAllByRole('textbox', { name: /^Question \d+, text$/ }),
  ).toHaveLength(1)
  // the opener survives but is now disabled: the first question's text has the focus
  expect(
    (
      screen.getByRole('button', {
        name: 'Remove question 1',
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true)
  expect(document.activeElement).toBe(
    screen.getByRole('textbox', { name: 'Question 1, text' }),
  )
  // the opener's own question went in the resync: it is detached, the focus lands there too
  view.rerender(props(two(3)))
  const detached = screen.getByRole('button', { name: 'Remove question 3' })
  detached.focus()
  fireEvent.click(detached)
  expect(screen.getByRole('dialog')).toBeTruthy()
  view.rerender(props(two(1)))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(detached.isConnected).toBe(false)
  expect(document.activeElement).toBe(
    screen.getByRole('textbox', { name: 'Question 1, text' }),
  )
})

test('[web-item-test/R1-S13] "Discard changes" shows the saved questions and the messages, the line and the marks of an earlier Save are gone', async () => {
  await openSaved([second, q('Three', [['a'], ['b']])])
  // a "kept" line and a message of an earlier Save
  fireEvent.click(several(1))
  expect(several(1).hasAttribute('aria-describedby')).toBe(true)
  typeText(2, '')
  await press()
  await waitFor(() => expect(marked()).toEqual(['text 2']))
  // the Save takes the notice; make it again after the Save
  fireEvent.click(several(1))
  fireEvent.click(marks(1)[0])
  fireEvent.click(marks(1)[2])
  fireEvent.click(discardButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(texts()[1][0]).toBe('Three'))
  expect(texts()[0]).toEqual(['Pick the colours', 'red', 'dog', 'blue'])
  expect(marked()).toEqual([])
  expect(correct(1)).toEqual([true, false, true])
  expect(several(1).checked).toBe(true)
  expect(groupEl().textContent).not.toContain(tr('kept'))
  expect(status().textContent).toBe('')
})

test('[web-item-test/R1-S13] "Load saved version" shows the saved questions', async () => {
  await openSaved([first], {
    [patch]: () => problem(409, 'VERSION_CONFLICT'),
    [`GET ${itemsPath}`]: () =>
      json([itemOf({ questions: [q('Saved elsewhere', [['x'], ['y']])] }, 4)]),
  })
  typeText(1, 'Mine')
  await press()
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(area(1).value).toBe('Saved elsewhere'))
  expect(optionInput(1, 1).value).toBe('x')
})

// ---- R2: the check and the messages -------------------------------------------------------

const m = {
  en: {
    text: 'Enter the question.',
    option: 'Enter the option.',
    dup: 'This option repeats an earlier one in this question. Each option must differ.',
    fewOptions: 'Add at least 2 options.',
    manyOptions: 'Use at most 10 options.',
    fewQuestions: 'Add at least 1 question.',
    manyQuestions: 'Use at most 25 questions.',
    several:
      'Mark one correct option, or turn on “Several answers are correct”.',
    textLong: 'The question is longer than 500 characters. Shorten it.',
    optionLong: 'The option is longer than 100 characters. Shorten it.',
  },
  ru: {
    text: 'Введите вопрос.',
    option: 'Введите вариант.',
    dup: 'Этот вариант уже есть выше в этом вопросе. Варианты не должны повторяться.',
    fewOptions: `Добавьте не меньше 2${NBSP}вариантов.`,
    manyOptions: `Допускается не больше 10${NBSP}вариантов.`,
    fewQuestions: `Добавьте не меньше 1${NBSP}вопроса.`,
    manyQuestions: `Допускается не больше 25${NBSP}вопросов.`,
    several:
      'Отметьте один верный вариант или включите «Верно несколько ответов».',
    textLong: `Вопрос длиннее 500${NBSP}символов. Сократите его.`,
    optionLong: `Вариант длиннее 100${NBSP}символов. Сократите его.`,
  },
}

// Every typed text of a draft: the question, then its options (adding options as needed).
function fillDraft(question: string, options: string[]) {
  while (marks(1).length < options.length) fireEvent.click(addOption(1))
  typeText(1, question)
  options.forEach((text, at) => typeOption(1, at + 1, text))
}

test.each([
  {
    run: 'the untouched draft',
    ui: 'en' as const,
    draft: true,
    fill: null as [string, string[]] | null,
    keys: {
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].options[0].text': ['REQUIRED'],
      'payload.questions[0].options[1].text': ['REQUIRED'],
    },
    shown: ['text 1', 'option 1.1', 'option 1.2'],
  },
  {
    run: 'a blank question and a tab option',
    ui: 'en' as const,
    draft: true,
    fill: ['   ', ['x', '\t']] as [string, string[]],
    keys: {
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].options[1].text': ['REQUIRED'],
    },
    shown: ['text 1', 'option 1.2'],
  },
  {
    run: 'a saved item with a blank option 2',
    ui: 'en' as const,
    draft: false,
    fill: null,
    keys: { 'payload.questions[0].options[1].text': ['REQUIRED'] },
    shown: ['option 1.2'],
  },
  {
    run: 'the untouched draft in Russian',
    ui: 'ru' as const,
    draft: true,
    fill: null,
    keys: {
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].options[0].text': ['REQUIRED'],
      'payload.questions[0].options[1].text': ['REQUIRED'],
    },
    shown: ['text 1', 'option 1.1', 'option 1.2'],
  },
  {
    run: 'the unit separator alone as option 1',
    ui: 'en' as const,
    draft: true,
    fill: ['Q', [U1F, 'y']] as [string, string[]],
    keys: { 'payload.questions[0].options[0].text': ['REQUIRED'] },
    shown: ['option 1.1'],
  },
])(
  '[web-item-test/R2-S1] Blank texts stop the Save, with a message under each blank input ($run)',
  async ({ ui, draft, fill, keys, shown }) => {
    await i18next.changeLanguage(ui)
    if (draft) await openDraft()
    else await openSaved([q('Q', [['a'], ['b']])])
    if (fill) fillDraft(fill[0], fill[1])
    if (!draft) typeOption(1, 2, '\t')
    await press()
    await waitFor(() => expect(marked().length).toBeGreaterThan(0))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(keys)
    expect(marked()).toEqual(shown)
    for (const name of shown) {
      const [kind, at] = name.split(' ')
      const [qn, on] = at.split('.').map(Number)
      const field = kind === 'text' ? area(qn) : optionInput(qn, on)
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(messageOf(field)).toBe(kind === 'text' ? m[ui].text : m[ui].option)
      const description = document.getElementById(
        field.getAttribute('aria-describedby')!,
      )!
      expect(description.querySelector('svg')).not.toBeNull()
      expect(description.hasAttribute('role')).toBe(false)
    }
    // focus on the first marked input, no banner, the texts stay, "Save" keeps its label
    const [kind, at] = shown[0].split(' ')
    const [qn, on] = at.split('.').map(Number)
    expect(document.activeElement).toBe(
      kind === 'text' ? area(qn) : optionInput(qn, on),
    )
    expect(banner()).toBeNull()
    expect(saveButton().disabled).toBe(false)
    expect(saveButton().textContent).toBe(bundle().items.editor.save)
    expect(note().textContent).toBe(
      draft
        ? bundle().items.draft.notSaved
        : bundle().items.editor.note.unsaved,
    )
    if (fill) expect(texts()[0]).toEqual([fill[0], ...fill[1]])

    // Enter in an option's input submits the same form as the Title field, whose submission
    // runs the same check; the question's text area is a native multi-line control
    expect(optionInput(1, 1).form).toBe(title().form)
    expect(area(1).tagName).toBe('TEXTAREA')
    expect(saveButton().type).toBe('submit')
    const before = checks.length
    fireEvent.submit(optionInput(1, 1).form!)
    await waitFor(() => expect(checks).toHaveLength(before + 1))
    expect(checks.at(-1)).toEqual(keys)
    expect(writes()).toEqual([])
  },
)

const r2s2 = [
  {
    list: 'a',
    options: ['a', 'b', 'a'],
    keys: { 'payload.questions[0].options[2].text': ['INVALID_FORMAT'] },
  },
  {
    list: 'b',
    options: ['a', 'a', 'a'],
    keys: {
      'payload.questions[0].options[1].text': ['INVALID_FORMAT'],
      'payload.questions[0].options[2].text': ['INVALID_FORMAT'],
    },
  },
  {
    list: 'c',
    options: ['a', '', 'a'],
    keys: {
      'payload.questions[0].options[1].text': ['REQUIRED'],
      'payload.questions[0].options[2].text': ['INVALID_FORMAT'],
    },
  },
  {
    list: 'd',
    options: ['', '', 'b'],
    keys: {
      'payload.questions[0].options[0].text': ['REQUIRED'],
      'payload.questions[0].options[1].text': ['REQUIRED'],
    },
  },
]

test.each(r2s2.flatMap((run) => [{ ...run, ui: 'en' as const }]))(
  '[web-item-test/R2-S2] A repeated option text is marked at every later option of its question ($list)',
  async ({ options, keys, ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved([
      q(
        'Q',
        options.map((text) => [text] as Opt),
      ),
    ])
    touch()
    await press()
    await waitFor(() => expect(marked().length).toBeGreaterThan(0))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(keys)
    const expected = Object.entries(keys).map(
      ([path]) => `option 1.${Number(/options\[(\d)\]/.exec(path)![1]) + 1}`,
    )
    expect(marked()).toEqual(expected)
    for (const [path, [code]] of Object.entries(keys)) {
      const at = Number(/options\[(\d)\]/.exec(path)![1]) + 1
      expect(messageOf(optionInput(1, at))).toBe(
        code === 'REQUIRED' ? m.en.option : m.en.dup,
      )
    }
    // never under the earliest
    expect(messageOf(optionInput(1, 1))).toBe(
      keys['payload.questions[0].options[0].text'] ? m.en.option : null,
    )
  },
)

test('[web-item-test/R2-S2] The repeat message is the Russian text, the same texts in two questions and two over-long texts are no repeat', async () => {
  await i18next.changeLanguage('ru')
  await openSaved([q('Q', [['a'], ['a']])], { [patch]: savesAs }, 'ru')
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['option 1.2']))
  expect(messageOf(optionInput(1, 2))).toBe(m.ru.dup)
  cleanup()

  await i18next.changeLanguage('en')
  await openSaved([q('One', [['x'], ['y']]), q('Two', [['x'], ['y']])], {
    [patch]: savesAs,
  })
  touch()
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(checks.at(-1)).toBeNull()
  cleanup()

  fetchMock.mockReset()
  const long = 'a'.repeat(101)
  await openSaved([q('Q', [[long], [long]])], { [patch]: savesAs })
  touch()
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(checks.at(-1)).toBeNull()
  expect(marked()).toEqual([])
})

const NB = ' '
test.each([
  { list: 'a', options: ['Go', 'go', ' go', 'go '] },
  { list: 'b', options: ['ёлка', 'елка', 'Ёлка'] },
  { list: 'c', options: ['é', 'é'] },
  { list: 'd', options: [NB, 'a'] },
  { list: 'e', options: [' ', '﻿', ' '] },
])(
  '[web-item-test/R2-S3] Only an exact repeat is a repeat, and a no-break space, a figure space and a byte-order mark are not blank ($list)',
  async ({ options }) => {
    await openSaved(
      [
        q(
          'Q',
          options.map((text) => [text] as Opt),
        ),
      ],
      {
        [patch]: savesAs,
      },
    )
    touch()
    await press()
    await waitFor(() => expect(writes()).toEqual([patch]))
    expect(checks.at(-1)).toBeNull()
    expect(
      (
        bodies[0] as { payload: { questions: ReturnType<typeof q>[] } }
      ).payload.questions[0].options.map((option) => option.text),
    ).toEqual(options)
    await waitFor(() =>
      expect(note().textContent).toBe(en.items.editor.note.saved),
    )
    expect(marked()).toEqual([])
  },
)

test('[web-item-test/R2-S3] A question whose text equals one of its options is allowed', async () => {
  await openSaved([q('same', [['same'], ['other']])], { [patch]: savesAs })
  touch()
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(checks.at(-1)).toBeNull()
})

test.each([
  {
    run: 'no question',
    ui: 'en' as const,
    questions: [] as unknown[],
    keys: { 'payload.questions': ['REQUIRED'] },
    message: m.en.fewQuestions,
  },
  {
    run: 'one option',
    ui: 'en' as const,
    questions: [q('Q', [['a']])],
    keys: { 'payload.questions[0].options': ['TOO_SHORT'] },
    message: m.en.fewOptions,
  },
  {
    run: 'no options',
    ui: 'en' as const,
    questions: [q('Q', [])],
    keys: { 'payload.questions[0].options': ['REQUIRED'] },
    message: m.en.fewOptions,
  },
  {
    run: 'one option, ru',
    ui: 'ru' as const,
    questions: [q('Q', [['a']])],
    keys: { 'payload.questions[0].options': ['TOO_SHORT'] },
    message: m.ru.fewOptions,
  },
])(
  '[web-item-test/R2-S4] No question or fewer than two options stop the Save with a message under the Add row and the banner ($run)',
  async ({ ui, questions, keys, message }) => {
    await i18next.changeLanguage(ui)
    await openSaved(questions, { [patch]: savesAs })
    touch()
    await press()
    await waitFor(() => expect(banner()).not.toBeNull())
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(keys)
    const messages =
      questions.length === 0 ? listMessages() : optionsMessages(1)
    expect(messages).toEqual([message])
    const item = (
      questions.length === 0
        ? groupEl().querySelector(':scope > div > div > ul > li')
        : inner(1).querySelector(':scope > ul > li')
    )!
    expect(item.querySelector('svg')).not.toBeNull()
    expect(item.closest('[role="alert"]')).toBeNull()
    expect(marked()).toEqual([])
    expect(banner()!.textContent).toBe(bundle().errors.VALIDATION_FAILED)
    expect(document.activeElement).toBe(saveButton())

    // the Add rows stay usable: a question or an option is added, Save pressed again, the
    // message and the banner are gone before the check runs again
    if (questions.length === 0) {
      fireEvent.click(addQuestion())
      typeText(1, 'Q')
      typeOption(1, 1, 'a')
      typeOption(1, 2, 'b')
    } else {
      if (marks(1).length === 0) fireEvent.click(addOption(1))
      fireEvent.click(addOption(1))
      typeOption(1, 1, 'a')
      typeOption(1, 2, 'b')
    }
    fireEvent.click(saveButton())
    await waitFor(() => expect(writes()).toEqual([patch]))
    expect(listMessages()).toEqual([])
    expect(banner()).toBeNull()
  },
)

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-test/R2-S5] Everything the check finds is shown at once, on both levels, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved([
      q('', [['only']]),
      q('Two', [['a'], ['a'], ['']]),
      q('Three', [
        ['x', true],
        ['y', true],
      ]),
    ])
    touch()
    await press()
    await waitFor(() => expect(marked().length).toBeGreaterThan(0))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].options': ['TOO_SHORT'],
      'payload.questions[1].options[1].text': ['INVALID_FORMAT'],
      'payload.questions[1].options[2].text': ['REQUIRED'],
      'payload.questions[2].options': ['INVALID_FORMAT'],
    })
    expect(marked()).toEqual(['text 1', 'option 2.2', 'option 2.3'])
    expect(messageOf(area(1))).toBe(m[ui].text)
    expect(messageOf(optionInput(2, 2))).toBe(m[ui].dup)
    expect(messageOf(optionInput(2, 3))).toBe(m[ui].option)
    expect(optionsMessages(1)).toEqual([m[ui].fewOptions])
    expect(optionsMessages(3)).toEqual([m[ui].several])
    expect(document.activeElement).toBe(area(1))
    // the two list-level keys have no input to mark: the banner is shown
    expect(banner()!.textContent).toBe(bundle().errors.VALIDATION_FAILED)
  },
)

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-test/R2-S6] Several correct options with `multiple` not true are shown as checkboxes and refused, never unmarked silently, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    const stored = {
      text: 'Q',
      options: [
        { text: 'a', correct: true },
        { text: 'b', correct: true },
        { text: 'c', correct: false },
      ],
    }
    await openSaved([stored], { [patch]: savesAs })
    touch()
    // what is stored is what is shown
    expect(marks(1).map((mark) => mark.type)).toEqual([
      'checkbox',
      'checkbox',
      'checkbox',
    ])
    expect(several(1).checked).toBe(false)
    expect(correct(1)).toEqual([true, true, false])
    expect(
      within(inner(1)).queryByRole('button', { name: tr('clearCorrect') }),
    ).toBeNull()
    expect(groupEl().textContent).not.toContain(tr('kept'))

    await press()
    await waitFor(() => expect(optionsMessages(1)).toHaveLength(1))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({
      'payload.questions[0].options': ['INVALID_FORMAT'],
    })
    expect(optionsMessages(1)).toEqual([m[ui].several])
    expect(banner()).not.toBeNull()
    expect(correct(1)).toEqual([true, true, false])

    // "Several" checked: the next Save sends `multiple` true and both marks
    fireEvent.click(several(1))
    fireEvent.click(saveButton())
    await waitFor(() => expect(writes()).toEqual([patch]))
    expect(
      (bodies[0] as { payload: { questions: ReturnType<typeof q>[] } }).payload
        .questions[0],
    ).toEqual(q('Q', [['a', true], ['b', true], ['c']], true))
    expect(optionsMessages(1)).toEqual([])
    expect(banner()).toBeNull()
  },
)

test('[web-item-test/R2-S6] Unchecking one of two stored marks turns the marks to radios in place, with no "kept" line', async () => {
  await openSaved(
    [
      {
        text: 'Q',
        options: [
          { text: 'a', correct: true },
          { text: 'b', correct: true },
        ],
      },
    ],
    { [patch]: savesAs },
  )
  touch()
  const before = marks(1)
  before[1].focus()
  fireEvent.click(marks(1)[1])
  expect(marks(1)).toEqual(before)
  expect(marks(1).map((mark) => mark.type)).toEqual(['radio', 'radio'])
  expect(several(1).checked).toBe(false)
  expect(clearCorrect(1).disabled).toBe(false)
  expect(document.activeElement).toBe(before[1])
  expect(groupEl().textContent).not.toContain(tr('kept'))
  const last = emitted.at(-1)!.questions as ReturnType<typeof q>[]
  expect(last[0].multiple).toBe(false)
  expect(last[0].options.map((option) => option.correct)).toEqual([true, false])
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([patch]))
})

type Place =
  | { at: 'text'; q: number }
  | { at: 'option'; q: number; o: number }
  | { at: 'options'; q: number }
  | { at: 'list' }

const generic = (code: string) => en.fieldErrors[code as 'REQUIRED']
const r2s7 = (
  [
    ['payload.questions[1].text', 'REQUIRED', { at: 'text', q: 2 }, 'text'],
    ['payload.questions[1].text', 'TOO_LONG', { at: 'text', q: 2 }, 'textLong'],
    [
      'payload.questions[0].options[2].text',
      'REQUIRED',
      { at: 'option', q: 1, o: 3 },
      'option',
    ],
    [
      'payload.questions[0].options[2].text',
      'TOO_LONG',
      { at: 'option', q: 1, o: 3 },
      'optionLong',
    ],
    [
      'payload.questions[0].options[2].text',
      'INVALID_FORMAT',
      { at: 'option', q: 1, o: 3 },
      'dup',
    ],
    [
      'payload.questions[0].options',
      'REQUIRED',
      { at: 'options', q: 1 },
      'fewOptions',
    ],
    [
      'payload.questions[0].options',
      'TOO_SHORT',
      { at: 'options', q: 1 },
      'fewOptions',
    ],
    [
      'payload.questions[0].options',
      'TOO_LONG',
      { at: 'options', q: 1 },
      'manyOptions',
    ],
    [
      'payload.questions[0].options',
      'INVALID_FORMAT',
      { at: 'options', q: 1 },
      'several',
    ],
    ['payload.questions', 'REQUIRED', { at: 'list' }, 'fewQuestions'],
    ['payload.questions', 'TOO_SHORT', { at: 'list' }, 'fewQuestions'],
    ['payload.questions', 'TOO_LONG', { at: 'list' }, 'manyQuestions'],
    ['payload.questions[1]', 'REQUIRED', { at: 'text', q: 2 }, null],
    ['payload.questions[1]', 'INVALID_TYPE', { at: 'text', q: 2 }, null],
    [
      'payload.questions[1].multiple',
      'INVALID_TYPE',
      { at: 'text', q: 2 },
      null,
    ],
    [
      'payload.questions[0].options[1]',
      'REQUIRED',
      { at: 'option', q: 1, o: 2 },
      null,
    ],
    [
      'payload.questions[0].options[1].correct',
      'REQUIRED',
      { at: 'option', q: 1, o: 2 },
      null,
    ],
    [
      'payload.questions[0].options[1].correct',
      'INVALID_TYPE',
      { at: 'option', q: 1, o: 2 },
      null,
    ],
    [
      'payload.questions[0].options[1].text',
      'INVALID_TYPE',
      { at: 'option', q: 1, o: 2 },
      null,
    ],
    [
      'payload.questions[0].options',
      'INVALID_TYPE',
      { at: 'options', q: 1 },
      null,
    ],
    ['payload.questions', 'INVALID_TYPE', { at: 'list' }, null],
  ] as [string, string, Place, keyof typeof m.en | null][]
).flatMap(([field, code, place, key]) =>
  (['en', 'ru'] as const).map((ui) => ({ field, code, place, key, ui })),
)

test.each(r2s7.filter(({ ui, key }) => ui === 'en' || key !== null))(
  "[web-item-test/R2-S7] A backend 400 is mapped to the question's or option's input and a message ($field $code, $ui)",
  async ({ field, code, place, key, ui }) => {
    await i18next.changeLanguage(ui)
    const three = (name: string) => q(name, [['a'], ['b'], ['c']])
    await openSaved(
      [three('One'), three('Two')],
      { [patch]: () => invalid([{ field, code }]) },
      ui === 'ru' ? 'ru' : null,
    )
    touch()
    await press()
    const expected = key === null ? generic(code) : m[ui][key]
    if (place.at === 'list' || place.at === 'options') {
      await waitFor(() => expect(banner()).not.toBeNull())
      expect(
        place.at === 'list' ? listMessages() : optionsMessages(place.q),
      ).toEqual([expected])
      expect(marked()).toEqual([])
    } else {
      const target =
        place.at === 'text' ? area(place.q) : optionInput(place.q, place.o)
      await waitFor(() => expect(marked()).toHaveLength(1))
      expect(messageOf(target)).toBe(expected)
      await waitFor(() => expect(document.activeElement).toBe(target))
    }
    // the typed texts stay
    expect(texts()).toEqual([
      ['One', 'a', 'b', 'c'],
      ['Two', 'a', 'b', 'c'],
    ])
  },
)

test('[web-item-test/R2-S8] The check and a 400 read the same', async () => {
  const questions = [q('Q', [['a'], ['a']])]
  await openSaved(questions)
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['option 1.2']))
  expect(checks.at(-1)).toEqual({
    'payload.questions[0].options[1].text': ['INVALID_FORMAT'],
  })
  expect(messageOf(optionInput(1, 2))).toBe(m.en.dup)
  cleanup()

  // the Editor given the same `errors` through its prop, as a 400 delivers them
  const props = (errors: PayloadErrors) => (
    <TestTree questions={questions} errors={errors} />
  )
  const view = render(
    props({ 'payload.questions[0].options[1].text': ['INVALID_FORMAT'] }),
  )
  const field = (number: number) =>
    screen.getByRole('textbox', { name: `Question 1, option ${number}` })
  expect(messageOf(field(2))).toBe(m.en.dup)
  expect(field(2).getAttribute('aria-invalid')).toBe('true')

  // a code with no message of its own at a path falls back to `fieldErrors.<code>`
  view.rerender(
    props({ 'payload.questions[0].options[1].text': ['INVALID_TYPE'] }),
  )
  expect(messageOf(field(2))).toBe(en.fieldErrors.INVALID_TYPE)
  expect(messageOf(field(1))).toBeNull()
})

function TestTree({
  questions,
  errors,
}: {
  questions: unknown[]
  errors: PayloadErrors
}) {
  return (
    <TestEditor
      payload={{ questions }}
      onChange={() => {}}
      errors={errors}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
}

test('[web-item-test/R2-S10] A message goes with its question or option, stays while the teacher types and is gone at the next Save', async () => {
  await openSaved([q('', [['a'], ['b']]), q('B', [['c'], [''], ['d']])])
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['text 1', 'option 2.2']))
  expect(checks.at(-1)).toEqual({
    'payload.questions[0].text': ['REQUIRED'],
    'payload.questions[1].options[1].text': ['REQUIRED'],
  })

  // "Down: Question 1": each message and mark moved with its question or option
  fireEvent.click(down(1))
  expect(texts().map(([text]) => text)).toEqual(['B', ''])
  expect(marked()).toEqual(['option 1.2', 'text 2'])
  expect(messageOf(area(2))).toBe(m.en.text)
  expect(messageOf(optionInput(1, 2))).toBe(m.en.option)

  // typing keeps the message and the mark: the list is not a live check
  typeOption(1, 2, 'x')
  expect(marked()).toEqual(['option 1.2', 'text 2'])
  expect(messageOf(optionInput(1, 2))).toBe(m.en.option)

  // the removal of "c" leaves the others under their own inputs; an added option has none
  fireEvent.click(button(`${tr('removeOption')}: c`))
  expect(marked()).toEqual(['option 1.1', 'text 2'])
  fireEvent.click(addOption(1))
  expect(marked()).toEqual(['option 1.1', 'text 2'])
  expect(messageOf(optionInput(1, 3))).toBeNull()
  expect(optionInput(1, 3).hasAttribute('aria-invalid')).toBe(false)

  // the removal of a question takes its messages with it
  fireEvent.click(removeQuestion(2))
  confirmRemove()
  expect(marked()).toEqual(['option 1.1'])

  // the next Save: every message and mark is gone and comes back only where the check finds
  // an error again
  await press()
  await waitFor(() => expect(marked()).toEqual(['option 1.3']))
  expect(checks.at(-1)).toEqual({
    'payload.questions[0].options[2].text': ['REQUIRED'],
  })
  expect(optionInput(1, 1).hasAttribute('aria-invalid')).toBe(false)
  expect(groupEl().querySelector('[role="alert"], [aria-live]')).toBeNull()
  expect(writes()).toEqual([])
})

test.each([
  {
    run: 'a question index the payload does not have',
    errors: [{ field: 'payload.questions[9].text', code: 'REQUIRED' }],
  },
  {
    run: 'an unknown field',
    errors: [{ field: 'payload.questions[0].extra', code: 'UNKNOWN_FIELD' }],
  },
  {
    run: 'the bare payload',
    errors: [{ field: 'payload', code: 'INVALID_FORMAT' }],
  },
  {
    run: 'the unchecked flag',
    errors: [{ field: 'payload.unchecked', code: 'INVALID_TYPE' }],
  },
])(
  '[web-item-test/R2-S11] An error the Editor cannot place falls back to the banner ($run)',
  async ({ errors }) => {
    await openSaved([q('A', [['a'], ['b']]), q('B', [['c'], ['d']])], {
      [patch]: () => invalid(errors),
    })
    touch()
    await press()
    await waitFor(() => expect(banner()).not.toBeNull())
    expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
    expect(marked()).toEqual([])
    expect(listMessages()).toEqual([])
    expect(optionsMessages(1)).toEqual([])
    await waitFor(() => expect(document.activeElement).toBe(saveButton()))
  },
)

test('[web-item-test/R2-S11] Two keys for one input mark it once and the banner is added beside its message', async () => {
  await openSaved([q('A', [['a'], ['b']]), q('B', [['c'], ['d']])], {
    [patch]: () =>
      invalid([
        { field: 'payload.questions[0].options[0].text', code: 'REQUIRED' },
        { field: 'payload.questions[0].options[0]', code: 'REQUIRED' },
      ]),
  })
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['option 1.1']))
  expect(messageOf(optionInput(1, 1))).toBe(m.en.option)
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  await waitFor(() => expect(document.activeElement).toBe(optionInput(1, 1)))
})

test('[web-item-test/R2-S13] A 400 that arrives after a question was moved or removed during the Save is mapped by the ids of the Save press', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  const three = (name: string) => q(name, [['a'], ['b'], ['c']])
  await openSaved([three('A'), three('B'), three('C')], {
    [patch]: async () => {
      await gate
      return invalid([
        { field: 'payload.questions[0].options[1].text', code: 'REQUIRED' },
        { field: 'payload.questions[1].text', code: 'REQUIRED' },
      ])
    },
  })
  touch()
  const save = saveButton()
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(save.getAttribute('aria-busy')).toBe('true')

  // while the request is out the structure buttons stay enabled
  expect(addQuestion().disabled).toBe(false)
  expect(addOption(1).disabled).toBe(false)
  expect(removeQuestion(2).disabled).toBe(false)
  expect(down(1).disabled).toBe(false)
  fireEvent.click(removeQuestion(2))
  confirmRemove()
  fireEvent.click(down(1))
  expect(texts().map(([text]) => text)).toEqual(['C', 'A'])
  expect(addQuestion().disabled).toBe(false)

  held.release()
  // the key of question A found it by its id; the key of the removed B shows nothing
  await waitFor(() => expect(marked()).toEqual(['option 2.2']))
  expect(messageOf(optionInput(2, 2))).toBe(m.en.option)
  await waitFor(() => expect(document.activeElement).toBe(optionInput(2, 2)))
  // one input marked for two keys: the banner is added
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(texts().map(([text]) => text)).toEqual(['C', 'A'])
  expect(addQuestion().disabled).toBe(false)
  expect(writes()).toEqual([patch])
})
