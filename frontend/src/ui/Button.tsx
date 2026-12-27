import type { MouseEvent, ReactNode, Ref } from 'react'
import styles from './Button.module.css'
import { icons, type IconName } from './icons'

export function Button({
  children,
  onClick,
  onMouseDown,
  type = 'button',
  variant = 'primary',
  disabled,
  busy,
  busyLabel,
  ariaDisabled,
  reserveLabel,
  icon,
  rowAction,
  fullWidth,
  compact,
  ariaLabel,
  ariaPressed,
  ariaExpanded,
  ariaControls,
  ariaInvalid,
  ariaDescribedBy,
  ref,
}: {
  children: ReactNode
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  onMouseDown?: (event: MouseEvent<HTMLButtonElement>) => void
  type?: 'button' | 'submit'
  variant?:
    'primary' | 'secondary' | 'quiet' | 'dangerText' | 'muted' | 'danger'
  disabled?: boolean
  // A request is in flight: native disabled, aria-busy and the busy label. Idle and busy,
  // both labels share one grid cell (the other one hidden), so the width does not change.
  busy?: boolean
  busyLabel?: string
  // The label this button shows at other times (a toggle's other word). It shares one
  // grid cell with the shown label (hidden, as generated text), so the button keeps the width of the longer.
  // It replaces the reserve of busyLabel; rowAction and the busy state win.
  reserveLabel?: string
  icon?: IconName
  rowAction?: boolean
  fullWidth?: boolean
  // Less side padding from 64rem, for a row that has to fit a narrow pane.
  compact?: boolean
  ariaLabel?: string
  ariaPressed?: boolean
  ariaExpanded?: boolean
  ariaControls?: string
  // A caller whose control is marked by a check: the mark and the id of its message.
  ariaInvalid?: boolean
  // The id of a text that says more about the button, such as why it is disabled.
  ariaDescribedBy?: string
  ref?: Ref<HTMLButtonElement>
} & (
  | {
      // No `variant` is `primary`.
      variant?: 'primary' | 'secondary' | 'quiet' | 'muted'
      // Not natively disabled, so focus stays on the button: dimmed and aria-disabled (no
      // aria-busy); the caller ignores the presses.
      ariaDisabled?: boolean
    }
  | { ariaDisabled?: never }
)) {
  const Icon = icon ? icons[icon] : null
  const showBusyLabel = busy && busyLabel !== undefined
  const reserved = reserveLabel ?? busyLabel
  // A quiet row button that keeps width for its busy label draws its ring and fills on an
  // inner face around the icon and the shown label; the other label stays outside it.
  const faced = variant === 'quiet' && rowAction && Boolean(busyLabel)
  const classes = [styles.button, styles[variant]]
  if (Icon) classes.push(styles.withIcon)
  if (rowAction) classes.push(styles.rowAction)
  if (fullWidth) classes.push(styles.fullWidth)
  if (compact) classes.push(styles.compact)
  // The shown label of the grid branches dims with the aria-disabled button, as the plain one.
  const dimmedLabel = ariaDisabled
    ? `${styles.label} ${styles.dimmed}`
    : styles.label
  return (
    <button
      ref={ref}
      type={type}
      className={classes.join(' ')}
      // An attribute, not a class: the look at rest is that of the other quiet row buttons.
      data-faced={faced ? true : undefined}
      disabled={disabled || busy}
      aria-busy={busy ? true : undefined}
      aria-disabled={ariaDisabled ? true : undefined}
      aria-label={showBusyLabel ? undefined : ariaLabel}
      aria-pressed={ariaPressed}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-invalid={ariaInvalid ? true : undefined}
      aria-describedby={ariaDescribedBy}
      onClick={onClick}
      onMouseDown={onMouseDown}
    >
      {Icon && !faced && <Icon />}
      {faced ? (
        <>
          <span className={styles.face}>
            {Icon && <Icon />}
            <span className={styles.labels}>
              <span className={showBusyLabel ? styles.label : dimmedLabel}>
                {showBusyLabel ? busyLabel : children}
              </span>
            </span>
          </span>
          <span className={styles.ghost} aria-hidden="true">
            {showBusyLabel ? (
              <span className={styles.inactive}>{children}</span>
            ) : (
              <span className={styles.busyReserve} data-label={busyLabel} />
            )}
          </span>
        </>
      ) : showBusyLabel ? (
        <span className={styles.labels}>
          <span className={styles.inactive} aria-hidden="true">
            {children}
          </span>
          <span className={styles.label}>{busyLabel}</span>
        </span>
      ) : rowAction ? (
        <span className={styles.labels}>
          <span className={dimmedLabel}>{children}</span>
          {busyLabel && (
            <span
              aria-hidden="true"
              className={styles.busyReserve}
              data-label={busyLabel}
            />
          )}
        </span>
      ) : reserved !== undefined ? (
        <span className={styles.labels}>
          <span className={dimmedLabel}>{children}</span>
          <span
            aria-hidden="true"
            className={styles.reserve}
            data-label={reserved}
          />
        </span>
      ) : ariaDisabled ? (
        <span className={styles.dimmed}>{children}</span>
      ) : (
        children
      )}
    </button>
  )
}
