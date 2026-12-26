import type { ReactNode } from 'react'
import styles from './DetailList.module.css'

export type Detail = { label: string; value: ReactNode }

// The labelled values of one thing, under its name (an h3, below a section's h2).
export function DetailList({
  title,
  details,
}: {
  title: ReactNode
  details: Detail[]
}) {
  return (
    <div className={styles.box}>
      <h3 className={styles.title}>{title}</h3>
      <dl className={styles.list}>
        {details.map((detail) => (
          <div key={detail.label} className={styles.pair}>
            <dt className={styles.label}>{detail.label}</dt>
            <dd className={styles.value}>{detail.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
