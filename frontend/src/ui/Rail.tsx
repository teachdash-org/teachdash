import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  Link,
  matchPath,
  useLocation,
  useMatch,
  useNavigate,
} from 'react-router'
import type { User } from '../auth/AuthProvider'
import { setUiLanguage } from '../i18n'
import { icons, type IconName } from './icons'
import { useLeaveGuard } from './LeaveGuard'
import { Menu, type MenuTriggerProps } from './Menu'
import styles from './Rail.module.css'
import { useUiLanguages } from './useUiLanguages'

export const cabinetTitle = {
  ADMIN: 'rail.teachers',
  TEACHER: 'rail.courses',
  STUDENT: 'cabinet.student',
} as const

export type RoleItem = {
  to: string
  icon: IconName
  label: string
  // Route patterns on which the item is current: its own routes only.
  current: { path: string; end: boolean }[]
}

const DICTIONARY_PATH = '/student/vocabulary'

const roleItems: Record<User['role'], RoleItem[]> = {
  ADMIN: [
    {
      to: '/admin',
      icon: 'people',
      label: 'rail.teachers',
      current: [{ path: '/admin', end: false }],
    },
  ],
  TEACHER: [
    {
      to: '/teacher',
      icon: 'book',
      label: 'rail.courses',
      current: [
        { path: '/teacher', end: true },
        { path: '/teacher/courses', end: false },
      ],
    },
    {
      to: '/teacher/students',
      icon: 'people',
      label: 'rail.students',
      current: [{ path: '/teacher/students', end: false }],
    },
  ],
  STUDENT: [
    {
      to: '/student',
      icon: 'home',
      label: 'rail.home',
      current: [
        { path: '/student', end: true },
        { path: '/student/courses', end: false },
      ],
    },
    {
      to: '/student/homework',
      icon: 'todo',
      label: 'rail.homework',
      current: [{ path: '/student/homework', end: false }],
    },
    {
      to: '/student/teachers',
      icon: 'people',
      label: 'rail.teachers',
      current: [{ path: '/student/teachers', end: false }],
    },
    {
      to: DICTIONARY_PATH,
      icon: 'book',
      label: 'rail.dictionary',
      current: [{ path: DICTIONARY_PATH, end: false }],
    },
  ],
}

// The phone tab bar's limit, counting the links, "More" and Profile (web-client R47).
const TAB_BAR_MAX_COLUMNS = 4

// The frame wants the Profile button of the layout shown, to hand focus over.
const ProfileButtonRef =
  createContext<RefObject<HTMLButtonElement | null> | null>(null)

// Defined once, so the opener keeps its identity (and its focus) across renders.
function ProfileTrigger({ ref, ...props }: MenuTriggerProps) {
  const { t } = useTranslation()
  const onProfile = useMatch('/profile') !== null
  const frameRef = useContext(ProfileButtonRef)
  const Icon = icons.profile
  const Chevron = icons.chevRight
  return (
    <button
      {...props}
      ref={(node) => {
        ref.current = node
        if (frameRef) frameRef.current = node
      }}
      type="button"
      className={styles.item}
      data-item="profile"
      aria-current={onProfile ? 'page' : undefined}
    >
      <span className={styles.iconRow}>
        <Icon size="rail" />
        <Chevron size="small" />
      </span>
      <span>{t('header.profile')}</span>
    </button>
  )
}

// Whether the current page is one of the links under "More".
const MoreCurrent = createContext(false)

// Defined once, as ProfileTrigger is.
function MoreTrigger({ ref, ...props }: MenuTriggerProps) {
  const { t } = useTranslation()
  const current = useContext(MoreCurrent)
  const Icon = icons.more
  return (
    <button
      {...props}
      ref={ref}
      type="button"
      className={styles.item}
      data-item="more"
      aria-current={current ? 'page' : undefined}
    >
      <Icon size="rail" />
      <span>{t('rail.more')}</span>
    </button>
  )
}

