import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useState, type ComponentProps } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { ApiError } from '../../api/client'
import type { SentAnswer, StoredAnswer } from '../../api/studentLessons'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import { UnsupportedImageError, prepareImage } from '../../media/prepareImage'
import { createAnswerStore } from '../../pages/answerStore'
import { AnswerFrame } from '../../ui/AnswerFrame'
import type { AnyItemTypeEntry } from '../registry'
import { photoAnswerEntry } from './entry'
import type { PhotoAnswerContent } from './project'
import { FakeXhr } from './testKit'

// Upload, errors, the check and the value of the photo answer (web-item-photo-answer R3): the
// View alone for the list, and inside the real answer frame (a stubbed `send`) for the check,
// the marks and the 400. `prepareImage` is held by the test, requests go through a `FakeXhr`,
// object URLs through stubs; nothing uses a camera or a real request.

vi.mock('../../media/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../media/prepareImage')>()),
  prepareImage: vi.fn(),
}))

const View = photoAnswerEntry.View

type Call = {
  file: File
  resolve: () => void
  reject: (error?: unknown) => void
}
let calls: Call[] = []
const createObjectURL = vi.fn((blob: Blob) => `blob:fake/${blob.size}`)
const revokeObjectURL = vi.fn()

const ID = (n: number) => `0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f${70 + n}`
const [A, B, C] = [ID(0), ID(1), ID(2)]

beforeEach(async () => {
  await setUiLanguage('en')
  FakeXhr.instances = []
  calls = []
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  Object.assign(URL, { createObjectURL, revokeObjectURL })
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  document.cookie = 'XSRF-TOKEN=csrf-1'
  vi.mocked(prepareImage).mockImplementation(
    (file) =>
      new Promise<Blob>((resolve, reject) => {
        calls.push({
          file: file as File,
          resolve: () => resolve(new Blob([`prepared ${(file as File).name}`])),
          reject,
        })
      }),
  )
})

afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  createObjectURL.mockClear()
  revokeObjectURL.mockClear()
  vi.mocked(prepareImage).mockReset()
  document.cookie = 'XSRF-TOKEN=; max-age=0'
  await setUiLanguage('en')
})

const content = (maxPhotos = 3): PhotoAnswerContent =>
  ({ prompt: 'Photograph your notebook.', maxPhotos }) as PhotoAnswerContent

function renderView(max = 3, answer?: unknown) {
  const onAnswer = vi.fn()
  const view = render(
    <View
      content={content(max)}
      lang="en"
      answer={answer as never}
      onAnswer={onAnswer}
    />,
  )
  return { onAnswer, view }
}

const file = (name: string) =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], name, {
    type: 'image/jpeg',
  })
const choose = () =>
  document.querySelectorAll<HTMLInputElement>('input[type="file"]')[1]
const pick = async (...files: File[]) => {
  await act(async () => {
    fireEvent.change(choose(), { target: { files } })
  })
}
const button = (name: string | RegExp) =>
  screen.getByRole('button', { name }) as HTMLButtonElement
const maybe = (name: string | RegExp) => screen.queryByRole('button', { name })
const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(button(name))
  })
}
// the tiles of the View's own list, not the sent photos of the frame's result
const tiles = () =>
  screen
    .queryAllByRole('listitem')
    .filter((item) => item.closest('[role="group"]') === null)
const live = () =>
  Array.from(document.querySelectorAll('[role="status"]')).at(-1) as HTMLElement
const settle = () => act(async () => {})
const prepared = async (index: number) => {
  await act(async () => calls[index].resolve())
  await settle()
}
const xhr = (index: number) => FakeXhr.instances[index]
// Outside `act`, which holds the renders until it ends: each step of the live region starts
// only after the one before it is rendered, so inside one `act` the region would not move on.
const flush = async () => {
  const end = Date.now() + 100
  await waitFor(() => expect(Date.now()).toBeGreaterThanOrEqual(end))
}
const invalidMarks = () =>
  Array.from(document.querySelectorAll('[aria-invalid="true"]'))
const describedText = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')

// Photos 1 and 2 uploaded (A, B), photo 3 sent and still in the hands of the test.
async function threePhotos() {
  const shown = renderView(3)
  await pick(file('a.jpg'), file('b.jpg'), file('c.jpg'))
  await prepared(0)
  await prepared(1)
  await prepared(2)
  await act(async () => xhr(0).created(A))
  await act(async () => xhr(1).created(B))
  return shown
}

