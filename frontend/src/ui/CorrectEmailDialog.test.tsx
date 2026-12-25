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
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { ApiError, parseProblemResponse } from '../api/client'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { CorrectEmailDialog } from './CorrectEmailDialog'
import textStyles from './Text.module.css'

// The dialog is shared by two pages, so each test here is listed twice, under the admin scenario
// and its students twin (R12-S1 to S3, S7 to S13 and S15, and R8-S1 to S3, S6 to S12 and S14).
// The pages' own behaviour (placing the notice, reloads) is tested on the pages.
const CURRENT = 'anna@exmple.com'
const TYPED = 'anna@example.com'
type Texts = typeof en

// Gives the callback of a `test.each` the types of its rows. The titles below spell each
// scenario ID out in full: the coverage script reads them from the source, so they cannot be
// computed.
function typed<T extends readonly unknown[]>(
  rows: readonly T[],
  run: (...row: [...T]) => void | Promise<void>,
) {
  void rows
  return run
}

let opener: HTMLButtonElement
let fallback: HTMLButtonElement

beforeEach(() => {
  opener = document.createElement('button')
  opener.textContent = 'Wrong address?'
  fallback = document.createElement('button')
  fallback.textContent = 'Add teacher'
  document.body.append(opener, fallback)
})

afterEach(async () => {
  cleanup()
  opener.remove()
  fallback.remove()
  vi.restoreAllMocks()
  await i18next.changeLanguage('en')
})

function problem(status: number, code: string, fields: string[] = []) {
  return parseProblemResponse(
    status,
    'application/problem+json',
    JSON.stringify({
      status,
      code,
      errors: fields.map((value) => ({ field: 'email', code: value })),
    }),
  )
}

// A request the test answers when it chooses.
function held() {
  let resolve: () => void = () => undefined
  let reject: (failure: unknown) => void = () => undefined
  const send = vi.fn(
    (email: string) =>
      new Promise<void>((done, fail) => {
        void email
        resolve = done
        reject = fail
      }),
  )
  return {
    send,
    resolve: () => act(async () => resolve()),
    reject: (failure: unknown) => act(async () => reject(failure)),
  }
}

function Owner({
  send,
  currentEmail = CURRENT,
  onNotFound,
  onCancel,
}: {
  send: (email: string) => Promise<void>
  currentEmail?: string
  onNotFound?: () => void
  onCancel?: () => void
}) {
  const [open, setOpen] = useState(true)
  return open ? (
    <CorrectEmailDialog
      currentEmail={currentEmail}
      opener={opener}
      fallbackFocus={() => fallback}
      send={async (email) => {
        await send(email)
        setOpen(false)
      }}
      onCancel={() => {
        onCancel?.()
        setOpen(false)
      }}
      onNotFound={() => {
        onNotFound?.()
        setOpen(false)
      }}
    />
  ) : null
}

const field = (texts: Texts = en) =>
  screen.getByLabelText<HTMLInputElement>(texts.emailCorrect.field)
const save = (texts: Texts = en) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: texts.emailCorrect.save,
  })
const cancel = (texts: Texts = en) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: texts.emailCorrect.cancel,
  })
const type = (value: string, texts: Texts = en) =>
  fireEvent.change(field(texts), { target: { value } })
const form = () => screen.getByRole('dialog').querySelector('form')!
const submitForm = () => fireEvent.submit(form())

// What a browser reports for Escape in a modal dialog.
function pressEscape() {
  return fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )
}

// The request is sent by the Save button pressed with focus on it, by Enter in the field, or
// by a click that gave the button no focus (Safari, Firefox on macOS).
type Way = 'enter' | 'press' | 'unfocused'
function sendBy(way: Way, texts: Texts = en) {
  if (way === 'enter') {
    field(texts).focus()
    submitForm()
  } else if (way === 'press') {
    save(texts).focus()
    fireEvent.click(save(texts))
  } else {
    ;(document.activeElement as HTMLElement).blur()
    fireEvent.click(save(texts))
  }
}

function expectedFocus(way: Way, texts: Texts = en) {
  return way === 'enter' ? field(texts) : save(texts)
}

