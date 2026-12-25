import type { ReactNode } from 'react'
import type { StatusTone } from './StatusMessage'
import styles from './StatusBadge.module.css'
import { icons, type IconName } from './icons'

export function StatusBadge({
  tone,
  icon,
  wrapLabelOnNarrow,
  alignBaseline,
  children,
}: {
  tone: StatusTone
  icon: IconName
  wrapLabelOnNarrow?: boolean
  // Puts the text of the badge on the baseline of the line it stands on.
  alignBaseline?: boolean
  children: ReactNode
}) {
  const Icon = icons[icon]
  const classes = [styles.badge, styles[tone]]
  if (wrapLabelOnNarrow) classes.push(styles.wrapLabelOnNarrow)
  if (alignBaseline) classes.push(styles.alignBaseline)
  return (
    <span className={classes.join(' ')}>
      <Icon size="small" />
      {wrapLabelOnNarrow ? (
        <span className={styles.label}>{children}</span>
      ) : (
        children
      )}
    </span>
  )
}
