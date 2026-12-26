import { useEffect, useRef, useState } from 'react'
import { usePolling } from './usePolling'

// The read of the running live lesson (web-live-lesson R4, R15).
const LIVE_READ_MS = 15000
const LIVE_READ_TIMEOUT_MS = 10000

// The running session as `read` answers it, read at once, 15 s after each answer and on focus
// or return to the tab; a failure keeps what was read, and the client has already handled a
// 401 or a 403. `beforeClear` runs before the render that removes the session, so that a
// caller can move the focus it is about to lose.
export function useLiveSessionPoll<Session>(
  read: (signal: AbortSignal) => Promise<Session | null>,
  beforeClear: () => void,
) {
  const [session, setSession] = useState<Session | null>(null)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function readLive() {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), LIVE_READ_TIMEOUT_MS)
    try {
      const next = await read(controller.signal)
      if (!mounted.current) {
        return
      }
      if (!next) {
        beforeClear()
      }
      setSession(next)
    } catch {
      // The next read tries again.
    } finally {
      clearTimeout(timer)
    }
  }

  usePolling(true, readLive, { intervalMs: LIVE_READ_MS, now: true })

  return session
}
