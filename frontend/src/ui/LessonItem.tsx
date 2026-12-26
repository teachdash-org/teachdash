import type { ReactNode } from 'react'
import styles from './LessonItem.module.css'
import { Translatable } from './Translatable'
import { ITEM_ATTRIBUTE } from './translateContext'

// One item of a lesson part: its title as an h3 when it has one, then what the item shows.
export function LessonItem({
  title,
  translateItem,
  anchorId,
  current,
  groupName,
  badge,
  extra,
  children,
}: {
  title: string | null
  // The item id, where the item's text is offered for translation.
  translateItem?: string
  // Makes the block a focus target a page can scroll to.
  anchorId?: string
  // Marks the block as the current place.
  current?: boolean
  // Makes the block a group of this name.
  groupName?: string
  // Before the title and not part of the item's translated text.
  badge?: ReactNode
  // A block of the page's own about the item, after the title and not part of the item's text.
  extra?: ReactNode
  children: ReactNode
}) {
  return (
    <div
      id={anchorId}
      tabIndex={anchorId ? -1 : undefined}
      role={groupName ? 'group' : undefined}
      aria-label={groupName}
      aria-current={current ? 'true' : undefined}
      className={anchorId ? `${styles.item} ${styles.anchor}` : styles.item}
      {...{ [ITEM_ATTRIBUTE]: translateItem }}
    >
      {badge}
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
