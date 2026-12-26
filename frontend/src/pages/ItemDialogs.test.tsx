import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useLayoutEffect, useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import i18n from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { ApiError, setUnauthorizedHandler } from '../api/client'
import { itemDeleteImpact } from '../api/deleteImpact'
import { deleteItem } from '../api/items'
import { watchCallerReads } from '../test-caller-read'
import { DiscardChangesDialog } from '../ui/DiscardChangesDialog'
import { DeleteItemDialog } from './ItemDialogs'

// The delete dialog of an item on its own (jsdom has no real modal, so Escape is the
// dialog's native "cancel" event, sent by hand). The page flow (removal, reload, focus) is
// in the Playwright specs.

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('en')
})

function setup(
  send: () => Promise<void> = () => Promise.resolve(),
  heading = 'Theory',
) {
  const onCancel = vi.fn()
  const opener = document.createElement('button')
  document.body.append(opener)
  render(
    <DeleteItemDialog
      heading={heading}
      position={1}
      total={2}
      partTitle="Greetings"
      opener={opener}
      read={() => Promise.resolve(0)}
      send={send}
      onCancel={onCancel}
      onGone={vi.fn()}
    />,
  )
  return { onCancel, opener }
}

// The count (0) has answered: the status region of the count line is empty.
function countAnswered(dialog: HTMLElement) {
  return waitFor(() =>
    expect(within(dialog).getByRole('status').textContent).toBe(''),
  )
}

function escape() {
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )
}

test('[web-content-items/R3-S14] The dialog shows the position line, then the text, "Keep item" first and focused, the danger "Delete item" second', async () => {
  const send = vi.fn(() => Promise.resolve())
  setup(send)

  const dialog = screen.getByRole('dialog', { name: 'Delete “Theory”?' })
  await countAnswered(dialog)
  const paragraphs = Array.from(dialog.querySelectorAll('p')).map(
    (paragraph) => paragraph.textContent,
  )
  expect(paragraphs).toEqual([
    'Item 1 of 2 in “Greetings”',
    'The item is deleted. This cannot be undone.',
  ])
  const labels = within(dialog)
    .getAllByRole('button')
    .map((button) => button.textContent)
  expect(labels.slice(-2)).toEqual(['Keep item', 'Delete item'])
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Keep item' }),
  )
  expect(send).not.toHaveBeenCalled()
})

test('[web-content-items/R3-S15] "Keep item" calls onCancel and sends nothing', () => {
  const send = vi.fn(() => Promise.resolve())
  const { onCancel } = setup(send)

  fireEvent.click(screen.getByRole('button', { name: 'Keep item' }))

  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(send).not.toHaveBeenCalled()
})

test('[web-content-items/R3-S16] Escape calls onCancel and sends nothing', () => {
  const send = vi.fn(() => Promise.resolve())
  const { onCancel } = setup(send)

  escape()

  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(send).not.toHaveBeenCalled()
})

