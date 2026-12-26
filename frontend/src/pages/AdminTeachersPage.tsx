import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigationType, useSearchParams } from 'react-router'
import {
  createTeacher,
  deactivateTeacher,
  correctTeacherEmail,
  issueResetLink,
  LinkNotShownError,
  type LinkAnswer,
  listTeachersPage,
  reactivateTeacher,
  teacherStatus,
  type Teacher,
  type TeacherStatus,
  type TeacherStudent,
} from '../api/adminTeachers'
import { ApiError, isForbidden, errorMessage } from '../api/client'
import { timeZoneOptions, defaultTimeZone } from '../timeZones'
import { FrameBanner, OWN_QUERY_CHANGE } from '../ui/AppFrame'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { CorrectEmailDialog } from '../ui/CorrectEmailDialog'
import { DataTable, DataTableRow, type DataTableColumn } from '../ui/DataTable'
import { Dialog, DialogActions } from '../ui/Dialog'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Form } from '../ui/Form'
import { LanguageSelect } from '../ui/LanguageSelect'
import { MAX_QUERY, PAGE_PATTERN, readPage, readQuery } from '../ui/listQuery'
import {
  IssuedLink,
  type CopyStatus,
  type IssuedLinkFocus,
} from '../ui/IssuedLink'
import { MailedLinkNotice, type SendAgainResult } from '../ui/MailedLinkNotice'
import { NoticeSlot } from '../ui/NoticeSlot'
import { Page, PageContent } from '../ui/Page'
import { PageHeader } from '../ui/PageHeader'
import { Pager } from '../ui/Pager'
import { RowMessage } from '../ui/RowMessage'
import { SearchField } from '../ui/SearchField'
import { Stack } from '../ui/Stack'
import { TimeZoneCell } from '../ui/TimeZoneCell'
import { TimeZoneSelect } from '../ui/TimeZoneSelect'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage, type StatusTone } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextInput } from '../ui/TextInput'
import { TextLink } from '../ui/TextLink'
import { Toolbar } from '../ui/Toolbar'
import { LiveStatus } from '../ui/LiveStatus'
import { useDebouncedCallback } from '../ui/useDebouncedCallback'
import { useFieldErrors } from '../ui/useFieldErrors'
import { missingFields, USER_FIELDS } from '../userRules'
import { StudentLookup } from './StudentLookup'
import { useStudentLinkRequest } from './useStudentLinkRequest'
import { useRefocusAfterError } from './useSubmit'
import type { IconName } from '../ui/icons'
import {
  aboveTheList,
  afterPress,
  NO_MESSAGES,
  withoutRow,
  type Messages,
} from './rowMessages'

const badges: Record<TeacherStatus, { tone: StatusTone; icon: IconName }> = {
  ACTIVE: { tone: 'success', icon: 'right' },
  WAITING: { tone: 'neutral', icon: 'clock' },
  DEACTIVATED: { tone: 'neutral', icon: 'ban' },
}

const PAGE_SIZE = 20

// What the last successful response showed: the rows, the total and the view they belong to.
type Loaded = { teachers: Teacher[]; total: number; q: string; page: number }

// The just-created teacher kept first in the view it was looked up for, with the lookup's data.
type Pin = { teacher: Teacher; q: string; page: number }

// The one box the page shows: the link of R3, or (mail mode) the notice that a link was sent.
// A notice for a create with no usable id has id '' and matches no row.
type ShownLink = {
  id: string
  name: string
  // The control that issued the link: Close returns focus to it while it is still there and enabled, else to Add teacher.
  // A reactivation passes none: its box closes to Add teacher.
  issuer?: HTMLButtonElement
  // A teacher just created has no password, so her link is an invite link.
  hasPassword?: boolean
  // The link field takes focus on appearing: the box it replaces held the focus.
  focusLink?: boolean
  // The notice's "Wrong address?" takes focus on appearing: the dialog that corrected the
  // address held the focus.
  focusCorrect?: boolean
  // A found student's box: it stands in the lookup section, not in a row or above the list.
  // `onDeactivated` tells the section that a resend found the account deactivated.
  student?: { onDeactivated: () => void }
} & ({ kind: 'link'; link: string } | { kind: 'mailed'; mailedTo: string })

// A box as placed: `box` counts the boxes, so a new one remounts its notice (a resend and a move
// keep it).
type PlacedLink = ShownLink & { box: number }

// The action a row's request runs, so only the pressed button shows its busy label.
type RowAction =
  'invite' | 'reset' | 'reactivate' | 'deactivate' | 'resend' | 'correct'

// Where focus goes after the reload of a row action; a row that has left the view passes it to
// Add teacher. 'add': the row takes none (the pressed button already has it). 'deactivate': her
// "Deactivate", which also takes it before the reload lands; 'current': the button the row now
// shows in place of the pressed one; 'viewFailed': no row, the list of another view failed.
type Refocus =
  'reactivate' | 'link' | 'deactivate' | 'add' | 'current' | 'viewFailed'

function TeacherRow({
  teacher,
  from,
  busyAction,
  justAdded,
  message,
  linkBox,
  refocus,
  onRefocused,
  onDeactivate,
  onReactivate,
  onLink,
}: {
  teacher: Teacher
  // The list's query string (`?q=an&page=2` or empty): the teacher page's back button returns to it.
  from: string
  busyAction: RowAction | undefined
  justAdded: boolean
  message?: string
  linkBox?: ReactNode
  // Put focus on the button the row shows after the reload: its Reactivate (after a
  // deactivation), its link button (after a reactivation) or its "Deactivate" (after a failed one).
  refocus: Refocus | undefined
  onRefocused: () => void
  onDeactivate: (opener: HTMLElement) => void
  onReactivate: (button: HTMLButtonElement) => void
  onLink: (issuer: HTMLButtonElement) => void
}) {
  const { t } = useTranslation()
  const status = teacherStatus(teacher)
  const busy = busyAction !== undefined
  // An issuing button's identity is tied to its action across list reloads.
  const linkAction = teacher.hasPassword ? 'reset' : 'invite'
  const reactivate = useRef<HTMLButtonElement>(null)
  const linkButton = useRef<HTMLButtonElement>(null)
  const deactivate = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (refocus === 'deactivate' && deactivate.current) {
      // Back and Forward rebuilt the row, so the dialog found no opener. The intent stays: the
      // reload may still drop the row.
      if (focusUnmoved(deactivate.current)) {
        deactivate.current.focus()
      }
    } else if (
      refocus === 'reactivate' &&
      !teacher.active &&
      reactivate.current
    ) {
      // Only when focus was lost with the old button, not when the admin has moved on.
      if (focusUnmoved(reactivate.current)) {
        reactivate.current.focus()
      }
      onRefocused()
    } else if (refocus === 'link' && teacher.active && linkButton.current) {
      // Lost with the Reactivate button (Safari leaves it on <main>); the box, the notice and
      // the alert take no focus.
      if (focusUnmoved(linkButton.current)) {
        linkButton.current.focus()
      }
      onRefocused()
    } else if (refocus === 'current') {
      // Focus was lost with the pressed button: the page has checked it.
      const button = linkButton.current ?? reactivate.current
      if (button && focusUnmoved(button)) {
        button.focus()
      }
      onRefocused()
    }
  }, [refocus, teacher.active, onRefocused])

  const actions = teacher.active ? (
    <ButtonRow flush>
      <Button
        key={linkAction}
        ref={linkButton}
        variant="quiet"
        icon="link"
        rowAction
        disabled={busy}
        busy={busyAction === linkAction}
        busyLabel={t(`adminTeachers.busy.${linkAction}Link`)}
        onClick={(event) => onLink(event.currentTarget)}
      >
        {teacher.hasPassword
          ? t('adminTeachers.actions.resetLink')
          : t('adminTeachers.actions.inviteLink')}
      </Button>
      <Button
        ref={deactivate}
        variant="dangerText"
        icon="userOff"
        rowAction
        disabled={busy}
        onClick={(event) => onDeactivate(event.currentTarget)}
      >
        {t('adminTeachers.actions.deactivate')}
      </Button>
    </ButtonRow>
  ) : (
    <ButtonRow flush>
      <Button
        key="reactivate"
        ref={reactivate}
        variant="quiet"
        icon="userCheck"
        rowAction
        disabled={busy}
        busy={busyAction === 'reactivate'}
        busyLabel={t('adminTeachers.busy.reactivate')}
        onClick={(event) => onReactivate(event.currentTarget)}
      >
        {t('adminTeachers.actions.reactivate')}
      </Button>
    </ButtonRow>
  )

  return (
    <DataTableRow
      name={
        <TextLink
          to={`/admin/teachers/${encodeURIComponent(teacher.id)}`}
          state={{ title: teacher.name, from }}
        >
          {teacher.name}
        </TextLink>
      }
      badge={
        justAdded ? (
          <StatusBadge tone="neutral" icon="check" wrapLabelOnNarrow>
            {t('adminTeachers.justAdded')}
          </StatusBadge>
        ) : undefined
      }
      detail={teacher.email}
      cells={[
        <StatusBadge key="status" {...badges[status]} wrapLabelOnNarrow>
          {t(`adminTeachers.status.${status}`)}
        </StatusBadge>,
        <TimeZoneCell key="zone" id={teacher.timeZone} />,
        actions,
      ]}
      follow={
        message || linkBox ? (
          <Stack>
            {message ? (
              <RowMessage>
                <StatusMessage tone="danger">{message}</StatusMessage>
              </RowMessage>
            ) : null}
            {linkBox}
          </Stack>
        ) : undefined
      }
    />
  )
}

