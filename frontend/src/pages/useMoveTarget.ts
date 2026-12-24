import { useEffect, useRef, useState } from 'react'
import { listLessons, type ListedLesson } from '../api/lessons'
import { listParts, type Part } from '../api/parts'
import type { PartPlace } from '../api/items'
import { useMatchingCourses } from './useMatchingCourses'

export type TargetList<T> = {
  status: 'loading' | 'ready' | 'failed'
  items: T[]
  // A retry of the failed list is pending: the error stays.
  retrying?: boolean
}

const loading = { status: 'loading' as const, items: [] }

// The choice of the move dialog and the lists it is made from: the courses that match the
// current one, the lessons of the chosen course and the parts of the chosen lesson, the item's
// own part left out (design.md decision 4). The current course and lesson start chosen. Choosing
// a course or lesson resets the choices under it. A list that answers with one candidate has it
// chosen. The newest request of a list wins, and none lands after unmount.
export function useMoveTarget(source: PartPlace, onCourseGone: () => void) {
  const courses = useMatchingCourses(source.courseId, onCourseGone)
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
    try {
      list = await listParts(courseId, lessonId)
    } catch {
      list = undefined
    }
    if (!mounted.current || seq !== partsSeq.current) return
    if (!list) {
      setParts({ status: 'failed', items: [] })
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
    try {
      list = await listLessons(courseId)
    } catch {
      list = undefined
    }
    if (!mounted.current || seq !== lessonsSeq.current) return
    if (!list) {
      setLessons({ status: 'failed', items: [] })
      return
    }
    setLessons({ status: 'ready', items: list })
    if (preselect && list.length === 1) {
      const lessonId = list[0].id
      setChoice((current) => ({ ...current, lessonId }))
      void loadParts(courseId, lessonId)
    }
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

  function chooseCourse(courseId: string) {
    // The parts of the lesson chosen before are dropped, also when they answer later.
    partsSeq.current++
    setChoice({ courseId, lessonId: '', partId: '' })
    setParts(loading)
    void loadLessons(courseId, true)
  }

  function chooseLesson(lessonId: string) {
    setChoice((current) => ({ ...current, lessonId, partId: '' }))
    void loadParts(choice.courseId, lessonId)
  }

  function choosePart(partId: string) {
    setChoice((current) => ({ ...current, partId }))
  }

  // Reads the failed lists again. Parts are asked for only when a lesson is chosen.
  function retry() {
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
    courses,
    lessons,
    parts,
    choice,
    retrying: Boolean(courses.retrying || lessons.retrying || parts.retrying),
    chooseCourse,
    chooseLesson,
    choosePart,
    retry,
  }
}

export type MoveTarget = ReturnType<typeof useMoveTarget>
