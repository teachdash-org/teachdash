import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { hintToSend } from '../items/hintToSend'
import { Button } from './Button'
import styles from './HintPreview.module.css'

// What the attempts and the hint add to the preview box of a saved item (web-content-items
// R32), under the type's view: "Attempt 1 of N" and "Show hint", which puts the hint in its
// place. Both follow the typed values, and nothing is sent. The line and the button are UI
// text; the hint is content, in the box's language. A blank hint shows the button again when
// text returns, and another item is another instance.
export function HintPreview({
  hint,
  maxAttempts,
}: {
  // As typed.
  hint: string
  // `null` for no limit, and for a type that has no attempts.
  maxAttempts: number | null
}) {
  const { t, i18n } = useTranslation()
  const [shown, setShown] = useState(false)
  const text = useRef<HTMLParagraphElement>(null)
  const blank = hintToSend(hint) === null
  if (blank && shown) setShown(false)

  // The button goes with the press, so its focus moves to the text.
  function show() {
    flushSync(() => setShown(true))
    text.current?.focus()
  }

  if (blank && maxAttempts === null) return null
  return (
    <div className={styles.extras}>
      {maxAttempts === null ? null : (
        <p className={styles.attempt} lang={i18n.language}>
          {t('items.answering.attempt', { n: 1, max: maxAttempts })}
        </p>
      )}
      {blank ? null : shown ? (
        <p ref={text} className={styles.hint} tabIndex={-1}>
          {hint}
        </p>
      ) : (
        <div lang={i18n.language}>
          <Button variant="secondary" onClick={show}>
            {t('items.answering.showHint')}
          </Button>
        </div>
      )}
    </div>
  )
}
