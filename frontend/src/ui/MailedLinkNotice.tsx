import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import { ErrorWithRetry } from './ErrorWithRetry'
import { focusUnmoved } from './focusUnmoved'
import styles from './MailedLinkNotice.module.css'
import { Panel } from './Panel'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'

// What "Send again" came to. A failure carries its translated message. `retryable` adds a
// "Try again" button to the error; without it the message is a plain alert (a rate limit).
// `final`: sending again cannot work any more, so "Send again" is removed (a deactivated
// account); focus goes to "Close".
export type SendAgainResult =
  | { ok: true }
  | { ok: false; message: string; retryable: boolean; final?: boolean }

type Running = 'send' | 'retry'

// The notice of a link that was sent by mail, in the place of the issued-link box: where the
// link went, "Send again" and "Close". The owner supplies `onSendAgain`; without it there is no
// "Send again" (nothing to repeat it for); it answers `undefined` when the press came to nothing,
// and must not reject (a rejection ends like `undefined`). `sendDisabled`: the owner has another
// request running, so "Send again" waits. `actions` are extra buttons between the two; a final
// failure removes them too (the account takes no other action).
// The notice owns the state of "Send again": busy, the error and the "sent again" line. The
// region that announces the notice itself is the owner's (a region must exist before its text).
export function MailedLinkNotice({
  email,
  onClose,
  onSendAgain,
  sendDisabled,
  actions,
}: {
  email: string
  onClose: () => void
  onSendAgain?: () => Promise<SendAgainResult | undefined>
  sendDisabled?: boolean
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  const [running, setRunning] = useState<Running>()
  const [sent, setSent] = useState(false)
  const [failure, setFailure] =
    useState<Extract<SendAgainResult, { ok: false }>>()
  const runningRef = useRef(false)
  const mounted = useRef(false)
  // Set when a request ends and focus may have to go back; read once the buttons are enabled.
  const refocus = useRef(false)
  const sendButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // A native-disabled button can lose focus: when the request ends, focus goes back to "Send
  // again" (or "Close" when it is gone) unless the person moved it to another control.
  useEffect(() => {
    if (running !== undefined || !refocus.current) return
    refocus.current = false
    const target = sendButton.current ?? closeButton.current
    if (target && focusUnmoved(target)) target.focus()
  }, [running])

  async function send(from: Running) {
    if (!onSendAgain || runningRef.current) return
    runningRef.current = true
    // The success line and the error go first, so a repeated one is announced again. A retry
    // keeps its error: its "Try again" stays on screen and keeps focus until the answer.
    setSent(false)
    if (from === 'send') setFailure(undefined)
    setRunning(from)
    let result: SendAgainResult | undefined
    try {
      result = await onSendAgain()
    } catch {
      // The owner broke its contract: end as for a press that came to nothing.
      result = undefined
    } finally {
      runningRef.current = false
    }
    if (!mounted.current) return
    refocus.current = true
    if (result === undefined) {
      // The owner did not run it (its row is busy): nothing came of the press.
    } else if (result.ok) {
      setFailure(undefined)
      setSent(true)
    } else {
      setFailure(result)
    }
    setRunning(undefined)
  }

  const canSend = onSendAgain !== undefined && !failure?.final
  const error = failure ? (
    failure.retryable ? (
      <ErrorWithRetry
        message={failure.message}
        retryVariant="secondary"
        busy={running === 'retry'}
        disabled={sendDisabled && running !== 'retry'}
        onRetry={() => void send('retry')}
      />
    ) : (
      <StatusMessage tone="danger">{failure.message}</StatusMessage>
    )
  ) : null

  return (
    <Panel>
      <Text tone="body" wrap>
        {t('mailedLink.text', { email })}
      </Text>
      <ButtonRow flush>
        {canSend ? (
          <Button
            ref={sendButton}
            variant="secondary"
            busy={running === 'send'}
            busyLabel={t('mailedLink.sending')}
            disabled={sendDisabled || running === 'retry'}
            onClick={() => void send('send')}
          >
            {t('mailedLink.sendAgain')}
          </Button>
        ) : null}
        {failure?.final ? null : actions}
        <Button ref={closeButton} variant="secondary" onClick={onClose}>
          {t('mailedLink.close')}
        </Button>
      </ButtonRow>
      <StatusMessage tone="success">
        {sent ? t('mailedLink.sentAgain') : null}
      </StatusMessage>
      {error ? <div className={styles.error}>{error}</div> : null}
    </Panel>
  )
}
