import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, errorMessage } from '../api/client'
import { requestPasswordReset } from '../api/passwordReset'
import { Button } from '../ui/Button'
import { Form } from '../ui/Form'
import { Page } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextInput } from '../ui/TextInput'
import { Title } from '../ui/Title'
import { useFieldErrors } from '../ui/useFieldErrors'
import { missingFields } from '../userRules'
import { SignInLink } from './SignInLink'

export function ForgotPasswordPage({
  focusOnArrival,
}: {
  // The page was entered inside the app, so the heading takes focus.
  focusOnArrival: boolean
}) {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  // The address of an accepted request; set, it shows the confirmation.
  const [sentTo, setSentTo] = useState<string>()
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const fieldErrors = useFieldErrors([
    { key: 'email', backend: 'email', ref: emailRef },
  ])

  const titleRef = useRef<HTMLHeadingElement>(null)
  const [arrived] = useState(focusOnArrival)
  // On an in-app entry, and when the confirmation takes the place of the form.
  useEffect(() => {
    if (arrived || sentTo !== undefined) {
      titleRef.current?.focus()
    }
  }, [arrived, sentTo])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    setError(undefined)
    fieldErrors.clearAll()
    const missing = missingFields({ email }, t)
    if (Object.keys(missing).length > 0) {
      fieldErrors.show(missing)
      return
    }
    const address = email.trim()
    fieldErrors.rememberFocus(event.currentTarget)
    inFlight.current = true
    setSubmitting(true)
    try {
      await requestPasswordReset(address)
      setSentTo(address)
    } catch (failure) {
      if (failure instanceof ApiError && fieldErrors.place(failure)) {
        return
      }
      setError(errorMessage(failure, t))
    } finally {
      fieldErrors.endRequest()
      inFlight.current = false
      setSubmitting(false)
    }
  }

  return (
    <Page layout="form">
      <Title ref={titleRef} tabIndex={-1}>
        {t('forgotPassword.title')}
      </Title>
      {/* In both views at the same place, so the region exists before its text. */}
      <StatusMessage tone="neutral" block>
        {sentTo === undefined ? null : (
          <>
            <div>{t('forgotPassword.sent')}</div>
            <div>{t('forgotPassword.sentTo', { email: sentTo })}</div>
          </>
        )}
      </StatusMessage>
      {sentTo === undefined ? (
        <>
          <Text>{t('forgotPassword.intro')}</Text>
          <Form onSubmit={(event) => void onSubmit(event)}>
            <TextInput
              label={t('login.email')}
              type="email"
              autoComplete="username"
              required
              spellCheck={false}
              disabled={submitting}
              inputRef={emailRef}
              error={fieldErrors.errors.email}
              value={email}
              onChange={(value) => {
                setEmail(value)
                fieldErrors.clear('email')
              }}
            />
            {error ? (
              <StatusMessage tone="danger">{error}</StatusMessage>
            ) : null}
            <Button
              type="submit"
              busy={submitting}
              busyLabel={t('forgotPassword.submitting')}
              fullWidth
            >
              {t('forgotPassword.submit')}
            </Button>
          </Form>
        </>
      ) : null}
      <SignInLink />
    </Page>
  )
}