test('[web-content-items/R3-S20] While the request runs the button reads "Deleting…", Keep and Close are disabled and Escape does nothing', async () => {
  let answer!: () => void
  const send = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)))
  const { onCancel } = setup(send)

  fireEvent.click(screen.getByRole('button', { name: 'Delete item' }))

  const busy = await screen.findByRole('button', { name: 'Deleting…' })
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(
    (screen.getByRole('button', { name: 'Keep item' }) as HTMLButtonElement)
      .disabled,
  ).toBe(true)
  expect(
    (
      screen.getByRole('button', {
        name: en.ui.closeDialog,
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true)
  escape()
  fireEvent.click(busy)
  expect(onCancel).not.toHaveBeenCalled()
  expect(send).toHaveBeenCalledTimes(1)

  await act(async () => answer())
})

test('[web-content-items/R3-S20] In Russian the failure banner reads the Russian text of the code', async () => {
  await i18n.changeLanguage('ru')
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      new Response(JSON.stringify({ code: 'INTERNAL_ERROR' }), {
        status: 500,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    ),
  )
  setup(() => deleteItem('c1', 'l1', 'p1', 'i1'), ru.items.types.theory.full)

  fireEvent.click(screen.getByRole('button', { name: ru.items.delete.confirm }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(ru.errors.INTERNAL_ERROR)
  vi.unstubAllGlobals()
})

test('[web-content-items/R3-S20] A failure stays in the dialog with the message, the buttons are enabled and focus is on "Delete item"', async () => {
  const send = vi.fn(() =>
    Promise.reject(
      new ApiError({
        message: 'Something went wrong on our side. Please try again later.',
        status: 500,
        code: 'INTERNAL_ERROR',
      }),
    ),
  )
  const { onCancel } = setup(send)
  const confirm = screen.getByRole('button', { name: 'Delete item' })
  confirm.focus()

  fireEvent.click(confirm)

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.INTERNAL_ERROR)
  expect(
    (screen.getByRole('button', { name: 'Keep item' }) as HTMLButtonElement)
      .disabled,
  ).toBe(false)
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Delete item' }),
  )
  // Keep and Escape close it as before
  fireEvent.click(screen.getByRole('button', { name: 'Keep item' }))
  escape()
  expect(onCancel).toHaveBeenCalledTimes(2)
})

test('[web-content-items/R3-S24] In Russian the dialog reads «Удалить «Теория»?», the position line «Элемент 1 из 2 в части «Greetings»» and the Russian buttons', async () => {
  await i18n.changeLanguage('ru')
  setup(undefined, ru.items.types.theory.full)

  const dialog = screen.getByRole('dialog', { name: 'Удалить «Теория»?' })
  await countAnswered(dialog)
  const paragraphs = Array.from(dialog.querySelectorAll('p')).map(
    (paragraph) => paragraph.textContent,
  )
  expect(paragraphs).toEqual([
    'Элемент 1 из 2 в части «Greetings»',
    'Элемент будет удалён. Это действие нельзя отменить.',
  ])
  expect(screen.getByRole('button', { name: 'Оставить элемент' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Удалить элемент' })).toBeTruthy()
})

// ---- The affected-student count (web-content-structure R13 to R15, the item runs) ----
// The dialog reads with the real item reader against a stubbed `fetch`; a stand-in for the
// lesson page mounts it while an item is open, closes it once a delete has its answer (a
// success or a 404), and closes it in its gone path. The page flow itself (the rows, the
// alerts, the reloads and the focus) is in `e2e/items.spec.ts`.

afterEach(() => {
  vi.unstubAllGlobals()
  setUnauthorizedHandler(undefined)
})

const impactUrl = (itemId: string) =>
  `/api/teacher/courses/c1/lessons/l1/parts/p1/items/${itemId}/delete-impact`

const json = (body: unknown) => Response.json(body)
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

// Lets every answer that has arrived run to its end.
function settle() {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
}

// Count requests that wait until the test answers them, one entry per request.
function heldCounts() {
  const requests: Array<{
    url: string
    method: string
    signal: AbortSignal | null | undefined
    answer: (response: Response | Error) => void
  }> = []
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (url: string, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) =>
          requests.push({
            url,
            method: init?.method ?? 'GET',
            signal: init?.signal,
            answer: (response) =>
              response instanceof Error ? reject(response) : resolve(response),
          }),
        ),
    ),
  )
  return {
    requests,
    answer: async (index: number, response: Response | Error) => {
      requests[index].answer(response)
      await settle()
    },
  }
}

// The page's `send`: each delete waits until the test ends it. A delete that has its answer
// (204 or 404) closes the dialog before it resolves, as `deleteOpenItem` does; a failure
// rejects and the dialog stays open; 'ignored' resolves at once without closing.
type Ending = 'deleted' | 'gone' | 'failed' | 'ignored'

// The stand-in page's own actions: open an item's dialog, close the open one.
let page: { open: (itemId: string) => void; close: () => void } = {
  open: () => undefined,
  close: () => undefined,
}

function heldDeletes() {
  const ends: Array<(ending: Ending) => void> = []
  const send = vi.fn(
    () =>
      new Promise<'ignored' | void>((resolve, reject) => {
        ends.push((ending) => {
          if (ending === 'failed') {
            reject(
              new ApiError({
                message: en.errors.INTERNAL_ERROR,
                status: 500,
                code: 'INTERNAL_ERROR',
              }),
            )
          } else if (ending === 'ignored') {
            resolve('ignored')
          } else {
            page.close()
            resolve()
          }
        })
      }),
  )
  return {
    send,
    end: async (index: number, ending: Ending) => {
      await act(async () => ends[index](ending))
      await settle()
    },
  }
}

function LessonStandIn({
  first,
  heading,
  partTitle,
  opener,
  send,
  onCancel,
  onGone,
}: {
  first: string
  heading: string
  partTitle: string
  opener: HTMLElement
  send: () => Promise<'ignored' | void>
  onCancel: () => void
  onGone: (itemId: string) => void
}) {
  const [open, setOpen] = useState<string | undefined>(first)
  useLayoutEffect(() => {
    page = {
      open: (itemId) => setOpen(itemId),
      close: () => setOpen(undefined),
    }
  }, [])
  if (open === undefined) return null
  return (
    <DeleteItemDialog
      heading={heading}
      position={2}
      total={3}
      partTitle={partTitle}
      opener={opener}
      read={(signal) => itemDeleteImpact('c1', 'l1', 'p1', open, signal)}
      send={send}
      onCancel={() => {
        onCancel()
        setOpen(undefined)
      }}
      onGone={() => {
        onGone(open)
        setOpen(undefined)
      }}
    />
  )
}

function openStandIn(
  options: {
    send?: () => Promise<'ignored' | void>
    heading?: string
    partTitle?: string
  } = {},
) {
  const onCancel = vi.fn()
  const onGone = vi.fn()
  const opener = document.createElement('button')
  opener.textContent = 'Delete: Theory'
  document.body.append(opener)
  opener.focus()
  const send = options.send ?? vi.fn(() => new Promise<void>(() => undefined))
  render(
    <LessonStandIn
      first="i2"
      heading={options.heading ?? 'Theory'}
      partTitle={options.partTitle ?? 'Vocabulary'}
      opener={opener}
      send={send}
      onCancel={onCancel}
      onGone={onGone}
    />,
  )
  return { onCancel, onGone, opener, send }
}

const dialogOf = () => screen.getByRole('dialog')
const keepOf = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.items.delete.cancel,
  })
