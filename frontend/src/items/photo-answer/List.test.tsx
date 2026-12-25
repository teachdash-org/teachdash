import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setUiLanguage } from '../../i18n'
import { UnsupportedImageError, prepareImage } from '../../media/prepareImage'
import { photoAnswerEntry } from './entry'
import type { PhotoAnswerContent } from './project'
import { FakeXhr } from './testKit'

// The photo list of a student's View (web-item-photo-answer R2): the pickers, the tiles of every
// state, the limit, the stored answer, the queue, the focus and the unmount. Nothing here uses
// a camera, a device picker or a real request: `prepareImage` is held by the test, requests go
// through a `FakeXhr`, object URLs through stubs.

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
const A = ID(0)
const B = ID(1)
const C = ID(2)

beforeEach(async () => {
  await setUiLanguage('en')
  FakeXhr.instances = []
  calls = []
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  Object.assign(URL, { createObjectURL, revokeObjectURL })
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
  await setUiLanguage('en')
})

const content = (maxPhotos: unknown = 3): PhotoAnswerContent =>
  ({ prompt: 'Photograph your notebook.', maxPhotos }) as PhotoAnswerContent

function renderView(
  options: {
    max?: unknown
    answer?: unknown
    disabled?: boolean
    strict?: boolean
  } = {},
) {
  const onAnswer = vi.fn()
  const element = (disabled?: boolean) => {
    const view = (
      <View
        content={
          options.max === undefined && 'max' in options
            ? ({ prompt: 'Photograph it.' } as never)
            : content(options.max)
        }
        lang="en"
        answer={options.answer as never}
        onAnswer={onAnswer}
        disabled={disabled}
      />
    )
    return options.strict ? <StrictMode>{view}</StrictMode> : view
  }
  const view = render(element(options.disabled))
  return {
    onAnswer,
    view,
    setDisabled: (disabled: boolean) => view.rerender(element(disabled)),
  }
}

const file = (name: string, bytes: number[] = [0xff, 0xd8, 0xff, 0xe0]) =>
  new File([new Uint8Array(bytes)], name, { type: 'image/jpeg' })
const inputs = () =>
  Array.from(document.querySelectorAll<HTMLInputElement>('input[type="file"]'))
const take = () => inputs()[0]
const choose = () => inputs()[1]
const pick = async (input: HTMLInputElement, ...files: File[]) => {
  await act(async () => {
    fireEvent.change(input, { target: { files } })
  })
}
const button = (name: string | RegExp) =>
  screen.getByRole('button', { name }) as HTMLButtonElement
const maybeButton = (name: string | RegExp) =>
  screen.queryByRole('button', { name }) as HTMLButtonElement | null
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
const counter = () => screen.getByText(/^Photos: /)
const live = () =>
  Array.from(document.querySelectorAll('[role="status"]')).at(-1) as HTMLElement
const settle = () => act(async () => {})
// Lets the oldest held preparation finish and the upload start.
const prepared = async (index: number) => {
  await act(async () => calls[index].resolve())
  await settle()
}
const lastXhr = () => FakeXhr.instances[FakeXhr.instances.length - 1]
const said = async (text: string) =>
  waitFor(() => expect(live().textContent).toBe(text))

test('[web-item-photo-answer/R2-S1] The empty View shows the prompt, the two pickers and the counter, and reports nothing at mount', async () => {
  const { onAnswer } = renderView()

  expect(screen.getByText('Photograph your notebook.')).toBeTruthy()
  const takeButton = button('Take a photo')
  const chooseButton = button('Choose from device')
  for (const one of [takeButton, chooseButton]) {
    expect(one.className).toContain('secondary')
    expect(one.getAttribute('type')).toBe('button')
    expect(one.querySelector('svg')).toBeNull()
    expect(one.disabled).toBe(false)
  }
  const line = counter()
  expect(line.textContent).toBe('Photos: 0 of 3')
  expect(line.getAttribute('tabindex')).toBe('-1')
  expect(tiles()).toHaveLength(0)
  // the two hidden inputs, neither a tab stop and neither naming HEIC
  expect(inputs()).toHaveLength(2)
  expect(take().getAttribute('accept')).toBe('image/*')
  expect(take().getAttribute('capture')).toBe('environment')
  expect(take().multiple).toBe(false)
  expect(choose().getAttribute('accept')).toBe('image/*')
  expect(choose().multiple).toBe(true)
  expect(choose().hasAttribute('capture')).toBe(false)
  for (const input of inputs()) {
    expect(input.hidden).toBe(true)
    expect(input.getAttribute('accept')).not.toContain('heic')
  }
  // each button presses its own input from the click handler
  const clicked: HTMLInputElement[] = []
  const click = vi
    .spyOn(HTMLInputElement.prototype, 'click')
    .mockImplementation(function (this: HTMLInputElement) {
      clicked.push(this)
    })
  fireEvent.click(takeButton)
  fireEvent.click(chooseButton)
  click.mockRestore()
  expect(clicked).toEqual([take(), choose()])
  expect(onAnswer).not.toHaveBeenCalled()
})

