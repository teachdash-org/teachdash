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
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The preview of a photo answer item (web-item-photo-answer R1-S7; web-content-items R2-S33 for the
// pick is in Editor.test.tsx): the View without
// `onAnswer` in "How students see it" and on the lesson preview page, over the application's
// registry. The colour and size values are Playwright assertions (`itemPhotoAnswer.spec.ts`).

const fetchMock = vi.fn()
const createObjectURL = vi.fn()

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  URL.createObjectURL = createObjectURL
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  createObjectURL.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const P = 'teacher/courses/c1/lessons/l1/parts'
const item = (payload: unknown) => ({
  id: 'v1',
  type: 'photo-answer',
  title: 'Your notebook',
  payload,
  position: 1,
  version: 1,
  createdAt: '',
  updatedAt: '',
})

function backend(payload: unknown) {
  const all: Record<string, () => Response> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Tess Teacher',
        email: 't@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'teacher/courses/c1': () =>
      Response.json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: 'en',
      }),
    'teacher/courses/c1/lessons': () =>
      Response.json([{ id: 'l1', title: 'Present Simple', position: 1 }]),
    [P]: () =>
      Response.json([
        {
          id: 'p1',
          title: 'Warm-up',
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ]),
    [`${P}/p1/items`]: () => Response.json([item(payload)]),
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler
        ? handler()
        : new Response(
            JSON.stringify({ status: 401, code: 'UNAUTHENTICATED' }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
    )
  })
}

function open(path: string) {
  render(
    <ItemTypesContext value={ITEM_TYPES}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
    { onCaughtError },
  )
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const previewBox = () =>
  pane().querySelector('[data-surface="sunken"]') as HTMLElement
// The preview touches no file input, no object URL and no request but the page's own reads.
const touchesNothing = (root: HTMLElement) => {
  expect(root.querySelector('input[type="file"]')).toBeNull()
  expect(createObjectURL).not.toHaveBeenCalled()
  expect(
    (fetchMock.mock.calls as [string, RequestInit | undefined][]).filter(
      ([url, init]) =>
        (init?.method ?? 'GET') !== 'GET' || String(url).includes('/media'),
    ),
  ).toEqual([])
}

const FULL = { prompt: 'Photograph your notebook.', maxPhotos: 3 }

test('[web-item-photo-answer/R1-S7] "How students see it" shows the task and one disabled "Take or choose a photo" and nothing else', async () => {
  backend(FULL)
  open('/teacher/courses/c1/lessons/l1?item=v1')
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Task' },
  )
  const box = previewBox()
  await waitFor(() =>
    expect(within(box).getByText('Photograph your notebook.')).toBeTruthy(),
  )
  const pick = within(box).getByRole('button', {
    name: 'Take or choose a photo',
  }) as HTMLButtonElement
  expect(pick.disabled).toBe(true)
  // no counter, no tile, no second button
  expect(within(box).getAllByRole('button')).toHaveLength(1)
  expect(within(box).queryByText(/Photos:/)).toBeNull()
  expect(box.querySelector('img')).toBeNull()
  // a press on the disabled button does nothing
  fireEvent.click(pick)
  touchesNothing(box)

  // the preview follows the typed task after the preview delay
  fireEvent.change(screen.getByRole('textbox', { name: 'Task' }), {
    target: { value: 'Photograph the board.' },
  })
  await waitFor(() =>
    expect(within(box).getByText('Photograph the board.')).toBeTruthy(),
  )
  touchesNothing(box)

  // a blank task shows the muted line alone
  fireEvent.change(screen.getByRole('textbox', { name: 'Task' }), {
    target: { value: '  ' },
  })
  await waitFor(() =>
    expect(
      within(previewBox()).getByText(
        'The text appears here as students will see it.',
      ),
    ).toBeTruthy(),
  )
  expect(within(previewBox()).queryByRole('button')).toBeNull()
  touchesNothing(previewBox())
})

test('[web-item-photo-answer/R1-S7] In Russian the button reads «Сделать или выбрать фото» and a blank task shows the muted line alone', async () => {
  await setUiLanguage('ru')
  backend({ prompt: 'Сфотографируйте тетрадь.', maxPhotos: 2 })
  open('/teacher/courses/c1/lessons/l1?item=v1')
  const box = await waitFor(() => {
    const found = document.querySelector('[data-surface="sunken"]')
    expect(found).not.toBeNull()
    return found as HTMLElement
  })
  await waitFor(() =>
    expect(within(box).getByText('Сфотографируйте тетрадь.')).toBeTruthy(),
  )
  expect(
    (
      within(box).getByRole('button', {
        name: 'Сделать или выбрать фото',
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true)
  touchesNothing(box)
  cleanup()

  backend({ prompt: ' ', maxPhotos: 2 })
  open('/teacher/courses/c1/lessons/l1?item=v1')
  const again = await waitFor(() => {
    const found = document.querySelector('[data-surface="sunken"]')
    expect(found).not.toBeNull()
    return found as HTMLElement
  })
  await waitFor(() =>
    expect(
      within(again).getByText(
        'Здесь появится текст так, как его увидят ученики.',
      ),
    ).toBeTruthy(),
  )
  expect(within(again).queryByRole('button')).toBeNull()
})

test.each([{ wide: true }, { wide: false }])(
  '[web-item-photo-answer/R1-S7] The lesson preview page shows the same View with a disabled "Take or choose a photo", wide $wide',
  async ({ wide }) => {
    backend(FULL)
    setWide(wide)
    open('/teacher/courses/c1/lessons/l1/preview')
    const pick = (await screen.findByRole('button', {
      name: 'Take or choose a photo',
    })) as HTMLButtonElement
    expect(pick.disabled).toBe(true)
    expect(screen.getByText('Photograph your notebook.')).toBeTruthy()
    fireEvent.click(pick)
    touchesNothing(document.body)
  },
)
