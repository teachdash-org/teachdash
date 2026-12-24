import { useTranslation } from 'react-i18next'
import type { WaitingCourse } from '../api/homework'
import styles from './HomeworkWaiting.module.css'
import { ClockIcon } from './icons'
import { TextLink } from './TextLink'

// The homework of one student waiting for review: one course makes the whole count a link to
// that homework list; several make a line with the count and one link per course. No course
// gives nothing to link to, and no marker.
export function HomeworkWaiting({
  studentId,
  studentName,
  count,
  courses,
  userId,
}: {
  studentId: string
  studentName: string
  count: number
  courses: WaitingCourse[]
  // The signed-in teacher: the homework page trusts the name only for them.
  userId: string | undefined
}) {
  const { t, i18n } = useTranslation()
  const format = new Intl.NumberFormat(i18n.resolvedLanguage)
  const total = format.format(count)
  const path = (courseId: string) =>
    `/teacher/courses/${encodeURIComponent(courseId)}` +
    `/students/${encodeURIComponent(studentId)}/homework`
  const state = { studentName, userId }
  const label = (
    <>
      <span className={styles.icon}>
        <ClockIcon size="small" />
      </span>
      <span>{t('students.waiting.label', { number: total })}</span>
    </>
  )

  if (courses.length === 0) return null

  if (courses.length === 1) {
    return (
      <div className={styles.marker}>
        <TextLink
          to={path(courses[0].courseId)}
          state={state}
          ariaLabel={t('students.waiting.labelFor', {
            number: total,
            name: studentName,
          })}
        >
          {label}
        </TextLink>
      </div>
    )
  }

  return (
    <div className={styles.marker}>
      <div className={styles.lead}>{label}</div>
      <div className={styles.courses}>
        {courses.map((course) => {
          const number = format.format(course.count)
          return (
            <TextLink
              key={course.courseId}
              to={path(course.courseId)}
              state={state}
              ariaLabel={t('students.waiting.courseFor', {
                course: course.courseTitle,
                number,
                name: studentName,
              })}
            >
              {`${course.courseTitle}: ${number}`}
            </TextLink>
          )
        })}
      </div>
    </div>
  )
}
