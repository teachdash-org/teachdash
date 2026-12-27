import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type RefCallback,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../../api/client'
import { uploadMedia } from '../../api/media'
import {
  prepareImage,
  sniffImageType,
  UnsupportedImageError,
} from '../../media/prepareImage'
import { CANONICAL_UUID } from '../image/project'
import type { PhotoAnswer } from './check'
import { readErrors, type ErrorsInput } from './mark'
import { retryable, type ButtonName, type Failure, type Tile } from './tile'

// The student's photo list (web-item-photo-answer R2, design.md decisions 4 and 5): one ordered
// list of tiles in a reducer, a queue that prepares one photo at a time, the uploads, and the
// value reported to the answer frame. Everything that touches the browser (files, object URLs,
// requests, the focus) is in the functions below, never in the reducer.

const ENDPOINT = '/api/student/media'

type State = {
  tiles: Tile[]
  // Counts the changes of the list (not the progress), so the value is reported after a change
  // and never at mount.
  rev: number
}

type Action =
  | { type: 'add'; tiles: Tile[] }
  | { type: 'prepared'; key: number; thumb: string }
  | { type: 'progress'; key: number; progress: number }
  | { type: 'uploaded'; key: number; mediaId: string }
  | { type: 'failed'; key: number; failure: Failure }
  | { type: 'retry'; key: number }
  | { type: 'remove'; key: number }
  | { type: 'reject'; keys: number[] }
  | { type: 'drop'; keys: number[] }

function change(state: State, key: number, patch: Partial<Tile>): State {
  if (!state.tiles.some((tile) => tile.key === key)) return state
  return {
    tiles: state.tiles.map((tile) =>
      tile.key === key ? { ...tile, ...patch } : tile,
    ),
    rev: state.rev + 1,
  }
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'add':
      return { tiles: [...state.tiles, ...action.tiles], rev: state.rev + 1 }
    case 'prepared':
      return change(state, action.key, {
        state: 'uploading',
        progress: 0,
        thumb: action.thumb,
      })
    case 'progress': {
      const tile = state.tiles.find((one) => one.key === action.key)
      if (!tile || tile.state !== 'uploading') return state
      return {
        ...state,
        tiles: state.tiles.map((one) =>
          one.key === action.key ? { ...one, progress: action.progress } : one,
        ),
      }
    }
    case 'uploaded':
      return change(state, action.key, {
        state: 'uploaded',
        progress: 100,
        mediaId: action.mediaId,
        failure: undefined,
      })
    case 'failed':
      return change(state, action.key, {
        state: 'failed',
        failure: action.failure,
      })
    case 'retry':
      return change(state, action.key, {
        state: 'uploading',
        progress: 0,
        failure: undefined,
      })
    case 'reject': {
      // The photos a 400 named: uploaded ones only, a final failure bound to the tile's key.
      const hit = state.tiles.filter(
        (tile) => action.keys.includes(tile.key) && tile.state === 'uploaded',
      )
      if (hit.length === 0) return state
      return {
        tiles: state.tiles.map((tile) =>
          hit.includes(tile)
            ? { ...tile, state: 'rejected', failure: { kind: 'invalid' } }
            : tile,
        ),
        rev: state.rev + 1,
      }
    }
    case 'remove':
      return {
        tiles: state.tiles.filter((tile) => tile.key !== action.key),
        rev: state.rev + 1,
      }
    case 'drop':
      return {
        tiles: state.tiles.filter((tile) => !action.keys.includes(tile.key)),
        rev: state.rev + 1,
      }
  }
}

// The tiles of a stored answer: every canonical lowercase UUID, in order, as uploaded; anything
// else is dropped (the View never draws it). Empty when the item has no usable limit.
function storedTiles(answer: unknown, usable: boolean): Tile[] {
  if (!usable || typeof answer !== 'object' || answer === null) return []
  const ids = (answer as { mediaIds?: unknown }).mediaIds
  if (!Array.isArray(ids)) return []
  // `at` is the place in the stored array, which an untouched View sends as it is (a 400 index
  // names that place, hidden entries included).
  const made: Tile[] = []
  ids.forEach((mediaId, at) => {
    if (typeof mediaId !== 'string' || !CANONICAL_UUID.test(mediaId)) return
    made.push({
      key: made.length,
      at,
      state: 'uploaded',
      progress: 100,
      mediaId,
      stored: true,
    })
  })
  return made
}

