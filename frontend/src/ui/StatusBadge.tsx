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
  // Without one the words alone say the status (no icon of the table fits).
  icon?: IconName
  wrapLabelOnNarrow?: boolean
  // Puts the text of the badge on the baseline of the line it stands on.
  alignBaseline?: boolean
  children: ReactNode
}) {
  const Icon = icon ? icons[icon] : undefined
  const classes = [styles.badge, styles[tone]]
  if (wrapLabelOnNarrow) classes.push(styles.wrapLabelOnNarrow)
  if (alignBaseline) classes.push(styles.alignBaseline)
  return (
    <span className={classes.join(' ')}>
      {Icon ? <Icon size="small" /> : null}
      {wrapLabelOnNarrow ? (
        <span className={styles.label}>{children}</span>
      ) : (
        children
      )}
    </span>
  )
}
