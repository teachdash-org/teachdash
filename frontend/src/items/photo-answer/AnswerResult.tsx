import { useId, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import type { AnswerResultProps } from '../registry'
import styles from './AnswerResult.module.css'
import type { PhotoAnswer } from './check'
import { canonicalIds, PhotoViewer } from './PhotoViewer'
import type { PhotoAnswerContent } from './project'

export { PhotoViewer } from './PhotoViewer'

// The stored photos under the item's result line (web-item-photo-answer R4): a group named by
// the visible label "Sent photos" over the thumbnail links. Any answer without a canonical
// lowercase UUID in `mediaIds` is no answer and draws nothing. It reads its props only, so the
// lesson page and the results pages mount it alike; `content`, `marks` and `acceptedAnswers`
// are not read. The label and the link names are UI-language text.
export const PhotoAnswerResult: ComponentType<
  AnswerResultProps<PhotoAnswerContent, PhotoAnswer>
> = ({ answer }) => {
  const { t, i18n } = useTranslation()
  const labelId = useId()
  const ids = canonicalIds(answer)
  if (ids.length === 0) return null
  return (
    <div role="group" aria-labelledby={labelId} className={styles.sent}>
      <span id={labelId} className={styles.label} lang={i18n.resolvedLanguage}>
        {t('items.photoAnswer.result.label')}
      </span>
      <PhotoViewer ids={ids} lang={i18n.resolvedLanguage} />
    </div>
  )
}
