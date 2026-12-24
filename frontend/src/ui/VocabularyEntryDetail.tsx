import { useTranslation } from 'react-i18next'
import styles from './VocabularyEntryDetail.module.css'

// The lines under a dictionary word: translation, sentence and language pair. Each text of
// the entry is shown as sent, in its own language.
export function VocabularyEntryDetail({
  translation,
  context,
  sourceLanguage,
  translationLanguage,
}: {
  translation: string
  context: string | null
  sourceLanguage: string
  translationLanguage: string
}) {
  const { t } = useTranslation()
  const language = (code: string) =>
    t(`languages.${code}`, { defaultValue: code })
  return (
    <div className={styles.detail}>
      <p className={styles.translation} lang={translationLanguage}>
        {translation}
      </p>
      {context ? (
        <p className={styles.context} lang={sourceLanguage}>
          {context}
        </p>
      ) : null}
      <p className={styles.pair}>
        {/* Two language names and a dash: no words of its own to translate. */}
        {`${language(sourceLanguage)} – ${language(translationLanguage)}`}
      </p>
    </div>
  )
}
