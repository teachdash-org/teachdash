import { useEffect, useRef, useState } from 'react'
import { listLessons, type ListedLesson } from '../api/lessons'
import { listParts, type Part } from '../api/parts'
import { ApiError } from '../api/client'
import type { PartPlace } from '../api/items'
import { useMatchingCourses } from './useMatchingCourses'

export type TargetList<T> = {
  status: 'loading' | 'ready' | 'failed'
  items: T[]
  // A retry of the failed list is pending: the error stays.
  retrying?: boolean
}

const loading = { status: 'loading' as const, items: [] }

// What the choice and the lists can be found to have lost.
export type MoveTargetEvents = {
  // The current course or lesson: the page itself is gone.
  onPageGone: () => void
  // A chosen course, lesson or part; `title` is the gone course's.
  onTargetGone: (kind: 'course' | 'lesson' | 'part', title: string) => void
  // Every choice is still listed, so it is the item that is gone.
  onSourceGone: () => void
  // A list could not be read after a move answered 404: "Try again" goes on from there.
  onUnread: () => void
}

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

// The choice of the move dialog and the lists it is made from: the courses that match the
// current one, the lessons of the chosen course and the parts of the chosen lesson, the item's
// own part left out (design.md decision 4). The current course and lesson start chosen. Choosing
// a course or lesson resets the choices under it. A list that answers with one candidate has it
// chosen. The newest request of a list wins, and none lands after unmount. An answer still
// waited for that shows the current course or lesson gone is the gone page; any other 404 is a
// gone target or item, and `classify` tells which after a move answered 404.
export function useMoveTarget(source: PartPlace, events: MoveTargetEvents) {
  const courses = useMatchingCourses(source.courseId, events.onPageGone)
  // Courses whose lessons answered 404: they are not offered again.
  const [dropped, setDropped] = useState<string[]>([])
  // The move whose 404 is not told apart yet, the move whose retry runs, and the list that
  // could not be read: its error stays until the move is told apart or a new choice is made.
  const unclassified = useRef<PartPlace>(undefined)
  const [checking, setChecking] = useState<PartPlace>()
  const [unread, setUnread] = useState<'courses' | 'lists'>()
  // As last rendered: a list answer may arrive under an older closure.
  const latest = useRef({ events, courses: courses.courses })
  useEffect(() => {
    latest.current = { events, courses: courses.courses }
  })
  // '' is nothing chosen.
  const [choice, setChoice] = useState<PartPlace>({ ...source, partId: '' })
  const [lessons, setLessons] = useState<TargetList<ListedLesson>>(loading)
  const [parts, setParts] = useState<TargetList<Part>>(loading)
  const mounted = useRef(false)
  const lessonsSeq = useRef(0)
  const partsSeq = useRef(0)

  async function loadParts(
    courseId: string,
    lessonId: string,
    retry = false,
  ): Promise<void> {
    const seq = ++partsSeq.current
    setParts(
      retry ? (current) => ({ ...current, retrying: true }) : () => loading,
    )
    let list: Part[] | undefined
    let failure: unknown
    try {
      list = await listParts(courseId, lessonId)
    } catch (caught) {
      failure = caught
    }
    if (!mounted.current || seq !== partsSeq.current) return
    if (!list) {
      if (isNotFound(failure)) goneLesson(lessonId)
      else setParts({ status: 'failed', items: [] })
      return
    }
    const candidates = list.filter((part) => part.id !== source.partId)
    setParts({ status: 'ready', items: candidates })
    if (candidates.length === 1) {
      setChoice((current) => ({ ...current, partId: candidates[0].id }))
    }
  }

  // `preselect`: no lesson is chosen, so a single one in the answer is.
  async function loadLessons(
    courseId: string,
    preselect: boolean,
    retry = false,
  ): Promise<void> {
    const seq = ++lessonsSeq.current
    setLessons(
      retry ? (current) => ({ ...current, retrying: true }) : () => loading,
    )
    let list: ListedLesson[] | undefined
    let failure: unknown
    try {
      list = await listLessons(courseId)
    } catch (caught) {
      failure = caught
    }
    if (!mounted.current || seq !== lessonsSeq.current) return
    if (!list) {
      if (isNotFound(failure)) goneCourse(courseId)
      else setLessons({ status: 'failed', items: [] })
      return
    }
    if (lacksCurrentLesson(courseId, list)) {
      latest.current.events.onPageGone()
      return
    }
    setLessons({ status: 'ready', items: list })
    if (preselect && list.length === 1) {
      const lessonId = list[0].id
      setChoice((current) => ({ ...current, lessonId }))
      void loadParts(courseId, lessonId)
    }
  }

  function lacksCurrentLesson(courseId: string, list: ListedLesson[]) {
    return (
      courseId === source.courseId &&
      !list.some((lesson) => lesson.id === source.lessonId)
    )
  }

  function titleOf(courseId: string) {
    return (
      latest.current.courses.find((course) => course.id === courseId)?.title ??
      ''
    )
  }

  // The gone choice goes back to the placeholder, also with one candidate left, and the
  // choices under it reset (R17-S18).
  function goneCourse(courseId: string, title = titleOf(courseId)) {
    if (courseId === source.courseId) {
      latest.current.events.onPageGone()
      return
    }
    lessonsSeq.current++
    partsSeq.current++
    setDropped((ids) => [...ids, courseId])
    setChoice({ courseId: '', lessonId: '', partId: '' })
    setLessons(loading)
    setParts(loading)
    latest.current.events.onTargetGone('course', title)
  }

  function goneLesson(lessonId: string, list?: ListedLesson[]) {
    if (lessonId === source.lessonId) {
      latest.current.events.onPageGone()
      return
    }
    partsSeq.current++
    setLessons((current) => ({
      status: 'ready',
      items: (list ?? current.items).filter((lesson) => lesson.id !== lessonId),
    }))
    setChoice((current) => ({ ...current, lessonId: '', partId: '' }))
    setParts(loading)
    latest.current.events.onTargetGone('lesson', '')
  }

  function failedRead(list: 'courses' | 'lists') {
    setUnread(list)
    latest.current.events.onUnread()
  }

  // The move is told apart.
  function settle() {
    unclassified.current = undefined
    setUnread(undefined)
  }

  // A move answered 404 without saying what is gone: the lists are read again, the target
  // first. A failed read is that list's load error, and "Try again" starts over. An answer
  // that arrives after a new choice is dropped.
  async function classify(place: PartPlace): Promise<void> {
    unclassified.current = place
    const title = titleOf(place.courseId)
    const stale = () => !mounted.current || unclassified.current !== place
    const listed = await courses.reload(stale)
    if (stale()) return
    // Failed, or the current course is gone and the page has already said so.
    if (!listed) return failedRead('courses')
    if (!listed.some((course) => course.id === place.courseId)) {
      settle()
      return goneCourse(place.courseId, title)
    }
    let lessonList: ListedLesson[]
    try {
      lessonList = await listLessons(place.courseId)
    } catch (failure) {
      if (stale()) return
      if (isNotFound(failure)) {
        settle()
        return goneCourse(place.courseId, title)
      }
      setLessons({ status: 'failed', items: [] })
      return failedRead('lists')
    }
    if (stale()) return
    if (lacksCurrentLesson(place.courseId, lessonList)) {
      return latest.current.events.onPageGone()
    }
    setLessons({ status: 'ready', items: lessonList })
    if (!lessonList.some((lesson) => lesson.id === place.lessonId)) {
      settle()
      return goneLesson(place.lessonId, lessonList)
    }
    let partList: Part[]
    try {
      partList = await listParts(place.courseId, place.lessonId)
    } catch (failure) {
      if (stale()) return
      if (isNotFound(failure)) {
        settle()
        return goneLesson(place.lessonId, lessonList)
      }
      setParts({ status: 'failed', items: [] })
      return failedRead('lists')
    }
    if (stale()) return
    settle()
    const candidates = partList.filter((part) => part.id !== source.partId)
    setParts({ status: 'ready', items: candidates })
    if (candidates.some((part) => part.id === place.partId)) {
      return latest.current.events.onSourceGone()
    }
    setChoice((current) => ({ ...current, partId: '' }))
    latest.current.events.onTargetGone('part', '')
  }

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void loadLessons(source.courseId, false)
    void loadParts(source.courseId, source.lessonId)
    return () => {
      mounted.current = false
    }
    // The dialog opens for one item of one part: the first lists are read once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A new choice drops the move still to be told apart, with its error and its retry.
  function drop() {
    settle()
    setChecking(undefined)
  }

  function chooseCourse(courseId: string) {
    drop()
    // The parts of the lesson chosen before are dropped, also when they answer later.
    partsSeq.current++
    setChoice({ courseId, lessonId: '', partId: '' })
    setParts(loading)
    void loadLessons(courseId, true)
  }

  function chooseLesson(lessonId: string) {
    drop()
    setChoice((current) => ({ ...current, lessonId, partId: '' }))
    void loadParts(choice.courseId, lessonId)
  }

  function choosePart(partId: string) {
    drop()
    setChoice((current) => ({ ...current, partId }))
  }

  // Reads the failed lists again. Parts are asked for only when a lesson is chosen.
  function retry() {
    const pending = unclassified.current
    if (pending) {
      if (checking) return
      setChecking(pending)
      void classify(pending).finally(() => {
        // A newer retry keeps its own mark.
        if (mounted.current) {
          setChecking((now) => (now === pending ? undefined : now))
        }
      })
      return
    }
    if (courses.phase === 'error') void courses.retry()
    if (lessons.status === 'failed' && !lessons.retrying) {
      void loadLessons(choice.courseId, choice.lessonId === '', true)
    }
    if (
      parts.status === 'failed' &&
      !parts.retrying &&
      choice.lessonId !== ''
    ) {
      void loadParts(choice.courseId, choice.lessonId, true)
    }
  }

  return {
    courses: {
      ...courses,
      courses: courses.courses.filter((course) => !dropped.includes(course.id)),
    },
    lessons,
    parts,
    choice,
    unread,
    retrying: Boolean(
      checking || courses.retrying || lessons.retrying || parts.retrying,
    ),
    chooseCourse,
    chooseLesson,
    choosePart,
    retry,
    classify,
  }
}

export type MoveTarget = ReturnType<typeof useMoveTarget>
