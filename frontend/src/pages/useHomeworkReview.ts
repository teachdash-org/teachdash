import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { getCourse } from '../api/courses'
import { getHomeworkReview, type HomeworkReview } from '../api/homework'
import type { ReRead } from '../ui/useRowReview'

type State = {
  page: 'loading' | 'failed' | 'notFound' | 'ready'
  // "Try again" is pending.
  retrying: boolean
  homework?: HomeworkReview
  // Both unknown when the course read failed: the page then names no course, and the content
  // carries no `lang`.
  courseTitle?: string
  language?: string
  // Set once a retry has ended with the page ready or not found, and when a later read turns
  // the page not found: the page moves focus to its `h1`. `seq` changes with every move.
  focus?: { seq: number }
}

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

// The loader of the teacher's page of one homework, with the contract of `useStudentResults`:
// the homework and the course (for its name and the content language) load together, and only
// the homework can fail the page. `reread` is the quiet read after a write: the homework alone,
// never `loading`, and an older answer never overwrites a newer one. The page is remounted for
// another homework, so no state is keyed here.
export function useHomeworkReview(
  courseId: string,
  studentId: string,
  homeworkId: string,
  // Called just before a re-read changes what is shown, while the page still holds the old.
  beforeApply?: (homework: HomeworkReview) => void,
) {
  const [state, setState] = useState<State>({
    page: 'loading',
    retrying: false,
  })
  const mounted = useRef(false)
  // The newest read of the homework; an answer of an older one is dropped.
  const generation = useRef(0)
  const retrying = useRef(false)
  // The callers of `reread` waiting for the newest read to end.
  const waiting = useRef<((outcome: ReRead) => void)[]>([])
  const focusSeq = useRef(0)

  const settle = useCallback((outcome: ReRead) => {
    for (const done of waiting.current.splice(0)) done(outcome)
  }, [])

  const load = useCallback(
    async (isRetry: boolean) => {
      const gen = ++generation.current
      const [homework, course] = await Promise.allSettled([
        getHomeworkReview(courseId, studentId, homeworkId),
        getCourse(courseId),
      ])
      if (!mounted.current || gen !== generation.current) return
      const read =
        course.status === 'fulfilled'
          ? {
              courseTitle: course.value.title,
              language:
                course.value.targetLanguage ?? course.value.instructionLanguage,
            }
          : {}
      const focus = () => (isRetry ? { seq: ++focusSeq.current } : undefined)
      if (homework.status === 'fulfilled') {
        setState({
          page: 'ready',
          retrying: false,
          homework: homework.value,
          ...read,
          focus: focus(),
        })
      } else if (isNotFound(homework.reason)) {
        setState({ page: 'notFound', retrying: false, focus: focus() })
      } else {
        // A failed retry keeps focus on "Try again": no focus move.
        setState({ page: 'failed', retrying: false })
      }
    },
    [courseId, studentId, homeworkId],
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
    const done = new Promise<ReRead>((resolve) => waiting.current.push(resolve))
    getHomeworkReview(courseId, studentId, homeworkId).then(
      (homework) => {
        if (!mounted.current || gen !== generation.current) return
        beforeApply?.(homework)
        setState((now) => ({ ...now, homework }))
        settle('ok')
      },
      (failure: unknown) => {
        if (!mounted.current || gen !== generation.current) return
        if (isNotFound(failure)) {
          setState({
            page: 'notFound',
            retrying: false,
            focus: { seq: ++focusSeq.current },
          })
          settle('notFound')
        } else {
          settle('failed')
        }
      },
    )
    return done
  }, [courseId, studentId, homeworkId, beforeApply, settle])

  return { ...state, retry, reread }
}
