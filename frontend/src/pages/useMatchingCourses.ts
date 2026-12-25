import { useCallback, useEffect, useRef, useState } from 'react'
import { listCourses, type Course } from '../api/courses'

export type MatchingCoursesPhase = 'loading' | 'ready' | 'error'

// The courses that content of the current course may go to: those with its instruction and
// target language (no target matches only no target), the current one first, the others in
// the list's order. The list loads on mount. A list without the current course calls
// `onCurrentGone`. A later `reload` keeps the phase while it reads; a failed one is the
// error phase. `reload` and `retry` resolve to the matching courses, or to nothing when
// there is nothing more to do (failed, current course gone, superseded, dropped or unmounted).
// A read its caller has `dropped` meanwhile changes neither the phase nor the list, but still
// reports a gone current course.
export function useMatchingCourses(
  currentCourseId: string,
  onCurrentGone: () => void,
) {
  const [phase, setPhase] = useState<MatchingCoursesPhase>('loading')
  const [courses, setCourses] = useState<Course[]>([])
  // A `retry` is pending: the error and its button stay.
  const [retrying, setRetrying] = useState(false)
  const mounted = useRef(false)
  // The newest request wins.
  const loadSeq = useRef(0)
  const currentGone = useRef(onCurrentGone)
  useEffect(() => {
    currentGone.current = onCurrentGone
  })

  const reload = useCallback(
    async (dropped?: () => boolean): Promise<Course[] | undefined> => {
      if (!mounted.current) {
        return
      }
      const seq = ++loadSeq.current
      let list: Course[] | undefined
      try {
        list = await listCourses()
      } catch {
        list = undefined
      }
      if (!mounted.current || seq !== loadSeq.current) {
        return
      }
      setRetrying(false)
      if (!list) {
        if (!dropped?.()) setPhase('error')
        return
      }
      const current = list.find((course) => course.id === currentCourseId)
      // Before the dropped check: the page itself is gone.
      if (!current) {
        currentGone.current()
        return
      }
      if (dropped?.()) {
        return
      }
      const matching = [
        current,
        ...list.filter(
          (course) =>
            course.id !== current.id &&
            course.instructionLanguage === current.instructionLanguage &&
            course.targetLanguage === current.targetLanguage,
        ),
      ]
      setCourses(matching)
      setPhase('ready')
      return matching
    },
    [currentCourseId],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void reload()
    return () => {
      mounted.current = false
    }
  }, [reload])

  async function retry() {
    if (retrying) {
      return
    }
    setRetrying(true)
    return reload()
  }

  return { phase, courses, retrying, reload, retry }
}
