import styles from './FollowMark.module.css'
import { StatusBadge } from './StatusBadge'
import { OWN_UI_ATTRIBUTE } from './translateContext'

// The mark of the teacher's place on a student's page. Its styles also draw the highlight of
// the block that holds it: an item's block, or a part's heading with this mark after it.
export function FollowMark({
  kind,
  children,
}: {
  kind: 'part' | 'item'
  children: string
}) {
  return (
    <div className={styles[kind]} {...{ [OWN_UI_ATTRIBUTE]: true }}>
      <StatusBadge tone="neutral" icon="info">
        {children}
      </StatusBadge>
    </div>
  )
}
