import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { listMyCourses, type StudentCourse } from '../api/studentCourses'
import { focusUnmoved } from '../ui/focusUnmoved'

// The courses a word can be added for: the backend refuses a course with no target language
// and one whose target is the student's native language (409 `TRANSLATION_NOT_APPLICABLE`).
function suitable(courses: StudentCourse[], nativeLanguage?: string) {
  return courses.filter(
    (course) =>
      course.targetLanguage !== null &&
      course.targetLanguage !== nativeLanguage,
  )
}

// The student's courses for "Add word": read once when the page opens, again from the
// "Try again" of a failed read, and by the add dialog after a refusal about the course.
export function useVocabularyCourses(
  nativeLanguage: string | undefined,
  addButton: RefObject<HTMLButtonElement | null>,
  searchField: RefObject<HTMLInputElement | null>,
) {
  const [courses, setCourses] = useState<StudentCourse[]>()
  const [failed, setFailed] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const retryButton = useRef<HTMLButtonElement>(null)
  const mounted = useRef(false)
  // A retry succeeded and the person did not move focus: it goes on once the button is drawn.
  const focusAdd = useRef(false)

  // The new list, or undefined when the read failed: then the old list is kept.
  const read = useCallback(async () => {
    try {
      const list = await listMyCourses()
      if (!mounted.current) {
        return undefined
      }
      setCourses(list)
      setFailed(false)
      return list
    } catch {
      return undefined
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void listMyCourses().then(
      (list) => {
        if (mounted.current) {
          setCourses(list)
        }
      },
      () => {
        if (mounted.current) {
          setFailed(true)
        }
      },
    )
    return () => {
      mounted.current = false
    }
  }, [])

  useLayoutEffect(() => {
    if (!focusAdd.current) {
      return
    }
    focusAdd.current = false
    const add = addButton.current
    if (add && !add.disabled) {
      add.focus()
    } else {
      searchField.current?.focus()
    }
  }, [courses, addButton, searchField])

  const offered = courses ? suitable(courses, nativeLanguage) : undefined

  return {
    // Undefined until a read answers.
    offered,
    failed,
    retrying,
    retryButton,
    async retry() {
      setRetrying(true)
      // Read before the answer removes the button.
      const list = await listMyCourses().catch(() => undefined)
      if (!mounted.current) {
        return
      }
      setRetrying(false)
      if (list) {
        focusAdd.current = focusUnmoved(retryButton.current)
        setCourses(list)
        setFailed(false)
      }
    },
    // Reads again and tells which courses are offered now; undefined when the read failed.
    async refresh() {
      const list = await read()
      return list && suitable(list, nativeLanguage)
    },
  }
}
