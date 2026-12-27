import { useTranslation } from 'react-i18next'
import { languagePair } from './languagePair'
import styles from './VocabularyEntryDetail.module.css'

// The lines under a dictionary entry: translation or definition, sentence and, for a word,
// the language pair. Each text of the entry is shown as sent, in its own language; a term
// has no translation language, and its definition keeps its spaces.
export function VocabularyEntryDetail({
  translation,
  context,
  sourceLanguage,
  translationLanguage,
}: {
  translation: string
  context: string | null
  sourceLanguage: string
  translationLanguage: string | null
}) {
  const { t } = useTranslation()
  return (
    <div className={styles.detail}>
      <p
        className={
          translationLanguage === null ? styles.definition : styles.translation
        }
        lang={translationLanguage ?? sourceLanguage}
      >
        {translation}
      </p>
      {context ? (
        <p className={styles.context} lang={sourceLanguage}>
          {context}
        </p>
      ) : null}
      {translationLanguage === null ? null : (
        <p className={styles.pair}>
          {languagePair(t, sourceLanguage, translationLanguage)}
        </p>
      )}
    </div>
  )
}
