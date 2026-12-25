import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, errorMessage } from '../api/client'
import { Button } from './Button'
import { Dialog, DialogActions } from './Dialog'
import { Form } from './Form'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'
import { TextInput } from './TextInput'
import { useFieldErrors } from './useFieldErrors'

// The answers that belong under the field although the backend sends no field entry for them
// (the 422 has none), mapped by status and code.
const FIELD_CODES: Record<number, string> = {
  409: 'EMAIL_TAKEN',
  422: 'EMAIL_NOT_DELIVERABLE',
}

function asFieldError(failure: ApiError): ApiError {
  if (
    failure.fieldErrors.length > 0 ||
    failure.status === undefined ||
    failure.code === undefined ||
    FIELD_CODES[failure.status] !== failure.code
  ) {
    return failure
  }
  return new ApiError({
    message: failure.message,
    status: failure.status,
    code: failure.code,
    isProblem: failure.isProblem,
    fieldErrors: [{ field: 'email', code: failure.code }],
  })
}

// "Change email address": the address a mailed link went to is wrong, so one email field holds
// it and Save sends the corrected one. The owner supplies `send`, which runs the request under
// its page guard, places the new notice or link box and throws on failure; the dialog shows the
// failure and keeps the typed value. `onNotFound` is called for a 404 (the account is gone): the
// owner closes the dialog and runs its own path. Cancel and Escape return focus to `opener`, or
// to `fallbackFocus()` when it is gone. The dialog does not know the notice, so a row can open it.
export function CorrectEmailDialog({
  currentEmail,
  opener,
  fallbackFocus,
  send,
  onCancel,
  onNotFound,
}: {
  currentEmail: string
  opener: HTMLElement | null
  fallbackFocus: () => HTMLElement | null
  send: (email: string) => Promise<void>
  onCancel: () => void
  onNotFound: () => void
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState(currentEmail)
  const [banner, setBanner] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const mounted = useRef(true)
  const fieldRef = useRef<HTMLInputElement>(null)
  const fieldErrors = useFieldErrors(
    [{ key: 'email', backend: 'email', ref: fieldRef }],
    { EMAIL_NOT_DELIVERABLE: t('errors.EMAIL_NOT_DELIVERABLE') },
  )

  // `Dialog` takes a ref that keeps its identity; the owner's function is read when it closes.
  const latestFallback = useRef(fallbackFocus)
  useEffect(() => {
    latestFallback.current = fallbackFocus
  })
  const fallback = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return latestFallback.current()
      },
    }),
    [],
  )

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The dialog focused the field in its own effect, which has run by now. WebKit puts the
  // caret of a freshly mounted email field at the start, and an email field has no selection
  // API to set it, so the value is set again with focus on it: the caret goes to the end and
  // typing appends (R12-S1).
  useEffect(() => {
    const input = fieldRef.current
    if (input && document.activeElement === input) {
      const typed = input.value
      input.value = ''
      input.value = typed
    }
  }, [])

  const trimmed = value.trim()
  const unchanged = trimmed === '' || trimmed === currentEmail

  function bannerFor(failure: unknown): string {
    if (failure instanceof ApiError) {
      if (failure.code === 'EMAIL_LOCKED') {
        return t('emailCorrect.errors.locked')
      }
      if (failure.code === 'TARGET_ACCOUNT_DEACTIVATED') {
        return t('emailCorrect.errors.deactivated')
      }
      if (failure.status === 429) {
        return t('errors.RATE_LIMITED')
      }
    }
    return errorMessage(failure, t)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || unchanged) {
      return
    }
    inFlight.current = true
    fieldErrors.clearAll()
    fieldErrors.rememberFocus(event.currentTarget)
    setBanner(undefined)
    setSubmitting(true)
    try {
      await send(trimmed)
    } catch (failure) {
      if (!mounted.current) return
      if (failure instanceof ApiError && failure.status === 404) {
        onNotFound()
        return
      }
      if (
        failure instanceof ApiError &&
        fieldErrors.place(asFieldError(failure))
      ) {
        return
      }
      setBanner(bannerFor(failure))
    } finally {
      inFlight.current = false
      if (mounted.current) {
        fieldErrors.endRequest()
        setSubmitting(false)
      }
    }
  }

  return (
    <Dialog
      title={t('emailCorrect.title')}
      returnFocusTo={opener}
      fallbackFocus={fallback}
      initialFocus={fieldRef}
      onCancel={() => {
        if (!inFlight.current) onCancel()
      }}
      // The browser closed it anyway: unmount it, or keep it open while the request runs.
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={(event) => void onSubmit(event)}>
        <Text tone="body" wrap>
          {t('emailCorrect.current', { email: currentEmail })}
        </Text>
        <TextInput
          label={t('emailCorrect.field')}
          type="email"
          required
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          readOnly={submitting}
          value={value}
          onChange={(next) => {
            setValue(next)
            fieldErrors.clear('email')
          }}
          error={fieldErrors.errors.email}
          inputRef={fieldRef}
        />
        {banner ? <StatusMessage tone="danger">{banner}</StatusMessage> : null}
        <DialogActions>
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={() => {
              if (!inFlight.current) onCancel()
            }}
          >
            {t('emailCorrect.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={unchanged}
            busy={submitting}
            busyLabel={t('emailCorrect.saving')}
          >
            {t('emailCorrect.save')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}
