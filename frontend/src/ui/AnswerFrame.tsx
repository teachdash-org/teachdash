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

// Save wording of a page that does not speak of the lesson; the default is `studentLesson.*`.
export type AnswerMessages = Record<Banner | 'resultLoadFailed', string>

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
  stored,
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
  read,
  onSaved,
  removedSave,
  messages,
}: {
  entry: AnyItemTypeEntry
  itemId: string
  content: unknown
  lang: Lang
  // The item's title, if it has one: it names the "Answer again" button.
  title?: string | null
  // The stored entry the page read with the lesson, if the item has one.
  stored: StoredAnswer | undefined
  // The `PUT` of the answer with its body.
  send: (itemId: string, body: unknown) => Promise<SentAnswer>
  // The `DELETE` of the answer ("Answer again").
  remove: (itemId: string) => Promise<void>
  // The answers read again after a 200.
  reread: () => Promise<StoredAnswer[]>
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
  // A number that grows with each read the page applies: new page data.
  read?: number
  // The `PUT` answered 200, whether or not the re-read after it succeeds.
  onSaved?: (itemId: string, sent: SentAnswer) => void
  // The `submittedAt` of a saved answer that a read of the page no longer found.
  removedSave?: string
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
  const inFlight = useRef(false)
  const mounted = useRef(true)
  // The control that had focus when the send started, if it is inside the form.
  const focusAtSend = useRef<Element | null>(null)
  const [value, setValue] = useState<unknown>(stored?.answer)
  // The value that counts as saved.
  const [baseline, setBaseline] = useState<unknown>(stored?.answer)
  // True while the `View` takes in a mount or new page data: what it reports then is its own
  // fit, not the student's change, so it is the baseline too.
  const takingIn = useRef(false)
  const [shown, setShown] = useState(stored)
  const [seenStored, setSeenStored] = useState(stored)
  const [busy, setBusy] = useState(false)
  // A 409 on a send or a restart (R8-S9): the error code, and the `submittedAt` of the saved
  // answer the frame knew of then.
  const [conflict, setConflict] = useState<{
    code?: string
    submittedAt?: string | null
  } | null>(null)
  const [status, setStatus] = useState('')
  const [restore, setRestore] = useState(0)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [unitErrors, setUnitErrors] = useState<
    Readonly<Record<number, readonly string[]>> | undefined
  >()
  // The `PUT` answered 200 but the re-read failed: its item result stands alone, with the
  // answer that was sent.
  const [partial, setPartial] = useState<
    (SentAnswer & { answer: unknown }) | null
  >(null)
  const [retrying, setRetrying] = useState(false)
  // Bumped when a read, not "Try again", ends the "details could not be loaded" state.
  const [detailsRead, setDetailsRead] = useState(0)
  const focusInDetails = useRef(false)
  const [reloading, setReloading] = useState(false)
  const [sendFocus, setSendFocus] = useState(0)
  // The button that opened the restart dialog, while the dialog is open.
  const [restartOpener, setRestartOpener] = useState<HTMLElement | null>(null)
  // Bumped by a restart: the `View` starts from its empty value.
  const [viewKey, setViewKey] = useState(0)
  // The answers a read found gone: a `View` that holds files drops theirs.
  const [removed, setRemoved] = useState<readonly unknown[]>()
  const [lockFocus, setLockFocus] = useState(0)
  // A 400 with unit errors is waiting for its first invalid input to be drawn.
  const unitFocus = useRef(false)

  // Whether a stored entry is an answer of the current item with this value.
  const holds = (answer: StoredAnswer | undefined, value: unknown) =>
    answer !== undefined &&
    answer.itemChanged !== true &&
    sameAnswer(entry, value, answer.answer)

  // The server holds no answer of this item any more: nothing counts as saved, so what is
  // left in the field is unsent.
  function forget() {
    setRemoved([seenStored?.answer, shown?.answer, partial?.answer, baseline])
    setPartial(null)
    setConflict(null)
    setBaseline(undefined)
  }

  function lock(code: string | undefined) {
    setConflict({
      code,
      submittedAt: partial?.submittedAt ?? shown?.submittedAt,
    })
  }

  // A new read of the page decides again what the frame shows; the typed value stays. It ends
  // the lock of a refused request only when the entry is gone or is of another save, or the
  // homework was said to be sent and the read says the item is not locked: a send refused for
  // another reason keeps its line. One that has the saved answer's full result ends the "details could
  // not be loaded" state.
  if (stored !== seenStored) {
    setSeenStored(stored)
    setShown(stored)
    if (stored === undefined) {
      forget()
    } else {
      if (
        conflict &&
        (stored.submittedAt !== conflict.submittedAt ||
          (conflict.code === 'HOMEWORK_LOCKED' && stored.locked !== true))
      ) {
        setConflict(null)
      }
      if (
        partial?.submittedAt &&
        stored.submittedAt &&
        Date.parse(stored.submittedAt) >= Date.parse(partial.submittedAt)
      ) {
        setPartial(null)
        setDetailsRead((count) => count + 1)
      }
      // The send that seemed to fail did store the answer.
      if (banner === 'sendFailed' && holds(stored, value)) setBanner(null)
    }
  }
  // The same for a saved answer that the page never held, also when the re-read fails after
  // this word.
  if (partial && partial.submittedAt === removedSave) forget()
  // What `stored` is when a request that started earlier ends.
  const storedNow = useRef(stored)
  useLayoutEffect(() => {
    storedNow.current = stored
  })

  const report = useCallback((next: unknown) => {
    setValue(next)
    if (takingIn.current) setBaseline(next)
  }, [])

  // The answer the shown result was checked for, unless the item changed since (R4-S21).
  const checked =
    partial ?? (shown && shown.itemChanged !== true ? shown : null)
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
      focusMovedAway() &&
      form.current?.contains(document.activeElement) !== true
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
      setBanner('sendFailed')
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
    if (sendFocus > 0 && !focusMovedAway()) focusAfterRequest(null)
  }, [sendFocus])

  // The cleanup of a ref runs while the node is still in the page.
  const details = useCallback(
    (node: HTMLDivElement) => () => {
      focusInDetails.current = node.contains(document.activeElement)
    },
    [],
  )
  // "Try again" went with focus on it: the result line takes it.
  useLayoutEffect(() => {
    if (detailsRead > 0 && focusInDetails.current) resultLine.current?.focus()
  }, [detailsRead])

  const locked = readOnly || conflict !== null || shown?.locked === true

  // Nothing is left to check: no button, and Enter sends nothing.
  const answeredRight =
    checked?.result === 'correct' && !edited && !busy && !banner && !unitErrors

  // The one place a failed send is handled (design.md decision 3): the typed answer stays
  // in every case; an `answer` code wins over unit codes; a 400 that shows nothing is the
  // generic banner.
  async function handleFailure(failure: unknown) {
    const status = failure instanceof ApiError ? failure.status : undefined
    if (status === 400 && failure instanceof ApiError) {
      const problem = answerProblem(failure)
      if (problem.answer.length > 0) {
        setBanner('answerInvalid')
      } else if (Object.keys(problem.units).length > 0) {
        unitFocus.current = true
        setUnitErrors(problem.units)
      } else {
        setBanner('sendFailed')
      }
    } else if (status === 404) {
      if ((await recheck()) === 'gone') return
      setBanner('sendFailed')
    } else if (status === 409) {
      lockedByConflict.current = true
      lock(failure instanceof ApiError ? failure.code : undefined)
      onStoredChange?.(itemId, 'locked')
    } else if (status === 413) {
      setBanner('tooLarge')
    } else if (
      // A read that came while the request ran may show the answer stored all the same.
      storedNow.current === stored ||
      !holds(storedNow.current, value)
    ) {
      setBanner('sendFailed')
    }
  }

  // True when the re-read found the item locked while the frame was not (the homework was sent
  // elsewhere between the answer and the read): it acts like a 409 (R8-S9).
  function apply(answers: StoredAnswer[]) {
    const fresh = answers.find((answer) => answer.itemId === itemId)
    const newlyLocked = fresh?.locked === true && !locked
    setShown(fresh)
    setPartial(null)
    if (fresh) onStoredChange?.(itemId, fresh.locked ? 'locked' : 'answered')
    if (fresh && ['correct', 'wrong', 'unchecked'].includes(fresh.result)) {
      setStatus(t(`studentLesson.result.${fresh.result}`))
    }
    return newlyLocked
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || held || reloading || answeredRight) return
    // The entry's own check stops the send before the busy state (web-student-content R4-S18).
    const found = entry.check?.(value, content)
    if (found && Object.keys(found).length > 0) {
      setStatus('')
      setBanner(null)
      unitFocus.current = true
      setUnitErrors(found)
      setRestore((count) => count + 1)
      return
    }
    inFlight.current = true
    unitFocus.current = false
    const active = document.activeElement
    focusAtSend.current =
      active && form.current?.contains(active) ? active : null
    setStatus('')
    setBanner(null)
    setUnitErrors(undefined)
    setBusy(true)
    try {
      let sent: SentAnswer
      try {
        sent = await send(
          itemId,
          entry.answerBody ? entry.answerBody(value) : { answer: value },
        )
      } catch (failure) {
        if (mounted.current) await handleFailure(failure)
        return
      }
      if (mounted.current) setBaseline(value)
      onSaved?.(itemId, sent)
      try {
        const answers = await reread()
        if (mounted.current && apply(answers)) lockedByConflict.current = true
      } catch {
        if (mounted.current) setPartial({ ...sent, answer: value })
      }
    } finally {
      inFlight.current = false
      if (mounted.current) {
        setBusy(false)
        setRestore((count) => count + 1)
      }
    }
  }

  // "Try again" under the item result alone (R4-S9): the pending press keeps focus on the
  // `aria-disabled` button; a success moves it on, a 404 is the page's business.
  async function retryDetails() {
    if (inFlight.current) return
    inFlight.current = true
    setRetrying(true)
    try {
      const answers = await reread()
      if (!mounted.current) return
      if (apply(answers)) setLockFocus((count) => count + 1)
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
    setShown(undefined)
    setPartial(null)
    setBanner(null)
    setUnitErrors(undefined)
    setRemoved(undefined)
    setValue(undefined)
    setBaseline(undefined)
    setViewKey((count) => count + 1)
    setStatus(t('studentLesson.restart.item.done'))
    onStoredChange?.(itemId, 'none')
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
        {...{ removed }}
        checked={
          entry.marksInView && !partial && shown?.itemChanged !== true
            ? shown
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
          {banner === 'answerInvalid' ? (
            <ErrorWithRetry
              message={messages?.answerInvalid ?? t(bannerKey.answerInvalid)}
              retryLabel={t('studentLesson.reload')}
              retryVariant="secondary"
              busy={reloading}
              onRetry={() => void reload()}
            />
          ) : banner ? (
            <StatusMessage tone="danger">
              {messages?.[banner] ?? t(bannerKey[banner])}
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
      ) : shown ? (
        <div className={styles.result} aria-busy={busy ? true : undefined}>
          {shown.itemChanged ? (
            <StatusMessage tone="neutral">
              {t('studentLesson.itemChanged')}
            </StatusMessage>
          ) : null}
          {previousResult}
          {resultOf(shown.result, shown.checkedAt)}
          {AnswerResult && !entry.marksInView && !shown.itemChanged ? (
            <ItemBoundary resetKeys={[itemId, content, shown]} fallback={null}>
              <AnswerResult
                content={content}
                answer={shown.answer}
                marks={shown.marks}
                acceptedAnswers={shown.acceptedAnswers}
                lang={lang}
              />
            </ItemBoundary>
          ) : null}
          <TeacherComment
            comment={shown.comment}
            commentedAt={shown.commentedAt}
          />
          <EarlierCheck previous={shown.previous} audience="student" />
        </div>
      ) : null}
      {shown &&
      !partial &&
      !locked &&
      !held &&
      !busy &&
      !retrying &&
      !reloading ? (
        <ButtonRow flush startEdge>
          <Button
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
          request={() => remove(itemId)}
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