test('[web-item-photo-answer/R3-S1] A chosen photo is prepared, then uploaded with progress, as the prepared blob', async () => {
  renderView(3)
  await pick(file('a.jpg'))

  const tile = tiles()[0]
  expect(within(tile).getByText('Preparing photo 1…')).toBeTruthy()
  const bar = within(tile).getByRole('progressbar', {
    name: 'Upload progress: photo 1',
  }) as HTMLProgressElement
  expect(bar.value).toBe(0)
  expect(FakeXhr.instances).toHaveLength(0)

  await prepared(0)
  expect(within(tile).getByText('Uploading photo 1…')).toBeTruthy()
  expect(tile.querySelector('img')?.getAttribute('src')).toBe(
    `blob:fake/${'prepared a.jpg'.length}`,
  )
  act(() => xhr(0).progress(40, 100))
  expect(bar.value).toBe(40)
  const percent = within(tile).getByText('40%')
  expect(percent.getAttribute('aria-hidden')).toBe('true')
  // the percent is never announced
  expect(live().textContent).not.toContain('40')

  await act(async () => xhr(0).created(A))
  expect(within(tile).getByText('Uploaded')).toBeTruthy()
  expect(tile.querySelector('svg')).not.toBeNull()
  // exactly one POST of the prepared output, never the original file
  expect(FakeXhr.instances).toHaveLength(1)
  expect(xhr(0).url).toBe('/api/student/media')
  expect(xhr(0).headers['X-XSRF-TOKEN']).toBe('csrf-1')
  const sent = (xhr(0).body as FormData).get('file') as Blob
  expect(sent.size).toBe('prepared a.jpg'.length)
  expect(sent.size).not.toBe(file('a.jpg').size)
  expect(calls).toHaveLength(1)
})

test('[web-item-photo-answer/R3-S1] The upload reads in Russian', async () => {
  await setUiLanguage('ru')
  renderView(3)
  await pick(file('a.jpg'))
  await prepared(0)
  expect(
    screen.getByRole('progressbar', { name: 'Ход загрузки: фото 1' }),
  ).toBeTruthy()
  await act(async () => xhr(0).created(A))
  expect(screen.getByText('Загружено')).toBeTruthy()
})

test('[web-item-photo-answer/R3-S2] The value reported to the frame is a function of the list', async () => {
  const { onAnswer } = renderView(3)
  expect(onAnswer).not.toHaveBeenCalled()

  await pick(file('a.jpg'), file('b.jpg'))
  await prepared(0)
  await prepared(1)
  // the second uploads before the first
  await act(async () => xhr(1).created(B))
  await act(async () => xhr(0).created(A))
  await press('Remove photo 1 of 2')
  await press('Remove photo 1 of 1')
  await pick(file('c.jpg'))
  await act(async () => calls[2].reject(new UnsupportedImageError()))

  expect(onAnswer.mock.calls.map(([value]) => value)).toEqual([
    { pending: true },
    { mediaIds: [A, B] },
    { mediaIds: [B] },
    null,
    { pending: true },
  ])
  // `answerBody` sends the ids only
  expect(photoAnswerEntry.answerBody?.({ mediaIds: [A, B] })).toEqual({
    mediaIds: [A, B],
  })
})

test('[web-item-photo-answer/R3-S2] A stored photo whose image does not load leaves the value unchanged', async () => {
  const { onAnswer } = renderView(3, { mediaIds: [A] })
  fireEvent.error(document.querySelector('img') as HTMLImageElement)
  await settle()
  expect(onAnswer).not.toHaveBeenCalled()
  expect(screen.getByText('This photo could not be shown.')).toBeTruthy()
})

