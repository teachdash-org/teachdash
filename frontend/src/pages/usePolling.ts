import { useEffect, useRef } from 'react'

const POLL_MS = 3000

// While `follow` is true, calls `read` `intervalMs` after each answer: one request at a
// time, none while the tab is hidden, one at once when it is visible again. With `now` it
// also reads at once when it starts following and when the window gets focus. `read` must
// not reject for a failure it handles itself.
export function usePolling(
  follow: boolean,
  read: () => Promise<unknown>,
  { intervalMs = POLL_MS, now = false } = {},
) {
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
        timer = setTimeout(run, intervalMs)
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

    // At once, unless the tab is hidden.
    function readIfVisible() {
      clearTimeout(timer)
      if (!document.hidden) {
        run()
      }
    }

    if (now) {
      readIfVisible()
      window.addEventListener('focus', readIfVisible)
    } else {
      schedule()
    }
    document.addEventListener('visibilitychange', readIfVisible)
    return () => {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('focus', readIfVisible)
      document.removeEventListener('visibilitychange', readIfVisible)
    }
  }, [follow, intervalMs, now])
}
