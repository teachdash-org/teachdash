import { useEffect, useId, useRef, type MouseEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from './Button'
import { ChevRightIcon } from './icons'
import { isPlainClick, useLeaveGuard } from './LeaveGuard'
import buttonStyles from './Button.module.css'
import styles from './LessonTree.module.css'
import { scrollCurrentIntoView } from './scrollToCurrent'
import { StatusMessage } from './StatusMessage'

export type TreeLesson = {
  id: string
  title: string
  // A row has its count line only when both are known.
  partCount?: number
  itemCount?: number
}
export type TreePart = {
  id: string
  title: string
  // Hidden from students: the link has a muted line under the name.
  hidden?: boolean
}

// What one lesson's list under its chevron shows.
export type TreeParts =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; parts: readonly TreePart[] }

// The lesson tree: the course name, then each lesson with a chevron that opens its parts.
// The caller owns the data and the focus; this renders the Course label, the lessons and
// their parts, and calls back on a press. Its text is the tree's own copy.
export function LessonTree({
  courseName,
  lessons,
  lessonsStatus,
  currentId,
  currentPartId,
  lessonHref,
  expanded,
  partsOf,
  onToggle,
  onRetry,
  onPickPart,
  onPickLesson,
  onHide,
  hideRef,
  currentLinkRef,
  paneId,
  onAddLesson,
  addLessonRef,
}: {
  courseName?: string
  lessons: readonly TreeLesson[] | undefined
  lessonsStatus: 'loading' | 'error' | 'ok'
  currentId: string
  // The part of the current lesson that holds the selected item: its link is marked current.
  currentPartId?: string
  // The address of a lesson's page: the links are real, a press is also handled by the caller.
  lessonHref: (lessonId: string) => string
  expanded: ReadonlySet<string>
  partsOf: (lessonId: string) => TreeParts | undefined
  onToggle: (lessonId: string) => void
  onRetry: (lessonId: string) => void
  onPickPart: (lessonId: string, partId: string) => void
  onPickLesson: (lessonId: string) => void
  // The "Hide" button, only where the tree sits in place.
  onHide?: () => void
  hideRef?: Ref<HTMLButtonElement>
  currentLinkRef?: Ref<HTMLAnchorElement>
  paneId?: string
  // The quiet "Add lesson" below the lessons, shown once they have loaded.
  onAddLesson?: (event: MouseEvent<HTMLButtonElement>) => void
  addLessonRef?: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()
  const prefix = useId()
  const root = useRef<HTMLDivElement>(null)

  // The current lesson is in view when the tree shows its lessons and when it changes.
  // The drawer is not open yet when this runs, so it scrolls again itself.
  useEffect(() => {
    if (lessonsStatus !== 'ok') return
    scrollCurrentIntoView(
      root.current?.querySelector<HTMLElement>('[aria-current="page"]') ?? null,
    )
  }, [lessonsStatus, currentId])

  // A link that leaves the open lesson (another lesson, or a part of another lesson) asks
  // "Discard changes?" first while the page has unsaved changes, with the link as the opener;
  // a link inside the open lesson only scrolls, so it asks nothing (web-content-items R8-S24).
  const guard = useLeaveGuard()

  function pressed(action: () => void, leaves: boolean) {
    return (event: MouseEvent<HTMLElement>) => {
      // A plain click is handled here; a modified one (a new tab) is left to the browser.
      if (!isPlainClick(event)) return
      if (leaves && guard.guardClick(event, action)) return
      event.preventDefault()
      action()
    }
  }

  return (
    <div ref={root} className={styles.content}>
      {onHide ? (
        <div className={`${styles.hide} ${buttonStyles.startEdgeTree}`}>
          <Button
            ref={hideRef}
            variant="quiet"
            icon="sidebar"
            ariaExpanded
            ariaControls={paneId}
            onClick={onHide}
          >
            {t('tree.hide')}
          </Button>
        </div>
      ) : null}
      <div className={styles.course}>
        <p className={styles.label}>{t('tree.course')}</p>
        <p className={styles.name}>{courseName}</p>
      </div>
      {lessonsStatus === 'loading' ? (
        <p className={styles.note}>{t('tree.loading')}</p>
      ) : lessonsStatus === 'ok' && lessons ? (
        <ul className={styles.lessons}>
          {lessons.map((lesson) => {
            const current = lesson.id === currentId
            const open = expanded.has(lesson.id)
            const panel = `${prefix}-${lesson.id}`
            const parts = open ? partsOf(lesson.id) : undefined
            return (
              <li
                key={lesson.id}
                className={
                  current ? `${styles.item} ${styles.current}` : styles.item
                }
              >
                <div className={styles.row}>
                  <button
                    type="button"
                    className={
                      open ? `${styles.chevron} ${styles.open}` : styles.chevron
                    }
                    aria-expanded={open}
                    aria-controls={panel}
                    aria-label={t('tree.toggleFor', { title: lesson.title })}
                    onClick={() => onToggle(lesson.id)}
                  >
                    <ChevRightIcon />
                  </button>
                  <Link
                    ref={current ? currentLinkRef : undefined}
                    to={lessonHref(lesson.id)}
                    aria-current={current ? 'page' : undefined}
                    className={styles.lessonLink}
                    onClick={pressed(() => onPickLesson(lesson.id), !current)}
                  >
                    {lesson.title}
                  </Link>
                </div>
                {lesson.partCount !== undefined &&
                lesson.itemCount !== undefined ? (
                  // No i18n key for the join: a Russian string needs a Cyrillic letter.
                  <p className={styles.counts}>
                    {`${t('tree.partCount', { count: lesson.partCount })}, ${t('items.count', { count: lesson.itemCount })}`}
                  </p>
                ) : null}
                <div
                  id={panel}
                  hidden={!open}
                  aria-busy={parts?.status === 'loading' ? true : undefined}
                  className={styles.parts}
                >
                  {parts?.status === 'loading' ? (
                    <p className={styles.note}>{t('tree.loading')}</p>
                  ) : parts?.status === 'error' ? (
                    <div className={styles.error}>
                      <StatusMessage tone="danger">
                        {t('tree.loadFailed')}
                      </StatusMessage>
                      <Button
                        variant="secondary"
                        onClick={(event) => {
                          // The button goes when the row changes: focus moves to this
                          // lesson's chevron, which stays.
                          if (document.activeElement === event.currentTarget) {
                            event.currentTarget
                              .closest('li')
                              ?.querySelector<HTMLButtonElement>(
                                `.${styles.chevron}`,
                              )
                              ?.focus()
                          }
                          onRetry(lesson.id)
                        }}
                      >
                        {t('ui.tryAgain')}
                      </Button>
                    </div>
                  ) : parts?.status === 'ok' && parts.parts.length === 0 ? (
                    <p className={styles.note}>{t('tree.noParts')}</p>
                  ) : parts?.status === 'ok' ? (
                    <ul className={styles.partList}>
                      {parts.parts.map((part) => (
                        <li key={part.id} data-tree-part={part.id}>
                          <Link
                            to={lessonHref(lesson.id)}
                            aria-current={
                              current && part.id === currentPartId
                                ? 'true'
                                : undefined
                            }
                            className={[
                              styles.partLink,
                              current && styles.reserved,
                              part.hidden && styles.marked,
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            onClick={pressed(
                              () => onPickPart(lesson.id, part.id),
                              !current,
                            )}
                          >
                            {current ? (
                              // Only a part of the current lesson can be marked: its
                              // hidden 600 copy keeps the marked height, so no row moves.
                              <>
                                <span>{part.title}</span>
                                <span
                                  aria-hidden="true"
                                  className={styles.reserve}
                                  data-label={part.title}
                                />
                              </>
                            ) : part.hidden ? (
                              <span>{part.title}</span>
                            ) : (
                              part.title
                            )}
                            {part.hidden ? (
                              // The space keeps the two apart in the link's name.
                              <>
                                {' '}
                                <span className={styles.mark}>
                                  {t('parts.hidden.mark')}
                                </span>
                              </>
                            ) : null}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}
      {lessonsStatus === 'ok' && lessons && onAddLesson ? (
        <div className={`${styles.add} ${buttonStyles.startEdgeTree}`}>
          <Button
            ref={addLessonRef}
            variant="quiet"
            icon="plus"
            onClick={onAddLesson}
          >
            {t('lessons.add')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
