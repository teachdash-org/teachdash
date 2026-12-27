import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import {
  answerProblem,
  type SentAnswer,
  type StoredAnswer,
} from '../api/studentLessons'
import type { AnyItemTypeEntry, Lang } from '../items/registry'
import type {
  AnswerStore,
  ItemRecord,
  SendEnd,
  SendOutcome,
} from '../pages/answerStore'
import { RestartDialog } from './RestartDialog'
import styles from './AnswerFrame.module.css'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import { EarlierCheck } from './EarlierCheck'
import { ErrorWithRetry } from './ErrorWithRetry'
import { ItemBoundary } from './ItemBoundary'
import { LiveStatus } from './LiveStatus'
import { ResultLine } from './ResultLine'
import { sameAnswer } from './sameAnswer'
import { StatusMessage } from './StatusMessage'
import { TeacherComment } from './TeacherComment'

// What the frame tells the page about its item's stored answer (design.md decision 6).
export type StoredChange = 'answered' | 'locked' | 'none'

type Banner = 'sendFailed' | 'tooLarge' | 'answerInvalid'

const bannerKey = {
  sendFailed: 'studentLesson.sendFailed',
  tooLarge: 'studentLesson.tooLarge',
  answerInvalid: 'studentLesson.answerInvalid',
} as const

type Failure = NonNullable<SendOutcome['failure']>

// Save wording of a page that does not speak of the lesson; the default is `studentLesson.*`.
export type AnswerMessages = Record<Banner | 'resultLoadFailed', string>

// The save the frame knows of, whether or not a read has it.
const savedAt = (record: ItemRecord | undefined) =>
  record?.sent?.submittedAt ?? record?.answer?.submittedAt

// What the record holds as stored: a mount, the recorder note and A25 must agree on it.
const storedValue = (record: ItemRecord | undefined): unknown =>
  record?.sent ? record.sent.value : record?.answer?.answer

// A field with nothing in it: no value, blank text, or only blank parts.
function isBlankValue(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value === 'string') return value.trim() === ''
  return typeof value === 'object' && Object.values(value).every(isBlankValue)
}

