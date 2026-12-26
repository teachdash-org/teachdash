import { createContext, use, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RightIcon, WrongIcon } from './icons'
import styles from './ResultRows.module.css'

// `line`: the label and the sent value on one line. `stacked`: each on a line of its own, for
// long texts, with the rows further apart.
type RowLayout = 'line' | 'stacked'

const Layout = createContext<RowLayout>('line')

// The per-unit result of an answer: one `ResultRow` for each unit.
export function ResultRows({
  label,
  layout,
  children,
}: {
  label: string
  layout: RowLayout
  children: ReactNode
}) {
  return (
    <ol className={styles[layout]} aria-label={label}>
      <Layout value={layout}>{children}</Layout>
    </ol>
  )
}

// The mark is an icon and a hidden word, never colour alone; a row without `mark` (nobody
// marked the unit) keeps the empty slot, so its text stays aligned. `rightAnswer` is for a wrong
// unit; without `sent` the label stands alone. `media` (a thumbnail) is drawn as its own line
// between the label and the sent value, `--thumbnail-width` wide and never wider than the
// column; a row without it is drawn as it always was.
export function ResultRow({
  mark,
  label,
  sent,
  rightAnswer,
  media,
}: {
  mark?: 'correct' | 'wrong'
  label: ReactNode
  sent?: ReactNode
  rightAnswer?: ReactNode
  media?: ReactNode
}) {
  const { t } = useTranslation()
  const layout = use(Layout)
  const right = mark === 'correct'
  return (
    <li className={styles.row}>
      {mark === undefined ? (
        <span className={styles.mark} />
      ) : (
        <span
          className={`${styles.mark} ${right ? styles.rightMark : styles.wrongMark}`}
        >
          {right ? <RightIcon size="small" /> : <WrongIcon size="small" />}
        </span>
      )}
      <div className={styles.body}>
        {mark !== undefined && (
          <span className={styles.visuallyHidden}>
            {t(`studentLesson.result.${mark}`)}
          </span>
        )}
        {layout === 'line' ? (
          <>
            <span className={styles.label}>{label}</span>
            {media !== undefined && <div className={styles.media}>{media}</div>}
            {sent !== undefined && <> {sent}</>}
          </>
        ) : (
          <>
            <p className={styles.label}>{label}</p>
            {media !== undefined && <div className={styles.media}>{media}</div>}
            {sent !== undefined && <p className={styles.sent}>{sent}</p>}
          </>
        )}
        {rightAnswer !== undefined && (
          <div className={styles.rightAnswer}>{rightAnswer}</div>
        )}
      </div>
    </li>
  )
}
