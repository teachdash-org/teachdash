import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { listLessons, type ListedLesson } from '../api/lessons'
import { listParts, type Part } from '../api/parts'

export type PlaceList<T> = {
  status: 'loading' | 'ready' | 'failed'
  items: T[]
  // A second read is running; what is shown stays.
  retrying?: boolean
}

// What a second read added: the select that has appeared.
export type Appeared = 'lesson' | 'part' | undefined

// Which lists a read after a 404 answered with something to choose from.
type Found = {
  lessons: boolean
  parts: boolean
  lessonGone?: boolean
  courseGone?: boolean
}

type Choice = { courseId: string; lessonId: string; partId: string }
type Wanted = { lessonId?: string | null; partId?: string | null }

const LOADING = { status: 'loading' as const, items: [] }
const FAILED = { status: 'failed' as const, items: [] }

const holds = (list: PlaceList<{ id: string }>, id: string) =>
  list.status === 'ready' && list.items.some((entry) => entry.id === id)

const isNotFound = (failure: unknown) =>
  failure instanceof ApiError && failure.status === 404

// The lesson and part of a draft, and the lists of its course they are chosen from. It is held
// by the page, so the choice outlives the draft and is taken by the next draft of the same
// course; `address` counts for the first draft only. The newest read of a list wins.
export function useDraftPlace(
  address: Wanted,
  // The course of the draft turned out to be gone.
  onCourseGone: (courseId: string) => void,
  // What a read found gone in the course, as a test of a lesson and part.
  onGone?: (
    courseId: string,
    isGone: (place: { lessonId: string; partId: string }) => boolean,
  ) => void,
) {
  const [choice, setChoice] = useState<Choice>()
  const [lessons, setLessons] = useState<PlaceList<ListedLesson>>(LOADING)
  const [parts, setParts] = useState<PlaceList<Part>>(LOADING)
  // Why a choice was taken away, after a save that answered 404.
  const [gone, setGone] = useState<'target' | 'course'>()
  // As last set: a list may answer under an older closure.
  const chosen = useRef<Choice>(undefined)
  const lessonsSeq = useRef(0)
  const partsSeq = useRef(0)
  // The read after a 404 failed: "Try again" reads the same way, choosing nothing.
  const unread = useRef(false)

  // A list that answers after the page is left is stale: nothing is read after it.
  useEffect(
    () => () => {
      lessonsSeq.current++
      partsSeq.current++
    },
    [],
  )

  function keep(next: Choice) {
    chosen.current = next
    setChoice(next)
  }

  const waiting = <T>(list: PlaceList<T>): PlaceList<T> => ({
    ...list,
    retrying: true,
  })

  async function loadParts(
    courseId: string,
    lessonId: string,
    wanted?: string | null,
    again = false,
  ): Promise<Appeared> {
    const seq = ++partsSeq.current
    setParts(again ? waiting : LOADING)
    let list: Part[]
    try {
      list = await listParts(courseId, lessonId)
    } catch {
      if (seq === partsSeq.current) setParts(FAILED)
      return
    }
    if (seq !== partsSeq.current) return
    setParts({ status: 'ready', items: list })
    const partId =
      list.find((part) => part.id === wanted)?.id ?? list.at(-1)?.id ?? ''
    keep({ courseId, lessonId, partId })
    return list.length > 0 ? 'part' : undefined
  }

  function courseGone(courseId: string) {
    setLessons({ status: 'ready', items: [] })
    setGone('course')
    onCourseGone(courseId)
    onGone?.(courseId, () => true)
  }

  async function loadLessons(
    courseId: string,
    wanted: Wanted,
    again = false,
  ): Promise<Appeared> {
    const seq = ++lessonsSeq.current
    partsSeq.current++
    setLessons(again ? waiting : LOADING)
    let list: ListedLesson[]
    try {
      list = await listLessons(courseId)
    } catch (failure) {
      if (seq !== lessonsSeq.current) return
      if (isNotFound(failure)) courseGone(courseId)
      else setLessons(FAILED)
      return
    }
    if (seq !== lessonsSeq.current) return
    setLessons({ status: 'ready', items: list })
    const lessonId =
      list.find((lesson) => lesson.id === wanted.lessonId)?.id ??
      (list.length === 1 ? list[0].id : '')
    keep({ courseId, lessonId, partId: '' })
    if (!lessonId) {
      setParts(LOADING)
    } else {
      void loadParts(
        courseId,
        lessonId,
        lessonId === wanted.lessonId ? wanted.partId : undefined,
      )
    }
    return list.length > 0 ? 'lesson' : undefined
  }

  // After a save answered 404: what is gone is taken out of the choice, and nothing is chosen
  // in its place.
  async function reread(): Promise<Found | undefined> {
    const before = chosen.current
    if (!before) return
    const { courseId, lessonId, partId } = before
    const seq = ++lessonsSeq.current
    const partSeq = ++partsSeq.current
    const stale = () =>
      seq !== lessonsSeq.current || partSeq !== partsSeq.current
    unread.current = false
    setGone(undefined)
    let lessonList: ListedLesson[]
    try {
      lessonList = await listLessons(courseId)
    } catch (failure) {
      if (stale()) return
      if (isNotFound(failure)) {
        courseGone(courseId)
        return { lessons: false, parts: false, courseGone: true }
      }
      unread.current = true
      setLessons(FAILED)
      return
    }
    if (stale()) return
    setLessons({ status: 'ready', items: lessonList })
    onGone?.(
      courseId,
      (place) => !lessonList.some((lesson) => lesson.id === place.lessonId),
    )
    if (!lessonList.some((lesson) => lesson.id === lessonId)) {
      keep({ courseId, lessonId: '', partId: '' })
      setParts(LOADING)
      setGone('target')
      return {
        lessons: lessonList.length > 0,
        parts: false,
        lessonGone: true,
      }
    }
    let partList: Part[]
    try {
      partList = await listParts(courseId, lessonId)
    } catch {
      if (stale()) return
      unread.current = true
      setParts(FAILED)
      return
    }
    if (stale()) return
    setParts({ status: 'ready', items: partList })
    onGone?.(
      courseId,
      (place) =>
        place.lessonId === lessonId &&
        !partList.some((part) => part.id === place.partId),
    )
    if (!partList.some((part) => part.id === partId)) {
      keep({ courseId, lessonId, partId: '' })
    }
    setGone('target')
    return { lessons: true, parts: partList.length > 0 }
  }

  // A draft of `courseId` opens.
  function open(courseId: string) {
    const before = chosen.current
    const wanted: Wanted = !before
      ? address
      : before.courseId === courseId
        ? before
        : {}
    keep({
      courseId,
      lessonId: wanted.lessonId ?? '',
      partId: wanted.partId ?? '',
    })
    unread.current = false
    setGone(undefined)
    setParts(LOADING)
    void loadLessons(courseId, wanted)
  }

  // Drops the held choice and the lists that are still read, so that the next `open()` takes
  // the address.
  function forget() {
    lessonsSeq.current++
    partsSeq.current++
    chosen.current = undefined
    unread.current = false
    setChoice(undefined)
    setGone(undefined)
    setLessons(LOADING)
    setParts(LOADING)
  }

  const lessonId =
    choice && holds(lessons, choice.lessonId) ? choice.lessonId : ''
  const partId =
    lessonId && choice && holds(parts, choice.partId) ? choice.partId : ''

  return {
    courseId: choice?.courseId ?? '',
    lessons,
    parts,
    lessonId,
    partId,
    gone,
    open,
    forget,
    reread,
    chooseLesson(next: string) {
      if (!choice) return
      setGone(undefined)
      keep({ courseId: choice.courseId, lessonId: next, partId: '' })
      void loadParts(choice.courseId, next)
    },
    choosePart(next: string) {
      if (!choice) return
      setGone(undefined)
      keep({ ...choice, partId: next })
    },
    // "Try again" of the list that failed.
    async retry(): Promise<Appeared> {
      if (!choice || lessons.retrying || parts.retrying) return
      if (unread.current) {
        // Without the lesson list no select was shown; without the parts, the lesson one was.
        const hidden = lessons.status === 'failed'
        setLessons(waiting)
        setParts(waiting)
        const found = await reread()
        if (hidden) return found?.lessons ? 'lesson' : undefined
        if (found?.lessonGone) return found.lessons ? 'lesson' : undefined
        return found?.parts ? 'part' : undefined
      }
      if (lessons.status === 'failed') {
        return loadLessons(choice.courseId, choice, true)
      }
      return loadParts(choice.courseId, lessonId, choice.partId, true)
    },
    // "Check again" after the teacher added the first lesson or part elsewhere.
    async checkAgain(): Promise<Appeared> {
      if (!choice || lessons.retrying || parts.retrying) return
      if (lessons.items.length === 0) {
        return loadLessons(choice.courseId, {}, true)
      }
      return loadParts(choice.courseId, lessonId, undefined, true)
    },
  }
}

export type DraftPlace = ReturnType<typeof useDraftPlace>
