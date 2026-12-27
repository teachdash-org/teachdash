import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import type { StudentCourse } from '../api/studentCourses'

export type RefreshCourses = () => Promise<
  { offered: StudentCourse[]; student?: { active: boolean } } | undefined
>

// What the dialogs that add entries share: a refusal about the chosen course reads the courses
// again, and the focus goes to what can be pressed next.
export function useCourseRecovery({
  courses,
  courseId,
  setCourseId,
  deactivatedHint,
  onRefreshCourses,
  error,
  submitting,
}: {
  // The courses offered now; none removes the primary.
  courses: StudentCourse[]
  courseId: string
  setCourseId: (courseId: string) => void
  // The alert when a re-read shows that the student is deactivated.
  deactivatedHint?: string
  onRefreshCourses: RefreshCourses
  // The banner and the busy state of the dialog's `useSubmit`.
  error: string | undefined
  submitting: boolean
}) {
  const { t } = useTranslation()
  const courseRef = useRef<HTMLSelectElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // The last refusal cleared the course choice: the select takes the focus.
  const choiceCleared = useRef(false)

  // After a refusal shown as a message: on "Cancel" when the primary is gone, on the select
  // when the choice was cleared, else on the primary.
  useEffect(() => {
    if (!error || submitting) {
      return
    }
    if (courses.length === 0) {
      cancelRef.current?.focus()
    } else if (choiceCleared.current) {
      courseRef.current?.focus()
    } else {
      submitRef.current?.focus()
    }
  }, [error, submitting, courses.length])

  // The course is gone (404) or gives no translation (409): read the courses again while
  // the dialog is still busy, so the message and the new choices come together. A read that
  // shows the student deactivated replaces the message.
  async function recover(failure: unknown): Promise<never> {
    if (!(failure instanceof ApiError)) {
      throw failure
    }
    const gone = failure.status === 404
    if (!gone && failure.code !== 'TRANSLATION_NOT_APPLICABLE') {
      throw failure
    }
    if (gone) {
      choiceCleared.current = true
      setCourseId('')
    }
    const read = await onRefreshCourses()
    if (read && !read.offered.some((item) => item.id === courseId)) {
      choiceCleared.current = true
      setCourseId('')
    }
    const deactivated =
      read?.student?.active === false ? deactivatedHint : undefined
    if (!deactivated && !gone) {
      throw failure
    }
    throw new ApiError({
      message: deactivated ?? t('vocabulary.errors.courseGone'),
      status: failure.status,
    })
  }

  // Call at each submit: the last refusal no longer says where the focus goes.
  function reset() {
    choiceCleared.current = false
  }

  return { courseRef, submitRef, cancelRef, recover, reset }
}
