import { useEffect, useRef } from 'react'

const POLL_MS = 3000

// While `follow` is true, calls `read` 3 s after each answer: one request at a time, none
// while the tab is hidden, one at once when it is visible again. `read` must not reject for
// a failure it handles itself.
export function usePolling(follow: boolean, read: () => Promise<unknown>) {
  const readRef = useRef(read)
  // A read sent by this hook that has not answered, also one of an earlier `follow`.
  const running = useRef(false)

  useEffect(() => {
    readRef.current = read
  })

  useEffect(() => {
    if (!follow) {
      return
    }
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined

    function schedule() {
      clearTimeout(timer)
      if (!stopped && !document.hidden) {
        timer = setTimeout(run, POLL_MS)
      }
    }

    function run() {
      if (running.current) {
        schedule()
        return
      }
      running.current = true
      void readRef
        .current()
        .catch(() => undefined)
        .finally(() => {
          running.current = false
          schedule()
        })
    }

    function onVisibilityChange() {
      clearTimeout(timer)
      if (!document.hidden) {
        run()
      }
    }

    schedule()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [follow])
}
