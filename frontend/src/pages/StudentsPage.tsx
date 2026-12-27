import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ApiError, isForbidden, errorMessage } from '../api/client'
import {
  getWaitingHomework,
  type WaitingHomework,
  type WaitingStudent,
} from '../api/homework'
import {
  correctStudentEmail,
  issueResetLink,
  listStudentsPage,
  type Student,
} from '../api/teacherStudents'
import { useAuth } from '../auth/AuthProvider'
import { FrameBanner } from '../ui/AppFrame'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { ButtonRow } from '../ui/ButtonRow'
import { CorrectEmailDialog } from '../ui/CorrectEmailDialog'
import { DataTable, DataTableRow, type DataTableColumn } from '../ui/DataTable'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { HomeworkWaiting } from '../ui/HomeworkWaiting'
import { ClockIcon } from '../ui/icons'
import {
  IssuedLink,
  type CopyStatus,
  type IssuedLinkFocus,
} from '../ui/IssuedLink'
import { LiveStatus } from '../ui/LiveStatus'
import { MailedLinkNotice, type SendAgainResult } from '../ui/MailedLinkNotice'
import { NoticeSlot } from '../ui/NoticeSlot'
import { Page, PageContent } from '../ui/Page'
import { PageHeader } from '../ui/PageHeader'
import { Pager } from '../ui/Pager'
import { RowMessage } from '../ui/RowMessage'
import { SearchField } from '../ui/SearchField'
import { Stack } from '../ui/Stack'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TimeZoneCell } from '../ui/TimeZoneCell'
import { Toolbar } from '../ui/Toolbar'
import { AddStudentDialog, type AddedStudent } from './AddStudentDialog'
import { AddStudentsDialog } from './AddStudentsDialog'
import { JoinLinkPanel } from './JoinLinkPanel'
import { RemoveStudentDialog } from './RemoveStudentDialog'
import {
  aboveTheList,
  afterPress,
  NO_MESSAGES,
  withoutRow,
  type Messages,
} from './rowMessages'
import { usePendingFocus } from './usePendingFocus'
import { usePinnedStudents } from './usePinnedStudents'
import { useVocabularyList } from './useVocabularyList'

// The outcome of a removal, shown under the header until the next action.
type Removal = { kind: 'removed'; name: string } | { kind: 'gone' }

// The one box the page shows: the link of R3, or (mail mode) the notice that a link was sent.
type ShownLink = {
  id: string
  name: string
  // The row action that issued it; a box from adding a student has none.
  issuer?: HTMLButtonElement
  // The link field takes focus on appearing: the notice it replaces held the focus.
  focusLink?: boolean
  // The notice's "Wrong address?" takes focus on appearing: the dialog that corrected the
  // address held it.
  focusCorrect?: boolean
} & ({ kind: 'link'; link: string } | { kind: 'mailed'; mailedTo: string })

// A box as placed: `box` counts the boxes, so a new one remounts its notice.
type PlacedLink = ShownLink & { box: number }

// Whose address the dialog of R8 corrects: the notice's ("Wrong address?") or a row's
// ("Change email").
type CorrectTarget = {
  // One per opening, or per notice, so the dialog never carries a value over to another.
  key: string
  id: string
  name: string
  email: string
  // Close of the new notice or link box returns focus here.
  issuer?: HTMLButtonElement
  // A row's: its link button gets the focus when the opener is gone.
  rowLink?: HTMLButtonElement | null
}

const CONTROL =
  'a[href], button, input, select, textarea, summary, [contenteditable], [role="button"]'

// Mounted empty; its text arrives in a later render, so a screen reader announces it.
function CountFailureLine({ text }: { text?: string }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the second render is the point
    setReady(true)
  }, [])
  return (
    <Text live noMargin>
      {ready ? text : undefined}
    </Text>
  )
}

