import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../api/client'

// The state the course and lesson dialogs share: a request in flight (a second submit is ignored), the
// form-level banner and a mounted flag, so a late answer touches nothing after the close.
export function useSubmit() {
  const { t } = useTranslation()
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Runs `request`; `onError` gets the failure first and returns true when it placed it.
  // `onEnd` runs when the request is over, before the state that enables the form again.
  async function run(
    request: () => Promise<void>,
    onError: (failure: unknown) => boolean,
    onEnd?: () => void,
  ) {
    if (inFlight.current) {
      return
    }
    inFlight.current = true
    setError(undefined)
    setSubmitting(true)
    try {
      await request()
    } catch (failure) {
      if (!mounted.current || onError(failure)) {
        return
      }
      setError(errorMessage(failure, t))
    } finally {
      inFlight.current = false
      if (mounted.current) {
        onEnd?.()
        setSubmitting(false)
      }
    }
  }

  // For a form's own check that refuses a submit: the last request's banner goes too.
  function clearError() {
    setError(undefined)
  }

  return { error, submitting, inFlight, mounted, run, clearError }
}

// After a form-level error, put focus back inside when disabling the submit button moved it out.
export function useRefocusAfterError(
  titleRef: RefObject<HTMLElement | null>,
  error: string | undefined,
  submitting: boolean,
) {
  useEffect(() => {
    const dialog = titleRef.current?.closest('dialog')
    // Safari leaves focus on the dialog itself after a click on the button; Chrome sends it to the body.
    const active = document.activeElement
    if (
      error &&
      !submitting &&
      dialog?.open &&
      (active === dialog || !dialog.contains(active))
    ) {
      titleRef.current?.focus()
    }
  }, [titleRef, error, submitting])
}
