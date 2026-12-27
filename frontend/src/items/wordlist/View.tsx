import { use } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { ErrorWithRetry } from '../../ui/ErrorWithRetry'
import { StatusBadge } from '../../ui/StatusBadge'
import { StatusMessage } from '../../ui/StatusMessage'
import { Translatable } from '../../ui/Translatable'
import { PlainText } from '../PlainText'
import type { ViewProps } from '../registry'
import type { Word } from './Editor'
import { TermListContext } from './TermListContext'
import { useWordlistAdd, type Target } from './useWordlistAdd'
import styles from './View.module.css'

export type WordlistContent = { translationLanguage: string; words: Word[] }

// The View of a word list: the translation language and the words in stored order, each with
// its translation, as plain text. The student's page also gets the add buttons
// (web-item-wordlist R3). In a course known to have no target language it is a list of terms:
// no language line, and a definition keeps its line breaks (R4).
export function WordlistView({
  content,
  lang,
}: ViewProps<WordlistContent, unknown>) {
  const { t, i18n } = useTranslation()
  const {
    offered,
    marks,
    result,
    failure,
    pending,
    reloading,
    retryButton,
    view,
    run,
    reload,
  } = useWordlistAdd()
  const ui = i18n.resolvedLanguage ?? i18n.language
  const termList = use(TermListContext) === 'terms'
  const words = Array.isArray(content?.words) ? content.words : []
  const language = content?.translationLanguage ?? ''
  // A stored language of a list of terms is never shown as text.
  const named = termList ? '' : language
  // A definition with no stored language is in the course's.
  const translationLang = language || (termList && lang) || undefined
  const listClass = offered ? styles.wordsWithActions : styles.words

  if (words.length === 0) {
    return (
      <p className={styles.muted} lang={ui}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  const allMarked = words.every((row) => marks.has(row.word))
  const busy = (target: Target) =>
    pending !== undefined && !pending.retry && pending.target === target
  // no add starts while another runs, nor while the lesson is being read again
  const held = pending !== undefined || reloading
  const adding = t('items.wordlist.view.adding')
  const added = t('items.wordlist.view.added')
  const summary = result
    ? [
        result.added > 0 &&
          t('items.wordlist.view.resultAdded', { n: result.added }),
        result.skipped > 0 &&
          t('items.wordlist.view.resultSkipped', { n: result.skipped }),
      ]
        .filter(Boolean)
        .join(' ')
    : ''

  return (
    <div className={styles.view} ref={view}>
      {named === '' && !offered ? null : (
        <div className={styles.header} lang={ui}>
          {named === '' ? null : (
            <p className={styles.muted}>
              {t('items.wordlist.view.translation', {
                language: t(`languages.${named}`, {
                  defaultValue: named,
                }),
              })}
            </p>
          )}
          {offered ? (
            <div className={styles.addAll} data-target="all">
              <Button
                variant="secondary"
                busy={busy('all')}
                busyLabel={adding}
                disabled={held}
                ariaDisabled={allMarked}
                onClick={(event) => {
                  if (allMarked) return
                  void run(
                    { words: { all: true }, target: 'all' },
                    event.currentTarget,
                  )
                }}
              >
                {t('items.wordlist.view.addAll')}
              </Button>
            </div>
          ) : null}
        </div>
      )}
      {offered ? (
        // In the page before its text, or the line is not announced.
        <div role="status" className={styles.status} lang={ui}>
          {summary}
        </div>
      ) : null}
      {failure ? (
        <div key={failure.kind} lang={ui}>
          {failure.kind === 'failed' ? (
            <ErrorWithRetry
              message={t(
                termList
                  ? 'items.wordlist.terms.failed'
                  : 'items.wordlist.view.failed',
              )}
              retryVariant="secondary"
              busy={pending?.retry === true}
              retryRef={retryButton}
              onRetry={() => void run(failure.press, retryButton.current, true)}
            />
          ) : failure.kind === 'changed' ? (
            <ErrorWithRetry
              message={t('items.wordlist.view.changed')}
              retryLabel={t('studentLesson.reload')}
              retryVariant="secondary"
              busy={reloading}
              retryRef={retryButton}
              onRetry={reload}
            />
          ) : (
            <StatusMessage tone="danger">
              {failure.kind === 'full'
                ? t('errors.VOCABULARY_LIMIT_REACHED')
                : t('items.wordlist.view.notApplicable')}
            </StatusMessage>
          )}
        </div>
      ) : null}
      <ul className={termList ? `${listClass} ${styles.terms}` : listClass}>
        {words.map((row, index) => (
          <li key={index} className={styles.row}>
            <span className={styles.word}>
              <Translatable>
                <PlainText text={row.word} lang={lang || undefined} />
              </Translatable>
            </span>
            <span
              className={styles.translation}
              data-lines={termList ? '' : undefined}
            >
              <PlainText text={row.translation} lang={translationLang} />
            </span>
            {offered ? (
              <div className={styles.action} lang={ui} data-target={index}>
                {/* The button and the badge share one cell, and the one that is not shown
                    stays hidden in it: marking a row moves no column and no line. */}
                <span
                  className={marks.has(row.word) ? styles.reserve : undefined}
                  aria-hidden={marks.has(row.word) || undefined}
                >
                  <Button
                    variant="quiet"
                    icon="plus"
                    busy={busy(index)}
                    busyLabel={adding}
                    disabled={held}
                    ariaLabel={t('items.wordlist.view.addName', {
                      word: row.word,
                    })}
                    onClick={(event) =>
                      void run(
                        { words: { words: [row.word] }, target: index },
                        event.currentTarget,
                      )
                    }
                  >
                    {t('items.wordlist.view.add')}
                  </Button>
                </span>
                {marks.has(row.word) ? (
                  <span className={styles.mark} tabIndex={-1}>
                    <StatusBadge tone="success" icon="check">
                      {added}
                    </StatusBadge>
                  </span>
                ) : (
                  <span
                    className={`${styles.mark} ${styles.reserve}`}
                    aria-hidden="true"
                  >
                    <StatusBadge tone="success" icon="check">
                      <span className={styles.reserveText} data-label={added} />
                    </StatusBadge>
                  </span>
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
