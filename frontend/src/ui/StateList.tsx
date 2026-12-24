import type { ReactNode } from 'react'
import styles from './StateList.module.css'

// Names with a state each, in a scroll area of its own with a bounded height, so what follows
// it (a dialog's buttons) stays in view. The area is a named tab stop: the arrow keys scroll it.
export function StateList({
  label,
  items,
}: {
  label: string
  items: { key: string; name: string; state: ReactNode }[]
}) {
  return (
    // `role`: Safari drops the list semantics of a list without markers.
    <ul className={styles.list} role="list" aria-label={label} tabIndex={0}>
      {items.map((item) => (
        <li key={item.key} className={styles.item}>
          <span className={styles.name}>{item.name}</span>
          <span className={styles.state}>{item.state}</span>
        </li>
      ))}
    </ul>
  )
}