// The form of an answerable item: the entry's controlled `View`, one submit button (none while
// the answer is right) and the result block of the stored answer (web-student-content R4, R5;
// design.md decisions 4 to 6). The page wraps it in the item boundary, so a throwing `View`
// drops the whole form.
export function AnswerFrame({
  entry,
  itemId,
  content,
  lang,
  title,
  record,
  store,
  send,
  remove,
  reread,
  held,
  recheck,
  probe,
  onNotFound,
  onReload,
  onStoredChange,
  readOnly = false,
  hideLockLine = false,
  submitLabel,
  submitBusyLabel,
  submitVariant,
  onUnsavedChange,
  focusAfterUnseenRemoval,
  takesNoAnswers = false,
  read,
  messages,
}: {
  entry: AnyItemTypeEntry
  itemId: string
  content: unknown
  lang: Lang
  // The item's title, if it has one: it names the "Answer again" button.
  title?: string | null
  // What the page holds about the stored answer, if it holds anything.
  record: ItemRecord | undefined
  // Where the frame writes its sends and removals; after a wait it reads the record there.
  store: AnswerStore
  // The `PUT` of the answer with its body.
  send: (itemId: string, body: unknown) => Promise<SentAnswer>
  // The `DELETE` of the answer ("Answer again").
  remove: (itemId: string) => Promise<void>
  // The answers read again after a 200: the item's record once the page has applied them.
  reread: () => Promise<ItemRecord | undefined>
  // The stored answers of the page could not be read: the frame cannot send (R4-S14).
  held: boolean
  // After a 404 on send: reads the lesson again; "gone" when the page now shows the
  // not-available state (this frame is gone with it), "there" for anything else (R4-S12).
  recheck: () => Promise<'gone' | 'there'>
  // After a 404 on a restart: reads the lesson again; "gone" as `recheck` says, "there" when it
  // answers, "failed" when the read itself fails (R8-S6).
  probe: () => Promise<'gone' | 'there' | 'failed'>
  // The retry of the answers read answered 404: the page shows the not-available state.
  onNotFound: () => void
  // "Reload": the page reads the lesson and the answers again (R4-S11). `false` says the read
  // failed with the page left as it was: a restart that asked then shows its error.
  onReload: () => Promise<void | boolean>
  // The stored state of this item changed (a send, a 409 lock, a restart).
  onStoredChange?: (itemId: string, change: StoredChange) => void
  // Locked by the page, whatever the stored entry says.
  readOnly?: boolean
  // The page says why the item is locked: no locked line.
  hideLockLine?: boolean
  submitLabel?: string
  submitBusyLabel?: string
  submitVariant?: 'primary' | 'secondary'
  // `true` while the value differs from the saved one; `false` again when it does not, or the
  // frame goes.
  onUnsavedChange?: (itemId: string, unsaved: boolean) => void
  // Where focus goes when the read after a removal this frame did not see takes the focused
  // control away; the send button without it.
  focusAfterUnseenRemoval?: () => void
  // The homework no longer takes answers: a failed send puts the stored answer back (A25).
  takesNoAnswers?: boolean
  // A number that grows with each read the page applies: new page data.
  read?: number
  messages?: AnswerMessages
}) {
  const { t } = useTranslation()
  const form = useRef<HTMLFormElement>(null)
  const sendButton = useRef<HTMLButtonElement>(null)
  // The wrapper of the result line: it takes focus when the button is gone (R4-S26).
  const resultLine = useRef<HTMLDivElement>(null)
  // The wrapper of the locked line: it takes focus when a 409 switches the item to the
  // locked state (web-student-content R8-S9).
  const lockLine = useRef<HTMLDivElement>(null)
  const lockedByConflict = useRef(false)
  // A "Try again" of this frame is pending; a send is in the record.
  const inFlight = useRef(false)
  const mounted = useRef(true)
  // The control that had focus when the send started, if it is inside the form.
  const focusAtSend = useRef<Element | null>(null)
  // The student focused something outside the form while the send ran: also when that control
  // is gone again, as after a reset of another item, nothing is restored.
  const leftDuringSend = useRef(false)
  // What a mount starts from: the sent value until a read covers it, else the stored one.
  const [start] = useState(() => storedValue(record))
  // The send whose value the mount takes: a pending one, or a failed one that no frame has
  // shown, as none could while the fields were held.
  const [taken] = useState(
    () =>
      record?.sending ?? (record?.ended?.failure ? record.ended : undefined),
  )
  const [value, setValue] = useState(() => (taken ? taken.value : start))
  // What the mount took from a send: a `View` says nothing of a stored file while the record
  // does not hold it (A27).
  const [fromSending, setFromSending] = useState(
    () => taken && { value: taken.value },
  )
  // Such a mount counts the drops since the send started (A26).
  const [droppedDuringSend] = useState(
    () => !!taken && record?.dropped !== taken.dropped,
  )
  // The value that counts as saved.
  const [baseline, setBaseline] = useState(
    droppedDuringSend ? undefined : start,
  )
  // True while the `View` takes in a mount or new page data: what it reports then is its own
  // fit, not the student's change, so it is the baseline too.
  const takingIn = useRef(false)
  // A 409 on a send or a restart (R8-S9): the error code, the number of the refusal, and the
  // `submittedAt` of the saved answer the frame knew of then.
  const [conflict, setConflict] = useState<{
    code?: string
    at: number
    submittedAt?: string | null
  } | null>(null)
  const [status, setStatus] = useState('')
  const [restore, setRestore] = useState(0)
  // `at` and `value` are of the send that failed.
  const [banner, setBanner] = useState<{
    kind: Banner
    at: number
    value: unknown
  } | null>(null)
  const [unitErrors, setUnitErrors] = useState<
    Readonly<Record<number, readonly string[]>> | undefined
  >()
  const [retrying, setRetrying] = useState(false)
  const focusInDetails = useRef(false)
  const [reloading, setReloading] = useState(false)
  const [sendFocus, setSendFocus] = useState(0)
  // The button that opened the restart dialog, while the dialog is open.
  const [restartOpener, setRestartOpener] = useState<HTMLElement | null>(null)
  // Bumped by a restart: the `View` starts from its empty value.
  const [viewKey, setViewKey] = useState(0)
  // The answers the server held before: a `View` that holds files drops theirs. A mount from
  // a send may hold some; any other one starts from what is stored.
  const [removed, setRemoved] = useState<readonly unknown[] | undefined>(
    taken ? record?.droppedAnswers : undefined,
  )
  const [seenLost, setSeenLost] = useState(record?.droppedAnswers.length ?? 0)
  // Drops that are older than the mount are not news.
  const [seenDropped, setSeenDropped] = useState(record?.dropped ?? 0)
  const [lockFocus, setLockFocus] = useState(0)
  // A 400 with unit errors is waiting for its first invalid input to be drawn.
  const unitFocus = useRef(false)
  // The send that the last failure is about.
  const lastSend = useRef<{ at: number; value: unknown }>({
    at: 0,
    value: undefined,
  })
  // The number of the send this frame started: only it moves focus at the end of a send.
  const ownSend = useRef<number>(undefined)
  const movesFocus = useRef(false)

  const answer = record?.answer
  const sending = record?.sending
  const busy = sending !== undefined
  // The `PUT` answered 200 and no read covers it: its item result stands alone, with the
  // answer that was sent ("details could not be loaded"). While a send runs, only the block
  // of an earlier one shows.
  const partial = sending ? sending.earlier : record?.sent

  const unstored =
    fromSending !== undefined &&
    !sameAnswer(entry, fromSending.value, storedValue(record))

  // Whether a stored entry is an answer of the current item with this value.
  const holds = (answer: StoredAnswer | undefined, value: unknown) =>
    answer !== undefined &&
    answer.itemChanged !== true &&
    sameAnswer(entry, value, answer.answer)

  // A read found the answer gone or replaced: the files that went with it leave the `View`.
  if (record && record.droppedAnswers.length !== seenLost) {
    setSeenLost(record.droppedAnswers.length)
    setRemoved([...record.droppedAnswers, baseline])
  }
  // A read found the answer gone: nothing counts as saved, so what is left in the field is
  // unsent.
  if (record && record.dropped !== seenDropped) {
    setSeenDropped(record.dropped)
    setConflict(null)
    setBaseline(undefined)
  }

  // Another save than this page's counts as saved now, and the field stays. A blank field with
  // a blank baseline keeps it, so its "Save" cannot store blanks over that answer (A10). This
  // follows the drop above, which unsets the baseline, and reads the values of before it.
  const [seenExternal, setSeenExternal] = useState(record?.external ?? 0)
  if (record && record.external !== seenExternal) {
    setSeenExternal(record.external)
    if (!(isBlankValue(value) && isBlankValue(baseline))) {
      setBaseline(record.answer?.itemChanged ? undefined : storedValue(record))
    }
  }

  // The 200 of the pending send: what was sent is saved, also while the own read runs, unless
  // a reset has been seen since the send started (A26).
  const [seenSent, setSeenSent] = useState(record?.sent)
  if (record?.sent !== seenSent) {
    setSeenSent(record?.sent)
    if (sending && record?.sent && record.dropped === sending.dropped) {
      setBaseline(sending.value)
    }
  }

  // A later read ends the lock of a refused request only when it is of another save, or the
  // homework was said to be sent and the read says the item is not locked: a send refused for
  // another reason keeps its line.
  if (
    conflict &&
    record &&
    record.at > conflict.at &&
    (savedAt(record) !== conflict.submittedAt ||
      (conflict.code === 'HOMEWORK_LOCKED' &&
        answer !== undefined &&
        answer.locked !== true))
  ) {
    setConflict(null)
  }
  // The send that seemed to fail did store the answer.
  if (
    banner?.kind === 'sendFailed' &&
    record &&
    record.at > banner.at &&
    holds(answer, banner.value)
  ) {
    setBanner(null)
  }

  function lock(code: string | undefined) {
    setConflict({
      code,
      at: store.next(),
      submittedAt: savedAt(store.get(itemId)),
    })
  }

  function fail(kind: Banner) {
    setBanner({ kind, ...lastSend.current })
  }

  const report = useCallback((next: unknown) => {
    setValue(next)
    if (takingIn.current) setBaseline(next)
  }, [])

  // The answer the shown result was checked for, unless the item changed since (R4-S21).
  const checked = partial
    ? { result: partial.result, answer: partial.value }
    : answer && answer.itemChanged !== true
      ? answer
      : null
  const edited = checked !== null && !sameAnswer(entry, value, checked.answer)
  // `sameAnswer` equals nothing to a pending take, so it is always unsaved: its body is the
  // empty one, and it would be dropped without a word. A value that equals the shown stored
  // answer is saved too: the response of its save may have been lost.
  // An empty field beside no saved answer holds nothing to lose.
  const unsaved =
    !sameAnswer(entry, value, baseline) &&
    (checked === null || edited) &&
    !(baseline === undefined && isBlankValue(value))

  // The window opens at a mount, a restart and a new read, unless the student has a change
  // to keep. The `View`'s effects run before the frame's own effect, which closes it in the
  // same commit whether or not the `View` reported.
  useLayoutEffect(() => {
    takingIn.current = !unsaved
    // Only new data opens it, never a change of `unsaved`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, viewKey])
  useEffect(() => {
    takingIn.current = false
  }, [read, viewKey])

  // Layout effects: the page is current in the commit that shows the frame's new state, so
  // nothing painted says "Not saved" beside a saved result.
  const unsavedListener = useRef(onUnsavedChange)
  useLayoutEffect(() => {
    unsavedListener.current = onUnsavedChange
  })
  useLayoutEffect(() => {
    if (!unsaved) return
    unsavedListener.current?.(itemId, true)
    return () => unsavedListener.current?.(itemId, false)
  }, [unsaved, itemId])

  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Focus sits on a control the student went to: `<body>` and an ancestor of the form do
  // not count, as Safari puts focus on `main` (tabindex -1) after a mouse click on a button.
  function focusMovedAway() {
    const now = document.activeElement
    return now !== null && now !== document.body && !now.contains(form.current)
  }

  // Focus after a request: the control that had it, else the button, else (the button is
  // gone) the result line; never `<body>`.
  function focusAfterRequest(before: Element | null) {
    const target =
      before instanceof HTMLElement &&
      before.isConnected &&
      !(before as HTMLInputElement).disabled
        ? before
        : (sendButton.current ?? resultLine.current)
    target?.focus()
  }

  // After a send: nothing moves when the student has focused something outside the form
  // meanwhile (design.md decision 5).
  useLayoutEffect(() => {
    if (restore === 0) return
    // Disarmed at once: a later restore must not count a focus move of this send.
    const left = leftDuringSend.current
    leftDuringSend.current = false
    // A 409 took "Send" away: focus goes to the line that replaced it.
    if (lockedByConflict.current) {
      lockedByConflict.current = false
      lockLine.current?.focus()
      return
    }
    // WebKit can drop the scroll of a `focus()` made while the layout is dirty, leaving the
    // target out of view; this read settles the layout first.
    void form.current?.offsetHeight
    // Read and disarm first: an early return must not leave it armed for a later send.
    const unitPending = unitFocus.current
    unitFocus.current = false
    const elsewhere =
      !movesFocus.current ||
      ((left || focusMovedAway()) &&
        form.current?.contains(document.activeElement) !== true)
    if (unitPending) {
      const invalid = form.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"]',
      )
      if (invalid) {
        if (!elsewhere) {
          invalid.focus()
          // WebKit brings only the caret line of a text input into view, so the field can
          // land clipped; nothing moves when the whole unit is already in view.
          invalid.scrollIntoView({ block: 'nearest' })
        }
        return
      }
      // Nothing was drawn (an index past the gap count): the generic banner (R4-S17),
      // whatever has focus; only the focus move below waits for the student.
      setUnitErrors(undefined)
      fail('sendFailed')
    }
    if (elsewhere) return
    focusAfterRequest(focusAtSend.current)
  }, [restore])

  // A 409 on a restart: the dialog's own cleanup runs first, then focus goes to the line.
  useEffect(() => {
    if (lockFocus > 0) lockLine.current?.focus()
  }, [lockFocus])

  // A retry that succeeded took its button away. An input the student went to meanwhile
  // keeps focus too, as the `View` was not disabled.
  useLayoutEffect(() => {
    if (
      sendFocus > 0 &&
      (!focusMovedAway() || document.activeElement === resultLine.current)
    ) {
      focusAfterRequest(null)
    }
  }, [sendFocus])

  // The cleanup of a ref runs while the node is still in the page.
  const details = useCallback(
    (node: HTMLDivElement) => () => {
      focusInDetails.current = node.contains(document.activeElement)
    },
    [],
  )
  // The result block and "Answer again" go when a read lacks the answer.
  const lostFocus = useRef(false)
  const answered = useCallback(
    (node: HTMLElement | null) => () => {
      if (node?.contains(document.activeElement)) lostFocus.current = true
    },
    [],
  )
  useLayoutEffect(() => {
    const lost = lostFocus.current
    lostFocus.current = false
    if (!lost || !record?.unseenRemoval) return
    if (focusAfterUnseenRemoval) focusAfterUnseenRemoval()
    else sendButton.current?.focus()
  })

  // "Try again" went with focus on it: the result line takes it. Without one (a reset) the
  // page or the retry places focus.
  const showsDetails = partial !== undefined
  const showedDetails = useRef(showsDetails)
  useLayoutEffect(() => {
    // Focus that something else has placed meanwhile stays.
    if (
      showedDetails.current &&
      !showsDetails &&
      focusInDetails.current &&
      document.activeElement === document.body
    ) {
      resultLine.current?.focus()
    }
    showedDetails.current = showsDetails
  }, [showsDetails])

  const locked = readOnly || conflict !== null || answer?.locked === true

  // Nothing is left to check: no button, and Enter sends nothing.
  const answeredRight =
    checked?.result === 'correct' && !edited && !busy && !banner && !unitErrors

  // The one place a failed send is shown (design.md decision 3): the typed answer stays
  // in every case; an `answer` code wins over unit codes; a 400 that shows nothing is the
  // generic banner.
  function showFailure({ cause, at, submittedAt }: Failure) {
    const status = cause instanceof ApiError ? cause.status : undefined
    if (status === 400 && cause instanceof ApiError) {
      const problem = answerProblem(cause)
      if (problem.answer.length > 0) {
        fail('answerInvalid')
      } else if (Object.keys(problem.units).length > 0) {
        unitFocus.current = true
        setUnitErrors(problem.units)
      } else {
        fail('sendFailed')
      }
    } else if (status === 409) {
      lockedByConflict.current = movesFocus.current
      setConflict({
        code: cause instanceof ApiError ? cause.code : undefined,
        at,
        submittedAt,
      })
    } else if (status === 413) {
      fail('tooLarge')
    } else {
      // Dropped again at render if a read since the send holds the value.
      fail('sendFailed')
    }
  }

  // Field and baseline as a mount has them, with the files of the `View`: what was typed for a
  // failed send is not stored and can no longer be sent (A25).
  function showStored() {
    const stored = storedValue(record)
    setValue(stored)
    setBaseline(stored)
    setViewKey((count) => count + 1)
    setFromSending(undefined)
  }

  // How a send ended, shown by the frame that is mounted then, also one that did not start it.
  function showEnd(end: SendEnd) {
    // Nothing is said at the item and focus stays: the page's status line says why.
    if (end.failure && takesNoAnswers) {
      showStored()
      return
    }
    movesFocus.current = end.at === ownSend.current
    lastSend.current = { at: end.at, value: end.value }
    if (end.failure) {
      showFailure(end.failure)
    } else if (end.sent) {
      // A stored send ends the hiding of the recorder note (A27).
      setFromSending(undefined)
      // A reset or a later save seen since the send started stays: what was sent is then not
      // what counts as saved (A26, O2).
      const later =
        Date.parse(savedAt(record) ?? '') >
        Date.parse(end.sent.submittedAt ?? '')
      if (record?.dropped === end.dropped && !later) setBaseline(end.value)
      const held = record?.answer
      // The own read found the item locked (the homework was sent elsewhere between the
      // answer and the read): it acts like a 409 (R8-S9).
      if (movesFocus.current && held?.locked === true) {
        lockedByConflict.current = true
      }
      // With no block of its own to speak, the result of this save is said here, also when
      // another read brought it.
      if (!record?.sent && held?.submittedAt === end.sent.submittedAt) {
        announce(held)
      }
    }
    setRestore((count) => count + 1)
  }

  // A success that was there at the mount is not news; a failure still there was never shown.
  const shownEnd = useRef(record?.ended?.failure ? undefined : record?.ended)
  useLayoutEffect(() => {
    const end = record?.ended
    // The ref stops the second run of StrictMode, which still sees the record with the end.
    if (!end || end === shownEnd.current) return
    shownEnd.current = end
    showEnd(end)
    store.endShown(itemId, end.at)
  })

  // The result word of a stored answer, said in the frame's live region.
  function announce(answer: StoredAnswer | undefined) {
    if (answer && ['correct', 'wrong', 'unchecked'].includes(answer.result)) {
      setStatus(t(`studentLesson.result.${answer.result}`))
    }
  }

  // What a "Try again" read brought. True when it found the item locked while the frame was
  // not: it acts like a 409 (R8-S9).
  function apply(record: ItemRecord | undefined) {
    const fresh = record?.answer
    const newlyLocked = fresh?.locked === true && !locked
    if (fresh) onStoredChange?.(itemId, fresh.locked ? 'locked' : 'answered')
    announce(fresh)
    return newlyLocked
  }

  // The requests of a send and its end. They run on when the frame is gone ("Reload"), so
  // nothing here touches the frame's own state.
  async function sendValue(at: number, sent: unknown) {
    let outcome: SendOutcome = {}
    try {
      let saved: SentAnswer
      try {
        saved = await send(
          itemId,
          entry.answerBody ? entry.answerBody(sent) : { answer: sent },
        )
      } catch (cause) {
        const status = cause instanceof ApiError ? cause.status : undefined
        // A lesson that is gone says so itself: nothing at the item.
        if (status === 404 && (await recheck()) === 'gone') return
        outcome = {
          failure: {
            cause,
            at: store.next(),
            submittedAt: savedAt(store.get(itemId)),
          },
        }
        if (status === 409) onStoredChange?.(itemId, 'locked')
        return
      }
      outcome = { sent: saved }
      store.sendSaved(itemId, at, saved)
      try {
        const fresh = (await reread())?.answer
        if (fresh) {
          onStoredChange?.(itemId, fresh.locked ? 'locked' : 'answered')
        }
      } catch {
        // The end says what there is to say.
      }
    } finally {
      store.endSend(itemId, at, outcome)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || held || reloading || answeredRight) return
    // The entry's own check stops the send before the busy state (web-student-content R4-S18).
    const found = entry.check?.(value, content)
    if (found && Object.keys(found).length > 0) {
      movesFocus.current = true
      setStatus('')
      setBanner(null)
      unitFocus.current = true
      setUnitErrors(found)
      setRestore((count) => count + 1)
      return
    }
    // An untouched empty field beside another answer, as of another device: its send would store
    // blanks over that one (A19). A field that the student emptied has a baseline, so it is sent.
    const stored = storedValue(store.get(itemId))
    if (
      isBlankValue(value) &&
      isBlankValue(baseline) &&
      stored !== undefined &&
      !sameAnswer(entry, value, stored)
    ) {
      resultLine.current?.focus()
      return
    }
    // Refused by the record: a send of this item is pending, also one of a frame that is gone.
    const at = store.startSend(itemId, value)
    if (at === undefined) return
    ownSend.current = at
    unitFocus.current = false
    const active = document.activeElement
    focusAtSend.current =
      active && form.current?.contains(active) ? active : null
    setStatus('')
    setBanner(null)
    setUnitErrors(undefined)
    const watchFocus = ({ target }: FocusEvent) => {
      const to = target as Node
      // An ancestor of the form does not count, as in `focusMovedAway`.
      if (!form.current?.contains(to) && !to.contains(form.current)) {
        leftDuringSend.current = true
      }
    }
    document.addEventListener('focusin', watchFocus)
    try {
      await sendValue(at, value)
    } finally {
      document.removeEventListener('focusin', watchFocus)
    }
  }

  // "Try again" under the item result alone (R4-S9): the pending press keeps focus on the
  // `aria-disabled` button; a success moves it on, a 404 is the page's business.
  async function retryDetails() {
    if (inFlight.current) return
    inFlight.current = true
    setRetrying(true)
    try {
      const record = await reread()
      if (!mounted.current) return
      if (apply(record)) setLockFocus((count) => count + 1)
      else setSendFocus((count) => count + 1)
    } catch (failure) {
      if (
        mounted.current &&
        failure instanceof ApiError &&
        failure.status === 404
      ) {
        onNotFound()
      }
    } finally {
      inFlight.current = false
      if (mounted.current) setRetrying(false)
    }
  }

  async function reload() {
    setReloading(true)
    try {
      await onReload()
    } finally {
      if (mounted.current) setReloading(false)
    }
  }

  // The delete answered 204: the item is unanswered again, with no re-read of the page.
  function restarted() {
    setRestartOpener(null)
    setBanner(null)
    setUnitErrors(undefined)
    setRemoved(undefined)
    setValue(undefined)
    setBaseline(undefined)
    setViewKey((count) => count + 1)
    setStatus(t('studentLesson.restart.item.done'))
    onStoredChange?.(itemId, 'none')
  }

  // "Answer again": the record says so while the request runs, and is empty after a 204.
  async function removeAnswer() {
    store.removeStarted(itemId)
    try {
      await remove(itemId)
    } catch (failure) {
      store.removeFailed(itemId)
      throw failure
    }
    if (mounted.current) {
      store.removed(itemId)
    } else {
      store.removedUnseen(itemId)
      // The frame that took this one's place shows the old answer: a read decides what stays.
      // A failed one leaves the page as it is.
      void reread().catch(() => {})
    }
  }

  // A 404: the lesson is read again; a lesson that is there is read again as "Reload" does.
  async function missing() {
    const state = await probe()
    if (state === 'failed') return false
    return state !== 'there' || (await onReload()) !== false
  }

  const AnswerResult = entry.AnswerResult
  const teacherChecked =
    typeof entry.teacherChecked === 'function'
      ? entry.teacherChecked(content)
      : entry.teacherChecked === true
  const previousResult = edited ? (
    <p className={styles.previous}>{t('studentLesson.previousResult')}</p>
  ) : null
  const resultOf = (result: string, checkedAt?: unknown) => (
    <div ref={resultLine} tabIndex={-1} className={styles.resultLine}>
      <ResultLine result={result} checkedAt={checkedAt} />
    </div>
  )
  return (
    <form ref={form} className={styles.form} onSubmit={(e) => void submit(e)}>
      <entry.View
        key={viewKey}
        content={content}
        lang={lang}
        answer={value}
        onAnswer={report}
        disabled={busy || held || locked}
        errors={unitErrors}
        // Only a `View` with files reads it (`RemovedProps`).
        {...{
          removed,
          unstored,
          // What a read holds: a sent value may still name files a reset has deleted.
          kept: answer?.answer,
          replaced: !!(record?.answer || record?.sent),
        }}
        checked={
          entry.marksInView && !partial && answer?.itemChanged !== true
            ? answer
            : undefined
        }
      />
      {locked ? (
        hideLockLine ? null : (
          <div ref={lockLine} tabIndex={-1} className={styles.lockLine}>
            <StatusMessage tone="neutral">
              {t('studentLesson.locked')}
            </StatusMessage>
          </div>
        )
      ) : answeredRight ? null : (
        <div className={styles.actions}>
          {banner?.kind === 'answerInvalid' ? (
            <ErrorWithRetry
              message={messages?.answerInvalid ?? t(bannerKey.answerInvalid)}
              retryLabel={t('studentLesson.reload')}
              retryVariant="secondary"
              busy={reloading}
              onRetry={() => void reload()}
            />
          ) : banner ? (
            <StatusMessage tone="danger">
              {messages?.[banner.kind] ?? t(bannerKey[banner.kind])}
            </StatusMessage>
          ) : null}
          <div className={styles.send}>
            <Button
              type="submit"
              ref={sendButton}
              variant={submitVariant}
              busy={busy}
              disabled={held || reloading}
              busyLabel={
                submitBusyLabel ??
                t(
                  teacherChecked
                    ? 'studentLesson.sending'
                    : 'studentLesson.checking',
                )
              }
            >
              {submitLabel ??
                t(
                  teacherChecked ? 'studentLesson.send' : 'studentLesson.check',
                )}
            </Button>
          </div>
        </div>
      )}
      <LiveStatus message={status} />
      {partial ? (
        <div
          key="details"
          ref={details}
          className={styles.result}
          aria-busy={busy ? true : undefined}
        >
          {previousResult}
          {resultOf(partial.result)}
          <ErrorWithRetry
            message={
              messages?.resultLoadFailed ?? t('studentLesson.resultLoadFailed')
            }
            retryVariant="secondary"
            busy={retrying || busy}
            onRetry={() => void retryDetails()}
          />
        </div>
      ) : answer ? (
        <div
          ref={answered}
          className={styles.result}
          aria-busy={busy ? true : undefined}
        >
          {answer.itemChanged ? (
            <StatusMessage tone="neutral">
              {t('studentLesson.itemChanged')}
            </StatusMessage>
          ) : null}
          {previousResult}
          {resultOf(answer.result, answer.checkedAt)}
          {AnswerResult && !entry.marksInView && !answer.itemChanged ? (
            <ItemBoundary resetKeys={[itemId, content, answer]} fallback={null}>
              <AnswerResult
                content={content}
                answer={answer.answer}
                marks={answer.marks}
                acceptedAnswers={answer.acceptedAnswers}
                lang={lang}
              />
            </ItemBoundary>
          ) : null}
          <TeacherComment
            comment={answer.comment}
            commentedAt={answer.commentedAt}
          />
          <EarlierCheck previous={answer.previous} audience="student" />
        </div>
      ) : null}
      {answer &&
      !partial &&
      !locked &&
      !held &&
      !busy &&
      !retrying &&
      !reloading ? (
        <ButtonRow flush startEdge>
          <Button
            ref={answered}
            variant="muted"
            ariaLabel={
              title
                ? t('studentLesson.restart.item.actionFor', { title })
                : undefined
            }
            onClick={(event) => {
              setStatus('')
              setRestartOpener(event.currentTarget)
            }}
          >
            {t('studentLesson.restart.item.action')}
          </Button>
        </ButtonRow>
      ) : null}
      {restartOpener ? (
        <RestartDialog
          kind="item"
          opener={restartOpener}
          fallbackFocus={sendButton}
          request={removeAnswer}
          onCancel={() => setRestartOpener(null)}
          onDone={restarted}
          onLocked={() => {
            setRestartOpener(null)
            lock('HOMEWORK_LOCKED')
            setLockFocus((count) => count + 1)
            onStoredChange?.(itemId, 'locked')
          }}
          onMissing={missing}
        />
      ) : null}
    </form>
  )
}
