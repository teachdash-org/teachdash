import { useCallback, useEffect, useRef, useState } from 'react'
import { TranslateButton } from './TranslateButton'
import { OWN_UI_ATTRIBUTE } from './translateContext'
import { TranslatePanel } from './TranslatePanel'
import {
  focusItem,
  useTranslateSelection,
  type TranslateCapture,
} from './useTranslateSelection'

export type Translation = {
  // Resolves with the endpoint's answer and rejects with its `ApiError`.
  translate: (
    itemId: string,
    selection: string,
    context: string,
    signal: AbortSignal,
  ) => Promise<unknown>
  // Absent for a teacher.
  addToDictionary?: (entry: {
    itemId: string
    text: string
    translation: string
    context: string
  }) => Promise<unknown>
  courseLanguage: string
  nativeLanguage: string
}

// The one open panel of a page.
export type OpenPanel = {
  // Stays over a retry: another press is another panel.
  id: number
  capture: TranslateCapture
  // Where focus returns to; gone from the document when the item was read again.
  trigger: HTMLButtonElement
  controller: AbortController
  request: Promise<unknown>
}

// Tab out, and a new selection made while focus is in the panel.
function returnFocus({ trigger, capture }: OpenPanel) {
  if (trigger.isConnected) trigger.focus({ preventScroll: true })
  else focusItem(capture.itemId)
}

export function TranslateControl({
  translation,
}: {
  translation: Translation
}) {
  const panel = useRef<OpenPanel | null>(null)
  const [open, setOpen] = useState<OpenPanel | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panels = useRef(0)

  const close = useCallback(() => {
    panel.current?.controller.abort()
    panel.current = null
    setOpen(null)
  }, [])

  // A new selection replaces the panel: focus does not go with it to `<body>`.
  const replace = useCallback(() => {
    const inPanel = document.activeElement?.closest(
      `[role="dialog"][${OWN_UI_ATTRIBUTE}]`,
    )
    if (inPanel && panel.current) returnFocus(panel.current)
    close()
  }, [close])

  const {
    shown,
    settle,
    dismiss: dismissWords,
  } = useTranslateSelection({
    button,
    panel,
    close: replace,
  })

  // Escape and close: the panel and the button go, and focus goes to the item.
  const dismiss = useCallback(() => {
    if (!panel.current) return
    const { capture } = panel.current
    // Before focus moves.
    dismissWords(capture)
    focusItem(capture.itemId)
    close()
  }, [close, dismissWords])

  const tabOut = useCallback(() => {
    if (panel.current) returnFocus(panel.current)
    close()
    settle()
  }, [close, settle])

  // A press outside: focus stays where it was pressed.
  const leave = useCallback(() => {
    close()
    settle()
  }, [close, settle])

  useEffect(() => () => panel.current?.controller.abort(), [])

  function send(
    id: number,
    capture: TranslateCapture,
    trigger: HTMLButtonElement,
  ) {
    const controller = new AbortController()
    const request = translation.translate(
      capture.itemId,
      capture.selection,
      capture.context,
      controller.signal,
    )
    // The panel reads the outcome; an aborted request is nobody's error.
    request.catch(() => {})
    panel.current = { id, capture, trigger, controller, request }
    setOpen(panel.current)
  }

  function press(capture: TranslateCapture, trigger: HTMLButtonElement) {
    if (capture.limit || panel.current) return
    send((panels.current += 1), capture, trigger)
  }

  function retry() {
    const last = panel.current
    if (last) send(last.id, last.capture, last.trigger)
  }

  return (
    <>
      {shown && (
        <TranslateButton
          capture={shown}
          buttonRef={button}
          onPress={press}
          onBlur={settle}
        />
      )}
      {open && (
        <TranslatePanel
          key={open.id}
          open={open}
          courseLanguage={translation.courseLanguage}
          nativeLanguage={translation.nativeLanguage}
          addToDictionary={translation.addToDictionary}
          onRetry={retry}
          onDismiss={dismiss}
          onTabOut={tabOut}
          onLeave={leave}
        />
      )}
    </>
  )
}