const rows1 = [['en'], ['ru']]
const runCase1 = typed(rows1, async (language) => {
  const texts = (language === 'ru' ? ru : en) as Texts
  await i18next.changeLanguage(language)
  const select = vi.spyOn(HTMLInputElement.prototype, 'select')
  const selection = vi.spyOn(HTMLInputElement.prototype, 'setSelectionRange')
  const send = vi.fn(() => Promise.resolve())

  render(<Owner send={send} />)

  const dialog = screen.getByRole('dialog', {
    name: texts.emailCorrect.title,
  })
  const line = within(dialog).getByText(
    texts.emailCorrect.current.replace('{{email}}', CURRENT),
  )
  expect(field(texts).value).toBe(CURRENT)
  expect(field(texts).type).toBe('email')
  expect(field(texts).getAttribute('spellcheck')).toBe('false')
  expect(field(texts).getAttribute('autocapitalize')).toBe('off')
  expect(field(texts).getAttribute('autocorrect')).toBe('off')
  expect(field(texts).hasAttribute('autocomplete')).toBe(false)
  expect(field(texts).hasAttribute('placeholder')).toBe(false)
  expect(form().noValidate).toBe(true)
  // focus on the field, which is not selected: no select-all and no caret call
  expect(document.activeElement).toBe(field(texts))
  expect(select).not.toHaveBeenCalled()
  expect(selection).not.toHaveBeenCalled()
  // the line comes before the field
  expect(
    line.compareDocumentPosition(field(texts)) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  // Cancel first, then Save, the primary button
  const buttons = within(form()).getAllByRole('button')
  expect(buttons.map((button) => button.textContent)).toEqual([
    texts.emailCorrect.cancel,
    texts.emailCorrect.save,
  ])
  expect(save(texts).disabled).toBe(true)
  expect(send).not.toHaveBeenCalled()
})
test.each(rows1)(
  '[web-admin-teachers/R12-S1] The dialog opens with the current address, the field focused with nothing selected and Save disabled (%s)',
  runCase1,
)
test.each(rows1)(
  '[web-teacher-students/R8-S1] The dialog opens with the current address, the field focused with nothing selected and Save disabled (%s)',
  runCase1,
)

const run1 = () => {
  const long = `${'a'.repeat(185)}@example.com`

  render(<Owner send={() => Promise.resolve()} currentEmail={long} />)

  expect(
    screen
      .getByText(en.emailCorrect.current.replace('{{email}}', long))
      .classList.contains(textStyles.wrap),
  ).toBe(true)
  expect(field().value).toBe(long)
}
test(
  '[web-admin-teachers/R12-S1] An address of 200 characters wraps in the line and the field keeps all of it',
  run1,
)
test(
  '[web-teacher-students/R8-S1] An address of 200 characters wraps in the line and the field keeps all of it',
  run1,
)

const run2 = () => {
  const send = vi.fn(() => Promise.resolve())
  render(<Owner send={send} />)
  const states: [string, boolean][] = [
    ['', true],
    ['   ', true],
    [`  ${CURRENT}  `, true],
    ['Anna@exmple.com', false],
    [TYPED, false],
  ]

  for (const [value, disabled] of states) {
    type(value)
    expect(save().disabled, JSON.stringify(value)).toBe(disabled)
  }

  // Enter while Save is disabled sends nothing
  type(CURRENT)
  submitForm()
  expect(send).not.toHaveBeenCalled()
}
test(
  '[web-admin-teachers/R12-S2] Save is disabled for an empty, spaces-only or unchanged value and enabled for a case change or a new address',
  run2,
)
test(
  '[web-teacher-students/R8-S2] Save is disabled for an empty, spaces-only or unchanged value and enabled for a case change or a new address',
  run2,
)

const run3 = async () => {
  const request = held()
  render(<Owner send={request.send} />)
  type(` ${TYPED} `)
  save().focus()

  const button = save()
  fireEvent.click(button)
  fireEvent.click(button)

  expect(request.send).toHaveBeenCalledTimes(1)
  expect(request.send).toHaveBeenCalledWith(TYPED)
  const busy = screen.getByRole<HTMLButtonElement>('button', {
    name: en.emailCorrect.saving,
  })
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  // the idle label stays in the button, hidden, so its width does not change
  expect(busy.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    en.emailCorrect.save,
  )
  expect(cancel().disabled).toBe(true)
  expect(document.activeElement).not.toBe(document.body)
  // Escape does not close the dialog
  pressEscape()
  expect(screen.getByRole('dialog')).toBeTruthy()
  await request.resolve()
}
test(
  '[web-admin-teachers/R12-S3] Save press twice sends one request for the trimmed address and is busy',
  run3,
)
test(
  '[web-teacher-students/R8-S3] Save press twice sends one request for the trimmed address and is busy',
  run3,
)

const run4 = async () => {
  const request = held()
  render(<Owner send={request.send} />)
  type(` ${TYPED} `)
  field().focus()

  submitForm()
  submitForm()

  expect(request.send).toHaveBeenCalledTimes(1)
  expect(request.send).toHaveBeenCalledWith(TYPED)
  expect(field().readOnly).toBe(true)
  expect(document.activeElement).toBe(field())
  await request.resolve()
}
test(
  '[web-admin-teachers/R12-S3] Enter then Enter again sends one request, the field is read-only and keeps focus',
  run4,
)
test(
  '[web-teacher-students/R8-S3] Enter then Enter again sends one request, the field is read-only and keeps focus',
  run4,
)

const run5 = async () => {
  for (const language of ['en', 'ru'] as const) {
    await i18next.changeLanguage(language)
    const texts = (language === 'ru' ? ru : en) as Texts
    const request = held()
    const view = render(<Owner send={request.send} />)
    type('bob@example.com', texts)
    save(texts).focus()
    fireEvent.click(save(texts))

    await request.reject(problem(409, 'EMAIL_TAKEN', ['EMAIL_TAKEN']))

    const message = within(screen.getByRole('dialog')).getByText(
      texts.errors.EMAIL_TAKEN,
    )
    expect(field(texts).value).toBe('bob@example.com')
    expect(field(texts).getAttribute('aria-invalid')).toBe('true')
    expect(field(texts).getAttribute('aria-describedby')).toBe(message.id)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(field(texts))
    expect(save(texts).disabled).toBe(false)
    expect(request.send).toHaveBeenCalledTimes(1)
    // typing clears the field error
    type('bob@example.org', texts)
    expect(screen.queryByText(texts.errors.EMAIL_TAKEN)).toBeNull()
    view.unmount()
  }
}
test(
  '[web-admin-teachers/R12-S7] An address that is taken is a field error, not a banner, and the field keeps focus once',
  run5,
)
test(
  '[web-teacher-students/R8-S6] An address that is taken is a field error, not a banner, and the field keeps focus once',
  run5,
)

const run6 = async () => {
  const request = held()
  render(<Owner send={request.send} />)
  type('bob@example.com')
  fireEvent.click(save())
  await request.reject(problem(409, 'EMAIL_TAKEN', ['EMAIL_TAKEN']))
  expect(document.activeElement).toBe(field())

  // the person moves on to the Cancel button; typing elsewhere does not take focus back
  cancel().focus()
  type('bob@example.org')

  expect(document.activeElement).toBe(cancel())
}
test(
  '[web-admin-teachers/R12-S7] A field error is focused once: later typing and a banner-free rerender do not pull focus back',
  run6,
)
test(
  '[web-teacher-students/R8-S6] A field error is focused once: later typing and a banner-free rerender do not pull focus back',
  run6,
)

const FIELD_ANSWERS: [string, ApiError, string][] = [
  ['REQUIRED', problem(400, 'VALIDATION_FAILED', ['REQUIRED']), 'REQUIRED'],
  ['TOO_LONG', problem(400, 'VALIDATION_FAILED', ['TOO_LONG']), 'TOO_LONG'],
  [
    'INVALID_FORMAT',
    problem(400, 'VALIDATION_FAILED', ['INVALID_FORMAT']),
    'INVALID_FORMAT',
  ],
  [
    'INVALID_TYPE',
    problem(400, 'VALIDATION_FAILED', ['INVALID_TYPE']),
    'INVALID_TYPE',
  ],
]

const rows2 = FIELD_ANSWERS
const runCase2 = typed(rows2, async (_name, failure, code) => {
  for (const language of ['en', 'ru'] as const) {
    await i18next.changeLanguage(language)
    const texts = (language === 'ru' ? ru : en) as Texts
    const request = held()
    const view = render(<Owner send={request.send} />)
    type('x', texts)
    fireEvent.click(save(texts))

    await request.reject(failure)

    expect(
      screen.getByText(
        (texts.fieldErrors as Record<string, string>)[code as string],
      ),
    ).toBeTruthy()
    expect(field(texts).value).toBe('x')
    expect(document.activeElement).toBe(field(texts))
    expect(screen.queryByRole('alert')).toBeNull()
    view.unmount()
  }
})
test.each(rows2)(
  '[web-admin-teachers/R12-S8] A 400 with the code %s at email is a field error in en and in ru',
  runCase2,
)
test.each(rows2)(
  '[web-teacher-students/R8-S7] A 400 with the code %s at email is a field error in en and in ru',
  runCase2,
)

const run7 = async () => {
  const request = held()
  render(<Owner send={request.send} />)
  type('x@nowhere.test')
  save().focus()
  fireEvent.click(save())

  await request.reject(problem(422, 'EMAIL_NOT_DELIVERABLE'))

  expect(screen.getByText(en.errors.EMAIL_NOT_DELIVERABLE)).toBeTruthy()
  expect(field().getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(field())
  expect(screen.queryByRole('alert')).toBeNull()
  expect(field().value).toBe('x@nowhere.test')
}
test(
  '[web-admin-teachers/R12-S8] A 422 EMAIL_NOT_DELIVERABLE without a field entry is a field error at the field',
  run7,
)
test(
  '[web-teacher-students/R8-S7] A 422 EMAIL_NOT_DELIVERABLE without a field entry is a field error at the field',
  run7,
)

const ways: Way[] = ['enter', 'press', 'unfocused']

const rows3 = (
  [
    ['EMAIL_LOCKED', 'locked'],
    ['TARGET_ACCOUNT_DEACTIVATED', 'deactivated'],
  ] as const
).flatMap(([code, key]) => ways.map((way) => [code, key, way] as const))
const runCase3 = typed(rows3, async (code, key, way) => {
  const request = held()
  render(<Owner send={request.send} />)
  type(TYPED)
  sendBy(way as Way)

  await request.reject(problem(409, code as string))

  const banner = screen.getByRole('alert')
  expect(banner.textContent).toBe(
    (en.emailCorrect.errors as Record<string, string>)[key as string],
  )
  expect(screen.getByRole('dialog').contains(banner)).toBe(true)
  expect(field().getAttribute('aria-invalid')).toBeNull()
  expect(field().value).toBe(TYPED)
  expect(save().disabled).toBe(false)
  expect(cancel().disabled).toBe(false)
  expect(document.activeElement).toBe(expectedFocus(way as Way))
})
test.each(rows3)(
  '[web-admin-teachers/R12-S9] 409 %s is a banner with the dialog still usable, and focus goes to the control that had it (%s, %s)',
  runCase3,
)
test.each(rows3)(
  '[web-teacher-students/R8-S8] 409 %s is a banner with the dialog still usable, and focus goes to the control that had it (%s, %s)',
  runCase3,
)

const run8 = async () => {
  const request = held()
  const onCancel = vi.fn()
  render(<Owner send={request.send} onCancel={onCancel} />)
  type(TYPED)
  fireEvent.click(save())
  await request.reject(problem(409, 'EMAIL_LOCKED'))

  fireEvent.click(cancel())

  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
}
test(
  '[web-admin-teachers/R12-S9] Cancel after the banner closes the dialog and the banner goes with it',
  run8,
)
test(
  '[web-teacher-students/R8-S8] Cancel after the banner closes the dialog and the banner goes with it',
  run8,
)

const rows4 = ways.map((way) => [way] as const)
const runCase4 = typed(rows4, async (way) => {
  const request = held()
  render(<Owner send={request.send} />)
  type(TYPED)
  sendBy(way as Way)

  await request.reject(problem(429, 'RATE_LIMITED'))

  expect(screen.getByRole('alert').textContent).toBe(en.errors.RATE_LIMITED)
  expect(
    within(screen.getByRole('dialog'))
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? button.textContent),
  ).toEqual([
    // the head's close icon has a label, the footer has the two buttons
    en.ui.closeDialog,
    en.emailCorrect.cancel,
    en.emailCorrect.save,
  ])
  expect(save().disabled).toBe(false)
  expect(field().value).toBe(TYPED)
  expect(document.activeElement).toBe(expectedFocus(way as Way))
})
test.each(rows4)(
  '[web-admin-teachers/R12-S10] A 429 is a banner with no retry button, Save stays enabled and focus is not lost (%s)',
  runCase4,
)
test.each(rows4)(
  '[web-teacher-students/R8-S9] A 429 is a banner with no retry button, Save stays enabled and focus is not lost (%s)',
  runCase4,
)

const OTHER_FAILURES: [string, unknown, string][] = [
  ['403 FORBIDDEN', problem(403, 'FORBIDDEN'), en.errors.FORBIDDEN],
  ['403 CSRF_INVALID', problem(403, 'CSRF_INVALID'), en.errors.CSRF_INVALID],
  [
    '500 INTERNAL_ERROR',
    problem(500, 'INTERNAL_ERROR'),
    en.errors.INTERNAL_ERROR,
  ],
  [
    '400 without a field error',
    problem(400, 'VALIDATION_FAILED'),
    en.errors.VALIDATION_FAILED,
  ],
  [
    'a network failure',
    new ApiError({ message: en.errors.generic }),
    en.errors.generic,
  ],
  ['a malformed 200', new Error('Response has no link'), en.errors.generic],
]

const rows5 = OTHER_FAILURES.flatMap(([name, failure, text]) =>
  ways.map((way) => [name, failure, text, way] as const),
)
const runCase5 = typed(rows5, async (_name, failure, text, way) => {
  const request = held()
  render(<Owner send={request.send} />)
  type(TYPED)
  sendBy(way as Way)

  await request.reject(failure)

  expect(screen.getByRole('alert').textContent).toBe(text)
  expect(field().value).toBe(TYPED)
  expect(save().disabled).toBe(false)
  expect(document.activeElement).not.toBe(document.body)
  expect(document.activeElement).toBe(expectedFocus(way as Way))
})
test.each(rows5)(
  '[web-admin-teachers/R12-S11] %s is a banner, the typed value is kept and focus goes back (%s)',
  runCase5,
)
test.each(rows5)(
  '[web-teacher-students/R8-S10] %s is a banner, the typed value is kept and focus goes back (%s)',
  runCase5,
)

const run9 = async () => {
  const request = held()
  render(<Owner send={request.send} />)
  type(TYPED)
  save().focus()
  fireEvent.click(save())
  // the field is read-only, not disabled: the person can move to it while the request runs
  field().focus()

  await request.reject(problem(500, 'INTERNAL_ERROR'))

  expect(document.activeElement).toBe(field())
}
test(
  '[web-admin-teachers/R12-S11] A control the person moved focus to meanwhile keeps it after the banner',
  run9,
)
test(
  '[web-teacher-students/R8-S10] A control the person moved focus to meanwhile keeps it after the banner',
  run9,
)

const run10 = async () => {
  let attempt = 0
  const send = vi.fn(() => {
    attempt += 1
    return attempt === 1
      ? Promise.reject(problem(500, 'INTERNAL_ERROR'))
      : Promise.reject(problem(429, 'RATE_LIMITED'))
  })
  render(<Owner send={send} />)
  type(TYPED)
  fireEvent.click(save())
  await screen.findByText(en.errors.INTERNAL_ERROR)

  fireEvent.click(save())

  await screen.findByText(en.errors.RATE_LIMITED)
  expect(screen.queryByText(en.errors.INTERNAL_ERROR)).toBeNull()
  expect(send).toHaveBeenCalledTimes(2)
}
test(
  '[web-admin-teachers/R12-S11] A second request after a banner starts clean: the old banner goes and the new one shows',
  run10,
)
test(
  '[web-teacher-students/R8-S10] A second request after a banner starts clean: the old banner goes and the new one shows',
  run10,
)

const run11 = async () => {
  const request = held()
  const onNotFound = vi.fn()
  render(<Owner send={request.send} onNotFound={onNotFound} />)
  type('typed@example.com')
  fireEvent.click(save())

  await request.reject(problem(404, 'NOT_FOUND'))

  expect(onNotFound).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.body.textContent).not.toContain('typed@example.com')
}
test(
  '[web-admin-teachers/R12-S12] A 404 calls onNotFound once and shows no banner or typed address',
  run11,
)
test(
  '[web-teacher-students/R8-S11] A 404 calls onNotFound once and shows no banner or typed address',
  run11,
)

