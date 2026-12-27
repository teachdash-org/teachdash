import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { Page } from '../ui/Page'
import { Text } from '../ui/Text'
import { useAuth, type AuthState, type Role } from './AuthProvider'

export const cabinetPath: Record<Role, string> = {
  ADMIN: '/admin',
  TEACHER: '/teacher',
  STUDENT: '/student',
}

type Layout = 'reading' | 'form'

// The login page passes 'form', so the text sits where the form will be.
function Loading({ layout }: { layout: Layout }) {
  const { t } = useTranslation()
  return (
    <Page layout={layout}>
      <Text>{t('ui.loading')}</Text>
    </Page>
  )
}

function StartupError({ layout }: { layout: Layout }) {
  const { t } = useTranslation()
  const { state, retryStartup } = useAuth()
  return (
    <Page layout={layout}>
      <ErrorWithRetry
        message={t('startup.error')}
        onRetry={retryStartup}
        retryVariant="secondary"
        busy={state.status === 'error' && state.retrying}
      />
    </Page>
  )
}

// Rendered after a page: focuses its h1 when a startup retry or a sign-in opened it.
function StartupFocus() {
  const { takeStartupFocus } = useAuth()
  useEffect(() => {
    if (takeStartupFocus()) {
      document.querySelector<HTMLElement>('main h1')?.focus()
    }
  }, [takeStartupFocus])
  return null
}

// Used by the gates, and by the not-found route, which has none.
export function withStartupFocus(children: ReactNode) {
  return (
    <>
      {children}
      <StartupFocus />
    </>
  )
}

type KnownState = Exclude<AuthState, { status: 'loading' | 'error' }>

// Shows the startup states; calls `children` only when it is known who is logged in.
function AuthGate({
  layout,
  children,
}: {
  layout: Layout
  children: (state: KnownState) => ReactNode
}) {
  const { state } = useAuth()
  if (state.status === 'loading') {
    return <Loading layout={layout} />
  }
  if (state.status === 'error') {
    return <StartupError layout={layout} />
  }
  return <>{children(state)}</>
}

export function RequireRole({
  role,
  children,
}: {
  role: Role
  children: ReactNode
}) {
  return (
    <AuthGate layout="reading">
      {(state) => {
        if (state.status === 'anonymous') {
          return <Navigate to="/login" replace />
        }
        if (state.user.role !== role) {
          return <Navigate to={cabinetPath[state.user.role]} replace />
        }
        return withStartupFocus(children)
      }}
    </AuthGate>
  )
}

// Any logged-in user may open the page, whatever the role.
export function RequireUser({ children }: { children: ReactNode }) {
  return (
    <AuthGate layout="reading">
      {(state) =>
        state.status === 'anonymous' ? (
          <Navigate to="/login" replace />
        ) : (
          withStartupFocus(children)
        )
      }
    </AuthGate>
  )
}

// Redirects a logged-in user away from the page, but only when the page was
// opened by that user. A login submitted on the page is left to the page, which
// decides where to go (design.md, "Who decides where to go after login").
export function AnonymousOnly({ children }: { children: ReactNode }) {
  const { state } = useAuth()
  const [sawAnonymous, setSawAnonymous] = useState(false)

  if (state.status === 'anonymous' && !sawAnonymous) {
    setSawAnonymous(true)
  }

  return (
    <AuthGate layout="form">
      {(state) =>
        state.status === 'user' && !sawAnonymous ? (
          <Navigate to={cabinetPath[state.user.role]} replace />
        ) : (
          withStartupFocus(children)
        )
      }
    </AuthGate>
  )
}

export function HomeRedirect() {
  return (
    <AuthGate layout="reading">
      {(state) => (
        <Navigate
          to={
            state.status === 'anonymous'
              ? '/login'
              : cabinetPath[state.user.role]
          }
          replace
        />
      )}
    </AuthGate>
  )
}
