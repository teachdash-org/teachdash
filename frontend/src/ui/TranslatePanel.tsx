import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { Button } from './Button'
import { ErrorWithRetry } from './ErrorWithRetry'
import { IconButton } from './IconButton'
import { languagePair } from './languagePair'
import { StatusMessage } from './StatusMessage'
import { watchSelectionPosition } from './translateAnchor'
import { OWN_UI_ATTRIBUTE } from './translateContext'
import type { OpenPanel } from './TranslateControl'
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

// The controls of the panel, in Tab order.
const CONTROLS = 'button:not(:disabled)'

// The one panel of a page: a popover by the selection from 64rem, a sheet below it. It is not
// modal and locks nothing.
export function TranslatePanel({
  open,
  courseLanguage,
  nativeLanguage,
  onRetry,
  onDismiss,
  onLeave,
}: {
  open: OpenPanel
  courseLanguage: string
  nativeLanguage: string
  onRetry: () => void
  onDismiss: () => void
  onLeave: () => void
}) {
  const { t } = useTranslation()
  const wide = useIsWide()
  const [dialog, setDialog] = useState<HTMLDivElement | null>(null)
  const retry = useRef<HTMLButtonElement>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const { capture, request } = open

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
    const stop = watchSelectionPosition(capture, dialog, wide, true)
    return () => {
      stop()
      dialog.style.removeProperty('left')
      dialog.style.removeProperty('top')
    }
  }, [dialog, capture, wide])

  useEffect(() => {
    if (!dialog) return
    // A press that started outside and has not turned into a scroll.
    let outside = false
    const isOutside = (target: EventTarget | null) =>
      !(target as Element).closest?.(`[${OWN_UI_ATTRIBUTE}]`)

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return
      if (event.key === 'Tab') {
        const controls = dialog!.querySelectorAll(CONTROLS)
        const active = document.activeElement
        const leaves = event.shiftKey
          ? active === dialog || active === controls[0]
          : active === controls[controls.length - 1]
        if (!leaves) return
      } else if (event.key !== 'Escape') {
        return
      }
      event.preventDefault()
      onDismiss()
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
  }, [dialog, onDismiss, onLeave])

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
