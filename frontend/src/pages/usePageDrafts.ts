import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  listPageDrafts,
  type PageDraftList,
  type PageDraftSummary,
} from '../api/pageDrafts'

const isActive = (draft: PageDraftSummary) =>
  draft.status === 'queued' || draft.status === 'running'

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
  // Only the answer of the newest list read is taken.
  const latest = useRef(0)
  const left = useRef(new AbortController())

  const readList = useCallback(async () => {
    const { signal } = left.current
    const turn = ++latest.current
    const stale = () => signal.aborted || turn !== latest.current
    try {
      const answer = await listPageDrafts(importId, signal)
      if (stale()) return false
      setList(answer)
      setFailed(false)
      const first = answer.drafts.find(isActive) ?? answer.drafts[0]
      setShownId((shown) => shown ?? first?.draftId)
      return true
    } catch {
      if (!stale()) setFailed(true)
      return false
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
    const read = await readList()
    setRetrying(false)
    return read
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
  }
}
