import {
  act,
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
import { catalogueRowOf } from '../catalogue'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
  type PayloadErrors,
} from '../registry'
import { NumericEditor, type NumericPayload } from './Editor'
import rowStyles from '../rowList/RowList.module.css'

// The numeric Editor over a test registry (web-item-numeric R1 and R2): the lesson page with
// the backend answered by `fetch` stubs. The tests give the page the numeric entry with its
// Editor wrapped in a spy (so the payload and the registered check can be read), through
// `ItemTypesContext`.

const fetchMock = vi.fn()

const emitted: NumericPayload[] = []
const checks: (PayloadErrors | null | undefined)[] = []

// The Editor with a spy on `onChange` and on the result of the registered check.
function SpiedEditor(props: EditorProps<NumericPayload>) {
  return (
    <NumericEditor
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

const row = catalogueRowOf('numeric')
const numericEntry: AnyItemTypeEntry = {
  code: row.code,
  names: row.names,
  icon: row.icon,
  initialPayload: () => null,
  draftPayload: () => ({
    questions: [{ text: '', answer: '', tolerance: '0' }],
  }),
  outlineText: () => '',
  Editor: SpiedEditor,
  project: (payload: unknown) => payload,
  View: () => null,
}
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== row.code),
  numericEntry,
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
const NBSP = '\u00a0'
const NNBSP = '\u202f'
const U1F = String.fromCharCode(0x1f)

// A question as the payload holds it.
type Q = { text: string; answer: string; tolerance: string; unit?: string }
const q = (text: string, answer = '1', tolerance = '0', unit?: string): Q => ({
  text,
  answer,
  tolerance,
  ...(unit === undefined ? {} : { unit }),
})

function itemOf(payload: unknown, version = 1) {
  return {
    id: 'n1',
    type: 'numeric',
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
const patch = `PATCH ${itemsPath}/n1`
const post = `POST ${itemsPath}`

const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .map(
      ([url, init]) =>
        `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`,
    )
    .filter((call) => !call.startsWith('GET '))
const sentPayload = (at = 0) =>
  (bodies[at] as { payload: { questions: Q[] } }).payload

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
const label = () => bundle().items.numeric.label
const groupEl = () => within(pane()).getByRole('group', { name: label() })
const tr = (key: string, values?: Record<string, unknown>) =>
  i18next.t(`items.numeric.${key}`, values) as string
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
const input = (number: number, key: string) =>
  within(inner(number)).getByRole('textbox', {
    name: tr(key),
  }) as HTMLInputElement
const answer = (number: number) => input(number, 'answerLabel')
const tolerance = (number: number) => input(number, 'toleranceLabel')
const unit = (number: number) => input(number, 'unitLabel')
const button = (name: string | RegExp, scope: HTMLElement = pane()) =>
  within(scope).getByRole('button', { name }) as HTMLButtonElement
const saveButton = () => button(bundle().items.editor.save)
const discardButton = () => button(bundle().items.editor.discard)
const addQuestion = () => button(tr('addQuestion'), groupEl())
const removeQuestion = (number: number) =>
  button(tr('removeQuestionFor', { number }))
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
const questionCounter = () =>
  within(groupEl()).getByText(
    i18next.language === 'ru' ? /^Вопросов: / : /^Questions: /,
  ) as HTMLElement
const typeText = (number: number, value: string) =>
  fireEvent.change(area(number), { target: { value } })
const typeIn = (field: HTMLInputElement, value: string) =>
  fireEvent.change(field, { target: { value } })
// What the browser does when the teacher types or pastes with a caret: the value and the caret
// change, then an `input` event comes (`fireEvent.change` would put the caret at the end).
function typeAt(field: HTMLInputElement, value: string, caret = value.length) {
  field.focus()
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!.call(field, value)
  field.setSelectionRange(caret, caret)
  fireEvent.input(field)
}
const leave = (field: HTMLInputElement) => act(() => field.blur())
const sent = (at = -1) => (emitted.at(at) as { questions: Q[] }).questions

const messageOf = (field: HTMLElement) => {
  const ids = (field.getAttribute('aria-describedby') ?? '').split(' ')
  const found = ids
    .map((id) => document.getElementById(id))
    .find((element) => element?.querySelector('svg'))
  return found ? found.textContent : null
}
// The inputs marked invalid, as "text 1", "answer 2", in document order.
const marked = () =>
  blocks().flatMap((_, index) => {
    const at = index + 1
    const fields: [string, HTMLElement][] = [
      [`text ${at}`, area(at)],
      [`answer ${at}`, answer(at)],
      [`tolerance ${at}`, tolerance(at)],
      [`unit ${at}`, unit(at)],
    ]
    return fields
      .filter(([, field]) => field.getAttribute('aria-invalid') === 'true')
      .map(([name]) => name)
  })
const listMessages = () =>
  Array.from(groupEl().querySelectorAll(':scope > div > div > ul > li')).map(
    (li) => li.textContent,
  )
const values = () =>
  blocks().map((_, at) => [
    area(at + 1).value,
    answer(at + 1).value,
    tolerance(at + 1).value,
    unit(at + 1).value,
  ])

async function openSaved(
  questions: unknown,
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
  backend([itemOf({ questions })], routes, targetLanguage)
  open('?item=n1')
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
      name: new RegExp(bundle().items.types.numeric.full),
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

const speed = q(
  'A train covers 120 km in 2 hours. How fast is it?',
  '60',
  '0',
  'km/h',
)
const freezing = q('Freezing point of the solution?', '-0.5', '0.1')
const speedRu = q(
  'Поезд проходит 120 км за 2 часа. Какая у него скорость?',
  '60',
  '0',
  'км/ч',
)
const freezingRu = q('Температура замерзания раствора?', '-0.5', '0.1')

// ---- R1: the editor ---------------------------------------------------------------------

test.each([
  {
    ui: 'en' as const,
    target: null,
    questions: [speed, freezing],
    hint: 'Add 1 to 25 questions. Each has a correct number and a tolerance; the unit is optional. Use a dot or a comma for decimals. A question is up to 500 characters, a unit up to 20; a number has up to 15 digits before the decimal point and 10 after it.',
    names: {
      area: 'Question 1, text',
      answer: 'Correct answer',
      tolerance: 'Tolerance',
      unit: 'Unit (optional)',
      up: 'Up: Question 1',
      down: 'Down: Question 1',
      remove: 'Remove question 1',
      toleranceHint: 'Answers within this distance are correct; 0 for exact.',
      addQuestion: 'Add question',
      questions: 'Questions: 2 of 25',
      heading2: 'Question 2',
    },
  },
  {
    ui: 'ru' as const,
    target: 'ru',
    questions: [speedRu, freezingRu],
    hint: `Добавьте от 1 до 25${NBSP}вопросов. В каждом есть верное число и допуск, единица измерения не обязательна. Десятичный разделитель: точка или запятая. Длина вопроса до 500${NBSP}символов, единицы измерения до 20; в числе до 15${NBSP}цифр до разделителя и до 10 после него.`,
    names: {
      area: 'Вопрос 1, текст',
      answer: 'Верный ответ',
      tolerance: 'Допуск',
      unit: 'Единица измерения (необязательно)',
      up: 'Вверх: Вопрос 1',
      down: 'Вниз: Вопрос 1',
      remove: 'Удалить вопрос 1',
      toleranceHint:
        'Ответы в пределах этого расстояния считаются верными; 0 означает точное совпадение.',
      addQuestion: 'Добавить вопрос',
      questions: 'Вопросов: 2 из 25',
      heading2: 'Вопрос 2',
    },
  },
])(
  '[web-item-numeric/R1-S2] The editor is a labelled group of question blocks with named controls, UI language $ui',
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
    expect(
      hintElement.compareDocumentPosition(groupEl().querySelector('ol')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // one ordered list, each `<li>` holding one inner group named by its level-3 heading
    expect(blocks()).toHaveLength(2)
    blocks().forEach((item, at) => {
      expect(item.hasAttribute('role')).toBe(false)
      expect(item.querySelectorAll(':scope > [role="group"]')).toHaveLength(1)
      const heading = item.querySelector('h3')!
      expect(heading.textContent).toBe(
        tr('questionHeading', { number: at + 1 }),
      )
      expect(inner(at + 1).getAttribute('aria-labelledby')).toBe(heading.id)
    })
    expect(inner(2).querySelector('h3')!.textContent).toBe(names.heading2)

    // the text area: named, the stored text, two rows, the content language, no `maxlength`,
    // its label visually hidden
    expect(area(1).value).toBe(questions[0].text)
    expect(area(1).name).toBe('')
    expect(area(1).rows).toBe(2)
    expect(area(1).lang).toBe(target ?? 'en')
    expect(area(1).hasAttribute('maxlength')).toBe(false)
    expect((area(1).labels![0] as HTMLElement).className).toContain(
      'visuallyHidden',
    )
    expect(area(1).getAttribute('aria-label')).toBeNull()
    expect(button(names.up).disabled).toBe(true)
    expect(button(names.down).disabled).toBe(false)
    expect(button(names.remove).disabled).toBe(false)
    expect(button(names.up).className).toContain('muted')

    // three labelled inputs of each question with the stored values
    expect(values()).toEqual([
      [questions[0].text, '60', '0', questions[0].unit],
      [questions[1].text, '-0.5', '0.1', ''],
    ])
    for (const at of [1, 2]) {
      for (const field of [answer(at), tolerance(at), unit(at)]) {
        expect(field.type).toBe('text')
        expect(field.hasAttribute('maxlength')).toBe(false)
        expect(field.hasAttribute('placeholder')).toBe(false)
        expect(field.labels![0].textContent).toBeTruthy()
      }
      expect(unit(at).lang).toBe(target ?? 'en')
      expect(answer(at).hasAttribute('lang')).toBe(false)
      expect(tolerance(at).hasAttribute('lang')).toBe(false)
    }
    expect(answer(1).labels![0].textContent).toBe(names.answer)
    expect(tolerance(1).labels![0].textContent).toBe(names.tolerance)
    expect(unit(1).labels![0].textContent).toBe(names.unit)

    // the hint under the tolerance of every question is its description
    for (const at of [1, 2]) {
      const hinted = document.getElementById(
        tolerance(at).getAttribute('aria-describedby')!,
      )!
      expect(hinted.textContent).toBe(names.toleranceHint)
      expect(hinted.className).toContain('hint')
      expect(answer(at).hasAttribute('aria-describedby')).toBe(false)
    }

    // "Add question" with the counter under the last question
    expect(addQuestion().textContent).toContain(names.addQuestion)
    expect(addQuestion().querySelector('svg')).not.toBeNull()
    expect(questionCounter().textContent).toBe(names.questions)
    expect(questionCounter().hasAttribute('role')).toBe(false)
    expect(note().textContent).toBe(bundle().items.editor.note.saved)
    expect(emitted).toEqual([])
  },
)

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-numeric/R1-S4] The counter follows the list, and the limits are native disabled controls, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved([q('A')])
    const counter = (count: number) =>
      ui === 'ru' ? `Вопросов: ${count} из 25` : `Questions: ${count} of 25`

    expect(questionCounter().textContent).toBe(counter(1))
    expect(removeQuestion(1).disabled).toBe(true)
    expect(up(1).disabled).toBe(true)
    expect(down(1).disabled).toBe(true)

    for (let count = 2; count <= 25; count += 1) fireEvent.click(addQuestion())
    expect(blocks()).toHaveLength(25)
    expect(addQuestion().disabled).toBe(true)
    expect(questionCounter().textContent).toBe(counter(25))
    expect(up(1).disabled).toBe(true)
    expect(down(25).disabled).toBe(true)
    expect(up(2).disabled).toBe(false)
    expect(removeQuestion(25).disabled).toBe(false)
    // a disabled control shows no tooltip, and the counter is no live region
    expect(addQuestion().getAttribute('title')).toBeNull()
    expect(
      questionCounter().closest('[aria-live], [role="status"], [role="alert"]'),
    ).toBeNull()

    fireEvent.click(removeQuestion(25))
    fireEvent.click(
      button(tr('removeDialog.confirm'), screen.getByRole('dialog')),
    )
    expect(blocks()).toHaveLength(24)
    expect(addQuestion().disabled).toBe(false)
    expect(questionCounter().textContent).toBe(counter(24))
    expect(questionCounter().className).toContain('counter')
  }, // 24 rows are added one click at a time, each a render of the whole list and several
  // accessible-name lookups: 5.3 to 7.0 s here under a machine load of 30 or more (10 cores),
  // over the 5 s default.
  30_000,
)

test('[web-item-numeric/R1-S5] Typing emits the questions as typed with trimmed numbers and a blank unit left out, mounting emits nothing', async () => {
  await openSaved([speed, freezing])
  expect(emitted).toEqual([])
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  typeIn(answer(1), '605')
  expect(emitted).toHaveLength(1)
  expect(sent()).toEqual([q(speed.text, '605', '0', 'km/h'), freezing])
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  typeIn(answer(1), '60')
  expect(emitted).toHaveLength(2)
  expect(sent()).toEqual([speed, freezing])
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  // outer whitespace is trimmed in the payload at once and in the field on blur
  const field = answer(1)
  field.focus()
  typeIn(field, ' 12.5 ')
  expect(field.value).toBe(' 12.5 ')
  expect(sent()[0].answer).toBe('12.5')
  leave(field)
  expect(field.value).toBe('12.5')
  // U+00A0 and U+202F count as outer whitespace
  field.focus()
  typeIn(field, `${NBSP}12.5${NNBSP}`)
  expect(sent()[0].answer).toBe('12.5')
  leave(field)
  expect(field.value).toBe('12.5')
  // the blur changed no payload: nothing was emitted by it
  expect(emitted).toHaveLength(4)

  typeText(1, 'Line one\nLine two')
  expect(sent()[0].text).toBe('Line one\nLine two')
  // a blank unit is no key; a non-blank one stays as typed
  typeIn(unit(2), '  ')
  expect(sent()[1]).toEqual(freezing)
  expect('unit' in sent()[1]).toBe(false)
  typeIn(unit(2), 'km/h ')
  expect(sent()[1]).toEqual({ ...freezing, unit: 'km/h ' })
  expect(sent()).toHaveLength(2)
  for (const { questions } of emitted as { questions: Q[] }[]) {
    for (const each of questions) {
      expect(typeof each.answer).toBe('string')
      expect(typeof each.tolerance).toBe('string')
    }
  }
  expect(writes()).toEqual([])
})

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-numeric/R1-S6] A comma becomes a dot at once with the caret kept, a paste too, and nothing else is changed or filtered, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved([q('', '', '0', '')])
    const field = answer(1)
    typeAt(field, '15')
    expect(field.value).toBe('15')
    // the comma between 1 and 5
    typeAt(field, '1,5', 2)
    expect(field.value).toBe('1.5')
    expect(field.selectionStart).toBe(2)
    expect(field.selectionEnd).toBe(2)
    expect(sent()[0].answer).toBe('1.5')
    const calls = emitted.length

    // a paste of "-0,25" over the tolerance: the minus is not refused while typing
    typeAt(tolerance(1), '-0,25')
    expect(tolerance(1).value).toBe('-0.25')
    expect(sent()[0].tolerance).toBe('-0.25')

    // a paste of " 12,5 " over the answer: shown with its spaces while focused, trimmed in the
    // payload and on blur
    typeAt(field, ' 12,5 ')
    expect(field.value).toBe(' 12.5 ')
    expect(sent()[0].answer).toBe('12.5')
    leave(field)
    expect(field.value).toBe('12.5')
    expect(emitted.length).toBeGreaterThan(calls)

    // nothing is filtered, cut or replaced while typing
    for (const odd of ['1 000', '1e3', '−5', '٣']) {
      typeAt(field, odd)
      expect(field.value).toBe(odd)
      expect(sent()[0].answer).toBe(odd)
    }

    // a comma stays in the question text and in the unit
    typeText(1, 'Hello, world')
    typeIn(unit(1), 'm,s')
    expect(sent()[0].text).toBe('Hello, world')
    expect(sent()[0].unit).toBe('m,s')
    expect(area(1).value).toBe('Hello, world')
    expect(unit(1).value).toBe('m,s')
    expect(writes()).toEqual([])
  },
)

