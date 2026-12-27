import { useEffect } from 'react'
import { flushSync } from 'react-dom'
import { currentSessionEpoch } from '../api/client'
import { readDictionaryEntry } from '../api/dictionaryEntry'
import type { User } from '../auth/AuthProvider'

// The sign-in for which the entry is shown, held above the routes, with its setter.
export type DictionaryEntryState = readonly [
  shownFor: string | undefined,
  setShownFor: (key: string) => void,
]

// Whether the signed-in student's navigation shows "Dictionary". The answer belongs to one
// sign-in, so another account, or the same one signing in again, never inherits it.
// Only "shown" is stored, and committed at once: `onShow` runs just before, while the old
// navigation is there, and no input event comes between the two.
export function useDictionaryEntry(
  user: User | undefined,
  [shownFor, setShownFor]: DictionaryEntryState,
  onShow: () => void,
): boolean {
  const key =
    user?.role === 'STUDENT' ? `${currentSessionEpoch()}:${user.id}` : undefined
  const shown = key !== undefined && shownFor === key

  useEffect(() => {
    if (key === undefined || shown) return
    const request = new AbortController()
    void readDictionaryEntry(request.signal).then((entry) => {
      if (!entry || request.signal.aborted) return
      onShow()
      flushSync(() => setShownFor(key))
    })
    return () => request.abort()
  }, [key, shown, setShownFor, onShow])

  return shown
}
