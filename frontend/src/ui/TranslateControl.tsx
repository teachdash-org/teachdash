import { useCallback, useEffect, useRef, useState } from 'react'
import { TranslateButton } from './TranslateButton'
import {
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
  capture: TranslateCapture
  // Where focus returns to; gone from the document when the item was read again.
  trigger: HTMLButtonElement
  controller: AbortController
  request: Promise<unknown>
}

export function TranslateControl({
  translation,
}: {
  translation: Translation
}) {
  const panel = useRef<OpenPanel | null>(null)
  const [, setOpen] = useState<OpenPanel | null>(null)
  const button = useRef<HTMLButtonElement>(null)

  const close = useCallback(() => {
    panel.current?.controller.abort()
    panel.current = null
    setOpen(null)
  }, [])

  const { shown, settle } = useTranslateSelection({
    button,
    panel,
    close,
  })

  useEffect(() => () => panel.current?.controller.abort(), [])

  function press(capture: TranslateCapture, trigger: HTMLButtonElement) {
    if (capture.limit || panel.current) return
    const controller = new AbortController()
    const request = translation.translate(
      capture.itemId,
      capture.selection,
      capture.context,
      controller.signal,
    )
    // The panel reads the outcome; an aborted request is nobody's error.
    request.catch(() => {})
    panel.current = { capture, trigger, controller, request }
    setOpen(panel.current)
  }

  return (
    shown && (
      <TranslateButton
        capture={shown}
        buttonRef={button}
        onPress={press}
        onBlur={settle}
      />
    )
  )
}