test('[web-item-numeric/R1-S6] A comma typed while an input method composes is converted when the composition ends, and no character is duplicated or dropped', async () => {
  await openSaved([q('A', '', '0')])
  const field = answer(1)
  field.focus()
  fireEvent.compositionStart(field)
  typeAt(field, '1,')
  // not rewritten under the composition
  expect(field.value).toBe('1,')
  typeAt(field, '1,5')
  expect(field.value).toBe('1,5')
  field.setSelectionRange(2, 2)
  fireEvent.compositionEnd(field)
  expect(field.value).toBe('1.5')
  expect(field.selectionStart).toBe(2)
  expect(sent()[0].answer).toBe('1.5')
  // after the composition the next comma converts at once again
  typeAt(field, '1.5,', 4)
  expect(field.value).toBe('1.5.')
})

test('[web-item-numeric/R1-S6] A blur ends a composition that never sent its end, and a comma typed later and the blurred value are converted', async () => {
  await openSaved([q('A', '', '0')])
  const field = answer(1)
  field.focus()
  fireEvent.compositionStart(field)
  typeAt(field, '1,5')
  expect(field.value).toBe('1,5')
  expect(sent()[0].answer).toBe('1,5')
  // no compositionend: the blur converts what the field holds
  leave(field)
  expect(field.value).toBe('1.5')
  expect(sent()[0].answer).toBe('1.5')
  // and the field converts at once again
  typeAt(field, '1.5,', 4)
  expect(field.value).toBe('1.5.')
})

