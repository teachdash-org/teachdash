import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RightIcon, WrongIcon } from './icons'
import styles from './UnitMark.module.css'

type Mark = 'correct' | 'wrong'

export function MarkIcon({ mark }: { mark: Mark }) {
  return (
    <span
      className={mark === 'correct' ? styles.correctIcon : styles.wrongIcon}
      aria-hidden="true"
    >
      {mark === 'correct' ? (
        <RightIcon size="small" />
      ) : (
        <WrongIcon size="small" />
      )}
    </span>
  )
}

// What a control is described by: the hidden result word and, for a wrong unit, the right
// answer. Both are UI copy, also inside content of another language; `rightAnswer` puts the
// content language on the answers themselves. Spans only: it may stand inside a paragraph.
export function MarkDescription({
  id,
  mark,
  rightAnswer,
  below = false,
  spaceAfter = false,
}: {
  id: string
  mark: Mark
  rightAnswer?: ReactNode
  // The right answer is a line of its own under a block control, not part of the text flow.
  below?: boolean
  spaceAfter?: boolean
}) {
  const { t, i18n } = useTranslation()
  const ui = i18n.resolvedLanguage ?? i18n.language
  return (
    <span
      id={id}
      className={
        below && rightAnswer !== undefined
          ? `${styles.description} ${styles.below}`
          : styles.description
      }
    >
      <span className={styles.visuallyHidden} lang={ui}>
        {/* the space parts the word from the right answer in the description */}
        {`${t(`studentLesson.result.${mark}`)} `}
      </span>
      {rightAnswer !== undefined && (
        <span
          className={
            spaceAfter
              ? `${styles.rightAnswer} ${styles.spaceAfter}`
              : styles.rightAnswer
          }
          lang={ui}
        >
          {rightAnswer}
        </span>
      )}
    </span>
  )
}

// A control in running text with its mark: the icon stays on the control's line, the right
// answer follows in the text flow. The elements round the control are the same with and
// without a mark, so a mark never remounts it.
export function UnitMark({
  id,
  mark,
  rightAnswer,
  spaceAfter,
  children,
}: {
  // The id of the description, for the control's `aria-describedby`.
  id: string
  mark: Mark | undefined
  rightAnswer?: ReactNode
  // Parts the right answer from a following word. A gap before punctuation would detach it.
  spaceAfter?: boolean
  children: ReactNode
}) {
  return (
    <>
      <span className={styles.field}>
        {children}
        {mark && <MarkIcon mark={mark} />}
      </span>
      {mark && (
        <MarkDescription
          id={id}
          mark={mark}
          rightAnswer={rightAnswer}
          spaceAfter={spaceAfter}
        />
      )}
    </>
  )
}
