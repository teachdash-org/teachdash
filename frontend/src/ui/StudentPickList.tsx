import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { Choice } from './Choice'
import { FieldError } from './FieldError'
import { StatusBadge } from './StatusBadge'
import styles from './StudentPickList.module.css'

// The students of a course to choose from for a lesson: a named group with a checkbox each. A
// student the lesson is closed for says so and has a button that opens it.
export function StudentPickList({
  label,
  students,
  busy,
  openingId,
  hint,
  error,
  onToggle,
  onOpen,
  checkboxRef,
}: {
  label: string
  students: {
    id: string
    name: string
    open: boolean
    checked: boolean
    disabled: boolean
  }[]
  // Disables every control of the list.
  busy: boolean
  // The student the lesson is being opened for: that button is busy, the other ones disabled.
  openingId?: string
  hint?: string
  error?: string
  onToggle: (id: string, checked: boolean) => void
  onOpen: (id: string, button: HTMLButtonElement) => void
  checkboxRef: (id: string, element: HTMLInputElement | null) => void
}) {
  const { t } = useTranslation()
  const base = useId()
  const hintId = `${base}-hint`
  const errorId = `${base}-error`
  const described = [hint && hintId, error && errorId].filter(Boolean).join(' ')

  return (
    <fieldset
      className={styles.group}
      aria-describedby={described || undefined}
    >
      <legend className={styles.legend}>{label}</legend>
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {/* `role`: Safari drops the list semantics of a list without markers. */}
      <ul className={styles.list} role="list">
        {students.map((student) => {
          const badgeId = `${base}-${student.id}`
          return (
            <li key={student.id} className={styles.row}>
              <div className={styles.name}>
                <Choice
                  type="checkbox"
                  checked={student.checked}
                  disabled={busy || student.disabled}
                  describedBy={student.open ? undefined : badgeId}
                  inputRef={(element) => {
                    checkboxRef(student.id, element)
                  }}
                  onChange={(checked) => onToggle(student.id, checked)}
                >
                  {student.name}
                </Choice>
              </div>
              {student.open ? null : (
                <div className={styles.closed}>
                  <span id={badgeId}>
                    <StatusBadge tone="neutral" icon="lock">
                      {t('lessonAccess.state.closed')}
                    </StatusBadge>
                  </span>
                  <Button
                    variant="secondary"
                    ariaLabel={t('live.start.openLessonFor', {
                      name: student.name,
                    })}
                    disabled={
                      busy ||
                      (openingId !== undefined && openingId !== student.id)
                    }
                    busy={openingId === student.id}
                    busyLabel={t('live.start.opening')}
                    onClick={(event) => onOpen(student.id, event.currentTarget)}
                  >
                    {t('live.start.openLesson')}
                  </Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {error ? (
        <div id={errorId} className={styles.error} role="alert">
          <FieldError id={`${errorId}-text`}>{error}</FieldError>
        </div>
      ) : null}
    </fieldset>
  )
}
