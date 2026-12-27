import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigationType } from 'react-router'
import { useAuth, type Role } from '../auth/AuthProvider'
import styles from './AppFrame.module.css'
import {
  revealCoveredFocus,
  TOUCH_RELEASE_EVENTS,
  useKeepFieldClear,
} from './keepFieldClear'
import { LeaveGuardProvider } from './LeaveGuard'
import { LiveBarShown } from './liveBarShown'
import { MAIN_ID } from './Page'
import { Rail } from './Rail'
import { StatusMessage } from './StatusMessage'
import {
  useDictionaryEntry,
  type DictionaryEntryState,
} from './useDictionaryEntry'
import { useIsWide } from './useIsWide'

// The banner text, read in the language active when the request failed: an error already on
// screen does not change language by itself (web-client R20).
const LogoutFailed = createContext<string | undefined>(undefined)

/** The failed Log out banner; pages render it under their h1, inside `<main>`. */
export function FrameBanner() {
  const message = useContext(LogoutFailed)
  return message === undefined ? null : (
    <StatusMessage tone="danger">{message}</StatusMessage>
  )
}

// A page marks a push that changes only its query string (a pager press) with this state, so
// the frame does not treat it as a view change (web-client R36).
export const OWN_QUERY_CHANGE = { ownQueryChange: true } as const

// After a view change the new page's h1 gets focus. Not on the first render, and not on
// REPLACE: redirects and first loads are not a view change the person made. A sign-in is one,
// but it replaces the entry too, so this hook ignores it and the sign-in pages ask for the
// focus themselves (`focusNextTitle`).
// Not either when only the query string changed and that was a Back or Forward or the page's
// own push; a link to the same path with another query is still a view change.
// A change from one signed-in role to another (a 403 found it) is the exception to REPLACE:
// the redirect removed the pressed control, so the new cabinet's h1 gets focus.
// The last handled key and path (not "first run") keep StrictMode's second effect run quiet.
function useFocusHeadingOnNavigation(
  column: RefObject<HTMLElement | null>,
  role: Role | undefined,
) {
  const location = useLocation()
  const navigationType = useNavigationType()
  const handledKey = useRef(location.key)
  const handledPath = useRef(location.pathname)
  const handledRole = useRef(role)
  const ownQuery =
    (location.state as typeof OWN_QUERY_CHANGE | null)?.ownQueryChange === true
  useEffect(() => {
    // Signing in or out is no switch: take the role as it is.
    if (handledRole.current === undefined || role === undefined) {
      handledRole.current = role
    }
    if (handledKey.current === location.key) return
    const switched = handledRole.current !== role
    handledRole.current = role
    handledKey.current = location.key
    const samePath = handledPath.current === location.pathname
    handledPath.current = location.pathname
    if (navigationType === 'REPLACE' && !switched) return
    if (samePath && (navigationType === 'POP' || ownQuery)) return
    column.current?.querySelector('h1')?.focus()
  }, [location.key, location.pathname, navigationType, ownQuery, column, role])
}

// A frame rendered on its own, without the app, has nowhere to keep the answer.
const NO_DICTIONARY_ENTRY: DictionaryEntryState = [undefined, () => undefined]