test('[web-item-photo-answer/R3-S3] "Cancel" aborts a busy photo and removes its tile', async () => {
  for (const lang of ['en', 'ru'] as const) {
    cleanup()
    FakeXhr.instances = []
    calls = []
    await setUiLanguage(lang)
    const ru = lang === 'ru'
    const cancel = ru ? 'Отмена: фото 1' : 'Cancel: photo 1'
    const { onAnswer } = renderView(3)
    await pick(file('a.jpg'), file('b.jpg'))
    await prepared(0)
    expect(calls).toHaveLength(2)
    revokeObjectURL.mockClear()

    await press(cancel)
    expect(xhr(0).aborted).toBe(true)
    expect(tiles()).toHaveLength(1)
    expect(revokeObjectURL).toHaveBeenCalledTimes(1)
    expect(document.activeElement?.textContent).toMatch(/^(Photos|Фотографий)/)
    expect(screen.queryByText(/could not be uploaded|Не удалось/)).toBeNull()
    await waitFor(() =>
      expect(live().textContent).toBe(
        ru
          ? 'Фото удалено. Фотографий: 1 из 3.'
          : 'Photo removed. 1 of 3 photos.',
      ),
    )

    // the other tile is renumbered "Photo 1"; its preparation is not continued into an upload
    await press(cancel)
    expect(tiles()).toHaveLength(0)
    await act(async () => calls[1].resolve())
    expect(FakeXhr.instances).toHaveLength(1)
    expect(onAnswer).toHaveBeenLastCalledWith(null)
  }
})

const FAILURES = [
  { name: 'network failure', retry: true, run: () => xhr(2).fail() },
  { name: '500', retry: true, run: () => xhr(2).problem(500, 'INTERNAL') },
  { name: '404', retry: true, run: () => xhr(2).problem(404, 'NOT_FOUND') },
  {
    name: '413 with a limit',
    retry: false,
    run: () => xhr(2).problem(413, 'FILE_TOO_LARGE', { limitBytes: 10485760 }),
    en: 'This photo is larger than 10 MB. Remove it and choose a smaller one.',
    ru: 'Фотография больше 10 МБ. Удалите её и выберите меньшую.',
  },
  {
    name: '413 with no limit',
    retry: false,
    run: () => xhr(2).problem(413, 'FILE_TOO_LARGE'),
    en: 'This photo is too large. Remove it and choose a smaller one.',
    ru: 'Фотография слишком большая. Удалите её и выберите меньшую.',
  },
  {
    name: '409',
    retry: false,
    run: () => xhr(2).problem(409, 'MEDIA_QUOTA_EXCEEDED'),
    en: 'There is no space left for your answer files. Tell your teacher.',
    ru: 'Для файлов ответов не осталось места. Сообщите учителю.',
  },
  {
    name: '415',
    retry: false,
    run: () => xhr(2).problem(415, 'UNSUPPORTED_MEDIA_TYPE'),
    en: 'This file cannot be read as a photo. Remove it and choose a JPEG, PNG or WebP file.',
    ru: 'Файл не удалось прочитать как фотографию. Удалите его и выберите файл JPEG, PNG или WebP.',
  },
] as const

test('[web-item-photo-answer/R3-S4] Each upload error shows its message and the fix at its tile, and the other photos stay', async () => {
  for (const lang of ['en', 'ru'] as const) {
    const ru = lang === 'ru'
    for (const failure of FAILURES) {
      cleanup()
      FakeXhr.instances = []
      calls = []
      await setUiLanguage(lang)
      const { onAnswer } = await threePhotos()
      await act(async () => failure.run())

      const third = tiles()[2]
      const text =
        'en' in failure
          ? failure[lang]
          : failure.name === 'network failure'
            ? ru
              ? 'Соединение потеряно. Фото не загружено. Нажмите «Повторить попытку».'
              : 'The connection was lost. The photo was not uploaded. Press “Try again”.'
            : ru
              ? 'Не удалось загрузить фото. Нажмите «Повторить попытку».'
              : 'The photo could not be uploaded. Press “Try again”.'
      const message = within(third).getByText(text)
      expect(message.getAttribute('role'), failure.name).toBeNull()
      expect(message.closest('[role]')).toBeNull()
      const retry = ru ? 'Повторить попытку: фото 3' : 'Try again: photo 3'
      expect(
        within(third).queryByRole('button', { name: retry }) !== null,
        failure.name,
      ).toBe(failure.retry)
      expect(
        within(third).getByRole('button', {
          name: ru ? 'Удалить фото 3 из 3' : 'Remove photo 3 of 3',
        }),
      ).toBeTruthy()
      // the first two stay uploaded and kept
      expect(
        screen.getAllByText(ru ? 'Загружено' : 'Uploaded'),
        failure.name,
      ).toHaveLength(2)
      expect(onAnswer).toHaveBeenLastCalledWith({ pending: true })
      await waitFor(() =>
        expect(live().textContent).toBe(
          ru ? 'Фото 3 не загружено.' : 'Photo 3 was not uploaded.',
        ),
      )
    }
  }
})

