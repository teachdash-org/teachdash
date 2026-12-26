import { useRef, useState } from 'react'

// The link request of a found student that runs now: the button's or the notice's resend.
export type StudentLinkRequest = {
  running: 'send' | 'resend' | undefined
  // The same, current before the next render.
  isRunning: () => boolean
  // Runs one request at a time: while one runs, another does nothing and answers undefined.
  run: <T>(
    kind: 'send' | 'resend',
    request: () => Promise<T>,
  ) => Promise<T | undefined>
}

// Held by the page: the section, the notice and the teacher's "Wrong address?" all wait on it,
// and it outlives a notice that is closed or replaced meanwhile.
export function useStudentLinkRequest(): StudentLinkRequest {
  const [running, setRunning] = useState<'send' | 'resend'>()
  const busy = useRef(false)
  return {
    running,
    isRunning: () => busy.current,
    run: async (kind, request) => {
      if (busy.current) {
        return undefined
      }
      busy.current = true
      setRunning(kind)
      try {
        return await request()
      } finally {
        busy.current = false
        setRunning(undefined)
      }
    },
  }
}
