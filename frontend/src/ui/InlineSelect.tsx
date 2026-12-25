import { ChevDownIcon } from './icons'
import styles from './InlineSelect.module.css'

// A native select standing inside a line of text: a gap of the dropdown item. The wrapper is a
// `<span>`, valid inside a `<p>`. The empty first option (`placeholder`, "Choose") is always
// selectable; the others carry their index in `options` as the value, in the given order. It
// holds nothing itself: the caller keeps the picked value ("" or an index) and nothing is sent.
export function InlineSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  lang,
  placeholderLang,
  disabled,
  invalid,
  mark,
  describedBy,
  lineStart,
}: {
  // The accessible name, for example "Gap 1".
  label: string
  // "" for the empty option, else the index of the picked option as a string.
  value: string
  onChange: (value: string) => void
  options: string[]
  // The text of the empty option (UI text).
  placeholder: string
  // The language of the options (the course language).
  lang?: string
  // The language of the empty option (the UI language).
  placeholderLang?: string
  // Native disabled: dimmed with its chevron, no hover.
  disabled?: boolean
  // The strong danger border and `aria-invalid`; the padding gives the width back so nothing moves.
  invalid?: boolean
  // The look of a checked gap.
  mark?: 'correct' | 'wrong'
  // The id of the message or of the mark's description.
  describedBy?: string
  // The select starts the text or a line: no start margin.
  lineStart?: boolean
}) {
  return (
    <span
      className={[
        styles.wrap,
        disabled ? styles.disabled : '',
        lineStart ? styles.lineStart : '',
        mark ? styles.marked : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <select
        className={[
          styles.select,
          invalid ? styles.invalid : '',
          mark ? styles[mark] : '',
        ]
          .filter(Boolean)
          .join(' ')}
        disabled={disabled}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        aria-label={label}
        value={value}
        lang={lang}
        onChange={(event) => onChange(event.target.value)}
        // Chromium submits the form on the keypress of Enter in a closed select; only the
        // button sends (web-item-dropdown R5-S2). The keydown stays untouched (R3-S6).
        onKeyPress={(event) => {
          if (event.key === 'Enter') event.preventDefault()
        }}
      >
        <option value="" lang={placeholderLang}>
          {placeholder}
        </option>
        {options.map((option, index) => (
          <option key={index} value={String(index)}>
            {option}
          </option>
        ))}
      </select>
      <span className={styles.arrow} aria-hidden="true">
        <ChevDownIcon />
      </span>
    </span>
  )
}