test('[web-item-numeric/R1-S7] The number inputs are text inputs with the keyboard hints and no autocorrection', async () => {
  await openSaved([speed])
  expect(answer(1).type).toBe('text')
  expect(answer(1).getAttribute('inputmode')).toBe('text')
  expect(tolerance(1).type).toBe('text')
  expect(tolerance(1).getAttribute('inputmode')).toBe('decimal')
  expect(unit(1).type).toBe('text')
  for (const field of [answer(1), tolerance(1)]) {
    expect(field.getAttribute('autocomplete')).toBe('off')
    expect(field.getAttribute('autocorrect')).toBe('off')
    expect(field.getAttribute('autocapitalize')).toBe('off')
    expect(field.getAttribute('spellcheck')).toBe('false')
  }
  // a unit keeps its case on a phone and spell check stays on
  expect(unit(1).getAttribute('autocapitalize')).toBe('off')
  expect(unit(1).getAttribute('autocorrect')).toBe('off')
  expect(unit(1).hasAttribute('spellcheck')).toBe(false)
  expect(pane().querySelector('input[type="number"]')).toBeNull()

  // a paste is never prevented
  for (const field of [answer(1), tolerance(1), unit(1)]) {
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    expect(field.dispatchEvent(paste)).toBe(true)
  }
  typeAt(answer(1), '1,5')
  expect(answer(1).value).toBe('1.5')
})

