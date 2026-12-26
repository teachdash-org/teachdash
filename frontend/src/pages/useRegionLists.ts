import { useCallback, useEffect, useRef, useState } from 'react'
import { listCourses, type Course } from '../api/courses'
import { listExtractors } from '../api/imports'

export type RegionLists = { types: string[]; courses: Course[] }

// The offered types and the teacher's courses, read once, when the mode is first opened.
export function useRegionLists(open: boolean) {
  const [lists, setLists] = useState<RegionLists>()
  const [failed, setFailed] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const started = useRef(false)
  const left = useRef(new AbortController())

  useEffect(() => {
    const controller = new AbortController()
    left.current = controller
    return () => {
      controller.abort()
      started.current = false
    }
  }, [])

  // True once both are read; false after a failure or when the page was left.
  const read = useCallback(async () => {
    const { signal } = left.current
    try {
      const [types, courses] = await Promise.all([
        listExtractors(signal),
        listCourses(signal),
      ])
      if (signal.aborted) return false
      setLists({ types, courses })
      setFailed(false)
      return true
    } catch {
      if (!signal.aborted) setFailed(true)
      return false
    }
  }, [])

  useEffect(() => {
    if (!open || started.current) return
    started.current = true
    void read()
  }, [open, read])

  // The button ignores a press while busy, so one retry runs at a time.
  async function retry() {
    setRetrying(true)
    const loaded = await read()
    setRetrying(false)
    return loaded
  }

  // Read again after a request refused what they list; an aborted request changes nothing.
  const readTypes = useCallback(async (signal: AbortSignal) => {
    const types = await listExtractors(signal)
    if (signal.aborted) return
    setLists((current) => current && { ...current, types })
  }, [])

  const readCourses = useCallback(async (signal: AbortSignal) => {
    const courses = await listCourses(signal)
    if (!signal.aborted) {
      setLists((current) => current && { ...current, courses })
    }
    return courses
  }, [])

  // A course that a later request found gone.
  const dropCourse = useCallback((courseId: string) => {
    setLists(
      (current) =>
        current && {
          ...current,
          courses: current.courses.filter((course) => course.id !== courseId),
        },
    )
  }, [])

  return {
    lists,
    failed,
    retrying,
    retry,
    readTypes,
    readCourses,
    dropCourse,
  }
}
