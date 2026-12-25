import styles from './InlineAnswerInput.module.css'

// A short input standing inside a line of text: a gap of the student preview and, later, of
// the homework (design-code.md, Homework). At least `--answer-width` wide, growing with the
// typed text to the line, and `--control-height` high.
// It holds what is typed in its own state of the caller; nothing is sent. Spell checking and
// autocorrect are off, since a red squiggle or a corrected word would reveal or change an
// answer; a gap answer is not personal data, so it takes no autocomplete token.
export function InlineAnswerInput({
  label,
  labelledBy,
  id,
  inputMode,
  tabularNumbers,
  value,
  onChange,
  lang,
  disabled,
  invalid,
  describedBy,
  lineStart,
  mark,
}: {
  // The accessible name, for example "Gap 1". Not given when `labelledBy` names the input.
  label?: string
  // The ids of the elements that name the input (`aria-labelledby`), in place of `label`.
  labelledBy?: string
  // The id of the input, for a `<label for>`.
  id?: string
  // The keyboard a phone opens (`inputmode`).
  inputMode?: 'text' | 'decimal'
  // Sets the digits to one width (`font-variant-numeric: tabular-nums`), for numbers.
  tabularNumbers?: boolean
  value: string
  onChange: (value: string) => void
  // The language of the answer (the course language).
  lang?: string
  disabled?: boolean
  // The strong danger border (it moves no text) and `aria-invalid`.
  invalid?: boolean
  // The id of the message that describes the input (`aria-describedby`).
  describedBy?: string
  // The input starts the text or a line: no start margin.
  lineStart?: boolean
  // The look of a checked answer: a success or danger border and fill.
  mark?: 'correct' | 'wrong'
}) {
  return (
    <input
      type="text"
      id={id}
      className={[
        styles.input,
        invalid ? styles.invalid : '',
        tabularNumbers ? styles.tabular : '',
        lineStart ? styles.lineStart : '',
        mark ? styles[mark] : '',
      ]
        .filter(Boolean)
        .join(' ')}
      inputMode={inputMode}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      value={value}
      lang={lang}
      disabled={disabled}
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}
