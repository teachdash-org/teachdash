import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { ApiError } from '../api/client'
import type { StudentCourse } from '../api/studentCourses'
import type { VocabularyKind } from '../api/vocabulary'
import { focusUnmoved } from '../ui/focusUnmoved'

// What the courses read tells. A teacher's read also names the student; the student's own
// read leaves the native language to the session.
export type VocabularyRead = {
  nativeLanguage?: string
  student?: { name: string; active: boolean }
}

export type CoursesRead = VocabularyRead & { courses: StudentCourse[] }

// A course takes an entry with no target language (terms), or with one other than the native
// language (words): the backend refuses the rest, 409 `TRANSLATION_NOT_APPLICABLE`.
function takesEntry(course: StudentCourse, nativeLanguage?: string) {
  return (
    course.targetLanguage === null || course.targetLanguage !== nativeLanguage
  )
}

// The courses an entry can be added for: none for a deactivated student.
function suitable(read: CoursesRead, nativeLanguage?: string) {
  if (read.student?.active === false) {
    return []
  }
  return read.courses.filter((course) => takesEntry(course, nativeLanguage))
}

// What the courses read take, for the texts of the page as a whole. A deactivated student
// keeps the texts of their courses; with no course that takes an entry they are the word ones.
export type PageKind = VocabularyKind | 'BOTH'

export function pageKind(
  courses: StudentCourse[],
  nativeLanguage?: string,
): PageKind {
  const taking = courses.filter((course) => takesEntry(course, nativeLanguage))
  const terms = taking.filter((course) => course.targetLanguage === null)
  if (terms.length === 0) return 'WORD'
  return terms.length === taking.length ? 'TERM' : 'BOTH'
}

export function courseKind(course: StudentCourse): VocabularyKind {
  return course.targetLanguage === null ? 'TERM' : 'WORD'
}

// The kinds of an open add or import dialog. The title follows the courses offered, and the
// fields the chosen course, else the title. A dialog that loses its last course without a
// target language keeps the kind it had until it is closed.
export function useDialogKind(offered: PageKind, course?: StudentCourse) {
  const [held, setHeld] = useState(offered)
  if (offered !== 'WORD' && offered !== held) {
    setHeld(offered)
  }
  const title = offered === 'WORD' ? held : offered
  return { title, kind: course ? courseKind(course) : title }
}

// The courses for "Add": read once when the page opens, again from the "Try again" of a
// failed read, and by the add dialog after a refusal about the course. `load` must keep its
// identity across renders.
export function useVocabularyCourses(
  load: () => Promise<CoursesRead>,
  sessionLanguage: string | undefined,
  addButton: RefObject<HTMLButtonElement | null>,
  searchField: RefObject<HTMLInputElement | null>,
) {
  const [data, setData] = useState<CoursesRead>()
  const [failed, setFailed] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Some read answered 404: there is no such student for this person.
  const [notFound, setNotFound] = useState(false)
  const retryButton = useRef<HTMLButtonElement>(null)
  const mounted = useRef(false)
  // A retry succeeded and the person did not move focus: it goes on once the button is drawn.
  const focusAdd = useRef(false)

  // For any failed read; a 404 stays reported.
  const noteNotFound = useCallback((error: unknown) => {
    if (mounted.current && error instanceof ApiError && error.status === 404) {
      setNotFound(true)
    }
  }, [])

  // What was read, or undefined when the read failed: then the old list is kept.
  const read = useCallback(async () => {
    try {
      const result = await load()
      if (!mounted.current) {
        return undefined
      }
      setData(result)
      setFailed(false)
      return result
    } catch (error) {
      noteNotFound(error)
      return undefined
    }
  }, [load, noteNotFound])

  useEffect(() => {
    mounted.current = true
    void load().then(
      (result) => {
        if (mounted.current) {
          setData(result)
        }
      },
      (error: unknown) => {
        if (mounted.current) {
          setFailed(true)
          noteNotFound(error)
        }
      },
    )
    return () => {
      mounted.current = false
    }
  }, [load, noteNotFound])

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
  }, [data, addButton, searchField])

  const nativeLanguage = data?.nativeLanguage ?? sessionLanguage

  return {
    // Undefined until a read answers.
    offered: data && suitable(data, nativeLanguage),
    // All the courses read, the ones that take no entry included.
    courses: data?.courses,
    nativeLanguage,
    student: data?.student,
    failed,
    notFound,
    retrying,
    retryButton,
    async retry() {
      setRetrying(true)
      // Read before the answer removes the button.
      const result = await load().catch((error: unknown) => {
        noteNotFound(error)
        return undefined
      })
      if (!mounted.current) {
        return
      }
      setRetrying(false)
      if (result) {
        focusAdd.current = focusUnmoved(retryButton.current)
        setData(result)
        setFailed(false)
      }
    },
    // Reads again and tells what is offered now; undefined when the read failed.
    async refresh() {
      const result = await read()
      return (
        result && {
          offered: suitable(result, result.nativeLanguage ?? sessionLanguage),
          student: result.student,
        }
      )
    },
  }
}
