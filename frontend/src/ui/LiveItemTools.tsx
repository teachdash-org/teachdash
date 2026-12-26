import { useTranslation } from 'react-i18next'
import styles from './LiveItemTools.module.css'

// The teacher's block of an item of a live lesson, under its title: the item's number in its
// part and how many participants answered it (web-live-lesson R7). The row wraps, so that a
// control can follow the counter.
export function LiveItemTools({
  number,
  answered,
  notLoaded,
  participants,
}: {
  number: number
  // null while a participant's first read runs: the line keeps its room.
  answered: number | null
  notLoaded: number
  participants: number
}) {
  const { t } = useTranslation()
  return (
    <div className={styles.row}>
      <span>{t('live.answers.item', { n: number })}</span>
      {answered === null ? null : (
        <span>
          {t('live.answers.answeredBy', { answered, count: participants })}
        </span>
      )}
      {answered === null || notLoaded === 0 ? null : (
        <span>{t('live.answers.notLoaded', { count: notLoaded })}</span>
      )}
    </div>
  )
}
