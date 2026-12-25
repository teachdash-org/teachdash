import { useTranslation } from 'react-i18next'
import { PlainText } from '../PlainText'
import type { ViewProps } from '../registry'
import type { Word } from './Editor'
import styles from './View.module.css'

export type WordlistContent = { translationLanguage: string; words: Word[] }

// The View of a word list: the translation language and the words in stored order, each with
// its translation, as plain text. The add actions of the student's page are not built yet.
export function WordlistView({
  content,
  lang,
}: ViewProps<WordlistContent, unknown>) {
  const { t, i18n } = useTranslation()
  const words = Array.isArray(content?.words) ? content.words : []
  const language = content?.translationLanguage ?? ''

  if (words.length === 0) {
    return (
      <p className={styles.muted} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  return (
    <div className={styles.view}>
      {language === '' ? null : (
        <p className={styles.muted}>
          {t('items.wordlist.view.translation', {
            language: t(`languages.${language}`, { defaultValue: language }),
          })}
        </p>
      )}
      <ul className={styles.words}>
        {words.map((row, index) => (
          <li key={index} className={styles.row}>
            <span className={styles.word}>
              <PlainText text={row.word} lang={lang || undefined} />
            </span>
            <PlainText text={row.translation} lang={language || undefined} />
          </li>
        ))}
      </ul>
    </div>
  )
}