const run12 = () => {
  const send = vi.fn(() => Promise.resolve())
  render(<Owner send={send} />)
  type(TYPED)

  fireEvent.click(cancel())

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(send).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(opener)
}
test(
  '[web-admin-teachers/R12-S13] Cancel closes the dialog with no request and focus goes to the opener',
  run12,
)
test(
  '[web-teacher-students/R8-S12] Cancel closes the dialog with no request and focus goes to the opener',
  run12,
)

const run13 = () => {
  const send = vi.fn(() => Promise.resolve())
  const onCancel = vi.fn()
  render(<Owner send={send} onCancel={onCancel} />)
  const dialog = screen.getByRole('dialog')
  type(TYPED)

  pressEscape()
  // Chrome reports a second Escape on the same element, and a native close after it
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  fireEvent(dialog, new Event('close'))

  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(send).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(opener)
}
test(
  '[web-admin-teachers/R12-S13] Escape closes the dialog and a second Escape does nothing further',
  run13,
)
test(
  '[web-teacher-students/R8-S12] Escape closes the dialog and a second Escape does nothing further',
  run13,
)

const run14 = () => {
  const onCancel = vi.fn()
  render(<Owner send={() => Promise.resolve()} onCancel={onCancel} />)
  const dialog = screen.getByRole('dialog')

  fireEvent(dialog, new Event('close'))
  expect(onCancel).not.toHaveBeenCalled()
  pressEscape()
  fireEvent(dialog, new Event('cancel', { cancelable: true }))

  expect(onCancel).toHaveBeenCalledTimes(1)
}
test(
  '[web-admin-teachers/R12-S13] A native close of the open dialog is ignored and Escape then closes it once',
  run14,
)
test(
  '[web-teacher-students/R8-S12] A native close of the open dialog is ignored and Escape then closes it once',
  run14,
)

