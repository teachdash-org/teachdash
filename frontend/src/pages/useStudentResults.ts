import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { getCourse } from '../api/courses'
import {
  listStudentResults,
  listUncheckedAnswers,
  type StudentResult,
  type UncheckedAnswer,
} from '../api/studentResults'

type Page = 'loading' | 'failed' | 'notFound' | 'ready'

// How a quiet re-read ended. `failed`: the answers were not read and the old ones stay; a
// failed list alone is the section's own error, not this.
export type ReRead = 'ok' | 'failed' | 'notFound'

type State = {
  // The lesson this state belongs to; another key reads as loading again.
  key: string
  page: Page
  // "Try again" is pending.
  retrying: boolean
  results: StudentResult[]
  // The content language from the course (target, else instruction); undefined when the course
  // request failed other than 404.
  language?: string
  // The answers to check in the course; `null` when the list could not be read.
  toCheck: UncheckedAnswer[] | null
  // The list's own "Try again" is pending.
  listRetrying: boolean
  // Set once a retry has ended with the page ready or not found, and when a later read turns
  // the page not found: the page moves focus to its `h1`. `seq` changes with every move.
  focus?: { seq: number }
}

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

const EMPTY = {
  retrying: false,
  results: [] as StudentResult[],
  toCheck: null,
  listRetrying: false,
}

// The loader of the teacher's results page: the answers, the course (for the content language)
// and the list to check load together. A 404 of any is `notFound`; any other failure of the
// answers is `failed` with a retry that reads all again; a failure of the course alone is
// tolerated (the content then takes the UI language and carries no `lang`), and one of the list
// alone is the list's own error with its own retry. A 401 is handled by the API client (the
// session-ended flow), so here it only marks the request as failed.
//
// `reread` is the quiet read after a review write: answers and list only, never `loading`, and
// an older answer never overwrites a newer one. The answers and the list count their reads
// apart, since the list is also read by its retry.
export function useStudentResults(
  courseId: string,
  studentId: string,
  lessonId: string,
  // Called just before a re-read changes what is shown, while the page still holds the old:
  // with the new answers, or without them when only the list changes.
  beforeApply?: (answers?: StudentResult[]) => void,
) {
  const key = `${courseId}/${studentId}/${lessonId}`
  const [state, setState] = useState<State>({
    ...EMPTY,
    key,
    page: 'loading',
  })
  const mounted = useRef(false)
  // The newest read of the answers and of the list; an answer of an older one is dropped.
  const generation = useRef(0)
  const listGeneration = useRef(0)
  const retrying = useRef(false)
  const listRetrying = useRef(false)
  // The callers of `reread` waiting for the newest read to end.
  const waiting = useRef<((outcome: ReRead) => void)[]>([])
  const focusSeq = useRef(0)

  const settle = useCallback((outcome: ReRead) => {
    for (const done of waiting.current.splice(0)) done(outcome)
  }, [])

  // A read after the page was shown found nothing: no later answer may bring the page back.
  const gone = useCallback(() => {
    generation.current += 1
    listGeneration.current += 1
    listRetrying.current = false
    setState({
      ...EMPTY,
      key,
      page: 'notFound',
      focus: { seq: ++focusSeq.current },
    })
    settle('notFound')
  }, [key, settle])

  const load = useCallback(
    async (isRetry: boolean) => {
      const gen = ++generation.current
      listGeneration.current += 1
      const [answers, course, list] = await Promise.allSettled([
        listStudentResults(courseId, studentId, lessonId),
        getCourse(courseId),
        listUncheckedAnswers(courseId, studentId),
      ])
      if (!mounted.current || gen !== generation.current) return
      const missing = [answers, course, list].some(
        (result) => result.status === 'rejected' && isNotFound(result.reason),
      )
      const language =
        course.status === 'fulfilled'
          ? (course.value.targetLanguage ?? course.value.instructionLanguage)
          : undefined
      if (missing) {
        setState({
          ...EMPTY,
          key,
          page: 'notFound',
          focus: isRetry ? { seq: ++focusSeq.current } : undefined,
        })
      } else if (answers.status === 'rejected') {
        // A failed retry keeps focus on "Try again": no focus move.
        setState({ ...EMPTY, key, page: 'failed', language })
      } else {
        setState({
          ...EMPTY,
          key,
          page: 'ready',
          results: answers.value,
          language,
          toCheck: list.status === 'fulfilled' ? list.value : null,
          focus: isRetry ? { seq: ++focusSeq.current } : undefined,
        })
      }
    },
    [courseId, studentId, lessonId, key],
  )

  useEffect(() => {
    mounted.current = true
    void load(false)
    return () => {
      mounted.current = false
    }
  }, [load])

  // A second press while one is pending sends nothing.
  const retry = useCallback(async () => {
    if (retrying.current) return
    retrying.current = true
    setState((current) => ({ ...current, retrying: true }))
    try {
      await load(true)
    } finally {
      retrying.current = false
    }
  }, [load])

  // Settles when the newest re-read ends, so a caller overtaken by a later one waits for it.
  const reread = useCallback(() => {
    const gen = ++generation.current
    const listGen = ++listGeneration.current
    const done = new Promise<ReRead>((resolve) => waiting.current.push(resolve))
    void Promise.allSettled([
      listStudentResults(courseId, studentId, lessonId),
      listUncheckedAnswers(courseId, studentId),
    ]).then(([answers, list]) => {
      if (!mounted.current) return
      const current = gen === generation.current
      const listCurrent = listGen === listGeneration.current
      if (
        (current &&
          answers.status === 'rejected' &&
          isNotFound(answers.reason)) ||
        (listCurrent && list.status === 'rejected' && isNotFound(list.reason))
      ) {
        gone()
        return
      }
      if (listCurrent || current) {
        beforeApply?.(
          current && answers.status === 'fulfilled' ? answers.value : undefined,
        )
      }
      if (listCurrent) {
        // It also ends a pending retry of the list, whose answer is now too old.
        listRetrying.current = false
        const toCheck = list.status === 'fulfilled' ? list.value : null
        setState((now) => ({ ...now, toCheck, listRetrying: false }))
      }
      if (!current) return
      if (answers.status === 'fulfilled') {
        setState((now) => ({ ...now, results: answers.value }))
      }
      settle(answers.status === 'fulfilled' ? 'ok' : 'failed')
    })
    return done
  }, [courseId, studentId, lessonId, gone, settle, beforeApply])

  // "Try again" of the list alone.
  const retryList = useCallback(async () => {
    if (listRetrying.current) return
    listRetrying.current = true
    const listGen = ++listGeneration.current
    setState((current) => ({ ...current, listRetrying: true }))
    const [list] = await Promise.allSettled([
      listUncheckedAnswers(courseId, studentId),
    ])
    if (!mounted.current || listGen !== listGeneration.current) return
    listRetrying.current = false
    if (list.status === 'rejected' && isNotFound(list.reason)) {
      gone()
      return
    }
    const toCheck = list.status === 'fulfilled' ? list.value : null
    setState((current) => ({ ...current, toCheck, listRetrying: false }))
  }, [courseId, studentId, gone])

  const current = state.key === key ? state : undefined
  return {
    page: current?.page ?? 'loading',
    retrying: current?.retrying ?? false,
    results: current?.results ?? [],
    contentLanguage: current?.language,
    toCheck: current?.toCheck ?? null,
    listRetrying: current?.listRetrying ?? false,
    focus: current?.focus,
    retry,
    reread,
    retryList,
  }
}
