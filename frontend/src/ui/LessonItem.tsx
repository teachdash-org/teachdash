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
      {extra}
      {title === null ? null : (
        <Translatable>
          <h3 className={styles.title}>{title}</h3>
        </Translatable>
      )}
      {children}
    </div>
  )
}