const confirmOf = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: /^(Delete item|Deleting…)$/,
  })
const lineOf = () => within(dialogOf()).getByRole('status').textContent
const paragraphsOf = () =>
  [...dialogOf().querySelectorAll('p')].map((p) => p.textContent)
const itemLine = (count: number) =>
  i18n.t('items.delete.impact', { count, lng: 'en' })
const position = 'Item 2 of 3 in “Vocabulary”'
const countRequests = (counts: ReturnType<typeof heldCounts>) =>
  counts.requests.filter((request) => request.url.endsWith('/delete-impact'))

// A press on "Delete item" (a browser focuses the pressed button; jsdom does not).
async function confirmAndWaitBusy() {
  confirmOf().focus()
  fireEvent.click(confirmOf())
  await screen.findByRole('button', { name: en.items.delete.confirming })
}

test('[web-content-structure/R13-S1] The item dialog: while the count loads the line follows the position line and the text, and Delete stays enabled', async () => {
  const counts = heldCounts()
  const { send } = openStandIn()
  const dialog = dialogOf()

  expect(counts.requests.map((request) => request.url)).toEqual([
    impactUrl('i2'),
  ])
  expect(counts.requests[0].method).toBe('GET')
  expect(counts.requests[0].signal).toBeInstanceOf(AbortSignal)
  expect(send).not.toHaveBeenCalled()
  expect(paragraphsOf()).toEqual([
    position,
    en.items.delete.body,
    en.deleteImpact.loading,
  ])
  const [, body, line] = [...dialog.querySelectorAll('p')]
  expect(line.className).toBe(body.className)
  expect(line.parentElement?.getAttribute('role')).toBe('status')
  expect(line.parentElement?.querySelector('svg')).toBeNull()
  expect(within(dialog).queryByRole('alert')).toBeNull()
  const confirm = confirmOf()
  expect(
    line.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(confirm.disabled).toBe(false)
  expect(confirm.getAttribute('aria-busy')).toBeNull()
  expect(document.activeElement).toBe(keepOf())
  expect([...dialog.querySelectorAll('[class*="danger"]')]).toEqual([confirm])
})

test('[web-content-structure/R13-S2] The item dialog shows the count in the line', async () => {
  const counts = heldCounts()
  openStandIn()

  await counts.answer(0, json({ affectedStudents: 3 }))

  expect(lineOf()).toBe(
    '3\u00a0students lose access to this item, and the answers to it are deleted.',
  )
  expect(paragraphsOf()).toEqual([position, en.items.delete.body, itemLine(3)])
  expect(
    within(dialogOf()).getByRole('heading', { name: 'Delete “Theory”?' }),
  ).toBeTruthy()
  expect(confirmOf().disabled).toBe(false)
  expect(document.activeElement).toBe(keepOf())
})

test('[web-content-structure/R13-S3] The item dialog in English with one student and with several', async () => {
  for (const [count, text] of [
    [
      1,
      '1\u00a0student loses access to this item, and the answers to it are deleted.',
    ],
    [
      2,
      '2\u00a0students lose access to this item, and the answers to it are deleted.',
    ],
  ] as const) {
    const counts = heldCounts()
    openStandIn()
    await counts.answer(0, json({ affectedStudents: count }))
    expect(lineOf()).toBe(text)
    cleanup()
  }
})

test('[web-content-structure/R13-S4] The item dialog in Russian takes the plural forms', async () => {
  await i18n.changeLanguage('ru')
  const forms: Array<[number, string]> = [
    [1, 'ученик потеряет'],
    [21, 'ученик потеряет'],
    [2, 'ученика потеряют'],
    [3, 'ученика потеряют'],
    [4, 'ученика потеряют'],
    [22, 'ученика потеряют'],
    [5, 'учеников потеряют'],
    [11, 'учеников потеряют'],
    [12, 'учеников потеряют'],
    [14, 'учеников потеряют'],
  ]
  const runs: Array<[Response | undefined, string]> = [
    ...forms.map(([count, words]): [Response, string] => [
      json({ affectedStudents: count }),
      `${count}\u00a0${words} доступ к элементу, а ответы на него будут удалены.`,
    ]),
    [undefined, 'Подсчёт учеников…'],
    [
      problem(500, 'INTERNAL_ERROR'),
      'Не удалось подсчитать учеников, которые это видят.',
    ],
  ]
  for (const [response, text] of runs) {
    const counts = heldCounts()
    openStandIn({ heading: 'Теория', partTitle: 'Лексика' })
    if (response) await counts.answer(0, response)
    expect(lineOf()).toBe(text)
    expect(dialogOf().textContent).not.toMatch(/[A-Za-z]/)
    cleanup()
  }
  expect(forms.at(-1)).toEqual([14, 'учеников потеряют'])
  expect(i18n.t('items.delete.impact', { count: 22 })).toBe(
    '22\u00a0ученика потеряют доступ к элементу, а ответы на него будут удалены.',
  )
})

test('[web-content-structure/R13-S5] The item dialog with no affected student has no line', async () => {
  const counts = heldCounts()
  openStandIn()

  await counts.answer(0, json({ affectedStudents: 0 }))

  expect(paragraphsOf()).toEqual([position, en.items.delete.body])
  expect(within(dialogOf()).getByRole('status').childNodes).toHaveLength(0)
  expect(confirmOf().disabled).toBe(false)
  expect(document.activeElement).toBe(keepOf())
})

test('[web-content-structure/R13-S6] A failed item count says so and does not block the delete', async () => {
  const failures: Array<[string, Response | Error]> = [
    ['500', problem(500, 'INTERNAL_ERROR')],
    ['403', problem(403, 'FORBIDDEN')],
    ['network', new TypeError('Failed to fetch')],
    ['{}', json({})],
    ['-1', json({ affectedStudents: -1 })],
    ['"3"', json({ affectedStudents: '3' })],
    ['1.5', json({ affectedStudents: 1.5 })],
  ]
  for (const [name, failure] of failures) {
    const counts = heldCounts()
    const deletes = heldDeletes()
    openStandIn({ send: deletes.send })
    await counts.answer(0, failure)

    expect(lineOf(), name).toBe(en.deleteImpact.failed)
    const dialog = dialogOf()
    const [, body, line] = [...dialog.querySelectorAll('p')]
    expect(line.className).toBe(body.className)
    expect(line.parentElement?.querySelector('svg')).toBeNull()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect([...dialog.querySelectorAll('[class*="danger"]')]).toEqual([
      confirmOf(),
    ])
    await settle()
    expect(countRequests(counts), name).toHaveLength(1)
    expect(confirmOf().disabled).toBe(false)
    expect(document.activeElement).toBe(keepOf())

    fireEvent.click(confirmOf())
    expect(deletes.send).toHaveBeenCalledTimes(1)
    await deletes.end(0, 'deleted')
    expect(screen.queryByRole('dialog'), name).toBeNull()
    cleanup()
  }
})

test('[web-content-structure/R13-S7] The item line is announced once in a polite status region', async () => {
  const runs: Array<[string, Response, string]> = [
    ['count', json({ affectedStudents: 3 }), itemLine(3)],
    ['failed', problem(500, 'INTERNAL_ERROR'), en.deleteImpact.failed],
    ['zero', json({ affectedStudents: 0 }), ''],
  ]
  for (const [name, answer, text] of runs) {
    const counts = heldCounts()
    openStandIn()
    const dialog = dialogOf()
    expect(screen.getByRole('dialog', { name: 'Delete “Theory”?' })).toBe(
      dialog,
    )
    expect(dialog.hasAttribute('aria-describedby')).toBe(false)
    const regions = within(dialog).getAllByRole('status')
    expect(regions).toHaveLength(1)
    const [region] = regions
    expect(region.textContent).toBe(en.deleteImpact.loading)
    expect(region.getAttribute('aria-live')).not.toBe('assertive')
    expect(within(dialog).queryByRole('alert')).toBeNull()
    const texts: string[] = []
    const observer = new MutationObserver(() => texts.push(region.textContent))
    observer.observe(region, {
      childList: true,
      subtree: true,
      characterData: true,
    })

    await counts.answer(0, answer)
    await settle()
    observer.disconnect()

    expect(texts, name).toEqual([text])
    expect(within(dialog).getAllByRole('status')).toEqual([region])
    expect(region.textContent).toBe(text)
    if (name === 'zero') expect(region.querySelector('p')).toBeNull()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(keepOf())
    cleanup()
  }
})

test('[web-content-structure/R13-S9] In the item dialog the line takes no focus, focus stays on "Keep item", and Escape closes it while the count loads', async () => {
  for (const run of ['held', 'answered'] as const) {
    const counts = heldCounts()
    const { onCancel, opener, send } = openStandIn()
    expect(document.activeElement, run).toBe(keepOf())
    if (run === 'answered') {
      await counts.answer(0, json({ affectedStudents: 3 }))
      expect(lineOf()).toBe(itemLine(3))
      expect(document.activeElement, run).toBe(keepOf())
    }
    const region = within(dialogOf()).getByRole('status')
    expect(region.hasAttribute('tabindex')).toBe(false)
    expect(region.querySelector('[tabindex]')).toBeNull()
    // the dialog's controls: the close button, then "Keep item" and "Delete item"
    expect(
      within(dialogOf())
        .getAllByRole('button')
        .map(
          (button) => button.getAttribute('aria-label') ?? button.textContent,
        ),
    ).toEqual([
      en.ui.closeDialog,
      en.items.delete.cancel,
      en.items.delete.confirm,
    ])

    escape()

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(send).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(opener)
    cleanup()
  }
})

test('[web-content-structure/R14-S1] Delete pressed in the item dialog while the count loads, and the delete succeeds', async () => {
  for (const run of ['count after', '404 after', '404 while held']) {
    const counts = heldCounts()
    const deletes = heldDeletes()
    const { onGone } = openStandIn({ send: deletes.send })

    await confirmAndWaitBusy()
    if (run === '404 while held') {
      const read: string[] = []
      const mark = watchCallerReads((url) => read.push(url))
      const refused = problem(404, 'NOT_FOUND')
      await counts.answer(0, mark(refused, counts.requests[0].url))
      await waitFor(() => expect(read).toEqual([counts.requests[0].url]))
    }
    // the line keeps "Counting students…" while the delete runs
    expect(lineOf(), run).toBe(en.deleteImpact.loading)
    await deletes.end(0, 'deleted')
    expect(screen.queryByRole('dialog'), run).toBeNull()
    // a request that has ended is no longer aborted (R51-S6)
    expect(counts.requests[0].signal?.aborted, run).toBe(
      run !== '404 while held',
    )
    if (run === 'count after') {
      await counts.answer(0, json({ affectedStudents: 3 }))
    } else if (run === '404 after') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }

    expect(deletes.send, run).toHaveBeenCalledTimes(1)
    expect(onGone, run).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog'), run).toBeNull()
    expect(screen.queryByRole('status'), run).toBeNull()
    cleanup()
  }
})

