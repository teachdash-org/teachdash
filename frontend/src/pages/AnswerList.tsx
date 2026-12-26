import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  removeComment,
  saveComment,
  setVerdict,
  takeBackVerdict,
  type StudentResult,
} from '../api/studentResults'
import type { Lang } from '../items/registry'
import { AnswerResultItem } from '../ui/AnswerResultItem'
import { AnswerReview } from '../ui/AnswerReview'
import { focusUnmoved } from '../ui/focusUnmoved'
import { answerAnchor, itemHeading } from '../ui/itemHeading'
import { Section } from '../ui/Section'
import type { ReRead } from '../ui/useRowReview'

// What the answered items of one student's lesson need when a read changes them, shared by the
// results page and the live panel: a removed answer is announced, and the acted row keeps its
// place. The host's data source calls `beforeApply` before it applies a read, so the hook
// runs before the data is there; the list itself is `AnswerList`.
export function useAnswerList({
  heading,
  drafts,
  scrollBox,
}: {
  // Takes focus when the answer under the teacher's hands is removed.
  heading: RefObject<HTMLHeadingElement | null>
  // The rows with typed text, as `useUnsavedDrafts` keeps them.
  drafts: RefObject<ReadonlySet<string>>
  // The element that scrolls the list, asked at each read; none or `null` for the window.
  scrollBox?: () => HTMLElement | null
}) {
  // The control of the row last acted on, where it stood just before a re-read's change, and
  // where focus was then.
  const acted = useRef<HTMLElement>(null)
  const held = useRef<{
    element: HTMLElement
    top: number
    focused: Element | null
  }>(null)
  // The rows on the page, and those whose write found no answer.
  const shown = useRef<readonly string[]>([])
  const awaited = useRef(new Set<string>())
  // Answers removed under the teacher's hands: the alert is inserted again for each, so that
  // it is announced again. A second count moves focus to the heading.
  const [answersGone, setAnswersGone] = useState(0)
  const [goneFocus, setGoneFocus] = useState(0)

  // With the new answers, or without them when only something else of the page changes.
  const beforeApply = useCallback(
    (answers?: StudentResult[]) => {
      const element = acted.current
      if (element?.isConnected) {
        held.current = {
          element,
          top: element.getBoundingClientRect().top,
          focused: document.activeElement,
        }
      }
      if (!answers) return
      for (const itemId of shown.current) {
        if (answers.some((entry) => entry.itemId === itemId)) {
          awaited.current.delete(itemId)
          continue
        }
        const row = document
          .getElementById(answerAnchor(itemId))
          ?.closest('section')
        const inRow = row?.contains(document.activeElement) ?? false
        const expected = awaited.current.delete(itemId)
        // Nothing of the teacher's is lost with any other row: it goes without a message.
        if (!inRow && !expected && !drafts.current.has(itemId)) continue
        setAnswersGone((count) => count + 1)
        if (inRow || (expected && focusUnmoved(null))) {
          setGoneFocus((count) => count + 1)
          // The heading and the alert are to be in view: the acted row is not kept in place.
          held.current = null
        }
      }
    },
    [drafts],
  )

  useLayoutEffect(() => {
    if (goneFocus === 0) return
    heading.current?.focus()
    // WebKit may leave the window where it was after that focus: bring the heading into view.
    heading.current?.scrollIntoView?.({
      block: 'nearest',
      behavior: 'instant',
    })
  }, [goneFocus, heading])

  // After every render of the list. The acted row keeps its place when what is above it
  // changes: its scroll box scrolls by the difference, at once. This runs after the rows' own
  // focus moves.
  const settle = (itemIds: readonly string[]) => {
    shown.current = itemIds
    const before = held.current
    if (!before) return
    held.current = null
    if (!before.element.isConnected) return
    const moved = before.element.getBoundingClientRect().top - before.top
    if (moved !== 0) {
      const scroller = scrollBox?.() ?? window
      scroller.scrollBy({ top: moved, behavior: 'instant' })
    }
    // Focus that this read moved may now be off screen (R9-S11).
    const active = document.activeElement
    if (active !== before.focused && active !== document.body) {
      active?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
    }
  }

  return {
    answersGone,
    beforeApply,
    settle,
    act: (anchor: HTMLElement) => {
      acted.current = anchor
    },
    expectGone: (itemId: string) => {
      awaited.current.add(itemId)
    },
  }
}

