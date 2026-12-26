import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import type { Appeared, DraftPlace } from './useDraftPlace'
import type { Missing } from './useRegionDraft'

const titles = (list: readonly { id: string; title: string }[]) =>
  Object.fromEntries(list.map((entry) => [entry.id, entry.title]))

const languages = (list: readonly { id: string }[], lang: string) =>
  Object.fromEntries(list.map((entry) => [entry.id, lang]))

// Where a new item goes: the lesson and the part of a course, or the way to make the first one.
export function ImportRegionPickers({
  place,
  courseTitle,
  lang,
  disabled,
  missing,
  onChoose,
  lessonRef,
  partRef,
  headingRef,
}: {
  place: DraftPlace
  courseTitle: string
  // The content language of the course, for the titles of its lessons and parts.
  lang: string
  disabled: boolean
  // What a Save was pressed without.
  missing: Missing
  onChoose: () => void
  lessonRef: RefObject<HTMLSelectElement | null>
  partRef: RefObject<HTMLSelectElement | null>
  // Takes the focus when a second read leaves neither a select nor a button.
  headingRef: RefObject<HTMLHeadingElement | null>
}) {
  const { t } = useTranslation()
  const { lessons, parts, lessonId, partId } = place
  // A second read that has ended, with the select it added and the button that asked for it.
  const [settled, setSettled] = useState<{
    select: Appeared
    button: HTMLButtonElement | null
  }>()
  const retryButton = useRef<HTMLButtonElement>(null)
  const checkButton = useRef<HTMLButtonElement>(null)

  // The focus of the pressed button, which may be gone: to the select that appeared, else to
  // the button that now stands there, else to the heading. Focus moved elsewhere stays.
  useEffect(() => {
    if (!settled || !focusUnmoved(settled.button)) return
    const select =
      settled.select &&
      (settled.select === 'lesson' ? lessonRef : partRef).current
    const target =
      select ?? checkButton.current ?? retryButton.current ?? headingRef.current
    target?.focus()
  }, [settled, lessonRef, partRef, headingRef])

  async function readAgain(
    read: () => Promise<Appeared>,
    button: HTMLButtonElement | null,
  ) {
    const select = await read()
    setSettled({ select, button })
  }

  if (place.gone === 'course') {
    return (
      <StatusMessage tone="danger">
        {t('coursePicker.gone', { course: courseTitle })}
      </StatusMessage>
    )
  }

  const lessonsFailed = lessons.status === 'failed'
  const partsFailed = lessonId !== '' && parts.status === 'failed'
  const noLessons = lessons.status === 'ready' && lessons.items.length === 0
  const noParts =
    lessonId !== '' && parts.status === 'ready' && parts.items.length === 0
  const loading = (status: string) =>
    status === 'loading' ? t('ui.loading') : undefined

  const missingLink = (
    message: string,
    to: string,
    link: string,
    retrying?: boolean,
  ) => (
    // The button stands apart from the link, by the gap of the notice.
    <>
      <div>
        <Text noMargin>{message}</Text>
        <Text noMargin>
          <TextLink to={to} target="_blank">
            {link}
          </TextLink>
        </Text>
      </div>
      <ButtonRow flush>
        <Button
          ref={checkButton}
          variant="secondary"
          ariaDisabled={retrying}
          disabled={disabled}
          onClick={(event) => {
            if (retrying) return
            // Safari gives a pressed button no focus.
            event.currentTarget.focus()
            void readAgain(place.checkAgain, event.currentTarget)
          }}
        >
          {t('imports.region.checkAgain')}
        </Button>
      </ButtonRow>
    </>
  )
  const course = `/teacher/courses/${encodeURIComponent(place.courseId)}`

  return (
    <>
      {place.gone === 'target' ? (
        <StatusMessage tone="danger">
          {t('items.moveTo.targetGone')}
        </StatusMessage>
      ) : null}
      {noLessons ? (
        missingLink(
          t('items.moveTo.noLessons'),
          course,
          t('imports.region.addLesson'),
          lessons.retrying,
        )
      ) : lessonsFailed ? null : (
        <Select
          label={t('items.moveTo.lesson')}
          placeholder={
            loading(lessons.status) ?? t('items.moveTo.chooseLesson')
          }
          ariaRequired
          value={lessonId}
          options={lessons.items.map((lesson) => lesson.id)}
          labels={titles(lessons.items)}
          optionLang={languages(lessons.items, lang)}
          error={
            missing.lesson && !lessonId
              ? t('items.moveTo.lessonRequired')
              : undefined
          }
          inputRef={lessonRef}
          disabled={disabled || lessons.status !== 'ready'}
          onChange={(next) => {
            onChoose()
            place.chooseLesson(next)
          }}
          flush
        />
      )}
      {noLessons || lessonsFailed || partsFailed ? null : noParts ? (
        missingLink(
          t('imports.region.noPart'),
          `${course}/lessons/${encodeURIComponent(lessonId)}`,
          t('imports.region.addPart'),
          parts.retrying,
        )
      ) : (
        <Select
          label={t('items.moveTo.part')}
          placeholder={
            (lessonId ? loading(parts.status) : undefined) ??
            t('items.moveTo.choosePart')
          }
          ariaRequired
          value={partId}
          options={lessonId ? parts.items.map((part) => part.id) : []}
          labels={titles(parts.items)}
          optionLang={languages(parts.items, lang)}
          error={
            missing.part && !partId ? t('items.moveTo.partRequired') : undefined
          }
          inputRef={partRef}
          disabled={disabled || !lessonId || parts.status !== 'ready'}
          onChange={(next) => {
            onChoose()
            place.choosePart(next)
          }}
          flush
        />
      )}
      {lessonsFailed || partsFailed ? (
        <ErrorWithRetry
          message={t('items.moveTo.loadFailed')}
          retryVariant="secondary"
          retryRef={retryButton}
          busy={lessons.retrying || parts.retrying}
          disabled={disabled}
          onRetry={() => void readAgain(place.retry, retryButton.current)}
        />
      ) : null}
    </>
  )
}
