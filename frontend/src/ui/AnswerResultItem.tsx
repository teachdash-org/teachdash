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
import { Text } from './Text'

type Common = {
  type: string
  title: string | null
  lang: Lang
  // The answered item: its heading is what a link to it scrolls to.
  itemId?: string
  // The item's place in a numbered list, before the heading.
  number?: number
  // The heading's level, as `Section` takes it.
  level?: 2 | 3 | 4
  // The language of a teacher-written title; the number and a catalogue name carry none.
  titleLang?: string
  // Lines about the item, under the heading and before the answer.
  lead?: ReactNode
  // A badge about the item, in one row with "Hidden from students".
  badge?: ReactNode
  // The teacher's review controls, after the answer and outside its boundary, so they stay
  // when the type draws nothing or fails.
  children?: ReactNode
  attempts?: number | null
  maxAttempts?: number | null
  teacherOnly?: boolean
}

type Answered = {
  unanswered?: false
  payload: unknown
  result: string
  answer: unknown
  marks: unknown
  acceptedAnswers: unknown
}

// An item with no answer: no result line and no answer body, so what an answer gives is
// ignored.
type Unanswered = { unanswered: true } & Partial<Omit<Answered, 'unanswered'>>

type Props = Common & (Answered | Unanswered)

// The projection runs here, inside the boundary, so a throwing `project` or `AnswerResult`
// leaves the heading and the result line (web-course-students R6-S7).
function Body({
  entry,
  payload,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: Pick<Answered, 'payload' | 'answer' | 'marks' | 'acceptedAnswers'> & {
  entry: AnyItemTypeEntry
  lang: Lang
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

// One item of the teacher's results and homework pages: a heading (`itemHeading`), the result
// line and, for a type whose registry entry has an `AnswerResult`, its per-unit result. An
// unknown type, an entry with none or a failing one shows the heading and the result line only
// (R6, D6, D7).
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
  unanswered,
  number,
  level,
  titleLang,
  lead,
  badge,
}: Props) {
  const { t } = useTranslation()
  const types = use(ItemTypesContext)
  const entry = entryFor(type, types)
  const heading = itemHeading(type, title, t)
  return (
    <Section
      title={
        <>
          {number === undefined ? null : `${number}. `}
          {titleLang && title ? <span lang={titleLang}>{title}</span> : heading}
        </>
      }
      id={itemId ? answerAnchor(itemId) : undefined}
      level={level}
    >
      <div className={styles.body}>
        {lead}
        {/* The badges and the attempts line stand outside `ItemBoundary` and `ResultLine`: both
            stay when the type draws nothing or fails (R15-S6). */}
        {teacherOnly || badge ? (
          <div className={styles.marker}>
            {teacherOnly ? (
              <StatusBadge tone="neutral" wrapLabelOnNarrow>
                {t('items.hidden.label')}
              </StatusBadge>
            ) : null}
            {badge}
          </div>
        ) : null}
        {unanswered ? (
          <Text noMargin>{t('homeworkPage.state.notAnswered')}</Text>
        ) : (
          <>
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
                resetKeys={[
                  type,
                  payload,
                  result,
                  answer,
                  marks,
                  acceptedAnswers,
                ]}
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
          </>
        )}
        {children}
      </div>
    </Section>
  )
}