test('[web-item-numeric/R1-S8] "Add question" appends a block with the tolerance "0" and puts focus on its text area', async () => {
  await openSaved([speed, freezing])
  const first = tolerance(1)
  fireEvent.click(addQuestion())
  expect(blocks()).toHaveLength(3)
  expect(inner(3).querySelector('h3')!.textContent).toBe('Question 3')
  expect(area(3).value).toBe('')
  expect(answer(3).value).toBe('')
  expect(tolerance(3).value).toBe('0')
  expect(unit(3).value).toBe('')
  expect(questionCounter().textContent).toBe('Questions: 3 of 25')
  expect(emitted).toHaveLength(1)
  expect(sent()).toEqual([speed, freezing, q('', '', '0')])
  expect(document.activeElement).toBe(area(3))
  expect(document.activeElement).not.toBe(document.body)
  expect(tolerance(1)).toBe(first)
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
    body: 'Question 2 and its answer are removed from the editor. The item changes when you save.',
    keep: 'Keep question',
    remove: 'Remove question',
    close: 'Close dialog',
  },
  {
    ui: 'ru' as const,
    title: 'Удалить вопрос 2?',
    body: 'Вопрос 2 и его ответ удаляются из редактора. Задание изменится, когда вы сохраните.',
    keep: 'Оставить вопрос',
    remove: 'Удалить вопрос',
    close: ru.ui.closeDialog,
  },
])(
  '[web-item-numeric/R1-S9] "Remove question" asks first and puts focus on a named control, UI language $ui',
  async ({ ui, title: dialogTitle, body, keep, remove, close }) => {
    await i18next.changeLanguage(ui)
    await openSaved([q('A'), q('B'), q('C')])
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
    // unit tests read U+00A0 after «и» as a space (vite.config.ts); the raw file is checked
    // in i18n/copyRules.test.ts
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
    expect(blocks()).toHaveLength(3)
    expect(emitted).toHaveLength(emittedBefore)

    // "Keep question": back on the opener
    fireEvent.click(button(keep, dialog()))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(removeQuestion(2))
    expect(values()[1][0]).toBe('B')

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
    expect(removeQuestion(1).className).toContain('muted')
    expect(writes()).toEqual([])
  },
)

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-numeric/R1-S10] "Up" and "Down" move a question and focus follows it, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    const three = [q('A', '1', '0', 'a'), q('B', '2', '0.5'), q('C', '3')]
    await openSaved(three)
    const order = () => values().map(([text]) => text)

    fireEvent.click(down(1))
    expect(order()).toEqual(['B', 'A', 'C'])
    expect(emitted).toHaveLength(1)
    expect(document.activeElement).toBe(down(2))
    expect(up(1).disabled).toBe(true)
    expect(down(3).disabled).toBe(true)
    // the numbers and the unit move with their question
    expect(values()[0]).toEqual(['B', '2', '0.5', ''])
    expect(values()[1]).toEqual(['A', '1', '0', 'a'])

    // to the last position: its Up
    fireEvent.click(down(2))
    expect(order()).toEqual(['B', 'C', 'A'])
    expect(document.activeElement).toBe(up(3))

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

test('[web-item-numeric/R1-S11] The blocks keep the typed text, the caret and the focus while typing and after a Save', async () => {
  await openSaved([speed, freezing], { [patch]: savesAs })
  const field = answer(1)
  typeAt(field, '6,5')
  expect(field.value).toBe('6.5')
  typeAt(field, '6.05', 2)
  field.setSelectionRange(2, 2)
  expect(answer(1)).toBe(field)
  expect(document.activeElement).toBe(field)
  // a render of the Editor over a new payload does not rewrite the input
  typeText(2, 'Freezing point?')
  expect(answer(1)).toBe(field)
  expect(document.activeElement).toBe(field)
  expect(field.selectionStart).toBe(2)

  await press()
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(writes()).toEqual([patch])
  expect(answer(1)).toBe(field)
  expect(field.value).toBe('6.05')
  expect(field.selectionStart).toBe(2)
})

function Resync({
  questions,
  onChange,
}: {
  questions: unknown[]
  onChange: (payload: NumericPayload) => void
}) {
  return (
    <NumericEditor
      payload={{ questions }}
      onChange={onChange}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
}

test('[web-item-numeric/R1-S11] A payload that equals the rows by what they send keeps every input mounted, a payload that differs is shown', () => {
  const onChange = vi.fn()
  const view = render(
    <Resync questions={[q('A', ' 5 ', '0', '  ')]} onChange={onChange} />,
  )
  const field = screen.getByRole('textbox', { name: 'Correct answer' })
  const typed = screen.getByRole('textbox', { name: 'Question 1, text' })
  expect((field as HTMLInputElement).value).toBe(' 5 ')
  // the trimmed number and the missing blank unit are the same payload
  view.rerender(<Resync questions={[q('A', '5')]} onChange={onChange} />)
  expect(screen.getByRole('textbox', { name: 'Correct answer' })).toBe(field)
  expect((field as HTMLInputElement).value).toBe(' 5 ')
  // another text: the rows are rewritten, the inputs stay mounted by position
  view.rerender(<Resync questions={[q('B', '7')]} onChange={onChange} />)
  expect(screen.getByRole('textbox', { name: 'Question 1, text' })).toBe(typed)
  expect((typed as HTMLTextAreaElement).value).toBe('B')
  expect((field as HTMLInputElement).value).toBe('7')
  // a payload of another shape settles on its own rows and does not loop
  view.rerender(
    <Resync
      questions={[null, { text: 5, answer: 1, unit: null }]}
      onChange={onChange}
    />,
  )
  expect(
    screen.getAllByRole('textbox', { name: /^Question \d+, text$/ }),
  ).toHaveLength(2)
  // a non-object question and a non-string text, answer, tolerance or unit read as empty
  const fields = screen.getAllByRole('textbox')
  expect(fields).toHaveLength(8)
  for (const element of fields) {
    expect((element as HTMLInputElement).value).toBe('')
  }
  expect(onChange).not.toHaveBeenCalled()
})

test('[web-item-numeric/R1-S11] A stored payload whose questions is not a list shows no question, the counter at 0 and the list message at Save', async () => {
  await openSaved('x')
  expect(
    screen.queryAllByRole('textbox', { name: /^Question \d+, text$/ }),
  ).toHaveLength(0)
  expect(questionCounter().textContent).toBe('Questions: 0 of 25')
  touch()
  await press()
  await waitFor(() => expect(listMessages()).toEqual([m.en.few]))
  expect(writes()).toEqual([])
})

test('[web-item-numeric/R1-S11] "Discard changes" and "Load saved version" show the saved questions and the messages of an earlier Save are gone', async () => {
  await openSaved([speed, freezing])
  typeText(2, '')
  await press()
  await waitFor(() => expect(marked()).toEqual(['text 2']))
  typeIn(answer(1), '61')
  fireEvent.click(discardButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(answer(1).value).toBe('60'))
  expect(values()).toEqual([
    [speed.text, '60', '0', 'km/h'],
    [freezing.text, '-0.5', '0.1', ''],
  ])
  expect(marked()).toEqual([])
  cleanup()

  await openSaved([q('Mine')], {
    [patch]: () => problem(409, 'VERSION_CONFLICT'),
    [`GET ${itemsPath}`]: () =>
      json([itemOf({ questions: [q('Saved elsewhere', '9', '1', 'm')] }, 4)]),
  })
  typeText(1, 'Mine too')
  await press()
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(area(1).value).toBe('Saved elsewhere'))
  expect(values()).toEqual([['Saved elsewhere', '9', '1', 'm']])
})