test('[web-item-photo-answer/R3-S5] "Try again" retries one photo and the list completes in the shown order', async () => {
  const { onAnswer } = renderView(3)
  await pick(file('a.jpg'), file('b.jpg'), file('c.jpg'))
  await prepared(0)
  await prepared(1)
  await prepared(2)
  await act(async () => xhr(0).created(A))
  await act(async () => xhr(1).fail())
  const retrying = xhr(1).body as FormData
  const kept = (retrying.get('file') as Blob).size
  button('Try again: photo 2').focus()

  await press('Try again: photo 2')

  // one new request with the prepared blob, no new preparation, the others are not repeated
  expect(FakeXhr.instances).toHaveLength(4)
  expect(calls).toHaveLength(3)
  expect(((xhr(3).body as FormData).get('file') as Blob).size).toBe(kept)
  const second = tiles()[1]
  expect(within(second).getByText('Uploading photo 2…')).toBeTruthy()
  expect(
    (within(second).getByRole('progressbar') as HTMLProgressElement).value,
  ).toBe(0)
  expect(within(second).queryByText(/The connection was lost/)).toBeNull()
  expect(maybe('Try again: photo 2')).toBeNull()
  expect(document.activeElement).toBe(button('Cancel: photo 2'))
  expect(xhr(0).aborted || xhr(2).aborted).toBe(false)

  // photo 3 finishes first, then the retry: the ids come in the shown order
  await act(async () => xhr(2).created(C))
  expect(onAnswer).toHaveBeenLastCalledWith({ pending: true })
  await act(async () => xhr(3).created(B))
  expect(document.activeElement).toBe(button('Remove photo 2 of 3'))
  expect(onAnswer).toHaveBeenLastCalledWith({ mediaIds: [A, B, C] })
})

test('[web-item-photo-answer/R3-S5] A retry that fails again shows the error with focus on "Try again"', async () => {
  renderView(3)
  await pick(file('a.jpg'), file('b.jpg'))
  await prepared(0)
  await prepared(1)
  await act(async () => xhr(0).created(A))
  await act(async () => xhr(1).fail())
  await press('Try again: photo 2')
  await act(async () => xhr(2).fail())

  expect(within(tiles()[1]).getByText(/The connection was lost/)).toBeTruthy()
  expect(document.activeElement).toBe(button('Try again: photo 2'))
  expect(tiles()).toHaveLength(2)
})

test('[web-item-photo-answer/R3-S10] Polite announcements go through one live region, and the extra-files note through its own status', async () => {
  renderView(3)
  const region = live()
  const log: string[] = []
  new MutationObserver(() => log.push(region.textContent ?? '')).observe(
    region,
    { childList: true, characterData: true, subtree: true },
  )
  expect(region.textContent).toBe('')

  await pick(file('a.jpg'), file('b.jpg'))
  await flush()
  await prepared(0)
  await prepared(1)
  await act(async () => xhr(0).created(A))
  await act(async () => xhr(1).created(B))
  await flush()
  // the third photo is refused by the preparation: it fails and the limit is reached
  await pick(file('c.jpg'))
  await flush()
  await act(async () => calls[2].reject(new UnsupportedImageError()))
  await flush()
  await press('Remove photo 3 of 3')
  await flush()
  await pick(file('d.jpg'))
  await flush()
  await prepared(3)
  await act(async () => xhr(2).created(C))
  await flush()
  await press('Remove photo 3 of 3')
  await flush()

  const written = log.filter((text) => text !== '')
  expect(written).toEqual([
    '2 photos added.',
    'All photos are uploaded.',
    '1 photo added.',
    'Photo limit reached.',
    'Photo 3 was not uploaded.',
    'Photo removed. 2 of 3 photos.',
    '1 photo added.',
    'Photo limit reached.',
    'All photos are uploaded.',
    'Photo removed. 2 of 3 photos.',
  ])
  // every text but the first is preceded by the empty string, so a repeated text is announced again
  for (const [index, text] of log.entries()) {
    if (text !== '' && index > 0) expect(log[index - 1]).toBe('')
  }
  // the tiles carry no live region, the errors no role, and the percent is never written
  for (const tile of tiles()) {
    expect(
      tile.querySelector('[aria-live],[role="status"],[role="alert"]'),
    ).toBeNull()
  }
  expect(written.join(' ')).not.toMatch(/%/)
})