// A part of the lesson and the ids of its items, for the list that stands under part titles.
export type AnswerPart = {
  id: string
  // Teacher-written text carries `lang`, so it may be a node.
  title: ReactNode
  itemIds: readonly string[]
}

// The answered items of one student's lesson, each with its review controls. With `parts`,
// part titles and answers are siblings of one keyed list, so an answer whose part arrives later
// moves there without a remount and keeps its typed text. An answer of no known part stands
// before the first title.
export function AnswerList({
  list,
  answers,
  reread,
  courseId,
  studentId,
  lessonId,
  lang,
  level = 2,
  numbers,
  parts,
  titleLang,
  empty,
  onUnsaved,
}: {
  list: ReturnType<typeof useAnswerList>
  answers: StudentResult[]
  reread: () => Promise<ReRead>
  courseId: string
  studentId: string
  lessonId: string
  lang: Lang
  // The level of the part titles and of an answer with no part; an answer under a part title
  // is one level below.
  level?: 2 | 3
  // An item's number, before its title.
  numbers?: ReadonlyMap<string, number>
  parts?: readonly AnswerPart[]
  titleLang?: string
  // What stands for a list with no answer.
  empty: ReactNode
  onUnsaved: (itemId: string, unsaved: boolean) => void
}) {
  const { t } = useTranslation()

  useLayoutEffect(() => {
    list.settle(answers.map((entry) => entry.itemId))
  })

  const row = (entry: StudentResult, headingLevel: 2 | 3 | 4) => (
    <AnswerResultItem
      key={entry.itemId}
      itemId={entry.itemId}
      type={entry.item.type}
      title={entry.item.title}
      level={headingLevel}
      number={numbers?.get(entry.itemId)}
      titleLang={titleLang}
      payload={entry.item.payload}
      result={entry.result}
      answer={entry.answer}
      marks={entry.marks}
      acceptedAnswers={entry.acceptedAnswers}
      lang={lang}
      attempts={entry.attempts}
      maxAttempts={entry.maxAttempts}
      teacherOnly={entry.teacherOnly}
    >
      <AnswerReview
        itemId={entry.itemId}
        title={itemHeading(entry.item.type, entry.item.title, t)}
        verdictable={entry.result === 'unchecked' || entry.checkedAt !== null}
        checked={entry.checkedAt !== null}
        submittedAt={entry.submittedAt}
        comment={entry.comment}
        commentedAt={entry.commentedAt}
        previous={entry.previous}
        onSaveComment={(text) =>
          saveComment(courseId, studentId, lessonId, entry.itemId, {
            text,
            submittedAt: entry.submittedAt,
          })
        }
        onRemoveComment={() =>
          removeComment(courseId, studentId, lessonId, entry.itemId)
        }
        onUnsaved={onUnsaved}
        onMark={(result) =>
          setVerdict(courseId, studentId, lessonId, entry.itemId, {
            result,
            submittedAt: entry.submittedAt,
          })
        }
        onTakeBack={() =>
          takeBackVerdict(courseId, studentId, lessonId, entry.itemId)
        }
        answers={answers}
        reread={reread}
        onAct={list.act}
        expectGone={() => list.expectGone(entry.itemId)}
      />
    </AnswerResultItem>
  )

  if (answers.length === 0) return empty
  if (!parts) return answers.map((entry) => row(entry, level))
  const known = new Set(parts.flatMap((part) => part.itemIds))
  const below = level === 2 ? 3 : 4
  return [
    ...answers
      .filter((entry) => !known.has(entry.itemId))
      .map((entry) => row(entry, level)),
    ...parts.flatMap((part) => {
      const own = answers.filter((entry) => part.itemIds.includes(entry.itemId))
      return own.length === 0
        ? []
        : [
            <Section key={part.id} level={level} title={part.title} />,
            ...own.map((entry) => row(entry, below)),
          ]
    }),
  ]
}