// The value is a pure function of the list.
export function valueOf(tiles: readonly Tile[]): PhotoAnswer {
  if (tiles.length === 0) return null
  if (tiles.some((tile) => tile.state !== 'uploaded')) return { pending: true }
  return { mediaIds: tiles.map((tile) => tile.mediaId as string) }
}

function failureOf(error: unknown): Failure {
  if (error instanceof UnsupportedImageError) return { kind: 'unsupported' }
  if (!(error instanceof ApiError)) return { kind: 'generic' }
  if (error.status === 415) return { kind: 'unsupported' }
  if (error.status === 413) {
    return { kind: 'tooLarge', limitBytes: error.limitBytes }
  }
  if (error.status === 409) return { kind: 'quota' }
  return { kind: error.status === undefined ? 'network' : 'generic' }
}

// Where focus goes once the next render has the control.
type FocusTarget = 'counter' | { key: number; name: ButtonName }

export function usePhotoList({
  answer,
  max,
  onAnswer,
  counter,
  errors,
  removed,
  kept,
}: {
  answer: unknown
  // The usable limit, or `undefined` for an item with none.
  max: number | undefined
  onAnswer: (value: PhotoAnswer) => void
  // The counter line, where focus goes after a removal and a pick that fills the list.
  counter: RefObject<HTMLElement | null>
  // The frame's `errors` of the last send; each object is applied once (see `seen`).
  errors: ErrorsInput
  // Answers the server held before; the files of `kept`, which it holds now, stay.
  removed: readonly unknown[] | undefined
  kept: unknown
}) {
  const { t } = useTranslation()
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    tiles: storedTiles(answer, max !== undefined),
    rev: 0,
  }))
  const [announcement, setAnnouncement] = useState('')
  // The `errors` object the list last looked at, and whether its mark still stands. An object
  // that arrives is read in the render that receives it (the frame's focus effect of the same
  // commit looks for `aria-invalid`), turns the photos it names into `rejected` tiles bound to
  // their keys, and is never read again: a student's next action on the list clears the mark,
  // and the frame keeps the object until the next send.
  const [seen, setSeen] = useState<{ errors: ErrorsInput; marked: boolean }>({
    errors,
    marked: false,
  })
  let marked = seen.marked
  if (errors !== seen.errors) {
    const named = readErrors(errors)
    marked = named.zero !== undefined || named.invalid.length > 0
    setSeen({ errors, marked })
    // While the list is untouched the frame sent the stored array as it is, so an index names
    // its stored place; afterwards the value is the shown list.
    const keys = named.invalid
      .map(
        (index) =>
          (state.rev === 0
            ? state.tiles.find((tile) => tile.at === index)
            : state.tiles[index]
          )?.key,
      )
      .filter((key): key is number => key !== undefined)
    if (keys.length > 0) dispatch({ type: 'reject', keys })
  }
  const reading = marked ? readErrors(errors) : undefined
  // The number of photos the last pick added when files did not fit; 0 for none.
  const [extra, setExtra] = useState(0)
  const [tick, setTick] = useState(0)

  const nextKey = useRef(state.tiles.length)
  const alive = useRef(false)
  const latest = useRef({ onAnswer })
  const lastSent = useRef<string | undefined>(undefined)
  const files = useRef(new Map<number, File>())
  const blobs = useRef(new Map<number, Blob>())
  const urls = useRef(new Map<number, string>())
  const controllers = useRef(new Map<number, AbortController>())
  // Tiles removed or cancelled: a late settlement of theirs is ignored.
  const gone = useRef(new Set<number>())
  const preparing = useRef<number | null>(null)
  const sayTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const queue = useRef<string[]>([])
  const speaking = useRef(false)
  // Set when an upload ends well: "All photos are uploaded." follows if nothing else is busy.
  const finished = useRef(false)
  const shown = useRef<readonly Tile[]>(state.tiles)
  const elements = useRef(new Map<string, HTMLElement>())
  const pendingFocus = useRef<FocusTarget | null>(null)
  // The tile whose end took the focus from <body> in this turn (the first in shown order wins).
  const endFocus = useRef<number | null>(null)

  useEffect(() => {
    latest.current = { onAnswer }
  })

  useEffect(() => {
    alive.current = true
    const running = controllers.current
    const made = urls.current
    return () => {
      alive.current = false
      clearTimeout(sayTimer.current)
      queue.current = []
      for (const controller of running.values()) controller.abort()
      running.clear()
      for (const url of made.values()) URL.revokeObjectURL(url)
      made.clear()
    }
  }, [])

  // The value after every change of the list, once per distinct value; never at mount.
  useEffect(() => {
    if (state.rev === 0) return
    const value = valueOf(state.tiles)
    const signature = JSON.stringify(value)
    if (signature === lastSent.current) return
    lastSent.current = signature
    latest.current.onAnswer(value)
    // `state.tiles` is read at the change `rev` counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.rev])

  // The tiles of deleted files go; a photo that is not one of them stays.
  useEffect(() => {
    if (removed === undefined) return
    const idsOf = (one: unknown) =>
      (one as PhotoAnswer | undefined)?.mediaIds ?? []
    const ids = new Set(removed.flatMap(idsOf))
    for (const id of idsOf(kept)) ids.delete(id)
    const keys = state.tiles
      .filter((tile) => tile.mediaId !== undefined && ids.has(tile.mediaId))
      .map((tile) => tile.key)
    if (keys.length === 0) return
    const held = keys.some((key) =>
      elements.current.get(`${key}:remove`)?.contains(document.activeElement),
    )
    if (held) pendingFocus.current = 'counter'
    for (const key of keys) {
      const url = urls.current.get(key)
      if (url !== undefined) URL.revokeObjectURL(url)
      urls.current.delete(key)
      blobs.current.delete(key)
    }
    dispatch({ type: 'drop', keys })
    // Only newly removed answers, never a change of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [removed])

  // "All photos are uploaded." when an upload ended well and no photo is busy, failed or
  // rejected: never at mount, never after a removal alone.
  useEffect(() => {
    shown.current = state.tiles
    if (!finished.current) return
    finished.current = false
    if (
      state.tiles.length > 0 &&
      state.tiles.every((tile) => tile.state === 'uploaded')
    ) {
      say(t('items.photoAnswer.announce.allUploaded'))
    }
    // `say` and `t` are read at the settlement of an upload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.tiles])

  // The queue: one photo is prepared at a time, in the shown order.
  useEffect(() => {
    if (preparing.current !== null) return
    const next = state.tiles.find((tile) => tile.state === 'preparing')
    const file = next && files.current.get(next.key)
    if (!next || !file) return
    preparing.current = next.key
    void prepare(next.key, file)
    // `prepare` reads only refs and the stable `dispatch`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.tiles, tick])

  useLayoutEffect(() => {
    const target = pendingFocus.current
    if (target === null) return
    pendingFocus.current = null
    endFocus.current = null
    const element =
      target === 'counter'
        ? counter.current
        : elements.current.get(`${target.key}:${target.name}`)
    element?.focus()
  })

  // The announcements, one after the other: the region is emptied and each text is written in a
  // task of its own, so a text that repeats is announced again and none is lost.
  function say(...texts: string[]) {
    queue.current.push(...texts)
    if (!speaking.current) next()
  }

  function next() {
    const text = queue.current.shift()
    if (text === undefined) {
      speaking.current = false
      return
    }
    speaking.current = true
    setAnnouncement('')
    sayTimer.current = setTimeout(() => {
      setAnnouncement(text)
      sayTimer.current = setTimeout(next, 0)
    }, 0)
  }

  // The student's next action on the list ends the mark of a failed check.
  function acted() {
    setSeen((one) => (one.marked ? { ...one, marked: false } : one))
  }

  async function prepare(key: number, file: File) {
    let blob: Blob | undefined
    let failure: Failure | undefined
    try {
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
      // A GIF is refused before `prepareImage`, which returns it unchanged.
      if (sniffImageType(head) === 'image/gif')
        throw new UnsupportedImageError()
      blob = await prepareImage(file)
    } catch (error) {
      failure = failureOf(
        error instanceof UnsupportedImageError
          ? error
          : new UnsupportedImageError(error),
      )
    }
    preparing.current = null
    if (!alive.current || gone.current.has(key)) {
      // The queue goes on with the next photo.
      if (alive.current) setTick((n) => n + 1)
      return
    }
    files.current.delete(key)
    if (failure || !blob) {
      ended(key, 'remove')
      dispatch({
        type: 'failed',
        key,
        failure: failure ?? { kind: 'unsupported' },
      })
      announceFailure(key)
      setTick((n) => n + 1)
      return
    }
    blobs.current.set(key, blob)
    const thumb = URL.createObjectURL(blob)
    urls.current.set(key, thumb)
    dispatch({ type: 'prepared', key, thumb })
    setTick((n) => n + 1)
    upload(key, blob)
  }

  function upload(key: number, blob: Blob) {
    const controller = new AbortController()
    controllers.current.set(key, controller)
    const current = () =>
      alive.current &&
      !gone.current.has(key) &&
      !controller.signal.aborted &&
      controllers.current.get(key) === controller
    uploadMedia(ENDPOINT, blob, {
      signal: controller.signal,
      onProgress: (loaded, total) => {
        if (current() && total > 0) {
          dispatch({
            type: 'progress',
            key,
            progress: Math.min(100, Math.round((loaded / total) * 100)),
          })
        }
      },
    }).then(
      (media) => {
        if (!current()) return
        controllers.current.delete(key)
        ended(key, 'remove')
        finished.current = true
        dispatch({ type: 'uploaded', key, mediaId: media.id })
      },
      (error: unknown) => {
        // An abort is not an error.
        if (!current()) return
        controllers.current.delete(key)
        const failure = failureOf(error)
        ended(key, retryable(failure) ? 'retry' : 'remove')
        dispatch({ type: 'failed', key, failure })
        announceFailure(key)
      },
    )
  }

  function announceFailure(key: number) {
    const index = shown.current.findIndex((tile) => tile.key === key)
    if (index >= 0) {
      say(t('items.photoAnswer.announce.failed', { n: index + 1 }))
    }
  }

  // A tile ends by itself (the preparation or the upload settles, a retry included): focus goes
  // to the tile's next control only while it is on that tile's "Cancel" or on <body> (design.md
  // focus table). With <body>, several tiles may end in one turn: the first in shown order
  // takes it. Focus anywhere else moves nothing. P1 to P2 is not an end: the same "Cancel"
  // stays, so it keeps its focus and nothing is done here.
  function ended(key: number, name: ButtonName) {
    const active = document.activeElement
    const onCancel =
      active !== null && active === elements.current.get(`${key}:cancel`)
    const onBody = !active || active === document.body
    if (!onCancel && !onBody) return
    if (onBody) {
      const rival = endFocus.current
      const order = (one: number) =>
        shown.current.findIndex((tile) => tile.key === one)
      if (pendingFocus.current !== null && rival === null) return
      if (rival !== null && order(rival) <= order(key)) return
      endFocus.current = key
    }
    pendingFocus.current = { key, name }
  }

  // Adds the first free-slot files as tiles; the rest are not added and produce a note.
  function pick(chosen: File[]) {
    if (max === undefined) return
    const free = Math.max(0, max - state.tiles.length)
    const taken = chosen.slice(0, free)
    if (taken.length === 0) return
    const added = taken.map((file): Tile => {
      const key = nextKey.current++
      files.current.set(key, file)
      return { key, state: 'preparing', progress: 0 }
    })
    dispatch({ type: 'add', tiles: added })
    setExtra(chosen.length > taken.length ? taken.length : 0)
    const filled = state.tiles.length + taken.length >= max
    if (filled) pendingFocus.current = 'counter'
    const text = t('items.photoAnswer.announce.added', { count: taken.length })
    acted()
    say(text, ...(filled ? [t('items.photoAnswer.announce.limit')] : []))
  }

  // "Remove photo" and "Cancel" end a tile: its request is aborted, its object URL revoked and
  // focus goes to the counter line (never to the next tile's button).
  function drop(key: number) {
    gone.current.add(key)
    controllers.current.get(key)?.abort()
    controllers.current.delete(key)
    files.current.delete(key)
    blobs.current.delete(key)
    const url = urls.current.get(key)
    if (url !== undefined) {
      URL.revokeObjectURL(url)
      urls.current.delete(key)
    }
    dispatch({ type: 'remove', key })
    acted()
    pendingFocus.current = 'counter'
    say(
      t('items.photoAnswer.announce.removed', {
        n: state.tiles.length - 1,
        max,
      }),
    )
  }

  // "Try again" sends the prepared blob the tile kept: no new preparation.
  function retry(key: number) {
    const blob = blobs.current.get(key)
    if (!blob) return
    acted()
    pendingFocus.current = { key, name: 'cancel' }
    dispatch({ type: 'retry', key })
    upload(key, blob)
  }

  // The ref callback of a tile button, so focus can be put on it.
  function bind(key: number, name: ButtonName): RefCallback<HTMLButtonElement> {
    return (element) => {
      if (element) elements.current.set(`${key}:${name}`, element)
      else elements.current.delete(`${key}:${name}`)
    }
  }

  return {
    tiles: state.tiles,
    announcement,
    extra,
    marked: reading,
    pick,
    remove: drop,
    cancel: drop,
    retry,
    bind,
  }
}
