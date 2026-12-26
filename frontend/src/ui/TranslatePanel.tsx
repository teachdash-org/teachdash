import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { Button } from './Button'
import { ErrorWithRetry } from './ErrorWithRetry'
import { IconButton } from './IconButton'
import { CheckIcon } from './icons'
import { languagePair } from './languagePair'
import { StatusMessage } from './StatusMessage'
import { watchSelectionPosition } from './translateAnchor'
import { OWN_UI_ATTRIBUTE } from './translateContext'
import type { OpenPanel, Translation } from './TranslateControl'
import styles from './TranslatePanel.module.css'
import { useIsWide } from './useIsWide'

type Failure = {
  key:
    'limit' | 'unavailable' | 'network' | 'notApplicable' | 'refused' | 'gone'
  retry?: boolean
}

// What the last answered request gave.
type Outcome = {
  request: Promise<unknown>
  translation?: string
  failure?: Failure
  // A repeated failure: the alert is out for one render, so it is inserted anew.
  cleared?: boolean
}

const UNAVAILABLE: Failure = { key: 'unavailable', retry: true }

const FAILURES: Partial<Record<string, Failure>> = {
  TRANSLATION_LIMIT_REACHED: { key: 'limit' },
  LLM_LIMIT_REACHED: { key: 'limit' },
  TRANSLATION_NOT_APPLICABLE: { key: 'notApplicable' },
  VALIDATION_FAILED: { key: 'refused' },
  NOT_FOUND: { key: 'gone' },
}

function failureOf(error: unknown): Failure {
  if (!(error instanceof ApiError)) return UNAVAILABLE
  if (error.status === undefined) return { key: 'network', retry: true }
  return FAILURES[error.code ?? ''] ?? UNAVAILABLE
}

function translationOf(answer: unknown) {
  const text = (answer as { translation?: unknown } | null | undefined)
    ?.translation
  return typeof text === 'string' && text ? text : undefined
}

// Where an add to the dictionary stands; nothing before the press.
type Add = {
  status: 'adding' | 'added' | 'full' | 'failed'
  // The "Try again" of a failed add is pending.
  retrying?: boolean
  // As for the translation: a repeated failure's alert is out for one render.
  cleared?: boolean
  // Focus was not moved by the student: the answer's text or button takes it.
  focus?: boolean
}

function addAnswered(error: unknown): Add['status'] {
  const code = error instanceof ApiError ? error.code : undefined
  if (code === 'DUPLICATE_ENTRY') return 'added'
  return code === 'VOCABULARY_LIMIT_REACHED' ? 'full' : 'failed'
}

// The controls of the panel, in Tab order.
const CONTROLS = 'button:not(:disabled)'

