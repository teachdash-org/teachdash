import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import {
  listLessonStudents,
  openLesson,
  type LessonStudent,
} from '../api/lessonAccess'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { StatusMessage } from '../ui/StatusMessage'
import { StudentPickList } from '../ui/StudentPickList'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { usePendingFocus } from './usePendingFocus'
import { useSubmit } from './useSubmit'

// The most students one live session takes.
const LIMIT = 30
// A read inside the pending dialog that has no answer by then is given up.
const READ_TIMEOUT_MS = 10_000

type List =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; students: LessonStudent[] }

// `ids` is null until a list has arrived. `missing` marks a submit with nothing ticked.
type Ticks = { ids: ReadonlySet<string> | null; missing: boolean }

// What a read that follows an opening or a refused start brings with it: the student to tick
// and the banner to show. A retry of a failed one keeps the tick, and the banner of a start.
type After = { opening?: boolean; tick?: string; banner?: string }

function ticksOf(ids: ReadonlySet<string>, missing: boolean): Ticks {
  return { ids, missing: missing && ids.size === 0 }
}

// The first list ticks all open students when they fit; a later one keeps the ticks of those
// still open and may add one.
function ticksAfter(
  students: LessonStudent[],
  previous: Ticks,
  tick: string | undefined,
): Ticks {
  const open = students.filter((student) => student.open).map(({ id }) => id)
  const ids = new Set(
    previous.ids
      ? open.filter((id) => previous.ids?.has(id))
      : open.length <= LIMIT
        ? open
        : [],
  )
  if (tick !== undefined && open.includes(tick) && ids.size < LIMIT) {
    ids.add(tick)
  }
  return ticksOf(ids, previous.missing)
}

// Whether focus may still be handed on: the person has not moved it to another control.
function unmoved(pressed: Element) {
  const active = document.activeElement
  return (
    !active ||
    active === document.body ||
    active instanceof HTMLDialogElement ||
    active === pressed
  )
}

