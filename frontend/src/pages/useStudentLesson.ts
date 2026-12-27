import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { ApiError } from '../api/client'
import { listMyCourses, type StudentCourse } from '../api/studentCourses'
import {
  getLesson,
  listAnswers,
  type StoredAnswer,
  type StudentLessonView,
} from '../api/studentLessons'
import type { StoredChange } from '../ui/AnswerFrame'
import { focusUnmoved } from '../ui/focusUnmoved'
import { createAnswerStore, type ItemRecord } from './answerStore'

type Loaded =
  | { status: 'loading' }
  | {
      status: 'ready'
      lesson: StudentLessonView
      // The stored answers by item id; empty when their read failed, and then the frames are
      // held (`answersFailed`, R4-S14).
      answers: ReadonlyMap<string, StoredAnswer>
      answersFailed: boolean
      // A new read remounts the frames, so the inputs show the stored answers again.
      generation: number
      // What the frames reported since this read (a send, a 409 lock, an item restart): the
      // lesson button reads it, the map above stays as read (design.md decision 6).
      reported: ReadonlyMap<string, StoredChange>
      // Under `onGone` only: a later read failed, so this one stays.
      reloadFailed?: boolean
    }
  | { status: 'notFound' }
  | { status: 'failed' }

export type ReadyStudentLesson = Extract<Loaded, { status: 'ready' }>

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