test('[web-item-photo-answer/R3-S10] A slow render loses no step of the announcements', async () => {
  renderView(2)
  const region = live()
  const log: string[] = []
  new MutationObserver(() => log.push(region.textContent ?? '')).observe(
    region,
    { childList: true, characterData: true, subtree: true },
  )
  vi.useFakeTimers()
  onTestFinished(() => {
    vi.useRealTimers()
  })
  // one `act` around the pick and the timers holds the renders until all timers due have run
  await act(async () => {
    fireEvent.change(choose(), {
      target: { files: [file('a.jpg'), file('b.jpg')] },
    })
    vi.advanceTimersByTime(100)
  })
  for (let step = 0; step < 5; step++) {
    await act(async () => {
      vi.advanceTimersByTime(10)
    })
  }
  expect(log).toEqual(['2 photos added.', '', 'Photo limit reached.'])
})

// The answer frame around the View, with a stubbed `send`.
function frame(
  options: {
    max?: number
    stored?: unknown
    send?: (itemId: string, body: unknown) => Promise<SentAnswer>
  } = {},
) {
  const send =
    options.send ??
    vi.fn(async (itemId: string): Promise<SentAnswer> => ({
      itemId,
      result: 'unchecked',
      submittedAt: null,
    }))
  const stored =
    options.stored === undefined
      ? undefined
      : {
          itemId: 'i2',
          result: 'unchecked',
          answer: options.stored,
          submittedAt: null,
          itemChanged: false,
          locked: false,
          acceptedAnswers: null,
          marks: null,
          checkedAt: null,
          comment: null,
          commentedAt: null,
          previous: null,
        }
  render(
    <MemoryRouter>
      <Framed
        entry={photoAnswerEntry as unknown as AnyItemTypeEntry}
        itemId="i2"
        content={content(options.max ?? 3)}
        lang="en"
        stored={stored}
        send={send}
        remove={vi.fn(async () => {})}
        reread={vi.fn(async () => undefined)}
        held={false}
        recheck={async () => 'there'}
        probe={async () => 'there'}
        onNotFound={() => {}}
        onReload={async () => {}}
      />
    </MemoryRouter>,
  )
  return send
}

// The frame with the real store, which a page would render it from. The sends here store
// nothing, so no read follows one.
function Framed(
  props: Omit<ComponentProps<typeof AnswerFrame>, 'record' | 'store'> & {
    stored?: StoredAnswer
  },
) {
  const [, setWrites] = useState(0)
  const [store] = useState(() => {
    const store = createAnswerStore(() => setWrites((count) => count + 1))
    store.applyRead(props.stored ? [props.stored] : [], store.next())
    return store
  })
  return (
    <AnswerFrame {...props} record={store.get(props.itemId)} store={store} />
  )
}
const sendButton = () => button('Send')
const sendPress = async () => {
  await act(async () => {
    fireEvent.click(sendButton())
  })
  await settle()
}

