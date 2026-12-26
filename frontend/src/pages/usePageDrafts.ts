import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { listCourses } from '../api/courses'
import { listLessons } from '../api/lessons'
import {
  cancelPageDraft,
  getPageDraft,
  listPageDrafts,
  startPageDraft,
  type PageDraft,
  type PageDraftList,
  type PageDraftSummary,
} from '../api/pageDrafts'
import {
  finishedPages,
  isClaimed,
  isDraftActive,
  isFollowed,
  runningPage,
} from './pageDraftMessages'
import { usePolling } from './usePolling'

const isActive = (draft: PageDraftSummary) => isDraftActive(draft.status)

type StartRequest = { courseId: string; lessonId: string; pages: number[] }

// The lesson of a draft as its panel names it.
type Place = { title: string; lang: string }

type Events = {
  // More pages of the running draft are finished.
  onProgress: (done: number, total: number) => void
  // The followed draft is queued or running no more.
  onEnded: () => void
  // The read after a stop has answered.
  onStopped: () => void
  // The shown draft is not found: whether the import is still there.
  onMissing: () => Promise<boolean>
  // The panel of a draft that is not found is closing.
  onClosed: () => void
}

// Nothing when a read fails for another reason than the lesson being gone.
async function readPlace(
  courseId: string,
  lessonId: string,
): Promise<Place | 'gone' | undefined> {
  try {
    const course = (await listCourses()).find((entry) => entry.id === courseId)
    if (!course) return 'gone'
    const lesson = (await listLessons(courseId)).find(
      (entry) => entry.id === lessonId,
    )
    if (!lesson) return 'gone'
    return {
      title: lesson.title,
      lang: course.targetLanguage ?? course.instructionLanguage,
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return 'gone'
  }
}

export type StartOutcome =
  // Also a draft that an unanswered press turns out to have made.
  | { kind: 'started' }
  // The page was left meanwhile.
  | { kind: 'left' }
  | {
      kind: 'unanswered' | 'refused' | 'notFound' | 'notReady' | 'draftRunning'
    }
  // `draftedPages` is absent when the list could not be read.
  | { kind: 'pagesTaken'; draftedPages?: number[] }

// No answer says whether a draft was made.
const isUnanswered = (error: unknown) =>
  !(error instanceof ApiError) ||
  error.status === undefined ||
  error.status >= 500

const samePages = (made: { n: number }[], chosen: number[]) =>
  made.length === chosen.length && made.every((page) => chosen.includes(page.n))

// The page drafts of an import, read once the import is ready, and the one that is shown,
// followed until it ends.
export function usePageDrafts(
  importId: string,
  ready: boolean,
  pageCount: number,
  events: Events,
) {
  const [list, setList] = useState<PageDraftList>()
  const [failed, setFailed] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // The first list that has a draft sets it; a later list does not change it.
  const [shownId, setShownId] = useState<string>()
  // The lessons chosen at a start of this page or read for a shown draft, by id.
  const [places, setPlaces] = useState<Record<string, Place | 'gone'>>({})
  // The newest answered read of a draft.
  const [held, setHeld] = useState<{ draftId: string; draft: PageDraft }>()
  // A found draft whose panel stands before its first read.
  const [opened, setOpened] = useState<string>()
  const [stopping, setStopping] = useState<string>()
  const [stopFailed, setStopFailed] = useState(false)
  // What an answer is checked against, which may be newer than the last render.
  const shownRef = useRef<string>(undefined)
  const heldRef = useRef<typeof held>(undefined)
  const stoppingRef = useRef<string>(undefined)
  const deleting = useRef(false)
  const closedId = useRef<string>(undefined)
  // Draft reads sent, and the last one whose answer counts.
  const sent = useRef(0)
  const taken = useRef(0)
  const eventsRef = useRef(events)
  useEffect(() => {
    eventsRef.current = events
  })
  // A running draft that a refused start found: shown when the dialog closes.
  const found = useRef<string>(undefined)
  // Drafts a lookup of the open dialog listed but could not read: the next press may be one.
  const unread = useRef(new Set<string>())
  // Only the answer of the newest list read is taken.
  const latest = useRef(0)
  const left = useRef(new AbortController())

  const show = useCallback((draftId: string | undefined) => {
    shownRef.current = draftId
    stoppingRef.current = undefined
    deleting.current = false
    setShownId(draftId)
    setStopping(undefined)
    setStopFailed(false)
  }, [])

  // Answers the list also when a newer read has made it stale; nothing when the read fails.
  const readList = useCallback(async () => {
    const { signal } = left.current
    const turn = ++latest.current
    const stale = () => signal.aborted || turn !== latest.current
    try {
      const answer = await listPageDrafts(importId, signal)
      if (!stale()) {
        setList(answer)
        setFailed(false)
        // After a panel was closed only another queued or running draft takes its place.
        const first = closedId.current
          ? answer.drafts.find(
              (draft) => isActive(draft) && draft.draftId !== closedId.current,
            )
          : (answer.drafts.find(isActive) ?? answer.drafts[0])
        if (!shownRef.current && first) show(first.draftId)
      }
      return answer
    } catch {
      if (!stale()) setFailed(true)
    }
  }, [importId, show])

  useEffect(() => {
    if (!ready) return
    const controller = new AbortController()
    left.current = controller
    void readList()
    return () => controller.abort()
  }, [ready, readList])

  // Takes a draft's state, and corrects the drafted pages by it.
  function hold(draftId: string, draft: PageDraft) {
    heldRef.current = { draftId, draft }
    setHeld(heldRef.current)
    const ofDraft = new Set(draft.pages.map((page) => page.n))
    const claimed = draft.pages
      .filter((page) => isClaimed(draft, page))
      .map((page) => page.n)
    setList(
      (before) =>
        before && {
          ...before,
          draftedPages: [
            ...before.draftedPages.filter((n) => !ofDraft.has(n)),
            ...claimed,
          ],
        },
    )
  }

  async function readDraft() {
    const draftId = shownRef.current
    if (!draftId) return
    const { signal } = left.current
    const turn = ++sent.current
    // An answer of another draft, of a read before a stop, or while the stop runs.
    const stale = () =>
      signal.aborted ||
      draftId !== shownRef.current ||
      turn <= taken.current ||
      deleting.current
    let draft: PageDraft
    try {
      draft = await getPageDraft(importId, draftId, signal)
    } catch (error) {
      if (stale() || !(error instanceof ApiError && error.status === 404))
        return
      if ((await eventsRef.current.onMissing()) && !stale()) {
        eventsRef.current.onClosed()
        close()
        void readList()
      }
      return
    }
    if (stale()) return
    taken.current = turn
    const before =
      heldRef.current?.draftId === draftId ? heldRef.current.draft : undefined
    const summary = list?.drafts.find((entry) => entry.draftId === draftId)
    hold(draftId, draft)
    const active = isDraftActive(draft.status)
    if (before && isDraftActive(before.status)) {
      if (!active) eventsRef.current.onEnded()
      else if (finishedPages(draft) > finishedPages(before)) {
        eventsRef.current.onProgress(finishedPages(draft), draft.pages.length)
      }
    }
    if (stoppingRef.current === draftId) {
      stoppingRef.current = undefined
      setStopping(undefined)
      eventsRef.current.onStopped()
    }
    // The list once more for the marks, when what was followed has ended.
    const followed = before
      ? isFollowed(before)
      : summary !== undefined && isActive(summary)
    if (followed && !isFollowed(draft)) void readList()
  }

  // Drops the shown draft. Only another queued or running one takes its place.
  function close() {
    closedId.current = shownRef.current
    show(
      list?.drafts.find(
        (draft) => isActive(draft) && draft.draftId !== closedId.current,
      )?.draftId,
    )
  }

  const current = held && held.draftId === shownId ? held.draft : undefined

  usePolling(
    ready && shownId !== undefined && (!current || isFollowed(current)),
    readDraft,
    { now: true },
  )

  // A 204 also answers for an ended draft, so the read after it says what happened.
  async function stop() {
    const draftId = shownRef.current
    if (!draftId || stoppingRef.current) return
    const { signal } = left.current
    stoppingRef.current = draftId
    deleting.current = true
    setStopping(draftId)
    setStopFailed(false)
    const gone = () => signal.aborted || shownRef.current !== draftId
    try {
      await cancelPageDraft(importId, draftId)
    } catch {
      if (gone()) return
      stoppingRef.current = undefined
      deleting.current = false
      setStopping(undefined)
      setStopFailed(true)
      return
    }
    if (gone()) return
    deleting.current = false
    taken.current = sent.current
    await readDraft()
  }

  // Whether the list was read.
  async function retry() {
    setRetrying(true)
    const read = (await readList()) !== undefined
    setRetrying(false)
    return read
  }

  // A second press is the caller's to hold back.
  async function start(
    request: StartRequest,
    place: Place,
  ): Promise<StartOutcome> {
    const { signal } = left.current
    const known = new Set(
      list?.drafts
        .map((draft) => draft.draftId)
        .filter((id) => !unread.current.has(id)),
    )
    found.current = undefined
    setPlaces((before) => ({ ...before, [request.lessonId]: place }))
    let draftId: string
    try {
      draftId = await startPageDraft(importId, request)
    } catch (error) {
      if (signal.aborted) return { kind: 'left' }
      return explain(error, request, known, signal)
    }
    if (signal.aborted) return { kind: 'left' }
    unread.current.clear()
    // A list read sent before the start does not know the new draft.
    latest.current++
    const made: PageDraftSummary = {
      draftId,
      courseId: request.courseId,
      lessonId: request.lessonId,
      status: 'queued',
      createdAt: new Date().toISOString(),
    }
    setList(
      (before) =>
        before && {
          ...before,
          drafts: [made, ...before.drafts],
        },
    )
    show(draftId)
    // Every chosen page waits until the first read says more.
    hold(draftId, {
      status: 'queued',
      pages: [...request.pages]
        .sort((a, b) => a - b)
        .map((n) => ({
          n,
          status: 'pending',
          partId: null,
          items: { saved: 0, asImage: 0, failed: 0 },
          imageItemIds: [],
          failureCode: null,
        })),
    })
    return { kind: 'started' }
  }

  // What a failed start means. Where it may have made a draft, or another one is in the way,
  // the drafts are read to find out.
  async function explain(
    error: unknown,
    request: StartRequest,
    known: Set<string>,
    signal: AbortSignal,
  ): Promise<StartOutcome> {
    const { status, code } =
      error instanceof ApiError ? error : ({} as Partial<ApiError>)
    const conflict =
      status === 409 &&
      (code === 'DRAFT_RUNNING' || code === 'PAGE_ALREADY_DRAFTED')
    if (!conflict && !isUnanswered(error)) {
      if (status === 404) return { kind: 'notFound' }
      return { kind: code === 'IMPORT_NOT_READY' ? 'notReady' : 'refused' }
    }
    const answer = await readList()
    if (signal.aborted) return { kind: 'left' }
    const made = answer && (await findMade(answer, request, known, signal))
    if (signal.aborted) return { kind: 'left' }
    if (made) {
      unread.current.clear()
      show(made.draftId)
      hold(made.draftId, made.draft)
      return { kind: 'started' }
    }
    if (!conflict) return { kind: 'unanswered' }
    const running = answer?.drafts.filter(isActive) ?? []
    found.current = (
      running.find((draft) => draft.lessonId === request.lessonId) ?? running[0]
    )?.draftId
    return code === 'DRAFT_RUNNING'
      ? { kind: 'draftRunning' }
      : { kind: 'pagesTaken', draftedPages: answer?.draftedPages }
  }

  // The draft this press made: one not known before it, of its lesson, with exactly its pages.
  async function findMade(
    answer: PageDraftList,
    request: StartRequest,
    known: Set<string>,
    signal: AbortSignal,
  ) {
    const candidates = answer.drafts.filter(
      (draft) =>
        !known.has(draft.draftId) && draft.lessonId === request.lessonId,
    )
    for (const { draftId } of candidates) {
      if (signal.aborted) return
      try {
        const draft = await getPageDraft(importId, draftId, signal)
        if (samePages(draft.pages, request.pages)) return { draftId, draft }
      } catch {
        for (const candidate of candidates) {
          unread.current.add(candidate.draftId)
        }
        return
      }
    }
  }

  // Shows the running draft a refused start found, if there is one. Called as the dialog
  // closes.
  function showFound() {
    unread.current.clear()
    const draftId = found.current
    found.current = undefined
    if (!draftId) return false
    if (draftId !== shownRef.current) show(draftId)
    setOpened(draftId)
    return true
  }

  const summary = list?.drafts.find((draft) => draft.draftId === shownId)
  const courseId = summary?.courseId
  const lessonId = summary?.lessonId
  const place = lessonId === undefined ? undefined : places[lessonId]

  useEffect(() => {
    if (!courseId || !lessonId || place) return
    let stale = false
    void readPlace(courseId, lessonId).then((answer) => {
      if (!stale && answer) {
        setPlaces((before) => ({ ...before, [lessonId]: answer }))
      }
    })
    return () => {
      stale = true
    }
  }, [courseId, lessonId, place])

  const draftedPages = useMemo(() => new Set(list?.draftedPages), [list])
  const status = current?.status ?? summary?.status
  const stillReading = current && runningPage(current)

  // Why no new draft can be started. `unknown` has no text of its own: the list is not
  // read, or a page of a stopped draft may still run.
  const blocked: 'unknown' | 'running' | 'busyPage' | 'allAdded' | undefined =
    !list || (status === 'cancelled' && !current)
      ? 'unknown'
      : status && isDraftActive(status)
        ? 'running'
        : status === 'cancelled' && stillReading !== undefined
          ? 'busyPage'
          : pageCount > 0 && draftedPages.size >= pageCount
            ? 'allAdded'
            : undefined

  // A draft found on load has a panel once it is read.
  const shown =
    summary && status && (current || opened === shownId)
      ? {
          courseId: summary.courseId,
          lessonId: summary.lessonId,
          status,
          draft: current,
          place,
          stopping: stopping === shownId,
          stopFailed,
        }
      : undefined

  return {
    loadFailed: failed && !list,
    retrying,
    retry,
    draftedPages,
    blocked,
    stillReading,
    shown,
    start,
    showFound,
    stop,
    close,
  }
}