// The one panel of a page: a popover by the selection from 64rem, a sheet below it. It is not
// modal and locks nothing.
export function TranslatePanel({
  open,
  courseLanguage,
  nativeLanguage,
  addToDictionary,
  onRetry,
  onDismiss,
  onTabOut,
  onLeave,
}: {
  open: OpenPanel
  courseLanguage: string
  nativeLanguage: string
  addToDictionary?: Translation['addToDictionary']
  onRetry: () => void
  onDismiss: () => void
  onTabOut: () => void
  onLeave: () => void
}) {
  const { t } = useTranslation()
  const wide = useIsWide()
  const [dialog, setDialog] = useState<HTMLDivElement | null>(null)
  const retry = useRef<HTMLButtonElement>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [add, setAdd] = useState<Add | null>(null)
  const addRetry = useRef<HTMLButtonElement>(null)
  const added = useRef<HTMLParagraphElement>(null)
  const { capture, request, trigger } = open

  useEffect(() => {
    if (!add?.cleared) return
    const timer = window.setTimeout(() => setAdd({ ...add, cleared: false }))
    return () => window.clearTimeout(timer)
  }, [add])

  useLayoutEffect(() => {
    if (!add?.focus) return
    if (add.status === 'added') added.current?.focus()
    else addRetry.current?.focus()
  }, [add])

  function addWords(translation: string) {
    const again = add?.status === 'failed'
    // Before the button is disabled, or focus goes to <body>.
    if (!again) dialog?.focus({ preventScroll: true })
    setAdd(
      again
        ? { status: 'failed', retrying: true }
        : { status: 'adding', focus: false },
    )
    // No signal: a closed panel's add goes on, and its answer changes nothing here.
    function answer(status: Add['status']) {
      const active = document.activeElement
      const unmoved = active === dialog || active === addRetry.current
      // A "Try again" that goes away takes focus with it: the panel keeps it.
      if (status === 'full' && active === addRetry.current) dialog?.focus()
      setAdd({
        status,
        cleared: status === 'failed' && again,
        focus: status !== 'full' && unmoved,
      })
    }
    addToDictionary!({
      itemId: capture.itemId,
      text: capture.selection.normalize('NFC'),
      translation,
      context: capture.context,
    }).then(
      () => answer('added'),
      (error) => answer(addAnswered(error)),
    )
  }

  useLayoutEffect(() => {
    dialog?.focus({ preventScroll: true })
  }, [dialog])

  useEffect(() => {
    // An answer of a closed, replaced or retried request changes nothing.
    let live = true
    function answer(translation: string | undefined, failure?: Failure) {
      if (!live) return
      // A retry button that goes away takes focus with it: the panel keeps it.
      if (!failure?.retry && retry.current === document.activeElement) {
        retry.current?.closest<HTMLElement>('[role="dialog"]')?.focus()
      }
      setOutcome((last) => ({
        request,
        translation,
        failure,
        cleared: failure !== undefined && last?.failure !== undefined,
      }))
    }
    request.then(
      (value) => {
        const translation = translationOf(value)
        answer(translation, translation ? undefined : UNAVAILABLE)
      },
      (error) => answer(undefined, failureOf(error)),
    )
    return () => {
      live = false
    }
  }, [request])

  useEffect(() => {
    if (!outcome?.cleared) return
    const timer = window.setTimeout(() =>
      setOutcome({ ...outcome, cleared: false }),
    )
    return () => window.clearTimeout(timer)
  }, [outcome])

  // Never hidden on scroll; below 64rem the sheet is placed by its stylesheet alone.
  useLayoutEffect(() => {
    if (!dialog || !wide) return
    const stop = watchSelectionPosition(capture, dialog, wide, true, trigger)
    return () => {
      stop()
      dialog.style.removeProperty('left')
      dialog.style.removeProperty('top')
    }
  }, [dialog, capture, wide, trigger])

  useEffect(() => {
    if (!dialog) return
    // A press that started outside and has not turned into a scroll.
    let outside = false
    const isOutside = (target: EventTarget | null) =>
      !(target as Element).closest?.(`[${OWN_UI_ATTRIBUTE}]`)

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return
      if (event.key === 'Tab') {
        const controls = [...dialog!.querySelectorAll(CONTROLS)]
        const active = document.activeElement!
        // Forward, nothing left to reach: the last control, or a text after it.
        const leaves = event.shiftKey
          ? active === dialog || active === controls[0]
          : dialog!.contains(active) &&
            !controls.some(
              (control) =>
                active.compareDocumentPosition(control) &
                Node.DOCUMENT_POSITION_FOLLOWING,
            )
        if (!leaves) return
        event.preventDefault()
        onTabOut()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        onDismiss()
      }
    }
    function onPointerDown(event: PointerEvent) {
      outside = isOutside(event.target)
    }
    function onPointerUp(event: PointerEvent) {
      if (outside && isOutside(event.target)) onLeave()
      outside = false
    }
    // A finger that scrolls the page does not close the sheet.
    function cancel() {
      outside = false
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerUp, true)
    document.addEventListener('pointercancel', cancel, true)
    window.addEventListener('scroll', cancel, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerUp, true)
      document.removeEventListener('pointercancel', cancel, true)
      window.removeEventListener('scroll', cancel, true)
    }
  }, [dialog, onDismiss, onTabOut, onLeave])

  const failure = outcome?.failure
  const message = failure ? t(`selectionTranslate.${failure.key}`) : ''

  return createPortal(
    <div
      ref={setDialog}
      role="dialog"
      aria-label={t('selectionTranslate.title')}
      tabIndex={-1}
      className={styles.panel}
      {...{ [OWN_UI_ATTRIBUTE]: true }}
    >
      <div className={styles.header}>
        {/* Words and translation are plain text: no Markdown, formula or HTML. */}
        <p className={styles.words} lang={courseLanguage}>
          {capture.selection}
        </p>
        <IconButton
          icon="close"
          labelKey="selectionTranslate.close"
          onClick={onDismiss}
        />
      </div>
      <div className={styles.result}>
        {/* In the panel before the answer, so the answer is announced. */}
        <div role="status">
          {outcome?.translation && (
            <p className={styles.translation} lang={nativeLanguage}>
              {outcome.translation}
            </p>
          )}
        </div>
        {outcome?.translation && (
          <p className={styles.pair}>
            {languagePair(t, courseLanguage, nativeLanguage)}
          </p>
        )}
      </div>
      {addToDictionary && (
        // In the panel before the add, so "In your dictionary" is announced; in the UI
        // language, so not with the translation.
        <div role="status" className={styles.added}>
          {add?.status === 'added' && (
            <p ref={added} tabIndex={-1} className={styles.done}>
              <CheckIcon />
              {t('items.wordlist.view.added')}
            </p>
          )}
        </div>
      )}
      {addToDictionary &&
        outcome?.translation &&
        (!add || add.status === 'adding') && (
          <div className={styles.action}>
            <Button
              variant="secondary"
              busy={add?.status === 'adding'}
              busyLabel={t('items.wordlist.view.adding')}
              onClick={() => addWords(outcome.translation!)}
            >
              {t('selectionTranslate.add')}
            </Button>
          </div>
        )}
      {add?.status === 'failed' && (
        <ErrorWithRetry
          message={add.cleared ? '' : t('selectionTranslate.addFailed')}
          retryVariant="secondary"
          busy={add.retrying}
          retryRef={addRetry}
          onRetry={() => addWords(outcome!.translation!)}
        />
      )}
      {add?.status === 'full' && (
        <StatusMessage tone="danger">
          {t('errors.VOCABULARY_LIMIT_REACHED')}
        </StatusMessage>
      )}
      {!outcome && (
        <div className={styles.action}>
          <Button
            variant="secondary"
            busy
            busyLabel={t('selectionTranslate.loading')}
          >
            {t('selectionTranslate.action')}
          </Button>
        </div>
      )}
      {failure &&
        (failure.retry ? (
          <ErrorWithRetry
            message={outcome.cleared ? '' : message}
            retryVariant="secondary"
            busy={outcome.request !== request}
            retryRef={retry}
            onRetry={onRetry}
          />
        ) : (
          <StatusMessage tone="danger">{message}</StatusMessage>
        ))}
    </div>,
    document.body,
  )
}
