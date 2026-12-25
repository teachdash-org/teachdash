import { use } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { PlainText } from '../PlainText'
import type { ViewProps } from '../registry'
import { WordlistActions } from './actions'
import type { Word } from './Editor'
import styles from './View.module.css'

export type WordlistContent = { translationLanguage: string; words: Word[] }

// The View of a word list: the translation language and the words in stored order, each with
// its translation, as plain text. The student's page also gets the add buttons; they send
// nothing yet (web-item-wordlist R3 is not built).
export function WordlistView({
  content,
  lang,
}: ViewProps<WordlistContent, unknown>) {
  const { t, i18n } = useTranslation()
  const actions = use(WordlistActions)
  const ui = i18n.resolvedLanguage ?? i18n.language
  const words = Array.isArray(content?.words) ? content.words : []
  const language = content?.translationLanguage ?? ''

  if (words.length === 0) {
    return (
      <p className={styles.muted} lang={ui}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  return (
    <div className={styles.view}>
      {language === '' && !actions ? null : (
        <div className={styles.header} lang={ui}>
          {language === '' ? null : (
            <p className={styles.muted}>
              {t('items.wordlist.view.translation', {
                language: t(`languages.${language}`, {
                  defaultValue: language,
                }),
              })}
            </p>
          )}
          {actions ? (
            <div className={styles.addAll}>
              <Button variant="secondary">
                {t('items.wordlist.view.addAll')}
              </Button>
            </div>
          ) : null}
        </div>
      )}
      <ul className={actions ? styles.wordsWithActions : styles.words}>
        {words.map((row, index) => (
          <li key={index} className={styles.row}>
            <span className={styles.word}>
              <PlainText text={row.word} lang={lang || undefined} />
            </span>
            <span className={styles.translation}>
              <PlainText text={row.translation} lang={language || undefined} />
            </span>
            {actions ? (
              <div className={styles.action} lang={ui}>
                <Button
                  variant="quiet"
                  icon="plus"
                  ariaLabel={t('items.wordlist.view.addName', {
                    word: row.word,
                  })}
                >
                  {t('items.wordlist.view.add')}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