test('[web-item-photo-answer/R3-S6] Send with no photo, a pending photo, a failed photo or too many photos is stopped and marks a control', async () => {
  const messages = {
    REQUIRED: 'Add at least one photo, then send.',
    BUSY: 'Wait until every photo is uploaded, then send.',
    FAILED:
      'Some photos were not uploaded. Try again or remove them, then send.',
    FAILED_FINAL: 'Some photos cannot be uploaded. Remove them, then send.',
  }
  type Run = {
    id: string
    setup: () => Promise<void>
    marked: string
    message: string
    stored?: unknown
    max?: number
  }
  const runs: Run[] = [
    {
      id: 'a',
      setup: async () => {},
      marked: 'Take a photo',
      message: messages.REQUIRED,
    },
    {
      id: 'b',
      setup: async () => {
        await pick(file('a.jpg'))
        await prepared(0)
      },
      marked: 'Cancel: photo 1',
      message: messages.BUSY,
    },
    {
      id: 'c',
      setup: async () => {
        await pick(file('a.jpg'), file('b.jpg'))
        await prepared(0)
        await prepared(1)
        await act(async () => xhr(0).problem(413, 'FILE_TOO_LARGE'))
        await act(async () => xhr(1).fail())
      },
      marked: 'Remove photo 1 of 2',
      message: messages.FAILED,
    },
    {
      id: 'd',
      setup: async () => {
        await pick(file('a.jpg'))
        await prepared(0)
        await act(async () => xhr(0).fail())
      },
      marked: 'Try again: photo 1',
      message: messages.FAILED,
    },
    {
      id: 'e',
      setup: async () => {
        await pick(file('a.jpg'), file('b.jpg'))
        await prepared(0)
        await prepared(1)
        await act(async () => xhr(0).problem(409, 'MEDIA_QUOTA_EXCEEDED'))
      },
      marked: 'Remove photo 1 of 2',
      message: messages.FAILED_FINAL,
    },
    {
      id: 'f',
      setup: async () => {
        await pick(file('a.jpg'))
        await prepared(0)
        await act(async () => xhr(0).problem(415, 'UNSUPPORTED_MEDIA_TYPE'))
      },
      marked: 'Remove photo 1 of 1',
      message: messages.FAILED_FINAL,
    },
  ]
  for (const run of runs) {
    cleanup()
    FakeXhr.instances = []
    calls = []
    const send = frame()
    await run.setup()
    await sendPress()

    expect(send, run.id).not.toHaveBeenCalled()
    const marked = invalidMarks()
    expect(marked, run.id).toHaveLength(1)
    expect(marked[0], run.id).toBe(button(run.marked))
    expect(document.activeElement, run.id).toBe(marked[0])
    expect(describedText(marked[0]), run.id).toContain(run.message)
  }
})

test('[web-item-photo-answer/R3-S6] Run (g): a stored answer over the limit is stopped with the over-limit note, marking the first "Remove photo"', async () => {
  const send = frame({ max: 1, stored: { mediaIds: [A, B] } })
  await sendPress()

  expect(send).not.toHaveBeenCalled()
  const marked = invalidMarks()
  expect(marked).toEqual([button('Remove photo 1 of 2')])
  expect(document.activeElement).toBe(marked[0])
  expect(describedText(marked[0])).toContain(
    'The teacher lowered the number of photos. Remove 1 photo to send again.',
  )
  // no second message besides the note
  expect(screen.queryByText(/Add at least one photo|Wait until/)).toBeNull()
})