function CreateDialog({
  opener,
  fallbackFocus,
  onCancel,
  onCreated,
}: {
  opener: HTMLElement
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  onCreated: (created: {
    id?: string
    name: string
    email: string
    link?: string
    mailedTo?: string
  }) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [timeZone, setTimeZone] = useState(defaultTimeZone)
  const [nativeLanguage, setNativeLanguage] = useState('')
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const mounted = useRef(true)
  const [zones] = useState(timeZoneOptions)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const timeZoneRef = useRef<HTMLSelectElement>(null)
  const nativeLanguageRef = useRef<HTMLSelectElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  // The last failure was a 403 `FORBIDDEN`: nothing in the form is to be corrected.
  const refused = useRef(false)
  const fieldErrors = useFieldErrors([
    { ...USER_FIELDS.name, ref: nameRef },
    { ...USER_FIELDS.email, ref: emailRef },
    { ...USER_FIELDS.timeZone, ref: timeZoneRef },
    { ...USER_FIELDS.nativeLanguage, ref: nativeLanguageRef },
  ])
  const { errors } = fieldErrors
  useRefocusAfterError(nameRef, error, submitting)

  // Declared after the two above, so that it wins: a refused create has nothing to correct.
  useEffect(() => {
    if (error && !submitting && refused.current) {
      submitRef.current?.focus()
    }
  }, [error, submitting])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    setError(undefined)
    fieldErrors.clearAll()
    const missing = missingFields({ name, email, timeZone, nativeLanguage }, t)
    if (Object.keys(missing).length > 0) {
      fieldErrors.show(missing)
      return
    }
    fieldErrors.rememberFocus(event.currentTarget)
    inFlight.current = true
    setSubmitting(true)
    const submitted = { name, email, timeZone, nativeLanguage }
    try {
      const { id, link, mailedTo } = await createTeacher(submitted)
      onCreated({
        id,
        name: submitted.name,
        email: submitted.email,
        link,
        mailedTo,
      })
    } catch (failure) {
      if (!mounted.current) {
        return
      }
      refused.current = isForbidden(failure)
      if (failure instanceof ApiError && fieldErrors.place(failure)) {
        return
      }
      if (failure instanceof ApiError && failure.code === 'VALIDATION_FAILED') {
        setError(t('adminTeachers.create.validationFailed'))
      } else {
        setError(errorMessage(failure, t))
      }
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
      title={t('adminTeachers.create.title')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={nameRef}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      // The browser closed it anyway: unmount it, or keep it open while the request runs.
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={(event) => void onSubmit(event)}>
        <TextInput
          label={t('adminTeachers.create.name')}
          required
          disabled={submitting}
          value={name}
          onChange={(value) => {
            setName(value)
            fieldErrors.clear('name')
          }}
          error={errors.name}
          inputRef={nameRef}
        />
        <TextInput
          label={t('adminTeachers.create.email')}
          type="email"
          required
          disabled={submitting}
          value={email}
          onChange={(value) => {
            setEmail(value)
            fieldErrors.clear('email')
          }}
          error={errors.email}
          inputRef={emailRef}
        />
        <TimeZoneSelect
          label={t('adminTeachers.create.timeZone')}
          required
          disabled={submitting}
          value={timeZone}
          onChange={(value) => {
            setTimeZone(value)
            fieldErrors.clear('timeZone')
          }}
          error={errors.timeZone}
          inputRef={timeZoneRef}
          zones={zones}
        />
        <LanguageSelect
          label={t('adminTeachers.create.nativeLanguage')}
          ariaRequired
          disabled={submitting}
          value={nativeLanguage}
          onChange={(value) => {
            setNativeLanguage(value)
            fieldErrors.clear('nativeLanguage')
          }}
          error={errors.nativeLanguage}
          inputRef={nativeLanguageRef}
        />
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          <Button variant="secondary" disabled={submitting} onClick={onCancel}>
            {t('adminTeachers.create.cancel')}
          </Button>
          <Button
            ref={submitRef}
            type="submit"
            busy={submitting}
            busyLabel={t('adminTeachers.create.submitting')}
          >
            {t('adminTeachers.create.submit')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}

export function AdminTeachersPage() {
  const { t, i18n } = useTranslation()
  const title = t('rail.teachers')
  const columns = [
    {
      header: t('adminTeachers.columns.name'),
      size: 'primary',
      narrow: 'primary',
    },
    {
      header: t('adminTeachers.columns.status'),
      size: 'secondary',
      narrow: 'end-top',
    },
    {
      header: t('adminTeachers.columns.timeZone'),
      size: 'secondary',
      narrow: 'end-bottom',
    },
    {
      header: t('adminTeachers.columns.actions'),
      size: 'fit',
      narrow: 'full',
      kind: 'actions',
    },
  ] as const satisfies readonly DataTableColumn[]
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const rawQ = searchParams.get('q')
  const rawPage = searchParams.get('page')
  const q = readQuery(rawQ)
  const page = readPage(rawPage)
  const [draft, setDraft] = useState(q)
  const [loaded, setLoaded] = useState<Loaded>()
  const [status, setStatus] = useState('')
  const [loadError, setLoadError] = useState<string>()
  // A "Try again" press is pending: the error and its button stay.
  const [retrying, setRetrying] = useState(false)
  const [shownLink, setShownLink] = useState<PlacedLink>()
  // The page-level announcement of the notice: always rendered, written when a notice appears.
  const [announcement, setAnnouncement] = useState('')
  const [noticeHost] = useState(() => document.createElement('div'))
  const noticeFocus = useRef<HTMLElement | null>(null)
  // The box now shown, and a count that changes with every box: a "Send again" answer that finds
  // another count has lost its notice and is dropped (R8-S9).
  const shownRef = useRef<PlacedLink | undefined>(undefined)
  const shownSeq = useRef(0)
  const [creating, setCreating] = useState<{ opener: HTMLButtonElement }>()
  // The "Wrong address?" dialog: the notice it was opened from (kept by its box number, so a
  // later notice gets a fresh dialog) and the button that opened it.
  const [correcting, setCorrecting] = useState<{
    notice: PlacedLink
    opener: HTMLElement
  }>()
  const correctButton = useRef<HTMLButtonElement>(null)
  const [pin, setPin] = useState<Pin>()
  const [busyActions, setBusyActions] = useState<Record<string, RowAction>>({})
  const [confirming, setConfirming] = useState<{
    id: string
    name: string
    opener: HTMLElement
  }>()
  // The row actions' messages. A failure is dropped with the view; an instruction says what
  // to do next, so it outlives it.
  const [messages, setMessages] = useState<Messages>(NO_MESSAGES)
  const messageSeq = useRef(0)
  // The ids of the rows in the view, as a press reads them.
  const shownIds = useRef<ReadonlySet<string>>(new Set())
  // The row whose button takes focus once the reload that follows its action has landed;
  // `since` is the number of landed loads when that reload started, `pressed` the button the
  // action was started from.
  const [refocus, setRefocus] = useState<{
    id: string
    to: Refocus
    since: number
    pressed: RowAction
  }>()
  const landed = useRef(0)
  const reloadSince = useRef(0)
  const [linkCopy, setLinkCopy] = useState<CopyStatus>('idle')
  const addTeacher = useRef<HTMLButtonElement>(null)
  const studentEmail = useRef<HTMLInputElement>(null)
  const studentRequest = useStudentLinkRequest()
  const cancelDeactivate = useRef<HTMLButtonElement>(null)
  // Where the deactivate dialog's focus goes when its opener is gone: Add teacher, but only
  // while her row is not in the view. With her row in the view the opener was swapped for
  // Reactivate, which takes focus itself (the refocus intent); Add teacher would pre-empt it.
  const deactivateFallback = useRef<HTMLElement | null>(null)
  const linkFocus = useRef<IssuedLinkFocus | null>(null)
  // The pressed link button or "Reactivate" whose request failed: it takes focus back once it is
  // enabled.
  const failedButton = useRef<HTMLButtonElement | undefined>(undefined)
  // The number of row presses: with several rows running, only the latest one moves focus.
  const presses = useRef(0)
  const busyRef = useRef(new Map<string, RowAction>())
  const mounted = useRef(false)
  const loadSeq = useRef(0)
  // The latest load that has answered or failed: while it is behind `loadSeq`, a load runs.
  const settledSeq = useRef(0)
  // The view of the last landed load.
  const landedView = useRef({ q, page })
  // The pin lookup's own sequence, never shared with `loadSeq`.
  const pinSeq = useRef(0)
  // The latest pin lookup that has answered: while it is behind `pinSeq`, one runs.
  const pinSettled = useRef(0)
  // The pin as `load()` reads it (state is for the render).
  const pinRef = useRef<Pin | undefined>(undefined)
  // The pin ended because its repeated lookup failed: focus lost with its row goes to Add teacher.
  const pinLost = useRef(false)
  const searchField = useRef<HTMLInputElement>(null)
  // The view in the URL now: a load reads it when it is sent, not when the action began.
  const viewRef = useRef({ q, page })
  const setParamsRef = useRef(setSearchParams)
  // The next location change is this page's own (a search commit, the past-the-end replace):
  // the draft and the typing timer are left alone.
  const ownChange = useRef(false)
  // The view a past-the-end replace goes to: it is part of a reload, so it drops no message.
  const replacedView = useRef<{ q: string; page: number }>(undefined)
  // The next response is the answer to a search: it is announced (not a first load, a row
  // action or a retry).
  const announce = useRef<'search' | 'page' | false>(false)
  const retryPressed = useRef(false)
  // Another load removed the pressed "Try again" and failed too: the new one takes the focus.
  const focusRetry = useRef(false)
  const navigationType = useNavigationType()
  const lastLocation = useRef({ key: location.key, q, page })
  const listArea = useRef<HTMLDivElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const topPrevious = useRef<HTMLButtonElement>(null)
  const topNext = useRef<HTMLButtonElement>(null)
  const bottomPrevious = useRef<HTMLButtonElement>(null)
  const bottomNext = useRef<HTMLButtonElement>(null)
  // The pager button that has focus now, if any; kept when a press disables it, so the
  // focus rule can move on from it.
  const pagerFocus = useRef<RefObject<HTMLButtonElement | null> | null>(null)

  // Drops the failure messages and keeps the instructions.
  const dropFailure = useCallback(
    () =>
      setMessages(({ rows, noRow }) => ({
        rows: Object.fromEntries(
          Object.entries(rows).filter(([, message]) => message.instruction),
        ),
        noRow: noRow?.instruction ? noRow : undefined,
      })),
    [],
  )

  useEffect(() => {
    viewRef.current = { q, page }
    setParamsRef.current = setSearchParams
  })

  const setPinTo = useCallback((next: Pin | undefined) => {
    pinRef.current = next
    setPin(next)
  }, [])

  // One lookup of the teacher by email: the item with the created id, or undefined when the
  // lookup is not sent, fails, finds no such id or answers for another view. A 401 is handled
  // by the API client (session ended).
  const lookUp = useCallback(async function lookUp(
    id: string,
    email: string,
    view: { q: string; page: number },
    seq: number,
  ): Promise<Teacher | undefined> {
    if (email.length > MAX_QUERY) {
      return undefined
    }
    try {
      const result = await listTeachersPage({ page: 0, size: 100, q: email })
      const now = viewRef.current
      if (
        !mounted.current ||
        seq !== pinSeq.current ||
        now.q !== view.q ||
        now.page !== view.page
      ) {
        return undefined
      }
      return result.items.find((item) => item.id === id)
    } catch {
      return undefined
    }
  }, [])

  // Each reload while a pin lasts repeats the lookup; a failure or a missing id ends the pin.
  const repeatLookup = useCallback(
    async function repeatLookup(current: Pin) {
      const seq = ++pinSeq.current
      const found = await lookUp(
        current.teacher.id,
        current.teacher.email,
        current,
        seq,
      )
      if (!mounted.current || seq !== pinSeq.current) {
        return
      }
      pinSettled.current = seq
      const now = viewRef.current
      if (now.q !== current.q || now.page !== current.page) {
        return
      }
      if (found) {
        setPinTo({ ...current, teacher: found })
      } else {
        pinLost.current = true
        setRefocus(undefined)
        setPinTo(undefined)
      }
    },
    [lookUp, setPinTo],
  )

  // After a create: one lookup, then the pin in the view that was current when it was sent.
  async function pinCreated(id: string, email: string) {
    const view = viewRef.current
    const seq = ++pinSeq.current
    const found = await lookUp(id, email, view, seq)
    if (found) {
      pinSettled.current = seq
      setPinTo({ teacher: found, ...view })
    }
  }

  // Only the newest load may change the state, and none after unmount. A retry keeps the
  // error until the answer; every other load clears it at the start.
  const load = useCallback(
    async (retry = false) => {
      const seq = ++loadSeq.current
      const view = viewRef.current
      if (retry) {
        setRetrying(true)
      } else {
        setLoadError(undefined)
      }
      const pinned = pinRef.current
      if (pinned && (pinned.q !== view.q || pinned.page !== view.page)) {
        // A search or page change ends the pin (the link stays).
        pinSeq.current++
        setPinTo(undefined)
      } else if (pinned) {
        void repeatLookup(pinned)
      }
      if (announce.current) {
        // Cleared first, so a result with the same text is announced again.
        setStatus('')
      }
      try {
        const result = await listTeachersPage({
          page: view.page - 1,
          size: PAGE_SIZE,
          q: view.q,
        })
        if (!mounted.current || seq !== loadSeq.current) {
          return
        }
        settledSeq.current = seq
        // A page the total says exists, with no rows, is a malformed answer.
        if (
          result.items.length === 0 &&
          result.total > (view.page - 1) * PAGE_SIZE
        ) {
          throw new Error('Response is not a page')
        }
        setRetrying(false)
        const now = viewRef.current
        if (
          result.items.length === 0 &&
          view.page > 1 &&
          now.q === view.q &&
          now.page === view.page
        ) {
          // Past the end: "Loading…" until the replace to the last page (or page 1) has loaded.
          const last = Math.ceil(result.total / PAGE_SIZE)
          setLoaded(undefined)
          ownChange.current = true
          replacedView.current = { q: view.q, page: Math.max(last, 1) }
          setParamsRef.current(
            (previous) => {
              const next = new URLSearchParams(previous)
              if (last > 1) {
                next.set('page', String(last))
              } else {
                next.delete('page')
              }
              return next
            },
            { replace: true },
          )
          return
        }
        setLoadError(undefined)
        landed.current += 1
        landedView.current = view
        setLoaded({ teachers: result.items, total: result.total, ...view })
        if (announce.current) {
          const pages = Math.ceil(result.total / PAGE_SIZE)
          const format = new Intl.NumberFormat(i18n.resolvedLanguage)
          setStatus(
            announce.current === 'page' && pages > 1
              ? t('adminTeachers.pager.page', {
                  page: format.format(view.page),
                  pages: format.format(pages),
                })
              : result.total === 0 && view.q !== ''
                ? t('adminTeachers.search.noMatchStatus')
                : t('adminTeachers.search.found', { count: result.total }),
          )
          announce.current = false
        }
        if (retryPressed.current) {
          retryPressed.current = false
          // Checked before the render that removes the button.
          if (focusUnmoved(retryButton.current)) {
            searchField.current?.focus()
          }
        }
      } catch (failure) {
        if (mounted.current && seq === loadSeq.current) {
          settledSeq.current = seq
          announce.current = false
          focusRetry.current = retryPressed.current && !retry
          setRetrying(false)
          retryPressed.current = false
          setStatus('')
          // The row of a reactivated teacher stays as it was: focus goes to its "Reactivate". Every
          // other intent of this view ends here; a restored button keeps the focus it has. The
          // failed load of another view removes the rows, and the refocus effect takes over.
          const sameView =
            landedView.current.q === view.q &&
            landedView.current.page === view.page
          setRefocus((previous) => {
            if (!sameView) {
              return previous && { ...previous, to: 'viewFailed' }
            }
            return previous?.to === 'link' && shownIds.current.has(previous.id)
              ? { ...previous, to: 'reactivate' }
              : undefined
          })
          // A failed refresh of the same view keeps its rows; a failed view change removes them.
          setLoaded((previous) =>
            previous && previous.q === view.q && previous.page === view.page
              ? previous
              : undefined,
          )
          setLoadError(errorMessage(failure, t))
        }
      }
    },
    [t, i18n, repeatLookup, setPinTo],
  )

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Back and Forward within the page are announced once after their response, like the change
  // they restore. A layout effect, so it runs before the load effect reads `announce`.
  useLayoutEffect(() => {
    const last = lastLocation.current
    if (last.key === location.key) {
      return
    }
    lastLocation.current = { key: location.key, q, page }
    if (navigationType === 'POP' && !ownChange.current) {
      if (last.q !== q) {
        announce.current = 'search'
      } else if (last.page !== page) {
        announce.current = 'page'
      }
    }
  }, [location.key, q, page, navigationType])

  useLayoutEffect(() => {
    if (loadError && focusRetry.current) {
      focusRetry.current = false
      if (document.activeElement === document.body) {
        retryButton.current?.focus()
      }
    }
  }, [loadError])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch for the URL's view
    void load()
  }, [load, q, page])

  // A search, the pager, Back or Forward drop a failure message. Not the past-the-end
  // replace, unless another navigation overtook it.
  useEffect(() => {
    const replaced = replacedView.current
    replacedView.current = undefined
    if (replaced?.q !== q || replaced.page !== page) {
      dropFailure()
    }
  }, [q, page, dropFailure])

  // An invalid `page`, a blank or over-long `q` in the URL is rewritten (replace).
  useEffect(() => {
    const badQuery = rawQ !== null && (q === '' || rawQ !== q)
    const badPage = rawPage !== null && !PAGE_PATTERN.test(rawPage)
    if (badQuery || badPage) {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          if (badQuery) {
            if (q === '') {
              next.delete('q')
            } else {
              next.set('q', q)
            }
          }
          if (badPage) {
            next.delete('page')
          }
          return next
        },
        { replace: true },
      )
    }
  }, [rawQ, rawPage, q, setSearchParams])

  // A search that differs from the URL's `q` replaces the entry and drops `page`.
  function commitSearch(text: string) {
    const next = readQuery(text)
    if (next === viewRef.current.q) {
      return
    }
    announce.current = 'search'
    ownChange.current = true
    setParamsRef.current(
      (previous) => {
        const params = new URLSearchParams(previous)
        if (next === '') {
          params.delete('q')
        } else {
          params.set('q', next)
        }
        params.delete('page')
        return params
      },
      { replace: true },
    )
  }

  const search = useDebouncedCallback(commitSearch)
  const cancelSearch = search.cancel

  // The field follows the URL on every location change the page did not make (Back,
  // Forward, the rail link); a pending search is dropped with it.
  useEffect(() => {
    if (ownChange.current) {
      ownChange.current = false
      return
    }
    cancelSearch()
    setDraft(q)
  }, [location.key, q, cancelSearch])

  // A pager press pushes `?page=` (absent for page 1). The field and the typing timer follow
  // the new location like for Back, so a pending search is dropped.
  function goToPage(target: number, bottom: boolean) {
    announce.current = 'page'
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous)
        if (target <= 1) {
          params.delete('page')
        } else {
          params.set('page', String(target))
        }
        return params
      },
      { state: OWN_QUERY_CHANGE },
    )
    if (bottom) {
      listArea.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
    }
  }

  const pageCount = loaded ? Math.ceil(loaded.total / PAGE_SIZE) : 0
  const showPager = pageCount > 1

  // Which pager button has focus: a button that is disabled or gone keeps counting, because
  // that is the case the rule below is for; a real move of focus elsewhere clears it.
  useEffect(() => {
    const buttons = [topPrevious, topNext, bottomPrevious, bottomNext]
    const onIn = (event: FocusEvent) => {
      pagerFocus.current =
        buttons.find((button) => button.current === event.target) ?? null
    }
    const onOut = (event: FocusEvent) => {
      const target = event.target as HTMLButtonElement
      if (target.isConnected && !target.disabled) {
        pagerFocus.current = null
      }
    }
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
    }
  }, [])

  // Focus never falls to the body from a pager: a pressed button that became disabled hands
  // focus to the other chevron of its pager; a pager that is gone hands it to "Try again" or
  // the search field. Without focus in the pager (a click that did not focus) nothing moves.
  useLayoutEffect(() => {
    const at = pagerFocus.current
    if (!at) {
      return
    }
    if (!showPager) {
      pagerFocus.current = null
      ;(retryButton.current ?? searchField.current)?.focus({
        preventScroll: true,
      })
      return
    }
    if (at.current?.disabled) {
      const other =
        at === topPrevious
          ? topNext
          : at === topNext
            ? topPrevious
            : at === bottomPrevious
              ? bottomNext
              : bottomPrevious
      other.current?.focus({ preventScroll: true })
    }
  }, [showPager, page, pageCount, loadError])

  function pager(bottom: boolean) {
    return (
      <Pager
        page={page}
        pages={pageCount}
        previousRef={bottom ? bottomPrevious : topPrevious}
        nextRef={bottom ? bottomNext : topNext}
        onPrevious={() => goToPage(page - 1, bottom)}
        onNext={() => goToPage(page + 1, bottom)}
      />
    )
  }

  function clearSearch() {
    cancelSearch()
    setDraft('')
    searchField.current?.focus()
    commitSearch('')
  }

  // A new link starts with a fresh copy status and no remembered focus.
  function showLink(next: ShownLink) {
    setLinkCopy('idle')
    linkFocus.current = null
    place(next)
  }

  // Sets the one box shown and its announcement. The text is cleared and set again, so the
  // same words are announced again for a second notice.
  function place(next: ShownLink | undefined) {
    const placed = next && { ...next, box: ++shownSeq.current }
    if (!placed) shownSeq.current++
    shownRef.current = placed
    setShownLink(placed)
    if (next?.kind === 'mailed') {
      flushSync(() => setAnnouncement(''))
      setAnnouncement(t('mailedLink.announce', { email: next.mailedTo }))
    } else {
      setAnnouncement('')
    }
  }

  // Shows a message in the row of `id`, or above the list when it has no row.
  function showMessage(
    id: string | undefined,
    text: string,
    instruction?: boolean,
  ) {
    const message = { text, instruction, seq: ++messageSeq.current }
    setMessages((current) =>
      id === undefined
        ? { ...current, noRow: message }
        : { ...current, rows: { ...current.rows, [id]: message } },
    )
  }

  // Removes this teacher's link box: the link in it no longer works.
  function dropLink(id: string) {
    if (shownRef.current?.id === id) {
      place(undefined)
    }
  }

  // The ref stops a second press before the next render; the state draws the busy row.
  function setBusy(id: string, action: RowAction | undefined) {
    if (action) {
      busyRef.current.set(id, action)
    } else {
      busyRef.current.delete(id)
    }
    if (mounted.current) {
      setBusyActions(Object.fromEntries(busyRef.current))
    }
  }

  const clearRefocus = useCallback(() => setRefocus(undefined), [])

  useLayoutEffect(() => {
    const button = failedButton.current
    if (button && !button.isConnected) {
      failedButton.current = undefined
    } else if (button && !button.disabled) {
      failedButton.current = undefined
      // Not when the admin has moved on. Safari leaves a tap's focus on <main>.
      if (focusUnmoved(button)) {
        button.focus()
      }
    }
  }, [busyActions])

  // Runs one request for a row: one busy action per row (the one pressed), reload
  // afterwards, except after a refused link request, which changed nothing. `pressedButton`
  // takes focus back after a failure.
  async function runRowAction(
    teacher: { id: string; name: string; hasPassword?: boolean },
    pressed: RowAction,
    action: () => Promise<LinkAnswer | null | void>,
    issuer?: HTMLButtonElement,
    // False after a failure that changed nothing: the list is not loaded again.
    reloads: () => boolean = () => true,
    pressedButton = issuer,
  ): Promise<boolean> {
    if (busyRef.current.has(teacher.id)) {
      return false
    }
    const press = ++presses.current
    failedButton.current = undefined
    // A press made while another control holds focus takes none from it, so it returns none.
    const tookFocus = !!pressedButton && focusUnmoved(pressedButton)
    setBusy(teacher.id, pressed)
    setMessages((current) =>
      afterPress(current, teacher.id, pressed === 'resend', shownIds.current),
    )
    setRefocus(undefined)
    let succeeded = false
    let keepList = false
    let focusLinkButton = false
    // Where focus goes when the reload after a failure has landed.
    let afterFailure: Refocus | undefined
    try {
      const answer = await action()
      succeeded = true
      focusLinkButton = pressed === 'reactivate'
      if (mounted.current && !answer && pressed === 'reactivate') {
        // Reactivated with nothing to show: a notice of her earlier link is out of date.
        dropLink(teacher.id)
      }
      if (mounted.current && answer) {
        if (pressed === 'resend') {
          // Answered with a link: the message of an earlier press is out of date.
          setMessages((current) => withoutRow(current, teacher.id))
        }
        // Decided when the answer arrives: focus the admin moved elsewhere meanwhile stays.
        const active = document.activeElement
        const corrected = pressed === 'correct'
        const focusLink =
          (pressed === 'resend' &&
            (focusUnmoved(null) || noticeHost.contains(active))) ||
          // A corrected address: the dialog held the focus, so the link field takes it once.
          (corrected && 'link' in answer) ||
          undefined
        const base = {
          id: teacher.id,
          name: teacher.name,
          issuer,
          focusLink,
          focusCorrect: (corrected && !('link' in answer)) || undefined,
          // The copy of a later "Send again" failure names the link this teacher is offered.
          hasPassword:
            pressed === 'reset'
              ? true
              : pressed === 'invite' || pressed === 'correct'
                ? false
                : teacher.hasPassword,
        }
        if (corrected) {
          // The dialog goes first: its cleanup returns focus, and the new box then takes it.
          setCorrecting(undefined)
        }
        showLink(
          'link' in answer
            ? { ...base, kind: 'link', link: answer.link }
            : { ...base, kind: 'mailed', mailedTo: answer.mailedTo },
        )
      }
    } catch (failure) {
      // Only the link actions pass their button.
      keepList = issuer !== undefined && isForbidden(failure)
      const notShown = failure instanceof LinkNotShownError
      focusLinkButton = pressed === 'reactivate' && notShown
      afterFailure =
        issuer &&
        failure instanceof ApiError &&
        failure.code === 'TARGET_ACCOUNT_DEACTIVATED'
          ? 'reactivate'
          : focusLinkButton
            ? 'link'
            : 'add'
      if (mounted.current) {
        if (notShown) {
          // The new link replaced the earlier ones, also the one still shown.
          dropLink(teacher.id)
          showMessage(
            teacher.id,
            t('adminTeachers.linkNotShown', {
              name: teacher.name,
              action: t(
                pressed === 'reset'
                  ? 'adminTeachers.actions.resetLink'
                  : 'adminTeachers.actions.inviteLink',
              ),
            }),
            true,
          )
        } else {
          // A teacher who is gone loses her row with the reload.
          const gone = failure instanceof ApiError && failure.status === 404
          showMessage(gone ? undefined : teacher.id, errorMessage(failure, t))
        }
      }
    } finally {
      setBusy(teacher.id, undefined)
      const reloading = mounted.current && !keepList && reloads()
      const latest = press === presses.current
      if (reloading) {
        reloadSince.current = landed.current
      }
      if (mounted.current && latest && pressedButton && afterFailure) {
        if (!shownIds.current.has(teacher.id)) {
          // Her row has left the view: nothing to return to.
          if (focusUnmoved(pressedButton)) {
            addTeacher.current?.focus()
          }
        } else {
          if (tookFocus) {
            failedButton.current = pressedButton
          }
          // A load that runs or starts now may drop her row. Without one nothing is waited for.
          if (reloading || loadSeq.current !== settledSeq.current) {
            setRefocus({
              id: teacher.id,
              to: afterFailure,
              since: landed.current,
              pressed,
            })
          }
        }
      } else if (reloading && latest && focusLinkButton) {
        setRefocus({
          id: teacher.id,
          to: 'link',
          since: reloadSince.current,
          pressed,
        })
      }
      if (reloading) {
        void load()
      }
    }
    return succeeded
  }

  // "Send again" of the shown notice: the reset-link request of R5. The notice shows the
  // result; an answer that finds another box shown is dropped, with no message (R8-S9).
  async function resend(
    notice: PlacedLink,
  ): Promise<SendAgainResult | undefined> {
    const seq = shownSeq.current
    const out: { result?: SendAgainResult } = {}
    const ran = await runRowAction(
      notice,
      'resend',
      async () => {
        try {
          const answer = await issueResetLink(notice.id)
          if (seq !== shownSeq.current) {
            return null
          }
          out.result = { ok: true }
          // A link wins: the notice gives way to the link box.
          return 'link' in answer ? answer : null
        } catch (failure) {
          if (seq === shownSeq.current) {
            out.result = resendFailure(failure, notice)
          }
          return null
        }
      },
      notice.issuer,
    )
    return ran && seq === shownSeq.current ? out.result : undefined
  }

  // "Send again" of a student's notice: its own request, which loads no list. An answer that
  // finds another box shown, or none, is dropped, its status change included.
  function resendStudent(
    notice: PlacedLink,
  ): Promise<SendAgainResult | undefined> {
    const seq = shownSeq.current
    const gone = () => !mounted.current || seq !== shownSeq.current
    return studentRequest.run('resend', async () => {
      try {
        const answer = await issueResetLink(notice.id)
        if (gone()) {
          return undefined
        }
        if ('link' in answer) {
          // The link wins: the box takes the notice's place, and its focus if it had it.
          const active = document.activeElement
          showLink({
            id: notice.id,
            name: notice.name,
            issuer: notice.issuer,
            student: notice.student,
            focusLink:
              focusUnmoved(null) || noticeHost.contains(active)
                ? true
                : undefined,
            kind: 'link',
            link: answer.link,
          })
        }
        return { ok: true } as const
      } catch (failure) {
        if (gone()) {
          return undefined
        }
        const result = resendFailure(failure, notice)
        if (!result.ok && result.final) {
          notice.student?.onDeactivated()
        }
        return result
      }
    })
  }

  // A refusal or a field error: the backend changed nothing, so no reload.
  function changedNothing(failure: unknown): boolean {
    return (
      failure instanceof ApiError &&
      (failure.status === 403 ||
        failure.status === 429 ||
        failure.status === 422 ||
        failure.fieldErrors.length > 0 ||
        (failure.status === 409 && failure.code === 'EMAIL_TAKEN'))
    )
  }

  function resendFailure(failure: unknown, notice: ShownLink): SendAgainResult {
    if (failure instanceof LinkNotShownError) {
      const withPassword =
        shown?.find((item) => item.id === notice.id)?.hasPassword ??
        notice.hasPassword
      return {
        ok: false,
        retryable: true,
        message: t('adminTeachers.linkNotShown', {
          name: notice.name,
          action: t(
            notice.student
              ? 'studentLookup.send'
              : withPassword === false
                ? 'adminTeachers.actions.inviteLink'
                : 'adminTeachers.actions.resetLink',
          ),
        }),
      }
    }
    const message = errorMessage(failure, t)
    if (failure instanceof ApiError) {
      if (failure.code === 'RATE_LIMITED' || failure.status === 429) {
        return { ok: false, message, retryable: false }
      }
      if (failure.code === 'TARGET_ACCOUNT_DEACTIVATED') {
        return {
          ok: false,
          // The teacher's text speaks of a "new link", a student's of a "password link".
          message: notice.student ? t('studentLookup.deactivated') : message,
          retryable: false,
          final: true,
        }
      }
    }
    return { ok: false, message, retryable: true }
  }

  // The row and the pin show the corrected address at once; the reload that follows confirms it.
  function showEmail(id: string, email: string) {
    setLoaded(
      (previous) =>
        previous && {
          ...previous,
          teachers: previous.teachers.map((item) =>
            item.id === id ? { ...item, email } : item,
          ),
        },
    )
    const current = pinRef.current
    if (current?.teacher.id === id) {
      setPinTo({ ...current, teacher: { ...current.teacher, email } })
    }
  }

  // "Save" of the dialog: the request of R22 under the row's guard. A failure goes back to the
  // dialog, not to the page's alert; the list loads again unless nothing changed.
  async function correct(notice: PlacedLink, email: string): Promise<void> {
    const out: { failure?: unknown; reload: boolean } = { reload: true }
    const ran = await runRowAction(
      notice,
      'correct',
      async () => {
        try {
          const answer = await correctTeacherEmail(notice.id, email)
          showEmail(notice.id, email)
          return answer
        } catch (failure) {
          out.failure = failure
          out.reload = !changedNothing(failure)
          return null
        }
      },
      notice.issuer,
      () => out.reload,
    )
    if (out.failure !== undefined) {
      throw out.failure
    }
    if (!ran) {
      throw new Error('The row is busy')
    }
  }

  // The 404 of "Save": the teacher is gone, so her notice goes with the dialog.
  function onCorrectNotFound(id: string) {
    setCorrecting(undefined)
    dropLink(id)
    showMessage(undefined, t('errors.NOT_FOUND'))
  }

  async function onConfirmDeactivate() {
    if (!confirming) {
      return
    }
    const target = confirming
    const done = await runRowAction(target, 'deactivate', () =>
      deactivateTeacher(target.id),
    )
    if (mounted.current) {
      setConfirming(undefined)
      // The reload swaps Deactivate for Reactivate; focus follows it.
      if (done) {
        // The backend voids the links of a deactivated account.
        dropLink(target.id)
      }
      // After a failure too: the view may change before the reload lands, and then the
      // opener's focus is lost with its row.
      setRefocus({
        id: target.id,
        to: done ? 'reactivate' : 'deactivate',
        since: reloadSince.current,
        pressed: 'deactivate',
      })
    }
  }

  function onCreated(
    created: {
      id?: string
      name: string
      email: string
      link?: string
      mailedTo?: string
    },
    issuer: HTMLButtonElement,
  ) {
    if (!mounted.current) {
      return
    }
    const email = created.email.trim()
    if (created.link) {
      showLink({
        kind: 'link',
        // Without an id the link matches no row and stands above the list.
        id: created.id ?? '',
        name: created.name,
        link: created.link,
        issuer,
      })
      setMessages(NO_MESSAGES)
    } else if (created.mailedTo) {
      showLink({
        kind: 'mailed',
        id: created.id ?? '',
        name: created.name,
        mailedTo: created.mailedTo,
        hasPassword: false,
        issuer,
      })
      setMessages(NO_MESSAGES)
    } else {
      setMessages(NO_MESSAGES)
      showMessage(undefined, t('adminTeachers.create.noLink', { email }), true)
    }
    setCreating(undefined)
    // An earlier pin ends with the new create; the lookup below may pin the new teacher.
    pinSeq.current++
    setPinTo(undefined)
    void load()
    if (created.id) {
      void pinCreated(created.id, email)
    }
  }

  function showStudentLink(
    student: TeacherStudent,
    answer: LinkAnswer,
    issuer: HTMLButtonElement,
    onDeactivated: () => void,
  ) {
    const base = {
      id: student.id,
      name: student.name,
      issuer,
      student: { onDeactivated },
    }
    showLink(
      'link' in answer
        ? { ...base, kind: 'link', link: answer.link }
        : { ...base, kind: 'mailed', mailedTo: answer.mailedTo },
    )
  }

  function closeLink(issuer?: HTMLButtonElement) {
    // A student's box closes to its own section, never to Add teacher.
    const fallback = shownRef.current?.student ? studentEmail : addTeacher
    place(undefined)
    dropFailure()
    if (issuer?.isConnected && !issuer.disabled) {
      issuer.focus()
    } else {
      fallback.current?.focus()
    }
  }

  // The new teacher's row goes first, with the lookup's data, until the next search or page
  // change (a pin made for another view is not shown).
  const pinned =
    pin && pin.q === q && pin.page === page ? pin.teacher : undefined
  const pinnedId = pinned?.id
  const teachers = loaded?.teachers
  const shown = teachers
    ? [
        ...(pinned ? [pinned] : []),
        ...teachers.filter((item) => item.id !== pinnedId),
      ]
    : undefined

  useLayoutEffect(() => {
    shownIds.current = new Set(shown?.map((item) => item.id))
  })

  const aboveId = aboveTheList(
    messages.rows,
    new Set(shown?.map((item) => item.id)),
  )
  const aboveMessages = [
    messages.noRow,
    aboveId === undefined ? undefined : messages.rows[aboveId],
  ].filter((message) => message !== undefined)

  // The pin ended because its lookup failed: focus that fell to the body with its row goes
  // to Add teacher, unless a Try again press is about to place it on the search field.
  useLayoutEffect(() => {
    if (!pin && pinLost.current) {
      pinLost.current = false
      if (document.activeElement === document.body && !retryPressed.current) {
        addTeacher.current?.focus()
      }
    }
  }, [pin])

  // The reload after the action has landed: the intent of a row that is not in the view is
  // dropped, so a later reload cannot pull focus, and focus that was lost goes to Add teacher
  // (the opener or the pressed button left with the row). A row that is in the view takes its
  // own focus; the intent after a failure ends there, unless the row now shows another button
  // than the pressed one and focus was lost with it. The failed load of another view removes
  // the rows, so lost focus goes to Add teacher too.
  useEffect(() => {
    if (!refocus) {
      return
    }
    if (refocus.to !== 'viewFailed') {
      if (!teachers || landed.current <= refocus.since) {
        return
      }
      const row =
        pinned?.id === refocus.id
          ? pinned
          : teachers.find((item) => item.id === refocus.id)
      if (row) {
        // TeacherRow takes these.
        if (
          refocus.to === 'link' ||
          refocus.to === 'current' ||
          (refocus.to === 'reactivate' && !row.active)
        ) {
          return
        }
        // The pinned row shows the lookup's data, which may land after the list.
        if (row === pinned && pinSettled.current !== pinSeq.current) {
          return
        }
        const shows = !row.active
          ? 'reactivate'
          : row.hasPassword
            ? 'reset'
            : 'invite'
        const swapped =
          refocus.pressed === 'deactivate'
            ? !row.active
            : shows !== refocus.pressed
        setRefocus(
          swapped && focusUnmoved(null)
            ? { ...refocus, to: 'current' }
            : undefined,
        )
        return
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the landed reload
    setRefocus(undefined)
    if (focusUnmoved(null)) {
      addTeacher.current?.focus()
    }
  }, [refocus, teachers, pinned])

  useEffect(() => {
    const id = confirming?.id
    const inView =
      id === undefined ||
      teachers === undefined ||
      pinnedId === id ||
      teachers.some((item) => item.id === id)
    deactivateFallback.current = inView ? null : addTeacher.current
  }, [confirming?.id, teachers, pinnedId])

  // The focus of a link answer is taken once, on the first mount of its box: a later remount
  // (the box moves when a search drops her row) must not take focus again.
  function spendLinkFocus(box: number) {
    const spent = (current: PlacedLink | undefined) =>
      current && current.box === box
        ? { ...current, focusLink: undefined }
        : current
    shownRef.current = spent(shownRef.current)
    setShownLink(spent)
  }

  // The new notice's "Wrong address?" takes the focus of the dialog that made it, once, when it
  // is enabled (the corrected row's request is still ending when the notice first appears).
  // Where focus rested when the box appeared (the dialog's cleanup has moved it) is remembered;
  // focus the admin moved elsewhere before the button is enabled is not taken.
  const focusCorrect = shownLink?.focusCorrect
  const focusBox = shownLink?.box
  const rowBusy = Object.keys(busyActions).length > 0
  // "Wrong address?" also waits for a student's request, whose answer may replace its notice.
  const correctDisabled = rowBusy || studentRequest.running !== undefined
  const correctRest = useRef<{ box: number; at: Element | null }>(undefined)
  useEffect(() => {
    if (!focusCorrect || focusBox === undefined) {
      return
    }
    if (correctRest.current?.box !== focusBox) {
      correctRest.current = { box: focusBox, at: document.activeElement }
    }
    const button = correctButton.current
    if (!button || button.disabled) {
      return
    }
    if (
      document.activeElement === correctRest.current.at ||
      focusUnmoved(button)
    ) {
      button.focus()
    }
    const spent = (current: PlacedLink | undefined) =>
      current && current.box === focusBox
        ? { ...current, focusCorrect: undefined }
        : current
    shownRef.current = spent(shownRef.current)
    setShownLink(spent)
  }, [focusCorrect, focusBox, correctDisabled])

  const linkRowShown =
    shownLink !== undefined && shown?.some((item) => item.id === shownLink.id)
  const linkBox = shownLink ? (
    shownLink.kind === 'mailed' ? (
      <NoticeSlot host={noticeHost} focusMemoryRef={noticeFocus} />
    ) : (
      <IssuedLink
        key={`${shownLink.id}:${shownLink.link}`}
        name={shownLink.name}
        link={shownLink.link}
        copy={linkCopy}
        onCopyChange={setLinkCopy}
        focusMemoryRef={linkFocus}
        focusOnMount={shownLink.focusLink}
        onFocusedOnMount={() => spendLinkFocus(shownLink.box)}
        onClose={() => closeLink(shownLink.issuer)}
      />
    )
  ) : null

  const count = loaded
    ? new Intl.NumberFormat(i18n.resolvedLanguage).format(loaded.total)
    : undefined

  return (
    <Page layout="full">
      <PageHeader
        title={title}
        phoneTitleBar
        count={count}
        action={
          <Button
            ref={addTeacher}
            icon="plus"
            onClick={(event) => setCreating({ opener: event.currentTarget })}
          >
            {t('adminTeachers.add')}
          </Button>
        }
      />
      <PageContent>
        <FrameBanner />
        <StudentLookup
          emailRef={studentEmail}
          linkBox={shownLink?.student ? linkBox : null}
          linkRequest={studentRequest}
          onLink={showStudentLink}
          onRemoveBox={() => {
            if (shownRef.current?.student) {
              place(undefined)
            }
          }}
        />
        {!linkRowShown && !shownLink?.student ? linkBox : null}
        {aboveMessages.map((message) => (
          <StatusMessage key={message.seq} tone="danger">
            {message.text}
          </StatusMessage>
        ))}
      </PageContent>
      <Toolbar>
        <SearchField
          label={t('adminTeachers.search.label')}
          value={draft}
          inputRef={searchField}
          onChange={(value) => {
            setDraft(value)
            search.schedule(value)
          }}
          onSubmit={() => {
            cancelSearch()
            commitSearch(draft)
          }}
        />
        {showPager ? pager(false) : null}
      </Toolbar>
      <div
        ref={listArea}
        aria-busy={
          loaded && (loaded.q !== q || loaded.page !== page) ? true : undefined
        }
      >
        <PageContent>
          {loadError ? (
            <ErrorWithRetry
              // An empty list that failed to refresh says so: the generic
              // text next to a new link reads as a failed create.
              message={
                loaded?.total === 0
                  ? t('adminTeachers.refreshFailed')
                  : loadError
              }
              retryVariant="secondary"
              busy={retrying}
              retryRef={retryButton}
              onRetry={() => {
                dropFailure()
                retryPressed.current = true
                void load(true)
              }}
            />
          ) : null}
          {shown === undefined ? (
            loadError ? null : (
              <Text>{t('ui.loading')}</Text>
            )
          ) : shown.length === 0 && !loadError ? (
            loaded && loaded.q !== '' ? (
              <>
                <Text>
                  {t('adminTeachers.search.noMatch', { query: loaded.q })}
                </Text>
                <ButtonRow flush>
                  <Button variant="secondary" onClick={clearSearch}>
                    {t('adminTeachers.search.clear')}
                  </Button>
                </ButtonRow>
              </>
            ) : (
              <Text>{t('adminTeachers.empty')}</Text>
            )
          ) : null}
        </PageContent>
        {shown && shown.length > 0 ? (
          <DataTable label={title} columns={columns} equalNarrowTracks>
            {shown.map((teacher) => (
              <TeacherRow
                key={teacher.id}
                teacher={teacher}
                from={location.search}
                busyAction={busyActions[teacher.id]}
                justAdded={teacher.id === pinnedId}
                message={messages.rows[teacher.id]?.text}
                linkBox={shownLink?.id === teacher.id ? linkBox : undefined}
                refocus={
                  teacher.id === refocus?.id && !confirming
                    ? refocus.to
                    : undefined
                }
                onRefocused={clearRefocus}
                onDeactivate={(opener) =>
                  setConfirming({ id: teacher.id, name: teacher.name, opener })
                }
                onReactivate={(button) =>
                  void runRowAction(
                    teacher,
                    'reactivate',
                    () => reactivateTeacher(teacher.id),
                    undefined,
                    undefined,
                    button,
                  )
                }
                onLink={(issuer) =>
                  void runRowAction(
                    teacher,
                    teacher.hasPassword ? 'reset' : 'invite',
                    () => issueResetLink(teacher.id),
                    issuer,
                  )
                }
              />
            ))}
          </DataTable>
        ) : null}
      </div>
      {showPager ? <Toolbar end>{pager(true)}</Toolbar> : null}
      <LiveStatus message={status} />
      <LiveStatus message={announcement} />
      {shownLink?.kind === 'mailed'
        ? createPortal(
            <MailedLinkNotice
              key={shownLink.box}
              email={shownLink.mailedTo}
              onClose={() => closeLink(shownLink.issuer)}
              onSendAgain={
                !shownLink.id
                  ? undefined
                  : shownLink.student
                    ? () => resendStudent(shownLink)
                    : () => resend(shownLink)
              }
              sendDisabled={
                shownLink.student
                  ? studentRequest.running === 'send'
                  : shownLink.id in busyActions
              }
              actions={
                shownLink.id && !shownLink.student ? (
                  <Button
                    ref={correctButton}
                    variant="secondary"
                    disabled={correctDisabled}
                    onClick={(event) =>
                      setCorrecting({
                        notice: shownLink,
                        opener: event.currentTarget,
                      })
                    }
                  >
                    {t('emailCorrect.open')}
                  </Button>
                ) : undefined
              }
            />,
            noticeHost,
          )
        : null}
      {confirming ? (
        <Dialog
          title={t('adminTeachers.deactivate.title', { name: confirming.name })}
          body={t('adminTeachers.deactivate.body', { name: confirming.name })}
          returnFocusTo={confirming.opener}
          fallbackFocus={deactivateFallback}
          initialFocus={cancelDeactivate}
          onCancel={() => {
            if (!(confirming.id in busyActions)) {
              setConfirming(undefined)
            }
          }}
          // The browser closed it anyway: unmount it, or keep it open while the request runs.
          onClose={() => setConfirming(undefined)}
          busy={confirming.id in busyActions}
        >
          <DialogActions>
            <Button
              ref={cancelDeactivate}
              variant="secondary"
              disabled={confirming.id in busyActions}
              onClick={() => setConfirming(undefined)}
            >
              {t('adminTeachers.deactivate.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={confirming.id in busyActions}
              busy={busyActions[confirming.id] === 'deactivate'}
              busyLabel={t('adminTeachers.deactivate.confirming')}
              onClick={() => void onConfirmDeactivate()}
            >
              {t('adminTeachers.deactivate.confirm')}
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
      {correcting && correcting.notice.kind === 'mailed' ? (
        <CorrectEmailDialog
          key={correcting.notice.box}
          currentEmail={correcting.notice.mailedTo}
          opener={correcting.opener}
          fallbackFocus={() => addTeacher.current}
          send={(email) => correct(correcting.notice, email)}
          onCancel={() => setCorrecting(undefined)}
          onNotFound={() => onCorrectNotFound(correcting.notice.id)}
        />
      ) : null}
      {creating ? (
        <CreateDialog
          opener={creating.opener}
          fallbackFocus={addTeacher}
          onCancel={() => setCreating(undefined)}
          onCreated={(created) => onCreated(created, creating.opener)}
        />
      ) : null}
    </Page>
  )
}