test('[web-content-structure/R14-S2] Delete pressed in the item dialog while the count loads, and the delete fails', async () => {
  for (const run of ['count while held', 'failed while held', 'count after']) {
    const counts = heldCounts()
    const deletes = heldDeletes()
    openStandIn({ send: deletes.send })

    await confirmAndWaitBusy()
    if (run === 'count while held') {
      await counts.answer(0, json({ affectedStudents: 3 }))
    } else if (run === 'failed while held') {
      await counts.answer(0, problem(500, 'INTERNAL_ERROR'))
    }
    expect(lineOf(), run).toBe(en.deleteImpact.loading)
    await deletes.end(0, 'failed')
    if (run === 'count after') {
      // the delete failed first: the line still waits for its own answer
      expect(lineOf(), run).toBe(en.deleteImpact.loading)
      expect(document.activeElement, run).toBe(confirmOf())
      await counts.answer(0, json({ affectedStudents: 3 }))
    }

    const dialog = dialogOf()
    expect(within(dialog).getByRole('alert').textContent, run).toBe(
      en.errors.INTERNAL_ERROR,
    )
    expect(lineOf(), run).toBe(
      run === 'failed while held' ? en.deleteImpact.failed : itemLine(3),
    )
    // body text, line, buttons, banner
    const order = [
      within(dialog).getByText(en.items.delete.body),
      within(dialog).getByRole('status'),
      keepOf(),
      confirmOf(),
      within(dialog).getByRole('alert'),
    ]
    for (const [index, element] of order.slice(1).entries()) {
      expect(
        order[index].compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        run,
      ).toBeTruthy()
    }
    expect(confirmOf().disabled, run).toBe(false)
    expect(document.activeElement, run).toBe(confirmOf())

    fireEvent.click(confirmOf())
    expect(deletes.send, run).toHaveBeenCalledTimes(2)
    await deletes.end(1, 'deleted')
    expect(countRequests(counts), run).toHaveLength(1)
    cleanup()
  }
})

