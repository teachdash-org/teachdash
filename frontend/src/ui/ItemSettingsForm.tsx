import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { CheckIcon } from './icons'
import { Select } from './Select'
import { TextArea } from './TextArea'
import styles from './ItemSettingsForm.module.css'

// The two settings of the open item as their form shows them; the page keeps and saves them
// (`pages/useItemSettings`).
export type EditorSettings = {
  // `null` is "No limit".
  maxAttempts: number | null
  hint: string
  // The stored limit: one outside 1 to 10 stays among the options.
  storedMaxAttempts: number | null
  // The item takes no limit now (web-item-test R7): no select and no attempt line.
  hidden?: boolean
  onMaxAttempts: (maxAttempts: number | null) => void
  onHint: (hint: string) => void
  // The save of these settings is in flight.
  saving: boolean
  note?: 'saved' | 'unsaved'
  // i18n keys of the messages under the fields, so a language switch translates them again.
  errors: { maxAttempts?: string; hint?: string }
  limitRef: RefObject<HTMLSelectElement | null>
  hintRef: RefObject<HTMLTextAreaElement | null>
}

const LIMITS = Array.from({ length: 10 }, (_, index) => index + 1)

// The form of the number of attempts and the hint of a saved item (web-content-items R25),
// after the item's form: its own submit button and note, and no `<footer>`. The select is for
// a type checked automatically, while the item takes a limit (`hidden`). An item that no longer exists (`gone`) keeps the fields, so the
// text can be copied, with no button and no note, and the form sends nothing. The note is plain
// text on a line that is there without it, so nothing moves when it comes or goes (R29-S6).
export function ItemSettingsForm({
  settings,
  autoChecked,
  lang,
  gone,
  onSave,
}: {
  settings: EditorSettings
  autoChecked: boolean
  // The content language, for the hint.
  lang: string
  gone: boolean
  onSave?: (form: HTMLFormElement) => void
}) {
  const { t } = useTranslation()
  const { maxAttempts, storedMaxAttempts, errors } = settings
  const outside = [storedMaxAttempts, maxAttempts].filter(
    (value): value is number => value !== null && !LIMITS.includes(value),
  )
  const options = ['', ...[...new Set([...LIMITS, ...outside])].map(String)]
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!gone) onSave?.(event.currentTarget)
      }}
      // Chromium on macOS submits the form on the keypress of Enter in a closed select; only
      // the button sends (R29-S3). The price: where Chromium opens the list on that keypress
      // (Linux), it does not open here; Space still opens it. The keydown
      // stays untouched.
      onKeyPress={(event) => {
        if (
          event.key === 'Enter' &&
          event.target instanceof HTMLSelectElement
        ) {
          event.preventDefault()
        }
      }}
    >
      <h3 className={styles.heading}>
        {t(
          autoChecked
            ? 'items.answering.heading'
            : 'items.answering.headingHint',
        )}
      </h3>
      <div className={styles.fields}>
        {autoChecked ? (
          <Select
            label={t('items.answering.attempts')}
            value={maxAttempts === null ? '' : String(maxAttempts)}
            onChange={(value) =>
              settings.onMaxAttempts(value === '' ? null : Number(value))
            }
            options={options}
            labels={{ '': t('items.answering.noLimit') }}
            hint={t('items.answering.attemptsHelp')}
            error={errors.maxAttempts && t(errors.maxAttempts)}
            inputRef={settings.limitRef}
            flush
          />
        ) : null}
        <TextArea
          label={t('items.answering.hint')}
          value={settings.hint}
          onChange={settings.onHint}
          rows={3}
          lang={lang}
          hint={t('items.answering.hintHelp')}
          error={errors.hint && t(errors.hint)}
          textareaRef={settings.hintRef}
          flush
        />
      </div>
      {gone ? null : (
        <div className={styles.actions}>
          <Button
            type="submit"
            variant="secondary"
            busy={settings.saving}
            busyLabel={t('items.editor.saving')}
          >
            {t(
              autoChecked ? 'items.answering.save' : 'items.answering.saveHint',
            )}
          </Button>
          <p className={styles.note}>
            {settings.note === 'unsaved' ? (
              t('items.editor.note.unsaved')
            ) : settings.note === 'saved' ? (
              <>
                <CheckIcon size="small" />
                {t('items.editor.note.saved')}
              </>
            ) : null}
          </p>
        </div>
      )}
    </form>
  )
}
