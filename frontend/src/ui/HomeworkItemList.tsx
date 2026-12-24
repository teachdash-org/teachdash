import { useId, type ReactNode } from 'react'
import styles from './HomeworkItemList.module.css'

export type HomeworkItemRow = {
  id: string
  name: ReactNode
  lesson: ReactNode
  // What will happen to the item; announced when it appears.
  notice?: string
  action: ReactNode
}

// The numbered items of a homework in the edit dialog, each with its row's control at the end.
export function HomeworkItemList({
  label,
  items,
  note,
}: {
  label: string
  items: HomeworkItemRow[]
  // A line under the list that a control names in `aria-describedby`.
  note?: { id: string; text: string }
}) {
  const labelId = useId()
  return (
    <div className={styles.section}>
      <h3 id={labelId} className={styles.label}>
        {label}
      </h3>
      <ol aria-labelledby={labelId} className={styles.list}>
        {items.map((item) => (
          <li key={item.id} className={styles.item}>
            <div className={styles.row}>
              <div className={styles.text}>
                <div>{item.name}</div>
                <div className={styles.muted}>{item.lesson}</div>
                {/* Always in the page, so that the notice is announced. */}
                <div role="status" className={styles.muted}>
                  {item.notice}
                </div>
              </div>
              {item.action}
            </div>
          </li>
        ))}
      </ol>
      {note ? (
        <p id={note.id} className={`${styles.muted} ${styles.note}`}>
          {note.text}
        </p>
      ) : null}
    </div>
  )
}
