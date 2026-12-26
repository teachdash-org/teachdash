import type { ReactNode } from 'react'
import styles from './LessonItem.module.css'
import { Translatable } from './Translatable'
import { ITEM_ATTRIBUTE } from './translateContext'

// One item of a lesson part: its title as an h3 when it has one, then what the item shows.
export function LessonItem({
  title,
  translateItem,
  extra,
  children,
}: {
  title: string | null
  // The item id, where the item's text is offered for translation.
  translateItem?: string
  // A block of the page's own about the item, after the title and not part of the item's text.
  extra?: ReactNode
  children: ReactNode
}) {
  return (
    <div className={styles.item} {...{ [ITEM_ATTRIBUTE]: translateItem }}>
      {title === null ? null : (
        <Translatable>
          <h3 className={styles.title}>{title}</h3>
        </Translatable>
      )}
      {extra}
      {children}
    </div>
  )
}