const run15 = () => {
  opener.remove()
  const view = render(<Owner send={() => Promise.resolve()} />)

  fireEvent.click(cancel())

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(fallback)
  view.unmount()
  render(<Owner send={() => Promise.resolve()} />)
  fallback.blur()

  pressEscape()

  expect(document.activeElement).toBe(fallback)
}
test(
  '[web-admin-teachers/R12-S13] With the opener gone, Cancel and Escape put focus on the fallback',
  run15,
)
test(
  '[web-teacher-students/R8-S12] With the opener gone, Cancel and Escape put focus on the fallback',
  run15,
)

const run16 = async () => {
  const request = held()
  const onCancel = vi.fn()
  render(<Owner send={request.send} onCancel={onCancel} />)
  type(TYPED)
  fireEvent.click(save())

  pressEscape()
  fireEvent.click(cancel())

  expect(onCancel).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toBeTruthy()
  await request.resolve()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}
test(
  '[web-admin-teachers/R12-S13] Escape and Cancel are inert while the request runs',
  run16,
)
test(
  '[web-teacher-students/R8-S12] Escape and Cancel are inert while the request runs',
  run16,
)

const run17 = async () => {
  await i18next.changeLanguage('ru')
  const request = held()
  render(<Owner send={request.send} />)

  expect(
    screen.getByRole('dialog', { name: ru.emailCorrect.title }),
  ).toBeTruthy()
  expect(screen.getByText('Текущий адрес: anna@exmple.com')).toBeTruthy()
  expect(cancel(ru as Texts).textContent).toBe('Отмена')
  type(TYPED, ru as Texts)
  fireEvent.click(save(ru as Texts))
  expect(
    screen
      .getByRole('button', { name: 'Сохранение…' })
      .hasAttribute('disabled'),
  ).toBe(true)
  await request.reject(problem(409, 'EMAIL_LOCKED'))
  expect(screen.getByRole('alert').textContent).toBe(
    ru.emailCorrect.errors.locked,
  )
  expect(ru.emailCorrect.open).toBe('Неверный адрес?')
  for (const text of [
    ru.emailCorrect.title,
    ru.emailCorrect.errors.locked,
    ru.emailCorrect.errors.deactivated,
  ]) {
    expect(text.toLowerCase()).not.toContain('пожалуйста')
  }
}
test(
  '[web-admin-teachers/R12-S15] The dialog in ru speaks formally, shows the busy label and the banner',
  run17,
)
test(
  '[web-teacher-students/R8-S14] The dialog in ru speaks formally, shows the busy label and the banner',
  run17,
)

const run18 = () => {
  expect(en.emailCorrect).toEqual({
    open: 'Wrong address?',
    title: 'Change email address',
    current: 'Current address: {{email}}',
    field: 'New email address',
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
    errors: {
      locked:
        'This account already has a password; the address cannot be changed here.',
      deactivated:
        'This account is deactivated, so its address cannot be changed.',
    },
  })
}
test('[web-admin-teachers/R12-S15] The en texts are the agreed ones', run18)
test('[web-teacher-students/R8-S14] The en texts are the agreed ones', run18)
