import type { Ref } from 'react'
import styles from './Choice.module.css'

type InputProps = {
  type: 'radio' | 'checkbox'
  checked: boolean
  onChange: (checked: boolean) => void
  // The radios of one group share a `name`; a checkbox needs none.
  name?: string
  inputRef?: Ref<HTMLInputElement>
  // The id of a message that describes the control.
  describedBy?: string
  // Marks the input `aria-invalid="true"`; false or absent leaves the attribute off. It has no
  // style of its own: the message of the row carries the look.
  invalid?: boolean
  disabled?: boolean
}

// The bare form: the native radio or checkbox in its look (the box size, the accent), with no
// label, for a row that is itself the label (the View's rows; a label cannot hold a label).
export function ChoiceInput({
  type,
  checked,
  onChange,
  name,
  inputRef,
  describedBy,
  invalid,
  ariaLabel,
  disabled,
}: InputProps & { ariaLabel?: string }) {
  return (
    <input
      ref={inputRef}
      type={type}
      className={styles.input}
      name={name}
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      onChange={(event) => onChange(event.target.checked)}
    />
  )
}

// The labelled form: a label of `--row-action-size` holding the native input, one hit target.
// The name is the visible `children` text beside the box, or `ariaLabel` when the box stands
// alone (a column of marks named by a heading row). `lang` marks the text as content.
export function Choice({
  children,
  ariaLabel,
  lang,
  ...input
}: InputProps & {
  children?: string
  ariaLabel?: string
  lang?: string
}) {
  const withText = children !== undefined && children !== ''
  return (
    <label
      className={`${styles.label} ${withText ? '' : styles['bare-label']}`}
    >
      <ChoiceInput {...input} ariaLabel={withText ? undefined : ariaLabel} />
      {withText ? (
        <span className={styles.text} lang={lang}>
          {children}
        </span>
      ) : null}
    </label>
  )
}