test('[web-item-photo-answer/R2-S1] The empty View reads in Russian', async () => {
  await setUiLanguage('ru')
  renderView()
  expect(button('Сделать фото')).toBeTruthy()
  expect(button('Выбрать с устройства')).toBeTruthy()
  expect(screen.getByText('Фотографий: 0 из 3')).toBeTruthy()
})

test('[web-item-photo-answer/R2-S2] Choosing files adds one tile each, in the picked order, and resets the input', async () => {
  renderView()

  await pick(choose(), file('a.jpg'), file('b.png'))
  expect(tiles().map((tile) => tile.textContent)).toEqual([
    expect.stringContaining('Photo 1'),
    expect.stringContaining('Photo 2'),
  ])
  expect(counter().textContent).toBe('Photos: 2 of 3')
  await pick(take(), file('c.webp'))
  expect(tiles()).toHaveLength(3)
  expect(tiles()[2].textContent).toContain('Photo 3')
  expect(counter().textContent).toBe('Photos: 3 of 3')
  // the input is emptied after each pick, so the same file can be picked again
  expect(choose().value).toBe('')
  expect(take().value).toBe('')
  // each tile starts preparing (the later ones wait for their turn)
  for (const [index, tile] of tiles().entries()) {
    expect(within(tile).getByText(`Preparing photo ${index + 1}…`)).toBeTruthy()
  }
  // the order never changes while they prepare and upload
  await prepared(0)
  await prepared(1)
  expect(
    tiles().map((tile) => within(tile).getByText(/^Photo \d$/).textContent),
  ).toEqual(['Photo 1', 'Photo 2', 'Photo 3'])
})

test('[web-item-photo-answer/R2-S2] A cancelled dialog (no change event) changes nothing and a pick of no file adds no tile', async () => {
  const { onAnswer } = renderView()
  await pick(choose())
  expect(tiles()).toHaveLength(0)
  expect(button('Take a photo').disabled).toBe(false)
  expect(button('Choose from device').disabled).toBe(false)
  expect(onAnswer).not.toHaveBeenCalled()
})

test('[web-item-photo-answer/R2-S3] At the limit the pickers are disabled with the reason, and files past the limit are not added', async () => {
  renderView({ answer: { mediaIds: [A] } })

  await pick(
    choose(),
    file('a.jpg'),
    file('b.jpg'),
    file('c.jpg'),
    file('d.jpg'),
  )

  expect(tiles()).toHaveLength(3)
  expect(counter().textContent).toBe('Photos: 3 of 3')
  expect(
    screen.getByText('2 photos were added. The other files did not fit.'),
  ).toBeTruthy()
  const note = screen.getByText(
    '2 photos were added. The other files did not fit.',
  )
  expect(note.closest('[role="status"]')).not.toBeNull()
  const limit = screen.getByText(
    'You added the most photos this item allows. Remove one to add another.',
  )
  for (const name of ['Take a photo', 'Choose from device']) {
    const picker = button(name)
    expect(picker.disabled).toBe(true)
    expect(picker.getAttribute('aria-describedby')).toBe(limit.id)
  }
  expect(document.activeElement).toBe(counter())
  // the third and the fourth file were never prepared
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].file.name).toBe('a.jpg')

  // "Remove photo" enables the pickers and takes the limit line away
  await press('Remove photo 1 of 3')
  expect(button('Take a photo').disabled).toBe(false)
  expect(button('Choose from device').disabled).toBe(false)
  expect(
    screen.queryByText(/You added the most photos this item allows/),
  ).toBeNull()
  // a pick that fits entirely removes the note
  await pick(take(), file('e.jpg'))
  expect(screen.queryByText(/The other files did not fit/)).toBeNull()
})

test('[web-item-photo-answer/R2-S3] The note counts one photo in the singular and in Russian', async () => {
  renderView({ answer: { mediaIds: [A, B] } })
  await pick(choose(), file('a.jpg'), file('b.jpg'))
  expect(
    screen.getByText('1 photo was added. The other files did not fit.'),
  ).toBeTruthy()
  cleanup()
  await setUiLanguage('ru')
  renderView({ answer: { mediaIds: [A] } })
  await pick(choose(), file('a.jpg'), file('b.jpg'), file('c.jpg'))
  expect(
    screen.getByText('Добавлено фото: 2. Остальные файлы не поместились.'),
  ).toBeTruthy()
  expect(
    screen.getByText(
      'Вы добавили максимум фотографий для этого задания. Удалите одну, чтобы добавить другую.',
    ),
  ).toBeTruthy()
})

const UNSUPPORTED =
  'This file cannot be read as a photo. Remove it and choose a JPEG, PNG or WebP file.'

