import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { useLessonPreview } from './useLessonPreview'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const course = {
  id: 'c1',
  title: 'English',
  instructionLanguage: 'ru',
  targetLanguage: 'en',
}
const lessons = [{ id: 'l1', title: 'Greetings', position: 1 }]
const part = {
  id: 'p1',
  title: 'Part',
  position: 1,
  createdAt: '',
  updatedAt: '',
}

// Every request answers its default once `held` is settled.
function backend(held: Promise<void> = Promise.resolve()) {
  fetchMock.mockImplementation(async (url: string) => {
    await held
    if (url.endsWith('/courses/c1')) return Response.json(course)
    if (url.endsWith('/lessons')) return Response.json(lessons)
    if (url.endsWith('/parts')) return Response.json([part])
    return Response.json([])
  })
}

function open(initial: string | null) {
  return renderHook(({ courseId }) => useLessonPreview(courseId, 'l1'), {
    initialProps: { courseId: initial },
  })
}

test('With a null course id no request is sent, and the lesson loads once an id arrives', async () => {
  backend()
  const { result, rerender } = open(null)
  await act(async () => {})
  expect(fetchMock).not.toHaveBeenCalled()
  expect(result.current.page).toBe('loading')

  rerender({ courseId: 'c1' })

  await waitFor(() => expect(result.current.page).toBe('ready'))
  expect(result.current.lessonTitle).toBe('Greetings')
})

test('An answer that arrives after the course id went away is dropped', async () => {
  let release: () => void = () => undefined
  backend(
    new Promise<void>((resolve) => {
      release = resolve
    }),
  )
  const { result, rerender } = open('c1')
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))

  rerender({ courseId: null })
  await act(async () => {
    release()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  // an applied answer would have asked for the part's items
  expect(fetchMock).toHaveBeenCalledTimes(3)
  expect(result.current.page).toBe('loading')
  expect(result.current.parts).toEqual([])
})
