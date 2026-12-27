import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { getLiveState, putLiveState, type LiveState } from '../api/liveSessions'
import type { Part } from '../api/parts'
import { focusUnmoved } from '../ui/focusUnmoved'
import { itemPlaces } from './itemPlaces'
import type { PreviewPart } from './useLessonPreview'

// A write or a re-read that is not answered is given up, as the page reads are.
const TIMEOUT_MS = 10_000

type Key = 'clear' | `bring:${string}` | `focus:${string}`

// What a press of one button sends; `place` is what its success is announced with, none
// for "Clear".
type FollowWrite = { key: Key; value: LiveState; place: string | null }

async function timed<T>(request: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    return await request(controller.signal)
  } finally {
    clearTimeout(timer)
  }
}

// The teacher's side of following (web-live-lesson R10): what the session is at, the writes
// that move it and what they answer.
export function useLiveFollow({
  sessionId,
  ended,
  onEnded,
  title,
  rereadHidden,
  focusPart,
}: {
  sessionId: string
  ended: boolean
  onEnded: () => void
  // Takes the focus of a "Clear" that disappears.
  title: RefObject<HTMLHeadingElement | null>
  // Reads the parts and takes over which of them are hidden; answers the list it read.
  rereadHidden: (signal: AbortSignal) => Promise<Part[]>
  // Focuses a part's heading. Must keep its identity.
  focusPart: (partId: string) => void
}) {
  const { t } = useTranslation()
  const [shown, setShown] = useState<LiveState | null>(null)
  const [pending, setPending] = useState<Key | null>(null)
  const [failure, setFailure] = useState<{
    key: Key
    message: 'changed' | 'failed' | 'partHidden'
    // The part of a `partHidden` failure, whose message stands at the part.
    partId?: string
  } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  // The button of the write that has just been answered, and the part that its refusal found
  // hidden.
  const [settled, setSettled] = useState<{
    button: HTMLElement
    hiddenPart?: string
  } | null>(null)
  // Counts the states of the stream: an answer older than one of them is not applied.
  const events = useRef(0)
  // One write at a time, known before the render that shows it.
  const writing = useRef(false)
  // Counts the writes: a read that a refusal left behind does not undo a newer one.
  const presses = useRef(0)
  // The pending write of the last committed render.
  const busy = useRef<Key | null>(null)
  const over = useRef(ended)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useLayoutEffect(() => {
    busy.current = pending
    over.current = ended
  }, [pending, ended])

  // The pressed button was disabled while its write ran. It has left with the controls of a
  // part that is now hidden: the part's heading takes the focus.
  useLayoutEffect(() => {
    if (!settled || !focusUnmoved(settled.button)) return
    const { button, hiddenPart } = settled
    if (hiddenPart !== undefined) focusPart(hiddenPart)
    else if (button.isConnected) button.focus({ preventScroll: true })
  }, [settled, focusPart])

  // Runs as "Clear" leaves the page, while it can still be the focused element.
  const clearElement = useCallback(
    (element: HTMLButtonElement | null) => {
      if (!element) return
      return () => {
        if (
          document.activeElement === element ||
          (busy.current === 'clear' && focusUnmoved(element))
        ) {
          title.current?.focus()
        }
      }
    },
    [title],
  )

  function apply({ partId, itemId }: LiveState) {
    events.current += 1
    setShown({ partId, itemId })
  }

  async function press(
    { key, value, place }: FollowWrite,
    button: HTMLElement,
  ) {
    if (writing.current) return
    writing.current = true
    presses.current += 1
    const seen = events.current
    const gone = () => !mounted.current || over.current
    setPending(key)
    setFailure(null)
    setAnnouncement('')
    let hiddenPart: string | undefined
    try {
      await timed((signal) => putLiveState(sessionId, value, signal))
      if (gone()) return
      if (events.current === seen) setShown(value)
      if (place !== null) setAnnouncement(t('live.follow.sent', { place }))
    } catch (error) {
      if (gone()) return
      const api = error instanceof ApiError ? error : undefined
      if (api?.code === 'LIVE_SESSION_ENDED') {
        onEnded()
      } else if (
        value.partId &&
        (api?.code === 'PART_HIDDEN' || api?.code === 'ITEM_TEACHER_ONLY')
      ) {
        hiddenPart = await refused(key, value.partId, api.code, seen)
      } else if (api?.status === 404 || api?.status === 400) {
        await reread(key, seen)
      } else {
        setFailure({ key, message: 'failed' })
      }
    } finally {
      writing.current = false
      if (!gone()) {
        setPending(null)
        setSettled({ button, hiddenPart })
      }
    }
  }

  // After a refusal that hiding a part can cause: the parts are read again. A refused item may
  // also be hidden alone, so the session is read for it too. Answers the part found hidden.
  async function refused(
    key: Key,
    partId: string,
    code: 'PART_HIDDEN' | 'ITEM_TEACHER_ONLY',
    seen: number,
  ) {
    const press = presses.current
    const gone = () => !mounted.current || over.current
    // Both reads are settled into values, so a failure waits for its reader.
    const state =
      code === 'ITEM_TEACHER_ONLY'
        ? timed((signal) => getLiveState(sessionId, signal)).then(
            (value) => ({ value, error: undefined }),
            (error: unknown) => ({ value: undefined, error }),
          )
        : null
    const parts = await timed(rereadHidden).catch(() => null)
    if (gone()) return
    // Applies the session read; answers true when it says that the session is gone.
    const take = (read: Awaited<typeof state>) => {
      if (read?.error instanceof ApiError && read.error.status === 404) {
        onEnded()
        return true
      }
      // A state read moves the marks only when the parts could be read too.
      if (
        parts &&
        read?.value &&
        events.current === seen &&
        presses.current === press
      ) {
        setShown(read.value)
      }
      return false
    }
    if (parts?.some((part) => part.id === partId && part.hidden)) {
      // The message and the end of the write do not wait for the session read.
      setFailure({ key, message: 'partHidden', partId })
      void state?.then((read) => {
        if (!gone()) take(read)
      })
      return partId
    }
    const read = await state
    if (gone() || take(read)) return
    setFailure({
      key,
      message: parts && read?.value ? 'changed' : 'failed',
    })
  }

  // After a refusal: the part or item is not what the page lists.
  async function reread(key: Key, seen: number) {
    try {
      const state = await timed((signal) => getLiveState(sessionId, signal))
      if (!mounted.current || over.current) return
      if (events.current === seen) setShown(state)
      setFailure({ key, message: 'changed' })
    } catch (error) {
      if (!mounted.current || over.current) return
      if (error instanceof ApiError && error.status === 404) onEnded()
      else setFailure({ key, message: 'failed' })
    }
  }

  const errorOf = (key: Key) =>
    failure?.key === key ? t(`live.follow.${failure.message}`) : null

  // The message at a part that a refused press found hidden.
  const hiddenError = (partId: string) =>
    failure?.message === 'partHidden' && failure.partId === partId
      ? t('live.follow.partHidden')
      : null

  function button(write: FollowWrite, label: string) {
    return {
      label,
      busy: pending === write.key,
      busyLabel: t('live.follow.sending'),
      write,
    }
  }

  function partRow(parts: PreviewPart[], partId: string) {
    const key: Key = `bring:${partId}`
    const part = parts.find((each) => each.part.id === partId)?.part.title ?? ''
    const current = shown?.partId === partId
    return {
      kind: 'part' as const,
      button: {
        ...button(
          { key, value: { partId, itemId: null }, place: part },
          t('live.follow.bring'),
        ),
        name: t('live.follow.bringFor', { part }),
        noop: current && shown?.itemId === null,
      },
      badge: current ? t('live.follow.currentPart') : null,
      error: errorOf(key),
    }
  }

  function itemRow(parts: PreviewPart[], partId: string, itemId: string) {
    const key: Key = `focus:${itemId}`
    const entry = parts.find((each) => each.part.id === partId)
    const items = entry?.items.status === 'ready' ? entry.items.items : []
    const number = itemPlaces(items).get(itemId)
    const item =
      items.find((each) => each.id === itemId)?.title ||
      `${entry?.part.title}, ${t('live.follow.itemNumber', { number })}`
    const focused = shown?.itemId === itemId
    return {
      kind: 'item' as const,
      button: {
        ...button(
          { key, value: { partId, itemId }, place: item },
          t('live.follow.focus'),
        ),
        name: t('live.follow.focusFor', { item }),
        noop: focused,
      },
      badge: focused ? t('live.follow.focused') : null,
      error: errorOf(key),
    }
  }

  return {
    shown,
    apply,
    press,
    announcement,
    partRow,
    itemRow,
    hiddenError,
    head: {
      clear: shown?.partId
        ? button(
            {
              key: 'clear',
              value: { partId: null, itemId: null },
              place: null,
            },
            t('live.follow.clear'),
          )
        : null,
      error: errorOf('clear'),
    },
    clearElement,
  }
}
