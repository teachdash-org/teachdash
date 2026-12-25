import { use, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  entryFor,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type Lang,
} from '../items/registry'
import styles from './AnswerResultItem.module.css'
import { answerAnchor, itemHeading } from './itemHeading'
import { ItemBoundary } from './ItemBoundary'
import { ResultLine } from './ResultLine'
import { Section } from './Section'
import { StatusBadge } from './StatusBadge'

type Props = {
  type: string
  title: string | null
  payload: unknown
  result: string
  answer: unknown
  marks: unknown
  acceptedAnswers: unknown
  lang: Lang
  // The answered item: its heading is what a link to it scrolls to.
  itemId?: string
  // The teacher's review controls, after the answer and outside its boundary, so they stay
  // when the type draws nothing or fails.
  children?: ReactNode
  attempts?: number | null
  maxAttempts?: number | null
  teacherOnly?: boolean
}

// The projection runs here, inside the boundary, so a throwing `project` or `AnswerResult`
// leaves the heading and the result line (web-course-students R6-S7).
function Body({
  entry,
  payload,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: Omit<Props, 'type' | 'title' | 'result' | 'itemId' | 'children'> & {
  entry: AnyItemTypeEntry
}) {
  const AnswerResult = entry.AnswerResult
  if (!AnswerResult) return null
  return (
    <AnswerResult
      content={entry.project(payload)}
      answer={answer}
      marks={marks}
      acceptedAnswers={acceptedAnswers}
      lang={lang}
    />
  )
}

// One answered item of the teacher's results page: a heading (`itemHeading`), the result line
// and, for a type whose registry entry has an `AnswerResult`, its per-unit result. An unknown
// type, an entry with none or a failing one shows the heading and the result line only (R6, D6,
// D7).
export function AnswerResultItem({
  type,
  title,
  payload,
  result,
  answer,
  marks,
  acceptedAnswers,
  lang,
  itemId,
  children,
  attempts,
  maxAttempts,
  teacherOnly,
}: Props) {
  const { t } = useTranslation()
  const types = use(ItemTypesContext)
  const entry = entryFor(type, types)
  return (
    <Section
      title={itemHeading(type, title, t)}
      id={itemId ? answerAnchor(itemId) : undefined}
    >
      <div className={styles.body}>
        {/* The badge and the attempts line stand outside `ItemBoundary` and `ResultLine`: both
            stay when the type draws nothing or fails (R15-S6). */}
        {teacherOnly ? (
          <div className={styles.marker}>
            <StatusBadge tone="neutral" wrapLabelOnNarrow>
              {t('items.hidden.label')}
            </StatusBadge>
          </div>
        ) : null}
        {attempts != null && maxAttempts != null ? (
          <div className={styles.result}>
            <ResultLine result={result} />
            <p className={styles.attempts}>
              {t('lessonResults.attempts', {
                used: attempts,
                max: maxAttempts,
              })}
            </p>
          </div>
        ) : (
          <ResultLine result={result} />
        )}
        {entry?.AnswerResult ? (
          <ItemBoundary
            resetKeys={[type, payload, result, answer, marks, acceptedAnswers]}
            fallback={null}
          >
            <Body
              entry={entry}
              payload={payload}
              answer={answer}
              marks={marks}
              acceptedAnswers={acceptedAnswers}
              lang={lang}
            />
          </ItemBoundary>
        ) : null}
        {children}
      </div>
    </Section>
  )
}
