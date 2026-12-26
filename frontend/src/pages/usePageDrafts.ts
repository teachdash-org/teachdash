import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import {
  getPageDraft,
  listPageDrafts,
  startPageDraft,
  type PageDraftList,
  type PageDraftSummary,
} from '../api/pageDrafts'

const isActive = (draft: PageDraftSummary) =>
  draft.status === 'queued' || draft.status === 'running'

type StartRequest = { courseId: string; lessonId: string; pages: number[] }

// The lesson of a draft as its panel names it.
type Place = { title: string; lang: string }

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

// The page drafts of an import, read once the import is ready.
export function usePageDrafts(
  importId: string,
  ready: boolean,
  pageCount: number,
) {
  const [list, setList] = useState<PageDraftList>()
  const [failed, setFailed] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // The first list that has a draft sets it; a later list does not change it.
  const [shownId, setShownId] = useState<string>()
  // The lessons chosen at a start of this page, by id.
  const [places, setPlaces] = useState<Record<string, Place>>({})
  // A running draft that a refused start found: shown when the dialog closes.
  const found = useRef<string>(undefined)
  // Only the answer of the newest list read is taken.
  const latest = useRef(0)
  const left = useRef(new AbortController())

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
        const first = answer.drafts.find(isActive) ?? answer.drafts[0]
        setShownId((shown) => shown ?? first?.draftId)
      }
      return answer
    } catch {
      if (!stale()) setFailed(true)
    }
  }, [importId])

  useEffect(() => {
    if (!ready) return
    const controller = new AbortController()
    left.current = controller
    void readList()
    return () => controller.abort()
  }, [ready, readList])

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
    const known = new Set(list?.drafts.map((draft) => draft.draftId))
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
          drafts: [made, ...before.drafts],
          draftedPages: [...before.draftedPages, ...request.pages],
        },
    )
    setShownId(draftId)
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
      setShownId(made)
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
        if (samePages(draft.pages, request.pages)) return draftId
      } catch {
        return
      }
    }
  }

  // Shows the running draft a refused start found, if there is one.
  function showFound() {
    const draftId = found.current
    found.current = undefined
    if (!draftId) return false
    setShownId(draftId)
    return true
  }

  const draftedPages = useMemo(() => new Set(list?.draftedPages), [list])
  const shown = list?.drafts.find((draft) => draft.draftId === shownId)

  // Why no new draft can be started. `unknown` has no text of its own: the list is not
  // read, or a page of a stopped draft may still run.
  const blocked: 'unknown' | 'running' | 'allAdded' | undefined =
    !list || shown?.status === 'cancelled'
      ? 'unknown'
      : shown && isActive(shown)
        ? 'running'
        : pageCount > 0 && draftedPages.size >= pageCount
          ? 'allAdded'
          : undefined

  return {
    loadFailed: failed && !list,
    retrying,
    retry,
    draftedPages,
    blocked,
    shown: shown && {
      lesson: places[shown.lessonId],
      ended: !isActive(shown),
    },
    start,
    showFound,
  }
}