// `banner` is the student's live lesson bar: a page calls the API, the frame only places it.
export function AppFrame({
  banner,
  dictionaryEntry = NO_DICTIONARY_ENTRY,
}: {
  banner?: ReactNode
  dictionaryEntry?: DictionaryEntryState
}) {
  const { state, logout, loggingOut, watchLogoutFailure } = useAuth()
  const departingControlHadFocus = useRef(false)
  const captureFocus = useCallback(() => {
    // Read focus before React can remove the old navigation or Back button.
    departingControlHadFocus.current = Boolean(
      document.activeElement?.closest('[data-frame-layout], [data-frame-back]'),
    )
  }, [])
  const wide = useIsWide(captureFocus)
  const location = useLocation()
  // A failed Log out banner stays on the page open when the request failed: another pathname
  // or layout drops it for good. A replace of the entry or a query change keeps it.
  const view = `${location.pathname}:${wide}`
  const [shownView, setShownView] = useState(view)
  const [logoutMessage, setLogoutMessage] = useState<string>()
  if (shownView !== view) {
    setShownView(view)
    setLogoutMessage(undefined)
  }
  const column = useRef<HTMLDivElement>(null)
  const profileButton = useRef<HTMLButtonElement>(null)
  const { t, i18n } = useTranslation()
  useFocusHeadingOnNavigation(
    column,
    state.status === 'user' ? state.user.role : undefined,
  )

  // The navigation remounts to close its menu, but the outlet and page controls stay.
  useLayoutEffect(() => {
    if (departingControlHadFocus.current) {
      departingControlHadFocus.current = false
      profileButton.current?.focus({ preventScroll: true })
    }
  }, [wide])

  // Subscribed, not read from the press: the request can outlive this frame, and a
  // failure that arrives while no frame is open is not shown later.
  useEffect(
    () =>
      watchLogoutFailure(() => setLogoutMessage(i18n.t('header.logoutError'))),
    [watchLogoutFailure, i18n],
  )

  const onLogout = useCallback(() => {
    setLogoutMessage(undefined)
    // The failure reaches the banner through the subscription above.
    logout().catch(() => undefined)
  }, [logout])

  const user = state.status === 'user' ? state.user : undefined
  // On a phone the arriving "Dictionary" entry moves a link under "More" and removes it from
  // the bar: focus that was on it goes to "More", not to the body (web-client R36).
  const focusedInNavigation = useRef<Element | null>(null)
  const noteFocus = useCallback(() => {
    const focused = document.activeElement
    focusedInNavigation.current = focused?.closest('[data-frame-layout]')
      ? focused
      : null
  }, [])
  const showDictionary = useDictionaryEntry(user, dictionaryEntry, noteFocus)
  useLayoutEffect(() => {
    const focused = focusedInNavigation.current
    focusedInNavigation.current = null
    if (focused && !focused.isConnected) {
      document
        .querySelector<HTMLElement>('[data-frame-layout] [data-item="more"]')
        ?.focus({ preventScroll: true })
    }
  }, [showDictionary])
  // A student's focused control stays clear of the live lesson bar (web-live-lesson R4-S22,
  // S29). Presses are recorded all the time, so that one that began before the bar appeared
  // is known; only the focus handler waits for the bar.
  const [liveBarShown, setLiveBarShown] = useState(false)
  const fieldClear = useKeepFieldClear(column, TOUCH_RELEASE_EVENTS, 'controls')
  // After the bar's own effects: its height is set and reserved.
  useEffect(() => {
    if (liveBarShown && column.current) revealCoveredFocus(column.current)
  }, [liveBarShown])
  const navigation = user ? (
    <Rail
      user={user}
      wide={wide}
      profileButton={profileButton}
      loggingOut={loggingOut}
      onLogout={onLogout}
      hideDictionary={!showDictionary}
    />
  ) : null

  return (
    // The page registers its unsaved changes; the rail asks it before it leaves (R8).
    <LeaveGuardProvider>
      <LogoutFailed value={logoutMessage}>
        {/* Only the signed-in frame has navigation to skip; the anonymous and loading
            not-found pages stay bare (web-client R44). */}
        {user ? (
          <a
            href={`#${MAIN_ID}`}
            className={styles.skipLink}
            onClick={(event) => {
              // Move focus without adding a hash to the router's URL.
              event.preventDefault()
              document.getElementById(MAIN_ID)?.focus()
            }}
          >
            {t('frame.skipToMain')}
          </a>
        ) : null}
        <div className={user && (wide ? styles.withRail : styles.withTabs)}>
          {wide ? navigation : null}
          <div
            ref={column}
            className={styles.column}
            onFocus={liveBarShown ? fieldClear.onFocus : undefined}
            onPointerDown={fieldClear.onPointerDown}
          >
            <Outlet context={wide} />
          </div>
          {/* Outside the column, which is a size container, and after it, so that its read
              follows the page's own. */}
          {user?.role === 'STUDENT' ? (
            <LiveBarShown value={setLiveBarShown}>{banner}</LiveBarShown>
          ) : null}
          {wide ? null : navigation}
        </div>
      </LogoutFailed>
    </LeaveGuardProvider>
  )
}
