import { useTranslation } from 'react-i18next'
import { CANONICAL_UUID, mediaUrl } from '../image/project'
import { Thumb } from './Thumb'
import styles from './PhotoViewer.module.css'

// The canonical lowercase UUIDs of a stored answer's `mediaIds`, in order; nothing for any
// other shape (only these ever reach a URL, design.md decision 6).
export function canonicalIds(answer: unknown): string[] {
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer)) {
    return []
  }
  const ids = (answer as Record<string, unknown>).mediaIds
  if (!Array.isArray(ids)) return []
  return ids.filter(
    (id): id is string => typeof id === 'string' && CANONICAL_UUID.test(id),
  )
}

// The thumbnails of sent photos, each a link to the file in a new tab (web-item-photo-answer
// R4-S1, R4-S2). It takes the ids and nothing else, so the lesson page, the teacher's results
// page and the answer-checking pages mount it alike; an id that is not a canonical UUID draws
// nothing, and the caption and the "n of m" of the link name count the links shown. The
// thumbnail is the shared frame: a failed image keeps the placeholder and the link still opens.
export function PhotoViewer({
  ids,
  lang,
}: {
  ids: readonly string[]
  lang?: string
}) {
  const { t } = useTranslation()
  const shown = ids.filter((id) => CANONICAL_UUID.test(id))
  return (
    <ul className={styles.grid}>
      {shown.map((id, index) => {
        const name = t('items.photoAnswer.tile.name', { n: index + 1 })
        return (
          <li key={`${index}-${id}`}>
            <a
              className={styles.link}
              href={mediaUrl(id)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('items.photoAnswer.result.open', {
                n: index + 1,
                total: shown.length,
              })}
              lang={lang}
            >
              <Thumb src={mediaUrl(id)} lazy />
              <span className={styles.caption}>{name}</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}
