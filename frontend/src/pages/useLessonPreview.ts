import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { getCourse } from '../api/courses'
import { listItems, type Item } from '../api/items'
import { listLessons } from '../api/lessons'
import { listParts, type Part } from '../api/parts'

// One part's items: loading (its `h2` and "Loading…"), failed (its own alert and "Try again",
// `retrying` while that retry is pending) or ready.
export type PreviewItems =
  | { status: 'loading' }
  | { status: 'failed'; retrying: boolean }
  | { status: 'ready'; items: Item[] }

export type PreviewPart = { part: Part; items: PreviewItems }

// Where the page moves focus once the render that follows has committed: a successful page
// "Try again" (or one answered 404) moves it to the `h1`, a successful part "Try again" to that
// part's `h2` (D15). `seq` changes with every move, so the same target can be asked again.
export type PreviewFocus =
  | { target: 'page'; seq: number }
  | { target: 'part'; partId: string; seq: number }

type Page = 'loading' | 'failed' | 'notFound' | 'ready'

type State = {
  // The lesson this state belongs to; another key reads as loading again.
  key: string
  page: Page
  // The page-level "Try again" is pending.
  retrying: boolean
  lessonTitle?: string
  // The course answered: its title and the content language (target, else instruction).
  // `undefined` when the course request failed other than 404 (D16).
  course?: { title: string; language: string; target: string | null }
  parts: PreviewPart[]
  focus?: PreviewFocus
}

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