test('[web-item-numeric/R1-S11] A resync of the payload while "Remove question" is open closes the dialog and puts focus on the first question, never on the page', () => {
  const some = (n: number) =>
    Array.from({ length: n }, (_, i) => q(`Q${i + 1}`))
  const onChange = vi.fn()
  const view = render(<Resync questions={some(2)} onChange={onChange} />)
  fireEvent.click(screen.getByRole('button', { name: 'Remove question 1' }))
  expect(screen.getByRole('dialog')).toBeTruthy()
  // another tab saved one question: the first row's id is reused by position
  view.rerender(<Resync questions={some(1)} onChange={onChange} />)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(onChange).not.toHaveBeenCalled()
  expect(
    screen.getAllByRole('textbox', { name: /^Question \d+, text$/ }),
  ).toHaveLength(1)
  expect(document.activeElement).toBe(
    screen.getByRole('textbox', { name: 'Question 1, text' }),
  )
})

test('[web-item-numeric/R1-S5] The Editor checks the sent form when Save comes with the focus still in a number field, and sends the trimmed values', async () => {
  await openDraft({
    [post]: (init) => json(itemOf(JSON.parse(String(init?.body)).payload, 1)),
  })
  typeText(1, 'Freezing point of the solution?')
  const field = answer(1)
  field.focus()
  // no blur: Enter in the field submits the form with the spaces still in it
  typeAt(field, ' -0,5 ')
  typeIn(tolerance(1), '0.1 ')
  typeIn(unit(1), '   ')
  fireEvent.submit(field.form!)
  await waitFor(() => expect(writes()).toEqual([post]))
  expect(bodies[0]).toEqual({
    type: 'numeric',
    payload: {
      questions: [
        {
          text: 'Freezing point of the solution?',
          answer: '-0.5',
          tolerance: '0.1',
        },
      ],
    },
  })
  expect('unit' in sentPayload().questions[0]).toBe(false)
})

// ---- R2: the check and the messages -------------------------------------------------------

const m = {
  en: {
    text: 'Enter the question.',
    answer: 'Enter the correct answer.',
    answerFormat: 'Enter a number such as -12.5.',
    tolerance: 'Enter the tolerance, or 0 for an exact answer.',
    toleranceFormat: 'Enter 0 or a positive number such as 0.5.',
    unit: 'Enter the unit or clear the field.',
    textLong: 'The question is longer than 500 characters. Shorten it.',
    unitLong: 'The unit is longer than 20 characters. Shorten it.',
    few: 'Add at least 1 question.',
    many: 'Use at most 25 questions.',
  },
  ru: {
    text: 'Введите вопрос.',
    answer: 'Введите верный ответ.',
    answerFormat: 'Введите число, например -12.5.',
    tolerance: 'Введите допуск или 0, если ответ должен быть точным.',
    toleranceFormat: 'Введите 0 или положительное число, например 0.5.',
    unit: 'Введите единицу измерения или очистите поле.',
    textLong: `Вопрос длиннее 500${NBSP}символов. Сократите его.`,
    unitLong: `Единица измерения длиннее 20${NBSP}символов. Сократите её.`,
    few: `Добавьте не меньше 1${NBSP}вопроса.`,
    many: `Допускается не больше 25${NBSP}вопросов.`,
  },
}

test.each([
  {
    run: 'the untouched draft',
    ui: 'en' as const,
    draft: true,
    fill: () => {},
    keys: {
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].answer': ['REQUIRED'],
    },
    shown: ['text 1', 'answer 1'],
    first: () => area(1),
  },
  {
    run: 'a blank text and a cleared tolerance',
    ui: 'en' as const,
    draft: true,
    fill: () => {
      typeText(1, '   ')
      typeIn(answer(1), '1')
      typeIn(tolerance(1), '')
    },
    keys: {
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].tolerance': ['REQUIRED'],
    },
    shown: ['text 1', 'tolerance 1'],
    first: () => area(1),
  },
  {
    run: 'a saved item with a blank answer',
    ui: 'en' as const,
    draft: false,
    fill: () => typeIn(answer(1), '   '),
    keys: { 'payload.questions[0].answer': ['REQUIRED'] },
    shown: ['answer 1'],
    first: () => answer(1),
  },
  {
    run: 'the untouched draft in Russian',
    ui: 'ru' as const,
    draft: true,
    fill: () => {},
    keys: {
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].answer': ['REQUIRED'],
    },
    shown: ['text 1', 'answer 1'],
    first: () => area(1),
  },
  {
    run: 'the answer U+001F',
    ui: 'en' as const,
    draft: true,
    fill: () => {
      typeText(1, 'T')
      typeIn(answer(1), U1F)
    },
    keys: { 'payload.questions[0].answer': ['REQUIRED'] },
    shown: ['answer 1'],
    first: () => answer(1),
  },
  {
    run: 'the answer U+00A0',
    ui: 'en' as const,
    draft: true,
    fill: () => {
      typeText(1, 'T')
      typeIn(answer(1), NBSP)
    },
    keys: { 'payload.questions[0].answer': ['REQUIRED'] },
    shown: ['answer 1'],
    first: () => answer(1),
  },
])(
  '[web-item-numeric/R2-S1] Blank texts and numbers stop the Save, with a message under each blank input ($run)',
  async ({ ui, draft, fill, keys, shown, first }) => {
    await i18next.changeLanguage(ui)
    if (draft) await openDraft()
    else {
      await openSaved([q('Q', '5')])
      touch()
    }
    fill()
    const noteBefore = note().textContent
    await press()
    await waitFor(() => expect(marked()).toEqual(shown))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(keys)
    const texts: Record<string, string> = {
      text: m[ui].text,
      answer: m[ui].answer,
      tolerance: m[ui].tolerance,
    }
    for (const name of shown) {
      const [kind, at] = name.split(' ')
      const field =
        kind === 'text' ? area(Number(at)) : input(Number(at), `${kind}Label`)
      expect(messageOf(field)).toBe(texts[kind])
      expect(field.closest('[role="alert"]')).toBeNull()
    }
    expect(document.activeElement).toBe(first())
    expect(banner()).toBeNull()
    expect(saveButton().textContent).toBe(bundle().items.editor.save)
    expect(saveButton().disabled).toBe(false)
    expect(note().textContent).toBe(noteBefore)

    // Enter in an input submits the same form and shows the same messages
    fireEvent.submit(answer(1).form!)
    expect(checks.at(-1)).toEqual(keys)
    expect(writes()).toEqual([])
  },
)