test('[web-item-photo-answer/R2-S4] A file prepareImage cannot read gets the unsupported-type message and only "Remove photo"', async () => {
  const { onAnswer } = renderView()
  // a text file named .jpg, a truncated PNG and a file with no image bytes at all
  for (const name of ['notes.jpg', 'cut.png', 'photo.heic']) {
    await pick(choose(), file(name, [0x68, 0x69]))
  }
  for (const index of [0, 1, 2]) {
    await act(async () => calls[index].reject(new UnsupportedImageError()))
    await settle()
  }

  expect(tiles()).toHaveLength(3)
  for (const tile of tiles()) {
    expect(within(tile).getByText(UNSUPPORTED)).toBeTruthy()
    expect(within(tile).getByRole('button', { name: /^Remove photo \d of 3$/ }))
    expect(
      within(tile).queryByRole('button', { name: /^Try again/ }),
    ).toBeNull()
    expect(tile.querySelector('img')).toBeNull()
    expect(tile.querySelector('svg')).not.toBeNull()
  }
  expect(FakeXhr.instances).toHaveLength(0)
  expect(counter().textContent).toBe('Photos: 3 of 3')
  expect(onAnswer).toHaveBeenLastCalledWith({ pending: true })
})

test('[web-item-photo-answer/R2-S4] A GIF is refused before prepareImage with the same message', async () => {
  renderView()
  await pick(choose(), file('anim.gif', [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))
  await waitFor(() => expect(screen.getByText(UNSUPPORTED)).toBeTruthy())
  expect(calls).toHaveLength(0)
  expect(FakeXhr.instances).toHaveLength(0)
  expect(maybeButton('Remove photo 1 of 1')).not.toBeNull()
})

test('[web-item-photo-answer/R2-S4] The unsupported message reads in Russian', async () => {
  await setUiLanguage('ru')
  renderView()
  await pick(choose(), file('anim.gif', [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))
  expect(
    await screen.findByText(
      'Файл не удалось прочитать как фотографию. Удалите его и выберите файл JPEG, PNG или WebP.',
    ),
  ).toBeTruthy()
  expect(button('Удалить фото 1 из 1')).toBeTruthy()
})

test('[web-item-photo-answer/R2-S5] "Remove photo" acts at once, renumbers the tiles and moves focus to the counter', async () => {
  const { onAnswer } = renderView({ answer: { mediaIds: [A, B, C] } })
  expect(tiles()).toHaveLength(3)

  await press('Remove photo 2 of 3')

  expect(document.querySelector('dialog')).toBeNull()
  expect(tiles()).toHaveLength(2)
  expect(button('Remove photo 2 of 2')).toBeTruthy()
  expect(counter().textContent).toBe('Photos: 2 of 3')
  expect(document.activeElement).toBe(counter())
  for (const one of screen.getAllByRole('button', { name: /^Remove photo/ })) {
    expect(one.textContent).toBe('Remove photo')
    expect(one.className).toContain('secondary')
    expect(one.className).not.toContain('muted')
  }
  expect(onAnswer).toHaveBeenLastCalledWith({ mediaIds: [A, C] })
  // nothing is deleted on the server: no request
  expect(FakeXhr.instances).toHaveLength(0)
  await said('Photo removed. 2 of 3 photos.')

  await press('Remove photo 1 of 2')
  await press('Remove photo 1 of 1')
  expect(onAnswer).toHaveBeenLastCalledWith(null)
  expect(document.activeElement).toBe(counter())
})

test('[web-item-photo-answer/R2-S5] "Remove photo" reads in Russian', async () => {
  await setUiLanguage('ru')
  renderView({ answer: { mediaIds: [A, B] } })
  await press('Удалить фото 1 из 2')
  expect(button('Удалить фото 1 из 1')).toBeTruthy()
  await said('Фото удалено. Фотографий: 1 из 3.')
})

// Five photos in the five states of the table: uploaded, uploading, failed (a network
// failure), failed (413) and preparing.
async function everyState(options: Parameters<typeof renderView>[0] = {}) {
  const view = renderView({ max: 5, ...options })
  await pick(
    choose(),
    file('a.jpg'),
    file('b.jpg'),
    file('c.jpg'),
    file('d.jpg'),
    file('e.jpg'),
  )
  await prepared(0)
  await act(async () => FakeXhr.instances[0].created(A))
  await prepared(1)
  await act(async () => FakeXhr.instances[1].progress(40, 100))
  await prepared(2)
  await act(async () => FakeXhr.instances[2].fail())
  await prepared(3)
  await act(async () =>
    FakeXhr.instances[3].problem(413, 'FILE_TOO_LARGE', {
      limitBytes: 10485760,
    }),
  )
  return view
}

test('[web-item-photo-answer/R2-S6] Each tile state shows exactly the controls of the state table', async () => {
  await everyState()
  const [uploaded, uploading, retryable, final, preparing] = tiles()

  // uploaded: thumbnail, check icon, "Uploaded", one enabled "Remove photo"
  expect(within(uploaded).getByText('Uploaded')).toBeTruthy()
  expect(uploaded.querySelector('img')).not.toBeNull()
  expect(
    within(uploaded).getByRole('button', { name: 'Remove photo 1 of 5' }),
  ).toHaveProperty('disabled', false)
  expect(within(uploaded).queryByRole('button', { name: /Cancel/ })).toBeNull()
  expect(
    within(uploaded).queryByRole('button', { name: /Try again/ }),
  ).toBeNull()

  // uploading: thumbnail, text, the bar with its percent and one enabled "Cancel"
  expect(within(uploading).getByText('Uploading photo 2…')).toBeTruthy()
  expect(uploading.querySelector('img')).not.toBeNull()
  const bar = within(uploading).getByRole('progressbar', {
    name: 'Upload progress: photo 2',
  })
  expect(bar.getAttribute('value')).toBe('40')
  expect(within(uploading).getByText('40%').getAttribute('aria-hidden')).toBe(
    'true',
  )
  expect(
    within(uploading).getByRole('button', { name: 'Cancel: photo 2' }),
  ).toHaveProperty('disabled', false)
  expect(within(uploading).queryByRole('button', { name: /Remove/ })).toBeNull()

  // failed, retryable: the thumbnail, the message, "Try again" and "Remove photo"
  expect(retryable.querySelector('img')).not.toBeNull()
  expect(
    within(retryable).getByText(
      'The connection was lost. The photo was not uploaded. Press “Try again”.',
    ),
  ).toBeTruthy()
  expect(
    within(retryable).getByRole('button', { name: 'Try again: photo 3' }),
  ).toHaveProperty('disabled', false)
  expect(
    within(retryable).getByRole('button', { name: 'Remove photo 3 of 5' }),
  ).toHaveProperty('disabled', false)

  // failed, final (413 with a limit): "Remove photo" alone
  expect(
    within(final).getByText(
      'This photo is larger than 10 MB. Remove it and choose a smaller one.',
    ),
  ).toBeTruthy()
  expect(within(final).queryByRole('button', { name: /Try again/ })).toBeNull()
  expect(
    within(final).getByRole('button', { name: 'Remove photo 4 of 5' }),
  ).toHaveProperty('disabled', false)

  // preparing: the placeholder, the text, a bar at 0 and "Cancel" only
  expect(within(preparing).getByText('Preparing photo 5…')).toBeTruthy()
  expect(preparing.querySelector('img')).toBeNull()
  expect(
    within(preparing)
      .getByRole('progressbar', { name: 'Upload progress: photo 5' })
      .getAttribute('value'),
  ).toBe('0')
  expect(
    within(preparing).getByRole('button', { name: 'Cancel: photo 5' }),
  ).toHaveProperty('disabled', false)
  expect(within(preparing).queryByRole('button', { name: /Remove/ })).toBeNull()
})

test('[web-item-photo-answer/R2-S6] With the frame disabled only "Cancel" stays enabled, and a stored photo has the controls of an uploaded one', async () => {
  const { setDisabled } = await everyState()
  setDisabled(true)
  const states = tiles()
  for (const name of [
    'Remove photo 1 of 5',
    'Try again: photo 3',
    'Remove photo 3 of 5',
    'Remove photo 4 of 5',
    'Take a photo',
    'Choose from device',
  ]) {
    expect(button(name).disabled).toBe(true)
  }
  expect(button('Cancel: photo 2').disabled).toBe(false)
  expect(button('Cancel: photo 5').disabled).toBe(false)
  expect(states[1].querySelector('img')).not.toBeNull()
  cleanup()

  renderView({ answer: { mediaIds: [A] } })
  const stored = tiles()[0]
  expect(within(stored).getByText('Uploaded')).toBeTruthy()
  expect(within(stored).getByRole('button', { name: 'Remove photo 1 of 1' }))
  expect(
    within(stored).queryByRole('button', { name: /Cancel|Try again/ }),
  ).toBeNull()
})

test('[web-item-photo-answer/R2-S6] The tile states read in Russian', async () => {
  await setUiLanguage('ru')
  await everyState()
  const [, uploading, retryable, final, preparing] = tiles()
  expect(within(uploading).getByText('Загрузка фото 2…')).toBeTruthy()
  expect(within(uploading).getByRole('button', { name: 'Отмена: фото 2' }))
  expect(within(preparing).getByText('Подготовка фото 5…')).toBeTruthy()
  expect(
    within(retryable).getByText(
      'Соединение потеряно. Фото не загружено. Нажмите «Повторить попытку».',
    ),
  ).toBeTruthy()
  expect(
    within(retryable).getByRole('button', {
      name: 'Повторить попытку: фото 3',
    }),
  ).toBeTruthy()
  expect(
    within(final).getByText(
      /^Фотография больше 10 МБ\. Удалите её и выберите меньшую\.$/,
    ),
  ).toBeTruthy()
})

test('[web-item-photo-answer/R2-S7] A stored answer fills the list as uploaded tiles with their stored files, and reports nothing', async () => {
  const { onAnswer } = renderView({ answer: { mediaIds: [A, B] } })

  expect(tiles()).toHaveLength(2)
  expect(counter().textContent).toBe('Photos: 2 of 3')
  const images = tiles().map((tile) => tile.querySelector('img')!)
  expect(images.map((image) => image.getAttribute('src'))).toEqual([
    `/api/media/${A}`,
    `/api/media/${B}`,
  ])
  expect(images[0].getAttribute('loading')).toBe('lazy')
  expect(button('Take a photo').disabled).toBe(false)
  expect(createObjectURL).not.toHaveBeenCalled()
  expect(onAnswer).not.toHaveBeenCalled()
})

test('[web-item-photo-answer/R2-S7] A stored answer over the limit disables the pickers and says how many photos to remove', async () => {
  renderView({ max: 1, answer: { mediaIds: [A, B] } })

  expect(button('Take a photo').disabled).toBe(true)
  expect(button('Choose from device').disabled).toBe(true)
  const note = screen.getByText(
    'The teacher lowered the number of photos. Remove 1 photo to send again.',
  )
  expect(note.closest('[role="status"]')).not.toBeNull()
  expect(button('Take a photo').getAttribute('aria-describedby')).toBe(
    note.closest('p')!.id,
  )
  expect(button('Remove photo 1 of 2').disabled).toBe(false)
  expect(button('Remove photo 2 of 2').disabled).toBe(false)
  expect(
    screen.queryByText(/You added the most photos this item allows/),
  ).toBeNull()
})

test('[web-item-photo-answer/R2-S7] An id that is not a canonical lowercase UUID gives no tile', async () => {
  const { onAnswer } = renderView({
    answer: { mediaIds: ['not-a-uuid', A.toUpperCase()] },
  })
  expect(tiles()).toHaveLength(0)
  expect(counter().textContent).toBe('Photos: 0 of 3')
  expect(onAnswer).not.toHaveBeenCalled()
})

test('[web-item-photo-answer/R2-S7] A stored photo whose image fails to load keeps its tile, a muted note and "Remove photo"', async () => {
  const { onAnswer } = renderView({ answer: { mediaIds: [A] } })
  const tile = tiles()[0]
  fireEvent.error(tile.querySelector('img')!)

  expect(within(tile).getByText('This photo could not be shown.')).toBeTruthy()
  expect(tile.querySelector('img')).toBeNull()
  expect(tile.querySelector('svg')).not.toBeNull()
  expect(
    within(tile).getByRole('button', { name: 'Remove photo 1 of 1' }),
  ).toHaveProperty('disabled', false)
  expect(within(tile).getByText('Uploaded')).toBeTruthy()
  expect(onAnswer).not.toHaveBeenCalled()
})

test('[web-item-photo-answer/R2-S8] Photos are prepared one at a time and keep the shown order', async () => {
  const { onAnswer } = renderView({ max: 5 })
  await pick(
    choose(),
    file('a.jpg'),
    file('b.jpg'),
    file('c.jpg'),
    file('d.jpg'),
    file('e.jpg'),
  )

  // only the first photo is being prepared; the others wait
  expect(calls.map((call) => call.file.name)).toEqual(['a.jpg'])
  await prepared(0)
  // photo 1 uploads while photo 2 prepares
  expect(FakeXhr.instances).toHaveLength(1)
  expect(calls.map((call) => call.file.name)).toEqual(['a.jpg', 'b.jpg'])
  await prepared(1)
  await prepared(2)
  await prepared(3)
  await prepared(4)
  expect(calls).toHaveLength(5)
  expect(FakeXhr.instances).toHaveLength(5)

  // the uploads end in another order than the shown one
  for (const index of [4, 2, 0, 3, 1]) {
    await act(async () => FakeXhr.instances[index].created(ID(index)))
  }
  expect(onAnswer).toHaveBeenLastCalledWith({
    mediaIds: [ID(0), ID(1), ID(2), ID(3), ID(4)],
  })
})

test('[web-item-photo-answer/R2-S8] A photo cancelled while it waits for its turn is skipped by the queue', async () => {
  renderView({ max: 5 })
  await pick(choose(), file('a.jpg'), file('b.jpg'), file('c.jpg'))
  await press('Cancel: photo 2')
  expect(tiles()).toHaveLength(2)

  await prepared(0)

  expect(calls.map((call) => call.file.name)).toEqual(['a.jpg', 'c.jpg'])
})

test('[web-item-photo-answer/R2-S9] While the frame is busy the pickers and the tile buttons are disabled, "Cancel" stays enabled, and no press submits a form', async () => {
  const { setDisabled } = await everyState()
  setDisabled(true)
  const requests = FakeXhr.instances.length

  for (const one of screen.getAllByRole('button')) {
    expect(one.getAttribute('type')).toBe('button')
  }
  expect(button('Cancel: photo 2').disabled).toBe(false)
  expect(button('Remove photo 1 of 5').disabled).toBe(true)
  expect(button('Try again: photo 3').disabled).toBe(true)
  for (const name of [
    'Remove photo 1 of 5',
    'Try again: photo 3',
    'Take a photo',
  ]) {
    fireEvent.click(button(name))
    fireEvent.keyDown(button(name), { key: 'Enter' })
  }
  fireEvent.click(button('Cancel: photo 2'))
  // no press starts a request, and "Cancel" (enabled) hands its focus to the counter, not <body>
  expect(FakeXhr.instances).toHaveLength(requests)
  expect(document.activeElement).toBe(counter())
})

test('[web-item-photo-answer/R2-S10] The unmount aborts the uploads, ignores late answers and revokes every object URL once', async () => {
  const { view, onAnswer } = renderView({ max: 5, answer: { mediaIds: [A] } })
  await pick(choose(), file('b.jpg'), file('c.jpg'), file('d.jpg'))
  await prepared(0)
  await act(async () => FakeXhr.instances[0].created(B))
  await prepared(1)
  // photo 4 is held in its preparation; photo 3 uploads; photo 2 is uploaded; photo 1 stored
  expect(createObjectURL).toHaveBeenCalledTimes(2)
  const calledBefore = onAnswer.mock.calls.length

  view.unmount()

  expect(FakeXhr.instances[1].aborted).toBe(true)
  expect(revokeObjectURL).toHaveBeenCalledTimes(2)
  // a preparation that ends after the unmount starts no upload and makes no URL
  await act(async () => calls[2].resolve())
  expect(FakeXhr.instances).toHaveLength(2)
  expect(createObjectURL).toHaveBeenCalledTimes(2)
  // a late answer calls no `onAnswer`
  await act(async () => FakeXhr.instances[1].created(C))
  expect(onAnswer.mock.calls.length).toBe(calledBefore)
  expect(revokeObjectURL).toHaveBeenCalledTimes(2)
})

test('[web-item-photo-answer/R2-S10] Removing and cancelling revoke the object URL once, and the unmount does not revoke it again', async () => {
  const { view } = renderView({ max: 5 })
  await pick(choose(), file('a.jpg'), file('b.jpg'))
  await prepared(0)
  await act(async () => FakeXhr.instances[0].created(A))
  await prepared(1)
  expect(createObjectURL).toHaveBeenCalledTimes(2)

  await press('Remove photo 1 of 2')
  expect(revokeObjectURL).toHaveBeenCalledTimes(1)
  await press('Cancel: photo 1')
  expect(revokeObjectURL).toHaveBeenCalledTimes(2)
  expect(FakeXhr.instances[1].aborted).toBe(true)
  view.unmount()
  expect(revokeObjectURL).toHaveBeenCalledTimes(2)
})

test('[web-item-photo-answer/R2-S10] The object URL of a photo is made once under StrictMode', async () => {
  renderView({ max: 5, strict: true })
  await pick(choose(), file('a.jpg'))
  await prepared(0)
  expect(createObjectURL).toHaveBeenCalledTimes(1)
  expect(FakeXhr.instances).toHaveLength(1)
})

test('[web-item-photo-answer/R2-S11] Focus stays on the picker after a pick that leaves a slot, and goes to the counter when the pick fills the list', async () => {
  renderView({ max: 2 })
  const chooseButton = button('Choose from device')
  chooseButton.focus()
  await pick(choose(), file('a.jpg'))
  expect(document.activeElement).toBe(chooseButton)

  await pick(choose(), file('b.jpg'))
  expect(button('Choose from device').disabled).toBe(true)
  expect(document.activeElement).toBe(counter())
})

test('[web-item-photo-answer/R2-S11] After "Remove photo" and "Cancel" focus goes to the counter line, never to <body>', async () => {
  renderView({ max: 3, answer: { mediaIds: [A, B] } })
  button('Remove photo 1 of 2').focus()
  await press('Remove photo 1 of 2')
  expect(document.activeElement).toBe(counter())
  expect(document.activeElement).not.toBe(document.body)

  await pick(choose(), file('c.jpg'))
  button('Cancel: photo 2').focus()
  await press('Cancel: photo 2')
  expect(document.activeElement).toBe(counter())
})

async function failedTile() {
  const view = renderView({ max: 3 })
  await pick(choose(), file('a.jpg'))
  await prepared(0)
  await act(async () => FakeXhr.instances[0].fail())
  return view
}

test('[web-item-photo-answer/R2-S11] "Try again" puts focus on that tile\'s "Cancel", then on "Remove photo" after a success', async () => {
  const { onAnswer } = await failedTile()
  button('Try again: photo 1').focus()

  await press('Try again: photo 1')

  // only photo 1 is uploaded again, with the prepared blob, and prepareImage is not called again
  expect(calls).toHaveLength(1)
  expect(FakeXhr.instances).toHaveLength(2)
  expect(document.activeElement).toBe(button('Cancel: photo 1'))
  expect(screen.queryByText(/The connection was lost/)).toBeNull()
  await act(async () => lastXhr().created(A))
  expect(document.activeElement).toBe(button('Remove photo 1 of 1'))
  expect(onAnswer).toHaveBeenLastCalledWith({ mediaIds: [A] })
})

test('[web-item-photo-answer/R2-S11] After a second failure focus goes back to "Try again", and a final failure to "Remove photo"', async () => {
  await failedTile()
  await press('Try again: photo 1')
  await act(async () => lastXhr().fail())
  expect(document.activeElement).toBe(button('Try again: photo 1'))

  await press('Try again: photo 1')
  await act(async () => lastXhr().problem(413, 'FILE_TOO_LARGE'))
  expect(document.activeElement).toBe(button('Remove photo 1 of 1'))
  expect(
    screen.getByText(
      'This photo is too large. Remove it and choose a smaller one.',
    ),
  ).toBeTruthy()
})

test('[web-item-photo-answer/R2-S11] Focus the person moved elsewhere during a retry is left alone', async () => {
  renderView({ max: 3, answer: { mediaIds: [A] } })
  await pick(choose(), file('a.jpg'))
  await prepared(0)
  await act(async () => FakeXhr.instances[0].fail())
  await press('Try again: photo 2')
  const elsewhere = button('Remove photo 1 of 2')
  elsewhere.focus()

  await act(async () => lastXhr().created(B))

  expect(document.activeElement).toBe(elsewhere)
})

// The focus table of R2-S11, one test per transition, with focus on the tile's "Cancel" and, for
// the ends, on <body> and elsewhere.
const toBody = () => (document.activeElement as HTMLElement).blur()
async function oneUploading(max = 3) {
  const view = renderView({ max })
  await pick(choose(), file('a.jpg'))
  return view
}
const ends = {
  'P2 to P3 (uploaded)': async () => lastXhr().created(A),
  'P2 to P4 (retryable failure)': async () => lastXhr().fail(),
  'P2 to P5 (final failure)': async () =>
    lastXhr().problem(413, 'FILE_TOO_LARGE'),
}
const goesTo = {
  'P2 to P3 (uploaded)': 'Remove photo 1 of 1',
  'P2 to P4 (retryable failure)': 'Try again: photo 1',
  'P2 to P5 (final failure)': 'Remove photo 1 of 1',
} as const

test('[web-item-photo-answer/R2-S11] P1 to P2 keeps focus on that tile\'s "Cancel", the same button', async () => {
  await oneUploading()
  const cancel = button('Cancel: photo 1')
  cancel.focus()

  await prepared(0)

  expect(FakeXhr.instances).toHaveLength(1)
  expect(button('Cancel: photo 1')).toBe(cancel)
  expect(document.activeElement).toBe(cancel)
})

test('[web-item-photo-answer/R2-S11] P1 to P2 with focus on <body> or elsewhere moves nothing', async () => {
  await oneUploading()
  toBody()
  await prepared(0)
  expect(document.activeElement).toBe(document.body)

  await pick(choose(), file('b.jpg'))
  const elsewhere = button('Take a photo')
  elsewhere.focus()
  await prepared(1)
  expect(document.activeElement).toBe(elsewhere)
})

test('[web-item-photo-answer/R2-S11] P1 to P5 (preparation failed) with focus on "Cancel" goes to that tile\'s "Remove photo"', async () => {
  await oneUploading()
  button('Cancel: photo 1').focus()

  await act(async () => calls[0].reject(new UnsupportedImageError()))

  expect(FakeXhr.instances).toHaveLength(0)
  expect(document.activeElement).toBe(button('Remove photo 1 of 1'))
})

test('[web-item-photo-answer/R2-S11] P1 to P5 with focus on <body> goes to that tile\'s "Remove photo", and elsewhere moves nothing', async () => {
  await oneUploading()
  toBody()
  await act(async () => calls[0].reject(new UnsupportedImageError()))
  expect(document.activeElement).toBe(button('Remove photo 1 of 1'))

  await pick(choose(), file('b.jpg'))
  const elsewhere = button('Take a photo')
  elsewhere.focus()
  await act(async () => calls[1].reject(new UnsupportedImageError()))
  expect(document.activeElement).toBe(elsewhere)
})

for (const name of Object.keys(ends) as (keyof typeof ends)[]) {
  test(`[web-item-photo-answer/R2-S11] ${name} with focus on "Cancel" goes to "${goesTo[name]}"`, async () => {
    await oneUploading()
    await prepared(0)
    button('Cancel: photo 1').focus()

    await act(ends[name])

    expect(document.activeElement).toBe(button(goesTo[name]))
  })

  test(`[web-item-photo-answer/R2-S11] ${name} with focus on <body> goes to "${goesTo[name]}"`, async () => {
    await oneUploading()
    await prepared(0)
    toBody()

    await act(ends[name])

    expect(document.activeElement).toBe(button(goesTo[name]))
  })

  test(`[web-item-photo-answer/R2-S11] ${name} with focus elsewhere moves nothing`, async () => {
    await oneUploading()
    await prepared(0)
    const elsewhere = button('Take a photo')
    elsewhere.focus()

    await act(ends[name])

    expect(document.activeElement).toBe(elsewhere)
  })
}

const twoUploading = async () => {
  renderView({ max: 3 })
  await pick(choose(), file('a.jpg'), file('b.jpg'))
  await prepared(0)
  await prepared(1)
}
const order = {
  'photo 1 settles first': [0, 1],
  'photo 2 settles first': [1, 0],
}
const settleIn = async (turn: number[]) =>
  act(async () => {
    for (const index of turn) FakeXhr.instances[index].created(index ? B : A)
  })

for (const [when, turn] of Object.entries(order)) {
  test(`[web-item-photo-answer/R2-S11] With focus on <body> and two tiles ending in one turn (${when}), the first in shown order takes focus`, async () => {
    await twoUploading()
    toBody()

    await settleIn(turn)

    expect(document.activeElement).toBe(button('Remove photo 1 of 2'))
  })

  test(`[web-item-photo-answer/R2-S11] With focus on the second tile's "Cancel", only that tile takes focus when both end in one turn (${when})`, async () => {
    await twoUploading()
    button('Cancel: photo 2').focus()

    await settleIn(turn)

    expect(document.activeElement).toBe(button('Remove photo 2 of 2'))
  })
}

test('[web-item-photo-answer/R2-S11] With focus on the second tile\'s "Cancel", the first tile ending alone moves nothing', async () => {
  await twoUploading()
  const cancel = button('Cancel: photo 2')
  cancel.focus()

  await settleIn([0])

  expect(document.activeElement).toBe(cancel)
})

test('[web-item-photo-answer/R2-S11] A P1 to P2 move in the same turn as an end does not count for the first tile that ended', async () => {
  renderView({ max: 3 })
  await pick(choose(), file('a.jpg'), file('b.jpg'))
  await prepared(0)
  await prepared(1)
  await pick(choose(), file('c.jpg'))
  toBody()

  // photo 3 (P1 to P2, the last in shown order) and photo 2 (P2 to P3) in one turn; photo 1 is
  // still uploading
  await act(async () => {
    calls[2].resolve()
    FakeXhr.instances[1].created(B)
  })
  await settle()

  expect(document.activeElement).toBe(button('Remove photo 2 of 3'))
})

test('[web-item-photo-answer/R2-S13] A thumbnail is a placeholder until its image loads; a fresh photo uses an object URL and a stored one the file', async () => {
  renderView({ max: 3, answer: { mediaIds: [A] } })
  await pick(choose(), file('a.jpg'))
  await prepared(0)
  const [stored, fresh] = tiles()

  const storedImage = stored.querySelector('img')!
  expect(storedImage.getAttribute('src')).toBe(`/api/media/${A}`)
  expect(storedImage.getAttribute('loading')).toBe('lazy')
  expect(storedImage.getAttribute('decoding')).toBe('async')
  expect(storedImage.getAttribute('alt')).toBe('')
  // the placeholder icon stays behind the transparent image until it has loaded
  const placeholder = (tile: HTMLElement) =>
    tile.querySelector('[class*="frame"] svg')
  expect(placeholder(stored)).not.toBeNull()
  fireEvent.load(storedImage)
  expect(placeholder(stored)).toBeNull()

  const freshImage = fresh.querySelector('img')!
  expect(freshImage.getAttribute('src')).toBe(
    'blob:fake/' + 'prepared a.jpg'.length,
  )
  expect(freshImage.getAttribute('loading')).toBeNull()
  expect(freshImage.getAttribute('alt')).toBe('')
  // a blob URL is made for the fresh photo only, once
  expect(createObjectURL).toHaveBeenCalledTimes(1)
})

test('[web-item-photo-answer/R2-S14] A View with no usable limit offers no pickers, no counter and no tile', async () => {
  for (const max of [undefined, 0, 6, 2.5, '3', null, Number.NaN]) {
    const { onAnswer, view } = renderView(
      max === undefined ? { max: undefined } : { max },
    )
    expect(screen.getByText(/Photograph/)).toBeTruthy()
    expect(button('Take a photo').disabled).toBe(true)
    expect(button('Choose from device').disabled).toBe(true)
    expect(screen.queryByText(/^Photos: /)).toBeNull()
    expect(tiles()).toHaveLength(0)
    expect(onAnswer).not.toHaveBeenCalled()
    view.unmount()
  }
})

test('[web-item-photo-answer/R2-S14] Two Views are independent', async () => {
  renderView({ max: 3 })
  renderView({ max: 3 })
  const [first, second] = screen.getAllByText(/^Photos: /)
  await act(async () => {
    fireEvent.change(inputs()[1], { target: { files: [file('a.jpg')] } })
  })
  expect(first.textContent).toBe('Photos: 1 of 3')
  expect(second.textContent).toBe('Photos: 0 of 3')
})
