import styles from './PlainText.module.css'

// An item text shown as plain text: the string is a text node, never markup (no Markdown, no
// formula, no link), in the content language, and a long unbroken word wraps. The one place the
// Views show a text of the teacher's, so the formulas of #235 are added here.
export function PlainText({
  text,
  lang,
  'data-translate': mark,
}: {
  text: string
  lang?: string
  // Set by a `Translatable` around it, never by itself: it also shows joined values.
  'data-translate'?: string
}) {
  return (
    <span className={styles.text} lang={lang} data-translate={mark}>
      {text}
    </span>
  )
}