test('[web-item-numeric/R2-S1] The typed texts stay and Enter in the question text area submits nothing', async () => {
  await openDraft()
  typeText(1, 'Line')
  fireEvent.keyDown(area(1), { key: 'Enter' })
  expect(area(1).value).toBe('Line')
  expect(writes()).toEqual([])
  expect(checks).toEqual([])
})

const accepted = [
  ['12.5', '12.5'],
  ['-3', '-3'],
  ['-0', '-0'],
  ['-0.0', '-0.0'],
  ['007', '007'],
  ['0012.50', '0012.50'],
  ['1,5', '1.5'],
  [' 12,5 ', '12.5'],
  ['123456789012345', '123456789012345'],
  ['-0.1234567890', '-0.1234567890'],
]
const refusedAnswers = [
  '1e3',
  '+1',
  '.5',
  '5.',
  '1 000',
  '-',
  ',',
  '.',
  '−5',
  '–5',
  '５',
  '٣',
  '1.2.3',
  '1,000.5',
  'abc',
  '1234567890123456',
  '0.12345678901',
]

test.each([
  ...accepted.map(([typed, stored]) => ({
    ui: 'en' as const,
    typed,
    stored,
  })),
  ...refusedAnswers.map((typed) => ({
    ui: 'en' as const,
    typed,
    stored: null,
  })),
  { ui: 'ru' as const, typed: '1,5', stored: '1.5' },
  { ui: 'ru' as const, typed: '1e3', stored: null },
])(
  '[web-item-numeric/R2-S2] The answer $typed is $stored at the backend, UI language $ui',
  async ({ ui, typed, stored }) => {
    await i18next.changeLanguage(ui)
    await openSaved([q('Q', '5', '0')], { [patch]: savesAs })
    typeAt(answer(1), typed)
    await press()
    if (stored !== null) {
      await waitFor(() => expect(writes()).toEqual([patch]))
      expect(sentPayload().questions[0].answer).toBe(stored)
      expect(marked()).toEqual([])
      expect(checks.at(-1)).toBeNull()
    } else {
      await waitFor(() => expect(marked()).toEqual(['answer 1']))
      expect(writes()).toEqual([])
      expect(checks.at(-1)).toEqual({
        'payload.questions[0].answer': ['INVALID_FORMAT'],
      })
      expect(messageOf(answer(1))).toBe(m[ui].answerFormat)
      expect(document.activeElement).toBe(answer(1))
    }
  },
)

test('[web-item-numeric/R2-S2] A refused answer stays in the field as typed', async () => {
  await openSaved([q('Q', '5')])
  typeAt(answer(1), '1e3')
  await press()
  await waitFor(() => expect(marked()).toEqual(['answer 1']))
  expect(answer(1).value).toBe('1e3')
  expect(sent()[0].answer).toBe('1e3')
})

const acceptedTolerances = [
  ['0', '0'],
  ['0.5', '0.5'],
  ['0.00', '0.00'],
  ['007', '007'],
  ['1,5', '1.5'],
  ['123456789012345', '123456789012345'],
  ['0.1234567890', '0.1234567890'],
]
const refusedTolerances = [
  '-1',
  '-0',
  '-0.5',
  '−1',
  '1e3',
  '+1',
  '.5',
  '5.',
  '1 000',
  '-',
  '1234567890123456',
  '0.12345678901',
]

test.each([
  ...acceptedTolerances.map(([typed, stored]) => ({
    ui: 'en' as const,
    typed,
    stored,
  })),
  ...refusedTolerances.map((typed) => ({
    ui: 'en' as const,
    typed,
    stored: null,
  })),
  { ui: 'ru' as const, typed: '-0', stored: null },
])(
  '[web-item-numeric/R2-S3] The tolerance $typed is $stored at the backend, UI language $ui',
  async ({ ui, typed, stored }) => {
    await i18next.changeLanguage(ui)
    await openSaved([q('Q', '5', '1')], { [patch]: savesAs })
    typeAt(tolerance(1), typed)
    await press()
    if (stored !== null) {
      await waitFor(() => expect(writes()).toEqual([patch]))
      expect(sentPayload().questions[0].tolerance).toBe(stored)
      expect(marked()).toEqual([])
    } else {
      await waitFor(() => expect(marked()).toEqual(['tolerance 1']))
      expect(writes()).toEqual([])
      expect(checks.at(-1)).toEqual({
        'payload.questions[0].tolerance': ['INVALID_FORMAT'],
      })
      expect(messageOf(tolerance(1))).toBe(m[ui].toleranceFormat)
      expect(document.activeElement).toBe(tolerance(1))
      // the hint stays and the message stands under it
      const ids = tolerance(1).getAttribute('aria-describedby')!.split(' ')
      expect(ids).toHaveLength(2)
      expect(document.getElementById(ids[0])!.textContent).toBe(
        tr('toleranceHint'),
      )
      expect(
        document
          .getElementById(ids[0])!
          .compareDocumentPosition(document.getElementById(ids[1])!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }
  },
)

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-numeric/R2-S4] No question stops the Save with a message under the Add row and the banner, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved([])
    touch()
    await press()
    await waitFor(() => expect(listMessages()).toEqual([m[ui].few]))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({ 'payload.questions': ['REQUIRED'] })
    expect(groupEl().querySelector('[role="alert"]')).toBeNull()
    expect(groupEl().querySelector('ul svg')).not.toBeNull()
    expect(banner()!.textContent).toBe(bundle().errors.VALIDATION_FAILED)
    await waitFor(() => expect(document.activeElement).toBe(saveButton()))
    expect(addQuestion().disabled).toBe(false)

    fireEvent.click(addQuestion())
    await press()
    await waitFor(() => expect(marked()).toEqual(['text 1', 'answer 1']))
    expect(listMessages()).toEqual([])
    expect(banner()).toBeNull()
    expect(checks.at(-1)).toEqual({
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].answer': ['REQUIRED'],
    })
  },
)

