import type { ReactNode, Ref } from 'react'
import { Button } from './Button'
import buttonStyles from './Button.module.css'
import { ButtonRow } from './ButtonRow'
import styles from './FollowActions.module.css'
import { StatusBadge } from './StatusBadge'
import { StatusMessage } from './StatusMessage'

// `write` is the caller's own: it is given back to `onPress` with the pressed element.
export type FollowButton<Write> = {
  label: string
  // The accessible name, which contains the visible words.
  name?: string
  busyLabel: string
  busy: boolean
  // A press would change nothing.
  noop?: boolean
  write: Write
}

type Press<Write> = (write: Write, button: HTMLButtonElement) => void

// The row of one follow button: under a part's heading or before an item's block, with the
// mark of the current place beside the button and a failed press's alert under it.
export function FollowActions<Write>({
  kind,
  button,
  badge,
  error,
  onPress,
}: {
  kind: 'part' | 'item'
  button: FollowButton<Write>
  // The mark's words; null while the place is not marked.
  badge: string | null
  error: string | null
  onPress: Press<Write>
}) {
  return (
    <div className={styles[kind]}>
      <div className={styles.row}>
        <span className={`${buttonStyles.startEdge} ${styles.action}`}>
          <Button
            variant="quiet"
            ariaLabel={button.name}
            ariaDisabled={button.noop}
            busy={button.busy}
            busyLabel={button.busyLabel}
            onClick={(event) => {
              if (!button.noop) {
                onPress(button.write, event.currentTarget)
              }
            }}
          >
            {button.label}
          </Button>
        </span>
        {badge === null ? null : (
          <StatusBadge tone="neutral" icon="info">
            {badge}
          </StatusBadge>
        )}
      </div>
      <FollowError message={error} />
    </div>
  )
}

// A hidden part's row: its mark where the follow button would stand, and the alert of a
// press that found the part hidden.
export function FollowHidden({
  id,
  mark,
  error,
}: {
  // What describes the part's heading.
  id: string
  mark: string
  error: string | null
}) {
  return (
    <div className={styles.part}>
      <div id={id} className={styles.row}>
        <StatusBadge tone="neutral">{mark}</StatusBadge>
      </div>
      <FollowError message={error} />
    </div>
  )
}

// The head's buttons, "Clear" before the given ones while it has something to clear.
export function FollowHead<Write>({
  clear,
  clearElement,
  error,
  onPress,
  children,
}: {
  clear: FollowButton<Write> | null
  // Given the "Clear" button's element.
  clearElement: Ref<HTMLButtonElement>
  error: string | null
  onPress: Press<Write>
  children: ReactNode
}) {
  return (
    <>
      <ButtonRow flush>
        {clear ? (
          <Button
            ref={clearElement}
            variant="secondary"
            busy={clear.busy}
            busyLabel={clear.busyLabel}
            onClick={(event) => onPress(clear.write, event.currentTarget)}
          >
            {clear.label}
          </Button>
        ) : null}
        {children}
      </ButtonRow>
      <FollowError message={error} />
    </>
  )
}

function FollowError({ message }: { message: string | null }) {
  return message === null ? null : (
    <div className={styles.error}>
      <StatusMessage tone="danger">{message}</StatusMessage>
    </div>
  )
}
