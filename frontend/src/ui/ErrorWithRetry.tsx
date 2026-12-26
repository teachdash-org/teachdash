import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import styles from './ErrorWithRetry.module.css'
import { StatusMessage } from './StatusMessage'

export function ErrorWithRetry({
  message,
  onRetry,
  retryVariant = 'primary',
  busy,
  retryRef,
  retryLabel,
  retryName,
  disabled,
  invalid,
  describedBy,
  spaced,
  compact,
  secondAction,
}: {
  message: string
  onRetry: () => void
  retryVariant?: 'primary' | 'secondary'
  // A retry is pending: the error and the button stay, the button keeps its label and focus, is
  // aria-disabled (not native disabled, which drops focus to <body>) and ignores presses.
  busy?: boolean
  // For a page that puts focus back on the button after a failed retry.
  retryRef?: Ref<HTMLButtonElement>
  // A button that is not "Try again" (the "Reload" of a changed item).
  retryLabel?: string
  // The button's accessible name, where the page has several such buttons; it starts with
  // the visible words.
  retryName?: string
  // The button is natively disabled (a caller whose page is busy with another request).
  disabled?: boolean
  // The retry is the control a failed check marks (the answer frame focuses it).
  invalid?: boolean
  describedBy?: string
  // Content follows in the same column: the box keeps a block's distance from it.
  spaced?: boolean
  // Inside a row of details: the button keeps only a group's distance from its banner.
  compact?: boolean
  // A second button, in one row with the retry.
  secondAction?: ReactNode
}) {
  const { t } = useTranslation()
  const retry = (
    <Button
      ref={retryRef}
      ariaLabel={retryName}
      disabled={disabled}
      ariaInvalid={invalid}
      ariaDescribedBy={describedBy}
      {...(retryVariant === 'secondary'
        ? { variant: 'secondary' as const, ariaDisabled: busy }
        : { variant: 'primary' as const })}
      // Safari takes focus off a button the mouse presses: a pending one keeps it.
      onMouseDown={(event) => {
        if (busy) event.preventDefault()
      }}
      onClick={(event) => {
        if (busy) return
        // Safari leaves focus on <body> (or a dialog frame) after a mouse press: take it,
        // so the retry starts from the button. Focus on another control stays there.
        const active = document.activeElement
        if (!active || active.contains(event.currentTarget)) {
          event.currentTarget.focus()
        }
        onRetry()
      }}
    >
      {retryLabel ?? t('ui.tryAgain')}
    </Button>
  )
  const classes = [styles.box]
  if (spaced) classes.push(styles.spaced)
  if (compact) classes.push(styles.compact)
  return (
    <div className={classes.join(' ')}>
      <StatusMessage tone="danger">{message}</StatusMessage>
      {secondAction ? (
        <ButtonRow flush>
          {retry}
          {secondAction}
        </ButtonRow>
      ) : (
        retry
      )}
    </div>
  )
}
