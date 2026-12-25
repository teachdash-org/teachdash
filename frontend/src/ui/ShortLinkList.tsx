import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { icons, type IconName } from './icons'
import styles from './ShortLinkList.module.css'

// A short list on the page background (the student's home): a full-width band below 64rem.
export function ShortLinkList({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <ul className={styles.list} aria-label={label}>
      {children}
    </ul>
  )
}

// A row that is a link: its visible title is its accessible name.
export function ShortLinkItem({
  to,
  state,
  children,
}: {
  to: string
  state?: unknown
  children: ReactNode
}) {
  return (
    <li className={styles.item}>
      <Link to={to} state={state} className={`${styles.row} ${styles.link}`}>
        <span className={styles.name}>{children}</span>
      </Link>
    </li>
  )
}

// A row with a name, an icon slot before it (empty keeps the names aligned) and a state word
// at the end. `muted` is for a closed row; it is never colour alone. With `to` the whole row
// is one link (an open lesson): the name in the link colour, the state word inside it, so the
// accessible name reads "Greetings Open"; `state` is the router state the link passes on.
export function ShortLinkStatusRow({
  icon,
  muted,
  state,
  to,
  linkState,
  counts,
  children,
}: {
  icon?: IconName
  muted?: boolean
  state: string
  to?: string
  linkState?: unknown
  // The counts line under the link row, inside the same item (an open lesson).
  counts?: ReactNode
  children: ReactNode
}) {
  const Icon = icon ? icons[icon] : undefined
  const parts = (
    <>
      <span className={styles.slot}>{Icon ? <Icon /> : null}</span>
      <span className={styles.name}>{children}</span>
      {/* The space is not drawn (flex items); it separates the words of the link's name. */}
      {to === undefined ? null : ' '}
      <span className={styles.state}>{state}</span>
    </>
  )
  if (to !== undefined) {
    return (
      <li className={styles.item}>
        <Link
          to={to}
          state={linkState}
          className={`${styles.row} ${styles.link}`}
        >
          {parts}
        </Link>
        {counts ? <div className={styles.counts}>{counts}</div> : null}
      </li>
    )
  }
  return (
    <li className={styles.item}>
      <div className={muted ? `${styles.row} ${styles.muted}` : styles.row}>
        {parts}
      </div>
    </li>
  )
}

// A homework: title, course and due line stacked, its status at the end. The title is the
// link, named by the title alone; its hit area is the whole row.
// `overdue` sets the due line apart by weight; the words say it.
export function ShortLinkHomeworkRow({
  to,
  title,
  course,
  due,
  overdue,
  status,
}: {
  to: string
  title: string
  course: string
  due?: string
  overdue?: boolean
  status: ReactNode
}) {
  return (
    <li className={styles.item}>
      <div className={`${styles.row} ${styles.homework}`}>
        <span className={`${styles.name} ${styles.lines}`}>
          <span className={styles.title}>
            <Link to={to} className={styles.titleLink}>
              {title}
            </Link>
          </span>
          <span className={styles.meta}>{course}</span>
          {due === undefined ? null : (
            <span className={overdue ? styles.overdue : styles.meta}>
              {due}
            </span>
          )}
        </span>
        {status}
      </div>
    </li>
  )
}