function StudentRow({
  student,
  waiting,
  userId,
  justAdded,
  busy,
  pressed,
  refocus,
  message,
  linkBox,
  onRefocused,
  onLink,
  onChangeEmail,
  onChangeEmailGone,
  removeRef,
  onRemove,
}: {
  student: Student
  // The student's homework on review, if any.
  waiting?: WaitingStudent
  userId: string | undefined
  justAdded: boolean
  // Any row's request is running: every row action is disabled.
  busy: boolean
  // This row's request is the one running: only its button shows the busy label.
  pressed: boolean
  // Put focus back on this row's action once it is enabled again.
  refocus: boolean
  // The failure of this row's link request, above its box or notice.
  message?: string
  linkBox?: ReactNode
  onRefocused: () => void
  onLink: (issuer: HTMLButtonElement) => void
  onChangeEmail: (
    opener: HTMLButtonElement,
    rowLink: HTMLButtonElement | null,
  ) => void
  // "Change email" left the page while it held the focus. Must keep its identity.
  onChangeEmailGone: (rowLink: HTMLButtonElement | null) => void
  removeRef: (button: HTMLButtonElement) => () => void
  onRemove: (opener: HTMLButtonElement) => void
}) {
  const { t } = useTranslation()
  const action = useRef<HTMLButtonElement>(null)
  const invited = student.hasPassword === false
  // Runs before the button leaves the DOM, so it still holds the focus then. A stable callback:
  // an inline one would run its cleanup on every render.
  const changeEmail = useCallback(
    (button: HTMLButtonElement) => () => {
      if (document.activeElement === button) {
        onChangeEmailGone(action.current)
      }
    },
    [onChangeEmailGone],
  )

  useLayoutEffect(() => {
    if (refocus && !busy) {
      // Only when disabling the button took focus away (to the body, or in WebKit to the
      // container the click landed in), not when the teacher moved on to another control.
      const active = document.activeElement
      if (action.current && !(active?.matches(CONTROL) ?? false)) {
        action.current.focus()
      }
      onRefocused()
    }
  }, [refocus, busy, onRefocused])

  return (
    <DataTableRow
      name={student.name}
      badge={
        <>
          {justAdded ? (
            <StatusBadge tone="neutral" icon="check" wrapLabelOnNarrow>
              {t('students.justAdded')}
            </StatusBadge>
          ) : null}
          {invited ? (
            <StatusBadge tone="neutral" icon="clock" wrapLabelOnNarrow>
              {t('students.inviteNotUsed')}
            </StatusBadge>
          ) : null}
        </>
      }
      detail={
        waiting ? (
          <>
            {student.email}
            <HomeworkWaiting
              studentId={student.id}
              studentName={student.name}
              count={waiting.count}
              courses={waiting.courses}
              userId={userId}
            />
          </>
        ) : (
          student.email
        )
      }
      cells={[
        student.nativeLanguage
          ? t(`languages.${student.nativeLanguage}`, {
              defaultValue: student.nativeLanguage,
            })
          : '',
        <TimeZoneCell key="zone" id={student.timeZone} />,
        <ButtonRow key="actions" flush>
          <ButtonLink
            to={`/teacher/students/${student.id}/vocabulary`}
            state={{ userId, studentName: student.name }}
            icon="book"
            rowAction
            ariaLabel={t('students.dictionary.aria', { name: student.name })}
          >
            {t('students.dictionary.label')}
          </ButtonLink>
          <Button
            ref={action}
            variant="quiet"
            icon="link"
            rowAction
            disabled={busy}
            busy={pressed}
            busyLabel={t('students.resetLink.busy')}
            ariaLabel={t(
              invited
                ? 'students.resendInvite.aria'
                : 'students.resetLink.aria',
              { name: student.name },
            )}
            onClick={(event) => onLink(event.currentTarget)}
          >
            {t(
              invited
                ? 'students.resendInvite.label'
                : 'students.resetLink.label',
            )}
          </Button>
          {invited ? (
            <Button
              ref={changeEmail}
              variant="quiet"
              icon="pencil"
              rowAction
              disabled={busy}
              ariaLabel={t('students.changeEmail.aria', { name: student.name })}
              onClick={(event) =>
                onChangeEmail(event.currentTarget, action.current)
              }
            >
              {t('students.changeEmail.label')}
            </Button>
          ) : null}
          <Button
            ref={(button) => (button ? removeRef(button) : undefined)}
            variant="quiet"
            icon="trash"
            rowAction
            disabled={busy}
            ariaLabel={t('students.remove.actionFor', { name: student.name })}
            onClick={(event) => onRemove(event.currentTarget)}
          >
            {t('students.remove.action')}
          </Button>
        </ButtonRow>,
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

export function StudentsPage() {
  const { t, i18n } = useTranslation()
  const title = t('rail.students')
  const columns = [
    {
      header: t('students.columns.name'),
      size: 'primary',
      narrow: 'primary',
    },
    {
      header: t('students.columns.nativeLanguage'),
      size: 'secondary',
      narrow: 'end-top',
    },
    {
      header: t('students.columns.timeZone'),
      size: 'secondary',
      narrow: 'end-bottom',
    },
    {
      header: t('students.columns.actions'),
      size: 'fit',
      narrow: 'full',
      kind: 'actions',
    },
  ] as const satisfies readonly DataTableColumn[]
  // The last counts read, kept when a later request fails.
  const [waiting, setWaiting] = useState<WaitingHomework>()
  const [waitingFailed, setWaitingFailed] = useState(false)
  const [failureLineSeen, setFailureLineSeen] = useState(false)
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  const [shownLink, setShownLink] = useState<PlacedLink>()
  // The page-level announcement of the notice: always rendered, written when a notice appears.
  const [announcement, setAnnouncement] = useState('')
  const [noticeHost] = useState(() => document.createElement('div'))
  const noticeFocus = useRef<HTMLElement | null>(null)
  const shownRef = useRef<PlacedLink>(undefined)
  const shownSeq = useRef(0)
  const [adding, setAdding] = useState<{ opener: HTMLButtonElement }>()
  const [addingSeveral, setAddingSeveral] = useState<{
    opener: HTMLButtonElement
  }>()
  // The dialog of R8: whose address it corrects and the button that opened it.
  const [correcting, setCorrecting] = useState<{
    target: CorrectTarget
    opener: HTMLElement
  }>()
  const rowOpenings = useRef(0)
  const correctButton = useRef<HTMLButtonElement>(null)
  const [busyId, setBusyId] = useState<string>()
  // What the running request is: a row's link press, or the "Send again" of a notice (which
  // shows no busy label on the row's button).
  const [busyAction, setBusyAction] = useState<'link' | 'resend' | 'correct'>()
  const [messages, setMessages] = useState<Messages>(NO_MESSAGES)
  const messageSeq = useRef(0)
  // The rows shown at the last render: an answer reads them some renders after its press.
  const shownIds = useRef<ReadonlySet<string>>(new Set<string>())
  // The student of a failed link request, kept until the list load that may drop the row lands.
  const failedRow = useRef<string>(undefined)
  // Counts the searches and page changes: an answer to an earlier view's row stays silent.
  const views = useRef(0)
  // The control of a row that last had the focus, and whether a view change awaits its rows.
  const rowFocus = useRef<HTMLElement>(null)
  const viewMoved = useRef(false)
  const [refocusId, setRefocusId] = useState<string>()
  const [removing, setRemoving] = useState<{
    student: Student
    opener: HTMLButtonElement
  }>()
  const [removal, setRemoval] = useState<Removal>()
  const [removeButtons] = useState(() => new Map<string, HTMLButtonElement>())
  const pendingFocus = usePendingFocus()
  const [linkCopy, setLinkCopy] = useState<CopyStatus>('idle')
  const [joinOpen, setJoinOpen] = useState(false)
  const [joinBusy, setJoinBusy] = useState(false)
  const joinPanelId = useId()
  const joinToggle = useRef<HTMLButtonElement>(null)
  const refocusJoin = useRef(false)
  const addStudent = useRef<HTMLButtonElement>(null)
  const linkFocus = useRef<IssuedLinkFocus | null>(null)
  const busyRef = useRef(false)
  const mounted = useRef(false)
  const waitingSeq = useRef(0)

  // Its own guard: only the newest answer counts, and it never holds the list up.
  const loadWaiting = useCallback(async () => {
    const seq = ++waitingSeq.current
    try {
      const counts = await getWaitingHomework()
      if (mounted.current && seq === waitingSeq.current) {
        setWaiting(counts)
        setWaitingFailed(false)
      }
    } catch {
      if (mounted.current && seq === waitingSeq.current) {
        setWaitingFailed(true)
      }
    }
  }, [])

  // A pinned row that goes with its failed lookup hands the focus it holds to "Add student".
  const leaveLostRow = useCallback(
    (id: string) => {
      const row = removeButtons.get(id)?.closest('tr')
      if (row?.contains(document.activeElement)) {
        pendingFocus.set(() => addStudent.current?.focus())
      }
    },
    [removeButtons, pendingFocus],
  )
  const {
    pinnedIds,
    arrange,
    pin,
    unpin,
    patch,
    listed: listedPins,
  } = usePinnedStudents(leaveLostRow)

  // The list requests sent: only the newest one's answer is looked up for pinned students.
  const reads = useRef(0)
  // Every list request comes with a count request.
  const loadPage = useCallback(
    async (request: { page: number; size: number; q?: string }) => {
      void loadWaiting()
      const read = ++reads.current
      const result = await listStudentsPage(request)
      // No rows past page 1, or of a total above 0, is not an answer the list shows.
      const shownAsRows =
        result.items.length > 0 || (request.page === 0 && result.total === 0)
      if (mounted.current && read === reads.current && shownAsRows) {
        listedPins(result.items)
      }
      return result
    },
    [loadWaiting, listedPins],
  )
  // A search or a page change ends the pin and drops the row messages. The hook asks for a
  // callback that keeps its identity across renders.
  const onViewChange = useCallback(() => {
    views.current += 1
    viewMoved.current = true
    pin([])
    failedRow.current = undefined
    setMessages(NO_MESSAGES)
    setRemoval(undefined)
    setRefocusId(undefined)
  }, [pin])
  const {
    items,
    total: matching,
    searched,
    stale,
    page,
    pageCount,
    showPager,
    goToPage,
    status,
    loadError,
    retrying,
    retry,
    reload,
    isReading,
    update,
    drop,
    draft,
    changeDraft,
    submitSearch,
    clearSearch,
    searchField,
    listArea,
    retryButton: retryButtonRef,
    topPrevious,
    topNext,
    bottomPrevious,
    bottomNext,
  } = useVocabularyList(loadPage, onViewChange, {
    found: (found, q) =>
      found === 0 && q !== ''
        ? t('students.search.noMatchStatus')
        : t('students.search.found', { count: found }),
    retryTarget: () => document.querySelector<HTMLElement>('main h1'),
  })

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The list read after a refused link request: her row may have left with it, and the focus
  // that leaves with the row goes to "Add student". A failed read keeps the row.
  useLayoutEffect(() => {
    const failed = failedRow.current
    if (!failed || isReading()) return
    failedRow.current = undefined
    const gone = !loadError && !items?.some((item) => item.id === failed)
    if (gone && focusUnmoved(null)) {
      addStudent.current?.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a list answer counts
  }, [items, loadError])

  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement
      rowFocus.current =
        target.closest('tr') && listArea.current?.contains(target)
          ? target
          : null
    }
    document.addEventListener('focusin', onFocus)
    return () => document.removeEventListener('focusin', onFocus)
  }, [listArea])

  // A focused row control that leaves with its rows hands the focus on: to the search field when
  // the rows of a new view took it (browser Back), to "Add student" when the page's own
  // past-the-end replace did, or a re-read that dropped the row. A control that left while its
  // row stays ("Change email") has its own rule.
  useLayoutEffect(() => {
    if (stale) return
    const moved = viewMoved.current
    viewMoved.current = false
    const emptied = items === undefined && !loadError
    const held = rowFocus.current
    if (!held || held.isConnected || !focusUnmoved(null)) return
    // A row that left keeps its controls: only a control that left alone has no `tr`.
    if (moved || emptied || held.closest('tr')) {
      ;(moved ? searchField : addStudent).current?.focus()
    }
  }, [items, loadError, stale, searchField])

  // "Clear search" and "Try again" leave when a re-read or Back changes what the list area
  // shows: the focus one of them holds goes to the search field, unless something else took it
  // in that commit.
  const leaveToSearch = useCallback(
    (button: HTMLButtonElement) => () => {
      if (document.activeElement === button) {
        pendingFocus.set(() => {
          if (focusUnmoved(null)) searchField.current?.focus()
        })
      }
    },
    [pendingFocus, searchField],
  )
  // "Try again" is the hook's `retryButton` too.
  const tryAgain = useCallback(
    (button: HTMLButtonElement) => {
      retryButtonRef.current = button
      const leave = leaveToSearch(button)
      return () => {
        leave()
        retryButtonRef.current = null
      }
    },
    [leaveToSearch, retryButtonRef],
  )

  // The toggle was disabled while the panel loaded, which took focus away: give it back,
  // unless the panel moved focus to one of its own controls.
  useLayoutEffect(() => {
    if (joinBusy || !refocusJoin.current) return
    refocusJoin.current = false
    if (!(document.activeElement?.matches(CONTROL) ?? false)) {
      joinToggle.current?.focus()
    }
  }, [joinBusy])

  useEffect(() => {
    pendingFocus.run()
  })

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

  function clearMessages() {
    failedRow.current = undefined
    setMessages(NO_MESSAGES)
    setRemoval(undefined)
  }

  // A link press or a resend: the other rows keep their messages, a resend its own row's too.
  function clearForPress(id: string, resend = false) {
    failedRow.current = undefined
    setMessages((current) => afterPress(current, id, resend, shownIds.current))
    setRemoval(undefined)
  }

  const clearRefocus = useCallback(() => setRefocusId(undefined), [])
  // A list reload took a focused "Change email" away (the student has a password now, or left
  // the list): the row's link button gets the focus, else "Add student". Not when the rows of a
  // new view took it: the focus is on the search field by then.
  const focusAfterChangeEmail = useCallback(
    (rowLink: HTMLButtonElement | null) =>
      pendingFocus.set(() => {
        if (!focusUnmoved(null)) return
        ;(rowLink?.isConnected ? rowLink : addStudent.current)?.focus()
      }),
    [pendingFocus],
  )

  async function onLink(student: Student, issuer: HTMLButtonElement) {
    if (busyRef.current) {
      return
    }
    busyRef.current = true
    setBusyId(student.id)
    setBusyAction('link')
    clearForPress(student.id)
    setRefocusId(undefined)
    const view = views.current
    // A refused request changed nothing: the list stays as it is.
    let refused = false
    let failed = false
    try {
      const answer = await issueResetLink(student.id)
      if (mounted.current) {
        const base = { id: student.id, name: student.name, issuer }
        if ('link' in answer) {
          // A new link starts with a fresh copy status and no remembered focus.
          setLinkCopy('idle')
          linkFocus.current = null
          place({ ...base, kind: 'link', link: answer.link })
        } else {
          place({ ...base, kind: 'mailed', mailedTo: answer.mailedTo })
        }
      }
    } catch (failure) {
      failed = true
      refused = isForbidden(failure)
      if (mounted.current && view === views.current) {
        const message = {
          text: errorMessage(failure, t),
          seq: ++messageSeq.current,
        }
        // A student who is gone loses her row with the reload.
        const gone = failure instanceof ApiError && failure.status === 404
        setMessages(({ rows, noRow }) =>
          gone
            ? { rows, noRow: message }
            : { rows: { ...rows, [student.id]: message }, noRow },
        )
      }
    } finally {
      busyRef.current = false
      if (mounted.current) {
        setBusyId(undefined)
        setBusyAction(undefined)
        if (view !== views.current) {
          // Another view now: its rows take no focus. Focus that is nowhere gets the field.
          if (focusUnmoved(null)) {
            searchField.current?.focus()
          }
        } else if (failed && !shownIds.current.has(student.id)) {
          // Her row left while the request ran: nothing to return to.
          if (focusUnmoved(issuer)) {
            addStudent.current?.focus()
          }
        } else {
          setRefocusId(student.id)
          if (failed && (!refused || isReading())) {
            failedRow.current = student.id
          }
        }
        if (!refused) {
          void reload()
        }
      }
    }
  }

  // "Send again" of the shown notice: the reset-link request of R3, under the page's guard but
  // with its own path: no busy label on the row's button, no `refocusId`, and its failures go
  // to the notice, not to the page's messages. An answer that finds another box shown (Close, or a
  // new box) is dropped with no message (R6-S16).
  async function resend(
    notice: PlacedLink,
  ): Promise<SendAgainResult | undefined> {
    if (busyRef.current) {
      return undefined
    }
    busyRef.current = true
    setBusyId(notice.id)
    setBusyAction('resend')
    clearForPress(notice.id, true)
    const seq = shownSeq.current
    let result: SendAgainResult | undefined
    let refused = false
    try {
      const answer = await issueResetLink(notice.id)
      if (mounted.current && seq === shownSeq.current) {
        if ('link' in answer) {
          setMessages((current) => withoutRow(current, notice.id))
          // A link wins: the notice gives way to the link box. Decided now: focus the teacher
          // moved elsewhere meanwhile stays; focus lost with the busy button goes to the field.
          const active = document.activeElement
          const focusLink =
            focusUnmoved(null) || noticeHost.contains(active) ? true : undefined
          setLinkCopy('idle')
          linkFocus.current = null
          place({
            id: notice.id,
            name: notice.name,
            issuer: notice.issuer,
            focusLink,
            kind: 'link',
            link: answer.link,
          })
        } else {
          result = { ok: true }
        }
      }
    } catch (failure) {
      refused = isForbidden(failure)
      if (mounted.current && seq === shownSeq.current) {
        result = resendFailure(failure)
      }
    } finally {
      busyRef.current = false
      if (mounted.current) {
        setBusyId(undefined)
        setBusyAction(undefined)
        if (!refused) {
          void reload()
        }
      }
    }
    return result
  }

  function resendFailure(failure: unknown): SendAgainResult {
    const message = errorMessage(failure, t)
    if (failure instanceof ApiError) {
      if (failure.code === 'RATE_LIMITED' || failure.status === 429) {
        return { ok: false, message, retryable: false }
      }
      if (
        failure.code === 'NOT_FOUND' ||
        failure.code === 'TARGET_ACCOUNT_DEACTIVATED' ||
        failure.status === 404 ||
        failure.status === 409
      ) {
        return { ok: false, message, retryable: false, final: true }
      }
    }
    return { ok: false, message, retryable: true }
  }

  // A refusal or a field error: the backend changed nothing, so the list is not loaded again.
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

  // "Save" of the dialog: the request of R23 under the page's guard. A failure goes back to the
  // dialog, not to the page's alert. On success the dialog state is cleared first (its cleanup
  // returns focus), then the new box is placed with its one-shot focus flag; her row shows the
  // new address at once and the list loads again unless nothing changed. A 404 is the dialog's
  // `onNotFound`: the removal path loads the list itself.
  async function correct(target: CorrectTarget, email: string): Promise<void> {
    if (busyRef.current) {
      throw new Error('The page is busy')
    }
    busyRef.current = true
    setBusyId(target.id)
    setBusyAction('correct')
    clearMessages()
    let changed = true
    try {
      const answer = await correctStudentEmail(target.id, email)
      if (mounted.current) {
        update(target.id, { email })
        patch(target.id, { email })
        setCorrecting(undefined)
        const base = { id: target.id, name: target.name, issuer: target.issuer }
        if ('link' in answer) {
          setLinkCopy('idle')
          linkFocus.current = null
          place({ ...base, focusLink: true, kind: 'link', link: answer.link })
        } else {
          place({
            ...base,
            focusCorrect: true,
            kind: 'mailed',
            mailedTo: answer.mailedTo,
          })
        }
      }
    } catch (failure) {
      changed =
        !changedNothing(failure) &&
        !(failure instanceof ApiError && failure.status === 404)
      throw failure
    } finally {
      busyRef.current = false
      if (mounted.current) {
        setBusyId(undefined)
        setBusyAction(undefined)
        if (changed) {
          void reload()
        }
      }
    }
  }

  // The focus of a link answer is taken once, on the first mount of its box: a later remount
  // (the box moves when the list reloads) must not take focus again.
  function spendLinkFocus(box: number) {
    const spent = (current: PlacedLink | undefined) =>
      current && current.box === box
        ? { ...current, focusLink: undefined }
        : current
    shownRef.current = spent(shownRef.current)
    setShownLink(spent)
  }

  function onAdded(added: AddedStudent) {
    if (!mounted.current) {
      return
    }
    // A new link starts with a fresh copy status and no remembered focus.
    setLinkCopy('idle')
    linkFocus.current = null
    // No issuing action: Close returns focus to "Add student".
    const base = { id: added.id, name: added.name }
    if (added.link !== undefined) {
      place({ ...base, kind: 'link', link: added.link })
    } else if (added.mailedTo !== undefined) {
      place({ ...base, kind: 'mailed', mailedTo: added.mailedTo })
    } else {
      place(undefined)
    }
    pin([added.id])
    setAdding(undefined)
    clearMessages()
    void reload()
  }

  // The answer of a bulk add, its dialog still open. The box of an earlier link stays, as a
  // link is shown once (R10); with nobody added, so do the badges and the messages.
  function onAddedSeveral(created: string[]) {
    if (!mounted.current) {
      return
    }
    if (created.length > 0) {
      pin(created)
      clearMessages()
    }
    void reload()
  }

  // A removed student leaves the list at once; the reload then confirms it. A 404 means they
  // were not in it any more.
  function onRemoved(
    student: Pick<Student, 'id' | 'name'>,
    alreadyGone: boolean,
  ) {
    if (!mounted.current) {
      return
    }
    // The next row as displayed, else the previous one, else "Add student".
    // A student who is not listed has no neighbour.
    const index = shown?.findIndex((item) => item.id === student.id) ?? -1
    const neighbour =
      shown && index >= 0 ? (shown[index + 1] ?? shown[index - 1]) : undefined
    pendingFocus.set(() => {
      const button = neighbour && removeButtons.get(neighbour.id)
      ;(button ?? addStudent.current)?.focus()
    })
    drop(student.id, true)
    // Their count leaves at once, also if the reload fails.
    setWaiting((counts) => {
      const entry = counts?.students.find(
        (item) => item.studentId === student.id,
      )
      if (!counts || !entry) return counts
      return {
        total: counts.total - entry.count,
        students: counts.students.filter((item) => item !== entry),
      }
    })
    if (shownRef.current?.id === student.id) {
      place(undefined)
    }
    unpin(student.id)
    setRemoval(
      alreadyGone ? { kind: 'gone' } : { kind: 'removed', name: student.name },
    )
    setRemoving(undefined)
    void reload()
  }

  function closeLink(issuer?: HTMLButtonElement) {
    place(undefined)
    if (issuer?.isConnected && !issuer.disabled) {
      issuer.focus()
    } else {
      addStudent.current?.focus()
    }
  }

  const shown = items ? arrange(items) : undefined
  // The stored name wins over the entered one for an account that already existed.
  const linkStudent = shown?.find((item) => item.id === shownLink?.id)
  // The new notice's "Wrong address?" takes the focus of the dialog that made it, once, when it
  // is enabled (the request is still ending when the notice first appears). Where focus rested
  // when the box appeared (the dialog's cleanup has moved it) is remembered; focus the teacher
  // moved elsewhere before the button is enabled is not taken.
  const focusCorrect = shownLink?.focusCorrect
  const focusBox = shownLink?.box
  const pageBusy = busyId !== undefined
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
  }, [focusCorrect, focusBox, pageBusy])

  const listedIds = new Set(shown?.map((item) => item.id))
  useLayoutEffect(() => {
    shownIds.current = new Set(shown?.map((item) => item.id))
  })
  const aboveId = aboveTheList(messages.rows, listedIds)
  const aboveMessages = [
    messages.noRow,
    aboveId === undefined ? undefined : messages.rows[aboveId],
  ].filter((message) => message !== undefined)

  const linkRowShown = linkStudent !== undefined
  const linkBox = shownLink ? (
    shownLink.kind === 'mailed' ? (
      <NoticeSlot host={noticeHost} focusMemoryRef={noticeFocus} />
    ) : (
      <IssuedLink
        key={`${shownLink.id}:${shownLink.link}`}
        name={linkStudent?.name ?? shownLink.name}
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

  const count =
    matching === undefined
      ? undefined
      : new Intl.NumberFormat(i18n.resolvedLanguage).format(matching)
  // The header total and the failure line need a row on the page.
  const listed = shown !== undefined && shown.length > 0
  const total =
    listed && waiting && waiting.total > 0
      ? new Intl.NumberFormat(i18n.resolvedLanguage).format(waiting.total)
      : undefined
  const failureLineDue = listed && waitingFailed && waiting === undefined
  if (failureLineDue && !failureLineSeen) {
    setFailureLineSeen(true)
  }

  const pager = (bottom: boolean) => (
    <Pager
      page={page}
      pages={pageCount}
      previousRef={bottom ? bottomPrevious : topPrevious}
      nextRef={bottom ? bottomNext : topNext}
      onPrevious={() => goToPage(page - 1, bottom)}
      onNext={() => goToPage(page + 1, bottom)}
    />
  )

  // What stands in the list area instead of rows. With a load error only the alert does; no
  // rows of a total above 0 is a page still to come.
  let placeholder: ReactNode = null
  if (!loadError) {
    if (shown === undefined || (shown.length === 0 && (matching ?? 0) > 0)) {
      placeholder = <Text>{t('ui.loading')}</Text>
    } else if (shown.length === 0 && searched !== '') {
      placeholder = (
        <>
          <Text wrap>{t('students.search.noMatch')}</Text>
          <ButtonRow flush>
            <Button
              ref={leaveToSearch}
              variant="secondary"
              onClick={clearSearch}
            >
              {t('students.search.clear')}
            </Button>
          </ButtonRow>
        </>
      )
    } else if (shown.length === 0) {
      placeholder = <Text>{t('students.empty')}</Text>
    }
  }

  return (
    <Page layout="full">
      <PageHeader
        title={title}
        phoneTitleBar
        count={count}
        reserveCount
        summary={
          total === undefined ? null : (
            <>
              <ClockIcon size="small" />
              <span>{t('students.waiting.label', { number: total })}</span>
            </>
          )
        }
        action={
          <ButtonRow flush>
            <Button
              ref={joinToggle}
              variant="quiet"
              icon="link"
              ariaExpanded={joinOpen}
              ariaControls={joinOpen ? joinPanelId : undefined}
              disabled={joinBusy}
              onClick={() => {
                refocusJoin.current = !joinOpen
                setJoinOpen(!joinOpen)
              }}
            >
              {t('students.joinLink.open')}
            </Button>
            <Button
              variant="quiet"
              icon="plus"
              onClick={(event) =>
                setAddingSeveral({ opener: event.currentTarget })
              }
            >
              {t('students.bulk.open')}
            </Button>
            <Button
              ref={addStudent}
              icon="plus"
              onClick={(event) => setAdding({ opener: event.currentTarget })}
            >
              {t('students.add')}
            </Button>
          </ButtonRow>
        }
      />
      <PageContent>
        <FrameBanner />
        {joinOpen ? (
          <JoinLinkPanel id={joinPanelId} onBusyChange={setJoinBusy} />
        ) : null}
        {!linkRowShown ? linkBox : null}
        <StatusMessage tone="success">
          {removal?.kind === 'removed'
            ? t('students.remove.done', { name: removal.name })
            : undefined}
        </StatusMessage>
        {removal?.kind === 'gone' ? (
          <StatusMessage tone="danger">
            {t('students.remove.alreadyRemoved')}
          </StatusMessage>
        ) : null}
        {aboveMessages.map((message) => (
          <StatusMessage key={message.seq} tone="danger">
            {message.text}
          </StatusMessage>
        ))}
      </PageContent>
      <Toolbar>
        <SearchField
          label={t('students.search.label')}
          value={draft}
          inputRef={searchField}
          onChange={changeDraft}
          onSubmit={submitSearch}
        />
        {showPager ? pager(false) : null}
      </Toolbar>
      <div ref={listArea} aria-busy={stale ? true : undefined}>
        <PageContent>
          {loadError ? (
            <ErrorWithRetry
              message={t('students.loadFailed')}
              retryVariant="secondary"
              busy={retrying}
              retryRef={tryAgain}
              onRetry={retry}
            />
          ) : null}
          {placeholder}
          {failureLineSeen ? (
            <CountFailureLine
              text={
                failureLineDue ? t('students.waiting.loadFailed') : undefined
              }
            />
          ) : null}
        </PageContent>
        {shown && shown.length > 0 ? (
          <DataTable
            label={t('students.table')}
            columns={columns}
            equalNarrowTracks
            actionsBelow={shown.some(
              (student) => student.hasPassword === false,
            )}
          >
            {shown.map((student) => (
              <StudentRow
                key={student.id}
                student={student}
                waiting={waiting?.students.find(
                  (item) => item.studentId === student.id,
                )}
                userId={userId}
                justAdded={pinnedIds.includes(student.id)}
                busy={busyId !== undefined}
                pressed={busyId === student.id && busyAction === 'link'}
                refocus={student.id === refocusId}
                message={messages.rows[student.id]?.text}
                linkBox={shownLink?.id === student.id ? linkBox : undefined}
                onRefocused={clearRefocus}
                onLink={(issuer) => void onLink(student, issuer)}
                onChangeEmail={(opener, rowLink) => {
                  clearMessages()
                  setCorrecting({
                    target: {
                      key: `row-${++rowOpenings.current}`,
                      id: student.id,
                      name: student.name,
                      email: student.email,
                      issuer: opener,
                      rowLink,
                    },
                    opener,
                  })
                }}
                onChangeEmailGone={focusAfterChangeEmail}
                removeRef={(button) => {
                  removeButtons.set(student.id, button)
                  return () => removeButtons.delete(student.id)
                }}
                onRemove={(opener) => {
                  clearMessages()
                  setRemoving({ student, opener })
                }}
              />
            ))}
          </DataTable>
        ) : null}
      </div>
      {showPager ? <Toolbar end>{pager(true)}</Toolbar> : null}
      <LiveStatus message={announcement} />
      <LiveStatus message={status} />
      {shownLink?.kind === 'mailed'
        ? createPortal(
            <MailedLinkNotice
              key={shownLink.box}
              email={shownLink.mailedTo}
              onClose={() => closeLink(shownLink.issuer)}
              onSendAgain={() => resend(shownLink)}
              sendDisabled={busyId !== undefined}
              actions={
                <Button
                  ref={correctButton}
                  variant="secondary"
                  disabled={busyId !== undefined}
                  onClick={(event) =>
                    setCorrecting({
                      target: {
                        key: `notice-${shownLink.box}`,
                        id: shownLink.id,
                        name: shownLink.name,
                        email: shownLink.mailedTo,
                        issuer: shownLink.issuer,
                      },
                      opener: event.currentTarget,
                    })
                  }
                >
                  {t('emailCorrect.open')}
                </Button>
              }
            />,
            noticeHost,
          )
        : null}
      {adding ? (
        <AddStudentDialog
          opener={adding.opener}
          onCancel={() => setAdding(undefined)}
          onAdded={onAdded}
        />
      ) : null}
      {addingSeveral ? (
        <AddStudentsDialog
          opener={addingSeveral.opener}
          onCancel={() => setAddingSeveral(undefined)}
          onSent={onAddedSeveral}
        />
      ) : null}
      {correcting ? (
        <CorrectEmailDialog
          key={correcting.target.key}
          currentEmail={correcting.target.email}
          opener={correcting.opener}
          fallbackFocus={() => {
            const rowLink = correcting.target.rowLink
            return rowLink?.isConnected ? rowLink : addStudent.current
          }}
          send={(email) => correct(correcting.target, email)}
          onCancel={() => setCorrecting(undefined)}
          onNotFound={() => {
            setCorrecting(undefined)
            onRemoved(
              items?.find((item) => item.id === correcting.target.id) ?? {
                id: correcting.target.id,
                name: correcting.target.name,
              },
              true,
            )
          }}
        />
      ) : null}
      {removing ? (
        <RemoveStudentDialog
          student={removing.student}
          opener={removing.opener}
          fallbackFocus={addStudent}
          onCancel={() => setRemoving(undefined)}
          onRemoved={() => onRemoved(removing.student, false)}
          onGone={() => onRemoved(removing.student, true)}
        />
      ) : null}
    </Page>
  )
}
