import type { ReactNode } from 'react'
import styles from './StateList.module.css'

// Names with a state each, in a scroll area of its own with a bounded height, so what follows
// it (a dialog's buttons) stays in view. The area is a named tab stop: the arrow keys scroll it.
// `ownScroll={false}` leaves both to what holds the list.
export function StateList({
  label,
  items,
  ownScroll = true,
}: {
  label: string
  // `detail` is a block of its own under the name and the state, over the whole row.
  items: { key: string; name: string; state: ReactNode; detail?: ReactNode }[]
  // False where what holds the list scrolls and is the tab stop itself.
  ownScroll?: boolean
}) {
  return (
    // `role`: Safari drops the list semantics of a list without markers.
    <ul
      className={ownScroll ? styles.list : `${styles.list} ${styles.unbounded}`}
      role="list"
      aria-label={label}
      tabIndex={ownScroll ? 0 : undefined}
    >
      {items.map((item) => (
        <li
          key={item.key}
          className={
            item.detail ? `${styles.item} ${styles.detailed}` : styles.item
          }
        >
          <span className={styles.name}>{item.name}</span>
          <span className={styles.state}>{item.state}</span>
          {item.detail ? (
            <div className={styles.detail}>{item.detail}</div>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