// Starting a live lesson of this lesson (web-live-lesson R1). `opener` is the head's button;
// `fallbackFocus` takes the focus when it has left the page. `onGone` answers a lesson that
// is no longer there.
export function StartLiveDialog({
  courseId,
  lessonId,
  courseHref,
  opener,
  fallbackFocus,
  onCancel,
  onGone,
}: {
  courseId: string
  lessonId: string
  courseHref: string
  opener: HTMLElement
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  onGone: () => void
}) {
  const { t } = useTranslation()
  const [list, setList] = useState<List>({ kind: 'loading' })
  const [ticks, setTicks] = useState<Ticks>({ ids: null, missing: false })
  const [banner, setBanner] = useState<string>()
  const [openingId, setOpeningId] = useState<string>()
  const [retrying, setRetrying] = useState(false)
  const { error, submitting, inFlight, mounted, run, clearError } = useSubmit()
  const pendingFocus = usePendingFocus()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const boxes = useRef(new Map<string, HTMLInputElement>())
  const afterRetry = useRef<After>({})
  // The newest read wins; closing the dialog bumps it, so a late answer does nothing.
  const loadSeq = useRef(0)
  const gone = useRef(onGone)
  useEffect(() => {
    gone.current = onGone
  })
  // Focus waits for the end of the request: until then its target may be disabled.
  useEffect(() => {
    if (!submitting) pendingFocus.run()
  })

  // Reads the list. 'stale' and 'gone' are over: the caller does nothing more.
  const read = useCallback(
    async (signal?: AbortSignal) => {
      const seq = ++loadSeq.current
      let students: LessonStudent[] | undefined
      let failure: unknown
      try {
        students = await listLessonStudents(courseId, lessonId, signal)
      } catch (caught) {
        failure = caught
      }
      if (seq !== loadSeq.current) {
        return 'stale'
      }
      if (students !== undefined) {
        return students
      }
      if (failure instanceof ApiError && failure.status === 404) {
        gone.current()
        return 'gone'
      }
      return 'failed'
    },
    [courseId, lessonId],
  )

  const show = useCallback(
    (answer: Awaited<ReturnType<typeof read>>, tick?: string) => {
      if (answer === 'failed') {
        setList({ kind: 'failed' })
      } else if (answer !== 'stale' && answer !== 'gone') {
        setList({ kind: 'ready', students: answer })
        setTicks((previous) => ticksAfter(answer, previous, tick))
      }
    },
    [],
  )

  useEffect(() => {
    void read().then((answer) => show(answer))
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, not a node: read when the dialog closes
      loadSeq.current++
    }
  }, [read, show])

  const focusCancel = () => cancelRef.current?.focus()

  // The read inside a pending request. `pressed` and `target` say where the focus goes, unless
  // the person moved it meanwhile.
  async function reread(
    after: After,
    pressed: Element,
    target: () => HTMLElement | null | undefined,
  ) {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), READ_TIMEOUT_MS)
    const students = await read(abort.signal)
    clearTimeout(timer)
    show(students, after.tick)
    if (students === 'stale' || students === 'gone') {
      return
    }
    if (students === 'failed') {
      afterRetry.current = after.opening ? { tick: after.tick } : after
      pendingFocus.set(() => retryRef.current?.focus())
    } else if (students.length === 0) {
      pendingFocus.set(focusCancel)
    } else {
      setBanner(after.banner)
      pendingFocus.set(() => {
        if (!unmoved(pressed)) return
        const element = target()
        if (element && element.isConnected && !element.matches(':disabled')) {
          element.focus()
        } else {
          focusCancel()
        }
      })
    }
  }

  async function retry(button: HTMLButtonElement) {
    setRetrying(true)
    const students = await read()
    show(students, afterRetry.current.tick)
    if (students === 'stale' || students === 'gone') {
      return
    }
    setRetrying(false)
    if (students === 'failed') {
      return
    }
    setBanner(students.length === 0 ? undefined : afterRetry.current.banner)
    pendingFocus.set(() => {
      if (unmoved(button)) focusCancel()
    })
  }

  function clearBanner() {
    clearError()
    setBanner(undefined)
  }

  function open(studentId: string, button: HTMLButtonElement) {
    setBanner(undefined)
    setOpeningId(studentId)
    void run(
      async () => {
        let refused = false
        try {
          await openLesson(courseId, studentId, lessonId)
        } catch (failure) {
          if (!(failure instanceof ApiError && failure.status === 404)) {
            pendingFocus.set(() => {
              if (unmoved(button)) button.focus()
            })
            throw failure
          }
          refused = true
        }
        if (!mounted.current) return
        // A 404 keeps the button while the student is still listed as closed.
        await reread(
          refused
            ? { opening: true, banner: t('live.start.changed') }
            : { opening: true, tick: studentId },
          button,
          () => (refused ? button : boxes.current.get(studentId)),
        )
      },
      () => false,
      () => setOpeningId(undefined),
    )
  }

  function submit(button: HTMLButtonElement) {
    clearBanner()
    const ids = ticks.ids
    if (!ids || ids.size === 0) {
      setTicks((previous) => ({ ...previous, missing: true }))
      const dialog = button.closest('dialog')
      const first =
        dialog?.querySelector<HTMLElement>('fieldset input:enabled') ??
        dialog?.querySelector<HTMLElement>('fieldset button:enabled')
      first?.focus()
    }
    // The request that starts the session is task 4.1.
  }

  const students = list.kind === 'ready' ? list.students : []
  const empty = list.kind === 'ready' && students.length === 0
  const ids = ticks.ids ?? new Set<string>()
  const openCount = students.filter((student) => student.open).length
  const message = error ?? banner
  // The pending request that is not an opening is the start.
  const starting = submitting && openingId === undefined

  return (
    <Dialog
      title={t('live.start.action')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={cancelRef}
      onCancel={() => {
        if (!inFlight.current) onCancel()
      }}
      onClose={onCancel}
      busy={submitting}
    >
      {list.kind === 'loading' ? (
        <Text>{t('ui.loading')}</Text>
      ) : list.kind === 'failed' ? (
        <StatusMessage tone="danger">
          {t('live.start.loadFailed')}
        </StatusMessage>
      ) : empty ? (
        <>
          <Text>{t('live.start.noStudents')}</Text>
          <Text>
            <TextLink to={courseHref}>{t('parts.toCourse')}</TextLink>
          </Text>
        </>
      ) : (
        <StudentPickList
          label={t('courseStudents.title')}
          students={students.map((student) => ({
            ...student,
            checked: ids.has(student.id),
            disabled:
              !student.open || (!ids.has(student.id) && ids.size >= LIMIT),
          }))}
          busy={starting}
          openingId={openingId}
          hint={openCount > LIMIT ? t('live.start.limit') : undefined}
          error={ticks.missing ? t('live.start.choose') : undefined}
          onToggle={(id, checked) => {
            setTicks((previous) => {
              const next = new Set(previous.ids)
              if (checked) next.add(id)
              else next.delete(id)
              return ticksOf(next, previous.missing)
            })
          }}
          onOpen={open}
          checkboxRef={(id, element) => {
            if (element) boxes.current.set(id, element)
            else boxes.current.delete(id)
          }}
        />
      )}
      {message ? <StatusMessage tone="danger">{message}</StatusMessage> : null}
      <DialogActions>
        <Button
          ref={cancelRef}
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          {t('live.start.cancel')}
        </Button>
        {list.kind === 'failed' ? (
          <Button
            ref={retryRef}
            variant="secondary"
            ariaDisabled={retrying}
            onClick={(event) => {
              if (retrying) return
              // Safari does not focus a button on a click; the pressed one keeps focus.
              event.currentTarget.focus()
              void retry(event.currentTarget)
            }}
          >
            {t('ui.tryAgain')}
          </Button>
        ) : empty ? null : (
          <Button
            disabled={list.kind === 'loading' || submitting}
            busy={starting}
            busyLabel={t('live.start.starting')}
            onClick={(event) => submit(event.currentTarget)}
          >
            {t('live.start.action')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