test('[web-item-photo-answer/R2-S7] A stored answer over the limit is stopped with TOO_MANY: the note stays, the first "Remove photo" is marked and focused', async () => {
  const send = frame({ max: 1, stored: { mediaIds: [A, B] } })
  expect(screen.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(
    2,
  )
  expect(
    screen.getByText(
      'The teacher lowered the number of photos. Remove 1 photo to send again.',
    ),
  ).toBeTruthy()

  await sendPress()

  expect(send).not.toHaveBeenCalled()
  expect(invalidMarks()).toEqual([button('Remove photo 1 of 2')])
  expect(document.activeElement).toBe(button('Remove photo 1 of 2'))
  // removing one photo clears the mark, and the next send goes through
  await press('Remove photo 1 of 2')
  expect(invalidMarks()).toHaveLength(0)
  await sendPress()
  expect(send).toHaveBeenCalledWith('i2', { mediaIds: [B] })
})

test('[web-item-photo-answer/R3-S6] A mark and its message leave at the next action and the same errors are never applied again', async () => {
  frame()
  await pick(file('a.jpg'), file('b.jpg'))
  await prepared(0)
  await sendPress()
  expect(invalidMarks()).toHaveLength(1)
  expect(
    screen.getByText('Wait until every photo is uploaded, then send.'),
  ).toBeTruthy()

  // the student's next action ends it
  await press('Cancel: photo 1')
  expect(invalidMarks()).toHaveLength(0)
  expect(
    screen.queryByText('Wait until every photo is uploaded, then send.'),
  ).toBeNull()
  await pick(file('c.jpg'))
  expect(invalidMarks()).toHaveLength(0)
  expect(screen.queryByText(/Wait until/)).toBeNull()

  // a second press makes a new object and marks again
  await sendPress()
  expect(invalidMarks()).toHaveLength(1)
})

test('[web-item-photo-answer/R3-S6] With no usable limit nothing can be marked: the frame shows its banner', async () => {
  render(
    <MemoryRouter>
      <Framed
        entry={photoAnswerEntry as unknown as AnyItemTypeEntry}
        itemId="i2"
        content={{ prompt: 'Photograph it.' }}
        lang="en"
        stored={undefined}
        send={vi.fn()}
        remove={vi.fn()}
        reread={vi.fn(async () => undefined)}
        held={false}
        recheck={async () => 'there'}
        probe={async () => 'there'}
        onNotFound={() => {}}
        onReload={async () => {}}
      />
    </MemoryRouter>,
  )
  await sendPress()
  expect(invalidMarks()).toHaveLength(0)
  expect(screen.getByText(en.studentLesson.sendFailed)).toBeTruthy()
  expect(screen.queryByText('Add at least one photo, then send.')).toBeNull()
})

const invalidAt = (...fieldErrors: { field: string; code: string }[]) =>
  new ApiError({
    message: 'Validation failed',
    status: 400,
    code: 'VALIDATION_FAILED',
    fieldErrors,
    isProblem: true,
  })

test('[web-item-photo-answer/R3-S7] Send sends the mediaIds in the shown order, and the View stays true after the 200', async () => {
  const send = frame()
  await pick(file('a.jpg'), file('b.jpg'))
  await prepared(0)
  await prepared(1)
  await act(async () => xhr(1).created(B))
  await act(async () => xhr(0).created(A))

  await sendPress()

  expect(send).toHaveBeenCalledTimes(1)
  expect(send).toHaveBeenCalledWith('i2', { mediaIds: [A, B] })
  // the View is unchanged: the same two uploaded tiles, the counter, enabled pickers
  expect(screen.getAllByText('Uploaded')).toHaveLength(2)
  expect(screen.getByText('Photos: 2 of 3')).toBeTruthy()
  expect(button('Take a photo').disabled).toBe(false)
  expect(FakeXhr.instances).toHaveLength(2)
})

test("[web-item-photo-answer/R3-S7] A failed PUT shows the frame's banner and a retry sends the same ids with no new upload", async () => {
  const send = vi
    .fn()
    .mockRejectedValueOnce(
      new ApiError({ message: 'boom', status: 500, isProblem: true }),
    )
    .mockResolvedValue({ itemId: 'i2', result: 'unchecked', submittedAt: null })
  frame({ send })
  await pick(file('a.jpg'), file('b.jpg'))
  await prepared(0)
  await prepared(1)
  await act(async () => xhr(0).created(A))
  await act(async () => xhr(1).created(B))

  await sendPress()
  expect(screen.getByText(en.studentLesson.sendFailed)).toBeTruthy()
  await sendPress()

  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[1]).toEqual(['i2', { mediaIds: [A, B] }])
  expect(FakeXhr.instances).toHaveLength(2)
})

test('[web-item-photo-answer/R3-S8] A re-send replaces the whole set: the kept photo first, the new one after it', async () => {
  const send = frame({ max: 3, stored: { mediaIds: [A, B] } })
  expect(screen.getAllByText('Uploaded')).toHaveLength(2)

  await press('Remove photo 1 of 2')
  await pick(file('c.jpg'))
  await prepared(0)
  await act(async () => xhr(0).created(C))
  await sendPress()

  expect(send).toHaveBeenCalledWith('i2', { mediaIds: [B, C] })
})

