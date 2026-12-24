import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { Content } from '../../ui/Content'
import { isBlank } from '../isBlank'
import type { ViewProps } from '../registry'
import type { PhotoAnswer } from './check'
import type { PhotoAnswerContent } from './project'
import styles from './View.module.css'

// The View of a photo answer item. Without `onAnswer` (the preview in "How students see it" and
// the lesson preview page, web-item-photo-answer R1-S7) it is the prompt through `Content` and
// a natively disabled "Take or choose a photo", and it never touches `<input type=file>`,
// `URL.createObjectURL`, `prepareImage` or `uploadMedia`; a blank prompt gives the muted line
// alone. The student's form (the pickers, the list) follows in groups 4 and 5.
export const PhotoAnswerView: ComponentType<
  ViewProps<PhotoAnswerContent, PhotoAnswer>
> = function PhotoAnswerView({ content, lang }) {
  const { t, i18n } = useTranslation()
  const prompt = typeof content?.prompt === 'string' ? content.prompt : ''
  if (isBlank(prompt)) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }
  return (
    <div className={styles.view}>
      <div className={styles.prompt}>
        <Content text={prompt} lang={lang} headingLevel={4} />
      </div>
      <Button variant="secondary" disabled>
        {t('items.photoAnswer.view.previewButton')}
      </Button>
    </div>
  )
}
