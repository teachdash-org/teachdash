import type { MouseEvent, PointerEvent, ReactNode, Ref } from 'react'
import { Link } from 'react-router'
import buttonStyles from './Button.module.css'
import styles from './ButtonLink.module.css'
import { icons, type IconName } from './icons'

// A link in the look of the quiet Button (icon and word, `--control-height`, the hover fill
// under `@media (hover: hover)`, the global focus ring). It is a real `a`, so a modified or
// middle click opens a new tab; the caller's `onClick` must not intercept those. `muted` takes
// the muted look of the Button instead (muted text, the text colour on hover): for a secondary
// action beside a plain title. `rowAction` takes the look of a row action of `Button`, with the
// label wrapped as `Button` wraps it, so it lines up with the buttons beside it.
export function ButtonLink({
  to,
  state,
  children,
  icon,
  ariaLabel,
  muted,
  rowAction,
  onClick,
  onPointerDown,
  ref,
}: {
  to: string
  state?: unknown
  children: ReactNode
  icon?: IconName
  ariaLabel?: string
  muted?: boolean
  rowAction?: boolean
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
  onPointerDown?: (event: PointerEvent<HTMLAnchorElement>) => void
  ref?: Ref<HTMLAnchorElement>
}) {
  const Icon = icon ? icons[icon] : null
  const classes = [
    buttonStyles.button,
    muted ? buttonStyles.muted : buttonStyles.quiet,
    styles.link,
  ]
  if (Icon) classes.push(buttonStyles.withIcon)
  if (rowAction) classes.push(buttonStyles.rowAction)
  return (
    <Link
      ref={ref}
      to={to}
      state={state}
      className={classes.join(' ')}
      aria-label={ariaLabel}
      onClick={onClick}
      onPointerDown={onPointerDown}
    >
      {Icon && <Icon />}
      {rowAction ? (
        <span className={buttonStyles.labels}>
          <span className={buttonStyles.label}>{children}</span>
        </span>
      ) : (
        children
      )}
    </Link>
  )
}
