import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  ApiError,
  apiRequest,
  currentSessionEpoch,
  setForbiddenHandler,
  setUnauthorizedHandler,
  startSessionEpoch,
  type SentFrom,
} from '../api/client'
import { sendEmailVerification } from '../api/emailVerification'
import {
  joinWithToken,
  type JoinDetails,
  type JoinMailed,
} from '../api/joinLink'
import { updateProfile as sendProfile } from '../api/profile'
import { toUser } from '../api/toUser'
import { focusUnmoved } from '../ui/focusUnmoved'
import { clearReturnTo } from './returnTo'

export type Role = 'ADMIN' | 'TEACHER' | 'STUDENT'

export type User = {
  id: string
  name: string
  email: string
  role: Role
  timeZone: string
  // Set for a teacher and a student, absent for an admin.
  nativeLanguage?: string
}

export type SessionEnded = { path: string }

export type AuthState =
  | { status: 'loading' }
  // `retrying`: a startup retry is pending, the error stays until it answers.
  | { status: 'error'; retrying?: boolean }
  // `loggedOut`: the person pressed Log out; the login page consumes it once.
  | { status: 'anonymous'; sessionEnded?: SessionEnded; loggedOut?: boolean }
  | { status: 'user'; user: User }

export type AuthContextValue = {
  state: AuthState
  login: (email: string, password: string) => Promise<User>
  // While a Log out runs, a second call sends nothing and gets the same promise.
  logout: () => Promise<void>
  loggingOut: boolean
  // Calls the listener when a Log out fails, only while it is subscribed; returns the
  // unsubscribe.
  watchLogoutFailure: (listener: () => void) => () => void
  clearLoggedOut: () => void
  setPasswordWithLink: (token: string, password: string) => Promise<User>
  // Joins a teacher by a link, then loads the person; resolves with the user, or with
  // undefined when the join worked but loading the person failed (status `error`). It
  // rejects only when the join itself failed. A join that waits for the emailed link (202)
  // resolves with where it went: nobody is loaded or signed in.
  joinWithLink: (
    token: string,
    details?: JoinDetails,
  ) => Promise<User | JoinMailed | undefined>
  // Confirms an emailed link and loads the person it signed in. Resolves with the teacher's
  // name ('' when the answer has none), also when loading the person then failed (status
  // `error`). It rejects only when the confirmation itself failed.
  verifyEmail: (token: string) => Promise<string>
  updateProfile: (
    name: string,
    timeZone: string,
    nativeLanguage?: string,
  ) => Promise<User>
  retry: () => void
  // The retry of the guards' startup error: the error stays while it runs, and after a
  // success the page that opens takes focus on its h1 (`takeStartupFocus`, which a sign-in
  // uses too, through `focusNextTitle`).
  retryStartup: () => void
  // Asks the next page rendered with `withStartupFocus` to focus its h1: the sign-in pages
  // call it right before they navigate.
  focusNextTitle: () => void
  // True once after a successful startup retry or `focusNextTitle`; `withStartupFocus`
  // (guards.tsx) calls it after the page it renders.
  takeStartupFocus: () => boolean
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

const CURRENT_USER_TIMEOUT_MS = 10_000

async function readUser(response: Response): Promise<User> {
  return toUser(await response.json())
}

// Reads the current user, giving up after 10 s, also on a body that never completes.
// AbortSignal.any needs Safari 17.4, so the caller cancels through the same controller.
async function readCurrentUser(request: AbortController): Promise<User> {
  const timeout = setTimeout(
    () => request.abort(new DOMException('', 'TimeoutError')),
    CURRENT_USER_TIMEOUT_MS,
  )
  try {
    return await readUser(
      await apiRequest('me', { signal: request.signal, sessionCheck: false }),
    )
  } finally {
    clearTimeout(timeout)
  }
}

// Who a join or a confirmation left signed in; undefined when loading them fails.
async function readSignedInUser(): Promise<User | undefined> {
  try {
    return await readUser(await apiRequest('me', { sessionCheck: false }))
  } catch {
    return undefined
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const userRef = useRef<User>(undefined)
  // Sign-ins made in this tab; Log out compares it with the value at its press.
  const signIns = useRef(0)
  // Kept here: the frame, and with it the menu, is remounted while a Log out runs.
  const [loggingOut, setLoggingOut] = useState(false)
  const leaving = useRef<Promise<void>>(undefined)
  const logoutFailureListeners = useRef(new Set<() => void>())
  // The pending startup retry: what had focus and on which path it was pressed.
  const startupPress = useRef<{ focused: Element | null; path: string }>(
    undefined,
  )
  const startupFocus = useRef(false)

  // Writes the ref with the state, so a 401 that arrives before the next render sees it.
  const apply = useCallback((next: AuthState) => {
    userRef.current = next.status === 'user' ? next.user : undefined
    setState(next)
  }, [])

  // A sign-in replaces the session: older requests no longer speak for it.
  const signedIn = useCallback(() => {
    startSessionEpoch()
    signIns.current += 1
    // The new session starts idle, whatever the Log out of the old one is doing.
    leaving.current = undefined
    setLoggingOut(false)
  }, [])

  useEffect(() => {
    const request = new AbortController()
    // Set by the cleanup only: an abort by the time limit is an error to show.
    let cancelled = false
    const epoch = currentSessionEpoch()
    // After a sign-in the answer is about a session that was replaced.
    const ignored = () => cancelled || epoch !== currentSessionEpoch()
    // A retry that found out who is logged in hands focus to the page that opens, unless
    // the person has left the page or moved focus meanwhile.
    const answered = (next: AuthState) => {
      const press = startupPress.current
      startupPress.current = undefined
      if (
        press &&
        press.path === window.location.pathname &&
        focusUnmoved(press.focused)
      ) {
        startupFocus.current = true
      }
      apply(next)
    }
    readCurrentUser(request)
      .then((user) => {
        if (!ignored()) {
          answered({ status: 'user', user })
        }
      })
      .catch((error: unknown) => {
        if (ignored()) {
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          answered({ status: 'anonymous' })
        } else {
          startupPress.current = undefined
          apply({ status: 'error' })
        }
      })
    return () => {
      cancelled = true
      request.abort()
    }
  }, [attempt, apply])

  // Ends the session of the person on screen, remembering the page that sent the request.
  const endSession = useCallback(
    ({ pathname, search }: SentFrom) => {
      if (!userRef.current) {
        return
      }
      // The sending page; its latest query string when it is still open.
      const here = window.location
      apply({
        status: 'anonymous',
        sessionEnded: {
          path: pathname + (here.pathname === pathname ? here.search : search),
        },
      })
    },
    [apply],
  )

  useEffect(() => {
    setUnauthorizedHandler(endSession)
    return () => setUnauthorizedHandler(undefined)
  }, [endSession])

  useEffect(() => {
    // Who is logged in after a refusal: another role replaces the person on screen, no
    // session ends it, anything else leaves the refusal as it is.
    async function checkRole(sentFrom: SentFrom, epoch: number) {
      // Dropped after a sign-in, a Log out or a session end that happened meanwhile.
      const stale = () => epoch !== currentSessionEpoch() || !userRef.current
      let user: User
      try {
        user = await readCurrentUser(new AbortController())
      } catch (error) {
        if (!stale() && error instanceof ApiError && error.status === 401) {
          endSession(sentFrom)
        }
        return
      }
      if (!stale() && user.role !== userRef.current?.role) {
        startSessionEpoch()
        apply({ status: 'user', user })
      }
    }

    // One check for the refusals that arrive while it runs.
    let running: { epoch: number; done: Promise<void> } | undefined
    setForbiddenHandler((sentFrom) => {
      if (!userRef.current) {
        return Promise.resolve()
      }
      const epoch = currentSessionEpoch()
      if (running?.epoch === epoch) {
        return running.done
      }
      const check = { epoch, done: Promise.resolve() }
      running = check
      check.done = checkRole(sentFrom, epoch).finally(() => {
        if (running === check) {
          running = undefined
        }
      })
      return check.done
    })
    return () => setForbiddenHandler(undefined)
  }, [apply, endSession])

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiRequest('auth/login', {
        method: 'POST',
        body: { email, password },
        sessionCheck: false,
      })
      const user = await readUser(response)
      signedIn()
      apply({ status: 'user', user })
      return user
    },
    [apply, signedIn],
  )

  const setPasswordWithLink = useCallback(
    async (token: string, password: string) => {
      const response = await apiRequest('password-links', {
        method: 'POST',
        body: { token, password },
        sessionCheck: false,
      })
      const user = await readUser(response)
      clearReturnTo()
      signedIn()
      apply({ status: 'user', user })
      return user
    },
    [apply, signedIn],
  )

  const joinWithLink = useCallback(
    async (token: string, details?: JoinDetails) => {
      const mailed = await joinWithToken(token, details)
      if (mailed) {
        return mailed
      }
      // The join answers with an id only. When /me fails now, the account and the
      // session exist, so the status becomes `error` and `retry` loads them; the join is
      // done, so this is not a failure of the join.
      const user = await readSignedInUser()
      // With details a visitor got a new account and session; a student's join keeps theirs.
      if (details) {
        signedIn()
      }
      apply(user ? { status: 'user', user } : { status: 'error' })
      return user
    },
    [apply, signedIn],
  )

  const verifyEmail = useCallback(
    async (token: string) => {
      const teacherName = await sendEmailVerification(token)
      // The cookie already belongs to the new account: the old session ends here.
      clearReturnTo()
      signedIn()
      const user = await readSignedInUser()
      apply(user ? { status: 'user', user } : { status: 'error' })
      return teacherName
    },
    [apply, signedIn],
  )

  const updateProfile = useCallback(
    async (name: string, timeZone: string, nativeLanguage?: string) => {
      const epoch = currentSessionEpoch()
      const user = await sendProfile({ name, timeZone, nativeLanguage })
      // A late answer must not bring back a user who has logged out meanwhile, also when
      // another person has signed in since.
      if (epoch === currentSessionEpoch() && userRef.current) {
        apply({ status: 'user', user })
      }
      return user
    },
    [apply],
  )

  const sendLogout = useCallback(async () => {
    const signInsAtPress = signIns.current
    // After a newer sign-in in this tab the answer, whatever it is, is about a session
    // that was already replaced.
    const stale = () => signIns.current !== signInsAtPress
    try {
      await apiRequest('auth/logout', { method: 'POST', sessionCheck: false })
    } catch (error) {
      if (!stale() && !(error instanceof ApiError && error.status === 401)) {
        throw error
      }
    }
    if (stale()) {
      return
    }
    clearReturnTo()
    startSessionEpoch()
    apply({ status: 'anonymous', loggedOut: true })
  }, [apply])

  const logout = useCallback(() => {
    if (leaving.current) {
      return leaving.current
    }
    const request: Promise<void> = sendLogout()
      .catch((error: unknown) => {
        logoutFailureListeners.current.forEach((listener) => listener())
        throw error
      })
      .finally(() => {
        // A newer sign-in may have a Log out of its own running by now.
        if (leaving.current === request) {
          leaving.current = undefined
          setLoggingOut(false)
        }
      })
    leaving.current = request
    setLoggingOut(true)
    return request
  }, [sendLogout])

  const watchLogoutFailure = useCallback((listener: () => void) => {
    const listeners = logoutFailureListeners.current
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  const clearLoggedOut = useCallback(() => {
    setState((prev) =>
      prev.status === 'anonymous' && prev.loggedOut
        ? { status: 'anonymous', sessionEnded: prev.sessionEnded }
        : prev,
    )
  }, [])

  const retry = useCallback(() => {
    apply({ status: 'loading' })
    setAttempt((current) => current + 1)
  }, [apply])

  const retryStartup = useCallback(() => {
    startupPress.current = {
      focused: document.activeElement,
      path: window.location.pathname,
    }
    apply({ status: 'error', retrying: true })
    setAttempt((current) => current + 1)
  }, [apply])

  const focusNextTitle = useCallback(() => {
    startupFocus.current = true
  }, [])

  const takeStartupFocus = useCallback(() => {
    const take = startupFocus.current
    startupFocus.current = false
    return take
  }, [])

  const value = useMemo(
    () => ({
      state,
      login,
      logout,
      loggingOut,
      watchLogoutFailure,
      clearLoggedOut,
      setPasswordWithLink,
      joinWithLink,
      verifyEmail,
      updateProfile,
      retry,
      retryStartup,
      focusNextTitle,
      takeStartupFocus,
    }),
    [
      state,
      login,
      logout,
      loggingOut,
      watchLogoutFailure,
      clearLoggedOut,
      setPasswordWithLink,
      joinWithLink,
      verifyEmail,
      updateProfile,
      retry,
      retryStartup,
      focusNextTitle,
      takeStartupFocus,
    ],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return value
}
