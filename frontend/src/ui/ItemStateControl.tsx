import {
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import { ErrorWithRetry } from './ErrorWithRetry'
import { answerAnchor } from './itemHeading'
import styles from './ItemStateControl.module.css'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'
import type { ReRead } from './useRowReview'

export type ItemMark = 'done' | 'redo'

// What had happened before a read that failed: the mark was saved, refused because the
// homework left the review, or the item was not found.
type Unread = 'saved' | 'refused' | 'gone'

// The teacher's mark of one item (web-homework R8): "Done" and "Send back" while the homework
// is on review, one request at a time, pending until the re-read it started ends. It stays
// mounted in every status, so that a message outlives the buttons. Focus on a control of it
// that a re-read removes goes to the item's heading, never to <body>.
export function ItemStateControl({
  itemId,
  title,
  open,
  onSet,
  answers,
  reread,
  onPress,
  expectGone,
  onHeld,
  locked = false,
}: {
  itemId: string
  // The numbered item heading, which the accessible names carry.
  title: string
  // The homework is on review: the buttons show.
  open: boolean
  onSet: (mark: ItemMark) => Promise<void>
  // The homework as last read, a new value after every applied read.
  answers: unknown
  reread: () => Promise<ReRead>
  // A press that sends: the page clears its message.
  onPress: () => void
  // The write found nothing: the page says so if a read lacks the item.
  expectGone: () => void
  // Whether a write is pending or not read back.
  onHeld: (itemId: string, held: boolean) => void
  // A return or completion is not read back: the buttons ignore presses.
  locked?: boolean
}) {
  const { t } = useTranslation()
  const running = useRef(false)
  const [busy, setBusy] = useState<'write' | 'retry' | null>(null)
  const [saved, setSaved] = useState(false)
  const [refused, setRefused] = useState(false)
  const [failed, setFailed] = useState(false)
  const [unread, setUnread] = useState<Unread | null>(null)

  // What a "could not be reloaded" alert turns into once the homework is read.
  const endReload = (after: Unread) => {
    setUnread(null)
    if (after === 'saved') setSaved(true)
    // The item is still there: the answer of the write was an error after all.
    else if (after === 'gone') setFailed(true)
  }

  // A newer read ends the alert also when another row started it.
  const [read, setRead] = useState(answers)
  if (read !== answers) {
    setRead(answers)
    if (busy !== 'retry' && unread) endReload(unread)
  }

  const held = busy !== null || unread !== null
  useLayoutEffect(() => {
    if (!held) return
    onHeld(itemId, true)
    return () => onHeld(itemId, false)
  }, [held, itemId, onHeld])

  // The element of the control that has, or last had, focus.
  const focused = useRef<Element>(null)
  const enter = (event: FocusEvent) => {
    focused.current = event.target
  }
  // Forget an element the person left. A removed one can lose focus too, so look after the
  // commit: it is still in the page only if it was left.
  const leave = (event: FocusEvent) => {
    const target = event.target
    queueMicrotask(() => {
      if (focused.current === target && target.isConnected) {
        if (document.activeElement !== target) focused.current = null
      }
    })
  }
  useLayoutEffect(() => {
    const last = focused.current
    if (!last || last.isConnected) return
    focused.current = null
    const active = document.activeElement
    if (active && active !== document.body) return
    document.getElementById(answerAnchor(itemId))?.focus()
  })

  const write = async (mark: ItemMark) => {
    try {
      await onSet(mark)
    } catch (failure) {
      const status = failure instanceof ApiError ? failure.status : undefined
      // The session-ended flow is the API client's: the item says nothing.
      if (status === 401) return
      if (
        failure instanceof ApiError &&
        status === 409 &&
        failure.code === 'HOMEWORK_NOT_ON_REVIEW'
      ) {
        const outcome = await reread()
        setRefused(true)
        if (outcome === 'failed') setUnread('refused')
      } else if (status === 404) {
        expectGone()
        const outcome = await reread()
        if (outcome === 'failed') setUnread('gone')
        else setFailed(true)
      } else {
        setFailed(true)
      }
      return
    }
    const outcome = await reread()
    if (outcome === 'ok') setSaved(true)
    else if (outcome === 'failed') setUnread('saved')
  }

  const press = async (
    event: MouseEvent<HTMLButtonElement>,
    mark: ItemMark,
  ) => {
    if (locked || running.current) return
    running.current = true
    // Safari focuses no pressed button.
    const active = document.activeElement
    if (!active || active.contains(event.currentTarget)) {
      event.currentTarget.focus({ preventScroll: true })
    }
    onPress()
    setSaved(false)
    setRefused(false)
    setFailed(false)
    setUnread(null)
    setBusy('write')
    await write(mark)
    running.current = false
    setBusy(null)
  }

  // "Try again": reads only.
  const retry = async () => {
    if (running.current || !unread) return
    running.current = true
    setBusy('retry')
    const after = unread
    const outcome = await reread()
    running.current = false
    setBusy(null)
    if (outcome === 'ok') endReload(after)
  }

  const button = (mark: ItemMark, name: string, label: string) => (
    <Button
      variant="secondary"
      ariaLabel={name}
      ariaDisabled={locked || busy !== null}
      // Safari takes focus off a button the mouse presses: a pending one keeps it.
      onMouseDown={(event) => {
        if (locked || busy) event.preventDefault()
      }}
      onClick={(event) => void press(event, mark)}
    >
      {label}
    </Button>
  )

  const shown = open || saved || refused || failed || unread !== null || busy
  return (
    <div
      className={open ? `${styles.state} ${styles.divided}` : styles.state}
      onFocus={enter}
      onBlur={leave}
    >
      {shown ? (
        <>
          {open ? (
            <ButtonRow flush>
              {button(
                'done',
                t('homeworkReview.doneFor', { title }),
                t('homeworkReview.done'),
              )}
              {button(
                'redo',
                t('homeworkReview.sendBackFor', { title }),
                t('homeworkReview.sendBack'),
              )}
            </ButtonRow>
          ) : null}
          <Text live noMargin>
            {busy === 'write'
              ? t('lessonResults.review.saving')
              : saved
                ? t('lessonResults.review.saved')
                : null}
          </Text>
          {refused ? (
            <StatusMessage tone="danger">
              {t('errors.HOMEWORK_NOT_ON_REVIEW')}
            </StatusMessage>
          ) : null}
          {failed ? (
            <StatusMessage tone="danger">{t('errors.generic')}</StatusMessage>
          ) : null}
          {unread ? (
            <ErrorWithRetry
              message={t(
                unread === 'saved'
                  ? 'homeworkReview.reloadFailed'
                  : 'homeworkReview.homeworkReloadFailed',
              )}
              retryVariant="secondary"
              retryName={t('homeworkReview.stateRetryFor', { title })}
              busy={busy !== null}
              onRetry={() => void retry()}
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}