test('[web-content-structure/R14-S2] A press the page ignores leaves the item dialog open and the count is shown, never stuck on "Counting students…"', async () => {
  for (const run of ['count after', 'count while held']) {
    const counts = heldCounts()
    const deletes = heldDeletes()
    const { onGone } = openStandIn({ send: deletes.send })

    fireEvent.click(confirmOf())
    if (run === 'count while held') {
      await counts.answer(0, json({ affectedStudents: 3 }))
      expect(lineOf(), run).toBe(en.deleteImpact.loading)
    }
    // another item or part request holds the page: nothing is sent and the dialog stays
    await deletes.end(0, 'ignored')
    if (run === 'count after') {
      await counts.answer(0, json({ affectedStudents: 3 }))
    }

    expect(lineOf(), run).toBe(itemLine(3))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(within(dialogOf()).queryByRole('alert'), run).toBeNull()
    expect(confirmOf().disabled, run).toBe(false)
    expect(onGone, run).not.toHaveBeenCalled()
    cleanup()
  }
  // a 404 that waited for an ignored press runs the gone path then
  const counts = heldCounts()
  const deletes = heldDeletes()
  const { onGone } = openStandIn({ send: deletes.send })
  fireEvent.click(confirmOf())
  await counts.answer(0, problem(404, 'NOT_FOUND'))
  expect(onGone).not.toHaveBeenCalled()
  await deletes.end(0, 'ignored')
  expect(onGone).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('[web-content-structure/R14-S3] A count 404 held during a failed item delete runs the gone path once', async () => {
  const counts = heldCounts()
  const deletes = heldDeletes()
  const { onGone } = openStandIn({ send: deletes.send })

  await confirmAndWaitBusy()
  await counts.answer(0, problem(404, 'NOT_FOUND'))
  expect(onGone).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toBeTruthy()
  await deletes.end(0, 'failed')

  expect(onGone).toHaveBeenCalledTimes(1)
  expect(onGone).toHaveBeenCalledWith('i2')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(deletes.send).toHaveBeenCalledTimes(1)
  await settle()
  expect(onGone).toHaveBeenCalledTimes(1)
})

test('[web-content-structure/R14-S4] An item delete answered 404 runs one gone flow and the count 404 runs nothing', async () => {
  for (const run of ['count after', 'count while held']) {
    const counts = heldCounts()
    const deletes = heldDeletes()
    const { onGone } = openStandIn({ send: deletes.send })

    await confirmAndWaitBusy()
    if (run === 'count while held') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    // the page's own gone path of the delete closes the dialog
    await deletes.end(0, 'gone')
    if (run === 'count after') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }

    expect(onGone, run).not.toHaveBeenCalled()
    expect(deletes.send, run).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog'), run).toBeNull()
    cleanup()
  }
})

test('[web-content-structure/R14-S5] An item count that answers after the dialog closed is dropped', async () => {
  const closes: Array<[string, () => void]> = [
    ['keep', () => fireEvent.click(keepOf())],
    ['escape', () => escape()],
    [
      'close button',
      () =>
        fireEvent.click(
          screen.getByRole('button', { name: en.ui.closeDialog }),
        ),
    ],
  ]
  for (const [name, close] of closes) {
    for (const late of [
      json({ affectedStudents: 3 }),
      problem(404, 'NOT_FOUND'),
    ]) {
      const counts = heldCounts()
      const { onCancel, onGone, opener, send } = openStandIn()

      close()

      expect(onCancel, name).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('dialog'), name).toBeNull()
      expect(counts.requests[0].signal?.aborted, name).toBe(true)
      await counts.answer(0, late)
      expect(onGone, name).not.toHaveBeenCalled()
      expect(send, name).not.toHaveBeenCalled()
      expect(screen.queryByRole('dialog'), name).toBeNull()
      expect(screen.queryByRole('status'), name).toBeNull()
      expect(document.activeElement, name).toBe(opener)
      cleanup()
    }
  }
})

