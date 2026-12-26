import { useCallback, useEffect, useRef, useState } from 'react'
import { extractDraft, type ExtractedDraft } from '../api/imports'

// The request for a draft of a region, one at a time. Cancel, a change of the page and the
// unmount abort it, and an answer of a request that was dropped is ignored.
export function useExtraction(page: number) {
  const [requesting, setRequesting] = useState(false)
  const [failed, setFailed] = useState(false)
  // Set before the first `await`, so a double press sends one request.
  const inFlight = useRef<AbortController>(null)

  const [shown, setShown] = useState(page)
  if (shown !== page) {
    setShown(page)
    setRequesting(false)
    setFailed(false)
  }

  const drop = useCallback(() => {
    inFlight.current?.abort()
    inFlight.current = null
  }, [])

  useEffect(() => drop, [page, drop])

  async function start(
    importId: string,
    request: Parameters<typeof extractDraft>[2],
    onDraft: (draft: ExtractedDraft) => void,
  ) {
    if (inFlight.current) return
    const controller = new AbortController()
    inFlight.current = controller
    setRequesting(true)
    setFailed(false)
    let draft: ExtractedDraft | undefined
    try {
      draft = await extractDraft(importId, page, request, controller.signal)
    } catch {
      // Told below, unless the request was dropped.
    }
    if (inFlight.current !== controller) return
    inFlight.current = null
    setRequesting(false)
    if (draft) onDraft(draft)
    else setFailed(true)
  }

  function cancel() {
    drop()
    setRequesting(false)
  }

  return { requesting, failed, start, cancel, reset: () => setFailed(false) }
}