test.each([{ ui: 'en' as const }, { ui: 'ru' as const }])(
  '[web-item-numeric/R2-S5] Everything the check finds is shown at once, on every question, UI language $ui',
  async ({ ui }) => {
    await i18next.changeLanguage(ui)
    await openSaved([
      q('', '1e3', '-1'),
      q('B', '', '1 5'),
      q('C', '-0.5', '0.1', ' '),
    ])
    touch()
    await press()
    await waitFor(() => expect(marked().length).toBe(5))
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({
      'payload.questions[0].text': ['REQUIRED'],
      'payload.questions[0].answer': ['INVALID_FORMAT'],
      'payload.questions[0].tolerance': ['INVALID_FORMAT'],
      'payload.questions[1].answer': ['REQUIRED'],
      'payload.questions[1].tolerance': ['INVALID_FORMAT'],
    })
    expect(marked()).toEqual([
      'text 1',
      'answer 1',
      'tolerance 1',
      'answer 2',
      'tolerance 2',
    ])
    expect(messageOf(area(1))).toBe(m[ui].text)
    expect(messageOf(answer(1))).toBe(m[ui].answerFormat)
    expect(messageOf(tolerance(1))).toBe(m[ui].toleranceFormat)
    expect(messageOf(answer(2))).toBe(m[ui].answer)
    expect(messageOf(tolerance(2))).toBe(m[ui].toleranceFormat)
    expect(document.activeElement).toBe(area(1))
    expect(banner()).toBeNull()
    expect(unit(3).hasAttribute('aria-invalid')).toBe(false)
  },
)

const generic = (code: string) => i18next.t(`fieldErrors.${code}`) as string
type Where = 'text' | 'answer' | 'tolerance' | 'unit' | 'list'
const cases: {
  field: string
  code: string
  where: Where
  message: (ui: 'en' | 'ru') => string
}[] = [
  { field: 'text', code: 'REQUIRED', where: 'text', message: (u) => m[u].text },
  {
    field: 'text',
    code: 'TOO_LONG',
    where: 'text',
    message: (u) => m[u].textLong,
  },
  {
    field: 'answer',
    code: 'REQUIRED',
    where: 'answer',
    message: (u) => m[u].answer,
  },
  {
    field: 'answer',
    code: 'INVALID_FORMAT',
    where: 'answer',
    message: (u) => m[u].answerFormat,
  },
  {
    field: 'tolerance',
    code: 'REQUIRED',
    where: 'tolerance',
    message: (u) => m[u].tolerance,
  },
  {
    field: 'tolerance',
    code: 'INVALID_FORMAT',
    where: 'tolerance',
    message: (u) => m[u].toleranceFormat,
  },
  { field: 'unit', code: 'REQUIRED', where: 'unit', message: (u) => m[u].unit },
  {
    field: 'unit',
    code: 'TOO_LONG',
    where: 'unit',
    message: (u) => m[u].unitLong,
  },
  {
    field: 'answer',
    code: 'TOO_LONG',
    where: 'answer',
    message: () => generic('TOO_LONG'),
  },
  {
    field: 'tolerance',
    code: 'TOO_LONG',
    where: 'tolerance',
    message: () => generic('TOO_LONG'),
  },
  ...(['text', 'answer', 'tolerance', 'unit'] as const).map((field) => ({
    field,
    code: 'INVALID_TYPE',
    where: field,
    message: () => generic('INVALID_TYPE'),
  })),
  {
    field: '',
    code: 'REQUIRED',
    where: 'text',
    message: () => generic('REQUIRED'),
  },
  {
    field: '',
    code: 'INVALID_TYPE',
    where: 'text',
    message: () => generic('INVALID_TYPE'),
  },
  { field: 'list', code: 'REQUIRED', where: 'list', message: (u) => m[u].few },
  { field: 'list', code: 'TOO_SHORT', where: 'list', message: (u) => m[u].few },
  { field: 'list', code: 'TOO_LONG', where: 'list', message: (u) => m[u].many },
  {
    field: 'list',
    code: 'INVALID_TYPE',
    where: 'list',
    message: () => generic('INVALID_TYPE'),
  },
]

test.each(
  cases.flatMap((each) =>
    (['en', 'ru'] as const).map((ui) => ({ ...each, ui })),
  ),
)(
  "[web-item-numeric/R2-S6] A backend 400 $code at $field is mapped to the question's input and a message, UI language $ui",
  async ({ field, code, where, message, ui }) => {
    await i18next.changeLanguage(ui)
    const path =
      field === 'list'
        ? 'payload.questions'
        : `payload.questions[1]${field === '' ? '' : `.${field}`}`
    await openSaved([q('A'), q('B')], {
      [patch]: () => invalid([{ field: path, code }]),
    })
    touch()
    await press()
    await waitFor(() => expect(writes()).toEqual([patch]))
    if (where === 'list') {
      await waitFor(() => expect(listMessages()).toEqual([message(ui)]))
      expect(marked()).toEqual([])
      // a list-level message marks no input, so the banner shows too
      await waitFor(() => expect(banner()).not.toBeNull())
      return
    }
    await waitFor(() => expect(marked()).toEqual([`${where} 2`]))
    const target = where === 'text' ? area(2) : input(2, `${where}Label`)
    expect(messageOf(target)).toBe(message(ui))
    await waitFor(() => expect(document.activeElement).toBe(target))
    expect(area(2).value).toBe('B')
    expect(banner()).toBeNull()
  },
)

