import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import styles from './Dialog.module.css'
import { IconButton } from './IconButton'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'

function openModal(dialog: HTMLDialogElement, target?: HTMLElement | null) {
  // Set the native autofocus target before entering the top layer, so the
  // browser does not first focus the header's Close button.
  const hadAutofocus = target?.hasAttribute('autofocus')
  target?.setAttribute('autofocus', '')
  dialog.showModal()
  if (target) {
    if (!hadAutofocus) target.removeAttribute('autofocus')
    if (document.activeElement !== target) target.focus()
  }
}

// A modal dialog on the native <dialog>. Mount it to open it, unmount it to close it.
// Escape (the native "cancel") calls onCancel; while `busy` it is stopped at keydown. If the
// browser closes the <dialog> by itself anyway (Android back, a script), the native
// "close" calls onClose so the owner can unmount it, or, while `busy`, opens it again. A "close"
// from the component's own unmount or remount (StrictMode) is ignored: that dialog is detached
// or open again. Focus starts at the owning screen's first field or safe action
// and goes back to `returnFocusTo` (the element that opened it;
// browsers like Safari do not focus a clicked button, so activeElement cannot be trusted).
// A confirmation passes `body`: its text is in the body colour, it describes the dialog and the
// dialog's top is anchored, so the buttons stay put when `error` appears below them.
// `fullScreenNarrow` fills the window below the wide layout, for a form that needs the room.
// `titleRef` makes the heading focusable from code, for a view that replaces the content
// under a new title; `titleDescribedBy` names the text that describes that heading.
export function Dialog({
  title,
  body,
  describeBody = true,
  error,
  children,
  onCancel,
  onClose,
  busy = false,
  returnFocusTo,
  fallbackFocus,
  initialFocus,
  fullScreenNarrow,
  titleRef,
  titleDescribedBy,
}: {
  title: string
  // A confirmation's paragraphs, shown before `children`.
  body?: string | string[]
  // False when the dialog holds a live region that must not be read with the description.
  describeBody?: boolean
  // A confirmation's request error, shown after `children`, so below the footer buttons.
  error?: string
  children: ReactNode
  onCancel: () => void
  onClose: () => void
  // A request is running: the dialog must stay visible, even if the browser closes it.
  busy?: boolean
  returnFocusTo?: HTMLElement | null
  // Gets focus instead when `returnFocusTo` is no longer in the document (its screen was
  // rebuilt while the dialog was open, as on a layout switch) or took no focus (it was disabled
  // meanwhile). Must keep its identity.
  fallbackFocus?: RefObject<HTMLElement | null>
  initialFocus: RefObject<HTMLElement | null>
  fullScreenNarrow?: boolean
  titleRef?: RefObject<HTMLHeadingElement | null>
  titleDescribedBy?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const bodyId = useId()
  const errorRef = useRef<HTMLDivElement>(null)
  const paragraphs = typeof body === 'string' ? [body] : body
  const lastFocused = useRef<HTMLElement | null>(null)

  // Stops Escape before the browser turns it into a close request. On the document, because
  // focus is on <body> once the dialog's controls are disabled.
  useEffect(() => {
    if (!busy) return
    function stopEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') event.preventDefault()
    }
    document.addEventListener('keydown', stopEscape, true)
    return () => document.removeEventListener('keydown', stopEscape, true)
  }, [busy])

  useEffect(() => {
    const dialog = ref.current
    if (dialog) openModal(dialog, initialFocus.current)
    return () => {
      if (dialog?.open) {
        dialog.close()
      }
      if (returnFocusTo?.isConnected) returnFocusTo.focus()
      // the opener is gone, or it is disabled now and took no focus
      if (
        !returnFocusTo?.isConnected ||
        document.activeElement !== returnFocusTo
      ) {
        // eslint-disable-next-line react-hooks/exhaustive-deps -- read when the dialog closes: the screen may have been rebuilt since it opened
        fallbackFocus?.current?.focus()
      }
    }
  }, [initialFocus, returnFocusTo, fallbackFocus])

  // Where the anchored dialog with the error is taller than the window, it scrolls to it.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [error])

  return (
    <dialog
      ref={ref}
      className={[
        styles.dialog,
        paragraphs && styles.confirmation,
        fullScreenNarrow && styles.fullScreenNarrow,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-labelledby={titleId}
      aria-describedby={paragraphs && describeBody ? bodyId : undefined}
      onFocus={(event) => {
        lastFocused.current = event.target
      }}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
      onClose={(event) => {
        const dialog = event.currentTarget
        if (dialog.open || !dialog.isConnected) {
          return
        }
        if (busy) {
          const previous = lastFocused.current
          openModal(
            dialog,
            previous &&
              previous !== dialog &&
              dialog.contains(previous) &&
              !previous.matches(':disabled')
              ? previous
              : undefined,
          )
        } else {
          onClose()
        }
      }}
    >
      <div className={styles.header}>
        <h2
          ref={titleRef}
          id={titleId}
          className={styles.title}
          tabIndex={titleRef ? -1 : undefined}
          aria-describedby={titleDescribedBy}
        >
          {title}
        </h2>
        <IconButton
          icon="close"
          labelKey="ui.closeDialog"
          disabled={busy}
          onClick={onCancel}
          avoidBelow={contentRef}
        />
      </div>
      <div ref={contentRef} className={styles.content}>
        {paragraphs ? (
          <div id={bodyId}>
            {paragraphs.map((paragraph) => (
              <Text key={paragraph} tone="body">
                {paragraph}
              </Text>
            ))}
          </div>
        ) : null}
        {children}
        {error ? (
          <div ref={errorRef} className={styles.error}>
            <StatusMessage tone="danger">{error}</StatusMessage>
          </div>
        ) : null}
      </div>
    </dialog>
  )
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>
}