// The role destination and Profile menu are shared across both layouts.
export function Rail({
  user,
  wide,
  profileButton,
  loggingOut,
  onLogout,
  links: allLinks = roleItems[user.role],
  hideDictionary = false,
}: {
  user: User
  wide: boolean
  profileButton: RefObject<HTMLButtonElement | null>
  loggingOut: boolean
  onLogout: () => void
  /** The navigation links, in priority order; the role's own by default. */
  links?: RoleItem[]
  /** Leaves the student's "Dictionary" link out (web-client R36). */
  hideDictionary?: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  // While the page has unsaved changes, a plain click on a rail link, "Profile" or "Log out"
  // asks "Discard changes?" first; the leave runs once it is confirmed (web-content-items
  // R8-S25, R8-S37). Idle otherwise.
  const guard = useLeaveGuard()
  const { codes, labels, current } = useUiLanguages()
  const { pathname } = useLocation()
  // Left out before the bar is split, so that "More" follows from the count.
  const links = hideDictionary
    ? allLinks.filter((item) => item.to !== DICTIONARY_PATH)
    : allLinks
  // A bar that would pass the limit keeps its first links and puts the rest under "More".
  const overflows = !wide && links.length + 1 > TAB_BAR_MAX_COLUMNS
  const shownLinks = overflows ? links.slice(0, TAB_BAR_MAX_COLUMNS - 2) : links
  const moreLinks = overflows ? links.slice(TAB_BAR_MAX_COLUMNS - 2) : []
  const isCurrent = (item: RoleItem) =>
    item.current.some((route) => matchPath(route, pathname))
  const nav = useRef<HTMLElement>(null)
  const [touchPressed, setTouchPressed] = useState<string>()

  useLayoutEffect(() => {
    const bar = nav.current
    if (wide || !bar || typeof ResizeObserver === 'undefined') return
    const property = '--tabbar-occupied-height'
    const rootStyle = document.documentElement.style
    const reserveBarHeight = () => {
      const height = bar.getBoundingClientRect().height
      if (height > 0) rootStyle.setProperty(property, `${height}px`)
    }
    const observer = new ResizeObserver(reserveBarHeight)
    observer.observe(bar, { box: 'border-box' })
    reserveBarHeight()
    return () => {
      observer.disconnect()
      rootStyle.removeProperty(property)
    }
  }, [wide])

  // Native :active can wait for touch release. Show the held state without
  // taking over the link or button's native activation or pointer capture.
  function startTouchPress(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'touch' || !event.isPrimary) return
    const target =
      event.target instanceof Element ? event.target.closest('button, a') : null
    if (!target || target.parentElement !== event.currentTarget) return
    // A button is told by its `data-item`, a link by its address.
    setTouchPressed(
      target.getAttribute('data-item') ??
        target.getAttribute('href') ??
        undefined,
    )
  }

  function endTouchPress(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'touch' && event.isPrimary) {
      setTouchPressed(undefined)
    }
  }

  // A link chosen in a menu. A plain click: the router navigates, the browser does not load.
  // With unsaved changes it asks first, and "Keep editing" returns to the menu button, since
  // the menu has closed.
  function openFromMenu(
    to: string,
    opener: HTMLButtonElement,
    event: MouseEvent<HTMLElement>,
  ) {
    opener.focus()
    const proceed = () => void navigate(to)
    if (guard.guardClick(event, proceed, opener)) return
    event.preventDefault()
    proceed()
  }

  const items = (
    <>
      {shownLinks.map((item) => {
        const Icon = icons[item.icon]
        const current = isCurrent(item)
        return (
          <Link
            key={item.to}
            to={item.to}
            className={styles.item}
            aria-current={current ? 'page' : undefined}
            data-touch-pressed={touchPressed === item.to ? '' : undefined}
            onClick={(event) => {
              // A prevented click is not followed by the router: it navigates on confirm.
              guard.guardClick(event, () => void navigate(item.to))
            }}
          >
            <Icon size="rail" />
            <span>{t(item.label)}</span>
          </Link>
        )
      })}
      {moreLinks.length > 0 && (
        <MoreCurrent value={moreLinks.some(isCurrent)}>
          <Menu
            trigger={MoreTrigger}
            name={t('rail.more')}
            placement="above"
            groups={[
              {
                id: 'more',
                actions: moreLinks.map((item) => ({
                  id: item.to,
                  label: t(item.label),
                  icon: item.icon,
                  href: item.to,
                  current: isCurrent(item),
                  onSelect: (opener, event) =>
                    openFromMenu(item.to, opener, event),
                })),
              },
            ]}
          />
        </MoreCurrent>
      )}
      <Menu
        trigger={ProfileTrigger}
        name={user.name}
        roleLabel={t(`roles.${user.role}`)}
        placement={wide ? 'right' : 'above'}
        groups={[
          {
            id: 'profile',
            actions: [
              {
                id: 'profile',
                label: t('header.profile'),
                icon: 'profile',
                href: '/profile',
                onSelect: (opener, event) =>
                  openFromMenu('/profile', opener, event),
              },
            ],
          },
          {
            id: 'language',
            label: t('uiLanguage.menuLabel'),
            actions: codes.map((code) => ({
              id: code,
              kind: 'radio' as const,
              checked: code === current,
              label: labels[code],
              lang: code,
              onSelect: (opener: HTMLButtonElement) => {
                opener.focus()
                void setUiLanguage(code)
              },
            })),
          },
          {
            id: 'logout',
            actions: [
              {
                id: 'logout',
                label: t(loggingOut ? 'header.loggingOut' : 'header.logout'),
                icon: 'logOut',
                busy: loggingOut,
                onSelect: (opener) => {
                  opener.focus()
                  // Asks first with unsaved changes. The draft is dropped only when the
                  // page leaves, so a failed Log out keeps it and the guard (M22).
                  guard.leave(() => {
                    ;(profileButton.current ?? opener).focus()
                    onLogout()
                  }, opener)
                },
              },
            ],
          },
        ]}
      />
    </>
  )
  const navLabel = t('rail.label')

  return (
    <ProfileButtonRef value={profileButton}>
      {wide ? (
        <div className={styles.rail} data-frame-layout="rail">
          <p className={styles.wordmark} translate="no">
            {t('app.name')}
          </p>
          <nav className={styles.railNav} aria-label={navLabel}>
            {items}
          </nav>
        </div>
      ) : (
        <nav
          ref={nav}
          className={styles.tabBar}
          aria-label={navLabel}
          data-frame-layout="tabs"
          data-columns={Math.min(links.length + 1, TAB_BAR_MAX_COLUMNS)}
          data-touch-pressed={
            touchPressed === 'profile' || touchPressed === 'more'
              ? touchPressed
              : undefined
          }
          onPointerDown={startTouchPress}
          onPointerUp={endTouchPress}
          onPointerCancel={endTouchPress}
          onLostPointerCapture={endTouchPress}
          onContextMenu={() => setTouchPressed(undefined)}
        >
          {items}
        </nav>
      )}
    </ProfileButtonRef>
  )
}