test('[web-content-structure/R14-S5] An item dialog unmounted while its delete runs changes nothing when the delete and the count answer later', async () => {
  for (const ending of ['failed', 'deleted'] as const) {
    const counts = heldCounts()
    const deletes = heldDeletes()
    const { onGone } = openStandIn({ send: deletes.send })
    await confirmAndWaitBusy()

    // the page leaves (another lesson, the login page) while the delete runs
    act(() => page.close())
    expect(screen.queryByRole('dialog'), ending).toBeNull()
    expect(counts.requests[0].signal?.aborted, ending).toBe(true)
    await deletes.end(0, ending)
    await counts.answer(0, problem(404, 'NOT_FOUND'))

    expect(onGone, ending).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog'), ending).toBeNull()
    expect(screen.queryByRole('alert'), ending).toBeNull()
    cleanup()
  }
})

test('[web-content-structure/R14-S6] A stale item count never shows in the dialog of another item', async () => {
  for (const stale of [
    json({ affectedStudents: 3 }),
    problem(404, 'NOT_FOUND'),
  ]) {
    const counts = heldCounts()
    const { onGone } = openStandIn()
    fireEvent.click(keepOf())
    act(() => page.open('i3'))

    expect(counts.requests.map((request) => request.url)).toEqual([
      impactUrl('i2'),
      impactUrl('i3'),
    ])
    await counts.answer(0, stale)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(lineOf()).toBe(en.deleteImpact.loading)
    expect(onGone).not.toHaveBeenCalled()
    await counts.answer(1, json({ affectedStudents: 1 }))
    expect(lineOf()).toBe(
      '1\u00a0student loses access to this item, and the answers to it are deleted.',
    )
    expect(onGone).not.toHaveBeenCalled()
    cleanup()
  }
})

