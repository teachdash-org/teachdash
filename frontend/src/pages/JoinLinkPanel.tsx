import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../api/client'
import {
  createJoinLink,
  getJoinLink,
  turnOffJoinLink,
  type JoinLink,
} from '../api/joinLink'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { IssuedLink, type CopyStatus } from '../ui/IssuedLink'
import { Panel } from '../ui/Panel'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'

type Request = 'load' | 'create' | 'replace' | 'off'
type Message = { tone: 'success' | 'neutral' | 'danger'; text: string }
// The control that takes focus when the running request ends (the pressed button, which was
// disabled meanwhile, or the one that replaces it). `loaded` is set by "Try again", which stays
// until the answer: then `retry` again (unless focus has moved elsewhere), or the first control
// of the state that follows.
type FocusTarget = 'create' | 'replace' | 'off' | 'retry' | 'loaded'

// The teacher's join link, in the panel under the page header. It mounts when the panel
// opens and loads the link then; `onBusyChange` tells the page a request is running.
export function JoinLinkPanel({
  id,
  onBusyChange,
}: {
  id: string
  onBusyChange: (busy: boolean) => void
}) {
  const { t, i18n } = useTranslation()
  const [link, setLink] = useState<JoinLink | null>()
  const [loadFailed, setLoadFailed] = useState(false)
  const [running, setRunning] = useState<Request | undefined>('load')
  const [message, setMessage] = useState<Message>()
  const [copy, setCopy] = useState<CopyStatus>('idle')
  // The link field takes focus when it appears: after "Create link" or a retried load.
  const [focusField, setFocusField] = useState(false)
  const [confirming, setConfirming] = useState<{ opener: HTMLButtonElement }>()
  const [dialogError, setDialogError] = useState<string>()
  const busyRef = useRef(false)
  const mounted = useRef(false)
  const focusTarget = useRef<FocusTarget | undefined>(undefined)
  const createButton = useRef<HTMLButtonElement>(null)
  const replaceButton = useRef<HTMLButtonElement>(null)
  const offButton = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)
  const offDialogButton = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const busy = running !== undefined

  useEffect(() => {
    onBusyChange(busy)
  }, [busy, onBusyChange])

  async function load(signal?: AbortSignal) {
    busyRef.current = true
    setRunning('load')
    try {
      const loaded = await getJoinLink(signal)
      if (mounted.current && !signal?.aborted) {
        setLink(loaded)
        if (focusTarget.current === 'loaded') {
          // A retried load: the link field, or "Create link" when there is no link, unless
          // focus has moved elsewhere. "Try again" is still in the panel here.
          const stayed = focusUnmoved(
            root.current?.querySelector('button') ?? null,
          )
          focusTarget.current = stayed && loaded === null ? 'create' : undefined
          setFocusField(stayed && loaded !== null)
        }
      }
    } catch {
      if (mounted.current && !signal?.aborted) {
        setLoadFailed(true)
        if (focusTarget.current === 'loaded') {
          focusTarget.current = 'retry'
        }
      }
    } finally {
      if (mounted.current && !signal?.aborted) {
        busyRef.current = false
        setRunning(undefined)
      }
    }
  }

  useEffect(() => {
    mounted.current = true
    const controller = new AbortController()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the link is loaded at each opening
    void load(controller.signal)
    return () => {
      mounted.current = false
      controller.abort()
    }
  }, [])

  // Moves focus to the control the last request left it on, once it is enabled again.
  useLayoutEffect(() => {
    if (running !== undefined || !focusTarget.current) return
    const target = focusTarget.current
    focusTarget.current = undefined
    if (target === 'retry') {
      // "Try again", the only button of the load error
      const retry = root.current?.querySelector('button') ?? null
      if (focusUnmoved(retry)) retry?.focus()
      return
    }
    const control =
      target === 'create'
        ? createButton.current
        : target === 'replace'
          ? replaceButton.current
          : offDialogButton.current
    control?.focus()
  }, [running])

  async function saveLink(pressed: 'create' | 'replace') {
    if (busyRef.current) return
    busyRef.current = true
    setRunning(pressed)
    setMessage(undefined)
    setCopy('idle')
    setFocusField(false)
    focusTarget.current = pressed
    try {
      const next = await createJoinLink()
      if (mounted.current) {
        setLink(next)
        if (pressed === 'create') {
          // The pressed button is gone: the link field gets focus, with the status.
          focusTarget.current = undefined
          setFocusField(true)
        }
        setMessage({
          tone: 'success',
          text: t(
            pressed === 'create'
              ? 'students.joinLink.created'
              : 'students.joinLink.replaced',
          ),
        })
      }
    } catch (failure) {
      if (mounted.current) {
        setMessage({
          tone: 'danger',
          text: errorMessage(failure, t),
        })
      }
    } finally {
      busyRef.current = false
      if (mounted.current) {
        setRunning(undefined)
      }
    }
  }

  async function turnOff() {
    if (busyRef.current) return
    busyRef.current = true
    setRunning('off')
    setDialogError(undefined)
    focusTarget.current = 'off'
    try {
      await turnOffJoinLink()
      if (mounted.current) {
        setLink(null)
        setConfirming(undefined)
        setCopy('idle')
        setFocusField(false)
        setMessage({ tone: 'neutral', text: t('students.joinLink.off') })
        focusTarget.current = 'create'
      }
    } catch (failure) {
      if (mounted.current) {
        setDialogError(errorMessage(failure, t))
      }
    } finally {
      busyRef.current = false
      if (mounted.current) {
        setRunning(undefined)
      }
    }
  }

  // One status region for every state: it is there before its message. An alert is announced
  // when inserted, so it is beside the region, with its text.
  const panelMessage = message?.tone === 'danger' ? undefined : message
  const panelStatus = (
    <StatusMessage tone={panelMessage?.tone ?? 'success'}>
      {panelMessage?.text}
    </StatusMessage>
  )
  const dangerAlert =
    message?.tone === 'danger' ? (
      <StatusMessage tone="danger">{message.text}</StatusMessage>
    ) : null

  let body
  if (link === undefined && loadFailed) {
    body = (
      <ErrorWithRetry
        message={t('students.joinLink.loadFailed')}
        retryVariant="secondary"
        busy={running === 'load'}
        onRetry={() => {
          focusTarget.current = 'loaded'
          void load()
        }}
      />
    )
  } else if (link === undefined) {
    body = <Text>{t('ui.loading')}</Text>
  } else if (link === null) {
    body = (
      <>
        <Text>{t('students.joinLink.none')}</Text>
        <Button
          ref={createButton}
          disabled={busy}
          busy={running === 'create'}
          busyLabel={t('students.joinLink.creating')}
          onClick={() => void saveLink('create')}
        >
          {t('students.joinLink.create')}
        </Button>
      </>
    )
  } else {
    const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date(link.expiresAt))
    body = (
      <IssuedLink
        bare
        link={link.link}
        label={t('students.joinLink.label')}
        note={t('students.joinLink.note', { date })}
        disabled={busy}
        focusOnMount={focusField}
        copy={copy}
        onCopyChange={(next) => {
          setCopy(next)
          setMessage(undefined)
        }}
        actions={
          <>
            <Button
              ref={replaceButton}
              variant="secondary"
              disabled={busy}
              busy={running === 'replace'}
              busyLabel={t('students.joinLink.replacing')}
              onClick={() => void saveLink('replace')}
            >
              {t('students.joinLink.replace')}
            </Button>
            <Button
              ref={offButton}
              variant="secondary"
              disabled={busy}
              onClick={(event) => {
                setDialogError(undefined)
                setConfirming({ opener: event.currentTarget })
              }}
            >
              {t('students.joinLink.turnOff')}
            </Button>
          </>
        }
      />
    )
  }

  return (
    <div id={id} ref={root}>
      <Panel
        reserve={link === undefined ? t('students.joinLink.none') : undefined}
      >
        {body}
        {panelStatus}
        {dangerAlert}
      </Panel>
      {confirming ? (
        <Dialog
          title={t('students.joinLink.confirm.title')}
          body={t('students.joinLink.confirm.body')}
          error={dialogError}
          returnFocusTo={confirming.opener}
          initialFocus={keepButton}
          onCancel={() => setConfirming(undefined)}
          // The browser closed it anyway: unmount it, or keep it open while the request runs.
          onClose={() => setConfirming(undefined)}
          busy={running === 'off'}
        >
          <DialogActions>
            <Button
              ref={keepButton}
              variant="secondary"
              disabled={running === 'off'}
              onClick={() => setConfirming(undefined)}
            >
              {t('students.joinLink.confirm.keep')}
            </Button>
            <Button
              ref={offDialogButton}
              variant="danger"
              busy={running === 'off'}
              busyLabel={t('students.joinLink.turningOff')}
              onClick={() => void turnOff()}
            >
              {t('students.joinLink.confirm.submit')}
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </div>
  )
}
