import { useCallback, useEffect, useRef, useState } from 'react'
import { extractDraft, type ExtractedDraft } from '../api/imports'
import type { ExtractionFailure } from './extractionFailure'

// The request for a draft of a region, one at a time, with the reads that explain a refusal.
// Cancel, a change of the page and the unmount abort them, and an answer of a request that
// was dropped is ignored.
export function useExtraction(page: number) {
  const [requesting, setRequesting] = useState(false)
  const [failure, setFailure] = useState<ExtractionFailure | null>(null)
  // Set before the first `await`, so a double press sends one request.
  const inFlight = useRef<AbortController>(null)

  const [shown, setShown] = useState(page)
  if (shown !== page) {
    setShown(page)
    setRequesting(false)
    setFailure(null)
  }

  const drop = useCallback(() => {
    inFlight.current?.abort()
    inFlight.current = null
  }, [])

  useEffect(() => drop, [page, drop])

  async function start(
    importId: string,
    request: Parameters<typeof extractDraft>[2],
    {
      onDraft,
      explain,
      onFailed,
    }: {
      onDraft: (draft: ExtractedDraft) => void
      // Null when there is nothing to say here.
      explain: (
        error: unknown,
        signal: AbortSignal,
      ) => Promise<ExtractionFailure | null>
      onFailed: (failure: ExtractionFailure) => void
    },
  ) {
    if (inFlight.current) return
    const controller = new AbortController()
    inFlight.current = controller
    setRequesting(true)
    setFailure(null)
    let draft: ExtractedDraft | undefined
    let why: ExtractionFailure | null = null
    try {
      draft = await extractDraft(importId, page, request, controller.signal)
    } catch (error) {
      if (inFlight.current !== controller) return
      why = await explain(error, controller.signal)
    }
    if (inFlight.current !== controller) return
    inFlight.current = null
    setRequesting(false)
    if (draft) {
      onDraft(draft)
    } else if (why) {
      setFailure(why)
      onFailed(why)
    }
  }

  function cancel() {
    drop()
    setRequesting(false)
  }

  return { requesting, failure, start, cancel, reset: () => setFailure(null) }
}