// The loader of the teacher's lesson preview: the course (for the content language), the
// lesson list (the lesson title; a lesson missing from it is not found), the parts and one
// items request per part. The first three load together; a 404 of any is `notFound`, any
// other failure of the lessons or the parts is `failed` and a failure of the course alone is
// tolerated (`course` stays undefined). Each part has its own loading, failure and retry: a
// part's answer never touches another part's state, and an older answer never replaces a newer
// one. An items 404 reads the parts list again (as the lesson page does, R1-S38): the part is
// dropped, or the lesson is `notFound` when the list answers 404 (D17). A 401 is handled by the
// API client (the session-ended flow), so here it only marks the request as failed.
// With a null course id nothing is loaded and the page stays 'loading' until an id arrives.
export function useLessonPreview(
  courseIdOrNull: string | null,
  lessonId: string,
) {
  const idle = courseIdOrNull === null
  const courseId = courseIdOrNull ?? ''
  const key = idle ? '' : `${courseId}/${lessonId}`
  const [state, setState] = useState<State>({
    key,
    page: 'loading',
    retrying: false,
    parts: [],
  })
  const mounted = useRef(false)
  // The current load of the whole page; an answer of an older one is dropped.
  const generation = useRef(0)
  // Per part: the newest items request, and the part retries still pending.
  const partSeq = useRef(new Map<string, number>())
  const partRetrying = useRef(new Set<string>())
  const pageRetrying = useRef(false)
  const focusSeq = useRef(0)

  function patch(change: (current: State) => State, gen: number) {
    if (!mounted.current || gen !== generation.current) return
    setState((current) => (current.key === key ? change(current) : current))
  }

  function setPart(partId: string, items: PreviewItems, gen: number) {
    patch(
      (current) => ({
        ...current,
        parts: current.parts.map((entry) =>
          entry.part.id === partId ? { ...entry, items } : entry,
        ),
      }),
      gen,
    )
  }

  // One part's items. `retry` keeps the failed state on screen with the button pending, and
  // moves focus to the part's `h2` once the items are shown.
  async function loadItems(partId: string, gen: number, retry: boolean) {
    const seq = (partSeq.current.get(partId) ?? 0) + 1
    partSeq.current.set(partId, seq)
    const current = () =>
      mounted.current &&
      gen === generation.current &&
      partSeq.current.get(partId) === seq
    let items: Item[] | undefined
    let failure: unknown
    try {
      items = await listItems(courseId, lessonId, partId)
    } catch (caught) {
      failure = caught
    }
    if (!current()) return
    if (items) {
      const focus: PreviewFocus | undefined = retry
        ? { target: 'part', partId, seq: ++focusSeq.current }
        : undefined
      patch(
        (state) => ({
          ...state,
          parts: state.parts.map((entry) =>
            entry.part.id === partId
              ? { ...entry, items: { status: 'ready', items } }
              : entry,
          ),
          focus: focus ?? state.focus,
        }),
        gen,
      )
      return
    }
    if (isNotFound(failure)) {
      await partMayBeGone(partId, gen, retry, current)
      return
    }
    setPart(partId, { status: 'failed', retrying: false }, gen)
  }

  // An items request answered 404: the parts list is read again. The part gone leaves the
  // page and the other parts stay as they are; the lesson gone is `notFound`; a part the list
  // still holds is a failed part with its "Try again".
  async function partMayBeGone(
    partId: string,
    gen: number,
    retry: boolean,
    current: () => boolean,
  ) {
    let list: Part[] | undefined
    let failure: unknown
    try {
      list = await listParts(courseId, lessonId)
    } catch (caught) {
      failure = caught
    }
    if (!current()) return
    const focus: PreviewFocus | undefined = retry
      ? { target: 'page', seq: ++focusSeq.current }
      : undefined
    if (list) {
      const kept = list.some((part) => part.id === partId)
      if (kept) {
        setPart(partId, { status: 'failed', retrying: false }, gen)
      } else {
        patch(
          (state) => ({
            ...state,
            parts: state.parts.filter((entry) => entry.part.id !== partId),
            // The pressed "Try again" is gone with its part: focus goes to the `h1`.
            focus: focus ?? state.focus,
          }),
          gen,
        )
      }
      return
    }
    if (isNotFound(failure)) {
      patch(
        (state) => ({
          ...state,
          page: 'notFound',
          parts: [],
          focus: focus ?? state.focus,
        }),
        gen,
      )
      return
    }
    setPart(partId, { status: 'failed', retrying: false }, gen)
  }

  // Reads the parts again and takes over only which of them are hidden from students; the rest
  // of the page stays as it was read (web-live-lesson R10).
  async function rereadHidden(signal: AbortSignal) {
    const gen = generation.current
    const list = await listParts(courseId, lessonId, signal)
    const hidden = new Map(list.map((part) => [part.id, part.hidden]))
    patch(
      (state) => ({
        ...state,
        parts: state.parts.map((entry) =>
          hidden.has(entry.part.id)
            ? {
                ...entry,
                part: { ...entry.part, hidden: hidden.get(entry.part.id) },
              }
            : entry,
        ),
      }),
      gen,
    )
    return list
  }

  // The course, the lessons and the parts load together. Returns the page state it reached.
  async function load(moveFocus: boolean) {
    if (idle) return
    const gen = ++generation.current
    partSeq.current.clear()
    partRetrying.current.clear()
    const [courseResult, lessonsResult, partsResult] = await Promise.allSettled(
      [
        getCourse(courseId),
        listLessons(courseId),
        listParts(courseId, lessonId),
      ],
    )
    if (!mounted.current || gen !== generation.current) return
    const missing = [courseResult, lessonsResult, partsResult].some(
      (result) => result.status === 'rejected' && isNotFound(result.reason),
    )
    const lesson =
      lessonsResult.status === 'fulfilled'
        ? lessonsResult.value.find((entry) => entry.id === lessonId)
        : undefined
    const focus: PreviewFocus | undefined = moveFocus
      ? { target: 'page', seq: ++focusSeq.current }
      : undefined
    if (
      missing ||
      (lessonsResult.status === 'fulfilled' && lesson === undefined)
    ) {
      setState({
        key,
        page: 'notFound',
        retrying: false,
        parts: [],
        focus,
      })
      return
    }
    // What answered is kept even when the page failed, as the lesson page does: the labels
    // then read the lesson and the course titles, not the generic names.
    const course =
      courseResult.status === 'fulfilled'
        ? {
            title: courseResult.value.title,
            language:
              courseResult.value.targetLanguage ??
              courseResult.value.instructionLanguage,
            target: courseResult.value.targetLanguage,
          }
        : undefined
    if (
      lessonsResult.status === 'rejected' ||
      partsResult.status === 'rejected' ||
      lesson === undefined
    ) {
      setState({
        key,
        page: 'failed',
        retrying: false,
        lessonTitle: lesson?.title,
        course,
        parts: [],
      })
      return
    }
    setState({
      key,
      page: 'ready',
      retrying: false,
      lessonTitle: lesson.title,
      course,
      parts: partsResult.value.map((part) => ({
        part,
        items: { status: 'loading' },
      })),
      focus,
    })
    for (const part of partsResult.value) {
      void loadItems(part.id, gen, false)
    }
  }

  useEffect(() => {
    mounted.current = true
    void load(false)
    return () => {
      mounted.current = false
      // Ids that go away or change leave no request of theirs to be applied.
      generation.current += 1
    }
    // The load reads the ids through `key`; it must run again only when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // The page-level "Try again": a second press while one is pending sends nothing.
  const retry = useCallback(async () => {
    if (pageRetrying.current) return
    pageRetrying.current = true
    setState((current) => ({ ...current, retrying: true }))
    try {
      await load(true)
    } finally {
      pageRetrying.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // One part's "Try again": pending-safe, only for a part that has failed.
  function retryPart(partId: string): Promise<void> {
    const entry = state.parts.find((candidate) => candidate.part.id === partId)
    if (
      !entry ||
      entry.items.status !== 'failed' ||
      partRetrying.current.has(partId)
    ) {
      return Promise.resolve()
    }
    partRetrying.current.add(partId)
    const gen = generation.current
    setPart(partId, { status: 'failed', retrying: true }, gen)
    return loadItems(partId, gen, true).finally(() => {
      partRetrying.current.delete(partId)
    })
  }

  const current = state.key === key ? state : undefined
  return {
    // 'loading' until the first three requests answer; 'failed' is the page load failure.
    page: current?.page ?? 'loading',
    retrying: current?.retrying ?? false,
    lessonTitle: current?.lessonTitle,
    // The course title for the parent line; undefined when the course request failed (D16).
    courseTitle: current?.course?.title,
    // The content language from the course; undefined when it failed: the content then
    // takes the UI language and carries no `lang` of its own.
    contentLanguage: current?.course?.language,
    // The course's own target language, for translation; null when it has none, undefined
    // while the course is not known.
    targetLanguage: current?.course?.target,
    parts: current?.parts ?? [],
    focus: current?.focus,
    retry,
    retryPart,
    rereadHidden,
  }
}
