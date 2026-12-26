import { useTranslation } from 'react-i18next'
import { Content } from '../../ui/Content'
import { Translatable } from '../../ui/Translatable'
import type { ViewProps } from '../registry'
import type { AudioContent } from './project'
import styles from './View.module.css'

// The student's view of an audio item (web-item-audio R3): the native player on the file, and,
// when there is a script, a native `<details>` "Show transcript" over `Content`. With no usable
// file, one muted line. The View stands in a content-language container: the script carries the
// content `lang`, the player's name, the summary and the muted line the UI language.
export function AudioView({ content, lang }: ViewProps<AudioContent, unknown>) {
  const { t, i18n } = useTranslation()
  const uiLang = i18n.resolvedLanguage ?? i18n.language
  const { url, script } = (content as Partial<AudioContent> | null) ?? {}
  if (typeof url !== 'string') {
    return (
      <p className={styles.empty} lang={uiLang}>
        {t('items.audio.previewEmpty')}
      </p>
    )
  }
  return (
    <div className={styles.view}>
      <audio
        className={styles.player}
        controls
        preload="metadata"
        src={url}
        aria-label={t('items.types.audio.full')}
        lang={uiLang}
      />
      {typeof script === 'string' && script !== '' && (
        <details className={styles.transcript}>
          <summary className={styles.summary} lang={uiLang}>
            {t('items.audio.transcript')}
          </summary>
          <Translatable>
            <Content text={script} lang={lang} headingLevel={4} />
          </Translatable>
        </details>
      )}
    </div>
  )
}
