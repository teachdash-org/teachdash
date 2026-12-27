import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { Lang } from '../items/registry'
import { AnswersLoadError } from '../ui/AnswersLoadError'
import { AnswerSummary } from '../ui/AnswerSummary'
import { FocusWatch } from '../ui/FocusWatch'
import { LiveAnswersPanel } from '../ui/LiveAnswersPanel'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import type { ReRead } from '../ui/useRowReview'
import { AnswerList, useAnswerList } from './AnswerList'
import { countAnswers, type NumberedItem } from './liveAnswerCounts'
import type { PreviewPart } from './useLessonPreview'
import type { LiveAnswersEntry } from './useLiveAnswers'

// One participant's answers to the lesson of a live session, in place of the list
// (web-live-lesson R9).
export function LiveStudentAnswers({
  studentId,
  name,
  entry,
  numbered,
  parts,
  courseId,
  lessonId,
  lang,
  drafts,
  onUnsaved,
  watch,
  reread,
  onRetry,
  onBack,
  left,
  onRemoved,
}: {
  studentId: string
  name: string
  // What the store holds of this student; none before their first read is asked for.
  entry: LiveAnswersEntry | undefined
  numbered: ReadonlyMap<string, NumberedItem>
  parts: readonly PreviewPart[]
  courseId: string
  lessonId: string
  lang: Lang
  // The rows with typed text, as `useUnsavedDrafts` of the page keeps them.
  drafts: RefObject<ReadonlySet<string>>
  onUnsaved: (itemId: string, unsaved: boolean) => void
  watch: (
    studentId: string,
    beforeApply: ReturnType<typeof useAnswerList>['beforeApply'],
  ) => () => void
  reread: (studentId: string) => Promise<ReRead>
  onRetry: (studentId: string) => void
  // The pressed "Back to students" comes as the opener of the discard question.
  onBack: (opener: HTMLElement | null) => void
  // The student has left the list and the panel is kept for its typed text.
  left: boolean
  // Says as the panel goes whether the focus was inside it. Must keep its identity.
  onRemoved: (hadFocus: boolean) => void
}) {
  const { t } = useTranslation()
  const box = useRef<HTMLElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const list = useAnswerList({
    heading,
    drafts,
    // The panel scrolls itself only beside the text; under it the window does.
    scrollBox: () =>
      box.current && getComputedStyle(box.current).overflowY === 'auto'
        ? box.current
        : null,
  })
  const { beforeApply } = list
  useLayoutEffect(
    () => watch(studentId, beforeApply),
    [studentId, beforeApply, watch],
  )

  // Under the text the panel may be out of view: bring its top in, then name the student.
  useLayoutEffect(() => {
    back.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
    heading.current?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    const element = box.current
    onRemoved(false)
    return () => onRemoved(element?.contains(document.activeElement) ?? false)
  }, [onRemoved])

  // The focused "Try again" of the panel has gone with its banner.
  const refocus = useRef(false)
  useLayoutEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    heading.current?.focus()
  })

  const failed = entry?.failed ?? false
  const answers = entry?.answers
  // Only of `ready`: nothing while loading, nor after a failed read. With nothing counted
  // there is no summary of "0 of 0".
  const summary =
    answers && numbered.size > 0
      ? countAnswers(
          numbered,
          [studentId],
          new Map([[studentId, entry]]),
        ).students.get(studentId)
      : undefined

  return (
    <LiveAnswersPanel
      name={name}
      boxRef={box}
      backRef={back}
      headingRef={heading}
      onBack={() => onBack(back.current)}
      head={
        <>
          <StatusMessage tone="neutral">
            {left ? t('live.answers.left', { name }) : null}
          </StatusMessage>
          {summary?.status === 'ready' ? (
            <AnswerSummary answers={summary} />
          ) : null}
          {list.answersGone > 0 ? (
            <StatusMessage key={list.answersGone} tone="danger">
              {t('lessonResults.review.answerGone')}
            </StatusMessage>
          ) : null}
          {failed ? (
            <FocusWatch
              onLeaveFocused={() => {
                refocus.current = true
              }}
            >
              <AnswersLoadError
                name={name}
                retrying={entry?.retrying ?? false}
                onRetry={() => onRetry(studentId)}
              />
            </FocusWatch>
          ) : null}
          {!answers && !failed ? <Text noMargin>{t('ui.loading')}</Text> : null}
        </>
      }
    >
      {answers ? (
        <AnswerList
          list={list}
          answers={answers}
          reread={() => reread(studentId)}
          courseId={courseId}
          studentId={studentId}
          lessonId={lessonId}
          lang={lang}
          level={3}
          numbers={
            new Map([...numbered].map(([id, { number }]) => [id, number]))
          }
          parts={parts.map(({ part, items }) => ({
            id: part.id,
            title: <span lang={lang || undefined}>{part.title}</span>,
            itemIds:
              items.status === 'ready' ? items.items.map(({ id }) => id) : [],
          }))}
          titleLang={lang || undefined}
          // After a failed read it is not known that there is none.
          empty={failed ? null : <Text>{t('lessonResults.empty')}</Text>}
          onUnsaved={onUnsaved}
        />
      ) : null}
    </LiveAnswersPanel>
  )
}
