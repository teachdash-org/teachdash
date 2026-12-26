import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { listCourses, type Course } from '../api/courses'
import { listLessons, type ListedLesson } from '../api/lessons'

export type TargetList<T> = {
  status: 'loading' | 'ready' | 'failed'
  items: T[]
  // A second read is running; what is shown stays.
  retrying?: boolean
}

// The select that a second read added.
export type Appeared = 'course' | 'lesson' | undefined

const LOADING = { status: 'loading' as const, items: [] }
const FAILED = { status: 'failed' as const, items: [] }

const isNotFound = (failure: unknown) =>
  failure instanceof ApiError && failure.status === 404

const waiting = <T>(list: TargetList<T>): TargetList<T> => ({
  ...list,
  retrying: true,
})

// The courses and lessons a page draft can go into. The address's course and lesson start
// chosen, and so does an only one. The newest read of a list wins.
export function useLessonTarget(address: {
  courseId: string | null
  lessonId: string | null
}) {
  const [courses, setCourses] = useState<TargetList<Course>>(LOADING)
  const [lessons, setLessons] = useState<TargetList<ListedLesson>>(LOADING)
  const [courseId, setCourseId] = useState('')
  const [lessonId, setLessonId] = useState('')
  // The title of a chosen course whose lessons answered 404.
  const [goneCourse, setGoneCourse] = useState<string>()
  // The number of the newest read of each list.
  const reads = useRef({ courses: 0, lessons: 0 })
  // The lesson a failed read was to choose.
  const unchosen = useRef<string>(null)

  function dropCourse(gone: string) {
    setCourses((list) => ({
      ...list,
      items: list.items.filter((course) => course.id !== gone),
    }))
    setCourseId('')
    setLessonId('')
    setLessons(LOADING)
  }

  async function loadLessons(
    course: Pick<Course, 'id' | 'title'>,
    wanted: string | null,
    again = false,
  ): Promise<Appeared> {
    const seq = ++reads.current.lessons
    unchosen.current = wanted
    setLessons(again ? waiting : LOADING)
    let list: ListedLesson[]
    try {
      list = await listLessons(course.id)
    } catch (failure) {
      if (seq !== reads.current.lessons) return
      if (isNotFound(failure)) {
        dropCourse(course.id)
        setGoneCourse(course.title)
      } else {
        setLessons(FAILED)
      }
      return
    }
    if (seq !== reads.current.lessons) return
    unchosen.current = null
    setLessons({ status: 'ready', items: list })
    setLessonId(
      list.find((lesson) => lesson.id === wanted)?.id ??
        (list.length === 1 ? list[0].id : ''),
    )
    return list.length > 0 ? 'lesson' : undefined
  }

  async function loadCourses(again = false): Promise<Appeared> {
    const seq = ++reads.current.courses
    setCourses(again ? waiting : LOADING)
    let list: Course[]
    try {
      list = await listCourses()
    } catch {
      if (seq === reads.current.courses) setCourses(FAILED)
      return
    }
    if (seq !== reads.current.courses) return
    setCourses({ status: 'ready', items: list })
    const chosen =
      list.find((course) => course.id === address.courseId) ??
      (list.length === 1 ? list[0] : undefined)
    setCourseId(chosen?.id ?? '')
    if (chosen) {
      void loadLessons(
        chosen,
        chosen.id === address.courseId ? address.lessonId : null,
      )
    }
    return list.length > 0 ? 'course' : undefined
  }

  useEffect(() => {
    const newest = reads.current
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void loadCourses()
    return () => {
      // What answers after the dialog is closed is not taken.
      newest.courses++
      newest.lessons++
    }
    // Read once per opening of the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const course = courses.items.find((entry) => entry.id === courseId)

  // After a start answered 404: what is gone is taken out of the choice, and nothing is chosen
  // in its place. False when a list could not be read.
  async function reread(): Promise<boolean> {
    const seq = ++reads.current.courses
    const lessonSeq = ++reads.current.lessons
    const stale = () =>
      seq !== reads.current.courses || lessonSeq !== reads.current.lessons
    let courseList: Course[]
    try {
      courseList = await listCourses()
    } catch {
      if (!stale()) setCourses(FAILED)
      return false
    }
    if (stale()) return false
    setCourses({ status: 'ready', items: courseList })
    if (!courseList.some((entry) => entry.id === courseId)) {
      dropCourse(courseId)
      return true
    }
    let lessonList: ListedLesson[]
    try {
      lessonList = await listLessons(courseId)
    } catch (failure) {
      if (stale()) return false
      if (isNotFound(failure)) {
        dropCourse(courseId)
        return true
      }
      setLessons(FAILED)
      return false
    }
    if (stale()) return false
    setLessons({ status: 'ready', items: lessonList })
    if (!lessonList.some((lesson) => lesson.id === lessonId)) setLessonId('')
    return true
  }

  return {
    courses,
    lessons,
    course,
    lesson: course && lessons.items.find((entry) => entry.id === lessonId),
    goneCourse,
    reread,
    chooseCourse(next: string) {
      const chosen = courses.items.find((entry) => entry.id === next)
      if (!chosen) return
      setGoneCourse(undefined)
      setCourseId(next)
      setLessonId('')
      void loadLessons(chosen, null)
    },
    chooseLesson: setLessonId,
    // "Try again" of the list that failed.
    async retry(): Promise<Appeared> {
      if (courses.retrying || lessons.retrying) return
      if (courses.status === 'failed') return loadCourses(true)
      if (course) {
        return loadLessons(course, lessonId || unchosen.current, true)
      }
    },
    // "Check again" after the teacher added the first lesson elsewhere.
    async checkAgain(): Promise<Appeared> {
      if (lessons.retrying || !course) return
      return loadLessons(course, null, true)
    },
  }
}
