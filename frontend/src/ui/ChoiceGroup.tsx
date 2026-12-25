import type { ReactNode } from 'react'
import styles from './ChoiceGroup.module.css'

// A named group of radios or checkboxes: a fieldset with its legend as the label of the group.
export function ChoiceGroup({
  legend,
  children,
}: {
  legend: string
  children: ReactNode
}) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.choices}>{children}</div>
    </fieldset>
  )
}

// A muted line under one choice, such as why it is disabled: the input names it in
// `describedBy`.
export function ChoiceHint({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className={styles.hint}>
      {children}
    </p>
  )
}
