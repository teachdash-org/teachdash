import { use } from 'react'
import { useTranslation } from 'react-i18next'
import { catalogueRow } from '../items/catalogue'
import {
  entryFor,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type Lang,
} from '../items/registry'
import styles from './AnswerResultItem.module.css'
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
}: Omit<Props, 'type' | 'title' | 'result'> & { entry: AnyItemTypeEntry }) {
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

// One answered item of the teacher's results page: a heading (the snapshot title, else the
// catalogue name of the type, else "Other item"), the result line and, for a type whose
// registry entry has an `AnswerResult`, its per-unit result. An unknown type, an entry with
// none or a failing one shows the heading and the result line only (R6, D6, D7).
export function AnswerResultItem({
  type,
  title,
  payload,
  result,
  answer,
  marks,
  acceptedAnswers,
  lang,
  attempts,
  maxAttempts,
  teacherOnly,
}: Props) {
  const { t } = useTranslation()
  const types = use(ItemTypesContext)
  const entry = entryFor(type, types)
  const heading =
    title !== null && title !== ''
      ? title
      : t(catalogueRow(type)?.names.full ?? 'items.types.other.full')
  return (
    <Section title={heading}>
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
      </div>
    </Section>
  )
}