// The load of a student's lesson with its answers, and the course lookup beside it. With a
// null id nothing is loaded. A new `identity` drops the loaded lesson and reads it again, also
// under the same ids.
// What still runs for the lesson of an earlier `identity` changes nothing.
// With `onGone` a loaded lesson is never taken away (web-live-lesson R6): a 404 of it calls
// `onGone`, `probe` answers "failed" for it, and a failed reload keeps the lesson and
// resolves `false`.
export function useStudentLesson(
  courseId: string | null,
  lessonId: string | null,
  {
    titleRef,
    retryRef,
    identity,
    onGone,
  }: {
    // The h1 and the "Try again" button: where focus goes after a read.
    titleRef: RefObject<HTMLHeadingElement | null>
    retryRef: RefObject<HTMLButtonElement | null>
    identity?: string
    // Must be stable.
    onGone?: () => void
  },
) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })
  const [course, setCourse] = useState<StudentCourse>()
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  // `pressed` marks the load of a "Try again", which leaves a focus the student has moved.
  const [settled, setSettled] = useState<{
    to: 'title' | 'retry'
    pressed: boolean
  }>()
  const mounted = useRef(false)
  const loadSeq = useRef(0)
  // The newest load is still pending.
  const loading = useRef(false)
  const latest = useRef(loaded)
  useLayoutEffect(() => {
    latest.current = loaded
  })
  const identityNow = useRef(identity)
  useLayoutEffect(() => {
    identityNow.current = identity
  })
  // Another lesson or identity takes a new store. `loaded.answers` is taken from it only when a
  // read is applied, so the new store takes nothing off the page.
  const storeFor = JSON.stringify([identity, courseId, lessonId])
  // The records are read from the store at render: a write only has to render.
  const [, setWrites] = useState(0)
  const newStore = () =>
    createAnswerStore(() => setWrites((count) => count + 1))
  const [book, setBook] = useState(() => ({ storeFor, store: newStore() }))
  if (book.storeFor !== storeFor) {
    setBook({ storeFor, store: newStore() })
  }
  const { store } = book
  const storeNow = useRef(store)
  useLayoutEffect(() => {
    storeNow.current = store
  })
  const [loadedFor, setLoadedFor] = useState(identity)
  if (loadedFor !== identity) {
    setLoadedFor(identity)
    setLoaded({ status: 'loading' })
  }

  // The lesson and the answers are read together: nothing shows before both have answered, so
  // no empty input is filled afterwards (R3-S8). A 404 of either is "not available" (R3-S9).
  // A failed answers read with a good lesson still shows the lesson; the frames that hold it
  // belong to the answer frame (tasks 4.1, 4.2).
  const load = useCallback(
    async (isRetry: boolean, pressed = false) => {
      if (identityNow.current !== identity) return false
      if (courseId === null || lessonId === null) {
        // The ids are gone: a read still pending must not be applied.
        loadSeq.current += 1
        loading.current = false
        return
      }
      const seq = ++loadSeq.current
      const start = store.next()
      loading.current = true
      if (isRetry) setRetrying(true)
      const current = () => mounted.current && seq === loadSeq.current
      const [lesson, answers] = await Promise.allSettled([
        getLesson(courseId, lessonId),
        listAnswers(courseId, lessonId),
      ])
      if (!current()) return
      loading.current = false
      const gone =
        (lesson.status === 'rejected' && isNotFound(lesson.reason)) ||
        (answers.status === 'rejected' && isNotFound(answers.reason))
      const kept =
        latest.current.status === 'ready' ? latest.current : undefined
      // A held page has nothing typed: its answers may fail again without failing the reload.
      const failedRead =
        lesson.status === 'rejected' ||
        (answers.status === 'rejected' && !kept?.answersFailed)
      if (onGone && kept && (gone || failedRead)) {
        setLoaded((before) =>
          before.status === 'ready'
            ? { ...before, reloadFailed: !gone }
            : before,
        )
        setRetrying(false)
        // The pressed control of a frame or a dialog is still there: focus stays on it.
        setSettled(pressed && !gone ? { to: 'retry', pressed } : undefined)
        if (gone) onGone()
        return false
      }
      if (gone) {
        setLoaded({ status: 'notFound' })
      } else if (lesson.status === 'rejected') {
        setLoaded({ status: 'failed' })
      } else {
        const list = answers.status === 'fulfilled' ? answers.value : []
        // A failed answers read leaves the records, and the held fields get none of them. The
        // store is written here, not in the updater, which React may run twice.
        const read = new Map<string, StoredAnswer>()
        if (answers.status === 'fulfilled') {
          store.applyRead(list, start)
          for (const [itemId, answer] of store.answers()) {
            read.set(itemId, answer)
          }
        }
        setLoaded((before) => ({
          status: 'ready',
          lesson: lesson.value,
          answersFailed: answers.status === 'rejected',
          generation: before.status === 'ready' ? before.generation + 1 : 0,
          reported: new Map(),
          answers: read,
        }))
      }
      setRetrying(false)
      const failedAgain =
        !gone && (lesson.status === 'rejected' || answers.status === 'rejected')
      setSettled(
        isRetry ? { to: failedAgain ? 'retry' : 'title', pressed } : undefined,
      )
    },
    [courseId, lessonId, identity, onGone, store],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load(false)
    return () => {
      mounted.current = false
    }
  }, [load, identity])

  // The courses lookup gives the content language and the course title; it never holds the
  // page and its failure shows nothing (R3-S6).
  useEffect(() => {
    if (courseId === null) return
    const controller = new AbortController()
    listMyCourses(controller.signal)
      .then((courses) => setCourse(courses.find((c) => c.id === courseId)))
      .catch(() => undefined)
    return () => controller.abort()
  }, [courseId])

  useLayoutEffect(() => {
    if (!settled) return
    // A removed button has no ref and left focus on <body>, so it counts as unmoved.
    if (settled.pressed && !focusUnmoved(retryRef.current)) return
    if (settled.to === 'title') titleRef.current?.focus()
    // A lesson with no parts has no button, also when its answers read failed.
    else (retryRef.current ?? titleRef.current)?.focus()
  }, [settled, titleRef, retryRef])

  // The not-available state from inside a frame (a 404 of a re-read): focus to the h1.
  const notAvailable = useCallback(() => {
    if (!mounted.current || identityNow.current !== identity) return
    if (onGone) {
      onGone()
      return
    }
    loadSeq.current += 1
    loading.current = false
    setLoaded({ status: 'notFound' })
    titleRef.current?.focus()
  }, [titleRef, identity, onGone])

  // After a 404 on send: the lesson is read again; only a 404 of it is a closed lesson.
  const probe = useCallback(async () => {
    if (courseId === null || lessonId === null) return 'failed' as const
    try {
      await getLesson(courseId, lessonId)
    } catch (failure) {
      if (isNotFound(failure)) {
        notAvailable()
        // With `onGone` the lesson stays, so the caller is not replaced.
        return onGone ? ('failed' as const) : ('gone' as const)
      }
      return 'failed' as const
    }
    return 'there' as const
  }, [courseId, lessonId, notAvailable, onGone])

  // Only a 404 of the lesson is a closed lesson; any other failure counts as "there".
  const recheck = useCallback(async () => {
    return (await probe()) === 'gone' ? ('gone' as const) : ('there' as const)
  }, [probe])

  const reload = useCallback(() => {
    setSettled(undefined)
    return load(true)
  }, [load])

  // Both "Try again" buttons of the page.
  function retry() {
    setSettled(undefined)
    void load(true, true)
  }

  // A frame's stored answer changed: the page keeps no read of its own.
  const report = useCallback((itemId: string, change: StoredChange) => {
    setLoaded((before) =>
      before.status === 'ready'
        ? {
            ...before,
            reported: new Map(before.reported).set(itemId, change),
          }
        : before,
    )
  }, [])

  // The answers of the loaded lesson read again in place (web-live-lesson R6): the frames are
  // not remounted, so what is typed stays. A read that a load has overtaken, or that `stale`
  // refuses, is not applied; a 404 reports the end; any other failure changes nothing.
  // "loading" says that no read was sent, as the lesson is not there yet.
  const refreshAnswers = useCallback(
    async ({
      signal,
      stale,
      apply,
    }: {
      signal: AbortSignal
      stale: () => boolean
      // Called just before the page takes the read, with the records before and after it.
      apply: (
        before: ReadonlyMap<string, ItemRecord>,
        after: ReadonlyMap<string, ItemRecord>,
        refused: boolean,
      ) => void
    }) => {
      if (courseId === null || lessonId === null) return
      if (loading.current || latest.current.status === 'loading') {
        return 'loading' as const
      }
      if (latest.current.status !== 'ready') return
      const seq = loadSeq.current
      const start = store.next()
      const overtaken = () =>
        !mounted.current || seq !== loadSeq.current || stale()
      let list: StoredAnswer[]
      try {
        list = await listAnswers(courseId, lessonId, signal)
      } catch (failure) {
        if (!overtaken() && isNotFound(failure)) notAvailable()
        return
      }
      const kept = latest.current
      if (overtaken() || kept.status !== 'ready') return
      const before = store.records()
      const { refused } = store.applyRead(list, start)
      const answers = store.answers()
      apply(before, store.records(), refused)
      setLoaded((before) =>
        before.status === 'ready'
          ? {
              ...before,
              answers,
              answersFailed: false,
              // The held fields are empty: only a remount shows the stored answers in them.
              generation: before.generation + (before.answersFailed ? 1 : 0),
              reported: new Map(),
            }
          : before,
      )
    },
    [courseId, lessonId, notAvailable, store],
  )

  // The number of a frame's own read, taken before it is sent.
  const startRead = useCallback(() => store.next(), [store])

  // What a frame read for its own item, so that a later read without it is a change.
  const recordAnswer = useCallback(
    (itemId: string, entry: StoredAnswer | undefined, start: number) => {
      if (storeNow.current !== store) return true
      if (!store.applyOwn(itemId, entry, start)) return false
      setLoaded((before) => {
        if (before.status !== 'ready') return before
        const answers = new Map(before.answers)
        if (entry) answers.set(itemId, entry)
        else answers.delete(itemId)
        return { ...before, answers }
      })
      return true
    },
    [store],
  )

  // A frame's own read of its item. `false`: the item holds something newer.
  const readOwn = useCallback(
    async (itemId: string, request: () => Promise<StoredAnswer[]>) => {
      const start = startRead()
      const list = await request()
      const entry = list.find((answer) => answer.itemId === itemId)
      return recordAnswer(itemId, entry, start)
    },
    [startRead, recordAnswer],
  )

  return {
    loaded,
    course,
    refreshAnswers,
    store,
    startRead,
    recordAnswer,
    readOwn,
    retrying,
    retry,
    reload,
    report,
    probe,
    recheck,
    notAvailable,
  }
}
