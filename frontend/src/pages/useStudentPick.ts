import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import {
  listLessonStudents,
  openLesson,
  type LessonStudent,
} from '../api/lessonAccess'
import { usePendingFocus } from './usePendingFocus'
import { useSubmit } from './useSubmit'

// A read inside the pending dialog that has no answer by then is given up.
export const READ_TIMEOUT_MS = 10_000

type List =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; students: LessonStudent[] }

// What a list read ends with when nothing else is going on.
type Answer = LessonStudent[] | 'failed' | 'gone'

// `ids` is null until a list has arrived. `missing` marks a submit with nothing ticked.
type Ticks = { ids: ReadonlySet<string> | null; missing: boolean }

// What a read that follows an opening or a refused submit brings with it: the student to tick
// and the banner to show. A retry of a failed one keeps the tick, and the banner of a submit.
type After = { opening?: boolean; tick?: string; banner?: string }

// The dialog's own banner above the foot. `runningId` is the session it links to.
type Banner = { text: string; runningId?: string }

function ticksOf(ids: ReadonlySet<string>, missing: boolean): Ticks {
  return { ids, missing: missing && ids.size === 0 }
}

// The first list ticks all open students when `tickAll` and they fit; a later one keeps the
// ticks of those still open and may add one.
function ticksAfter(
  students: LessonStudent[],
  previous: Ticks,
  tick: string | undefined,
  tickAll: boolean,
  limit: number,
): Ticks {
  const open = students.filter((student) => student.open).map(({ id }) => id)
  const ids = new Set(
    previous.ids
      ? open.filter((id) => previous.ids?.has(id))
      : tickAll && open.length <= limit
        ? open
        : [],
  )
  if (tick !== undefined && open.includes(tick) && ids.size < limit) {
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

// The students of a lesson's course to choose from in a dialog: the list and its reads, the
// ticks, "Open the lesson", the banner and where the focus goes. The dialog submits.
export function useStudentPick({
  courseId,
  lessonId,
  tickAll,
  limit,
  excluded,
  changed,
  onNotFound,
}: {
  courseId: string
  lessonId: string
  // Whether the first list comes with all open students ticked, or with none.
  tickAll: boolean
  // The most students that may be ticked.
  limit: number
  // Students who are not to be chosen: they are not listed and lose their tick.
  excluded: ReadonlySet<string>
  // The banner for a student who could not be opened.
  changed: string
  // Answers a list read that got 404; `signal` is that read's.
  onNotFound: (signal?: AbortSignal) => Answer | Promise<Answer>
}) {
  const [list, setList] = useState<List>({ kind: 'loading' })
  const [ticks, setTicks] = useState<Ticks>({ ids: null, missing: false })
  const [banner, setBanner] = useState<Banner>()
  const [openingId, setOpeningId] = useState<string>()
  const [retrying, setRetrying] = useState(false)
  const submitState = useSubmit()
  const { submitting, mounted, run, clearError } = submitState
  const pendingFocus = usePendingFocus()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const boxes = useRef(new Map<string, HTMLInputElement>())
  const afterRetry = useRef<After>({})
  // The newest read wins; closing the dialog bumps it, so a late answer does nothing.
  const loadSeq = useRef(0)
  const latest = useRef({ tickAll, limit, onNotFound })
  useEffect(() => {
    latest.current = { tickAll, limit, onNotFound }
  })
  // Focus waits for the end of the request: until then its target may be disabled.
  useEffect(() => {
    if (!submitting) pendingFocus.run()
  })
  if (ticks.ids && [...ticks.ids].some((id) => excluded.has(id))) {
    const kept = [...ticks.ids].filter((id) => !excluded.has(id))
    setTicks(ticksOf(new Set(kept), ticks.missing))
  }

  // Reads the list. 'stale' and 'gone' are over: the caller does nothing more.
  const read = useCallback(
    async (signal?: AbortSignal): Promise<Answer | 'stale'> => {
      const seq = ++loadSeq.current
      let answer: Answer
      try {
        answer = await listLessonStudents(courseId, lessonId, signal)
      } catch (failure) {
        if (seq !== loadSeq.current) {
          return 'stale'
        }
        answer =
          failure instanceof ApiError && failure.status === 404
            ? await latest.current.onNotFound(signal)
            : 'failed'
      }
      return seq === loadSeq.current ? answer : 'stale'
    },
    [courseId, lessonId],
  )

  const show = useCallback(
    (answer: Awaited<ReturnType<typeof read>>, tick?: string) => {
      if (answer === 'failed') {
        setList({ kind: 'failed' })
      } else if (answer !== 'stale' && answer !== 'gone') {
        const { tickAll, limit } = latest.current
        setList({ kind: 'ready', students: answer })
        setTicks((previous) =>
          ticksAfter(answer, previous, tick, tickAll, limit),
        )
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
      setBanner(after.banner ? { text: after.banner } : undefined)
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
    const again = afterRetry.current.banner
    setBanner(again && students.length > 0 ? { text: again } : undefined)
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
            ? { opening: true, banner: changed }
            : { opening: true, tick: studentId },
          button,
          () => (refused ? button : boxes.current.get(studentId)),
        )
      },
      () => false,
      () => setOpeningId(undefined),
    )
  }

  function toggle(id: string, checked: boolean) {
    setTicks((previous) => {
      const next = new Set(previous.ids)
      if (checked) next.add(id)
      else next.delete(id)
      return ticksOf(next, previous.missing)
    })
  }

  function markMissing() {
    setTicks((previous) => ({ ...previous, missing: true }))
  }

  function checkboxRef(id: string, element: HTMLInputElement | null) {
    if (element) boxes.current.set(id, element)
    else boxes.current.delete(id)
  }

  return {
    ...submitState,
    list,
    // The listed students who can be chosen.
    students:
      list.kind === 'ready'
        ? list.students.filter((student) => !excluded.has(student.id))
        : [],
    ticks,
    toggle,
    markMissing,
    banner,
    setBanner,
    clearBanner,
    openingId,
    open,
    retrying,
    retry,
    reread,
    cancelRef,
    retryRef,
    checkboxRef,
  }
}