test('[web-content-structure/R14-S7] Reopening the item dialog reads the count again', async () => {
  // the first read answered 3, the second held and then 0
  let counts = heldCounts()
  openStandIn()
  await counts.answer(0, json({ affectedStudents: 3 }))
  expect(lineOf()).toBe(itemLine(3))
  fireEvent.click(keepOf())
  act(() => page.open('i2'))
  expect(countRequests(counts)).toHaveLength(2)
  expect(lineOf()).toBe(en.deleteImpact.loading)
  await counts.answer(1, json({ affectedStudents: 0 }))
  expect(paragraphsOf()).toEqual([position, en.items.delete.body])
  cleanup()

  // the first read still held when the dialog is closed and reopened
  counts = heldCounts()
  openStandIn()
  fireEvent.click(keepOf())
  act(() => page.open('i2'))
  await counts.answer(0, json({ affectedStudents: 3 }))
  expect(lineOf()).toBe(en.deleteImpact.loading)
  await counts.answer(1, json({ affectedStudents: 1 }))
  expect(lineOf()).toBe(itemLine(1))
})

test("[web-content-structure/R15-S3] An item whose count answers 404 runs the page's gone path and sends no DELETE", async () => {
  const counts = heldCounts()
  const { onGone, send } = openStandIn()

  await counts.answer(0, problem(404, 'NOT_FOUND'))

  expect(onGone).toHaveBeenCalledTimes(1)
  expect(onGone).toHaveBeenCalledWith('i2')
  expect(send).not.toHaveBeenCalled()
  expect(counts.requests.filter((request) => request.method !== 'GET')).toEqual(
    [],
  )
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('[web-content-structure/R15-S5] A 401 on the item count runs the session-ended flow and leaves the line', async () => {
  const sessionEnded = vi.fn()
  setUnauthorizedHandler(sessionEnded)
  const counts = heldCounts()
  const { onGone, send } = openStandIn()

  await counts.answer(0, problem(401, 'UNAUTHENTICATED'))

  expect(sessionEnded).toHaveBeenCalledTimes(1)
  expect(lineOf()).toBe(en.deleteImpact.loading)
  expect(onGone).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
})

// ---- "Discard changes?" (R8-S10 to R8-S12): the dialog on its own. The page flow (the
// draft, the footer, the focus after a confirm, the window crossing 64rem) is in
// `e2e/items.spec.ts`. ----

function setupDiscard() {
  const onCancel = vi.fn()
  const onConfirm = vi.fn()
  const opener = document.createElement('button')
  const fallback = document.createElement('input')
  document.body.append(opener, fallback)
  const view = render(
    <DiscardChangesDialog
      opener={opener}
      fallbackFocus={{ current: fallback }}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />,
  )
  return { onCancel, onConfirm, opener, fallback, view }
}

test.each([
  { ui: 'en', bundle: en },
  { ui: 'ru', bundle: ru },
])(
  '[web-content-items/R8-S10] In $ui the dialog reads "Discard changes?" with its text, "Keep editing" first and focused, the danger "Discard changes" second, and calls nothing',
  async ({ ui, bundle }) => {
    await i18n.changeLanguage(ui)
    const { onCancel, onConfirm, opener, fallback } = setupDiscard()

    const dialog = screen.getByRole('dialog', {
      name: bundle.items.discard.title,
    })
    expect(
      Array.from(dialog.querySelectorAll('p')).map((p) => p.textContent),
    ).toEqual([bundle.items.discard.body])
    const buttons = within(dialog).getAllByRole('button')
    expect(buttons.slice(-2).map((button) => button.textContent)).toEqual([
      bundle.items.discard.cancel,
      bundle.items.discard.confirm,
    ])
    const confirm = buttons.at(-1)
    expect([...dialog.querySelectorAll('[class*="danger"]')]).toEqual([confirm])
    expect(document.activeElement).toBe(buttons.at(-2))
    expect(onCancel).not.toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
    opener.remove()
    fallback.remove()
  },
)

test('[web-content-items/R8-S11] "Keep editing" and Escape call onCancel only, and closing returns focus to the opener, or to the fallback once the opener has left the page', () => {
  // "Keep editing", then Escape: onCancel only, and the unmounted dialog focuses its opener
  for (const close of ['keep', 'escape'] as const) {
    const { onCancel, onConfirm, opener, fallback, view } = setupDiscard()
    if (close === 'keep') {
      fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    } else {
      escape()
    }
    expect(onCancel, close).toHaveBeenCalledTimes(1)
    expect(onConfirm, close).not.toHaveBeenCalled()
    view.unmount()
    expect(document.activeElement, close).toBe(opener)
    opener.remove()
    fallback.remove()
  }
  // the opener has left the page while the dialog was open: focus goes to the fallback
  const { onCancel, opener, fallback, view } = setupDiscard()
  opener.remove()
  escape()
  expect(onCancel).toHaveBeenCalledTimes(1)
  view.unmount()
  expect(document.activeElement).toBe(fallback)
  fallback.remove()
})

test('[web-content-items/R8-S12] "Discard changes" calls onConfirm only', () => {
  const { onCancel, onConfirm, opener, fallback } = setupDiscard()

  fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))

  expect(onConfirm).toHaveBeenCalledTimes(1)
  expect(onCancel).not.toHaveBeenCalled()
  opener.remove()
  fallback.remove()
})