test('[web-item-photo-answer/R3-S9] A 400 at mediaIds[i] marks photo i, offers "Remove photo" and never rejects another photo', async () => {
  const send = vi
    .fn()
    .mockRejectedValueOnce(
      invalidAt({ field: 'mediaIds[1]', code: 'INVALID_FORMAT' }),
    )
    .mockResolvedValue({ itemId: 'i2', result: 'unchecked', submittedAt: null })
  frame({ send, stored: { mediaIds: [A, B, C] } })

  await sendPress()

  const second = tiles()[1]
  expect(
    within(second).getByText(
      'This photo is no longer valid. Remove it and add it again.',
    ),
  ).toBeTruthy()
  expect(within(second).queryByRole('button', { name: /Try again/ })).toBeNull()
  const remove = within(second).getByRole('button', {
    name: 'Remove photo 2 of 3',
  })
  expect(invalidMarks()).toEqual([remove])
  expect(describedText(remove)).toContain('no longer valid')
  expect(document.activeElement).toBe(remove)
  expect(screen.queryByText(en.studentLesson.sendFailed)).toBeNull()
  // the value is pending: the next press is stopped by the check
  await sendPress()
  expect(send).toHaveBeenCalledTimes(1)
  expect(
    screen.getByText('Some photos cannot be uploaded. Remove them, then send.'),
  ).toBeTruthy()

  // the held object is never applied again: the old third photo is not marked
  await press('Remove photo 2 of 3')
  expect(tiles()).toHaveLength(2)
  expect(invalidMarks()).toHaveLength(0)
  expect(screen.queryByText(/no longer valid/)).toBeNull()
  expect(screen.getAllByText('Uploaded')).toHaveLength(2)
  await sendPress()
  expect(send).toHaveBeenLastCalledWith('i2', { mediaIds: [A, C] })

  // a photo picked and uploaded afterwards takes a free slot and is not marked either
  await pick(file('d.jpg'))
  await prepared(0)
  await act(async () => xhr(0).created(ID(3)))
  expect(invalidMarks()).toHaveLength(0)
  expect(screen.queryByText(/no longer valid/)).toBeNull()
})

test('[web-item-photo-answer/R3-S9] An index past the tiles and codes the View does not read draw nothing, so the frame shows its banner', async () => {
  for (const errors of [
    [{ field: 'mediaIds[5]', code: 'INVALID_FORMAT' }],
    [
      { field: 'mediaIds[0]', code: 'TOO_LONG' },
      { field: 'mediaIds[2]', code: 'REQUIRED' },
    ],
  ]) {
    cleanup()
    const send = vi.fn().mockRejectedValue(invalidAt(...errors))
    frame({ send, stored: { mediaIds: [A, B, C] } })
    await sendPress()
    expect(send).toHaveBeenCalledTimes(1)
    expect(screen.getByText(en.studentLesson.sendFailed)).toBeTruthy()
    expect(invalidMarks()).toHaveLength(0)
    expect(screen.queryByText(/no longer valid/)).toBeNull()
    expect(screen.getAllByText('Uploaded')).toHaveLength(3)
  }
})

test('[web-item-photo-answer/R3-S9] On an untouched View the index names the stored array: a hidden entry marks no shown photo, and the frame shows its banner', async () => {
  const send = vi
    .fn()
    .mockRejectedValueOnce(
      invalidAt({ field: 'mediaIds[0]', code: 'INVALID_FORMAT' }),
    )
    .mockRejectedValueOnce(
      invalidAt({ field: 'mediaIds[1]', code: 'INVALID_FORMAT' }),
    )
  frame({ send, stored: { mediaIds: ['not-a-uuid', A] } })

  // the stored array is sent as it is; the hidden entry 0 is named, and no shown photo is
  await sendPress()
  expect(send).toHaveBeenLastCalledWith('i2', { mediaIds: ['not-a-uuid', A] })
  expect(screen.getByText(en.studentLesson.sendFailed)).toBeTruthy()
  expect(invalidMarks()).toHaveLength(0)
  expect(screen.queryByText(/no longer valid/)).toBeNull()

  // entry 1 is the shown photo A
  await sendPress()
  expect(
    within(tiles()[0]).getByText(
      'This photo is no longer valid. Remove it and add it again.',
    ),
  ).toBeTruthy()
})

test('[web-item-photo-answer/R3-S9] The mark of a rejected photo is read in Russian', async () => {
  await setUiLanguage('ru')
  const send = vi
    .fn()
    .mockRejectedValue(
      invalidAt({ field: 'mediaIds[0]', code: 'INVALID_FORMAT' }),
    )
  frame({ send, max: 3, stored: { mediaIds: [A] } })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Отправить' }))
  })
  await settle()
  expect(
    screen.getByText(
      'Это фото больше не подходит. Удалите его и добавьте снова.',
    ),
  ).toBeTruthy()
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Удалить фото 1 из 1' }),
  )
})