test('[web-item-numeric/R2-S7] The check and a 400 read the same', async () => {
  await openSaved([q('Q', '1e3')])
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['answer 1']))
  expect(messageOf(answer(1))).toBe(m.en.answerFormat)
  expect(checks.at(-1)).toEqual({
    'payload.questions[0].answer': ['INVALID_FORMAT'],
  })
  cleanup()

  // the same keys given through the `errors` prop, as a 400 delivers them
  const onChange = vi.fn()
  const props = (errors: PayloadErrors) => (
    <NumericEditor
      payload={{ questions: [q('Q', '1e3')] }}
      onChange={onChange}
      errors={errors}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />
  )
  const view = render(
    props({ 'payload.questions[0].answer': ['INVALID_FORMAT'] }),
  )
  expect(
    messageOf(screen.getByRole('textbox', { name: 'Correct answer' })),
  ).toBe(m.en.answerFormat)
  // a code with no message of its own falls back to the generic text
  view.rerender(props({ 'payload.questions[0].tolerance': ['INVALID_TYPE'] }))
  expect(messageOf(screen.getByRole('textbox', { name: 'Tolerance' }))).toBe(
    generic('INVALID_TYPE'),
  )
})

test('[web-item-numeric/R2-S9] A message goes with its question, stays while the teacher types and is gone at the next Save', async () => {
  const a = q('', '1', '0')
  const b = q('B', '1e3', '0')
  await openSaved([a, b])
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['text 1', 'answer 2']))
  expect(checks.at(-1)).toEqual({
    'payload.questions[0].text': ['REQUIRED'],
    'payload.questions[1].answer': ['INVALID_FORMAT'],
  })

  // "Down: Question 1": each message and mark moved with its question
  fireEvent.click(down(1))
  expect(values().map(([text]) => text)).toEqual(['B', ''])
  expect(marked()).toEqual(['answer 1', 'text 2'])
  expect(messageOf(area(2))).toBe(m.en.text)
  expect(messageOf(answer(1))).toBe(m.en.answerFormat)

  // typing keeps the message and the mark: the list is not a live check
  typeIn(answer(1), '1e3x')
  expect(marked()).toEqual(['answer 1', 'text 2'])
  expect(messageOf(answer(1))).toBe(m.en.answerFormat)

  // an added question has none
  fireEvent.click(addQuestion())
  expect(marked()).toEqual(['answer 1', 'text 2'])
  expect(answer(3).hasAttribute('aria-invalid')).toBe(false)
  expect(messageOf(area(3))).toBeNull()

  // the next Save: every message is gone and comes back only where the check finds an error
  await press()
  await waitFor(() =>
    expect(marked()).toEqual(['answer 1', 'text 2', 'text 3', 'answer 3']),
  )
  expect(groupEl().querySelector('[role="alert"], [aria-live]')).toBeNull()
  expect(writes()).toEqual([])
  cleanup()

  // the removal of a question takes its messages with it
  await openSaved([a, b])
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['text 1', 'answer 2']))
  fireEvent.click(down(1))
  fireEvent.click(removeQuestion(1))
  confirmRemove()
  expect(marked()).toEqual(['text 1'])
  expect(messageOf(area(1))).toBe(m.en.text)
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
])(
  '[web-item-numeric/R2-S10] An error the Editor cannot place falls back to the banner ($run)',
  async ({ errors }) => {
    await openSaved([q('A'), q('B')], { [patch]: () => invalid(errors) })
    touch()
    await press()
    await waitFor(() => expect(banner()).not.toBeNull())
    expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
    expect(marked()).toEqual([])
    expect(listMessages()).toEqual([])
    await waitFor(() => expect(document.activeElement).toBe(saveButton()))
  },
)

test('[web-item-numeric/R2-S10] Two keys for one input mark it once and the banner is added beside its message', async () => {
  await openSaved([q('A'), q('B')], {
    [patch]: () =>
      invalid([
        { field: 'payload.questions[0].text', code: 'REQUIRED' },
        { field: 'payload.questions[0]', code: 'REQUIRED' },
      ]),
  })
  touch()
  await press()
  await waitFor(() => expect(marked()).toEqual(['text 1']))
  expect(messageOf(area(1))).toBe(m.en.text)
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  await waitFor(() => expect(document.activeElement).toBe(area(1)))
})

test('[web-item-numeric/R2-S12] A 400 that arrives after a question was moved or removed during the Save is mapped by the ids of the Save press', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openSaved([q('A'), q('B'), q('C')], {
    [patch]: async () => {
      await gate
      return invalid([
        { field: 'payload.questions[0].answer', code: 'INVALID_FORMAT' },
        { field: 'payload.questions[1].text', code: 'REQUIRED' },
      ])
    },
  })
  touch()
  const save = saveButton()
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  expect(save.getAttribute('aria-busy')).toBe('true')

  // while the request is out the structure buttons stay enabled, a removal included
  expect(addQuestion().disabled).toBe(false)
  expect(removeQuestion(2).disabled).toBe(false)
  expect(down(1).disabled).toBe(false)
  fireEvent.click(removeQuestion(2))
  confirmRemove()
  fireEvent.click(down(1))
  expect(values().map(([text]) => text)).toEqual(['C', 'A'])
  expect(addQuestion().disabled).toBe(false)

  held.release()
  // the key of question A found it by its id; the key of the removed B shows nothing
  await waitFor(() => expect(marked()).toEqual(['answer 2']))
  expect(messageOf(answer(2))).toBe(m.en.answerFormat)
  await waitFor(() => expect(document.activeElement).toBe(answer(2)))
  // one input marked for two keys: the banner is added
  await waitFor(() => expect(banner()).not.toBeNull())
  expect(banner()!.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(values().map(([text]) => text)).toEqual(['C', 'A'])
  expect(addQuestion().disabled).toBe(false)
  expect(writes()).toEqual([patch])
})

test('[web-item-numeric/R2-S12] A dialog opened while a Save runs stays usable and a confirmed removal keeps the in-flight Save apart', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openSaved([q('A'), q('B')], {
    [patch]: async () => {
      await gate
      return savesAs({
        body: JSON.stringify({ payload: { questions: [q('A'), q('B')] } }),
      })
    },
  })
  touch()
  await press()
  await waitFor(() => expect(writes()).toEqual([patch]))
  fireEvent.click(removeQuestion(2))
  expect(dialog()).toBeTruthy()
  held.release()
  await waitFor(() =>
    expect(saveButton().getAttribute('aria-busy')).not.toBe('true'),
  )
  // the answered Save left the dialog open and the removal still works
  expect(screen.queryByRole('dialog')).not.toBeNull()
  confirmRemove()
  expect(blocks()).toHaveLength(1)
  expect(document.activeElement).toBe(area(1))
})
